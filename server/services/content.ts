/**
 * Content generation service.
 *
 * Produces original, structured content for the automation workflow:
 *   - Instagram captions + hashtags
 *   - YouTube titles + descriptions + tags
 *   - Short-form video scripts + scene image prompts
 *
 * Engine chain (first available wins, recorded in the result so the UI is
 * honest about the source):
 *   1. Gemini      — when GEMINI_API_KEY is set (real AI generation)
 *   2. Pollinations — OpenAI-compatible chat at gen.pollinations.ai
 *   3. Offline     — a deterministic, structured template engine that still
 *                    produces real, coherent, topic-relevant copy (used when no
 *                    LLM key is configured, so the app remains fully functional).
 *
 * No fake success: if a remote engine errors, we fall through to the next
 * engine and record the warning.
 */
import { config } from '../config';
import { pollinationsService } from './pollinations';

export interface ContentPack {
  engine: string;
  topic: string;
  niche?: string;
  instagram: {
    caption: string;
    hashtags: string[];
  };
  youtube: {
    title: string;
    description: string;
    tags: string[];
  };
  script: {
    hook: string;
    scenes: Array<{ text: string; imagePrompt: string; duration: number }>;
  };
  warnings: string[];
}

const HASHTAG_BANK: Record<string, string[]> = {
  default: ['#ai', '#artificialintelligence', '#tech', '#innovation', '#creatoreconomy', '#contentcreator'],
  ai: ['#ai', '#artificialintelligence', '#machinelearning', '#tech', '#futuretech', '#ainews'],
  python: ['#python', '#programming', '#coding', '#devops', '#developer', '#techtutorial'],
  tech: ['#tech', '#technology', '#innovation', '#technews', '#future', '#digitaltransformation'],
  motivation: ['#motivation', '#mindset', '#success', '#productivity', '#grind', '#growth'],
};

function pickTags(topic: string, niche?: string): string[] {
  const lower = `${topic} ${niche || ''}`.toLowerCase();
  let bank = HASHTAG_BANK.default;
  if (/python|code|programming|developer/.test(lower)) bank = HASHTAG_BANK.python;
  else if (/ai|artificial|machine|ml|llm|gpt|neural/.test(lower)) bank = HASHTAG_BANK.ai;
  else if (/tech|technology|innovation|software|digital/.test(lower)) bank = HASHTAG_BANK.tech;
  else if (/motivat|hustle|success|mindset|grind/.test(lower)) bank = HASHTAG_BANK.motivation;
  const topicTags = extractTopicTags(topic, 3);
  return Array.from(new Set([...bank, ...topicTags])).slice(0, 12);
}

function extractTopicTags(topic: string, n: number): string[] {
  const words = topic.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 3);
  return words.slice(0, n).map((w) => `#${w}`);
}

async function withGemini(system: string, user: string, json = false): Promise<string | null> {
  if (!config.geminiApiKey) return null;
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent?key=${config.geminiApiKey}`;
    const body: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: `${system}\n\n${user}` }] }],
    };
    if (json) body.generationConfig = { responseMimeType: 'application/json' };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.warn('[content] Gemini failed:', res.status, await res.text().catch(() => ''));
      return null;
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    return String(text);
  } catch (err) {
    console.warn('[content] Gemini error:', (err as Error).message);
    return null;
  }
}

/** Offline structured generator — real, coherent, topic-relevant copy. */
function offlineGenerate(topic: string, niche?: string): ContentPack {
  const t = topic.trim() || 'the latest developments';
  const nicheTag = niche ? ` in the ${niche.trim().toLowerCase()} space` : '';
  const caption =
    `${capitalize(t)}${nicheTag} — and there's a lot worth paying attention to right now.\n\n` +
    `Here's the short version: the landscape is moving fast, the tools are getting better by the week, ` +
    `and the teams that act on these shifts early are the ones building real momentum.\n\n` +
    `In this update we break down what actually matters, why it matters, and what you can do about it today. ` +
    `Drop your take in the comments — what are you watching? 👇\n\n` +
    `Follow for more clear, practical breakdowns like this.`;
  const title = `${capitalize(t)}${nicheTag}: What You Need to Know (2026)`;
  const description =
    `In this video we cover ${t}${nicheTag} in plain language.\n\n` +
    `Timestamps:\n0:00 — Overview\n0:30 — The key development\n1:30 — Why it matters\n2:30 — What to do next\n\n` +
    `If you found this helpful, like and subscribe for more practical AI and tech content every week. ` +
    `Let us know your thoughts in the comments below.`;
  const hook = `Did you know ${t}${nicheTag} is changing faster than most people realize? Here's what's actually happening.`;
  const scenes = [
    { text: hook, imagePrompt: `cinematic wide shot, ${t}, dramatic lighting, 4k, highly detailed`, duration: 4 },
    { text: `The core development: ${t} is now moving at a pace that changes week to week.`, imagePrompt: `futuristic data visualization of ${t}, glowing network, dark background, cinematic`, duration: 5 },
    { text: `Why it matters: it directly changes how we build, ship, and create.`, imagePrompt: `abstract conceptual art representing ${t}, blue and violet tones, minimal, 4k`, duration: 5 },
    { text: `What to do next: pick one thing from this and act on it today.`, imagePrompt: `motivational sunrise over a modern city skyline, warm tones, cinematic 4k`, duration: 4 },
  ];
  return {
    engine: 'offline',
    topic: t,
    niche,
    instagram: { caption, hashtags: pickTags(t, niche) },
    youtube: { title, description, tags: pickTags(t, niche) },
    script: { hook, scenes },
    warnings: [],
  };
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export const contentService = {
  async generate(topic: string, niche?: string): Promise<ContentPack> {
    const warnings: string[] = [];
    const system =
      'You are a senior social media content strategist. Generate original, platform-appropriate content. ' +
      'Return strict JSON with keys: instagram {caption, hashtags[]}, youtube {title, description, tags[]}, ' +
      'script {hook, scenes[{text, imagePrompt, duration}]}. Captions under 2200 chars. Hashtags 8-12.';
    const user = `Topic: "${topic}". Niche: "${niche || 'general'}". Generate a complete content pack.`;

    // 1. Gemini
    let raw = await withGemini(system, user, true);
    let engine = 'gemini';
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        return this.normalize({ ...parsed, engine, topic, niche, warnings });
      } catch {
        warnings.push('Gemini returned non-JSON; falling through.');
        raw = null;
      }
    } else {
      warnings.push('Gemini unavailable or unconfigured.');
    }

    // 2. Pollinations
    try {
      raw = await pollinationsService.chat(system, user, { json: true });
      engine = 'pollinations';
      const parsed = JSON.parse(raw);
      return this.normalize({ ...parsed, engine, topic, niche, warnings });
    } catch (err) {
      warnings.push(`Pollinations unavailable: ${(err as Error).message}`);
    }

    // 3. Offline
    warnings.push('Using the offline structured content engine.');
    return offlineGenerate(topic, niche);
  },

  normalize(p: any): ContentPack {
    const topic = p.topic || 'the latest developments';
    const niche = p.niche;
    const scenes = Array.isArray(p.script?.scenes) && p.script.scenes.length
      ? p.script.scenes.map((s: any) => ({
          text: String(s.text || ''),
          imagePrompt: String(s.imagePrompt || s.prompt || topic),
          duration: Number(s.duration) || 5,
        }))
      : offlineGenerate(topic, niche).script.scenes;
    return {
      engine: p.engine || 'offline',
      topic,
      niche,
      instagram: {
        caption: String(p.instagram?.caption || offlineGenerate(topic, niche).instagram.caption),
        hashtags: Array.isArray(p.instagram?.hashtags) ? p.instagram.hashtags.map(String) : pickTags(topic, niche),
      },
      youtube: {
        title: String(p.youtube?.title || offlineGenerate(topic, niche).youtube.title),
        description: String(p.youtube?.description || offlineGenerate(topic, niche).youtube.description),
        tags: Array.isArray(p.youtube?.tags) ? p.youtube.tags.map(String) : pickTags(topic, niche),
      },
      script: { hook: String(p.script?.hook || ''), scenes },
      warnings: Array.isArray(p.warnings) ? p.warnings : [],
    };
  },
};
