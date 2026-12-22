"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://streamkiste.blog/streamkiste";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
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
  if (url.startsWith("//")) return `https:${url}`;
  if (url.startsWith("/")) return `https://streamkiste.blog${url}`;
  return `${BASE}/${url}`;
}
function isDirectMediaUrl(url) {
  return /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(String(url || "").replace(/&amp;/g, "&"));
}
function resultPages(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const pages = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = absoluteUrl(m[1]);
    const text = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    const normalized = `${text} ${url}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (url.startsWith("https://streamkiste.blog/") && normalized.includes(wanted) && !pages.includes(url)) pages.push(url);
  }
  return pages;
}
function streamLinks(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?|<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const url = absoluteUrl(m[1] || m[0]);
    if (!/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls.filter(isDirectMediaUrl).map((url) => ({
    name: "StreamKiste",
    title: `${title} • StreamKiste`,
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
    const query = encodeURIComponent(title);
    const searchUrls = [
      `${BASE}/?s=${query}`,
      `${BASE}?s=${query}`,
      `${BASE}/?search=${query}`
    ];
    let pages = [];
    for (const url of searchUrls) {
      const response = await fetch(url, { headers: HEADERS });
      if (!response.ok) continue;
      pages = resultPages(await response.text(), title);
      if (pages.length) break;
    }
    if (!pages.length) return [];
    const pageUrl = pages[0];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    return streamLinks(await page.text(), pageUrl, title);
  } catch (error) {
    console.log(`[StreamKiste] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
