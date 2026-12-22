// @ts-nocheck
var PROVIDER_NAME = "CVN-AnimeTR";
var BASE_URL = "https://animetr.co";
var TMDB_API_URL = "https://api.themoviedb.org/3";
var TMDB_API_KEY = "4ef0d7355d9ffb5151e987764708ce96";
var USER_AGENT = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36";
var REQUEST_TIMEOUT = 15000;

function timeoutError(url) {
  return new Error("Zaman aşımı: " + url);
}

function challengeError() {
  var error = new Error("AnimeTR Cloudflare/bot koruması algılandı");
  error.isChallenge = true;
  return error;
}

function isChallengePage(source) {
  var text = String(source || "");
  var challengeTitle = /<title[^>]*>\s*(?:just a moment|attention required|access denied|security check)/i.test(text)
    || /just a moment/i.test(text);
  var challengeMarkup = /cf-chl-|cf-turnstile|verify you are human|bot protection/i.test(text);
  var challengePlatform = /challenge-platform(?!\/scripts\/jsd)/i.test(text) && /challenge|verify|captcha/i.test(text);
  // Bazı player'lar yalnızca Cloudflare telemetrisi için jsd betiği ekler; bunu gerçek challenge saymayız.
  return challengeTitle || challengeMarkup || challengePlatform;
}

function fetchResponse(url, options) {
  return new Promise(function(resolve, reject) {
    var settled = false;
    var timer = setTimeout(function() {
      if (settled) return;
      settled = true;
      reject(timeoutError(url));
    }, REQUEST_TIMEOUT);

    fetch(url, options || {}).then(function(response) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(response);
    }).catch(function(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
  });
}

function requestText(url, referer) {
  var headers = {
    Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    "User-Agent": USER_AGENT
  };
  if (referer) headers.Referer = referer;

  // Kaynak sayfasını sınırlı sürede okuyarak bozuk player'ların zinciri kilitlemesini önleriz.
  return fetchResponse(url, { method: "GET", headers: headers }).then(function(response) {
    return response.text().then(function(text) {
      if (isChallengePage(text)) throw challengeError();
      if (!response.ok) throw new Error("HTTP " + response.status + " for " + url);
      return text;
    });
  });
}

function requestJson(url, referer) {
  return requestText(url, referer).then(function(text) {
    try {
      return JSON.parse(text);
    } catch (_) {
      throw new Error("Geçersiz JSON yanıtı: " + url);
    }
  });
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&#038;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, function(_, code) { return String.fromCharCode(parseInt(code, 16)); })
    .replace(/&#(\d+);/g, function(_, code) { return String.fromCharCode(Number(code)); });
}

function stripTags(value) {
  return decodeHtml(String(value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[ç]/g, "c")
    .replace(/[ğ]/g, "g")
    .replace(/[ı]/g, "i")
    .replace(/[ö]/g, "o")
    .replace(/[ş]/g, "s")
    .replace(/[ü]/g, "u")
    .replace(/[â]/g, "a")
    .replace(/[î]/g, "i")
    .replace(/[û]/g, "u")
    .replace(/[éèêë]/g, "e")
    .replace(/[áàä]/g, "a")
    .replace(/[íìï]/g, "i")
    .replace(/[óò]/g, "o")
    .replace(/[úù]/g, "u")
    .replace(/ñ/g, "n")
    .replace(/ý/g, "y")
    .replace(/&[^;]+;/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(values) {
  var result = [];
  values.forEach(function(value) {
    if (value && result.indexOf(value) === -1) result.push(value);
  });
  return result;
}

function absoluteUrl(value, baseUrl) {
  var url = decodeHtml(value).trim();
  var base = baseUrl || BASE_URL;
  var originMatch;

  if (!url || /^(?:javascript|data|mailto):/i.test(url) || url.charAt(0) === "#") return "";
  if (url.indexOf("//") === 0) return "https:" + url;
  if (/^https?:\/\//i.test(url)) return url;

  originMatch = base.match(/^(https?:\/\/[^/]+)/i);
  if (url.charAt(0) === "/") return (originMatch ? originMatch[1] : BASE_URL) + url;
  return base.replace(/[^/]*$/, "") + url;
}

function originOf(url) {
  var match = String(url || "").match(/^(https:\/\/[^/]+)/i);
  return match ? match[1] : "";
}

function resolveTmdbId(identifier, mediaType) {
  var value = String(identifier || "");
  if (!/^tt\d+$/i.test(value)) return Promise.resolve(value);

  var url = TMDB_API_URL + "/find/" + encodeURIComponent(value) + "?api_key=" + TMDB_API_KEY + "&external_source=imdb_id";
  return requestJson(url).then(function(data) {
    var results = mediaType === "tv" ? data.tv_results : data.movie_results;
    if (!results || !results.length || !results[0].id) throw new Error("IMDb kimliği TMDB ile eşleştirilemedi");
    return String(results[0].id);
  });
}

function fetchMetadata(identifier, mediaType) {
  return resolveTmdbId(identifier, mediaType).then(function(tmdbId) {
    var languages = ["tr-TR", "en-US", "ja-JP", "zh-CN"];
    var titles = [];
    var year = null;
    var seasonEpisodeCounts = {};
    var chain = Promise.resolve();

    // Dil varyantları AnimeTR aramasında farklı yazım ve transliterasyonları yakalar.
    languages.forEach(function(language) {
      chain = chain.then(function() {
        var url = TMDB_API_URL + "/tv/" + encodeURIComponent(String(tmdbId)) + "?api_key=" + TMDB_API_KEY + "&language=" + language;
        return requestJson(url).then(function(data) {
          if (data.name) titles.push(data.name);
          if (data.original_name) titles.push(data.original_name);
          if (!year) year = Number(String(data.first_air_date || "").slice(0, 4)) || null;
          (data.seasons || []).forEach(function(item) {
            var seasonNumber = Number(item.season_number);
            var episodeCount = Number(item.episode_count);
            if (seasonNumber > 0 && episodeCount > 0) seasonEpisodeCounts[seasonNumber] = episodeCount;
          });
        }).catch(function(error) {
          if (error && error.isChallenge) throw error;
        });
      });
    });

    chain = chain.then(function() {
      var url = TMDB_API_URL + "/tv/" + encodeURIComponent(String(tmdbId)) + "/alternative_titles?api_key=" + TMDB_API_KEY;
      return requestJson(url).then(function(data) {
        (data.results || data.titles || []).forEach(function(item) {
          if (item.title || item.name) titles.push(item.title || item.name);
        });
      }).catch(function(error) {
        if (error && error.isChallenge) throw error;
      });
    });

    return chain.then(function() {
      titles = unique(titles).filter(function(title) { return normalize(title).length > 1; });
      if (!titles.length) throw new Error("TMDB metadata bulunamadı");
      return {
        tmdbId: tmdbId,
        mediaType: "tv",
        titles: titles,
        year: year,
        displayTitle: titles[0],
        seasonEpisodeCounts: seasonEpisodeCounts
      };
    });
  });
}

function extractAnchors(html) {
  var anchors = [];
  var expression = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  var match;

  while ((match = expression.exec(String(html || "")))) {
    var attributes = match[1];
    var hrefMatch = attributes.match(/href\s*=\s*["']([^"']+)["']/i);
    var titleMatch = attributes.match(/(?:title|data-title|data-original-title)\s*=\s*["']([^"']+)["']/i);
    if (!hrefMatch) continue;
    anchors.push({
      url: decodeHtml(hrefMatch[1]),
      title: stripTags(titleMatch ? titleMatch[1] : ""),
      text: stripTags(match[2])
    });
  }
  return anchors;
}

function slugTitle(url) {
  var match = String(url || "").match(/\/seri\/([^/?#]+)/i);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]).replace(/-/g, " ");
  } catch (_) {
    return match[1].replace(/-/g, " ");
  }
}

function candidateScore(candidate, metadata, season) {
  var candidateTitle = normalize(candidate.title);
  var slug = normalize(slugTitle(candidate.url));
  var pageText = normalize(candidate.text);
  var titleScore = 0;

  metadata.titles.forEach(function(title) {
    var target = normalize(title);
    var targetWords;
    var hits = 0;
    if (!target) return;
    if (slug === target) titleScore = Math.max(titleScore, 140);
    else if (candidateTitle === target) titleScore = Math.max(titleScore, 135);
    else if ((slug && slug.indexOf(target) !== -1) || (candidateTitle && candidateTitle.indexOf(target) !== -1)) titleScore = Math.max(titleScore, 95);
    else if (slug && target.indexOf(slug) !== -1) titleScore = Math.max(titleScore, 85);
    else {
      targetWords = target.split(" ");
      targetWords.forEach(function(word) {
        if (word.length > 1 && slug.indexOf(word) !== -1) hits += 1;
      });
      if (targetWords.length && hits / targetWords.length >= 0.7) titleScore = Math.max(titleScore, 60 + hits);
    }
  });

  // Film yan sonuçlarını dizi isteğinde geriye iterek tek bölümlük eşleşmeyi önleriz.
  if (/\bmovie\b|film/.test(slug + " " + candidateTitle)) titleScore -= 30;
  if (metadata.year && titleScore > 0 && new RegExp("(^|\\D)" + metadata.year + "(\\D|$)").test(candidate.text)) titleScore += 8;
  if (season && Number(season) > 1 && titleScore >= 55) {
    if (new RegExp("(^| )" + Number(season) + " (?:sezon|season)( |$)").test(candidateTitle + " " + slug + " " + pageText)) titleScore += 35;
    else if (/(^| )\d+ (?:sezon|season)( |$)/.test(candidateTitle + " " + slug)) titleScore -= 35;
  }
  return Math.max(Number(candidate.searchScore || 0), titleScore);
}

function searchQueries(metadata, season) {
  var queries = [];
  metadata.titles.slice(0, 12).forEach(function(title) {
    if (season && Number(season) > 1) {
      queries.push(title + " " + Number(season) + ". Sezon");
      queries.push(title + " Season " + Number(season));
    }
    queries.push(title);
  });
  return unique(queries).slice(0, 16);
}

function searchSeries(metadata, season) {
  var queries = searchQueries(metadata, season);
  var candidates = [];
  var decisiveScore = season && Number(season) > 1 ? 155 : 140;

  function rankedCandidate() {
    candidates.forEach(function(candidate) {
      candidate.score = candidateScore(candidate, metadata, season);
    });
    candidates.sort(function(left, right) { return right.score - left.score; });
    return candidates.length ? candidates[0] : null;
  }

  function next(index) {
    var currentBest = rankedCandidate();
    if (currentBest && currentBest.score >= decisiveScore) return Promise.resolve(currentBest);
    if (index >= queries.length) return Promise.resolve(currentBest && currentBest.score >= 55 ? currentBest : null);

    return requestText(BASE_URL + "/seriler?title=" + encodeURIComponent(queries[index]), BASE_URL + "/")
      .then(function(html) {
        var meaningfulRank = 0;
        extractAnchors(html).forEach(function(anchor) {
          var url = absoluteUrl(anchor.url, BASE_URL + "/");
          var existing = null;
          var value = normalize(anchor.title + " " + anchor.text);
          var searchScore;
          if (!/^https:\/\/animetr\.co\/seri\/[^/?#]+\/?$/i.test(url)) return;
          searchScore = value ? Math.max(55, 80 - meaningfulRank * 5) : 0;
          if (value) meaningfulRank += 1;

          candidates.forEach(function(item) {
            if (item.url === url) existing = item;
          });
          if (existing) {
            if (!existing.title && anchor.title) existing.title = anchor.title;
            if (!existing.text && anchor.text) existing.text = anchor.text;
            existing.searchScore = Math.max(existing.searchScore || 0, searchScore);
          } else {
            candidates.push({ url: url, title: anchor.title, text: anchor.text, searchScore: searchScore });
          }
        });
      })
      .catch(function(error) {
        if (error && error.isChallenge) throw error;
      })
      .then(function() { return next(index + 1); });
  }

  // Kesin seri URL'si bulununca gereksiz arama isteklerini azaltırız.
  return next(0);
}

function parseEpisodeText(value) {
  var text = decodeHtml(String(value || ""))
    .toLowerCase()
    .replace(/bölüm/g, "bolum")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  var range = text.match(/(?:bolum|episode)\s*(?:no\s*)?:?\s*(\d+)\s*(?:-|to)\s*(\d+)/i)
    || text.match(/(\d+)\s*(?:-|to)\s*(\d+)\s*\.?\s*(?:bolum|episode)/i)
    || text.match(/^(\d+)\s*(?:-|to)\s*(\d+)/i);
  var exact = text.match(/(?:bolum|episode)\s*(?:no\s*)?:?\s*(\d+)/i);
  if (range) return { start: Number(range[1]), end: Number(range[2]), visible: true };
  if (exact) return { start: Number(exact[1]), end: Number(exact[1]), visible: true };
  return null;
}

function parseEpisodeUrl(url) {
  var value = decodeHtml(String(url || ""));
  var match = value.match(/\/bolum[-_/](\d+)(?:-(\d+))?(?:[/?#]|$)/i);
  return match ? { start: Number(match[1]), end: Number(match[2] || match[1]), visible: false } : null;
}

function episodeNumbers(anchor) {
  // Görünen bölüm numarası yanlış slug'ı güvenli biçimde düzeltmek için URL'den önce gelir.
  return parseEpisodeText((anchor.text || "") + " " + (anchor.title || "")) || parseEpisodeUrl(anchor.url);
}

function findEpisodeUrl(detailHtml, episode, metadata) {
  var target = Number(episode || 1);
  var matches = [];

  extractAnchors(detailHtml).forEach(function(anchor) {
    var numbers = episodeNumbers(anchor);
    var value;
    var score;
    if (!numbers || target < numbers.start || target > numbers.end || !/\/izle\//i.test(anchor.url)) return;

    value = normalize(anchor.text + " " + anchor.title);
    score = numbers.start === target && numbers.end === target ? 110 : 80;
    if (numbers.visible) score += 20;
    if (/bolum no|episode/i.test(value)) score += 10;
    metadata.titles.forEach(function(title) {
      if (normalize(title) && value.indexOf(normalize(title)) !== -1) score += 15;
    });
    matches.push({ url: absoluteUrl(anchor.url, BASE_URL + "/"), score: score });
  });

  matches.sort(function(left, right) { return right.score - left.score; });
  return matches.length ? matches[0].url : "";
}

function findSeasonEpisodeUrl(detailHtml, season, episode, metadata) {
  var targetSeason = Number(season || 1);
  var targetEpisode = Number(episode || 1);
  var matches = [];

  extractAnchors(detailHtml).forEach(function(anchor) {
    var value = normalize(anchor.text + " " + anchor.title + " " + anchor.url);
    var numbers = episodeNumbers(anchor);
    var seasonPattern = new RegExp("(^| )" + targetSeason + " (?:sezon|season)( |$)");
    if (!numbers || !seasonPattern.test(value) || targetEpisode < numbers.start || targetEpisode > numbers.end) return;
    matches.push({ url: absoluteUrl(anchor.url, BASE_URL + "/"), score: numbers.visible ? 130 : 110 });
  });

  matches.sort(function(left, right) { return right.score - left.score; });
  return matches.length ? matches[0].url : "";
}

function candidateMatchesSeason(candidate, season) {
  if (!candidate || !season || Number(season) <= 1) return false;
  return new RegExp("(^| )" + Number(season) + " (?:sezon|season)( |$)").test(normalize(candidate.title + " " + candidate.text + " " + slugTitle(candidate.url)));
}

function absoluteEpisodeNumber(metadata, season, episode) {
  var targetSeason = Number(season || 1);
  var absolute = Number(episode || 1);
  var current;
  if (targetSeason <= 1) return absolute;
  for (current = 1; current < targetSeason; current += 1) {
    var count = Number(metadata.seasonEpisodeCounts && metadata.seasonEpisodeCounts[current]);
    if (!count) return 0;
    absolute += count;
  }
  return absolute;
}

function episodeUrlForPage(detailHtml, candidate, metadata, season, episode) {
  var targetSeason = Number(season || 1);
  var targetEpisode = Number(episode || 1);
  var url;

  if (targetSeason > 1) {
    url = findSeasonEpisodeUrl(detailHtml, targetSeason, targetEpisode, metadata);
    if (url) return url;
    if (candidateMatchesSeason(candidate, targetSeason)) {
      url = findEpisodeUrl(detailHtml, targetEpisode, metadata);
      if (url) return url;
    }
    url = absoluteEpisodeNumber(metadata, targetSeason, targetEpisode);
    if (url) {
      url = findEpisodeUrl(detailHtml, url, metadata);
      if (url) return url;
    }
  }
  return findEpisodeUrl(detailHtml, targetEpisode, metadata);
}

function pageTitleFromHtml(html) {
  var source = String(html || "");
  var headingMatch = source.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  var titleMatch;
  if (headingMatch) return stripTags(headingMatch[1]);
  titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return titleMatch ? stripTags(titleMatch[1]) : "";
}

function providerDisplayTitle(candidate, fallback) {
  var candidateTitle = stripTags(candidate && candidate.title || "");
  var slug = stripTags(slugTitle(candidate && candidate.url));
  var value = candidateTitle && candidateTitle.length < 80 ? candidateTitle : slug;
  if (!value || normalize(value).indexOf(normalize(fallback)) === -1 && normalize(fallback).indexOf(normalize(value)) === -1) value = fallback;
  return value.replace(/\s*\(\d{4}\)\s*$/i, "").trim() || fallback;
}

function episodeTitleFromPage(html, displayName) {
  var title = pageTitleFromHtml(html)
    .replace(/\s*-\s*(?:Türkçe\s+Altyazılı\s*\|\s*)?AnimeTR\s*$/i, "")
    .trim();
  var seriesTitle = stripTags(displayName).trim();
  if (!title || !seriesTitle) return "";
  if (normalize(title).indexOf(normalize(seriesTitle)) !== 0) return title;
  return title.replace(new RegExp("^\\s*" + escapeRegExp(seriesTitle) + "\\s*", "i"), "").trim();
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function qualityFromContext(source, position, url) {
  var before = source.slice(Math.max(0, position - 180), position);
  var match = before.match(/["']?(2160|1440|1080|720|480|360|240)[pP]?["']?\s*:\s*\{[^{}]{0,100}$/);
  if (!match) match = String(url).match(/(?:^|[^0-9])(2160|1440|1080|720|480|360|240)[pP]?(?:[^0-9]|$)/);
  return match ? match[1] + "P" : "Auto";
}

function isPlayableMediaUrl(url) {
  var value = String(url || "");
  var path = value.split("?")[0];
  return /^https:\/\//i.test(value)
    && (/(?:\.(?:m3u8|mp4|m4v|webm))$/i.test(path)
      || /^https:\/\/drive\.usercontent\.google\.com\/(?:uc|download)(?:\?|$)/i.test(value));
}

function addMedia(media, url, quality, baseUrl, source, position) {
  var absolute = absoluteUrl(url, baseUrl);
  if (!isPlayableMediaUrl(absolute)) return;
  if (media.some(function(item) { return item.url === absolute; })) return;
  media.push({ url: absolute, quality: quality || qualityFromContext(source || "", position || 0, absolute) });
}

function decodeEscapedSource(value) {
  return decodeHtml(String(value || ""))
    .replace(/\\u([0-9a-f]{4})/gi, function(_, code) { return String.fromCharCode(parseInt(code, 16)); })
    .replace(/\\x([0-9a-f]{2})/gi, function(_, code) { return String.fromCharCode(parseInt(code, 16)); })
    .replace(/\\\//g, "/");
}

function unpackScripts(source) {
  // AnimeTR player'larında görülen packed script'leri çözmeden URL aramak eksik sonuç verebilir.
  return String(source || "");
}

function extractMediaUrls(source, baseUrl) {
  var decoded = decodeEscapedSource(unpackScripts(source));
  var media = [];
  var expression = /(?:https?:)?\/\/[^"'<>\s\\]+?(?:\.(?:m3u8|mp4|m4v|webm))(?:\?[^"'<>\s\\]*)?/gi;
  var relativeExpression = /["']((?:\/|\.\/|\.\.\/)[^"']+?\.(?:m3u8|mp4|m4v|webm)(?:\?[^"']*)?)["']/gi;
  var match;

  try {
    decoded = decodeURIComponent(decoded);
  } catch (_) {}

  while ((match = expression.exec(decoded))) {
    addMedia(media, match[0].replace(/[),;]+$/, ""), "", baseUrl, decoded, match.index);
  }
  while ((match = relativeExpression.exec(decoded))) {
    addMedia(media, match[1], "", baseUrl, decoded, match.index);
  }
  return media;
}

function extractGoogleDriveMedia(source) {
  var text = decodeEscapedSource(source);
  var idMatch = text.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i)
    || text.match(/name=["']id["'][^>]*value=["']([A-Za-z0-9_-]+)["']/i);
  var directMatch = text.match(/https?:\/\/drive\.usercontent\.google\.com\/(?:uc|download)\?[^"'<>)\s]+/i);
  var uuidMatch = text.match(/name=["']uuid["'][^>]*value=["']([^"']+)["']/i);
  var url = directMatch ? decodeHtml(directMatch[0]) : "";

  if (!url && idMatch) url = "https://drive.usercontent.google.com/download?id=" + idMatch[1] + "&export=download";
  if (!url) return [];
  if (idMatch && url.indexOf("id=") === -1) url += (url.indexOf("?") === -1 ? "?" : "&") + "id=" + idMatch[1];
  if (uuidMatch && url.indexOf("confirm=") === -1) url += "&confirm=t&uuid=" + encodeURIComponent(uuidMatch[1]);
  return [{ url: url, quality: "Auto" }];
}

function extractPlayerReferences(html, pageUrl) {
  var references = [];
  var expression = /<iframe\b([^>]*)>/gi;
  var match;

  while ((match = expression.exec(String(html || "")))) {
    var attributes = match[1];
    var lazyMatch = attributes.match(/data-src\s*=\s*["']([^"']+)["']/i);
    var srcMatch = attributes.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    var titleMatch = attributes.match(/(?:title|data-title)\s*=\s*["']([^"']+)["']/i);
    var url = absoluteUrl(lazyMatch ? lazyMatch[1] : srcMatch && srcMatch[1], pageUrl);
    if (url) references.push({ url: url, label: stripTags(titleMatch ? titleMatch[1] : "") || "Player" });
  }

  var seen = [];
  return references.filter(function(reference) {
    if (seen.indexOf(reference.url) !== -1) return false;
    seen.push(reference.url);
    return true;
  }).slice(0, 12);
}

function hostLabel(url) {
  var match = String(url || "").match(/^https:\/\/(?:www\.)?([^/]+)/i);
  var host = match ? match[1].split(".")[0] : "Player";
  if (/asyaanimeleri/i.test(host)) return "AsyaAnimeleri";
  if (/sibnet/i.test(host)) return "Sibnet";
  if (/dailymotion/i.test(host)) return "Dailymotion";
  if (/google/i.test(host)) return "Google Drive";
  return host.charAt(0).toUpperCase() + host.slice(1);
}

function sourceLabel(reference) {
  var label = stripTags(reference && reference.label || "");
  if (!label || /^(?:player|diger|diğer|toplu|diger player|diğer player|player toplu player)$/i.test(label)) return hostLabel(reference.url);
  return label.replace(/\s*player\s*/ig, " ").replace(/\s+/g, " ").trim() || hostLabel(reference.url);
}

function resolveAnimeTrPlayer(reference, episodeUrl) {
  var match = String(reference.url || "").match(/^https:\/\/([^/]*asyaanimeleri\.pw)\/video\/([A-Za-z0-9_-]+)/i);
  var media = [];
  if (!match) return Promise.resolve(media);

  var host = "https://" + match[1];
  var id = match[2];
  var endpoint = host + "/player/index.php?data=" + encodeURIComponent(id) + "&do=getVideo";
  var body = "hash=" + encodeURIComponent(id) + "&r=" + encodeURIComponent(episodeUrl || reference.url);

  // Toplu player endpointi iframe yerine imzalı gerçek HLS URL'si döndürür.
  return fetchResponse(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json,text/plain,*/*",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
      "X-Requested-With": "XMLHttpRequest",
      Referer: reference.url,
      Origin: host
    },
    body: body
  }).then(function(response) {
    return response.text().then(function(text) {
      if (isChallengePage(text)) throw challengeError();
      if (!response.ok) throw new Error("Player HTTP " + response.status);
      var data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error("Player JSON yanıtı okunamadı");
      }
      addMedia(media, data && data.securedLink, "Auto", reference.url, text, 0);
      addMedia(media, data && data.videoSource, "Auto", reference.url, text, 0);
      return media;
    });
  });
}

function resolveGoogleDriveMedia(source, pageUrl) {
  var initial = extractGoogleDriveMedia(source);
  if (!initial.length) return Promise.resolve([]);

  return Promise.all(initial.map(function(item) {
    return fetchResponse(item.url, {
      method: "GET",
      headers: { Accept: "text/html,video/*,*/*;q=0.8", "User-Agent": USER_AGENT, Referer: pageUrl }
    }).then(function(response) {
      if (!response.ok) throw new Error("Google Drive HTTP " + response.status);
      var contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (/video\/|mpegurl|octet-stream/.test(contentType)) return [item];
      return response.text().then(function(downloadPage) {
        if (isChallengePage(downloadPage)) throw challengeError();
        return extractGoogleDriveMedia(downloadPage).filter(function(confirmed) { return confirmed.url !== item.url; });
      });
    }).catch(function(error) {
      if (error && error.isChallenge) throw error;
      return [];
    });
  })).then(function(results) {
    var media = [];
    results.forEach(function(items) {
      items.forEach(function(item) {
        if (isPlayableMediaUrl(item.url) && !media.some(function(known) { return known.url === item.url; })) media.push(item);
      });
    });
    return media;
  });
}

function resolvePlayer(reference, episodeUrl) {
  var direct = extractMediaUrls(reference.url, episodeUrl);
  var promise;
  if (direct.length) return Promise.resolve(direct);

  if (/^https:\/\/[^/]*asyaanimeleri\.pw\/video\//i.test(reference.url)) {
    promise = resolveAnimeTrPlayer(reference, episodeUrl);
  } else if (/drive\.google\.com\/file\/d\//i.test(reference.url)) {
    promise = requestText(reference.url, episodeUrl).then(function(playerHtml) {
      return resolveGoogleDriveMedia(playerHtml, reference.url);
    });
  } else {
    promise = requestText(reference.url, episodeUrl).then(function(playerHtml) {
      return extractMediaUrls(playerHtml, reference.url);
    });
  }

  return promise.catch(function(error) {
    // 404 ve bozuk aynalar atlanır; gerçek challenge ise provider güvenli biçimde boş döner.
    if (error && error.isChallenge) throw error;
    return [];
  });
}

function streamHeaders(referer) {
  var headers = { "User-Agent": USER_AGENT };
  var origin = originOf(referer);
  if (referer) headers.Referer = referer;
  if (origin) headers.Origin = origin;
  return headers;
}

function extractStreamsFromPage(html, pageUrl, displayTitle, episodeTitle) {
  var references = extractPlayerReferences(html, pageUrl);
  var directMedia = extractMediaUrls(html, pageUrl);
  var streams = [];

  directMedia.forEach(function(media) {
    streams.push({
      name: PROVIDER_NAME + " - Direct",
      title: displayTitle + (episodeTitle ? " - " + episodeTitle : "") + " - " + media.quality,
      url: media.url,
      quality: media.quality,
      headers: streamHeaders(pageUrl)
    });
  });

  // Her player bağımsız çözülür; bir aynanın 404 olması diğer gerçek kaynakları engellemez.
  return Promise.all(references.map(function(reference) {
    return resolvePlayer(reference, pageUrl).then(function(media) {
      return { reference: reference, media: media };
    });
  })).then(function(results) {
    results.forEach(function(result) {
      var label = sourceLabel(result.reference);
      result.media.forEach(function(media) {
        streams.push({
          name: PROVIDER_NAME + " - " + label,
          title: displayTitle + (episodeTitle ? " - " + episodeTitle : "") + " - " + label + " - " + media.quality,
          url: media.url,
          quality: media.quality,
          headers: streamHeaders(result.reference.url)
        });
      });
    });

    var seen = [];
    return streams.filter(function(stream) {
      if (!isPlayableMediaUrl(stream.url) || seen.indexOf(stream.url) !== -1) return false;
      seen.push(stream.url);
      return true;
    });
  });
}

function streamsForCandidate(candidate, metadata, season, episode) {
  return requestText(candidate.url, BASE_URL + "/").then(function(detailHtml) {
    var displayName = providerDisplayTitle(candidate, metadata.displayTitle);
    var episodeUrl = episodeUrlForPage(detailHtml, candidate, metadata, season, episode);
    var displayTitle = displayName + " S" + Number(season || 1) + "E" + Number(episode || 1);
    if (!episodeUrl) return null;

    return requestText(episodeUrl, candidate.url).then(function(episodeHtml) {
      return extractStreamsFromPage(episodeHtml, episodeUrl, displayTitle, episodeTitleFromPage(episodeHtml, displayName));
    });
  });
}

function getStreams(tmdbId, mediaType, season, episode) {
  var identifierParts = String(tmdbId || "").split(":");
  var identifier = identifierParts[0];
  var metadata;
  var candidate;

  // AnimeTR sayfaları bölüm listesi olduğundan bu provider yalnızca doğrulanmış TV akışını ilan eder.
  if (identifierParts.length >= 3) {
    season = Number(identifierParts[1]) || season;
    episode = Number(identifierParts[2]) || episode;
    mediaType = "tv";
  }
  if (mediaType !== "tv") return Promise.resolve([]);

  return fetchMetadata(identifier, mediaType)
    .then(function(result) {
      metadata = result;
      return searchSeries(metadata, season);
    })
    .then(function(result) {
      candidate = result;
      if (!candidate) throw new Error("AnimeTR eşleşmesi bulunamadı");
      return streamsForCandidate(candidate, metadata, season, episode);
    })
    .then(function(streams) {
      if (streams !== null) return streams;
      if (Number(season || 1) <= 1) throw new Error("Hedef bölüm bulunamadı");

      // Sezon özel sayfası yoksa TMDB bölüm sayılarıyla birleşik seri sayfasını deneriz.
      return searchSeries(metadata, null).then(function(genericCandidate) {
        if (!genericCandidate || genericCandidate.url === candidate.url) throw new Error("Birleşik seride hedef bölüm bulunamadı");
        return streamsForCandidate(genericCandidate, metadata, season, episode).then(function(fallbackStreams) {
          if (fallbackStreams === null) throw new Error("Hedef bölüm bulunamadı");
          return fallbackStreams;
        });
      });
    })
    .catch(function(error) {
      console.error("[" + PROVIDER_NAME + "] " + (error && error.message ? error.message : String(error)));
      return [];
    });
}

if (typeof globalThis !== "undefined") globalThis.getStreams = getStreams;
if (typeof module !== "undefined") module.exports = { getStreams: getStreams };
