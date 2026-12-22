"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://anime-base.net";
const HEADERS = {
  "User-Agent": "Mozilla/5.0",
  "Referer": BASE,
  "Origin": BASE,
  "Content-Type": "application/json"
};
async function getTitle(tmdbId) {
  const res = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.name || data.original_name || data.original_title || null;
}
function isDirectMediaUrl(url) {
  return /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(String(url || "").replace(/&amp;/g, "&"));
}
function directLinks(html, pageUrl, title) {
  const urls = [];
  const regexes = [
    /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?/gi,
    /data-streamlink=["']([^"']+)["']/gi,
    /<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi
  ];
  for (const regex of regexes) {
    let match;
    while ((match = regex.exec(html)) !== null) {
      let url = match[1] || match[0];
      if (/^\/\//.test(url)) url = `https:${url}`;
      else if (/^\//.test(url)) url = `${BASE}${url}`;
      if (!urls.includes(url) && !/youtube\.com/i.test(url)) urls.push(url);
    }
  }
  return urls.filter(isDirectMediaUrl).map((url) => ({
    name: "AnimeBase",
    title: `${title} • AnimeBase`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl || BASE }
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  if (mediaType !== "tv" && mediaType !== "series" && mediaType !== "anime") return [];
  try {
    const title = await getTitle(tmdbId);
    if (!title) return [];
    const search = await fetch(`${BASE}/api/search`, {
      method: "POST",
      headers: HEADERS,
      body: JSON.stringify({ query: title })
    });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const data = await search.json();
    const entries = Array.isArray(data.series) ? data.series.filter((item) => item.category === "anime") : [];
    const normalized = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const entry = entries.find((item) => String(item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(normalized))
      || entries[0];
    if (!entry || !entry.nameSlug) return [];
    const pageUrl = `${BASE}/anime/${encodeURIComponent(entry.nameSlug)}`;
    const page = await fetch(pageUrl, { headers: { "User-Agent": HEADERS["User-Agent"], "Referer": BASE } });
    if (!page.ok) throw new Error(`Anime page returned ${page.status}`);
    return directLinks(await page.text(), pageUrl, entry.name || title);
  } catch (error) {
    console.log(`[AnimeBase] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
