"use strict";
const HEADERS = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/142 Safari/537.36" };

let sessionData = null;
async function getJson(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...HEADERS, ...(options.headers || {}) } });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}
async function boot() {
  if (sessionData) return sessionData;
  const params = new URLSearchParams({
    appName: "web",
    appVersion: "9.22.0",
    deviceVersion: "142.0.0",
    deviceModel: "web",
    deviceMake: "firefox",
    clientID: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    clientModelNumber: "1.0.0"
  });
  const data = await getJson(`https://boot.pluto.tv/v4/start?${params}`);
  sessionData = { token: data.sessionToken, servers: data.servers };
  return sessionData;
}
function stitchedUrl(stitched, servers) {
  if (!stitched || !stitched.path) return null;
  const type = stitched.type || "hls";
  const base = type === "dash" || type === "mpd" ? servers.stitcherDash : servers.stitcher;
  return { url: `${base}/v2${stitched.path}`, format: type === "dash" || type === "mpd" ? "mpd" : "m3u8" };
}
async function getStreams(tmdbId, mediaType) {
  try {
    const { token, servers } = await boot();
    const auth = { Authorization: `Bearer ${token}` };
    let title = null;
    const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
    const tmdb = await getJson(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=439c478a771f35c05022f9feabcca01c&language=de-DE`).catch(() => null);
    title = tmdb && (tmdb.title || tmdb.name || tmdb.original_title);
    if (!title) return [];
    const search = await getJson(`${servers.search}/v1/search?q=${encodeURIComponent(title)}&limit=100`, { headers: auth });
    const ids = (search.data || []).map((item) => item.id).filter(Boolean);
    if (!ids.length) return [];
    const details = await getJson(`${servers.vod}/v4/vod/items?ids=${encodeURIComponent(ids.join(","))}`, { headers: auth });
    const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const item = (details || []).find((entry) => String(entry.name || "").toLowerCase().replace(/[^a-z0-9]/g, "") === wanted) || details[0];
    if (!item) return [];
    const stitched = stitchedUrl(item.stitched, servers);
    if (!stitched) return [];
    return [{ name: "PlutoTV", title: `${item.name || title} • PlutoTV`, url: stitched.url, quality: `Auto • ${stitched.format.toUpperCase()}`, format: stitched.format, language: "Deutsch", headers: { ...HEADERS, ...auth } }];
  } catch (error) {
    console.error(`[PlutoTV] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
