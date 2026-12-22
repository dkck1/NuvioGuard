"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://cine.to";
const HEADERS = {
  "User-Agent": "Mozilla/5.0",
  "Referer": `${BASE}/`,
  "Origin": BASE,
  "Accept": "application/json, text/javascript, */*; q=0.01",
  "X-Requested-With": "XMLHttpRequest",
  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
};
async function getMeta(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const res = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE&append_to_response=external_ids`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return { title: data.title || data.name || data.original_title, year: (data.release_date || data.first_air_date || "").slice(0, 4) };
}
async function postJson(path, values) {
  const body = Object.keys(values).map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(values[key])}`).join("&");
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: HEADERS, body });
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
}
async function getStreams(tmdbId, mediaType) {
  if (mediaType === "tv" || mediaType === "series") return [];
  try {
    const meta = await getMeta(tmdbId, mediaType);
    if (!meta.title) return [];
    const search = await postJson("/request/search", {
      kind: "all",
      genre: "",
      rating: "0",
      year: meta.year || "0",
      term: meta.title,
      language: "2",
      page: "1",
      count: "12"
    });
    if (!search.status || !Array.isArray(search.entries)) return [];
    const wanted = meta.title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const entry = search.entries.find((item) => String(item.title || "").toLowerCase().replace(/[^a-z0-9]/g, "") === wanted)
      || search.entries[0];
    if (!entry || !(entry.imdb || entry.id)) return [];
    const id = (`0000000${String(entry.imdb || entry.id).replace(/^tt/, "")}`).slice(-7);
    const links = await postJson("/request/links", { ID: id, lang: "2" });
    if (!links.status || !links.links || typeof links.links !== "object") return [];
    const urls = [];
    for (const [hoster, values] of Object.entries(links.links)) {
      if (!Array.isArray(values)) continue;
      for (const mirror of values.slice(1)) {
        const url = `${BASE}/out/${encodeURIComponent(mirror)}`;
        if (!urls.some((item) => item.url === url)) urls.push({
          name: `Cine • ${hoster}`,
          title: `${meta.title} • ${hoster}`,
          url,
          quality: values[0] === "3" ? "HD • Link" : "Auto • Link",
          format: "url",
          language: "Deutsch",
          headers: { ...HEADERS, Referer: `${BASE}/` }
        });
      }
    }
    return urls;
  } catch (error) {
    console.log(`[Cine] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
