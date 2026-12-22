"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://filmfrei24.com";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/` };

async function tmdbTitle(id) {
  const response = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_KEY}&language=de-DE`);
  if (!response.ok) throw new Error(`TMDB returned ${response.status}`);
  const data = await response.json();
  return data.title || data.original_title || null;
}

async function getStreams(tmdbId) {
  try {
    const title = await tmdbTitle(tmdbId);
    if (!title) return [];
    const response = await fetch(`${BASE}/beta/api.php?q=catalog&part=core`, { headers: HEADERS });
    if (!response.ok) throw new Error(`Catalog returned ${response.status}`);
    const catalog = await response.json();
    const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const film = (catalog.films || []).find((item) => String(item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "") === wanted)
      || (catalog.films || []).find((item) => String(item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "").includes(wanted));
    if (!film) return [];
    const play = await fetch(`${BASE}/beta/api.php?q=play&type=f&id=${encodeURIComponent(film.id)}`, { headers: HEADERS });
    if (!play.ok) throw new Error(`Play returned ${play.status}`);
    const data = await play.json();
    if (!/^https?:\/\/.+\.(?:m3u8|mp4|mpd)(?:[?#].*)?$/i.test(data.src || "")) return [];
    const format = /\.m3u8(?:[?#]|$)/i.test(data.src) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(data.src) ? "mpd" : "mp4";
    return [{ name: "FilmFrei24", title: `${data.title || title} • FilmFrei24`, url: data.src, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS }];
  } catch (error) {
    console.error(`[FilmFrei24] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
