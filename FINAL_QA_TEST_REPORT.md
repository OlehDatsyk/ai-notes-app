# Final QA test report: AI Notes on Anna

Date: 3 December 2026
Branch: `feat/anna-integration`, as committed together with this report.

Each test has one status:

| Status | Meaning |
|---|---|
| **PASS** | Run, with the evidence given |
| **FAIL** | Run, and it did not behave as expected |
| **NOT TESTED** | Not run in this round |
| **BLOCKED** | Cannot be run yet; the reason is given |

The test environments:

| Environment | What it is |
|---|---|
| **Hosted Anna** | The app (draft revision 8) running inside the real Anna OS, signed in as the developer. Real Anna AI; each run uses the developer's own AI quota. |
| **Local real AI** | `npm run dev:real`: the official local Anna harness, connected to real Anna AI. |
| **Local mock** | The local Anna harness with mock AI replies. |
| **Unit** | Vitest (bundle) or pytest (web app). |

All AI runs used the developer's own account and real requests. No fake users, fake usage or scripted AI traffic were created. Developer runs do **not** count toward the Founding Builder program.

---

## 1. Automated checks (run on 3 Dec 2026, just before commit)

| # | Check | Command | Result | Status |
|---|---|---|---|---|
| A1 | Bundle unit tests | `cd anna-app && npm test` | `Test Files 3 passed (3)`, `Tests 58 passed (58)` | PASS |
| A2 | Anna manifest and bundle validation | `npx anna-app validate` | `✓ validate passed` | PASS |
| A3 | Backend tests, installed dependencies | `python -m pytest` | `42 passed in 3.40s` | PASS |
| A4 | Backend tests, clean environment from `requirements.txt` | `uv run --with-requirements requirements.txt pytest` | `42 passed, 1 warning in 3.20s` (the warning is an httpx deprecation, test-only) | PASS |
| A5 | Python dependency vulnerabilities | `pip-audit -r requirements.txt` | `No known vulnerabilities found` (before: 36 in 6 packages) | PASS |
| A6 | npm dependency vulnerabilities | `npm audit` | `found 0 vulnerabilities` (before: 3) | PASS |
| A7 | `prompts.json` is in sync with the prompt sources | export script, then compare | `prompts.json unchanged after export check` | PASS |
| A8 | Bundle size | `du -ch anna-app/bundle` | `129K total` | PASS |
| A9 | Web app starts on the patched dependencies | uvicorn + HTTP probes | Started in 5.23 s. `/api/health` 200 (24 ms), `/` 200, `/editor` 200, `/settings` 200, `/api/notes` 200 | PASS |
| A10 | Secrets in git history | `git log -p` scan for key and token patterns | 0 OpenAI-style keys, GitHub tokens, private keys, AWS keys or Anna credential files | PASS |
| A11 | Tracked files that must not be in git | `git ls-files` | No `.env`, logs, databases or `__pycache__` after this commit | PASS |
| A12 | Console Validate (Versions tab) | Console button | `{"valid": true, "errors": []}` | PASS |

## 2. Core workflows

| # | Test | Environment | Evidence | Status |
|---|---|---|---|---|
| W1 | Add example notes, create, edit and save a note | Hosted Anna | 3 examples added; notes listed and editable | PASS |
| W2 | **Summarise** 2 notes, review, then save as a new note through the confirm dialog | Local real AI | Screenshots 01–03; "Summary of 2 notes" saved | PASS |
| W3 | **Suggest organisation** for 3 notes; Reject all, approve one folder change, confirm | Hosted Anna | "Updated 1 note"; only the folder changed (to "Reading Notes"); title and tags unchanged | PASS |
| W4 | Undo the AI organisation | Hosted Anna | Folder removed again | PASS |
| W5 | Version history after organise and undo | Hosted Anna | 3 versions: create → "AI organisation: folder" → "Undo AI organisation" | PASS |
| W6 | **Study materials** for one note, review, save through the confirm dialog | Hosted Anna | Saved note with key points, 4 flashcards and 3 quiz questions, tagged `#study` | PASS |
| W7 | Study materials (screenshot run) | Local real AI | Screenshot 06 | PASS |
| W8 | **Translate** to Spanish, review | Local real AI | Screenshot 07 | PASS |
| W9 | Translate with "replace original", then undo | Local mock | Original restored from history | PASS |
| W10 | Translate inside hosted Anna with real AI | Hosted Anna | Dialog opened. The AI run was not started, to save quota | NOT TESTED |
| W11 | Nothing is saved before the user confirms (all 4 features) | Local + hosted | The review screen shows before any write. Cancel leaves the notes unchanged | PASS |
| W12 | Trash, restore, Delete forever | Local mock | Behaves as described | PASS |
| W13 | Open the app from Anna chat (`open_app_view`) | Hosted Anna | Not run | NOT TESTED |

## 3. Error cases

| # | Test | Environment | Evidence | Status |
|---|---|---|---|---|
| E1 | Hosted error codes `APP_QUOTA_EXCEEDED`, `APP_NOT_GRANTED`, `APP_PROVIDER_ERROR`, `APP_INVALID_REQUEST` show clear messages ending "Nothing was changed" | Unit | `mapHostError` describe block (8 code cases) + a hosted quota error through `runAction` | PASS |
| E2 | Local codes `rate_limited`, `invalid_token`, `transport`, `permission_denied` | Unit | Same block | PASS |
| E3 | Timeout and network errors detected from the message text | Unit | Same block | PASS |
| E4 | AI turned off (`--no-llm`) shows an error screen, not a crash | Local | Error screen shown | PASS |
| E5 | Empty note: no AI call is made | Local | No request sent | PASS |
| E6 | Note over 30,000 characters rejected | Unit | `notes-store.test.js`: "rejects content over the limit and stores nothing" | PASS |
| E7 | Storage `if_match` conflict (two windows) | Unit | `notes-store.test.js`: "refuses to overwrite a note changed elsewhere (if_match)" | PASS |
| E8 | Storage full or value too large shows a clear message | Unit / code review | `HOST_ERROR_MESSAGES` map; not simulated on real Anna | PASS (unit) |
| E9 | Same AI request twice: cached, not paid twice | Local mock | Second run made no request | PASS |
| E10 | Double click while AI is running | Local | Buttons disabled while busy | PASS |
| E11 | All `maxTokens` ≤ 4096 (Anna default per-call cap) | Unit | Test in `ai.test.js` | PASS |
| E12 | Real network failure inside hosted Anna | Hosted Anna | Covered only by unit tests | NOT TESTED |

## 4. Security

| # | Test | Evidence | Status |
|---|---|---|---|
| S1 | Markdown renderer against XSS (6 payloads: script tag, `onerror`, `javascript:` link, …) | `tests/util.test.js` (6 payloads + safe-link test); only `http(s)` links become anchors | PASS |
| S2 | Every `innerHTML` value is escaped or constant | Manual code review of `app.js` | PASS |
| S3 | No external network requests | `external_origins: []`; code review | PASS |
| S4 | Two different Anna users cannot see each other's notes | Needs a second real Anna account. Anna separates storage per user by design, and the app sends no user ID | BLOCKED |
| S5 | Web app (Render) `/api/ai/*` cannot spend OpenAI credit | Live `POST /api/ai/generate` → `503 {"detail":"AI features are not configured…"}`; health `ai_configured:false`. The notes API still has no login (audit problem 1) | PASS (key removed); login NOT TESTED / not built |
| S6 | Debug is off by default | `test_debug_is_off_unless_explicitly_enabled` | PASS. Live after merge (deploy of `aa60dfe` succeeded): health `"environment":"production"`; a missing note returns a plain JSON 404 with no traceback |

## 5. UX and layout

| # | Test | Environment | Evidence | Status |
|---|---|---|---|---|
| U1 | New side-panel screens open scrolled to the top | Hosted Anna | Verified after the fix | PASS |
| U2 | Selection bar fits in a short window (≤ 640 px high) | Hosted Anna | Verified after the fix | PASS |
| U3 | Narrow window (420 px wide) | Local | Layout usable | PASS |
| U4 | Phone / mobile form factor | Not declared in the manifest | NOT TESTED |

## 6. Release steps

| # | Test | Evidence | Status |
|---|---|---|---|
| R1 | Submit 1.0.0 for review | `submit-review` accepted it (later replaced by 1.0.1, see R4) | PASS |
| R2 | Publish with zero required Executas | Possible only after approval | BLOCKED |
| R3 | Listing sync (6 screenshots, homepage, support) | Applied with owner approval: `✓ apps/ai-notes: metadata synced`, `shots: 6 uploaded`. Console shows the homepage and support URLs; all 6 CDN screenshot URLs return 200 `image/webp` | PASS |
| R4 | Cut 1.0.1 and switch the review candidate | `cut immutable version 1.0.1 (version_id=3172)`; `submit-review` → `under review: v1.0.1`; Console: "v1.0.1 is pinned for this review" | PASS |
| R4b | Cut 1.0.2 (draft rev 9: author credit) and switch the review candidate | `cut immutable version 1.0.2 (version_id=3173)`; `submit-review` → `under review: v1.0.2` | PASS |
| R7 | Live website after PR #3 | Live checks: folder dialog hidden on load; Cancel closes; Create adds the folder and closes; credit shown; editor auto-saves; editor menu opens; no page errors. Test note and folder deleted afterwards | PASS |
| R5 | Web app after merge to `main` | Render deploy of `aa60dfe` succeeded with the patched packages (FastAPI 0.165.0, Starlette 1.10.0). Live `/`, `/editor`, `/settings`, `/api/notes`, `/static/css/style.css` → 200 | PASS |
| R6 | Privacy URL in the listing | `privacy_url` synced; Console Listing shows `https://github.com/OlehDatsyk/ai-notes-app/blob/main/PRIVACY.md` (200) | PASS |

## 7. Web app click-through (3 Dec 2026, after the fixes)

A Playwright script used the website the way a person would, on a fresh local database with AI turned off. It ran 35 steps:

* **Folder dialog:** opening it, Cancel, Create, Enter, Escape, clicking outside, and typing "/" in the name.
* **Notes:**
  * new note and auto-save;
  * tags and folder;
  * Markdown preview;
  * favorite and pin;
  * history open, close and restore;
  * duplicate, archive and trash.
* **Trash and Archive:** restore, and Delete forever.
* **Dashboard:** views and counts, search, tag and folder filters, folder delete, sort, the "/" shortcut and the theme switch.
* **Other pages:** blank `/editor` saving, and the Settings page.
* **Phone size:** 390 px wide on all three pages.
* **Hostile input:** tags, titles, links and colours.

| Result | Detail | Status |
|---|---|---|
| All 35 steps | No page errors. The only console message is the expected 503 from clicking an AI button while AI is off ("AI features are turned off on this server.") | PASS |
| Same script before the fixes | It failed on:<ul><li>the folder dialog not closing;</li><li>"/" being swallowed;</li><li>blank `/editor` not saving;</li><li>phone overflow (489 px / 605 px);</li><li>hostile tag text breaking out of attributes.</li></ul> | (baseline) |
| Backend tests | `51 passed` (9 new: helper script order, `[hidden]` rule, credit, colour validation, restore controls, icon) | PASS |

## 8. Test data left in the developer's Anna account

* 3 example notes;
* 1 summary note;
* 1 study note.

These were made by the developer account during testing. They can be deleted in the app (Trash → Delete forever).
