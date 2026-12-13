/**
 * Shared translation: cache → Azure proxy → MyMemory.
 * No API keys in the client. Set chrome.storage.sync.translateProxyUrl
 * to the worker / Vite /api/translate URL to enable Azure.
 */
(function (root) {
  "use strict";

  const CACHE_STORAGE_KEY = "wordlistener.translationCache.v1";
  const MAX_CACHE = 400;
  const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
  const LANGUAGE_CODES = {
    English: "en",
    Turkish: "tr",
    German: "de",
    Spanish: "es",
    French: "fr",
    Italian: "it",
  };

  const memoryCache = new Map();

  function languageCode(language) {
    const value = String(language || "").trim();
    return LANGUAGE_CODES[value] || value.toLowerCase() || "en";
  }

  function cacheKey(source, target, text) {
    return `${source}|${target}|${text.trim().toLocaleLowerCase()}`;
  }

  function isChromeStorage() {
    return typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (!isChromeStorage()) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, (result) => resolve(result || {}));
    });
  }

  function storageSet(items) {
    return new Promise((resolve) => {
      if (!isChromeStorage()) {
        resolve();
        return;
      }
      chrome.storage.local.set(items, () => resolve());
    });
  }

  async function readCacheMap() {
    const stored = await storageGet([CACHE_STORAGE_KEY]);
    const cache = stored[CACHE_STORAGE_KEY];
    return cache && typeof cache === "object" ? cache : {};
  }

  async function getCached(source, target, text) {
    const key = cacheKey(source, target, text);
    if (memoryCache.has(key)) return memoryCache.get(key);
    const cache = await readCacheMap();
    const entry = cache[key];
    const value = entry && typeof entry.text === "string" ? entry.text : "";
    if (value) memoryCache.set(key, value);
    return value;
  }

  async function setCached(source, target, text, translation) {
    const key = cacheKey(source, target, text);
    memoryCache.set(key, translation);
    const cache = await readCacheMap();
    cache[key] = { text: translation, ts: Date.now() };
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) {
      keys
        .sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0))
        .slice(0, keys.length - MAX_CACHE)
        .forEach((oldKey) => {
          delete cache[oldKey];
        });
    }
    await storageSet({ [CACHE_STORAGE_KEY]: cache });
  }

  async function getProxyUrl() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      const stored = await new Promise((resolve) => {
        chrome.storage.sync.get(["translateProxyUrl"], (result) => resolve(result || {}));
      });
      if (typeof stored.translateProxyUrl === "string" && stored.translateProxyUrl.trim()) {
        return stored.translateProxyUrl.trim().replace(/\/$/, "");
      }
    }
    if (typeof root.WL_TRANSLATE_PROXY_URL === "string" && root.WL_TRANSLATE_PROXY_URL.trim()) {
      return root.WL_TRANSLATE_PROXY_URL.trim().replace(/\/$/, "");
    }
    return "";
  }

  function isBadMyMemory(text) {
    return /^(?:mymemory warning|query length limit exceeded|please try again)/i.test(text);
  }

  async function translateAzure(text, source, target, signal) {
    const proxyUrl = await getProxyUrl();
    if (!proxyUrl) return { ok: false, error: "Azure proxy not configured" };

    const response = await fetch(proxyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        sourceLanguage: source,
        targetLanguage: target,
      }),
      signal,
    });
    if (!response.ok) throw new Error(`Azure proxy HTTP ${response.status}`);
    const payload = await response.json().catch(() => ({}));
    const translation = typeof payload.translation === "string" ? payload.translation.trim() : "";
    if (!translation) throw new Error("Azure proxy returned no translation");
    return {
      ok: true,
      translation,
      provider: "azure",
      detectedSource: payload.detectedSource || source,
    };
  }

  async function translateMyMemory(text, source, target, signal) {
    const src = source === "auto" ? "en" : source;
    const url = `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(target)}`;
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`MyMemory HTTP ${response.status}`);
    const payload = await response.json().catch(() => ({}));
    const translation = typeof payload?.responseData?.translatedText === "string"
      ? payload.responseData.translatedText.trim()
      : "";
    if (!translation || isBadMyMemory(translation)) {
      throw new Error("MyMemory returned no usable translation");
    }
    return { ok: true, translation, provider: "mymemory", detectedSource: src };
  }

  async function translate({ text, sourceLanguage, targetLanguage, source, target, signal } = {}) {
    const q = String(text || "").trim();
    const src = languageCode(sourceLanguage || source || "en");
    const tgt = languageCode(targetLanguage || target || "tr");
    if (!q) return { ok: false, translation: "", error: "Çevrilecek metin boş." };

    const cached = await getCached(src, tgt, q);
    if (cached) {
      return { ok: true, translation: cached, provider: "cache", detectedSource: src };
    }

    try {
      const azure = await translateAzure(q, src, tgt, signal);
      if (azure.ok) {
        await setCached(src, tgt, q, azure.translation);
        return azure;
      }
    } catch (error) {
      if (error?.name === "AbortError") return { ok: false, translation: "", error: "aborted", aborted: true };
    }

    try {
      const myMemory = await translateMyMemory(q, src, tgt, signal);
      await setCached(src, tgt, q, myMemory.translation);
      return myMemory;
    } catch (error) {
      if (error?.name === "AbortError") return { ok: false, translation: "", error: "aborted", aborted: true };
      return { ok: false, translation: "", error: error?.message || "Çeviri alınamadı" };
    }
  }

  function formatMeaning(text, language) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    const locales = {
      English: "en",
      Turkish: "tr",
      French: "fr",
      German: "de",
      Spanish: "es",
      Italian: "it",
      en: "en",
      tr: "tr",
      fr: "fr",
      de: "de",
      es: "es",
      it: "it",
    };
    const locale = locales[language] || "tr";
    return raw
      .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
      .replace(/\s+/g, " ")
      .replace(/^-+|-+$/g, "")
      .trim()
      .toLocaleLowerCase(locale);
  }

  root.WL = root.WL || {};
  root.WL.Translate = {
    translate,
    languageCode,
    formatMeaning,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
