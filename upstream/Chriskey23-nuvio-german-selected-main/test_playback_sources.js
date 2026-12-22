"use strict";
const assert = require("node:assert/strict");
globalThis.TMDB_API_KEY = "test-key";

function installFetch(responses) {
  const calls = [];
  global.fetch = async (input) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push(url);
    const match = responses.find((item) => url.includes(item.match));
    if (!match) throw new Error(`Unexpected request: ${url}`);
    return new Response(match.body, {
      status: match.status || 200,
      headers: { "content-type": match.contentType || "text/html" }
    });
  };
  return calls;
}

async function main() {
  let calls = installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "/andere-serien",
      body: '<a href="serie/Boku-no-Hero-Academia-My-Hero-Academia" title="Boku no Hero Academia">Boku no Hero Academia</a>'
    },
    {
      match: "/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/de",
      body: '<a href="https://bs.cine.to/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de">Episode 9: All for One</a>'
    },
    {
      match: "/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de",
      body: '<iframe src="https://player.example/embed/episode"></iframe>'
    }
  ]);
  const burningSeries = await require("./providers/burningseries").getStreams(30984, "tv", 3, 9);
  assert.deepEqual(burningSeries, [], "BurningSeries must not advertise an HTML episode or embed page as playable media");
  assert.ok(calls.some((url) => url.includes("/serie/Boku-no-Hero-Academia-My-Hero-Academia/3/9-All-for-One/de")));

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "moflix-stream.xyz/api/v1/search/Die%20Odyssee?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({ results: [{ id: 17, name: "Die Odyssee", model_type: "title" }] })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/17?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: 17,
          name: "Die Odyssee",
          is_series: false,
          videos: [
            { category: "trailer", src: "https://cdn.example/trailer.mp4" },
            { category: "full", src: "https://cdn.example/odyssey.m3u8", quality: "1080p" }
          ]
        }
      })
    }
  ]);
  const moflixMovie = await require("./providers/moflix").getStreams(2056785, "movie");
  assert.equal(moflixMovie.length, 1, "Moflix should query title details and return only full movie videos");
  assert.equal(moflixMovie[0].url, "https://cdn.example/odyssey.m3u8");
  assert.equal(moflixMovie[0].format, "m3u8");
  assert.equal(moflixMovie[0].quality, "1080p • M3U8");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056786?",
      contentType: "application/json",
      body: JSON.stringify({
        title: "Die vergessene Reise",
        original_title: "The Forgotten Journey",
        release_date: "2024-01-01",
        translations: {
          translations: [{
            iso_639_1: "en",
            iso_3166_1: "US",
            data: { title: "The Forgotten Journey" }
          }]
        },
        alternative_titles: { titles: [{ iso_3166_1: "DE", title: "Aufbruch" }] }
      })
    },
    {
      match: "/api/v1/search/Die%20vergessene%20Reise?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({
        results: [{ id: "wrong", name: "Eine andere Reise", release_date: "2024-01-01", model_type: "title" }]
      })
    },
    {
      match: "/api/v1/search/The%20Forgotten%20Journey?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({
        results: [{ id: "right", name: "The Forgotten Journey", release_date: "2024-01-01", model_type: "title" }]
      })
    },
    {
      match: "/api/v1/titles/right?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: "right",
          name: "The Forgotten Journey",
          is_series: false,
          videos: [{ category: "full", src: "https://cdn.example/forgotten-journey.m3u8" }]
        }
      })
    }
  ]);
  const moflixAlternateTitle = await require("./providers/moflix").getStreams(2056786, "movie");
  assert.equal(moflixAlternateTitle.length, 1, "Moflix should match titles using TMDB original and translated titles");
  assert.equal(moflixAlternateTitle[0].url, "https://cdn.example/forgotten-journey.m3u8");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056787?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die vergessene Reise", release_date: "2024-01-01" })
    },
    {
      match: "/api/v1/search/Die%20vergessene%20Reise?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({
        results: [{ id: "date-drift", name: "Die vergessene Reise", release_date: "2021-01-01", model_type: "title" }]
      })
    },
    {
      match: "/api/v1/titles/date-drift?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: "date-drift",
          name: "Die vergessene Reise",
          is_series: false,
          videos: [{ category: "full", src: "https://cdn.example/date-drift.mp4" }]
        }
      })
    }
  ]);
  const moflixYearMismatch = await require("./providers/moflix").getStreams(2056787, "movie");
  assert.equal(moflixYearMismatch.length, 1, "Moflix must not reject an exact title match because its release year differs");
  assert.equal(moflixYearMismatch[0].url, "https://cdn.example/date-drift.mp4");

  const CryptoJS = require("crypto-js");
  const encryptedVidStack = CryptoJS.AES.encrypt(
    JSON.stringify({ source: "https://cdn.example/episode.mp4" }),
    CryptoJS.enc.Utf8.parse("kiemtienmua911ca"),
    { iv: CryptoJS.enc.Utf8.parse("1234567890oiuytr"), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
  ).ciphertext.toString(CryptoJS.enc.Hex);
  const moflixSeriesCalls = installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "moflix-stream.xyz/api/v1/search/My%20Hero%20Academia?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({ results: [{ id: "series-9", name: "My Hero Academia", model_type: "title" }] })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/series-9?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({ title: { id: "series-9", name: "My Hero Academia", is_series: true } })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/series-9/seasons/3/episodes/9?loader=episodePage",
      contentType: "application/json",
      body: JSON.stringify({ episode: { videos: [{ category: "full", src: "https://moflix.upns.xyz/embed#play/episode-hash", quality: "720p" }] } })
    },
    {
      match: "moflix.upns.xyz/api/v1/video?id=episode-hash",
      contentType: "text/plain",
      body: encryptedVidStack
    }
  ]);
  const moflixEpisode = await require("./providers/moflix").getStreams(30984, "tv", 3, 9);
  assert.equal(moflixEpisode.length, 1, "Moflix should load the requested episode and resolve its VidStack source");
  assert.equal(moflixEpisode[0].url, "https://cdn.example/episode.mp4");
  assert.equal(moflixEpisode[0].format, "mp4");
  assert.ok(moflixSeriesCalls.some((url) => url.includes("/seasons/3/episodes/9?loader=episodePage")));

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "moflix-stream.xyz/api/v1/search/Die%20Odyssee?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({ results: [{ id: 17, name: "Die Odyssee", model_type: "title" }] })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/17?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: 17,
          name: "Die Odyssee",
          is_series: false,
          videos: [{ category: "full", src: "https://moflix-stream.click/d/video-key", quality: "1080p" }]
        }
      })
    },
    {
      match: "moflix-stream.click/v/video-key",
      body: '<script>player.setup({sources:[{file:"/hls/playlist?token=abc",label:"1080p"}]})</script>'
    }
  ]);
  const moflixClick = await require("./providers/moflix").getStreams(2056785, "movie");
  assert.equal(moflixClick.length, 1, "Moflix should resolve its registered VidHidePro source");
  assert.equal(moflixClick[0].url, "https://moflix-stream.click/hls/playlist?token=abc");
  assert.equal(moflixClick[0].quality, "1080p • M3U8");
  assert.equal(moflixClick[0].format, "m3u8");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "moflix-stream.xyz/api/v1/search/Die%20Odyssee?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({ results: [{ id: 17, name: "Die Odyssee", model_type: "title" }] })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/17?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: 17,
          name: "Die Odyssee",
          is_series: false,
          videos: [{ category: "full", src: "https://moflix-stream.click/f/packed-video", quality: "Auto" }]
        }
      })
    },
    {
      match: "moflix-stream.click/v/packed-video",
      body: `<script>eval(function(p,a,c,k,e,d){return p}('0:[{1:"https://cdn.example/video?token=abc",2:"720p"}]',36,3,'sources|file|label'.split('|'),0,{}))</script>`
    }
  ]);
  const moflixPackedClick = await require("./providers/moflix").getStreams(2056785, "movie");
  assert.equal(moflixPackedClick.length, 1, "Moflix should parse unpacked VidHidePro JWPlayer sources without file extensions");
  assert.equal(moflixPackedClick[0].url, "https://cdn.example/video?token=abc");
  assert.equal(moflixPackedClick[0].quality, "720p");

  const { webcrypto } = require("node:crypto");
  const byseKey = webcrypto.getRandomValues(new Uint8Array(32));
  const byseIv = webcrypto.getRandomValues(new Uint8Array(12));
  const byseBase64Url = (bytes) => Buffer.from(bytes).toString("base64url");
  const byseCryptoKey = await webcrypto.subtle.importKey("raw", byseKey, { name: "AES-GCM" }, false, ["encrypt"]);
  const bysePayload = new Uint8Array(await webcrypto.subtle.encrypt(
    { name: "AES-GCM", iv: byseIv },
    byseCryptoKey,
    new TextEncoder().encode(JSON.stringify({ sources: [{ url: "https://cdn.example/odyssey-byse.m3u8" }] }))
  ));
  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "moflix-stream.xyz/api/v1/search/Die%20Odyssee?loader=searchPage",
      contentType: "application/json",
      body: JSON.stringify({ results: [{ id: 17, name: "Die Odyssee", model_type: "title" }] })
    },
    {
      match: "moflix-stream.xyz/api/v1/titles/17?loader=titlePage",
      contentType: "application/json",
      body: JSON.stringify({
        title: {
          id: 17,
          name: "Die Odyssee",
          is_series: false,
          videos: [{ category: "full", src: "https://moflix-stream.link/embed/byse-video", quality: "1080p" }]
        }
      })
    },
    {
      match: "moflix-stream.link/api/videos/byse-video/embed/details",
      contentType: "application/json",
      body: JSON.stringify({ embed_frame_url: "https://frame.example/embed/frame-video" })
    },
    {
      match: "frame.example/api/videos/frame-video/embed/playback",
      contentType: "application/json",
      body: JSON.stringify({
        playback: {
          key_parts: [byseBase64Url(byseKey.slice(0, 16)), byseBase64Url(byseKey.slice(16))],
          iv: byseBase64Url(byseIv),
          payload: byseBase64Url(bysePayload)
        }
      })
    }
  ]);
  const moflixByse = await require("./providers/moflix").getStreams(2056785, "movie");
  assert.equal(moflixByse.length, 1, "Moflix should resolve its registered ByseSX source");
  assert.equal(moflixByse[0].url, "https://cdn.example/odyssey-byse.m3u8");
  assert.equal(moflixByse[0].format, "m3u8");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "einschalten.in/search?q=",
      body: '<a href="/stream/die-odyssee">Die Odyssee</a>'
    },
    {
      match: "einschalten.in/stream/die-odyssee",
      body: '<video src="https://cdn.example/odyssey.mp4"></video>'
    }
  ]);
  const einschaltenDirect = await require("./providers/einschaltenin").getStreams(2056785, "movie");
  assert.equal(einschaltenDirect.length, 1, "Einschalten should extract direct media from a title page");
  assert.equal(einschaltenDirect[0].url, "https://cdn.example/odyssey.mp4");
  assert.equal(einschaltenDirect[0].format, "mp4");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "animetoast.cc/?s=",
      body: '<a href="/anime/my-hero-academia">My Hero Academia</a>'
    },
    {
      match: "/anime/my-hero-academia",
      body: '<a href="/episode/my-hero-academia-episode-9">Episode 9</a>'
    },
    {
      match: "/episode/my-hero-academia-episode-9",
      body: '<iframe src="https://player.example/embed/episode"></iframe>'
    }
  ]);
  const animeToast = await require("./providers/animetoast").getStreams(30984, "tv", 3, 9);
  assert.deepEqual(animeToast, [], "AnimeToast must not advertise an HTML page or hoster embed as playable media");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "animetoast.cc/?s=",
      body: '<a href="/anime/my-hero-academia">My Hero Academia</a>'
    },
    {
      match: "/anime/my-hero-academia",
      body: '<a href="/episode/my-hero-academia-s03-episode-9">S3 E9</a>'
    },
    {
      match: "/episode/my-hero-academia-s03-episode-9",
      body: '<meta content="PT23M42S" itemprop="duration"><video src="https://cdn.example/my-hero-episode-9-1080p.m3u8"></video>'
    }
  ]);
  const animeToastDirect = await require("./providers/animetoast").getStreams(30984, "tv", 3, 9);
  assert.equal(animeToastDirect.length, 1, "AnimeToast should retain direct media links for the selected episode");
  assert.equal(animeToastDirect[0].format, "m3u8");
  assert.equal(animeToastDirect[0].resolution, "1080p");
  assert.equal(animeToastDirect[0].duration, "23 min 42 sec");
  assert.equal(animeToastDirect[0].quality, "1080p • M3U8");
  assert.notEqual(animeToastDirect[0].quality, "Auto • Website");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    { match: "anime-loads.org/search/page/1?", body: '<a href="/anime-series/my-hero">My Hero Academia</a>' },
    { match: "/anime-series/my-hero", body: '<a class="list-group-item" href="/episode-9">Ep. 9</a>' },
    { match: "/episode-9", body: '<iframe src="https://host.example/embed/9"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/animeloads").getStreams(30984, "tv", 1, 9), [],
    "AnimeLoads must not return hoster pages or episode pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "anime-base.net/api/search",
      contentType: "application/json",
      body: JSON.stringify({ series: [{ category: "anime", name: "My Hero Academia", nameSlug: "my-hero" }] })
    },
    { match: "anime-base.net/anime/my-hero", body: '<iframe src="https://host.example/embed/9"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/animebase").getStreams(30984, "tv", 1, 9), [],
    "AnimeBase must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood" })
    },
    { match: "flixfilmplus.de/browse?search=", body: '<a href="/wildwood">Wildwood</a>' },
    { match: "flixfilmplus.de/wildwood", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/flixfilmplus").getStreams(2056785, "movie"), [],
    "FlixFilmPlus must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood" })
    },
    { match: "streamkiste.blog/streamkiste/?s=", body: '<a href="/streamkiste/wildwood">Wildwood</a>' },
    { match: "streamkiste.blog/streamkiste/wildwood", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/streamkiste").getStreams(2056785, "movie"), [],
    "StreamKiste must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/2056785?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Wildwood", imdb_id: "tt2056785" })
    },
    { match: "getmoviez.cc/movies/tt2056785", body: '<iframe src="https://host.example/embed/wildwood"></iframe>' }
  ]);
  assert.deepEqual(await require("./providers/getmoviez").getStreams(2056785, "movie"), [],
    "GetMoviez must not return hoster pages or title pages as playable streams");

  installFetch([
    {
      match: "api.themoviedb.org/3/movie/12345?",
      contentType: "application/json",
      body: JSON.stringify({ title: "Die Odyssee" })
    },
    {
      match: "kkiste.eu/data/browse/",
      contentType: "application/json",
      body: JSON.stringify({ movies: [{ _id: "movie-123", title: "Die Odyssee" }] })
    },
    {
      match: "kkiste.eu/data/watch/?_id=movie-123",
      contentType: "application/json",
      body: JSON.stringify({
        lang: "2",
        streams: [
          { stream: "https://cdn.example/odyssey-1080p.mp4", hoster: "CDN", release: "1080p" },
          { stream: "https://cdn.example/odyssey-1080p.mp4#duplicate", hoster: "CDN", release: "1080p" },
          { stream: "https://voe.sx/e/odyssey", hoster: "VOE", release: "HD" },
          { stream: "javascript:alert(1)", hoster: "Invalid", release: "HD" }
        ]
      })
    }
  ]);
  const kkiste = await require("./providers/kkiste").getStreams(12345, "movie");
  assert.equal(kkiste.length, 1, "Kkiste must deduplicate identical media URLs and omit non-media links");
  assert.equal(kkiste[0].url, "https://cdn.example/odyssey-1080p.mp4");
  assert.equal(kkiste[0].format, "mp4");

  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    {
      match: "kkiste.eu/data/browse/",
      contentType: "application/json",
      body: JSON.stringify({ movies: [{ _id: "series-123", title: "My Hero Academia" }] })
    },
    {
      match: "kkiste.eu/data/watch/?_id=series-123",
      contentType: "application/json",
      body: JSON.stringify({
        streams: [
          { stream: "https://cdn.example/s03e08.m3u8", s: 3, e: 8 },
          { stream: "https://cdn.example/s03e09.m3u8", s: 3, e: 9 },
          { stream: "https://cdn.example/s03e10.m3u8", s: 3, e: 10 }
        ]
      })
    }
  ]);
  const kkisteEpisode = await require("./providers/kkiste").getStreams(30984, "tv", 3, 9);
  assert.equal(kkisteEpisode.length, 1, "Kkiste should return only the requested episode");
  assert.equal(kkisteEpisode[0].url, "https://cdn.example/s03e09.m3u8");

  const streamUrl = "https://cdn.example/episode.m3u8";
  installFetch([
    {
      match: "api.themoviedb.org/3/tv/30984?",
      contentType: "application/json",
      body: JSON.stringify({ name: "My Hero Academia" })
    },
    { match: "link.aether.cx/tv/30984/3/9", contentType: "application/json", body: JSON.stringify({ stream: streamUrl }) },
    { match: "vidy.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "nebula.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "meridian.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "tiki.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "lul.aether.cx/", contentType: "application/json", body: "{}" },
    { match: "fast.aether.cx/scrape?", contentType: "application/json", body: JSON.stringify({ streams: [{ url: streamUrl }] }) }
  ]);
  const aether = await require("./providers/aether").getStreams(30984, "tv", 3, 9);
  assert.ok(aether.length > 0, "Aether should return direct media URLs from provider APIs");
  assert.ok(aether.every((item) => item.url === streamUrl && item.format === "m3u8"));
  assert.ok(aether.every((item) => item.quality !== "Auto • Website"));

  console.log("Playback-source regression tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
