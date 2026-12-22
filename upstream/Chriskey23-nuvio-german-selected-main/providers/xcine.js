"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const XCINE_BASE = "https://xcine.ru";
function getMediaFileName(url) {
  const path = String(url || "").split("?")[0].split("#")[0];
  const fileName = path.substring(path.lastIndexOf("/") + 1);
  return /\.(?:mp4|m3u8|mpd|webm|mov|mkv)$/i.test(fileName) ? fileName : null;
}
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    return fetch(`${XCINE_BASE}/search?q=${encodeURIComponent(title)}`).then((res) => res.text()).then((html) => {
      const streams = [];
      const matches = html.match(/https?:\/\/[^"'\s]+\.(?:m3u8|mp4)/gi);
      if (matches) {
        matches.forEach((url) => {
          const fileName = getMediaFileName(url);
          streams.push({
          name: fileName ? `XCine / Movie4k • ${fileName}` : "XCine / Movie4k",
            title: `${title} (German Stream)`,
            url,
          quality: `Auto • ${url.endsWith(".m3u8") ? "HLS" : "MP4"}`,
          format: url.endsWith(".m3u8") ? "m3u8" : "mp4",
          language: "Deutsch",
          filename: fileName
          });
        });
      }
      return streams;
    }).catch(() => []);
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
