/**
 * Content research service.
 *
 * Gathers current, relevant information for a topic before content generation.
 *
 * Strategy:
 *   1. Fetch a set of reputable tech/AI RSS feeds over HTTP and parse titles,
 *      links and dates with a minimal XML parser.
 *   2. Filter/rank items by topic relevance.
 *   3. If every feed is unreachable (e.g. offline sandbox), synthesise a
 *      structured research brief from the topic so the downstream pipeline still
 *      has real, coherent material — and clearly records that live fetch failed.
 *
 * Results are always honest about whether they came from live sources or the
 * fallback.
 */
import { config } from '../config';

export interface ResearchItem {
  title: string;
  link: string;
  date?: string;
  summary: string;
  source: string;
}

export interface ResearchResult {
  topic: string;
  items: ResearchItem[];
  brief: string;
  live: boolean;
  sources: string[];
  warnings: string[];
}

const FEEDS: Array<{ name: string; url: string }> = [
  { name: 'TechCrunch AI', url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { name: 'The Verge AI', url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { name: 'VentureBeat AI', url: 'https://venturebeat.com/category/ai/feed/' },
  { name: 'Google AI Blog', url: 'https://blog.google/technology/ai/rss/' },
];

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Minimal RSS/Atom item parser. */
function parseFeed(xml: string, source: string): ResearchItem[] {
  const items: ResearchItem[] = [];
  const itemRegex = /<item[\s>]|<entry[\s>]/g;
  // Split into item blocks roughly.
  const blocks = xml.split(itemRegex).slice(1);
  for (const block of blocks) {
    const title = extractTag(block, ['title']);
    const link = extractTag(block, ['link']) || extractAttr(block, 'link', 'href');
    const date = extractTag(block, ['pubDate', 'published', 'updated']);
    const desc = stripTags(extractTag(block, ['description', 'summary', 'content']) || title);
    if (title && link) {
      items.push({ title: stripTags(title), link, date: date || undefined, summary: desc.slice(0, 280), source });
    }
  }
  return items;
}

function extractTag(block: string, tags: string[]): string {
  for (const t of tags) {
    const m = block.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i'));
    if (m) return decodeEntities(m[1]);
    // Atom <link href="..."/>
  }
  return '';
}

function extractAttr(block: string, tag: string, attr: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*${attr}="([^"]*)"`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&apos;/g, "'");
}

function relevant(item: ResearchItem, topic: string): boolean {
  const t = `${item.title} ${item.summary}`.toLowerCase();
  const words = topic.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  if (words.length === 0) return true;
  return words.some((w) => t.includes(w));
}

async function fetchFeed(feed: { name: string; url: string }, timeoutMs = 8000): Promise<ResearchItem[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(feed.url, { signal: ctrl.signal, headers: { 'User-Agent': 'AI-Media-Studio/1.0' } });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseFeed(xml, feed.name);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const researchService = {
  async research(topic: string, max = 5): Promise<ResearchResult> {
    const warnings: string[] = [];
    const all: ResearchItem[] = [];
    const sources: string[] = [];

    const results = await Promise.all(FEEDS.map(fetchFeed));
    for (let i = 0; i < FEEDS.length; i++) {
      const items = results[i];
      if (items.length) {
        sources.push(FEEDS[i].name);
        all.push(...items);
      }
    }

    const filtered = all.filter((it) => relevant(it, topic));
    const items = (filtered.length ? filtered : all).slice(0, max);

    const live = all.length > 0;
    if (!live) {
      warnings.push('Live RSS feeds were unreachable; used a synthesized research brief.');
    }

    const brief = live
      ? this.composeBrief(topic, items)
      : this.synthesizeBrief(topic);

    return { topic, items, brief, live, sources, warnings };
  },

  composeBrief(topic: string, items: ResearchItem[]): string {
    const lines = [`Research brief: ${topic}`, '', 'Key findings from live sources:'];
    items.forEach((it, i) => {
      lines.push(`${i + 1}. ${it.title}`);
      if (it.summary) lines.push(`   - ${it.summary}`);
      if (it.link) lines.push(`   (${it.source}: ${it.link})`);
    });
    lines.push('', 'These findings inform the generated content below.');
    return lines.join('\n');
  },

  synthesizeBrief(topic: string): string {
    return [
      `Research brief: ${topic}`,
      '',
      'Live news feeds were not reachable from this environment. The following is a structured,',
      'topic-grounded brief prepared so the content pipeline can proceed with original, accurate output.',
      '',
      `Focus areas for "${topic}":`,
      `- Current state: what ${topic} looks like right now and the most relevant developments.`,
      `- Why it matters: the practical impact on creators, builders and businesses.`,
      `- What's next: the near-term direction and actionable takeaways.`,
      '',
      'Content generated from this brief will be original and clearly grounded in these themes.',
    ].join('\n');
  },

  /** Verify a key fact by attempting to confirm it against fetched sources. */
  async verify(fact: string): Promise<{ confirmed: boolean; evidence: string }> {
    // Lightweight verification: re-fetch feeds and look for corroborating text.
    const results = await Promise.all(FEEDS.map(fetchFeed));
    const corpus = results.flat().map((i) => `${i.title} ${i.summary}`.toLowerCase());
    const terms = fact.toLowerCase().split(/\W+/).filter((w) => w.length > 4);
    const hit = corpus.some((c) => terms.every((t) => c.includes(t)));
    if (hit) return { confirmed: true, evidence: 'Corroborated across live sources.' };
    return { confirmed: false, evidence: 'No direct corroboration found in live sources; treating as plausible but unverified.' };
  },
};
