"use strict";
const assert = require("node:assert/strict");

globalThis.TMDB_API_KEY = "test-key";

function installFetch(routes) {
  const calls = [];
  calls.unexpected = [];
  global.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push({ url, init });
    const route = routes.find((candidate) => url.includes(candidate.match));
    if (!route) {
      calls.unexpected.push(url);
      throw new Error(`Unexpected request: ${url}`);
    }
    return {
      ok: true,
      url: route.responseUrl || url,
      headers: new Headers(route.headers || {}),
      text: async () => route.body,
    };
  };
  return calls;
}

function metadata(type, title) {
  return {
    match: `api.themoviedb.org/3/${type}/`,
    body: JSON.stringify(type === "tv"
      ? { name: title, original_name: title, first_air_date: "2020-01-01", seasons: [{ season_number: 1, episode_count: 12 }] }
      : { title, original_title: title, release_date: "2020-01-01" }),
  };
}

async function assertEndpoint({ id, type, title, tmdbId, routes, expectedEndpoint, season, episode }) {
  const calls = installFetch([metadata(type, title), ...routes]);
  const streams = await require(`./providers/${id}`).getStreams(tmdbId, type, season, episode);
  assert.deepEqual(calls.unexpected, [], `${id} should not issue unexpected requests`);
  assert.deepEqual(streams, [], `${id} should return no sources when the mocked search has no matches`);
  assert.ok(calls.some((call) => call.url.includes(expectedEndpoint)), `${id} should use ${expectedEndpoint}`);
  return calls;
}

async function main() {
  const tvTitle = "My Hero Academia";
  const movieTitle = "Die Odyssee";

  const aniworldCalls = await assertEndpoint({
    id: "aniworld",
    type: "tv",
    title: tvTitle,
    tmdbId: 30984,
    routes: [{ match: "aniworld.to/", body: "<html></html>" }],
    expectedEndpoint: "/suche?term=",
    season: 3,
    episode: 9,
  });
  assert.ok(!aniworldCalls.some((call) => call.url.includes("/ajax/search")), "AniWorld must not use the removed AJAX endpoint");

  await assertEndpoint({
    id: "serienstream",
    type: "tv",
    title: tvTitle,
    tmdbId: 30984,
    routes: [{ match: "serienstream.to/", body: "<html></html>" }],
    expectedEndpoint: "/suche?term=",
    season: 3,
    episode: 9,
  });

  await assertEndpoint({
    id: "movie2k",
    type: "movie",
    title: movieTitle,
    tmdbId: 2056785,
    routes: [{
      match: "movie2k.ch/data/browse/",
      body: JSON.stringify({ movies: [] }),
    }],
    expectedEndpoint: "movie2k.ch/data/browse/",
  });

  await assertEndpoint({
    id: "filmo",
    type: "movie",
    title: movieTitle,
    tmdbId: 2056785,
    routes: [{ match: "filmo.to/search?q=", body: "<html></html>" }],
    expectedEndpoint: "filmo.to/search?q=",
  });

  await assertEndpoint({
    id: "filmpalast",
    type: "movie",
    title: movieTitle,
    tmdbId: 2056785,
    routes: [{ match: "filmpalast.to/search/title/", body: "<html></html>" }],
    expectedEndpoint: "filmpalast.to/search/title/",
  });

  await assertEndpoint({
    id: "kinoking",
    type: "tv",
    title: tvTitle,
    tmdbId: 30984,
    routes: [{ match: "kinoking.cc/index.php?search=", body: "<html></html>" }],
    expectedEndpoint: "kinoking.cc/index.php?search=",
    season: 3,
    episode: 9,
  });

  const megakinoCalls = await assertEndpoint({
    id: "megakino",
    type: "movie",
    title: movieTitle,
    tmdbId: 2056785,
    routes: [
      { match: "megakino4.to/", responseUrl: "https://megakino14.com/", body: "<html></html>" },
      { match: "megakino14.com/index.php?yg=token", headers: { "set-cookie": "yg_token=test; Path=/" }, body: "token" },
      { match: "megakino14.com", body: "<html></html>" },
    ],
    expectedEndpoint: "megakino14.com",
  });
  assert.ok(megakinoCalls.some((call) => call.url.includes("index.php?yg=token")), "MegaKino should establish its session before searching");

  console.log("Overlapping-provider endpoint tests passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
