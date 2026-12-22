"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://getmoviez.cc";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
async function getMeta(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE&append_to_response=external_ids`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return {
    title: data.title || data.name || data.original_title || null,
    imdbId: data.imdb_id || (data.external_ids && data.external_ids.imdb_id) || null
  };
}
function extractUrls(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?|<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const url = match[1] || match[0];
    if (!/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  const mediaUrls = urls.filter((url) => /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(String(url).replace(/&amp;/g, "&")));
  return mediaUrls.map((url) => ({
    name: "GetMoviez",
    title: `${title} • GetMoviez`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:\?|$)/i.test(url) ? "m3u8" : /\.mp4(?:\?|$)/i.test(url) ? "mp4" : "url",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function getStreams(tmdbId, mediaType) {
  try {
    const meta = await getMeta(tmdbId, mediaType);
    if (!meta.title || !meta.imdbId) return [];
    const section = mediaType === "tv" || mediaType === "series" ? "tv" : "movies";
    const pageUrl = `${BASE}/${section}/${encodeURIComponent(meta.imdbId)}`;
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    return extractUrls(await page.text(), page.url || pageUrl, meta.title);
  } catch (error) {
    console.log(`[GetMoviez] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
