# AI Notes on Anna: integration test report

Test date: 2 December 2026. Tested on Windows 11 with Node 24.20, Python 3.12,
`@anna-ai/cli` 0.1.71 and its local runtime `anna-app-runtime-local` 0.2.0a41.

**Summary.** Everything that can run without an Anna account passed. The
complete workflow (select → AI → review → confirm → save) was driven by hand in
the official local Anna harness. Real Anna AI, real Anna storage, and the app
running inside the hosted Anna dashboard have **not been tested yet**. They need
the owner's Anna developer login, which was not done without permission (see
§4). No test was marked as passed unless it was actually run.

## 1. Automated tests

| Suite | Command | Result |
|---|---|---|
| Web app backend (FastAPI) | `python -m pytest` (project root) | **35 passed**. Before this work, 1 of 32 failed: deleting a folder deleted its notes. Fixed in `models.py`; see audit §6.1. |
| Prompt export is current; new AI actions are wired | `tests/test_anna_prompts.py` (part of the 35) | **Passed** |
| Anna bundle: storage, history, AI workflow | `npm test` in `anna-app/` (vitest and the official `mountBundle` harness) | **29 passed** |
| Manifest and bundle checks used by Anna on upload | `npm run validate` (`anna-app validate --strict`) | **Passed** |

The bundle tests mount the app's host API with the official
`@anna-ai/cli/test` harness, which applies the same manifest permission
checks as production. Storage returns the documented production response
shapes (`{value, etag, exists}`, `if_match` → `precondition_failed`).

## 2. Manual test in the local Anna harness

Commands: `npm run dev`, `npm run dev:organise` and `npx anna-app dev --no-llm`,
opened at `http://localhost:5180/` in a browser. AI answers came from the
**mock fixtures** (labelled `[MOCK]`), not from a real model.

| Step | Observed |
|---|---|
| App window opens | Connected to the host (`window.hello`, `window.ready`, title set, dark theme applied). |
| First run | Empty state with explanation; **Add 3 example notes** created 3 notes. |
| Select 2 notes → Summarise | Steps bar moved through *AI processing* to *Review*. One `llm.complete` request was sent, with the notes inside quoted blocks. |
| Review summary | The summary could be edited. Key points could be toggled. Action items were shown with owner, due date and priority, each with a checkbox. |
| Untick 1 action item, set folder, save | A confirmation dialog listed exactly what will be created. The new note contained only the 2 approved action items, and the source notes were unchanged. |
| Same selection → Summarise again (after Discard) | The cached result was shown with a notice. **No second AI request** was sent (checked in the RPC log). After saving, a repeat request is sent again on purpose. |
| Select all 3 → Suggest organisation | There were per-note suggestions for title, folder and tags, each with its own **Apply** checkbox, plus a tip. |
| Reject 2 of 9 changes → Apply | The dialog listed per note what changes. Only the 7 approved changes were saved, and note content was never touched. |
| Undo | Titles, folders and tags went back. Recorded as a `restore` version. |
| Edit a note → Version history → View → Restore | Preview of the old version. After confirmation, the old content came back, and the history showed `create → edit → restore`, so nothing was lost. |
| Move to trash → Trash view → Restore | Asked for confirmation. The note moved to Trash and back. |
| Delete forever | A confirmation warned that it cannot be undone. The note and all its versions were removed. |
| Empty note → Summarise | Message: "The selected notes are empty…". **No AI request** was sent. |
| AI disabled (`--no-llm`) | Error screen: "AI is not available in this environment. Your notes were not changed." with **Try again**. |
| Window 360 px wide (manifest minimum) | No horizontal scroll. The list and review fill the window, and the action buttons are at least 44 px tall. |

Problems found and fixed during this test: the summary text box did not fill
the card width. The selection bar took about a quarter of the height of a
narrow window during review. Small buttons were 30 px tall on narrow
screens. The note list was read from storage twice on every refresh. The
organisation mock fixture referred to the wrong notes, and one mock fixture
could not serve both AI actions (a CLI matching limit, documented in the
platform guide §8).

## 3. Requested test cases

| # | Test case | Status | Evidence / notes |
|---|---|---|---|
| 1 | Application starts successfully | **Passed** (local harness) | §2, first row |
| 2 | Anna integration loads | **Passed** (local harness) · **Not performed** inside hosted Anna | Uses the official SDK `/static/anna-apps/_sdk/latest/index.js` via `AnnaAppRuntime.connect()`. Needs `anna-app apps push` (login) to test in the real dashboard. |
| 3 | User authentication works | **Passed by design** (local) · **Not performed** with a real account | The app has no login of its own. Anna signs the user in, and every storage and AI call carries Anna's host-verified window token. The app never sends a user ID. Real-account test pending login. |
| 4 | Note selection works | **Passed** | §2 |
| 5 | Multiple note selection works | **Passed** | 2 notes, then Select all (3). Limit of 20 notes and 40,000 characters (unit tests). |
| 6 | Empty notes are handled correctly | **Passed** | Blocked before any AI call. Empty notes mixed with others are skipped and reported (unit tests). |
| 7 | AI summary generation works | **Passed with mock AI** · **Not performed with real AI** | Request shape, parsing and review flow verified. Real model output still needs a login. |
| 8 | Organisation suggestions work | **Passed with mock AI** · **Not performed with real AI** | Unknown or duplicate note references from the model are dropped (unit tests). |
| 9 | AI errors are handled correctly | **Passed** | UI: AI disabled. Unit tests: non-JSON, missing fields, cut-off answer, content filter, quota exhausted, timeout. "Stop waiting" exists but was not clicked by hand (mock answers return instantly). |
| 10 | User can reject suggestions | **Passed** | Per-field checkboxes, Reject all, Discard |
| 11 | User can approve suggestions | **Passed** | Per-field Apply, Select all changes, confirm dialog |
| 12 | Approved changes are saved | **Passed** | Only approved fields were written (verified in note list and history) |
| 13 | Original notes are preserved | **Passed** | Summaries create a new note. Organisation never changes content. Every change is snapshotted in history, and Undo is available. |
| 14 | Version history works | **Passed** | History list, preview, restore with confirmation, restore recorded as a new version (UI and unit tests) |
| 15 | Users cannot access other users' notes | **Passed by design and unit test** · **Not performed** with two real accounts | Data lives in Anna storage scope `app`, which Anna isolates per user and per app. A unit test asserts no call ever sends `owner`, `user_id` or a non-`app` scope. Manifest declares no cross-user scopes. A two-account test on real Anna is still recommended. |
| 16 | API credentials are protected | **Passed** | The bundle contains no keys, no external URLs (`external_origins: []`), and no network calls except the bundled `prompts.json` and the Anna SDK. Secret scan of tracked files and git history: no real keys. `.env` is git-ignored and never committed with a real key (see §5). |
| 17 | Existing functionality still works | **Passed** (tests) · **Not performed** on Render | 35 backend tests pass. Backend code changes are additive (2 new AI actions) plus the folder-deletion bug fix. The live Render app was not redeployed or changed. |
| 18 | The application builds successfully | **Passed** (local) · **Not performed** on Anna | Static bundle, no build step. `validate --strict` passes. Anna's server-side bundle processing (`bundle_ready`) runs on `apps push`. |

Totals: 18 cases. 10 passed outright (4, 5, 6, 9, 10, 11, 12, 13, 14, 16).
8 passed locally but still need a check on real Anna or Render (1, 2, 3, 7, 8,
15, 17, 18). **0 failed.**

## 4. Not performed yet, and why

| Item | Blocked by | How to do it |
|---|---|---|
| Real AI answers (quality, latency, CU cost) | Anna developer login (`anna-app login --host https://anna.partners`, device flow) needs the owner's approval | `npm run dev:real`, then repeat §2 |
| Real Anna storage (APS) | Same login | `npx anna-app dev --storage aps` |
| App inside the hosted Anna dashboard | Login plus `anna-app apps push` (uploads a private draft) | See ANNA_DEVELOPMENT_SETUP.md §7 |
| Two-user isolation on real Anna | Two Anna accounts | Install the draft with each account and confirm that each sees only its own notes |
| Mobile shell | `ui.form_factors` does not declare `"mobile"` yet (deliberate, see platform guide §4) | — |
| Store screenshots | Must show real AI output, not mock answers | Take them after the real-AI test |

## 5. Remaining manual configuration

* **Anna Developer Console:** create the draft with `apps push` and
  `apps sync-meta`. Add real screenshots. Fill in the homepage, support and
  privacy URLs if you have them; none were invented. Submit for review only
  when you decide to.
* **Render (web app, optional):** `APP_ENV=production` and `DEBUG=false` are
  recommended (audit §6.3). Nothing was changed on Render.
* **Repository hygiene (optional, needs your OK):** `notes.db*`,
  `__pycache__/`, `logs/app.log` and `ai-notes-app.zip` are tracked even
  though `.gitignore` excludes them. Untracking them was left to you (audit
  §6.4).
* **Local `.env`:** your local `.env` (git-ignored, never committed) contains
  a real OpenAI key. During this session's secret scan, that line was printed
  into the assistant's tool output. Rotating that key in the OpenAI
  dashboard is the safe choice.
