/**
 * editor.js
 * =========
 * Note editor page logic: loading/saving a note, auto-save, tags, folder
 * assignment, markdown preview, version history, and the full AI assistant
 * panel (both the synchronous /ai/generate endpoint and the streaming
 * /ai/stream endpoint, depending on the action).
 */
(function () {
  const shell = document.querySelector(".editor-shell");
  let noteId = shell.dataset.noteId;

  const els = {
    titleInput: document.getElementById("titleInput"),
    contentTextarea: document.getElementById("contentTextarea"),
    markdownPreview: document.getElementById("markdownPreview"),
    previewToggleBtn: document.getElementById("previewToggleBtn"),
    folderSelect: document.getElementById("folderSelect"),
    tagChips: document.getElementById("tagChips"),
    tagInput: document.getElementById("tagInput"),
    saveIndicator: document.getElementById("saveIndicator"),
    wordCount: document.getElementById("wordCount"),
    charCount: document.getElementById("charCount"),
    lastUpdated: document.getElementById("lastUpdated"),
    favoriteBtn: document.getElementById("favoriteBtn"),
    pinBtn: document.getElementById("pinBtn"),
    historyBtn: document.getElementById("historyBtn"),
    moreMenuBtn: document.getElementById("moreMenuBtn"),
    moreMenu: document.getElementById("moreMenu"),
    historyBackdrop: document.getElementById("historyBackdrop"),
    historyList: document.getElementById("historyList"),
    historyCloseBtn: document.getElementById("historyCloseBtn"),
    aiConfigHint: document.getElementById("aiConfigHint"),
    aiTranslateOptions: document.getElementById("aiTranslateOptions"),
    targetLanguageInput: document.getElementById("targetLanguageInput"),
    aiResult: document.getElementById("aiResult"),
    aiResultTitle: document.getElementById("aiResultTitle"),
    aiResultBody: document.getElementById("aiResultBody"),
    aiResultActions: document.getElementById("aiResultActions"),
    aiResultClose: document.getElementById("aiResultClose"),
    aiApplyBtn: document.getElementById("aiApplyBtn"),
    aiCopyBtn: document.getElementById("aiCopyBtn"),
    aiLoading: document.getElementById("aiLoading"),
    aiLoadingLabel: document.getElementById("aiLoadingLabel"),
    statusBanner: document.getElementById("statusBanner"),
    statusBannerText: document.getElementById("statusBannerText"),
    restoreBtn: document.getElementById("restoreBtn"),
    deleteForeverBtn: document.getElementById("deleteForeverBtn"),
  };

  const state = {
    note: null,
    tags: [],
    isFavorite: false,
    isPinned: false,
    isPreview: false,
    lastAiResultText: null,
    lastAiAction: null,
  };

  const STRUCTURED_ACTIONS = new Set([
    "action_items", "key_points", "meeting_notes", "study_notes", "flashcards", "quiz",
  ]);

  const ACTION_LABELS = {
    summarize: "Summary", improve_writing: "Improved writing", fix_grammar: "Grammar fixes",
    rewrite: "Rewritten text", expand: "Expanded text", shorten: "Shortened text",
    translate: "Translation", action_items: "Action items", key_points: "Key points",
    meeting_notes: "Meeting notes", study_notes: "Study notes", flashcards: "Flashcards", quiz: "Quiz",
  };

  // ---------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------
  async function loadFolders() {
    try {
      const folders = await API.listFolders();
      els.folderSelect.innerHTML = `<option value="">No folder</option>` +
        folders.map((f) => `<option value="${f.id}">${escapeHtml(f.name)}</option>`).join("");
      if (state.note?.folder_id) els.folderSelect.value = state.note.folder_id;
    } catch (err) {
      Toast.error("Could not load folders: " + err.message);
    }
  }

  async function loadNote() {
    if (!noteId) return;
    try {
      const note = await API.getNote(noteId);
      state.note = note;
      state.isFavorite = note.is_favorite;
      state.isPinned = note.is_pinned;
      els.titleInput.value = note.title === "Untitled Note" ? "" : note.title;
      els.contentTextarea.value = note.content;
      renderTags(note.tags.map((t) => t.name));
      updateStats(note);
      updateFavoriteButton();
      updatePinButton();
      renderStatus();
      if (els.folderSelect.options.length) els.folderSelect.value = note.folder_id || "";
    } catch (err) {
      Toast.error("Could not load note: " + err.message);
    }
  }

  function updateStats(note) {
    els.wordCount.textContent = `${note.word_count} word${note.word_count === 1 ? "" : "s"}`;
    els.charCount.textContent = `${note.char_count} characters`;
    els.lastUpdated.textContent = `Updated ${timeAgo(note.updated_at)}`;
  }

  function updateFavoriteButton() {
    els.favoriteBtn.textContent = state.isFavorite ? "★" : "☆";
    els.favoriteBtn.style.color = state.isFavorite ? "var(--warn)" : "";
  }

  function updatePinButton() {
    els.pinBtn.style.opacity = state.isPinned ? "1" : "0.5";
  }

  // Archived and trashed notes can be opened from the dashboard; without this
  // banner there was no way to bring them back or delete them for good.
  function renderStatus() {
    const status = state.note?.status || "active";
    els.statusBanner.hidden = status === "active";
    els.statusBannerText.textContent = status === "deleted"
      ? "This note is in the Trash."
      : "This note is archived.";
    els.deleteForeverBtn.hidden = status !== "deleted";
    els.moreMenu.querySelector('[data-action="archive"]').hidden = status === "archived";
    els.moreMenu.querySelector('[data-action="delete"]').hidden = status === "deleted";
  }

  // A blank /editor page has no note yet: the first save creates it.
  let creating = null;
  async function ensureNote() {
    if (noteId) return noteId;
    if (!creating) {
      creating = API.createNote({
        title: els.titleInput.value.trim() || "Untitled Note",
        content: els.contentTextarea.value,
        folder_id: els.folderSelect.value || null,
        tag_names: state.tags,
      }).then((note) => {
        noteId = note.id;
        shell.dataset.noteId = note.id;
        state.note = note;
        history.replaceState(null, "", `/editor/${note.id}`);
        return note.id;
      }).finally(() => { creating = null; });
    }
    return creating;
  }

  function requireNote() {
    if (noteId) return true;
    Toast.error("Write something first, then try again.");
    return false;
  }

  // ---------------------------------------------------------------------
  // Autosave
  // ---------------------------------------------------------------------
  const saveNow = debounce(async () => {
    els.saveIndicator.textContent = "Saving...";
    els.saveIndicator.className = "save-indicator saving";
    try {
      await ensureNote();
      const payload = {
        title: els.titleInput.value.trim() || "Untitled Note",
        content: els.contentTextarea.value,
        folder_id: els.folderSelect.value || null,
        tag_names: state.tags,
      };
      const note = await API.updateNote(noteId, payload);
      state.note = note;
      updateStats(note);
      els.saveIndicator.textContent = "Saved";
      els.saveIndicator.className = "save-indicator";
      if (els.markdownPreview && !els.markdownPreview.hidden) {
        els.markdownPreview.innerHTML = renderMarkdown(note.content);
      }
    } catch (err) {
      els.saveIndicator.textContent = "Save failed";
      els.saveIndicator.className = "save-indicator error";
      Toast.error("Autosave failed: " + err.message);
    }
  }, 700);

  function wireAutosave() {
    els.titleInput.addEventListener("input", () => { els.saveIndicator.textContent = "Editing..."; saveNow(); });
    els.contentTextarea.addEventListener("input", () => {
      els.saveIndicator.textContent = "Editing...";
      const text = els.contentTextarea.value;
      els.wordCount.textContent = `${text.trim() ? text.trim().split(/\s+/).length : 0} words`;
      els.charCount.textContent = `${text.length} characters`;
      saveNow();
    });
    els.folderSelect.addEventListener("change", saveNow);
  }

  // ---------------------------------------------------------------------
  // Tags
  // ---------------------------------------------------------------------
  function renderTags(tags) {
    state.tags = tags;
    els.tagChips.innerHTML = tags.map((t) => `
      <span class="tag-chip">${escapeHtml(t)} <button data-remove-tag="${escapeHtml(t)}">✕</button></span>
    `).join("");
    els.tagChips.querySelectorAll("[data-remove-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tags = state.tags.filter((t) => t !== btn.dataset.removeTag);
        renderTags(state.tags);
        saveNow();
      });
    });
  }

  function wireTagInput() {
    els.tagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && els.tagInput.value.trim()) {
        e.preventDefault();
        const value = els.tagInput.value.trim().toLowerCase();
        if (!state.tags.includes(value)) {
          state.tags.push(value);
          renderTags(state.tags);
          saveNow();
        }
        els.tagInput.value = "";
      }
    });
  }

  // ---------------------------------------------------------------------
  // Note actions: favorite, pin, duplicate, archive, delete
  // ---------------------------------------------------------------------
  function wireNoteActions() {
    els.favoriteBtn.addEventListener("click", async () => {
      if (!requireNote()) return;
      try {
        const result = await API.toggleFavorite(noteId);
        state.isFavorite = result.is_favorite;
        updateFavoriteButton();
        Toast.success(state.isFavorite ? "Added to favorites" : "Removed from favorites");
      } catch (err) { Toast.error(err.message); }
    });

    els.pinBtn.addEventListener("click", async () => {
      if (!requireNote()) return;
      try {
        const note = await API.updateNote(noteId, { is_pinned: !state.isPinned });
        state.isPinned = note.is_pinned;
        updatePinButton();
        Toast.success(state.isPinned ? "Note pinned" : "Note unpinned");
      } catch (err) { Toast.error(err.message); }
    });

    els.restoreBtn.addEventListener("click", async () => {
      try {
        state.note = await API.restoreNote(noteId);
        renderStatus();
        Toast.success("Note restored");
      } catch (err) { Toast.error(err.message); }
    });

    els.deleteForeverBtn.addEventListener("click", async () => {
      if (!confirm("Delete this note forever? This cannot be undone.")) return;
      try {
        await API.deleteNoteForever(noteId);
        window.location.href = "/";
      } catch (err) { Toast.error(err.message); }
    });

    els.moreMenuBtn.addEventListener("click", () => { els.moreMenu.hidden = !els.moreMenu.hidden; });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".menu-wrapper")) els.moreMenu.hidden = true;
    });

    els.moreMenu.addEventListener("click", async (e) => {
      const action = e.target.dataset.action;
      if (!action) return;
      els.moreMenu.hidden = true;
      if (!requireNote()) return;
      try {
        if (action === "duplicate") {
          const copy = await API.duplicateNote(noteId);
          Toast.success("Note duplicated");
          window.location.href = `/editor/${copy.id}`;
        } else if (action === "archive") {
          await API.archiveNote(noteId);
          Toast.success("Note archived");
          window.location.href = "/";
        } else if (action === "delete") {
          if (!confirm("Move this note to trash?")) return;
          await API.deleteNote(noteId);
          Toast.success("Note moved to trash");
          window.location.href = "/";
        }
      } catch (err) { Toast.error(err.message); }
    });
  }

  // ---------------------------------------------------------------------
  // Markdown preview
  // ---------------------------------------------------------------------
  function wirePreviewToggle() {
    els.previewToggleBtn.addEventListener("click", () => {
      state.isPreview = !state.isPreview;
      els.contentTextarea.hidden = state.isPreview;
      els.markdownPreview.hidden = !state.isPreview;
      if (state.isPreview) els.markdownPreview.innerHTML = renderMarkdown(els.contentTextarea.value);
    });
  }

  // ---------------------------------------------------------------------
  // History
  // ---------------------------------------------------------------------
  function wireHistory() {
    els.historyBtn.addEventListener("click", async () => {
      if (!requireNote()) return;
      try {
        const history = await API.getHistory(noteId);
        els.historyList.innerHTML = history.length ? history.map((h) => `
          <div class="history-item" data-content="${encodeURIComponent(h.content_snapshot)}" data-title="${encodeURIComponent(h.title_snapshot)}">
            <div class="history-meta"><span>${escapeHtml(h.change_type)}</span><span>${timeAgo(h.created_at)}</span></div>
            <div class="history-summary">${escapeHtml(h.change_summary || h.title_snapshot)}</div>
          </div>
        `).join("") : `<p class="muted">No history yet.</p>`;

        els.historyList.querySelectorAll(".history-item").forEach((item) => {
          item.addEventListener("click", () => {
            if (!confirm("Restore this version into the editor? (You can still save to keep or discard it.)")) return;
            els.titleInput.value = decodeURIComponent(item.dataset.title);
            els.contentTextarea.value = decodeURIComponent(item.dataset.content);
            els.historyBackdrop.hidden = true;
            saveNow();
          });
        });
        els.historyBackdrop.hidden = false;
      } catch (err) { Toast.error(err.message); }
    });
    els.historyCloseBtn.addEventListener("click", () => { els.historyBackdrop.hidden = true; });
    els.historyBackdrop.addEventListener("click", (e) => { if (e.target === els.historyBackdrop) els.historyBackdrop.hidden = true; });
  }

  // ---------------------------------------------------------------------
  // AI Assistant
  // ---------------------------------------------------------------------
  async function checkAiConfig() {
    try {
      const health = await API.get("/health");
      els.aiConfigHint.textContent = health.ai_configured ? "" : "AI is turned off on this server.";
    } catch (_) { /* ignore */ }
  }

  function renderStructuredResult(action, json) {
    if (action === "action_items" || (action === "meeting_notes" && json.action_items)) {
      const items = json.action_items || [];
      let html = "";
      if (json.summary) html += `<p><strong>${escapeHtml(json.summary)}</strong></p>`;
      if (json.attendees?.length) html += `<p><em>Attendees: ${json.attendees.map(escapeHtml).join(", ")}</em></p>`;
      if (json.decisions?.length) html += `<p><em>Decisions:</em></p><ul>${json.decisions.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`;
      html += `<ul>${items.map((i) => `<li><strong>${escapeHtml(i.task)}</strong>${i.owner ? ` - ${escapeHtml(i.owner)}` : ""}${i.due_date ? ` (due ${escapeHtml(i.due_date)})` : ""} ${i.priority ? ` <em>[${escapeHtml(i.priority)}]</em>` : ""}</li>`).join("")}</ul>`;
      return html;
    }
    if (action === "key_points" || action === "study_notes") {
      return `<ul>${(json.key_points || []).map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>`;
    }
    if (action === "flashcards") {
      return (json.flashcards || []).map((f) => `
        <div class="flashcard"><div class="q">Q: ${escapeHtml(f.question)}</div><div class="a">A: ${escapeHtml(f.answer)}</div></div>
      `).join("");
    }
    if (action === "quiz") {
      return (json.questions || []).map((q, idx) => `
        <div class="quiz-q">
          <div><strong>${idx + 1}. ${escapeHtml(q.question)}</strong></div>
          ${(q.options || []).map((o) => `<div class="opt ${o === q.correct_answer ? "correct" : ""}">${escapeHtml(o)}</div>`).join("")}
          ${q.explanation ? `<div class="muted">${escapeHtml(q.explanation)}</div>` : ""}
        </div>
      `).join("");
    }
    return `<pre>${escapeHtml(JSON.stringify(json, null, 2))}</pre>`;
  }

  async function runAiAction(action, btn) {
    const text = els.contentTextarea.value.trim();
    if (!text) { Toast.error("Write some content first"); return; }

    let targetLanguage;
    if (action === "translate") {
      targetLanguage = els.targetLanguageInput.value.trim();
      if (!targetLanguage) { Toast.error("Enter a target language"); return; }
    }

    btn.classList.add("loading");
    els.aiLoading.hidden = false;
    els.aiResult.hidden = true;
    els.aiLoadingLabel.textContent = `Running "${ACTION_LABELS[action]}"...`;

    try {
      if (STRUCTURED_ACTIONS.has(action)) {
        const response = await API.aiGenerate({ text, action, note_id: null });
        showResult(action, null, response.result_json);
      } else {
        let accumulated = "";
        els.aiLoading.hidden = true;
        els.aiResult.hidden = false;
        els.aiResultTitle.textContent = ACTION_LABELS[action];
        els.aiResultBody.textContent = "";
        els.aiResultActions.hidden = true;

        await API.aiStream(
          { text, action, target_language: targetLanguage, note_id: null },
          (delta) => { accumulated += delta; els.aiResultBody.textContent = accumulated; },
          () => {
            state.lastAiResultText = accumulated;
            state.lastAiAction = action;
            els.aiResultActions.hidden = false;
          },
          (errorMsg) => { Toast.error(errorMsg); }
        );
      }
    } catch (err) {
      Toast.error("AI request failed: " + err.message);
      els.aiResult.hidden = true;
    } finally {
      btn.classList.remove("loading");
      els.aiLoading.hidden = true;
    }
  }

  function showResult(action, text, json) {
    els.aiResult.hidden = false;
    els.aiResultTitle.textContent = ACTION_LABELS[action] || "Result";
    if (json) {
      els.aiResultBody.innerHTML = renderStructuredResult(action, json);
      els.aiResultActions.hidden = true; // structured results are not "applied" as raw content
      state.lastAiResultText = null;
    } else {
      els.aiResultBody.textContent = text;
      els.aiResultActions.hidden = false;
      state.lastAiResultText = text;
    }
    state.lastAiAction = action;
  }

  function wireAiPanel() {
    document.querySelectorAll(".ai-action-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.action;
        els.aiTranslateOptions.hidden = action !== "translate";
        if (action === "translate" && !els.targetLanguageInput.value) {
          els.targetLanguageInput.focus();
        }
        runAiAction(action, btn);
      });
    });

    els.aiResultClose.addEventListener("click", () => { els.aiResult.hidden = true; });

    els.aiApplyBtn.addEventListener("click", async () => {
      if (!state.lastAiResultText) return;
      els.contentTextarea.value = state.lastAiResultText;
      els.contentTextarea.dispatchEvent(new Event("input"));
      Toast.success("Applied to note");
      els.aiResult.hidden = true;
    });

    els.aiCopyBtn.addEventListener("click", async () => {
      if (!state.lastAiResultText) return;
      await navigator.clipboard.writeText(state.lastAiResultText);
      Toast.success("Copied to clipboard");
    });
  }

  // ---------------------------------------------------------------------
  // Keyboard shortcuts
  // ---------------------------------------------------------------------
  function wireKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if (isMeta && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow(); }
      if (isMeta && e.key.toLowerCase() === "b") { e.preventDefault(); els.previewToggleBtn.click(); }
      if (e.key === "Escape") {
        els.historyBackdrop.hidden = true;
        els.moreMenu.hidden = true;
      }
    });
  }

  async function init() {
    await loadFolders();
    await loadNote();
    wireAutosave();
    wireTagInput();
    wireNoteActions();
    wirePreviewToggle();
    wireHistory();
    wireAiPanel();
    wireKeyboardShortcuts();
    checkAiConfig();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
