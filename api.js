window.WL = window.WL || {};

/**
 * @module api
 * @role Chrome storage-backed word CRUD, translation, favorites, tags, example refresh, failed-translation repair, and shared HTML escaping/context rendering helpers.
 * @exposes WL.API
 * @depends-on WL.State, WL.DOM
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [API CLIENT] ───────────────────────────────────────────
  const API = (() => {
    const STORAGE_KEY = "wordListenerWords";
    const ORDER_STORAGE_KEY = "wordListenerManualOrder";

    function storageGet(keys) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.get(keys, (result) => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve(result);
        });
      });
    }

    function storageSet(items) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.set(items, () => {
          const err = chrome.runtime.lastError;
          if (err) reject(err);
          else resolve();
        });
      });
    }

    async function getWordsRaw() {
      const result = await storageGet([STORAGE_KEY]);
      const arr = result[STORAGE_KEY];
      return Array.isArray(arr) ? arr.map((row) => ({ ...row })) : [];
    }

    async function saveWords(words) {
      await storageSet({ [STORAGE_KEY]: words });
    }

    async function getManualOrder() {
      const result = await storageGet([ORDER_STORAGE_KEY]);
      return Array.isArray(result[ORDER_STORAGE_KEY])
        ? result[ORDER_STORAGE_KEY]
            .filter((word) => typeof word === "string")
            .map((word) => norm(word))
            .filter(Boolean)
        : [];
    }

    async function saveManualOrder(order) {
      const seen = new Set();
      const normalized = (Array.isArray(order) ? order : [])
        .map((word) => norm(word))
        .filter((word) => {
          if (!word || seen.has(word)) return false;
          seen.add(word);
          return true;
        });
      await storageSet({ [ORDER_STORAGE_KEY]: normalized });
    }

    function sortWords(words, manualOrder) {
      if (!manualOrder.length) {
        return words
          .slice()
          .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
      }

      const rank = new Map(manualOrder.map((word, index) => [word, index]));
      return words.slice().sort((a, b) => {
        const aRank = rank.get(norm(a.word));
        const bRank = rank.get(norm(b.word));
        if (aRank === undefined && bRank === undefined) {
          return (b.created_at || 0) - (a.created_at || 0);
        }
        if (aRank === undefined) return -1;
        if (bRank === undefined) return 1;
        return aRank - bRank;
      });
    }

    function norm(w) {
      return (w || "").trim().toLowerCase();
    }

    function showRepairNotice(message) {
      let notice = document.getElementById("wordlistener-repair-notice");
      if (!notice) {
        notice = document.createElement("div");
        notice.id = "wordlistener-repair-notice";
        notice.style.cssText = "position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:300;max-width:260px;padding:9px 12px;border:1px solid #ed8796;border-radius:9px;background:#363a4f;color:#f5bde6;font:600 12px system-ui,sans-serif;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.35);";
        document.body.appendChild(notice);
      }
      notice.textContent = message;
      notice.style.display = "block";
      clearTimeout(showRepairNotice.timer);
      showRepairNotice.timer = setTimeout(() => {
        notice.style.display = "none";
      }, 3500);
    }

    function collectExamplesFromDictionaryData(data) {
      const examples = [];
      if (!Array.isArray(data)) return examples;
      for (const entry of data) {
        const meanings = entry.meanings;
        if (!Array.isArray(meanings)) continue;
        for (const m of meanings) {
          const defs = m.definitions;
          if (!Array.isArray(defs)) continue;
          for (const d of defs) {
            const ex =
              d && typeof d.example === "string" ? d.example.trim() : "";
            if (ex) examples.push(ex);
          }
        }
      }
      return examples;
    }

    async function fetchDictionaryExampleStrings(englishWord) {
      const w = (englishWord || "").trim();
      if (!w) return [];
      const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const data = await res.json().catch(() => null);
      return collectExamplesFromDictionaryData(data);
    }

    async function pickRandomExampleForWord(englishWord) {
      const list = await fetchDictionaryExampleStrings(englishWord);
      if (!list.length) return "Bu kelime için örnek cümle bulunamadı.";
      return list[Math.floor(Math.random() * list.length)];
    }

    async function translateWithFallback(word, sourceLang = null, targetLang = null) {
      const q = (word || "").trim();
      if (!q) return { ok: false, error: "Çevrilecek metin boş." };
      const src = sourceLang || State.translate.sourceLang;
      const tgt = targetLang || State.translate.targetLang;

      try {
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${src}|${tgt}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
        const data = await res.json().catch(() => ({}));
        const text = data?.responseData?.translatedText;
        if (typeof text !== "string") throw new Error("MyMemory geçerli çeviri döndürmedi.");
        const trimmed = text.trim();
        if (!trimmed) throw new Error("MyMemory boş çeviri döndürdü.");
        return { ok: true, translation: trimmed, alternatives: [] };
      } catch (myMemoryError) {
        try {
          const url = `https://translate.google.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(tgt)}&dt=t&q=${encodeURIComponent(q)}`;
          const res = await fetch(url);
          if (!res.ok) throw new Error(`Google Translate HTTP ${res.status}`);
          const data = await res.json().catch(() => null);
          const translation = Array.isArray(data?.[0])
            ? data[0]
                .filter((part) => Array.isArray(part) && typeof part[0] === "string")
                .map((part) => part[0])
                .join("")
                .trim()
            : "";
          if (!translation) throw new Error("Google Translate geçerli çeviri döndürmedi.");
          return { ok: true, translation, alternatives: [] };
        } catch (googleError) {
          return {
            ok: false,
            error: `${myMemoryError.message}; ${googleError.message}`,
          };
        }
      }
    }

    async function cevir(word, sourceLang = null, targetLang = null) {
      const result = await translateWithFallback(word, sourceLang, targetLang);
      return result.ok ? result.translation : "Çeviri alınamadı";
    }

    function hasFailedTranslation(row) {
      const meaning = String(row?.meaning || row?.translation || "").trim();
      return row?.translationStatus === "failed"
        || meaning === "Çeviri alınamadı"
        || meaning === "Çeviri alınamadı.";
    }

    async function repairFailedTranslations() {
      const candidates = (await getWordsRaw()).filter(hasFailedTranslation);
      let repaired = 0;
      let failed = 0;

      for (const candidate of candidates) {
        const result = await translateWithFallback(candidate.word, "en", "tr");
        if (!result.ok) {
          console.warn("WordListener repair failed:", {
            word: candidate.word,
            error: result.error,
          });
          failed++;
          continue;
        }

        // Her kayıt öncesi listeyi yeniden oku; popup açıkken yapılan diğer değişiklikleri koru.
        const latestWords = await getWordsRaw();
        const row = latestWords.find((item) => norm(item.word) === norm(candidate.word));
        if (!row || !hasFailedTranslation(row)) continue;

        row.meaning = result.translation;
        row.alternatives = result.alternatives;
        row.translationStatus = "ok";
        row.translationError = "";
        row.translationFailedAt = null;
        await saveWords(latestWords);
        repaired++;
      }

      return { attempted: candidates.length, repaired, failed };
    }

    async function ekle(word) {
      const trimmed = (word || "").trim();
      if (!trimmed) {
        return {
          ok: false,
          status: 400,
          json: async () => ({ status: "hata" }),
        };
      }

      const all = await getWordsRaw();
      const key = norm(trimmed);
      const exists = all.some((row) => norm(row.word) === key);
      if (exists) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: "zaten_var" }),
        };
      }

      const meaning = await cevir(trimmed);
      const example = await pickRandomExampleForWord(trimmed);

      const newRow = {
        word: trimmed,
        meaning: meaning || "",
        example: example || "",
        is_favorite: false,
        created_at: Date.now(),
      };

      all.push(newRow);
      await saveWords(all);

      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "kaydedildi",
          meaning: newRow.meaning,
          example: newRow.example,
        }),
      };
    }

    async function sil(word) {
      const key = norm(word);
      if (!key) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      const all = await getWordsRaw();
      const idx = all.findIndex((row) => norm(row.word) === key);
      if (idx === -1) {
        return { ok: false, status: 404, json: async () => ({}) };
      }
      all.splice(idx, 1);
      await saveWords(all);
      return { ok: true, status: 200, json: async () => ({}) };
    }

    async function favoriDegistir(word) {
      const key = norm(word);
      const all = await getWordsRaw();
      const row = all.find((r) => norm(r.word) === key);
      if (!row) {
        return {
          ok: false,
          status: 404,
          json: async () => ({ status: "bulunamadı" }),
        };
      }
      row.is_favorite = !row.is_favorite;
      await saveWords(all);
      const isFavorite = !!row.is_favorite;
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: "güncellendi", is_favorite: isFavorite }),
      };
    }

    async function ornekYenile(word) {
      const w = (word || "").trim();
      let picked = "Bu kelime için örnek cümle bulunamadı.";
      try {
        const examples = await fetchDictionaryExampleStrings(w);
        if (examples.length) {
          picked = examples[Math.floor(Math.random() * examples.length)];
        }
      } catch {
        picked = "Bu kelime için örnek cümle bulunamadı.";
      }

      const all = await getWordsRaw();
      const idx = all.findIndex((row) => norm(row.word) === norm(w));
      if (idx !== -1) {
        all[idx].example = picked;
        await saveWords(all);
      }

      return picked;
    }

    async function etiketEkle(word, tag) {
      const key = norm(word);
      const tagNorm = (tag || "").trim();
      if (!key || !tagNorm) return;
      const all = await getWordsRaw();
      const row = all.find((r) => norm(r.word) === key);
      if (!row) return;
      if (!Array.isArray(row.tags)) row.tags = [];
      if (row.tags.includes(tagNorm)) return;
      row.tags.push(tagNorm);
      await saveWords(all);
    }

    async function etiketSil(word, tag) {
      const key = norm(word);
      const tagNorm = (tag || "").trim();
      if (!key || !tagNorm) return;
      const all = await getWordsRaw();
      const row = all.find((r) => norm(r.word) === key);
      if (!row || !Array.isArray(row.tags)) return;
      row.tags = row.tags.filter((t) => t !== tagNorm);
      await saveWords(all);
    }

    async function etiketListele() {
      const all = await getWordsRaw();
      const tagSet = new Set();
      all.forEach((row) => {
        if (Array.isArray(row.tags)) row.tags.forEach((t) => tagSet.add(t));
      });
      return [...tagSet].sort();
    }

    async function restoreRow(row) {
      if (!row?.word) return { ok: false };
      const all = await getWordsRaw();
      const key = norm(row.word);
      if (all.some((r) => norm(r.word) === key))
        return { ok: true, status: 200 };
      all.push({ ...row, created_at: row.created_at || Date.now() });
      await saveWords(all);
      return { ok: true, status: 201 };
    }

    return {
      async listele() {
        const words = await getWordsRaw();
        const manualOrder = await getManualOrder();
        return sortWords(words, manualOrder);
      },
      cevir,
      repairFailedTranslations,
      showRepairNotice,
      ekle,
      sil,
      restoreRow,
      favoriDegistir,
      ornekYenile,
      etiketEkle,
      etiketSil,
      etiketListele,
      getManualOrder,
      saveManualOrder,
    };
  })();

  function escapeHtml(unsafe) {
    if (unsafe == null) return "";
    return String(unsafe)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderContextHtml(item) {
    if (!item) return "";

    const sourceUrl = item.sourceUrl || "";

    // Only show source domain when showSourceDomain toggle is ON and sourceUrl exists
    if (State.showSourceDomain && sourceUrl) {
      let domain = "";
      try {
        const urlObj = new URL(sourceUrl);
        domain = urlObj.hostname.replace(/^www\./, "");
      } catch {
        domain = sourceUrl;
      }

      if (domain) {
        const escapedDomain = escapeHtml(domain);
        return `<div class="word-source-domain">${escapedDomain}</div>`;
      }
    }

    // Dictionary source badge is permanently removed - return empty string
    return "";
  }

  window.WL.API = API;
  window.WL.escapeHtml = escapeHtml;
  window.WL.renderContextHtml = renderContextHtml;
});
