"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://aether.ist";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
const PROVIDERS = [
  { name: "Link", base: "https://link.aether.cx", tvSegment: "tv" },
  { name: "Vidy", base: "https://vidy.aether.cx", tvSegment: "tv" },
  { name: "Nebula", base: "https://nebula.aether.cx", tvSegment: "tv" },
  { name: "Meridian", base: "https://meridian.aether.cx", tvSegment: "show" },
  { name: "Tiki", base: "https://tiki.aether.cx", tvSegment: "tv" },
  { name: "Lul", base: "https://lul.aether.cx", tvSegment: "tv" }
];
const FAST_BASE = "https://fast.aether.cx";
async function getTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.title || data.name || data.original_title || null;
}
function playableUrls(payload, pageUrl, title, sourceName) {
  const urls = [];
  const collect = (value) => {
    if (typeof value === "string") {
      if (/^https?:\/\/.+\.(?:m3u8|mp4|mpd)(?:[?#].*)?$/i.test(value) && !urls.includes(value)) {
        urls.push(value);
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, nested] of Object.entries(value)) {
        if (/^(url|file|stream|src|link)$/i.test(key)) collect(nested);
        else if (Array.isArray(nested) || (nested && typeof nested === "object")) collect(nested);
      }
    }
  };
  collect(payload);
  return urls.map((url) => ({
    name: `Aether • ${sourceName}`,
    title: `${title} • Aether • ${sourceName}`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function fetchProvider(url) {
  try {
    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("json")) return null;
    return await response.json();
  } catch {
    return null;
  }
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  try {
    const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
    if (type === "tv" && (!seasonNum || !episodeNum)) return [];
    const title = await getTitle(tmdbId, mediaType);
    if (!title) return [];
    const tasks = PROVIDERS.map((provider) => {
      const path = type === "tv"
        ? `/${provider.tvSegment}/${tmdbId}/${seasonNum}/${episodeNum}`
        : `/movie/${tmdbId}`;
      const suffixes = provider.name === "Nebula" ? ["?ser=tik", "?ser=cf"] : [""];
      return Promise.all(suffixes.map(async (suffix) => ({
        name: provider.name,
        json: await fetchProvider(`${provider.base}${path}${suffix}`)
      })));
    });
    const fastPath = type === "tv"
      ? `/scrape?type=show&tmdbId=${tmdbId}&season=${seasonNum}&episode=${episodeNum}`
      : `/scrape?type=movie&tmdbId=${tmdbId}`;
    tasks.push(fetchProvider(`${FAST_BASE}${fastPath}`).then((json) => [{ name: "Fast", json }]));
    const results = (await Promise.all(tasks)).flat();
    return results.flatMap(({ name, json }) => playableUrls(json, `${BASE}/`, title, name));
  } catch (error) {
    console.log(`[Aether] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
