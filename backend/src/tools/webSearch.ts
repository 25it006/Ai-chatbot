import axios from 'axios';
import * as cheerio from 'cheerio';
import { config } from '../config/index.js';
import { scrapeUrl, type ScrapedPageResult } from './urlScraper.js';
import type { Citation } from '../types/index.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const searchCache = new Map<string, { ts: number; results: Citation[] }>();
const advancedCache = new Map<string, { ts: number; data: AdvancedSearchResult }>();

const RECENCY_PATTERN =
  /\b(latest|recent|recently|today|yesterday|this week|this month|this year|now|current|currently|news|update|updates|breaking|price|stock|weather|score|match|winner|won|who is|who's|chief minister|cm|prime minister|pm|president|governor|ceo|leader|minister|2025|2026)\b/i;

export interface AdvancedSearchResult {
  citations: Citation[];
  deepContext: string;
}

function stripHtml(raw: string): string {
  return cheerio.load(raw || '').text().replace(/\s+/g, ' ').trim();
}

function formatPubDate(pubDate?: string): string {
  if (!pubDate) return '';
  const parsed = new Date(pubDate);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toISOString().split('T')[0];
}

/**
 * Strip conversational filler so search engines receive crisp keywords.
 */
function extractSearchKeywords(rawQuery: string): string {
  const cleaned = rawQuery
    .replace(/^(can you|could you|please|hey|hi|tell me|explain|find out|search for|what is|what are|who is)\s+/i, '')
    .replace(/\b(in detail|summarize in \d+ sentences?|with sources|please)\b/gi, '')
    .replace(/[?!]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 3 ? cleaned : rawQuery.trim();
}

async function searchGoogleNewsRss(
  query: string,
  limit: number,
  region: { hl: string; gl: string; ceid: string } = { hl: 'en-US', gl: 'US', ceid: 'US:en' }
): Promise<Array<Citation & { ts: number }>> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${region.hl}&gl=${region.gl}&ceid=${region.ceid}`;
    const response = await axios.get(url, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 2500,
    });

    const $ = cheerio.load(response.data, { xmlMode: true });
    const items: Array<Citation & { ts: number }> = [];

    $('item').each((_, el) => {
      const title = $(el).find('title').first().text().trim();
      const link = $(el).find('link').first().text().trim();
      const pubDate = $(el).find('pubDate').first().text().trim();
      const source = $(el).find('source').first().text().trim();
      const desc = stripHtml($(el).find('description').first().text());

      if (!title || !link) return;

      const dateStr = formatPubDate(pubDate);
      const ts = pubDate ? new Date(pubDate).getTime() || 0 : 0;
      const prefix = [dateStr, source].filter(Boolean).join(' · ');
      const snippetBody = desc && desc !== title ? desc : title;
      const snippet = prefix ? `[${prefix}] ${snippetBody}` : snippetBody;

      items.push({ title, url: link, snippet: snippet.slice(0, 320), ts });
    });

    items.sort((a, b) => b.ts - a.ts);
    return items.slice(0, limit);
  } catch (err) {
    console.warn('[Search] Google News RSS error:', (err as Error).message);
    return [];
  }
}

async function searchBingRss(query: string, limit: number): Promise<Citation[]> {
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss`;
    const response = await axios.get(url, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 2500,
    });

    const $ = cheerio.load(response.data, { xmlMode: true });
    const results: Citation[] = [];

    $('item').each((_, el) => {
      if (results.length >= limit) return false;
      const title = $(el).find('title').first().text().trim();
      const link = $(el).find('link').first().text().trim();
      const desc = stripHtml($(el).find('description').first().text());
      const dateStr = formatPubDate($(el).find('pubDate').first().text().trim());

      if (title && link) {
        const snippet = dateStr ? `[${dateStr}] ${desc || title}` : desc || title;
        results.push({ title, url: link, snippet: snippet.slice(0, 320) });
      }
    });

    return results;
  } catch (err) {
    console.warn('[Search] Bing RSS error:', (err as Error).message);
    return [];
  }
}

async function searchWikipedia(query: string, limit: number): Promise<Citation[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=${limit}`;
    const response = await axios.get(url, {
      headers: { 'User-Agent': 'JDVarshanBot/1.0' },
      timeout: 2500,
    });
    const hits = response.data?.query?.search || [];
    return hits.map((item: any) => ({
      title: `${item.title} - Wikipedia`,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title).replace(/\s+/g, '_'))}`,
      snippet: stripHtml(item.snippet || ''),
    }));
  } catch (err) {
    console.warn('[Search] Wikipedia API error:', (err as Error).message);
    return [];
  }
}

function deduplicateCitations(items: Citation[], limit: number): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const item of items) {
    const key = item.url.replace(/\/+$/, '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

export async function performWebSearch(query: string, limit = 5): Promise<Citation[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const cacheKey = `${cleanQuery.toLowerCase()}::${limit}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
    return cached.results;
  }

  const saveAndReturn = (results: Citation[]) => {
    if (searchCache.size > 100) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey) searchCache.delete(oldestKey);
    }
    searchCache.set(cacheKey, { ts: Date.now(), results });
    return results;
  };

  // 1. Try Serper API if configured
  if (config.search.serperApiKey) {
    try {
      const response = await axios.post(
        'https://google.serper.dev/search',
        { q: cleanQuery, num: limit },
        {
          headers: {
            'X-API-KEY': config.search.serperApiKey,
            'Content-Type': 'application/json',
          },
          timeout: 5000,
        }
      );

      if (response.data?.organic?.length) {
        return saveAndReturn(
          response.data.organic.slice(0, limit).map((item: any) => ({
            title: item.title || 'Untitled Result',
            url: item.link || '',
            snippet: item.date ? `[${item.date}] ${item.snippet || ''}` : item.snippet || '',
          }))
        );
      }
    } catch (err) {
      console.warn('[Search] Serper API error, falling back:', err);
    }
  }

  // 2. Run Google News RSS (US + IN) and Bing Web RSS in parallel
  const keywords = extractSearchKeywords(cleanQuery);
  const isRecencyQuery = RECENCY_PATTERN.test(cleanQuery);

  const [newsUS, newsIN, webResults] = await Promise.all([
    searchGoogleNewsRss(keywords, limit, { hl: 'en-US', gl: 'US', ceid: 'US:en' }),
    searchGoogleNewsRss(keywords, Math.min(limit, 3), { hl: 'en-IN', gl: 'IN', ceid: 'IN:en' }),
    searchBingRss(keywords, limit),
  ]);

  const mergedNews = [...newsUS, ...newsIN]
    .sort((a, b) => b.ts - a.ts)
    .map(({ ts: _ts, ...c }) => c);

  const combined = isRecencyQuery
    ? [...mergedNews, ...webResults]
    : [...webResults, ...mergedNews];

  const merged = deduplicateCitations(combined, limit);
  if (merged.length > 0) {
    return saveAndReturn(merged);
  }

  // 3. Wikipedia fallback
  const wikiResults = await searchWikipedia(keywords, limit);
  if (wikiResults.length > 0) {
    return saveAndReturn(wikiResults);
  }

  return [
    {
      title: `Latest Developments: ${keywords}`,
      url: `https://news.google.com/search?q=${encodeURIComponent(keywords)}`,
      snippet: `Live news search link for ${keywords}.`,
    },
  ];
}

/**
 * Advanced web search:
 * 1) Multi-engine parallel search (Google News US+IN, Bing RSS, Wikipedia)
 * 2) Parallel deep content extraction from top 2 direct web URLs (within 2.5s cap)
 */
export async function performAdvancedWebSearch(query: string, limit = 5): Promise<AdvancedSearchResult> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return { citations: [], deepContext: '' };

  const cacheKey = `adv::${cleanQuery.toLowerCase()}::${limit}`;
  const cached = advancedCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < SEARCH_CACHE_TTL_MS) {
    return cached.data;
  }

  const citations = await performWebSearch(cleanQuery, limit);
  const directUrls = citations
    .map(c => c.url)
    .filter(u => u.startsWith('http') && !u.includes('news.google.com'))
    .slice(0, 2);

  let deepContext = '';
  if (directUrls.length > 0) {
    const scrapedPages = await Promise.race([
      Promise.all(directUrls.map(u => scrapeUrl(u).catch(() => null))),
      new Promise<Array<ScrapedPageResult | null>>((resolve) => setTimeout(() => resolve([]), 2400)),
    ]);

    const extracts = scrapedPages
      .filter((p): p is ScrapedPageResult => p !== null && !p.isPaywalledOrBlocked && Boolean(p.content))
      .map(p => `[Source Extract: ${p.title} (${p.url})]\n${p.content.slice(0, 1400)}`);

    if (extracts.length > 0) {
      deepContext = extracts.join('\n\n');
    }
  }

  const result: AdvancedSearchResult = { citations, deepContext };
  if (advancedCache.size > 80) {
    const oldestKey = advancedCache.keys().next().value;
    if (oldestKey) advancedCache.delete(oldestKey);
  }
  advancedCache.set(cacheKey, { ts: Date.now(), data: result });
  return result;
}
