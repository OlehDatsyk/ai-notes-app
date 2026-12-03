# AI Notes on Anna: integration test report

> **Superseded.** This is the dated record of the integration tests on
> 2–3 December 2026. The final audit and test results are in
> [FINAL_QA_TEST_REPORT.md](FINAL_QA_TEST_REPORT.md) and
> [FINAL_AUDIT_REPORT.md](FINAL_AUDIT_REPORT.md).

Test date: 2 December 2026; study materials and translation added and tested
on 3 December 2026. Tested on Windows 11 with Node 24.20, Python 3.12,
`@anna-ai/cli` 0.1.71 and its local runtime `anna-app-runtime-local` 0.2.0a41.

**Summary.** Everything that can run without an Anna account passed. The
complete workflow (select → AI → review → confirm → save) was driven by hand in
the official local Anna harness, first with mock answers and then with **real
Anna AI** after the owner approved the developer login. The private draft has
been uploaded to Anna, installed as `0.0.0-draft` on the owner's account, and
**tested inside the hosted Anna dashboard** with real Anna AI and real Anna
storage (§0b). No test was marked as passed unless it was actually run.

**Review status (3 December 2026).** With the owner's approval, draft rev 6
(commit `e85a973`) was cut as the immutable version **1.0.0** (version id
3171) and submitted for review. Anna reports the app as `pending_review`
(Developer Console: "In review"). It is **not approved or published**.
After approval, it goes live only when the owner runs
`anna-app apps release 1.0.0` or presses *Publish* in the Console.

## 0. Real Anna AI (local harness, owner's developer account)

Started with `npm run dev:real` (`anna-app dev --slug ai-notes`), logged in to
`https://anna.partners`. 6 real AI requests in total, all successful:

| Request | Notes | Time | Anna AI quota used | Result |
|---|---|---|---|---|
| Summarise | 1 | ~3 s | 0.77 CU | Correct summary, 7 key points, 1 action item with due date |
| Suggest organisation | 3 | ~3.5 s | 1.18 CU | 3 suggestions (title, folder, 3 tags each), valid references |
| Summarise (screenshot run) | 2 | ~4 s | not recorded | Summary, 8 key points, 2 action items with owners |
| Suggest organisation (screenshot run) | 3 | ~4 s | not recorded | Valid suggestions for all 3 notes |
| Study materials (3 Dec) | 1 | ~5 s | not recorded | 6 key points, 4 flashcards, 3 quiz questions; every quiz answer was one of its 4 options. Saved with 1 flashcard unticked: the new note held exactly the approved parts plus an answer key. |
| Translate into Ukrainian (3 Dec) | 1 | ~5 s | not recorded | Title and content translated, line breaks kept. Saved as a new note "… (Ukrainian)" tagged #translation; **Undo** moved it to Trash. |

The model reported by Anna was `google/gemini-3-flash-preview`. It returned
pretty-printed JSON, which the parser accepted. The Store screenshots in
`anna-app/screenshots/` come from the screenshot run: real AI output,
rendered by headless Edge (light theme) at 1280 × 800 @2x.

## 0b. Inside hosted Anna (anna.partners, owner's account)

Developer Console → AI Notes → Versions → **Install draft**, then opened from
the dashboard launcher (icon and name came from the synced listing).

| Step | Observed |
|---|---|
| Open window | AI Notes window opened and connected. Title "AI Notes", light theme from the host. |
| Empty account | Found a problem and fixed it (draft rev 3). In the default window size the app uses its narrow layout, where the welcome panel is hidden, so a new user saw only "No notes yet." The empty list now shows a short explanation with **Write a note** and **Add 3 example notes**. |
| Add 3 example notes | Saved to real Anna storage (APS). |
| Select 2 → Summarise | Processing screen ("Summarising 2 notes…", elapsed time, Stop waiting), then the review after a few seconds. Real Anna AI. |
| Save → confirm dialog → saved | The `<dialog>` confirmation works inside Anna's sandboxed iframe. The summary note was created and the source notes were unchanged. |
| Reload the whole Anna page | All 4 notes were still there: persistence in Anna storage confirmed. |
| Note previews | Found a problem and fixed it (draft rev 4): previews were cut mid-word without "…". |
| Draft rev 5 (3 Dec): study materials and translation | Hosted Anna served the new bundle: selecting a note showed **Translate…**, **Study materials**, **Suggest organisation** and **Summarise**, and the language dialog opened inside the sandbox. It was cancelled, so no AI request was made in hosted Anna. |

Not exercised in hosted Anna: organisation suggestions (exercised with real
AI in the local harness, §0), opening the app from Anna chat via
`open_app_view`, and a second user account.

## 1. Automated tests

| Suite | Command | Result |
|---|---|---|
| Web app backend (FastAPI) | `python -m pytest` (project root) | **36 passed**. Before this work, 1 of 32 failed: deleting a folder deleted its notes. Fixed in `models.py`; see audit §6.1. |
| Prompt export is current; new AI actions are wired | `tests/test_anna_prompts.py` (part of the 35) | **Passed** |
| Anna bundle: storage, history, AI workflow | `npm test` in `anna-app/` (vitest and the official `mountBundle` harness) | **39 passed** (9 new for study materials and translation: request shape and token budget, language cleaning, no AI call without a language, smaller input limit, dropping malformed quiz questions and unknown or duplicate note references, Markdown output) |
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
screens. The note list was read from storage twice on every refresh.
Two history versions written in the same millisecond could appear in the
wrong order, which could mark the wrong version as current. History IDs are
now strictly increasing, with a regression test. The
organisation mock fixture referred to the wrong notes, and one mock fixture
could not serve both AI actions (a CLI matching limit, documented in the
platform guide §8).

**Study materials and translation (3 December).** Besides the real-AI runs
in §0, the save paths were checked with the new mock fixtures
(`npm run dev:study`, `npm run dev:translate`):

| Step | Observed |
|---|---|
| Translate… | A dialog asks for the language (free text with suggestions). Enter confirms; Cancel sends nothing. The processing screen says "Translating 1 note into French…". |
| Review translation | Each note has an include checkbox and editable title and content. "Save as new notes" is the default. |
| Replace the original note → confirm | The confirmation is shown as a destructive (red) action and lists each note. The note's title and content were replaced and recorded as `ai_translate` in its history. |
| Undo | The original title and content came back. History: `create → ai_translate → restore`. |
| Window 420 px wide with 5 selection-bar buttons | Buttons wrap onto two rows, no horizontal scroll. |

If a note is edited after it was translated, "Replace" refuses to
overwrite it and asks for a new translation.

## 3. Requested test cases

| # | Test case | Status | Evidence / notes |
|---|---|---|---|
| 1 | Application starts successfully | **Passed** (local harness and hosted Anna) | §0b, §2 |
| 2 | Anna integration loads | **Passed** (local harness and hosted Anna) | Official SDK `/static/anna-apps/_sdk/latest/index.js`, `AnnaAppRuntime.connect()`. Draft installed and opened from the Anna dashboard (§0b). |
| 3 | User authentication works | **Passed** (Anna session, hosted) | The app has no login of its own. Anna signs the user in, and every storage and AI call carries Anna's host-verified window token. The app never sends a user ID. Verified in hosted Anna with the owner's session: notes were saved and read back for the signed-in user (§0b). |
| 4 | Note selection works | **Passed** | §2 |
| 5 | Multiple note selection works | **Passed** | 2 notes, then Select all (3). Limit of 20 notes and 40,000 characters (unit tests). |
| 6 | Empty notes are handled correctly | **Passed** | Blocked before any AI call. Empty notes mixed with others are skipped and reported (unit tests). |
| 7 | AI summary generation works | **Passed** (mock and real Anna AI; local harness and hosted Anna) | §0, §0b, §2 |
| 8 | Organisation suggestions work | **Passed** (mock and real Anna AI, local harness) | §0 and §2. Unknown or duplicate note references from the model are dropped (unit tests). |
| 9 | AI errors are handled correctly | **Passed** | UI: AI disabled. Unit tests: non-JSON, missing fields, cut-off answer, content filter, quota exhausted, timeout. "Stop waiting" exists but was not clicked by hand (mock answers return instantly). |
| 10 | User can reject suggestions | **Passed** | Per-field checkboxes, Reject all, Discard |
| 11 | User can approve suggestions | **Passed** | Per-field Apply, Select all changes, confirm dialog |
| 12 | Approved changes are saved | **Passed** | Only approved fields were written (verified in note list and history) |
| 13 | Original notes are preserved | **Passed** | Summaries create a new note. Organisation never changes content. Every change is snapshotted in history, and Undo is available. |
| 14 | Version history works | **Passed** | History list, preview, restore with confirmation, restore recorded as a new version (UI and unit tests) |
| 15 | Users cannot access other users' notes | **Passed by design and unit test** · **Not performed** with two real accounts | Data lives in Anna storage scope `app`, which Anna isolates per user and per app. A unit test asserts no call ever sends `owner`, `user_id` or a non-`app` scope. Manifest declares no cross-user scopes. A two-account test on real Anna is still recommended. |
| 16 | API credentials are protected | **Passed** | The bundle contains no keys, no external URLs (`external_origins: []`), and no network calls except the bundled `prompts.json` and the Anna SDK. Secret scan of tracked files and git history: no real keys. `.env` is git-ignored and never committed with a real key (see §5). |
| 17 | Existing functionality still works | **Passed** (tests) · **Not performed** on Render | 35 backend tests pass. Backend code changes are additive (2 new AI actions) plus the folder-deletion bug fix. The live Render app was not redeployed or changed. |
| 18 | The application builds successfully | **Passed** | Static bundle, no build step. `validate --strict` passes. `anna-app apps push` uploaded the working draft (8 files, 85 KB), and Anna reported the bundle `ready`. |

Totals: 18 cases. 16 passed outright (1–14, 16, 18). 2 passed but still need
a check beyond this session: 15 needs a second Anna account, and 17 needs
the Render deploy. **0 failed.**

## 4. Not performed yet, and why

| Item | Blocked by | How to do it |
|---|---|---|
| Organisation suggestions inside hosted Anna | Not run, to save quota (already verified with real AI locally) | Select notes → Suggest organisation |
| Study materials and translation with AI inside hosted Anna | Not run, to save quota (verified with real AI locally, §0; the hosted draft rev 5 shows the buttons and the language dialog) | Select notes → Study materials, or Translate… |
| Opening AI Notes from Anna chat | Not run | Ask Anna chat to "open my notes"; the manifest's `system_prompt_addendum` tells it to call `open_app_view` |
| Two-user isolation on real Anna | Two Anna accounts | Install the draft with each account and confirm that each sees only its own notes |
| Mobile shell | `ui.form_factors` does not declare `"mobile"` yet (deliberate, see platform guide §4) | — |

## 5. Remaining manual configuration

* **Anna Developer Console:** the private draft `ai-notes` (app id 1114) is
  uploaded, and its listing (name, category, tagline, description, logo) is
  synced from `app.json`, including 5 real-AI screenshots, served from
  commit-pinned GitHub URLs of `anna-app/screenshots/`. Still to do: fill in
  the homepage, support and privacy URLs if you have them; none were
  invented. Version 1.0.0 was cut and submitted for review on 3 December
  2026 (status `pending_review`). Wait for Anna's decision. If reviewers ask
  for changes: fix them, `apps push`, cut a new version (e.g. 1.0.1), and
  run `apps submit-review` again, because versions cut after submission
  are not part of the current review round.
* **Listing text vs. features:** resolved on 3 December. The description
  promises "create study materials" and "translate content", and the Anna
  version now does both (draft rev 5; rev 6 also tells Anna chat about the
  new actions in the manifest). The changelog in `app.json` says so too. The 5 Store screenshots show summary and organisation only. Adding a
  real-AI screenshot of each new feature is optional but would help
  reviewers.
* **Test data in your Anna account:** the hosted test created 3 example notes
  and 1 summary note in your own AI Notes storage (the 3 December check
  added nothing). Delete them in the app
  (Move to trash → Delete forever) if you don't want them.
* **Stray draft:** a second empty draft app `anna-app` (id 1113, no
  versions) was registered by mistake when the local harness was first
  started without `--slug ai-notes`. Archive it in the Developer Console
  (Settings tab). The npm scripts now always pass `--slug ai-notes`.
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
