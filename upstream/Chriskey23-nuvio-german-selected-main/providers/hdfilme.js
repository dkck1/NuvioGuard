"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://hdfilme.ceo";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": `${BASE}/` };

async function tmdbTitle(id) {
  const response = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_KEY}&language=de-DE`);
  if (!response.ok) throw new Error(`TMDB returned ${response.status}`);
  const data = await response.json();
  return data.title || data.original_title || null;
}
function absoluteUrl(url) {
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE}${url.startsWith("/") ? "" : "/"}${url}`;
}
function directUrls(html) {
  const urls = [];
  const regex = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:[?#][^"'\\\s<>]*)?/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const url = match[0].replace(/&amp;/gi, "&");
    if (!urls.includes(url)) urls.push(url);
  }
  return urls;
}
async function getStreams(tmdbId) {
  try {
    const title = await tmdbTitle(tmdbId);
    if (!title) return [];
    const search = await fetch(`${BASE}/?story=${encodeURIComponent(title)}&do=search&subaction=search`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const html = await search.text();
    const links = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?<h(?:2|3)[^>]*>([\s\S]*?)<\/h(?:2|3)>/gi)]
      .map((match) => ({ url: absoluteUrl(match[1]), title: match[2].replace(/<[^>]*>/g, " ").trim() }))
      .filter((item) => item.title);
    const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const page = links.find((item) => item.title.toLowerCase().replace(/[^a-z0-9]/g, "") === wanted) || links[0];
    if (!page) return [];
    const detail = await fetch(page.url, { headers: HEADERS });
    if (!detail.ok) throw new Error(`Title page returned ${detail.status}`);
    const urls = directUrls(await detail.text());
    return urls.map((url) => {
      const format = /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4";
      return { name: "HDFilme", title: `${title} • HDFilme`, url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS };
    });
  } catch (error) {
    console.error(`[HDFilme] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
