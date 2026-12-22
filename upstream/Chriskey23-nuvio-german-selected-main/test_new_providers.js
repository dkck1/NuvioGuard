"use strict";
const assert = require("node:assert/strict");

function installFetch(routes) {
  const calls = [];
  global.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push({ url, init });
    const route = routes.find((candidate) => url.includes(candidate.match));
    if (!route) throw new Error(`Unexpected request: ${url}`);
    return {
      ok: true,
      url: route.responseUrl || url,
      status: route.status || 200,
      text: async () => route.body || "",
      json: async () => route.json || {},
    };
  };
  return calls;
}

async function main() {
  installFetch([
    { match: "api.themoviedb.org/3/movie/", json: { title: "Die Odyssee" } },
    { match: "api.netzkino.de.simplecache.net/capi-2.0a/search?", json: { posts: [{ id: "odyssey", title: "Die Odyssee" }] } },
    { match: "api.netzkino.de.simplecache.net/capi-2.0a/movies/", json: { title: "Die Odyssee", customFields: { streaming: ["odyssey-stream"] } } }
  ]);
  const netzkino = await require("./providers/netzkino").getStreams(2056785, "movie");
  assert.equal(netzkino[0].url, "https://pmd.netzkino-seite.netzkino.de/odyssey-stream.mp4");
  assert.equal(netzkino[0].format, "mp4");

  installFetch([
    { match: "api.themoviedb.org/3/movie/", json: { title: "Die Odyssee" } },
    { match: "filmfrei24.com/beta/api.php?q=catalog", json: { films: [{ id: "odyssey", title: "Die Odyssee" }] } },
    { match: "filmfrei24.com/beta/api.php?q=play", json: { title: "Die Odyssee", src: "https://cdn.example/odyssey.m3u8" } }
  ]);
  const filmfrei = await require("./providers/filmfrei24").getStreams(2056785, "movie");
  assert.equal(filmfrei[0].url, "https://cdn.example/odyssey.m3u8");
  assert.equal(filmfrei[0].format, "m3u8");

  installFetch([
    { match: "iptv-org.github.io/iptv/index.m3u", body: '#EXTM3U\n#EXTINF:-1 tvg-id="ard" group-title="Deutschland",ARD\nhttps://cdn.example/ard.m3u8\n' }
  ]);
  const iptv = await require("./providers/iptvorg").getStreams("", "live");
  assert.equal(iptv.length, 1);
  assert.equal(iptv[0].url, "https://cdn.example/ard.m3u8");
  assert.equal(iptv[0].format, "m3u8");

  for (const id of ["flixitv", "hdfilme", "huhuto", "kellerkino", "plutotv"]) {
    assert.equal(typeof require(`./providers/${id}`).getStreams, "function", `${id} must export getStreams`);
  }
  console.log("New-provider regression tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
