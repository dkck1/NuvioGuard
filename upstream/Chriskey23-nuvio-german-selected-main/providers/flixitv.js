"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://flixitv-stream.eu";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/` };

async function tmdbTitle(id, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  const response = await fetch(`https://api.themoviedb.org/3/${type}/${id}?api_key=${TMDB_KEY}&language=de-DE`);
  if (!response.ok) throw new Error(`TMDB returned ${response.status}`);
  const data = await response.json();
  return data.title || data.name || data.original_title || null;
}

function absoluteUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}

function directUrls(html) {
  const urls = [];
  const regex = /(?:https?:)?\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:[?#][^"'\\\s<>]*)?|<(?:iframe|source)\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const url = absoluteUrl(match[1] || match[0]);
    if (!/youtube\.com/i.test(url) && !urls.includes(url) && /\.(?:m3u8|mp4|mpd)(?:[?#]|$)/i.test(url)) urls.push(url);
  }
  return urls;
}

async function getStreams(tmdbId, mediaType) {
  try {
    const title = await tmdbTitle(tmdbId, mediaType);
    if (!title) return [];
    const body = `srh=${encodeURIComponent(title)}`;
    const response = await fetch(`${BASE}/search/`, { method: "POST", headers: { ...HEADERS, "Content-Type": "application/x-www-form-urlencoded" }, body });
    if (!response.ok) throw new Error(`Search returned ${response.status}`);
    const html = await response.text();
    const links = [...html.matchAll(/<a\b[^>]*class=["'][^"']*card-link[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>/gi)]
      .map((match) => absoluteUrl(match[1]))
      .filter((url, index, list) => list.indexOf(url) === index);
    const pageUrl = links.find((url) => url.includes("/watch")) || links[0];
    if (!pageUrl) return [];
    const page = await fetch(pageUrl, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    const urls = directUrls(await page.text());
    return urls.map((url) => {
      const format = /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4";
      return { name: "FlixiTV", title: `${title} • FlixiTV`, url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS };
    });
  } catch (error) {
    console.error(`[FlixiTV] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
