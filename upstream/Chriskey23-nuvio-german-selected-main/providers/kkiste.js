"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://kkiste.eu";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/` };
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function normalized(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function normalizeStreamUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.replace(/&amp;/gi, "&"), BASE);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}
function getMediaFormat(value) {
  let pathname;
  try {
    pathname = new URL(value).pathname;
  } catch {
    return null;
  }
  const match = pathname.match(/\.(m3u8|mp4|mpd)$/i);
  return match ? match[1].toLowerCase() : null;
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const type = mediaType === "tv" || mediaType === "series" ? "tvseries" : "movies";
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const browseUrl = `${BASE}/data/browse/?lang=2&keyword=${encodeURIComponent(title)}&year=&type=${type}&page=1`;
    const search = await fetch(browseUrl, { headers: { ...HEADERS, Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const data = await search.json();
    const movies = Array.isArray(data.movies) ? data.movies : [];
    const wanted = normalized(title);
    const item = movies.find((movie) => normalized(movie.title).includes(wanted) || wanted.includes(normalized(movie.title)));
    if (!item || !item._id) return [];
    const watch = await fetch(`${BASE}/data/watch/?_id=${encodeURIComponent(item._id)}`, {
      headers: { ...HEADERS, Accept: "application/json", "X-Requested-With": "XMLHttpRequest", Referer: browseUrl }
    });
    if (!watch.ok) throw new Error(`Watch endpoint returned ${watch.status}`);
    const watchData = await watch.json();
    const streams = Array.isArray(watchData.streams) ? watchData.streams : [];
    const seen = new Set();
    const results = [];
    for (const stream of streams) {
      if (seasonNum && (Number(stream.s) !== Number(seasonNum) || Number(stream.e) !== Number(episodeNum))) continue;
      const url = normalizeStreamUrl(stream.stream);
      if (!url) continue;
      const format = getMediaFormat(url);
      if (!format || seen.has(url)) continue;
      seen.add(url);
      results.push({
        name: `KKiste • ${stream.hoster || "Stream"}`,
        title: `${title}${seasonNum ? ` S${seasonNum}E${episodeNum}` : ""} • KKiste`,
        url,
        quality: stream.release || "Auto • Link",
        format,
        language: watchData.lang === "3" ? "Englisch" : "Deutsch",
        headers: { ...HEADERS, Referer: browseUrl }
      });
    }
    return results;
  } catch (error) {
    console.log(`[KKiste] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
