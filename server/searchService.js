import { buildSmartQueries, extractSearchContext } from './parser.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapRedirectUrl(rawUrl) {
  if (!rawUrl) return '';
  try {
    let url = rawUrl.trim();
    if (url.startsWith('//')) url = 'https:' + url;
    const parsed = new URL(url);
    if (parsed.hostname.includes('duckduckgo.com')) {
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) return decodeURIComponent(uddg);
    }
    if (parsed.hostname.includes('r.search.yahoo.com')) {
      const ruMatch = url.match(/\/RU=([^/]+)\//);
      if (ruMatch) return decodeURIComponent(ruMatch[1]);
    }
    return url;
  } catch {
    return rawUrl;
  }
}

function classifyPlatform(url) {
  const lower = url.toLowerCase();
  if (lower.includes('linkedin.com/in/') || lower.includes('linkedin.com/pub/') || lower.includes('linkedin.com/')) {
    return 'linkedin';
  }
  if (lower.includes('instagram.com/')) {
    return 'instagram';
  }
  if (lower.includes('facebook.com/')) {
    return 'facebook';
  }
  return 'google';
}

function isRelevantToPerson(item, ctx) {
  const haystack = `${item.title} ${item.snippet} ${item.url}`.toLowerCase();
  const compactHaystack = haystack.replace(/[^a-z0-9]/g, '');

  const first = (ctx.firstName || '').toLowerCase();
  const last = (ctx.lastName || '').toLowerCase();

  // If person has both first & last name, require last name AND (first name OR handle/initial)
  // so generic first-name celebrity matches (like "Pulkit Samrat") are excluded.
  if (first && last) {
    const hasLast = haystack.includes(last);
    const hasFirst = haystack.includes(first);
    const hasJoined = compactHaystack.includes(`${first}${last}`);
    if (hasJoined || (hasFirst && hasLast)) return true;
    // Allow social handles that contain last name + first initial or career/city match
    if (hasLast) {
      const hasCareerOrCity = [...ctx.careerTokens, ...ctx.cityHints].some((t) =>
        haystack.includes(t.toLowerCase())
      );
      return hasCareerOrCity;
    }
    return false;
  }

  // Single-word name fallback
  if (ctx.cleanName) {
    return haystack.includes(ctx.cleanName.toLowerCase());
  }
  return true;
}

function scoreCandidate(item, ctx) {
  const haystack = `${item.title} ${item.snippet} ${item.url}`.toLowerCase();
  const compactHaystack = haystack.replace(/[^a-z0-9]/g, '');
  let score = 0;
  const matchedSignals = [];

  if (
    (ctx.cleanName && haystack.includes(ctx.cleanName.toLowerCase())) ||
    (ctx.firstName && ctx.lastName && compactHaystack.includes(`${ctx.firstName}${ctx.lastName}`.toLowerCase()))
  ) {
    score += 45;
    matchedSignals.push('Exact Name');
  } else {
    if (ctx.firstName && haystack.includes(ctx.firstName.toLowerCase())) {
      score += 20;
      matchedSignals.push('First Name');
    }
    if (ctx.lastName && haystack.includes(ctx.lastName.toLowerCase())) {
      score += 25;
      matchedSignals.push('Last Name');
    }
  }

  for (const token of ctx.careerTokens) {
    if (token.length >= 2 && haystack.includes(token.toLowerCase())) {
      score += 15;
      matchedSignals.push(token);
    }
  }

  for (const city of ctx.cityHints) {
    if (haystack.includes(city.toLowerCase())) {
      score += 12;
      matchedSignals.push(city);
    }
  }

  const confidence = score >= 60 ? 'high' : score >= 40 ? 'medium' : 'low';
  return { score, confidence, matchedSignals: Array.from(new Set(matchedSignals)).slice(0, 5) };
}

async function fetchSerperGoogle(query) {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q: query, num: 8, gl: 'in' }),
      signal: controller.signal,
    });
    if (!res.ok) return { results: [], blocked: false };
    const data = await res.json();
    const results = (data.organic || []).map((item) => ({
      title: item.title || '',
      url: item.link || '',
      snippet: item.snippet || '',
      source: 'Google (Serper)',
    }));
    return { results, blocked: false };
  } catch {
    return { results: [], blocked: false };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDuckDuckGoHtml(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok || res.status === 202) {
      return { results: [], blocked: res.status === 202 || res.status === 403 || res.status === 429 };
    }
    const html = await res.text();

    // Detect bot challenge cleanly without attempting any bypass
    if (/anomaly\.js|challenge|captcha|are you a robot/i.test(html)) {
      return { results: [], blocked: true };
    }

    const results = [];
    const blockRegex = /<div class="result results_links[\s\S]*?<div class="clear"><\/div>\s*<\/div>\s*<\/div>/g;
    let matches = html.match(blockRegex);
    if (!matches || matches.length === 0) {
      matches = html.split(/(?=<div class="result results_links)/).slice(1);
    }
    for (const chunk of matches) {
      const linkMatch = chunk.match(/<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!linkMatch) continue;
      const url = unwrapRedirectUrl(decodeHtmlEntities(linkMatch[1]));
      const title = decodeHtmlEntities(linkMatch[2]);
      const snippetMatch = chunk.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div)>/);
      const snippet = decodeHtmlEntities(snippetMatch?.[1] || '');
      if (url && url.startsWith('http') && title) {
        results.push({ title, url, snippet, source: 'DuckDuckGo' });
      }
    }
    return { results, blocked: false };
  } catch {
    return { results: [], blocked: false };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBingRss(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss`, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok) return { results: [], blocked: false };
    const xml = await res.text();
    const results = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
      const item = match[1];
      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
      const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
      const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
      const title = decodeHtmlEntities(titleMatch?.[1] || '');
      const url = decodeHtmlEntities(linkMatch?.[1] || '');
      const snippet = decodeHtmlEntities(descMatch?.[1] || '');
      if (url && url.startsWith('http') && title) {
        results.push({ title, url, snippet, source: 'Bing' });
      }
    }
    return { results, blocked: false };
  } catch {
    return { results: [], blocked: false };
  } finally {
    clearTimeout(timer);
  }
}

async function runWebQuery(query, ctx) {
  // 1. If SERPER_API_KEY is configured in .env, use Google Search directly
  const serper = await fetchSerperGoogle(query);
  if (serper) return serper;

  // 2. Try Bing RSS and check if any results are actually relevant to the person
  const bing = await fetchBingRss(query);
  const relevantBing = bing.results.filter((r) => isRelevantToPerson(r, ctx));
  if (relevantBing.length > 0) return { results: relevantBing, blocked: false };

  // 3. Fallback to public DuckDuckGo HTML (respecting any rate limit / 202 cleanly)
  const ddg = await fetchDuckDuckGoHtml(query);
  return ddg;
}

export async function searchProfilesForBiodata(record) {
  const smartQueries = buildSmartQueries(record);
  const ctx = extractSearchContext(record);
  const qName = ctx.cleanName || ctx.displayName;

  if (!qName) {
    return {
      smartQueries,
      candidates: { linkedin: [], facebook: [], instagram: [], google: [] },
      note: 'No name available to search.',
      searchedAt: new Date().toISOString(),
    };
  }

  const topCareer = ctx.careerTokens.slice(0, 1).join(' ');

  const queryJobs = [
    { target: 'linkedin', query: `site:linkedin.com/in "${qName}"` },
    { target: 'facebook', query: `site:facebook.com "${qName}"` },
    { target: 'instagram', query: `site:instagram.com "${qName}"` },
    { target: 'google', query: `"${qName}" ${topCareer}`.trim() },
  ];

  const responses = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Run sequentially with a short polite pause so public search doesn't rate-limit bursts
  for (let i = 0; i < queryJobs.length; i++) {
    const job = queryJobs[i];
    if (i > 0 && !process.env.SERPER_API_KEY) {
      await sleep(550);
    }
    const res = await runWebQuery(job.query, ctx);
    responses.push({ ...job, ...res });
  }

  const buckets = {
    linkedin: new Map(),
    facebook: new Map(),
    instagram: new Map(),
    google: new Map(),
  };

  let anyBlocked = false;

  for (const resp of responses) {
    if (resp.blocked) anyBlocked = true;
    for (const item of resp.results) {
      if (!isRelevantToPerson(item, ctx)) continue;
      const bucketKey = classifyPlatform(item.url);
      const normUrl = item.url.replace(/\/+$/, '').split('?')[0];
      if (!buckets[bucketKey].has(normUrl)) {
        const scoring = scoreCandidate(item, ctx);
        buckets[bucketKey].set(normUrl, {
          ...item,
          platform: bucketKey,
          ...scoring,
        });
      }
    }
  }

  const sortAndLimit = (map) =>
    Array.from(map.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

  const candidates = {
    linkedin: sortAndLimit(buckets.linkedin),
    facebook: sortAndLimit(buckets.facebook),
    instagram: sortAndLimit(buckets.instagram),
    google: sortAndLimit(buckets.google),
  };

  const totalFound =
    candidates.linkedin.length +
    candidates.facebook.length +
    candidates.instagram.length +
    candidates.google.length;

  let note = `Found ${totalFound} public candidate link${totalFound === 1 ? '' : 's'}.`;
  if (totalFound === 0) {
    note = anyBlocked
      ? 'Search provider rate-limited automated requests. Use the 1-click search buttons below to open results directly in your browser and paste confirmed URLs.'
      : 'No direct public matches returned automatically. Try the 1-click smart search buttons below to inspect profiles directly.';
  }

  return {
    smartQueries,
    candidates,
    note,
    searchedAt: new Date().toISOString(),
  };
}
