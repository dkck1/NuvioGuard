"use strict";
const TMDB_API_KEY = "439c478a771f35c05022f9feabcca01c";
const KINOGER_BASE = "https://kinoger.com";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  "Referer": KINOGER_BASE
};
function getMediaFileName(url) {
  const path = String(url || "").split("?")[0].split("#")[0];
  const fileName = path.substring(path.lastIndexOf("/") + 1);
  return /\.(?:mp4|m3u8|mpd|webm|mov|mkv)$/i.test(fileName) ? fileName : null;
}
function getContentDispositionFileName(value) {
  const match = String(value || "").match(/filename\s*=\s*["']?([^"';]+)["']?/i);
  return match && /\.(?:mp4|m3u8|mpd|webm|mov|mkv)$/i.test(match[1]) ? match[1] : null;
}
function enrichFileName(stream) {
  if (stream.filename) return Promise.resolve(stream);
  return fetch(stream.url, { method: "HEAD", headers: stream.headers || {} }).then((res) => {
    const fileName = getContentDispositionFileName(res.headers.get("content-disposition"));
    if (fileName) {
      stream.filename = fileName;
      stream.name = `Kinoger \u2022 FSST/Incvideo \u2022 ${fileName}`;
    }
    return stream;
  }).catch(() => stream);
}
function getTmdbTitle(tmdbId, mediaType) {
  const type = mediaType === "tv" || mediaType === "series" ? "tv" : "movie";
  return fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=de-DE`).then((res) => res.json()).then((data) => data.title || data.name || data.original_title).catch(() => null);
}
function unwrapFsst(embedUrl, title) {
  return fetch(embedUrl, { headers: HEADERS }).then((res) => {
    return res.text().then((html) => {
      const fileMatch = html.match(/file\s*:\s*["']([^"']+)["']/i);
      const streams = [];
      if (fileMatch) {
        const mp4Matches = fileMatch[1].match(/\[([^\]]+)\](https?:\/\/[^,\s"']+)/g) || [];
        mp4Matches.forEach((item) => {
          const qMatch = item.match(/\[([^\]]+)\](https?:\/\/[^,\s"']+)/);
          if (qMatch) {
            const fileName = getMediaFileName(qMatch[2]);
            const streamHeaders = {
              "User-Agent": HEADERS["User-Agent"],
              // incvideo redirects to a separate filevideo CDN. That CDN
              // validates the media origin, not the FSST embed page.
              "Referer": qMatch[2]
            };
            streams.push({
              name: fileName ? `Kinoger \u2022 FSST/Incvideo \u2022 ${fileName}` : "Kinoger \u2022 FSST/Incvideo",
              title: `${title} \u2022 Deutsch ${qMatch[1]}`,
              url: qMatch[2],
              quality: `${qMatch[1]} \u2022 MP4`,
              format: "mp4",
              language: "Deutsch",
              filename: fileName,
              headers: streamHeaders
            });
          }
        });
      }
      return Promise.all(streams.map(enrichFileName)).then((enrichedStreams) => enrichedStreams.sort((a, b) => {
        const quality = (stream) => Number((stream.quality.match(/\d+/) || [0])[0]);
        return quality(b) - quality(a);
      }));
    });
  }).catch(() => []);
}
function getStreams(tmdbId, mediaType) {
  return getTmdbTitle(tmdbId, mediaType).then((title) => {
    if (!title) return [];
    const searchUrl = `${KINOGER_BASE}/index.php?do=search&subaction=search&story=${encodeURIComponent(title)}`;
    return fetch(searchUrl, { headers: HEADERS }).then((res) => res.text()).then((html) => {
      const matches = html.match(/href=["'](https?:\/\/kinoger\.com\/stream\/[^"']+\.html)["']/gi) || [];
      if (matches.length === 0) return [];
      const urls = matches.map((m) => m.replace(/href=["']/, "").replace(/["']$/, ""));
      const moviePageUrl = urls.find((u) => u.toLowerCase().includes(title.toLowerCase())) || urls[0];
      return fetch(moviePageUrl, { headers: HEADERS }).then((res) => res.text()).then((movieHtml) => {
        const rawEmbedUrls = [];
        const scriptMatches = movieHtml.match(/<script type="text\/javascript">\s*(?:pw|fsst|go|ollhd)[\s\S]*?<\/script>/gi);
        if (scriptMatches) {
          scriptMatches.forEach((script) => {
            const urlMatches = script.match(/https?:\/\/[^\s"'\]\)]+/gi);
            if (urlMatches) {
              urlMatches.forEach((url) => {
                if (!rawEmbedUrls.includes(url)) rawEmbedUrls.push(url);
              });
            }
          });
        }
        const promises = rawEmbedUrls.map((embedUrl) => {
          if (embedUrl.includes("fsst.online")) {
            return unwrapFsst(embedUrl, title);
          }
          return Promise.resolve([]);
        });
        return Promise.all(promises).then((results) => [].concat.apply([], results));
      });
    }).catch((err) => {
      console.log("[Kinoger] Error: " + err.message);
      return [];
    });
  });
}
if (typeof module !== "undefined") {
  module.exports = { getStreams };
}
