/**
 * Persistent autonomous scheduling engine.
 *
 * Built on node-cron (server-side, timezone-aware). Jobs are persisted in the
 * JSON DB and re-registered on every boot, so automations keep running across
 * restarts and browser closes — no frontend timers involved.
 *
 * Features:
 *   - Daily / weekly / monthly / custom cron schedules (Asia/Kolkata default)
 *   - Restart recovery: re-registers jobs on boot and runs a catch-up sweep
 *     for runs missed while the server was down (within a configurable window)
 *   - Duplicate protection: a job never fires twice in the same minute
 *   - Pause / resume / delete
 *   - Manual "run now" trigger
 *   - nextRunAt computation (timezone-correct) for the UI
 */
import cron, { type ScheduledTask } from 'node-cron';
import { config } from '../config';
import { db, type AutomationRecord } from '../db';
import { automationService } from './automation';

const tasks = new Map<string, ScheduledTask>();

// ---------------------------------------------------------------------------
// Timezone-aware cron matching + next-run computation
// ---------------------------------------------------------------------------
interface CronFields { minute: Set<number>; hour: Set<number>; dom: Set<number>; month: Set<number>; dow: Set<number>; }

function parseField(field: string, min: number, max: number): Set<number> | null {
  const set = new Set<number>();
  for (const part of field.split(',')) {
    const [range, stepStr] = part.split('/');
    const step = stepStr ? parseInt(stepStr, 10) : 1;
    if (!step || step <= 0) return null;
    let lo: number, hi: number;
    if (range === '*') { lo = min; hi = max; }
    else if (range.includes('-')) { const [a, b] = range.split('-').map(Number); lo = a; hi = b; }
    else { lo = parseInt(range, 10); hi = lo; }
    if (Number.isNaN(lo) || Number.isNaN(hi) || lo < min || hi > max || lo > hi) return null;
    for (let v = lo; v <= hi; v += step) set.add(v);
  }
  return set.size ? set : null;
}

function parseCron(expr: string): CronFields | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const minute = parseField(parts[0], 0, 59);
  const hour = parseField(parts[1], 0, 23);
  const dom = parseField(parts[2], 1, 31);
  const month = parseField(parts[3], 1, 12);
  const dow = parseField(parts[4], 0, 6); // 0=Sunday
  if (!minute || !hour || !dom || !month || !dow) return null;
  return { minute, hour, dom, month, dow };
}

function tzParts(date: Date, timeZone: string): { year: number; month: number; day: number; hour: number; minute: number; dow: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'long',
  });
  const parts: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(date)) parts[type] = value;
  const dowMap: Record<string, number> = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
  return {
    year: parseInt(parts.year, 10),
    month: parseInt(parts.month, 10),
    day: parseInt(parts.day, 10),
    hour: parseInt(parts.hour === '24' ? '0' : parts.hour, 10),
    minute: parseInt(parts.minute, 10),
    dow: dowMap[parts.weekday],
  };
}

function matches(fields: CronFields, tz: string, date: Date): boolean {
  const p = tzParts(date, tz);
  return (
    fields.minute.has(p.minute) &&
    fields.hour.has(p.hour) &&
    fields.dom.has(p.day) &&
    fields.month.has(p.month) &&
    fields.dow.has(p.dow)
  );
}

/** Compute the next run time (UTC Date) for a cron expression in a timezone. */
function nextRun(expr: string, tz: string, from: Date = new Date()): Date | null {
  const fields = parseCron(expr);
  if (!fields) return null;
  // Scan forward in 1-minute increments (capped at ~400 days).
  const cap = 400 * 24 * 60;
  let t = new Date(from.getTime() + 60000); // next minute
  for (let i = 0; i < cap; i++) {
    if (matches(fields, tz, t)) return t;
    t = new Date(t.getTime() + 60000);
  }
  return null;
}

export function computeNextRun(automation: AutomationRecord): string | undefined {
  if (!automation.enabled || !automation.cronExpression) return undefined;
  const nr = nextRun(automation.cronExpression, automation.timezone);
  return nr ? nr.toISOString() : undefined;
}

// ---------------------------------------------------------------------------
// Scheduler control
// ---------------------------------------------------------------------------
function scheduleTask(automation: AutomationRecord): void {
  unschedule(automation.id);
  if (!automation.enabled || automation.paused) return;
  if (!cron.validate(automation.cronExpression)) {
    console.warn(`[scheduler] Invalid cron for automation ${automation.id}: ${automation.cronExpression}`);
    return;
  }
  const task = cron.schedule(automation.cronExpression, () => {
    void runAutomation(automation.id, 'schedule');
  }, { timezone: automation.timezone || config.defaultTimezone });
  tasks.set(automation.id, task);
  automation.nextRunAt = computeNextRun(automation) || undefined;
  db.update('automations', automation.id, { nextRunAt: automation.nextRunAt });
  console.log(`[scheduler] Registered "${automation.name}" -> ${automation.cronExpression} (${automation.timezone})`);
}

export function unschedule(automationId: string): void {
  const task = tasks.get(automationId);
  if (task) {
    task.stop();
    tasks.delete(automationId);
  }
}

/** Execute an automation once (guarded against same-minute duplicates). */
async function runAutomation(automationId: string, trigger: 'schedule' | 'manual' | 'catchup'): Promise<void> {
  const automation = db.find('automations', automationId);
  if (!automation) return;

  // Duplicate protection: skip if already ran in the current minute (for
  // schedule/catchup triggers). Manual triggers always run.
  if (trigger !== 'manual' && automation.lastRunAt) {
    const last = new Date(automation.lastRunAt).getTime();
    if (Date.now() - last < 60000) {
      console.log(`[scheduler] Skipping duplicate run for "${automation.name}" (ran <1m ago)`);
      return;
    }
  }
  // Mark last run immediately to prevent duplicates during async execution.
  db.update('automations', automationId, { lastRunAt: new Date().toISOString() });

  try {
    await automationService.runAutomation(automation, trigger);
  } catch (err) {
    console.error(`[scheduler] Automation "${automation.name}" execution error:`, (err as Error).message);
  } finally {
    // Recompute next run and persist.
    const updated = db.find('automations', automationId);
    if (updated) {
      const next = computeNextRun(updated);
      db.update('automations', automationId, { nextRunAt: next || undefined });
    }
  }
}

export const scheduler = {
  /** Boot: re-register all enabled, non-paused automations. */
  start(): void {
    const automations = db.filter('automations', (a) => a.enabled && !a.paused);
    for (const a of automations) scheduleTask(a);
    // Catch-up sweep for runs missed during downtime.
    void this.catchUp();
    console.log(`[scheduler] Started with ${automations.length} active automation(s).`);
  },

  /** Run any automation whose next run fell within the catch-up window while down. */
  async catchUp(): Promise<void> {
    const windowMs = config.catchUpWindowMinutes * 60000;
    const automations = db.filter('automations', (a) => a.enabled && !a.paused);
    for (const a of automations) {
      const nr = nextRun(a.cronExpression, a.timezone);
      if (!nr) continue;
      const missedBy = Date.now() - nr.getTime();
      // If the scheduled time was within the window (and not already run),
      // trigger a catch-up run.
      if (missedBy > 0 && missedBy <= windowMs) {
        if (!a.lastRunAt || new Date(a.lastRunAt).getTime() < nr.getTime()) {
          console.log(`[scheduler] Catch-up: running "${a.name}" (missed ${Math.round(missedBy / 60000)}m ago)`);
          await runAutomation(a.id, 'catchup');
        }
      }
    }
  },

  /** Create or update + register a job. */
  register(automation: AutomationRecord): void {
    scheduleTask(automation);
  },

  pause(automationId: string): void {
    unschedule(automationId);
    const a = db.find('automations', automationId);
    if (a) db.update('automations', automationId, { paused: true, nextRunAt: undefined });
  },

  resume(automationId: string): void {
    const a = db.find('automations', automationId);
    if (!a) return;
    db.update('automations', automationId, { paused: false });
    scheduleTask({ ...a, paused: false });
  },

  remove(automationId: string): void {
    unschedule(automationId);
  },

  /** Manual trigger from the UI. */
  async runNow(automationId: string): Promise<void> {
    await runAutomation(automationId, 'manual');
  },

  /** List automations with computed next-run times. */
  listWithNext(): AutomationRecord[] {
    return db.list('automations').map((a) => {
      const next = computeNextRun(a);
      return { ...a, nextRunAt: a.enabled && !a.paused ? next : undefined };
    });
  },

  stop(): void {
    for (const task of tasks.values()) task.stop();
    tasks.clear();
  },
};
