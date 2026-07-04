import { XMLParser } from 'fast-xml-parser';
import { cacheRaw } from '../cache-io';

export interface NewsItem {
  title: string;
  source: string;
  url: string;
  impact: 'down' | 'watch' | 'up';
  tag: string | null;
}

const FEEDS = [
  { url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms', source: 'Economic Times' },
  { url: 'https://www.moneycontrol.com/rss/marketreports.xml', source: 'Moneycontrol' },
  { url: 'https://www.livemint.com/rss/markets', source: 'Livemint' },
] as const;

const MAX_ITEMS = 4;
const MAX_AGE_HOURS = 30;

const DOWN_WORDS = /\b(falls?|fell|drops?|slumps?|declines?|tumbles?|sinks?|weak(ens)?|cuts?|misses?|slowdown|losses?|plunges?)\b/i;
const UP_WORDS = /\b(gains?|rises?|jumps?|surges?|rallies|rallying|climbs?|record|approves?|beats?|boosts?|strengthens?)\b/i;

function classifyImpact(title: string): NewsItem['impact'] {
  if (DOWN_WORDS.test(title)) return 'down';
  if (UP_WORDS.test(title)) return 'up';
  return 'watch';
}

function parsePubDate(pubDate: unknown): number {
  const t = typeof pubDate === 'string' ? Date.parse(pubDate) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

async function fetchFeed(feed: (typeof FEEDS)[number]): Promise<Array<{ title: string; url: string; source: string; pubDate: number }>> {
  const res = await fetch(feed.url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) return [];
  const xml = await res.text();
  const parser = new XMLParser();
  const parsed = parser.parse(xml);
  const items = parsed?.rss?.channel?.item;
  const list = Array.isArray(items) ? items : items ? [items] : [];
  return list
    .map((it: any) => ({
      title: typeof it.title === 'string' ? it.title.trim() : '',
      url: typeof it.link === 'string' ? it.link.trim() : '',
      source: feed.source,
      pubDate: parsePubDate(it.pubDate),
    }))
    .filter((it) => it.title && it.url);
}

/** News is link-out only: title + source + link, never article body. Drops
 * items lacking a url; hides the block entirely if nothing qualifies. */
export async function fetchNews(dateStr: string): Promise<NewsItem[]> {
  const results = await Promise.all(FEEDS.map(fetchFeed));
  await cacheRaw(dateStr, 'news', results);

  const cutoff = Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000;
  const all = results
    .flat()
    .filter((it) => it.url && (it.pubDate === 0 || it.pubDate >= cutoff))
    .sort((a, b) => b.pubDate - a.pubDate);

  const seen = new Set<string>();
  const picked: NewsItem[] = [];
  for (const item of all) {
    const key = item.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push({ title: item.title, source: item.source, url: item.url, impact: classifyImpact(item.title), tag: null });
    if (picked.length >= MAX_ITEMS) break;
  }
  return picked;
}
