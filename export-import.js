window.WL = window.WL || {};

/**
 * @module export-import
 * @role Exports the word list to JSON, TXT, Markdown, or PDF downloads and imports backup JSON back into storage via the API.
 * @exposes WL.DataManager
 * @depends-on WL.State, WL.DOM, WL.API, WL.WordList
 */

document.addEventListener("DOMContentLoaded", function () {
  "use strict";
  const State = WL.State;
  const DOM = WL.DOM;

  // ── [EXPORT/IMPORT] ────────────────────────────────────────
  const DataManager = {
    download(content, fileName, type) {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    },

    async exportJson() {
      const words = await WL.API.listele();
      this.download(
        JSON.stringify(words, null, 2),
        "wordlistener_backup.json",
        "application/json",
      );
    },

    async exportTxt() {
      const words = await WL.API.listele();
      const content = words
        .map((i) => {
          let line = i.meaning ? `${i.word} - ${i.meaning}` : i.word;
          if (Array.isArray(i.tags) && i.tags.length)
            line += ` [${i.tags.join(", ")}]`;
          return line;
        })
        .join("\n");
      this.download(content, "kelime_listem.txt", "text/plain");
    },

    async exportMd() {
      const words = await WL.API.listele();
      const content = words
        .map((i) => {
          let line = `_ **${i.word}**: ${i.meaning || ""}`;
          if (Array.isArray(i.tags) && i.tags.length)
            line += ` \`${i.tags.join("\` \`")}\``;
          return line;
        })
        .join("\n");
      this.download(content, "kelime_listem.md", "text/markdown");
    },

    async exportPdf() {
      const words = await WL.API.listele();
      if (!window.jspdf) {
        alert("PDF kütüphanesi yüklenemedi.");
        return;
      }
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text("WordListener - Kelime Listem", 14, 20);
      doc.setFontSize(10);
      doc.text(new Date().toLocaleDateString("tr-TR"), 14, 28);
      const headers = [["Kelime", "Anlam", "Etiketler", "Favori", "Tarih"]];
      const data = words.map((w) => [
        w.word || "",
        w.meaning || "",
        Array.isArray(w.tags) && w.tags.length ? w.tags.join(", ") : "",
        w.is_favorite ? "★" : "",
        w.saved_at ? new Date(w.saved_at).toLocaleDateString("tr-TR") : "",
      ]);
      doc.autoTable({
        startY: 35,
        head: headers,
        body: data,
        theme: "striped",
        headStyles: {
          fillColor: [100, 130, 200],
          textColor: 255,
          fontStyle: "bold",
        },
        styles: { fontSize: 11, cellPadding: 3 },
        columnStyles: {
          0: { cellWidth: 40 },
          1: { cellWidth: "auto" },
          2: { cellWidth: 35 },
          3: { cellWidth: 15, halign: "center" },
          4: { cellWidth: 28, halign: "center" },
        },
      });
      doc.save("wordlistener_kelimelerim.pdf");
    },

    async import(e) {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          let wordsToImport;
          if (file.name.endsWith(".json")) {
            wordsToImport = JSON.parse(event.target.result);
          } else {
            wordsToImport = event.target.result
              .split("\n")
              .filter((l) => l.trim())
              .map((line) => {
                const parts = line.split(" - ");
                return {
                  word: parts[0].trim(),
                  meaning: parts[1]?.trim() || "",
                };
              });
          }

          const promises = wordsToImport.map((item) =>
            WL.API.ekle(typeof item === "object" ? item.word : item),
          );

          await Promise.all(promises);

          DOM.importLabel.style.backgroundColor = "#a6da95";
          DOM.importLabel.querySelector("span").innerText = "✓ Yüklendi!";

          setTimeout(() => {
            WL.WordList.render();
            DOM.settingsOverlay.style.display = "none";
            DOM.importLabel.style.backgroundColor = "";
            DOM.importLabel.querySelector("span").innerText = "Veri İçe Aktar";
            DOM.importFileInput.value = "";
          }, 1200);
        } catch (err) {
          alert("Hata: " + err.message);
        }
      };
      reader.readAsText(file);
    },
  };

  window.WL.DataManager = DataManager;
});
