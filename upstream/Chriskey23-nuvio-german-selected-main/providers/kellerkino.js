"use strict";
const TMDB_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://www.kellerkino.com";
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
    if (!urls.includes(match[0])) urls.push(match[0]);
  }
  return urls;
}
async function getStreams(tmdbId) {
  try {
    const title = await tmdbTitle(tmdbId);
    if (!title) return [];
    const search = await fetch(`${BASE}/seite/1/?s=${encodeURIComponent(title)}`, { headers: HEADERS });
    if (!search.ok) throw new Error(`Search returned ${search.status}`);
    const html = await search.text();
    const items = [...html.matchAll(/<article\b[^>]*class=["'][^"']*movie-card[^"']*["'][\s\S]*?<h2[^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)]
      .map((match) => ({ url: absoluteUrl(match[1]), title: match[2].replace(/<[^>]*>/g, " ").trim() }));
    const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    const item = items.find((entry) => entry.title.toLowerCase().replace(/[^a-z0-9]/g, "") === wanted) || items[0];
    if (!item) return [];
    const page = await fetch(item.url, { headers: HEADERS });
    if (!page.ok) throw new Error(`Title page returned ${page.status}`);
    const pageHtml = await page.text();
    const direct = directUrls(pageHtml);
    const iframeMatch = pageHtml.match(/<iframe\b[^>]*(?:src|data-src)=["']([^"']+)["']/gi) || [];
    const iframeUrls = iframeMatch.map((tag) => absoluteUrl((tag.match(/(?:src|data-src)=["']([^"']+)["']/i) || [])[1]));
    const resolved = [];
    for (const iframeUrl of iframeUrls) {
      try {
        const response = await fetch(iframeUrl, { headers: { ...HEADERS, Referer: item.url } });
        if (response.ok) resolved.push(...directUrls(await response.text()));
      } catch {}
    }
    const urls = [...new Set(direct.concat(resolved))];
    return urls.map((url) => {
      const format = /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4";
      return { name: "Kellerkino", title: `${item.title || title} • Kellerkino`, url, quality: `Auto • ${format.toUpperCase()}`, format, language: "Deutsch", headers: HEADERS };
    });
  } catch (error) {
    console.error(`[Kellerkino] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
