"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const MAIN = "https://huhu.to";
const API = "https://mhub.mx";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${MAIN}/` };

async function getJson(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

async function getStreams(tmdbId, mediaType) {
  try {
    const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
    const tmdb = await getJson(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_KEY}&language=de-DE`);
    const title = tmdb.title || tmdb.name || tmdb.original_title;
    if (!title) return [];
    const movies = await getJson(`${API}/tmdb/catalog/video/movie.json?search=${encodeURIComponent(title)}&language=de`);
    const series = await getJson(`${API}/tmdb/catalog/series/series.json?search=${encodeURIComponent(title)}&language=de`);
    const items = mediaType === "tv" || mediaType === "series" ? series.items || [] : movies.items || [];
    const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const item = items.find((entry) => String(entry.name || "").toLowerCase().replace(/[^a-z0-9]/g, "") === wanted) || items[0];
    if (!item) return [];
    if (item.type === "live") {
      const resolved = await getJson(`${MAIN}/live/resolve?url=${encodeURIComponent(`${MAIN}/live/play/${item.id}`)}`);
      if (!resolved.url) return [];
      return [{ name: "Huhu", title: `${resolved.name || title} • Huhu`, url: resolved.url, quality: "Auto • HLS", format: "m3u8", language: "Deutsch", headers: HEADERS }];
    }
    const catalogType = item.type === "series" ? "series" : "video";
    const detail = await getJson(`${API}/tmdb/item/${catalogType === "series" ? "series" : "video"}/tmdb:${item.id}.json?ids=tmdb:${item.id}&language=de`);
    if (mediaType === "tv" || mediaType === "series") {
      const catalogs = (detail.catalogs || []).filter((entry) => String(entry.id || "").startsWith("season_"));
      const results = [];
      for (const season of catalogs) {
        const seasonData = await getJson(`${API}/tmdb/catalog/video/${season.id}.json`);
        for (const episode of seasonData.items || []) {
          if (episode.videos && episode.videos.length) {
            for (const video of episode.videos) {
              if (!/^https?:/.test(video.url || "")) continue;
              const format = /\.m3u8(?:[?#]|$)/i.test(video.url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(video.url) ? "mpd" : "mp4";
              results.push({ name: "Huhu", title: `${detail.name || title} S${episode.season || ""}E${episode.episode || ""} • Huhu`, url: video.url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS });
            }
          }
        }
      }
      return results;
    }
    const urls = (detail.videos || []).map((video) => video.url).filter((url) => /^https?:/.test(url || ""));
    return urls.map((url) => {
      const format = /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4";
      return { name: "Huhu", title: `${detail.name || title} • Huhu`, url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS };
    });
  } catch (error) {
    console.error(`[Huhu] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
