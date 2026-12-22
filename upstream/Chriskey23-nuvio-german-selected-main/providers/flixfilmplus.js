"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://www.flixfilmplus.de";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/browse` };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function isDirectMediaUrl(url) {
  return /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(String(url || "").replace(/&amp;/g, "&"));
}
function candidatePages(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const results = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = absoluteUrl(m[1]);
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const normalized = `${text} ${url}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (url.startsWith(BASE) && normalized.includes(wanted) && !results.includes(url)) results.push(url);
  }
  return results;
}
function streamsFrom(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?|<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = absoluteUrl(m[1] || m[0]);
    if (url && !/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls.filter(isDirectMediaUrl).map((url) => ({
    name: "FlixFilmPlus",
    title: `${title} • FlixFilmPlus`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function getStreams(tmdbId, mediaType) {
  try {
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const urls = [
      `${BASE}/browse?search=${encodeURIComponent(title)}`,
      `${BASE}/browse?q=${encodeURIComponent(title)}`
    ];
    let pages = [];
    for (const url of urls) {
      const response = await fetch(url, { headers: HEADERS });
      if (!response.ok) continue;
      pages = candidatePages(await response.text(), title);
      if (pages.length) break;
    }
    if (!pages.length) return [];
    const pageUrl = pages[0];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    return streamsFrom(await page.text(), pageUrl, title);
  } catch (error) {
    console.log(`[FlixFilmPlus] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
