"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://www.anime-loads.org";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };

function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function cleanText(value) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}
function isDirectMediaUrl(url) {
  return /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(String(url || "").replace(/&amp;/g, "&"));
}
async function getTitle(tmdbId) {
  const res = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.name || data.original_name || data.original_title || null;
}
function linksFrom(html) {
  const links = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const url = absoluteUrl(match[1]);
    if (/\/anime-series\//i.test(url) || /\/anime\//i.test(url)) {
      links.push({ url, text: cleanText(match[2]) });
    }
  }
  return links;
}
function playableLinks(html, pageUrl, title) {
  const urls = [];
  const patterns = [
    /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?/gi,
    /<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(html)) !== null) {
      const url = absoluteUrl(match[1] || match[0]);
      if (url && !urls.includes(url) && !/youtube\.com/i.test(url)) urls.push(url);
    }
  }
  return urls.filter(isDirectMediaUrl).map((url) => ({
    name: "AnimeLoads",
    title: `${title} • AnimeLoads`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: HEADERS
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  if (mediaType !== "tv" && mediaType !== "series" && mediaType !== "anime") return [];
  try {
    const title = await getTitle(tmdbId);
    if (!title) return [];
    const search = await fetch(`${BASE}/search/page/1?q=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const pages = linksFrom(await search.text());
    const normalized = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const page = pages.find((item) => item.text.toLowerCase().replace(/[^a-z0-9]/g, "").includes(normalized))
      || pages[0];
    if (!page) return [];
    let pageUrl = page.url;
    if (seasonNum && episodeNum) {
      const detail = await fetch(pageUrl, { headers: HEADERS });
      if (!detail.ok) throw new Error(`Anime page returned ${detail.status}`);
      const html = await detail.text();
      const epLinks = html.match(/<a\b[^>]*class=["'][^"']*list-group-item[^"']*["'][^>]*>[\s\S]*?<\/a>/gi) || [];
      const wanted = epLinks.find((link) => {
        const n = link.match(/(?:Ep\.?\s*)?(\d+(?:\.\d+)?)/i);
        return n && Number(n[1]) === Number(episodeNum);
      });
      const href = wanted && wanted.match(/href=["']([^"']+)["']/i);
      if (href) pageUrl = absoluteUrl(href[1]);
    }
    const response = await fetch(pageUrl, { headers: HEADERS });
    if (!response.ok) throw new Error(`Episode page returned ${response.status}`);
    return playableLinks(await response.text(), pageUrl, title);
  } catch (error) {
    console.log(`[AnimeLoads] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
