window.WL = window.WL || {};

/**
 * @module note-manager
 * @role Per-word notes stored alongside word entries: inline preview, expandable textarea input, auto-resize, and save/load via chrome.storage.
 * @exposes WL.NoteManager
 * @depends-on WL.State, WL.DOM, WL.escapeHtml, WL.WordList
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [NOTE MANAGER — Handle word notes] ─────────────────────────────
  const NoteManager = (() => {
    const MAX_LENGTH = 500;
    const PREVIEW_LENGTH = 50;

    // Get note for a specific word from existing word storage
    async function getNote(word) {
      if (!word) return "";
      try {
        const result = await chrome.storage.local.get(["wordListenerWords"]);
        const words = result.wordListenerWords || [];
        const wordData = words.find(
          (w) => w.word && w.word.toLowerCase() === word.toLowerCase(),
        );
        return wordData ? wordData.note || "" : "";
      } catch {
        return "";
      }
    }

    // Save note for a specific word in existing word storage
    async function saveNote(word, note) {
      if (!word) return;
      try {
        const result = await chrome.storage.local.get(["wordListenerWords"]);
        let words = result.wordListenerWords || [];
        const wordIndex = words.findIndex(
          (w) => w.word && w.word.toLowerCase() === word.toLowerCase(),
        );

        if (wordIndex >= 0) {
          // Update existing word
          if (note && note.trim()) {
            words[wordIndex].note = note.trim().substring(0, MAX_LENGTH);
          } else {
            delete words[wordIndex].note; // Remove note field if empty
          }
          await chrome.storage.local.set({ wordListenerWords: words });
        }
      } catch {
        /* ignore storage errors */
      }
    }

    // Truncate text for preview
    function truncateForPreview(text) {
      if (!text) return "";
      const truncated =
        text.length > PREVIEW_LENGTH
          ? text.substring(0, PREVIEW_LENGTH) + "..."
          : text;
      return WL.escapeHtml(truncated);
    }

    // Render note preview for a word card
    function renderNotePreview(word, item) {
      const note = item ? item.note || "" : "";
      if (!note) return;

      const noteArea = document.querySelector(
        `.note-area[data-word="${WL.escapeHtml(word)}"]`,
      );
      if (!noteArea) return;

      const preview = noteArea.querySelector(".note-preview");
      const noteBtn = document.querySelector(
        `.note-btn[data-word="${WL.escapeHtml(word)}"]`,
      );

      if (preview) {
        preview.textContent = truncateForPreview(note);
        preview.style.display = "block";
      }

      if (noteBtn) {
        noteBtn.classList.add("has-note");
      }

      noteArea.style.display = "block";
    }

    // Show note input area
    function showNoteInput(word) {
      console.log("showNoteInput called for word:", word);
      const noteArea = document.querySelector(
        `.note-area[data-word="${WL.escapeHtml(word)}"]`,
      );
      console.log("Found note area:", noteArea);
      if (!noteArea) {
        console.log("Note area not found for word:", word);
        return;
      }

      const preview = noteArea.querySelector(".note-preview");
      const inputArea = noteArea.querySelector(".note-input-area");
      const textarea = noteArea.querySelector(".note-textarea");

      console.log("Found elements:", { preview, inputArea, textarea });

      // Make sure the note area is visible
      noteArea.style.display = "block";
      console.log("Made note area visible");

      if (preview) {
        preview.style.display = "none";
        console.log("Hidden preview");
      }
      if (inputArea) {
        inputArea.style.display = "block";
        console.log("Showing input area");
        // Load existing note if any
        getNote(word).then((note) => {
          console.log("Loading note:", note);
          if (textarea) textarea.value = note || "";
          textarea.focus();
        });
      }
    }

    // Hide note input area
    function hideNoteInput(word) {
      const noteArea = document.querySelector(
        `.note-area[data-word="${WL.escapeHtml(word)}"]`,
      );
      if (!noteArea) return;

      const preview = noteArea.querySelector(".note-preview");
      const inputArea = noteArea.querySelector(".note-input-area");

      if (inputArea) inputArea.style.display = "none";
      if (preview) {
        const note = preview.textContent;
        if (note) {
          preview.style.display = "block";
        } else {
          noteArea.style.display = "none";
        }
      }
    }

    // Save note from input
    async function saveNoteFromInput(word) {
      const noteArea = document.querySelector(
        `.note-area[data-word="${WL.escapeHtml(word)}"]`,
      );
      if (!noteArea) return;

      const textarea = noteArea.querySelector(".note-textarea");
      if (!textarea) return;

      const note = textarea.value.trim();
      await saveNote(word, note);

      // Re-render the entire word list to update note preview
      WL.WordList.render();
    }

    // Auto-resize textarea
    function autoResizeTextarea(textarea) {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 80) + "px";
    }

    return {
      getNote,
      saveNote,
      renderNotePreview,
      showNoteInput,
      hideNoteInput,
      saveNoteFromInput,
      autoResizeTextarea,
    };
  })();

  window.WL.NoteManager = NoteManager;
});
