"use strict";
const GERMAN_M3U = "https://iptv-org.github.io/iptv/languages/de.m3u";
const ALL_M3U = "https://iptv-org.github.io/iptv/index.m3u";
const HEADERS = { "User-Agent": "Mozilla/5.0" };

function parseM3u(text) {
  const items = [];
  let title = null;
  let attrs = {};
  for (const line of String(text || "").split(/\r?\n/)) {
    const value = line.trim();
    if (value.startsWith("#EXTINF")) {
      title = value.split(",").pop().trim();
      attrs = {};
      for (const match of value.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[match[1]] = match[2];
    } else if (value && !value.startsWith("#") && title) {
      const url = value.split("|")[0].trim();
      items.push({ title, url, logo: attrs["tvg-logo"] || null, group: attrs["group-title"] || null });
      title = null;
    }
  }
  return items;
}

async function getStreams(tmdbId, mediaType, season, episode) {
  if (mediaType !== "live" && mediaType !== "tv") return [];
  try {
    let query = "";
    if (tmdbId) {
      const tmdb = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=439c478a771f35c05022f9feabcca01c&language=de-DE`).then((res) => res.ok ? res.json() : null).catch(() => null);
      query = tmdb && (tmdb.name || tmdb.original_name) || "";
    }
    const response = await fetch(query ? GERMAN_M3U : ALL_M3U, { headers: HEADERS });
    if (!response.ok) throw new Error(`Playlist returned ${response.status}`);
    const items = parseM3u(await response.text());
    const wanted = query.toLowerCase().replace(/[^a-z0-9]/g, "");
    const matches = wanted
      ? items.filter((item) => item.title.toLowerCase().replace(/[^a-z0-9]/g, "").includes(wanted))
      : items;
    return matches.slice(0, 100).map((item) => {
      const format = /\.m3u8(?:[?#]|$)/i.test(item.url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(item.url) ? "mpd" : "mp4";
      return { name: "IPTV-Org", title: `${item.title} • IPTV-Org`, url: item.url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", logo: item.logo, headers: HEADERS };
    });
  } catch (error) {
    console.error(`[IPTV-Org] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
