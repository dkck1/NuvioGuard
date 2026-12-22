"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
const expectedIds = [
  "aniworld", "animeloads", "serienstream", "animetoast", "animebase",
  "burningseries", "moflix", "kinoger", "movie2k", "filmpalast", "kinoking",
  "flixfilmplus", "filmo", "aether", "megakino", "streamkiste", "einschalten",
  "cine", "kkiste", "xcine", "getmoviez"
  , "filmfrei24", "flixitv", "hdfilme", "huhuto", "iptvorg",
  "kellerkino", "netzkino", "plutotv"
];
const ids = manifest.scrapers.map((scraper) => scraper.id);

assert.deepEqual(ids, expectedIds, "Manifest must contain the requested providers in order");
assert.equal(new Set(ids).size, ids.length, "Provider IDs must be unique");

for (const scraper of manifest.scrapers) {
  const providerPath = path.join(__dirname, scraper.filename);
  assert.ok(fs.existsSync(providerPath), `${scraper.id} provider file must exist`);
  assert.equal(scraper.src, `./${scraper.filename}`, `${scraper.id} source path must match filename`);
  assert.match(scraper.version, /^\d+\.\d+\.\d+$/, `${scraper.id} version must be semver`);
  assert.ok(scraper.supportedTypes.length > 0, `${scraper.id} must support at least one media type`);
  assert.ok(
    scraper.supportedTypes.every((type) => type === "movie" || type === "tv" || type === "live"),
    `${scraper.id} has unsupported media types`
  );
  assert.equal(typeof require(providerPath).getStreams, "function", `${scraper.id} must export getStreams`);
}

console.log(`Manifest OK: ${manifest.scrapers.length} provider modules`);
