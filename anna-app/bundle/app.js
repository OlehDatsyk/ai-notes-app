/**
 * app.js
 * ======
 * AI Notes — Anna App UI controller.
 *
 * Workflow (the one Anna asked for):
 *   1. SELECT notes  ->  2. AI PROCESSING (anna.llm.complete, user's quota)
 *   ->  3. REVIEW the summary / organisation suggestions
 *   ->  4. CONFIRM  ->  SAVE (anna.storage), with version history.
 *
 * Rules this file enforces:
 *   - One AI call per explicit click; an unchanged selection reuses the
 *     earlier result unless the user presses "Regenerate".
 *   - Nothing is written until the user confirms in a dialog.
 *   - Original notes are never overwritten silently: a summary becomes a
 *     NEW note; organisation changes are per-field opt-in and every change
 *     is recorded in the note's version history (restorable).
 *   - All user/AI text is escaped before it reaches innerHTML.
 */
import { NotesStore, LIMITS, StoreError } from "./notes-store.js";
import { ACTIONS, AIError, runAction, validateSelection, digestToMarkdown } from "./ai.js";
import {
  countWords, debounce, escapeHtml, hashString, normalizeTags, parseTagInput, renderMarkdown, timeAgo,
} from "./util.js";

const SDK_URL = "/static/anna-apps/_sdk/latest/index.js";

const $ = (id) => document.getElementById(id);
const els = {
  app: $("app"),
  steps: $("steps"),
  search: $("searchInput"),
  folderFilter: $("folderFilter"),
  trashToggle: $("trashToggleBtn"),
  newNote: $("newNoteBtn"),
  selectAll: $("selectAll"),
  selectAllLabel: $("selectAllLabel"),
  listCount: $("listCount"),
  listStatus: $("listStatus"),
  noteList: $("noteList"),
  side: $("sidePanel"),
  selectionBar: $("selectionBar"),
  selectionInfo: $("selectionInfo"),
  summarise: $("summariseBtn"),
  organise: $("organiseBtn"),
  clearSelection: $("clearSelectionBtn"),
  folderOptions: $("folderOptions"),
  toasts: $("toastStack"),
  dialog: $("confirmDialog"),
  dialogTitle: $("confirmTitle"),
  dialogBody: $("confirmBody"),
  dialogOk: $("confirmOk"),
};

const state = {
  anna: null,
  store: null,
  prompts: null,
  notes: [],          // active notes
  trash: [],          // deleted notes
  showTrash: false,
  selected: new Set(),
  openNoteId: null,
  editorDirty: false,
  busy: false,        // an AI call or a save is in progress
  results: new Map(), // cache: selection hash -> AI result (avoids repeat AI calls)
  review: null,       // { action, result, notes, key }
  lastSave: null,     // for "Undo"
  aiRun: 0,           // increments per AI call; lets "Stop waiting" ignore late replies
};

// ------------------------------------------------------------------ helpers
function toast(message, type = "info") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  els.toasts.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function setStep(step) {
  const order = ["select", "process", "review", "save"];
  const idx = order.indexOf(step);
  els.steps.querySelectorAll("li").forEach((li) => {
    const i = order.indexOf(li.dataset.step);
    li.classList.toggle("active", i === idx);
    li.classList.toggle("done", i < idx);
  });
}

function openSide(open) {
  els.app.classList.toggle("side-open", open);
}

/** Promise-based confirm dialog (window.confirm is blocked in sandboxed iframes). */
function confirmDialog({ title, bodyHtml, okLabel = "Confirm", danger = false }) {
  els.dialogTitle.textContent = title;
  els.dialogBody.innerHTML = bodyHtml;
  els.dialogOk.textContent = okLabel;
  els.dialogOk.classList.toggle("danger", danger);
  els.dialogOk.classList.toggle("primary", !danger);
  return new Promise((resolve) => {
    els.dialog.addEventListener("close", () => resolve(els.dialog.returnValue === "ok"), { once: true });
    els.dialog.returnValue = "cancel";
    els.dialog.showModal();
  });
}

function folders() {
  return [...new Set(state.notes.map((n) => n.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
function allTags() {
  return [...new Set(state.notes.flatMap((n) => n.tags || []))].sort();
}
function noteById(id) {
  return state.notes.find((n) => n.id === id) || state.trash.find((n) => n.id === id) || null;
}
function selectedNotes() {
  return state.notes.filter((n) => state.selected.has(n.id));
}
function errorMessage(err) {
  if (err instanceof AIError || err instanceof StoreError) return err.message;
  return err?.message ? `Something went wrong: ${err.message}` : "Something went wrong.";
}

// ------------------------------------------------------------------ loading
async function loadNotes() {
  els.listStatus.textContent = "Loading your notes…";
  try {
    const { active, deleted: trash } = await state.store.listAll();
    state.notes = active;
    state.trash = trash;
    for (const id of [...state.selected]) if (!active.some((n) => n.id === id)) state.selected.delete(id);
    els.listStatus.textContent = "";
  } catch (err) {
    els.listStatus.innerHTML = `${escapeHtml(errorMessage(err))} <button type="button" class="btn small" id="retryLoad">Retry</button>`;
    $("retryLoad")?.addEventListener("click", loadNotes);
  }
  renderFolderOptions();
  renderTrashToggle();
  renderList();
  renderSelectionBar();
}

function renderTrashToggle() {
  els.trashToggle.setAttribute("aria-pressed", String(state.showTrash));
  els.trashToggle.textContent = state.showTrash ? "Back to notes" : `Trash${state.trash.length ? ` (${state.trash.length})` : ""}`;
}

function renderFolderOptions() {
  const current = els.folderFilter.value;
  const list = folders();
  els.folderFilter.innerHTML = `<option value="">All folders</option>` +
    list.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("");
  els.folderFilter.value = list.includes(current) ? current : "";
  els.folderOptions.innerHTML = list.map((f) => `<option value="${escapeHtml(f)}"></option>`).join("");
}

// --------------------------------------------------------------------- list
function visibleNotes() {
  const q = els.search.value.trim().toLowerCase();
  const folder = els.folderFilter.value;
  const source = state.showTrash ? state.trash : state.notes;
  return source.filter((n) => {
    if (folder && n.folder !== folder) return false;
    if (!q) return true;
    return (
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      (n.tags || []).some((t) => t.includes(q))
    );
  });
}

function renderList() {
  const notes = visibleNotes();
  const trash = state.showTrash;
  els.selectAllLabel.hidden = trash;
  els.listCount.textContent = `${notes.length} ${trash ? "in trash" : notes.length === 1 ? "note" : "notes"}`;

  if (!notes.length) {
    els.selectAll.checked = false;
    const message = trash ? "Trash is empty." : state.notes.length ? "No notes match your search." : "No notes yet.";
    // While loading or after a load error, listStatus already explains the state.
    els.noteList.innerHTML = els.listStatus.textContent ? "" : `<li class="list-status">${message}</li>`;
    if (!trash && !state.notes.length && !els.listStatus.textContent) {
      // On narrow windows the welcome panel is hidden, so offer the first steps here too.
      els.noteList.insertAdjacentHTML("beforeend", `
        <li class="list-onboarding">
          <p>Write notes, select one or more, then let AI summarise or organise them. You review everything before it is saved.</p>
          <div class="actions">
            <button type="button" class="btn primary" id="listNewNote">Write a note</button>
            <button type="button" class="btn" id="listExamples">Add 3 example notes</button>
          </div>
        </li>`);
      $("listNewNote").addEventListener("click", () => renderEditor(null));
      $("listExamples").addEventListener("click", addExamples);
    }
    return;
  }

  els.noteList.innerHTML = notes.map((n) => {
    const selected = state.selected.has(n.id);
    const flat = n.content.trim().replace(/\s+/g, " ");
    const preview = flat.length > 160 ? `${flat.slice(0, 159).trimEnd()}…` : flat;
    const meta = [
      n.folder ? `<span class="chip folder">${escapeHtml(n.folder)}</span>` : "",
      ...(n.tags || []).slice(0, 4).map((t) => `<span class="chip">#${escapeHtml(t)}</span>`),
      `<span>${escapeHtml(trash ? `deleted ${timeAgo(n.deleted_at)}` : timeAgo(n.updated_at))}</span>`,
    ].join("");
    return `
      <li class="note-card ${selected ? "selected" : ""} ${state.openNoteId === n.id ? "open" : ""}" data-id="${n.id}">
        <div class="check">${trash ? "" : `<input type="checkbox" data-select="${n.id}" ${selected ? "checked" : ""} aria-label="Select ${escapeHtml(n.title)}" />`}</div>
        <div>
          <button type="button" class="note-open" data-open="${n.id}">
            <div class="note-title">${escapeHtml(n.title)}</div>
            <div class="note-preview ${preview ? "" : "empty"}">${preview ? escapeHtml(preview) : "Empty note"}</div>
          </button>
          <div class="note-meta">${meta}</div>
          ${trash ? `<div class="trash-actions">
              <button type="button" class="btn small" data-restore="${n.id}">Restore</button>
              <button type="button" class="btn small danger" data-purge="${n.id}">Delete forever</button>
            </div>` : ""}
        </div>
      </li>`;
  }).join("");

  const selectable = notes.filter((n) => !trash);
  els.selectAll.checked = selectable.length > 0 && selectable.every((n) => state.selected.has(n.id));
}

function renderSelectionBar() {
  const notes = selectedNotes();
  els.selectionBar.hidden = state.showTrash || notes.length === 0;
  if (!notes.length) return;
  const words = notes.reduce((s, n) => s + countWords(n.content), 0);
  const empty = notes.filter((n) => !n.content.trim()).length;
  const names = notes.slice(0, 3).map((n) => escapeHtml(n.title)).join(", ") + (notes.length > 3 ? ` +${notes.length - 3} more` : "");
  els.selectionInfo.innerHTML =
    `<strong>${notes.length} selected</strong> · ${words.toLocaleString()} words<br><span class="muted">${names}</span>` +
    (empty ? `<br><span class="muted">${empty} empty note${empty > 1 ? "s" : ""} will be skipped.</span>` : "");
  els.summarise.disabled = state.busy;
  els.organise.disabled = state.busy;
}

// ------------------------------------------------------------- side panels
function renderWelcome() {
  setStep("select");
  openSide(false);
  const hasNotes = state.notes.length > 0;
  els.side.innerHTML = `
    <div class="welcome stack">
      <h2>Turn your notes into summaries and better organisation</h2>
      <ol>
        <li><strong>Select</strong> one or more notes on the left.</li>
        <li>Click <strong>Summarise</strong> or <strong>Suggest organisation</strong>. AI uses your Anna AI quota.</li>
        <li><strong>Review</strong> the result and choose what to keep.</li>
        <li><strong>Confirm</strong> to save. Originals are kept in each note's version history.</li>
      </ol>
      <div class="actions">
        <button type="button" class="btn primary" data-action="new">Write a note</button>
        ${hasNotes ? "" : `<button type="button" class="btn" data-action="examples">Add 3 example notes</button>`}
      </div>
      <p class="muted">Your notes are stored in your own Anna account and are only visible to you.</p>
    </div>`;
}

function renderEditor(note) {
  setStep("select");
  openSide(true);
  state.openNoteId = note ? note.id : null;
  state.editorDirty = false;
  const n = note || { title: "", content: "", folder: "", tags: [] };
  els.side.innerHTML = `
    <form class="stack" id="editorForm" autocomplete="off">
      <div class="side-head">
        <div>
          <button type="button" class="btn ghost small back-btn" data-action="back">← Notes</button>
          <h2>${note ? "Edit note" : "New note"}</h2>
          ${note ? `<p class="muted">Last saved ${escapeHtml(timeAgo(note.updated_at))}</p>` : ""}
        </div>
        ${note ? `<div class="actions">
          <button type="button" class="btn small" data-action="history">Version history</button>
          <button type="button" class="btn small danger" data-action="trash">Move to trash</button>
        </div>` : ""}
      </div>
      <label class="field">Title
        <input class="input" name="title" maxlength="${LIMITS.titleChars}" value="${escapeHtml(n.title)}" placeholder="Untitled note" />
      </label>
      <div class="row">
        <label class="field">Folder
          <input class="input" name="folder" list="folderOptions" maxlength="${LIMITS.folderChars}" value="${escapeHtml(n.folder)}" placeholder="e.g. Work" />
        </label>
        <label class="field">Tags <span class="hint">comma separated</span>
          <input class="input" name="tags" value="${escapeHtml((n.tags || []).join(", "))}" placeholder="e.g. meeting, q1" />
        </label>
      </div>
      <label class="field">Content <span class="hint">Markdown supported</span>
        <textarea class="input" name="content" rows="14" maxlength="${LIMITS.contentChars}" placeholder="Write your note…">${escapeHtml(n.content)}</textarea>
      </label>
      <div class="counter" id="contentCounter"></div>
      <div class="actions">
        <button type="submit" class="btn primary" id="saveNoteBtn">${note ? "Save changes" : "Create note"}</button>
        <button type="button" class="btn ghost" data-action="close">Close</button>
      </div>
    </form>`;
  const form = $("editorForm");
  const counter = $("contentCounter");
  const updateCounter = () => {
    const c = form.content.value;
    counter.textContent = `${countWords(c).toLocaleString()} words · ${c.length.toLocaleString()} / ${LIMITS.contentChars.toLocaleString()} characters`;
  };
  updateCounter();
  form.addEventListener("input", () => { state.editorDirty = true; updateCounter(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); saveEditor(form, note); });
  if (!note) form.title.focus();
  renderList();
}

async function saveEditor(form, note) {
  const btn = $("saveNoteBtn");
  btn.disabled = true;
  const data = {
    title: form.title.value,
    content: form.content.value,
    folder: form.folder.value,
    tags: parseTagInput(form.tags.value),
  };
  try {
    const saved = note
      ? await state.store.updateNote(note.id, data, { changeSummary: "Edited" })
      : await state.store.createNote(data);
    state.editorDirty = false;
    toast(note ? "Note saved" : "Note created", "success");
    await loadNotes();
    renderEditor(noteById(saved.id) || saved);
  } catch (err) {
    toast(errorMessage(err), "error");
    btn.disabled = false;
  }
}

async function guardDirty() {
  if (!state.editorDirty) return true;
  const ok = await confirmDialog({
    title: "Discard unsaved changes?",
    bodyHtml: "<p>Your edits to this note have not been saved.</p>",
    okLabel: "Discard changes",
    danger: true,
  });
  if (ok) state.editorDirty = false;
  return ok;
}

// ------------------------------------------------------------------ history
async function renderHistory(noteId, previewId = null) {
  const note = noteById(noteId);
  if (!note) return renderWelcome();
  openSide(true);
  els.side.innerHTML = `<div class="processing"><div class="spinner"></div><p>Loading version history…</p></div>`;
  let history;
  try {
    history = await state.store.listHistory(noteId);
  } catch (err) {
    els.side.innerHTML = `<div class="notice error">${escapeHtml(errorMessage(err))}</div>`;
    return;
  }
  const preview = history.find((h) => h.id === previewId);
  els.side.innerHTML = `
    <div class="stack">
      <div class="side-head">
        <div>
          <button type="button" class="btn ghost small" data-action="edit" data-id="${note.id}">← Back to note</button>
          <h2>Version history</h2>
          <p class="muted">${escapeHtml(note.title)} · ${history.length} version${history.length === 1 ? "" : "s"}. Restoring keeps every version.</p>
        </div>
      </div>
      <ul class="history-list">
        ${history.map((h, i) => `
          <li class="card history-item">
            <div>
              <span class="badge">${escapeHtml(h.change_type)}</span>
              <strong>${escapeHtml(h.change_summary || h.title_snapshot)}</strong>
              <div class="when">${escapeHtml(new Date(h.created_at).toLocaleString())}${i === 0 ? " · current version" : ""}</div>
            </div>
            <div class="actions">
              <button type="button" class="btn small" data-preview="${h.id}" data-note="${note.id}">View</button>
              ${i === 0 ? "" : `<button type="button" class="btn small" data-restore-version="${h.id}" data-note="${note.id}">Restore</button>`}
            </div>
          </li>`).join("")}
      </ul>
      ${preview ? `
        <div class="card history-preview">
          <h3>${escapeHtml(preview.title_snapshot)}</h3>
          <div class="note-meta">
            ${preview.folder_snapshot ? `<span class="chip folder">${escapeHtml(preview.folder_snapshot)}</span>` : ""}
            ${(preview.tags_snapshot || []).map((t) => `<span class="chip">#${escapeHtml(t)}</span>`).join("")}
          </div>
          <div class="markdown">${renderMarkdown(preview.content_snapshot) || '<p class="muted">Empty</p>'}</div>
        </div>` : ""}
    </div>`;
}

async function restoreVersion(noteId, snapshotId) {
  const ok = await confirmDialog({
    title: "Restore this version?",
    bodyHtml: "<p>The note's title, content, folder and tags will be replaced by this version. The current version stays in the history, so you can switch back at any time.</p>",
    okLabel: "Restore version",
  });
  if (!ok) return;
  try {
    await state.store.restoreVersion(noteId, snapshotId);
    toast("Version restored", "success");
    await loadNotes();
    renderEditor(noteById(noteId));
  } catch (err) {
    toast(errorMessage(err), "error");
  }
}

// ------------------------------------------------------------- AI workflow
function selectionKey(action, notes) {
  return action + ":" + hashString(notes.map((n) => `${n.id}@${n.updated_at}`).sort().join("|"));
}

async function startAI(action) {
  if (state.busy) return;
  if (!(await guardDirty())) return;
  const notes = selectedNotes();
  try {
    validateSelection(notes); // fail fast, before any AI quota is spent
  } catch (err) {
    toast(errorMessage(err), "error");
    return;
  }
  const key = selectionKey(action, notes);
  const cached = state.results.get(key);
  if (cached) {
    state.review = { action, result: cached, notes, key, fromCache: true };
    return renderReview();
  }
  await runAI(action, notes, key);
}

async function runAI(action, notes, key) {
  if (!state.prompts) {
    toast("AI prompts failed to load. Reload the window.", "error");
    return;
  }
  state.busy = true;
  const run = ++state.aiRun;
  renderSelectionBar();
  setStep("process");
  openSide(true);
  state.openNoteId = null;
  renderList();
  const label = action === ACTIONS.DIGEST ? "Summarising" : "Finding a better organisation for";
  const started = Date.now();
  els.side.innerHTML = `
    <div class="processing">
      <div class="spinner" role="progressbar" aria-label="AI is working"></div>
      <h2>${label} ${notes.length} note${notes.length > 1 ? "s" : ""}…</h2>
      <div class="selected-chips">${notes.map((n) => `<span class="chip">${escapeHtml(n.title)}</span>`).join("")}</div>
      <p class="muted" id="elapsed">This usually takes a few seconds.</p>
      <button type="button" class="btn ghost" data-action="stop-waiting">Stop waiting</button>
    </div>`;
  const timer = setInterval(() => {
    const el = $("elapsed");
    if (el) el.textContent = `Working… ${Math.round((Date.now() - started) / 1000)} s`;
  }, 1000);

  try {
    const result = await runAction(state.anna.llm, action, notes, state.prompts, { folders: folders(), tags: allTags() });
    if (run !== state.aiRun) return; // the user stopped waiting
    state.results.set(key, result);
    state.review = { action, result, notes, key, fromCache: false };
    renderReview();
  } catch (err) {
    if (run !== state.aiRun) return;
    setStep("select");
    els.side.innerHTML = `
      <div class="stack">
        <h2>The AI step did not finish</h2>
        <div class="notice error">${escapeHtml(errorMessage(err))}</div>
        <p class="muted">Your notes were not changed.</p>
        <div class="actions">
          <button type="button" class="btn primary" data-action="retry-ai" data-ai="${action}">Try again</button>
          <button type="button" class="btn ghost" data-action="close">Close</button>
        </div>
      </div>`;
  } finally {
    clearInterval(timer);
    if (run === state.aiRun) {
      state.busy = false;
      renderSelectionBar();
    }
  }
}

function stopWaiting() {
  state.aiRun++;
  state.busy = false;
  renderSelectionBar();
  toast("Stopped waiting. No changes were made.");
  renderWelcome();
}

function renderReview() {
  const { action } = state.review;
  setStep("review");
  openSide(true);
  if (action === ACTIONS.DIGEST) renderDigestReview();
  else renderOrganizeReview();
}

function reviewHeader(title) {
  const { notes, fromCache, result } = state.review;
  const skipped = result.skipped.length;
  return `
    <div class="side-head">
      <div>
        <button type="button" class="btn ghost small back-btn" data-action="discard">← Notes</button>
        <h2>${title}</h2>
        <p class="muted">Review the result. Nothing is saved until you confirm.</p>
      </div>
    </div>
    <div class="selected-chips">${notes.filter((n) => !result.skipped.includes(n.id)).map((n) => `<span class="chip">${escapeHtml(n.title)}</span>`).join("")}</div>
    ${skipped ? `<div class="notice warn">${skipped} empty note${skipped > 1 ? "s were" : " was"} skipped.</div>` : ""}
    ${fromCache ? `<div class="notice">Showing the result already generated for this exact selection (no new AI request). Use <strong>Regenerate</strong> for a fresh one.</div>` : ""}`;
}

function renderDigestReview() {
  const { result, notes } = state.review;
  const d = result.data;
  const used = notes.filter((n) => !result.skipped.includes(n.id));
  const defaultTitle = used.length === 1 ? `Summary: ${used[0].title}` : `Summary of ${used.length} notes`;
  const commonFolder = used.every((n) => n.folder && n.folder === used[0].folder) ? used[0].folder : "";
  els.side.innerHTML = `
    <form class="stack" id="digestForm" autocomplete="off">
      ${reviewHeader("Summary")}
      <div class="card">
        <h3>Summary</h3>
        <textarea class="input" name="summary" rows="6" aria-label="Summary text">${escapeHtml(d.summary)}</textarea>
        <p class="hint muted">You can edit the summary before saving.</p>
      </div>
      ${d.key_points.length ? `
        <div class="card">
          <label class="check-label"><input type="checkbox" name="includeKeyPoints" checked /> <h3>Key points</h3></label>
          <ul>${d.key_points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
        </div>` : ""}
      <div class="card">
        <h3>Action items</h3>
        ${d.action_items.length ? `<ul class="check-list">${d.action_items.map((a, i) => `
          <li><input type="checkbox" name="action" value="${i}" checked aria-label="Keep action item ${i + 1}" />
            <div>${escapeHtml(a.task)} <span class="badge ${a.priority}">${a.priority}</span>
              <div class="muted">${[a.owner && `Owner: ${escapeHtml(a.owner)}`, a.due_date && `Due: ${escapeHtml(a.due_date)}`].filter(Boolean).join(" · ")}</div>
            </div></li>`).join("")}</ul>` : `<p class="muted">No action items found.</p>`}
      </div>
      <div class="card">
        <h3>Save as a new note</h3>
        <div class="row">
          <label class="field">Title <input class="input" name="title" maxlength="${LIMITS.titleChars}" value="${escapeHtml(defaultTitle)}" /></label>
          <label class="field">Folder <input class="input" name="folder" list="folderOptions" maxlength="${LIMITS.folderChars}" value="${escapeHtml(commonFolder)}" /></label>
        </div>
        <p class="muted">Your ${used.length} source note${used.length > 1 ? "s stay" : " stays"} unchanged.</p>
      </div>
      <div class="actions">
        <button type="submit" class="btn primary">Save summary note…</button>
        <button type="button" class="btn" data-action="regenerate">Regenerate</button>
        <span class="spacer"></span>
        <button type="button" class="btn ghost" data-action="discard">Discard</button>
      </div>
    </form>`;
  $("digestForm").addEventListener("submit", (e) => { e.preventDefault(); saveDigest(e.target, used); });
}

async function saveDigest(form, sourceNotes) {
  const d = state.review.result.data;
  const summary = form.summary.value.trim();
  if (!summary) return toast("The summary is empty.", "error");
  const keep = [...form.querySelectorAll('input[name="action"]:checked')].map((el) => d.action_items[Number(el.value)]);
  const includeKeyPoints = form.includeKeyPoints ? form.includeKeyPoints.checked : false;
  const title = form.title.value.trim() || "Summary";
  const folder = form.folder.value.trim();
  const ok = await confirmDialog({
    title: "Save the summary?",
    bodyHtml: `<p>A new note <strong>${escapeHtml(title)}</strong>${folder ? ` in <strong>${escapeHtml(folder)}</strong>` : ""} will be created with the summary${includeKeyPoints ? ", key points" : ""}${keep.length ? ` and ${keep.length} action item${keep.length > 1 ? "s" : ""}` : ""}.</p><p>Your source notes are not changed.</p>`,
    okLabel: "Save note",
  });
  if (!ok) return;
  setStep("save");
  try {
    const content = digestToMarkdown({ ...d, summary }, sourceNotes, { includeKeyPoints, actionItems: keep });
    const note = await state.store.createNote(
      { title, content, folder, tags: normalizeTags(["summary"]) },
      { changeType: "ai_summary", changeSummary: `AI summary of ${sourceNotes.length} note${sourceNotes.length > 1 ? "s" : ""}` },
    );
    state.lastSave = { kind: "created", noteId: note.id };
    state.results.delete(state.review.key);
    state.review = null;
    await loadNotes();
    renderSaved(`Saved “${note.title}” as a new note.`, [note.id]);
  } catch (err) {
    setStep("review");
    toast(errorMessage(err), "error");
  }
}

function renderOrganizeReview() {
  const { result, notes } = state.review;
  const { suggestions, overall_tip: tip } = result.data;
  const byId = new Map(notes.map((n) => [n.id, n]));
  const cell = (field, i, current, next, display) => {
    const same = field === "tags" ? next.every((t) => current.includes(t)) : current === next || !next;
    return `<tr>
      <th>${field[0].toUpperCase() + field.slice(1)}</th>
      <td>${same ? `<span class="same">No change suggested</span>` : display}</td>
      <td class="accept">${same ? "" : `<label class="check-label"><input type="checkbox" data-field="${field}" data-idx="${i}" checked /> Apply</label>`}</td>
    </tr>`;
  };
  els.side.innerHTML = `
    <div class="stack" id="organizeReview">
      ${reviewHeader("Organisation suggestions")}
      ${tip ? `<div class="notice"><strong>Tip:</strong> ${escapeHtml(tip)}</div>` : ""}
      <div class="actions">
        <button type="button" class="btn small" data-action="accept-all">Select all changes</button>
        <button type="button" class="btn small" data-action="reject-all">Reject all</button>
      </div>
      ${suggestions.map((s, i) => {
        const n = byId.get(s.note_id);
        if (!n) return "";
        const addTags = s.suggested_tags.filter((t) => !(n.tags || []).includes(t));
        return `<div class="card">
          <h3>${escapeHtml(n.title)}</h3>
          ${s.reason ? `<p class="reason">${escapeHtml(s.reason)}</p>` : ""}
          <table class="change-table">
            ${cell("title", i, n.title, s.suggested_title, `<span class="old">${escapeHtml(n.title)}</span> → <strong>${escapeHtml(s.suggested_title)}</strong>`)}
            ${cell("folder", i, n.folder, s.suggested_folder, `${n.folder ? `<span class="old">${escapeHtml(n.folder)}</span> → ` : ""}<span class="chip folder">${escapeHtml(s.suggested_folder)}</span>`)}
            ${cell("tags", i, n.tags || [], s.suggested_tags, `Add ${addTags.map((t) => `<span class="chip added">#${escapeHtml(t)}</span>`).join(" ")}`)}
          </table>
        </div>`;
      }).join("")}
      <div class="actions">
        <button type="button" class="btn primary" data-action="apply-organize" id="applyOrganizeBtn">Apply selected changes…</button>
        <button type="button" class="btn" data-action="regenerate">Regenerate</button>
        <span class="spacer"></span>
        <button type="button" class="btn ghost" data-action="discard">Discard</button>
      </div>
    </div>`;
  updateApplyCount();
}

function updateApplyCount() {
  const btn = $("applyOrganizeBtn");
  if (!btn) return;
  const count = els.side.querySelectorAll("input[data-field]:checked").length;
  btn.textContent = count ? `Apply ${count} selected change${count > 1 ? "s" : ""}…` : "Apply selected changes…";
  btn.disabled = count === 0;
}

async function applyOrganize() {
  const { suggestions } = state.review.result.data;
  const plan = new Map(); // noteId -> { patch, fields }
  for (const box of els.side.querySelectorAll("input[data-field]:checked")) {
    const s = suggestions[Number(box.dataset.idx)];
    const note = noteById(s.note_id);
    if (!note) continue;
    const entry = plan.get(note.id) || { note, patch: {}, fields: [] };
    if (box.dataset.field === "title") entry.patch.title = s.suggested_title;
    if (box.dataset.field === "folder") entry.patch.folder = s.suggested_folder;
    if (box.dataset.field === "tags") entry.patch.tags = normalizeTags([...(note.tags || []), ...s.suggested_tags]);
    entry.fields.push(box.dataset.field);
    plan.set(note.id, entry);
  }
  if (!plan.size) return;
  const ok = await confirmDialog({
    title: `Apply changes to ${plan.size} note${plan.size > 1 ? "s" : ""}?`,
    bodyHtml: `<ul>${[...plan.values()].map((p) => `<li><strong>${escapeHtml(p.note.title)}</strong>: ${p.fields.join(", ")}</li>`).join("")}</ul>
      <p>Note content is never changed. Each note keeps its previous version in its history, and you can undo this right after saving.</p>`,
    okLabel: "Apply changes",
  });
  if (!ok) return;
  setStep("save");
  const before = [];
  const changed = [];
  const failed = [];
  for (const { note, patch, fields } of plan.values()) {
    try {
      await state.store.updateNote(note.id, patch, { changeType: "ai_organize", changeSummary: `AI organisation: ${fields.join(", ")}` });
      before.push({ id: note.id, title: note.title, folder: note.folder, tags: [...(note.tags || [])] });
      changed.push(note.id);
    } catch (err) {
      failed.push(`${note.title}: ${errorMessage(err)}`);
    }
  }
  state.lastSave = { kind: "updated", before };
  state.results.delete(state.review.key);
  state.review = null;
  await loadNotes();
  if (failed.length) toast(`${failed.length} note(s) could not be updated.`, "error");
  renderSaved(`Updated ${changed.length} note${changed.length === 1 ? "" : "s"}.`, changed, failed);
}

function renderSaved(message, noteIds, failed = []) {
  setStep("save");
  openSide(true);
  els.side.innerHTML = `
    <div class="stack">
      <div class="side-head"><div>
        <button type="button" class="btn ghost small back-btn" data-action="close">← Notes</button>
        <h2>Saved</h2>
        <p>${escapeHtml(message)}</p>
      </div></div>
      ${failed.length ? `<div class="notice error"><ul>${failed.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul></div>` : ""}
      <ul class="history-list">
        ${noteIds.map((id) => {
          const n = noteById(id);
          return n ? `<li class="card history-item"><div><strong>${escapeHtml(n.title)}</strong>
            <div class="note-meta">${n.folder ? `<span class="chip folder">${escapeHtml(n.folder)}</span>` : ""}${(n.tags || []).map((t) => `<span class="chip">#${escapeHtml(t)}</span>`).join("")}</div></div>
            <button type="button" class="btn small" data-action="edit" data-id="${n.id}">Open</button></li>` : "";
        }).join("")}
      </ul>
      <div class="actions">
        ${state.lastSave ? `<button type="button" class="btn" data-action="undo">Undo</button>` : ""}
        <button type="button" class="btn primary" data-action="close">Done</button>
      </div>
      <p class="muted">Every change is recorded in each note's version history.</p>
    </div>`;
}

async function undoLastSave() {
  const last = state.lastSave;
  if (!last) return;
  try {
    if (last.kind === "created") {
      await state.store.trashNote(last.noteId);
      toast("Summary note moved to trash", "success");
    } else {
      for (const b of last.before) {
        await state.store.updateNote(b.id, { title: b.title, folder: b.folder, tags: b.tags }, { changeType: "restore", changeSummary: "Undo AI organisation" });
      }
      toast("Changes undone", "success");
    }
    state.lastSave = null;
    await loadNotes();
    renderWelcome();
  } catch (err) {
    toast(errorMessage(err), "error");
  }
}

// ---------------------------------------------------------- example notes
const EXAMPLES = [
  {
    title: "Team sync 12 Nov",
    folder: "",
    content: "Attendees: Maria, Tom, Ana.\n\n- Launch of the onboarding flow moves to 3 December because QA found two blocking bugs.\n- Tom will fix the password reset bug by Friday.\n- Maria to prepare the release notes draft.\n- Budget for user testing approved: 1,200 EUR.\n- Next sync on 19 November.",
  },
  {
    title: "notes - user interviews",
    folder: "",
    content: "Interviewed 5 users about the new dashboard.\n\nMost liked the weekly summary email. 3 of 5 could not find the export button. Two asked for dark mode. One user wants a mobile app.\n\nIdea: move export into the top bar and test again next sprint.",
  },
  {
    title: "Reading: Deep Work ch. 2",
    folder: "",
    content: "Deep work is valuable, rare and meaningful. Shallow work is easy to replicate.\n\nKey idea: schedule blocks of focused time and protect them. Batch email twice a day. Track hours of deep work per week as a lead measure.",
  },
];

async function addExamples() {
  try {
    for (const ex of EXAMPLES) await state.store.createNote(ex, { changeType: "create", changeSummary: "Example note" });
    toast("Added 3 example notes", "success");
    await loadNotes();
    renderWelcome();
  } catch (err) {
    toast(errorMessage(err), "error");
  }
}

// ------------------------------------------------------------------ events
function wireEvents() {
  els.search.addEventListener("input", debounce(renderList, 150));
  els.folderFilter.addEventListener("change", renderList);
  els.newNote.addEventListener("click", async () => { if (await guardDirty()) renderEditor(null); });
  els.trashToggle.addEventListener("click", () => {
    state.showTrash = !state.showTrash;
    renderTrashToggle();
    renderList();
    renderSelectionBar();
  });
  els.selectAll.addEventListener("change", () => {
    const visible = visibleNotes();
    for (const n of visible) {
      if (els.selectAll.checked) state.selected.add(n.id);
      else state.selected.delete(n.id);
    }
    renderList();
    renderSelectionBar();
  });
  els.clearSelection.addEventListener("click", () => { state.selected.clear(); renderList(); renderSelectionBar(); });
  els.summarise.addEventListener("click", () => startAI(ACTIONS.DIGEST));
  els.organise.addEventListener("click", () => startAI(ACTIONS.ORGANIZE));

  els.noteList.addEventListener("change", (e) => {
    const id = e.target.dataset?.select;
    if (!id) return;
    if (e.target.checked) state.selected.add(id);
    else state.selected.delete(id);
    renderList();
    renderSelectionBar();
  });

  els.noteList.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-open],[data-restore],[data-purge]");
    if (!t) return;
    if (t.dataset.open) {
      if (state.busy || !(await guardDirty())) return;
      const note = noteById(t.dataset.open);
      if (state.showTrash) return renderTrashPreview(note);
      renderEditor(note);
    } else if (t.dataset.restore) {
      try {
        await state.store.restoreFromTrash(t.dataset.restore);
        toast("Note restored", "success");
        await loadNotes();
      } catch (err) { toast(errorMessage(err), "error"); }
    } else if (t.dataset.purge) {
      const note = noteById(t.dataset.purge);
      const ok = await confirmDialog({
        title: "Delete forever?",
        bodyHtml: `<p><strong>${escapeHtml(note?.title)}</strong> and all of its versions will be permanently deleted. This cannot be undone.</p>`,
        okLabel: "Delete forever",
        danger: true,
      });
      if (!ok) return;
      try {
        await state.store.deleteForever(t.dataset.purge);
        toast("Note permanently deleted", "success");
        await loadNotes();
        renderWelcome();
      } catch (err) { toast(errorMessage(err), "error"); }
    }
  });

  els.side.addEventListener("change", (e) => { if (e.target.dataset?.field) updateApplyCount(); });

  els.side.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-action],[data-preview],[data-restore-version]");
    if (!t) return;
    if (t.dataset.preview) return renderHistory(t.dataset.note, t.dataset.preview);
    if (t.dataset.restoreVersion) return restoreVersion(t.dataset.note, t.dataset.restoreVersion);
    switch (t.dataset.action) {
      case "new": return renderEditor(null);
      case "examples": return addExamples();
      case "close":
      case "back":
        if (!(await guardDirty())) return;
        state.openNoteId = null;
        renderList();
        return renderWelcome();
      case "history":
        if (!(await guardDirty())) return;
        return renderHistory(state.openNoteId);
      case "edit": return renderEditor(noteById(t.dataset.id));
      case "trash": {
        const note = noteById(state.openNoteId);
        const ok = await confirmDialog({ title: "Move to trash?", bodyHtml: `<p><strong>${escapeHtml(note?.title)}</strong> can be restored from Trash.</p>`, okLabel: "Move to trash", danger: true });
        if (!ok) return;
        try {
          await state.store.trashNote(state.openNoteId);
          state.selected.delete(state.openNoteId);
          state.openNoteId = null;
          state.editorDirty = false;
          toast("Moved to trash", "success");
          await loadNotes();
          return renderWelcome();
        } catch (err) { return toast(errorMessage(err), "error"); }
      }
      case "stop-waiting": return stopWaiting();
      case "retry-ai": return startAI(t.dataset.ai);
      case "regenerate": {
        const { action, notes, key } = state.review;
        state.results.delete(key);
        return runAI(action, notes, key);
      }
      case "discard":
        state.review = null;
        toast("Discarded. Nothing was saved.");
        return renderWelcome();
      case "accept-all":
      case "reject-all":
        els.side.querySelectorAll("input[data-field]").forEach((b) => { b.checked = t.dataset.action === "accept-all"; });
        return updateApplyCount();
      case "apply-organize": return applyOrganize();
      case "undo": return undoLastSave();
      default: return undefined;
    }
  });
}

function renderTrashPreview(note) {
  if (!note) return;
  openSide(true);
  els.side.innerHTML = `
    <div class="stack">
      <div class="side-head"><div>
        <button type="button" class="btn ghost small back-btn" data-action="close">← Trash</button>
        <h2>${escapeHtml(note.title)}</h2>
        <p class="muted">In trash · deleted ${escapeHtml(timeAgo(note.deleted_at))}. Restore it to edit.</p>
      </div></div>
      <div class="card markdown">${renderMarkdown(note.content) || '<p class="muted">Empty note</p>'}</div>
    </div>`;
}

// -------------------------------------------------------------------- boot
function applyTheme(theme) {
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
}

async function main() {
  wireEvents();
  try {
    const res = await fetch("./prompts.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.prompts = await res.json();
  } catch (err) {
    console.error("[ai-notes] prompts.json failed to load", err);
  }

  let AnnaAppRuntime;
  try {
    ({ AnnaAppRuntime } = await import(SDK_URL));
    state.anna = await AnnaAppRuntime.connect();
  } catch (err) {
    els.app.setAttribute("aria-busy", "false");
    els.listStatus.textContent = "AI Notes runs inside Anna. Open it from your Anna dashboard or App Store.";
    els.side.innerHTML = `<div class="notice warn">Not connected to Anna (${escapeHtml(err?.message || "no host")}).</div>`;
    return;
  }

  state.store = new NotesStore(state.anna.storage);
  if (typeof state.anna.onThemeChange === "function") state.anna.onThemeChange(({ theme }) => applyTheme(theme));
  else applyTheme(state.anna.theme);
  state.anna.window?.set_title?.({ title: "AI Notes" }).catch(() => {});

  await loadNotes();
  renderWelcome();
  els.app.setAttribute("aria-busy", "false");
}

window.addEventListener("error", (e) => {
  state.anna?.window?.report_error?.({ message: String(e.message || e.error), stack: e.error?.stack }).catch(() => {});
});

main();
