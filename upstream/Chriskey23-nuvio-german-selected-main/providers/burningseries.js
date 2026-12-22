"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const BASE = "https://bs.cine.to";
const HEADERS = { "User-Agent": "Mozilla/5.0", "Referer": BASE };
function absoluteUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${BASE}/${url.replace(/^\/+/, "")}`;
}
async function getTitle(tmdbId) {
  const res = await fetch(`https://api.themoviedb.org/3/tv/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`);
  if (!res.ok) throw new Error(`TMDB returned ${res.status}`);
  const data = await res.json();
  return data.name || data.original_name || null;
}
function matchingSeries(html, title) {
  const wanted = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = [];
  const re = /<a\b[^>]*href=["']([^"']*serie\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const text = (m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
      || (m[0].match(/title=["']([^"']+)/i) || [])[1] || "");
    const searchable = `${text} ${m[1]}`.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (searchable.includes(wanted)) {
      matches.push(absoluteUrl(m[1]));
    }
  }
  return [...new Set(matches)];
}
function streamUrls(html, pageUrl, title) {
  const urls = [];
  const re = /https?:\/\/[^"'\\\s<>]+?\.(?:m3u8|mp4|mpd)(?:\?[^"'\\\s<>]*)?/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const url = absoluteUrl(match[0]);
    if (url && !/youtube\.com/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls.map((url) => ({
    name: "BurningSeries",
    title: `${title} • BurningSeries`,
    url,
    quality: "Auto • Stream",
    format: /\.m3u8(?:[?#]|$)/i.test(url) ? "m3u8" : /\.mpd(?:[?#]|$)/i.test(url) ? "mpd" : "mp4",
    language: "Deutsch",
    headers: { ...HEADERS, Referer: pageUrl }
  }));
}
async function getStreams(tmdbId, mediaType, seasonNum, episodeNum) {
  if (mediaType !== "tv" && mediaType !== "series") return [];
  try {
    const title = await getTitle(tmdbId);
    if (!title) return [];
    const listing = await fetch(`${BASE}/andere-serien`, { headers: HEADERS });
    if (!listing.ok) throw new Error(`Series list returned ${listing.status}`);
    const pages = matchingSeries(await listing.text(), title);
    if (!pages.length) return [];
    let pageUrl = pages[0];
    if (seasonNum) pageUrl = `${pageUrl}/${seasonNum}/de`;
    const detailUrl = pageUrl;
    const detail = await fetch(detailUrl, { headers: HEADERS });
    if (!detail.ok) throw new Error(`Series page returned ${detail.status}`);
    const html = await detail.text();
    if (episodeNum) {
      const links = html.match(/href=["'][^"']*\/?serie\/[^"']+\/\d+\/\d+-[^"']+\/[a-z]+["']/gi) || [];
      const selected = links.find((item) => new RegExp(`/${seasonNum}/${episodeNum}-`, "i").test(item));
      const href = selected && selected.match(/href=["']([^"']+)["']/i);
      if (href) pageUrl = absoluteUrl(href[1]);
    }
    const episodePage = pageUrl === detailUrl ? html : await (await fetch(pageUrl, { headers: HEADERS })).text();
    return streamUrls(episodePage, pageUrl, title);
  } catch (error) {
    console.log(`[BurningSeries] ${error.message}`);
    return [];
  }
}
if (typeof module !== "undefined") module.exports = { getStreams };
