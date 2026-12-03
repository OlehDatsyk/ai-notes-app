/**
 * app.js
 * ======
 * Dashboard page logic: sidebar (folders/tags/views), search, sorting,
 * pagination, note cards, and the new-folder modal.
 */
(function () {
  const state = {
    view: "all",          // all | favorites | archived | trash
    folderId: null,
    tagName: null,
    query: "",
    sortBy: "updated_at",
    sortOrder: "desc",
    page: 1,
    pageSize: 24,
    folders: [],
    tags: [],
  };

  const els = {
    notesGrid: document.getElementById("notesGrid"),
    emptyState: document.getElementById("emptyState"),
    pagination: document.getElementById("pagination"),
    viewTitle: document.getElementById("viewTitle"),
    viewSubtitle: document.getElementById("viewSubtitle"),
    searchInput: document.getElementById("searchInput"),
    sortSelect: document.getElementById("sortSelect"),
    folderList: document.getElementById("folderList"),
    tagCloud: document.getElementById("tagCloud"),
    countAll: document.getElementById("countAll"),
    countFav: document.getElementById("countFav"),
    countArchived: document.getElementById("countArchived"),
    countTrash: document.getElementById("countTrash"),
  };

  const VIEW_META = {
    all: { title: "All notes", subtitle: "Everything you've written, in one place." },
    favorites: { title: "Favorites", subtitle: "The notes you've starred." },
    archived: { title: "Archived", subtitle: "Notes tucked away, out of your main list." },
    trash: { title: "Trash", subtitle: "Deleted notes. Restore them or let them go." },
  };

  // ---------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------
  async function loadSidebarData() {
    try {
      const [folders, tags, all, favs, archived, trashed] = await Promise.all([
        API.listFolders(), API.listTags(), API.listNotes(),
        API.listFavorites(), API.listArchived(), API.listTrash(),
      ]);
      state.folders = folders;
      state.tags = tags;
      els.countAll.textContent = all.length;
      els.countFav.textContent = favs.length;
      els.countArchived.textContent = archived.length;
      els.countTrash.textContent = trashed.length;
      renderFolders();
      renderTags();
    } catch (err) {
      Toast.error("Could not load sidebar data: " + err.message);
    }
  }

  function renderFolders() {
    els.folderList.innerHTML = state.folders.map((f) => `
      <div class="folder-item ${state.folderId === f.id ? "active" : ""}" data-folder-id="${f.id}">
        <span class="folder-dot" style="background:${safeColor(f.color)}"></span>
        <span class="folder-name">${escapeHtml(f.name)}</span>
        <span class="folder-count">${f.note_count}</span>
        <button class="icon-btn small folder-delete" data-delete-folder="${f.id}" title="Delete folder">✕</button>
      </div>
    `).join("") || `<div class="muted" style="padding:6px 10px;font-size:12.5px;">No folders yet</div>`;

    els.folderList.querySelectorAll("[data-folder-id]").forEach((node) => {
      node.addEventListener("click", (e) => {
        if (e.target.closest("[data-delete-folder]")) return;
        state.folderId = state.folderId === node.dataset.folderId ? null : node.dataset.folderId;
        state.view = "all";
        state.page = 1;
        setActiveNav();
        renderFolders();
        loadNotes();
      });
    });
    els.folderList.querySelectorAll("[data-delete-folder]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        if (!confirm("Delete this folder? Notes inside will be moved out of it.")) return;
        try {
          await API.deleteFolder(btn.dataset.deleteFolder);
          Toast.success("Folder deleted");
          if (state.folderId === btn.dataset.deleteFolder) state.folderId = null;
          await loadSidebarData();
          setActiveNav();
          loadNotes();
        } catch (err) {
          Toast.error(err.message);
        }
      });
    });
  }

  function renderTags() {
    els.tagCloud.innerHTML = state.tags.map((t) => `
      <button class="tag-pill ${state.tagName === t.name ? "active" : ""}" data-tag="${escapeHtml(t.name)}">
        ${escapeHtml(t.name)}
      </button>
    `).join("") || `<span class="muted" style="font-size:12.5px;">No tags yet</span>`;

    els.tagCloud.querySelectorAll("[data-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tagName = state.tagName === btn.dataset.tag ? null : btn.dataset.tag;
        state.page = 1;
        renderTags();
        loadNotes();
      });
    });
  }

  function setActiveNav() {
    document.querySelectorAll(".nav-item[data-view]").forEach((el) => {
      el.classList.toggle("active", el.dataset.view === state.view && !state.folderId);
    });
    const meta = VIEW_META[state.view];
    els.viewTitle.textContent = state.folderId
      ? (state.folders.find((f) => f.id === state.folderId)?.name || "Folder")
      : meta.title;
    els.viewSubtitle.textContent = meta.subtitle;
  }

  async function loadNotes() {
    try {
      let notes = [];
      let total = 0;
      let totalPages = 1;

      if (state.view === "favorites" && !state.query && !state.folderId && !state.tagName) {
        notes = await API.listFavorites();
        total = notes.length;
      } else if (state.view === "archived" && !state.query && !state.folderId && !state.tagName) {
        notes = await API.listArchived();
        total = notes.length;
      } else if (state.view === "trash" && !state.query && !state.folderId && !state.tagName) {
        notes = await API.listTrash();
        total = notes.length;
      } else {
        const statusMap = { all: "active", favorites: "active", archived: "archived", trash: "deleted" };
        const result = await API.search({
          q: state.query || undefined,
          folder_id: state.folderId || undefined,
          tags: state.tagName ? [state.tagName] : undefined,
          status: statusMap[state.view],
          is_favorite: state.view === "favorites" ? true : undefined,
          sort_by: state.sortBy,
          sort_order: state.sortOrder,
          page: state.page,
          page_size: state.pageSize,
        });
        notes = result.items;
        total = result.total;
        totalPages = result.total_pages;
      }

      renderNotes(notes);
      renderPagination(total, totalPages);
    } catch (err) {
      Toast.error("Could not load notes: " + err.message);
    }
  }

  function renderNotes(notes) {
    els.emptyState.hidden = notes.length > 0;
    els.notesGrid.hidden = notes.length === 0;
    els.notesGrid.innerHTML = notes.map((n) => `
      <article class="note-card" data-note-id="${n.id}">
        <div class="note-card-top">
          <h3>${escapeHtml(n.title || "Untitled Note")}</h3>
          <div>
            ${n.is_pinned ? '<span class="note-card-pin" title="Pinned">📌</span>' : ""}
            ${n.is_favorite ? '<span class="note-card-fav" title="Favorite">★</span>' : ""}
          </div>
        </div>
        <p class="preview">${escapeHtml(n.preview || "Empty note")}</p>
        <div class="note-card-footer">
          <div class="note-card-tags">
            ${(n.tags || []).slice(0, 3).map((t) => `<span class="note-card-tag">${escapeHtml(t.name)}</span>`).join("")}
          </div>
          <span class="note-card-meta">${timeAgo(n.updated_at)} · ${n.word_count}w</span>
        </div>
      </article>
    `).join("");

    els.notesGrid.querySelectorAll(".note-card").forEach((card) => {
      card.addEventListener("click", () => {
        window.location.href = `/editor/${card.dataset.noteId}`;
      });
    });
  }

  function renderPagination(total, totalPages) {
    if (totalPages <= 1) { els.pagination.hidden = true; return; }
    els.pagination.hidden = false;
    let buttons = "";
    for (let i = 1; i <= totalPages; i++) {
      buttons += `<button class="${i === state.page ? "active" : ""}" data-page="${i}">${i}</button>`;
    }
    els.pagination.innerHTML = buttons;
    els.pagination.querySelectorAll("[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.page = parseInt(btn.dataset.page, 10);
        loadNotes();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  // ---------------------------------------------------------------------
  // Event wiring
  // ---------------------------------------------------------------------
  function wireNav() {
    document.querySelectorAll(".nav-item[data-view]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        state.view = el.dataset.view;
        state.folderId = null;
        state.tagName = null;
        state.page = 1;
        setActiveNav();
        renderFolders();
        loadNotes();
      });
    });
  }

  function wireSearch() {
    els.searchInput.addEventListener("input", debounce((e) => {
      state.query = e.target.value.trim();
      state.page = 1;
      loadNotes();
    }, 300));
  }

  function wireSort() {
    els.sortSelect.addEventListener("change", () => {
      const [by, order] = els.sortSelect.value.split(":");
      state.sortBy = by;
      state.sortOrder = order;
      state.page = 1;
      loadNotes();
    });
  }

  async function createAndOpenNote() {
    try {
      const note = await API.createNote({ title: "Untitled Note", content: "", folder_id: state.folderId });
      window.location.href = `/editor/${note.id}`;
    } catch (err) {
      Toast.error("Could not create note: " + err.message);
    }
  }

  function wireNewNote() {
    document.getElementById("newNoteBtn").addEventListener("click", createAndOpenNote);
    document.getElementById("emptyNewNoteBtn").addEventListener("click", createAndOpenNote);
  }

  function wireFolderModal() {
    const backdrop = document.getElementById("folderModalBackdrop");
    const input = document.getElementById("folderNameInput");
    document.getElementById("newFolderBtn").addEventListener("click", () => {
      backdrop.hidden = false;
      input.value = "";
      input.focus();
    });
    document.getElementById("folderModalCancel").addEventListener("click", () => { backdrop.hidden = true; });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !backdrop.hidden) backdrop.hidden = true;
    });
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) backdrop.hidden = true; });
    const createBtn = document.getElementById("folderModalCreate");
    createBtn.addEventListener("click", async () => {
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      if (createBtn.disabled) return; // a double click must not create twice
      createBtn.disabled = true;
      try {
        await API.createFolder({ name });
        backdrop.hidden = true;
        Toast.success("Folder created");
        await loadSidebarData();
      } catch (err) {
        Toast.error(err.message);
      } finally {
        createBtn.disabled = false;
      }
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); document.getElementById("folderModalCreate").click(); }
    });
  }

  function wireSidebarToggle() {
    const sidebar = document.getElementById("sidebar");
    document.getElementById("sidebarOpenBtn")?.addEventListener("click", () => sidebar.classList.add("open"));
    document.getElementById("sidebarCollapseBtn")?.addEventListener("click", () => sidebar.classList.remove("open"));
  }

  function wireKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      const isMeta = e.metaKey || e.ctrlKey;
      if (isMeta && e.key.toLowerCase() === "n") { e.preventDefault(); createAndOpenNote(); }
      // "/" jumps to search, but never while typing in a field (it used to
      // swallow "/" in the folder-name box and move focus away).
      if (e.key === "/" && !isTypingTarget(document.activeElement)) {
        e.preventDefault();
        els.searchInput.focus();
      }
    });
  }

  function init() {
    setActiveNav();
    wireNav();
    wireSearch();
    wireSort();
    wireNewNote();
    wireFolderModal();
    wireSidebarToggle();
    wireKeyboardShortcuts();
    loadSidebarData();
    loadNotes();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
