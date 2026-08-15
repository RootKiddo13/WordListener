window.WL = window.WL || {};

/**
 * @module search
 * @role Binds the permanent search input, keeps query text in shared state, and filters the word list by matching word or meaning substrings.
 * @exposes WL.Search
 * @depends-on WL.State, WL.DOM, WL.WordList
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [SEARCH MODULE — Permanent search bar] ─────────────────
  const Search = (() => {
    function onInput(e) {
      State.search.text = e.target.value.trim().toLowerCase();
      WL.WordList.render();
    }

    function matchesSearch(word, meaning) {
      if (!State.search.text) return true;
      const query = State.search.text;
      const wordMatch = (word || "").toLowerCase().includes(query);
      const meaningMatch = (meaning || "").toLowerCase().includes(query);
      return wordMatch || meaningMatch;
    }

    function showNoResults(show) {
      const noResultsEl = document.getElementById("search-no-results");
      if (noResultsEl) {
        noResultsEl.style.display = show ? "block" : "none";
      }
    }

    function init() {
      if (DOM.searchInput) {
        DOM.searchInput.addEventListener("input", onInput);
      }
    }

    return { init, matchesSearch, showNoResults };
  })();

  window.WL.Search = Search;
});
