"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const EINSCHALTEN_BASE = "https://einschalten.in";
function directMediaUrls(html) {
  const urls = [];
  const matches = String(html || "").match(/https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:[?#][^"'\\\s<>]*)?/gi) || [];
  for (const match of matches) {
    const url = match.replace(/&amp;/gi, "&");
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}
function getTmdbTitle(tmdbId) {
  return fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.original_title).catch(() => null);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId).then((title) => {
    if (!title) return [];
    return fetch(`${EINSCHALTEN_BASE}/search?q=${encodeURIComponent(title)}`).then((res) => res.text()).then((html) => {
      const pagePaths = [];
      const matches = html.match(/href=["'](\/stream\/[^"']+)["']/gi) || [];
      matches.forEach((match) => {
        const path = match.replace(/href=["']/, "").replace(/["']/, "");
        if (!pagePaths.includes(path)) pagePaths.push(path);
      });
      return Promise.all(pagePaths.map((path) =>
        fetch(`${EINSCHALTEN_BASE}${path}`).then((response) => response.text())
      )).then((pages) => [].concat(...pages.map((page) => directMediaUrls(page).map((url) => {
        const format = new URL(url).pathname.match(/\.(m3u8|mp4|mpd)$/i)[1].toLowerCase();
        return {
          name: "Einschalten.in",
          title: `${title} • Einschalten`,
          url,
          quality: `Auto • ${format.toUpperCase()}`,
          format,
          language: "Deutsch"
        };
      }))));
    }).catch(() => []);
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
