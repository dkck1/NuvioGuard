"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://api.netzkino.de.simplecache.net";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": "https://www.netzkino.de/" };

async function getJson(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}
async function getTitle(id) {
  const data = await getJson(`https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_KEY}&language=de-DE`);
  return data.title || data.original_title || null;
}
async function getStreams(tmdbId) {
  try {
    const title = await getTitle(tmdbId);
    if (!title) return [];
    const search = await getJson(`${BASE}/capi-2.0a/search?q=${encodeURIComponent(title)}&d=www`);
    const post = (search.posts || []).find((item) => String(item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "") === title.toLowerCase().replace(/[^a-z0-9]/g, ""))
      || (search.posts || [])[0];
    if (!post) return [];
    const details = await getJson(`${BASE}/capi-2.0a/movies/${encodeURIComponent(post.id)}.json?d=www`);
    const streams = [];
    for (const slug of (details.customFields && details.customFields.streaming) || []) {
      const url = `https://pmd.netzkino-seite.netzkino.de/${slug}.mp4`;
      streams.push({ name: "Netzkino", title: `${details.title || title} • Netzkino`, url, quality: "Auto • MP4", format: "mp4", language: "Deutsch", headers: HEADERS });
    }
    return streams;
  } catch (error) {
    console.error(`[Netzkino] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
