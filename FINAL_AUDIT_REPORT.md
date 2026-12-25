# Final audit report: AI Notes on Anna

Date: 3 December 2026
Branch: `feat/anna-integration`
Anna app: `ai-notes` (app id 1114). Version **1.0.2** (version id 3173) is the review candidate, status **pending review**. It was cut from draft revision 9 (all fixes plus the author credit). It replaced 1.0.1 (3172), which had replaced 1.0.0 (3171), on 3 Dec 2026, with the owner's approval.

This audit was done independently of the earlier integration work. It covers:

* the repository: code, docs and git history;
* the Anna Developer Console: Listing, Executas, UI Runtime and Versions;
* the official Anna developer docs and forum rules.

Each problem below has a severity and a status:

| Severity | Meaning |
|---|---|
| **Critical** | Could leak secrets or user data, or makes the app unusable. Must fix before release. |
| **High** | Likely to fail review, lose money, or break a core feature for real users. |
| **Medium** | A visible defect or a review risk, but the app still works. |
| **Low** | Cleanliness, polish or a minor risk. |

| Status | Meaning |
|---|---|
| **Fixed** | Changed in this branch and verified (see [FINAL_QA_TEST_REPORT.md](FINAL_QA_TEST_REPORT.md)). |
| **Prepared** | The change is ready in the repo, but it only takes effect after an action that needs the owner's approval. |
| **Open** | Needs the owner's decision or action outside the code. |

No **Critical** problems were found.

---

## 1. Summary of problems

| # | Problem | Area | Severity | Status |
|---|---|---|---|---|
| 1 | Public Render web app has no login, but has an OpenAI key configured. Anyone can call `/api/ai/*` and spend the OpenAI credit. Notes on that deployment can also be read and written by anyone. | Web app (not Anna) | High | **Partly fixed** (3 Dec 2026, owner approved): `OPENAI_API_KEY` removed from Render. Live `/api/ai/generate` now returns 503 "AI features are not configured", so no OpenAI credit can be spent. The notes API still has no login: anyone with the URL can read and edit the demo notes there |
| 2 | Hosted Anna returns upper-case error codes (`APP_QUOTA_EXCEEDED`, `APP_NOT_GRANTED`, …). The app only recognised lower-case codes, so it showed a generic message. | Anna bundle | High | **Fixed** |
| 3 | Translate asked for `maxTokens: 6000`. The Anna default per-call cap is 4096 (larger values are silently clamped), and the quota pre-check reserves the full amount. Long translations could be cut off or refused early. | Anna bundle | High | **Fixed** (4096) |
| 4 | Known vulnerabilities in dependencies: 36 in 6 Python packages (pip-audit), 3 in npm dev tools (1 moderate, 2 critical; vitest chain, test-only). | Dependencies | High | **Fixed**: 0 now |
| 5 | Upgrading Starlette to the patched version broke all HTML pages (`TypeError: unhashable type: 'dict'`). No test covered the pages, so this would have gone live unnoticed. | Web app | Medium | **Fixed** + page tests added |
| 6 | `debug` defaulted to `True`. The Render health endpoint reports `environment: development`, so error tracebacks may be shown publicly. | Web app | Medium | **Fixed**: merged to `main` (PR #1); Render env `DEBUG=false`, `APP_ENV=production`. Live health reports `"environment":"production"` |
| 7 | Store screenshots showed only Summarise and Organise. Study materials and Translate (both in the description) had no screenshot. Reviewers check that the listing matches the app. | Listing | Medium | **Fixed**: listing synced on 3 Dec 2026 with 6 real screenshots (now on Anna's CDN) |
| 8 | No homepage, support or privacy URL in the listing. Not required by the docs, but reviewers and users expect a support route. | Listing | Medium | **Fixed**: homepage, support and privacy URLs are live in the listing. `PRIVACY.md` is published on `main` |
| 9 | Console Executas tab says "At least one required Executa is needed before publishing". AI Notes is bundle-only (`required_executas: []`). Validate passed, the submit precheck accepted it, and Anna staff (forum topic 351) say bundle-only apps count. Still, the docs do not say clearly that publishing is allowed with none. | Anna compatibility | Medium | **Open**: risk; cannot be tested until approval |
| 10 | New side-panel screens (review, confirm, saved) opened scrolled down, hiding the heading. | Anna bundle UX | Medium | **Fixed** (verified in hosted Anna) |
| 11 | In short windows (≤ 640 px high), the selection bar took too much space. | Anna bundle UX | Medium | **Fixed** (verified in hosted Anna) |
| 12 | Generated files were tracked in git: `__pycache__/*.pyc`, `notes.db` (+ `-shm`, `-wal`), `logs/app.log`. | Repository | Low | **Fixed**: removed from the index (kept on disk); `.gitignore` now covers SQLite side files |
| 13 | `ai-notes-app.zip` is tracked. It holds an old copy of the project, including `.pyc` files, a placeholder `.env` and an empty database. No real secret was found in it. | Repository | Low | **Fixed**: removed from the repository (it stays in Git history), and `*.zip` is now git-ignored |
| 14 | The integration guide said `required_executas: []` was simply "allowed". That overstated what the docs say. | Docs | Low | **Fixed** (now explains the nuance and sources) |
| 15 | No cover image in the listing. Optional. | Listing | Low | Open (optional) |
| 16 | A stray empty draft app "anna-app" (id 1113) exists in the Console from early setup. | Console | Low | **Fixed**: archived on 3 Dec 2026 (reversible with `apps unarchive`) |
| 17 | In screenshot 06 the "Flashcards" heading is slightly clipped at the top. | Listing | Low | Open (accepted, to avoid another AI run) |
| 18 | The OpenAI key in the local `.env` was printed to a terminal in an earlier session. It was never committed. | Secrets | Low | **Open**: rotate the key (owner action) |
| 19 | Version 1.0.0 (under review) does not contain fixes 2, 3, 10 and 11. They are in draft revision 8. | Anna versions | Medium | **Fixed**: 1.0.1 cut from draft rev 8 and made the review candidate (review restarted) |
| 20 | Web editor page never loaded its shared helper script, so it crashed on load ("debounce is not defined"). Editing, auto-save, tags, history and the menu did nothing on the live site. | Web app | High | **Fixed** (3 Dec 2026) |
| 21 | Dialogs and menus with the `hidden` attribute were still shown, because a CSS `display` rule overrode it. The "New folder" dialog appeared on every page load, and Create and Cancel could not close it. | Web app | High | **Fixed** |
| 22 | Hostile tag names could break out of HTML attributes (`escapeHtml` did not escape quotes). Markdown preview turned `javascript:` links into clickable links. Folder colours were written into `style` attributes unchecked. | Web app security | High | **Fixed**: quotes escaped; only http(s)/mailto links; colours must be hex (422 otherwise) |
| 23 | Typing "/" anywhere on the dashboard, even in the folder-name box, jumped to search and swallowed the key. | Web app | Medium | **Fixed** |
| 24 | Archived and trashed notes could not be restored or deleted for good from the website. The server supported both; the UI had no buttons. | Web app | Medium | **Fixed**: banner with "Restore note" and "Delete forever" |
| 25 | A blank `/editor` page never saved what was typed. | Web app | Medium | **Fixed**: the first save creates the note |
| 26 | On phones (390 px) the dashboard and editor top bars were wider than the screen (489 px and 605 px). | Web app | Medium | **Fixed** |
| 27 | Smaller issues:<ul><li>deleting the open folder left its name as the page title;</li><li>sorting did not go back to page 1;</li><li>the folder dialog had no Escape key;</li><li>double-clicking Create could send two requests;</li><li>pinning showed the wrong state after an error;</li><li>no site icon (404);</li><li>the "AI off" message told visitors to edit a `.env` file.</li></ul> | Web app | Low | **Fixed** |

---

## 2. Phase 1: repository audit

**Checked:**

* the code in `anna-app/bundle/` (app.js, ai.js, notes-store.js, util.js, prompts.json) and in the Python web app;
* `anna-app/manifest.json`, `anna-app/app.json`;
* the README, the integration guide and the old test report;
* git history and tracked files.

**Findings:** problems 2–6, 12–14 above.

**Things that were correct:**

* The bundle uses only documented host APIs: `anna.storage.get/set/delete/list`, `anna.llm.complete`, `report_error`. No invented SDK methods.
* `prompts.json` is generated from the prompt sources and is in sync (re-export produced no change).
* The bundle is 129 KB in total, with no network requests other than Anna.

## 3. Phase 2: Anna compatibility

Sources: the Anna developer docs (manifest, UI runtime, host-api-llm, storage, versions, review) and the forum topics 205, 318 and 351.

| Console section | What was found | Result |
|---|---|---|
| Listing | Name "AI Notes", slug `ai-notes`, category Productivity, tagline, description and logo are set. 5 screenshots (GitHub raw URLs at commit 8a2b757). No homepage, support, privacy or cover. | Required fields complete. Problems 7, 8, 15 |
| Executas | None, by design (bundle-only). Console warning shown. | Problem 9 |
| UI Runtime | Enabled; entry `index.html`; format `static-spa`; view `main`, min 360×480, default 1040×680, max 1920×1200; resizable, movable, single instance. Matches `manifest.json`. | OK |
| Versions | Working draft rev 9 (bundle ready); v1.0.2 review candidate (v1.0.0 and v1.0.1 kept, not in review), all unpublished; `anna-app validate` and Console Validate both report valid. | OK. Problem 19 |

Manifest: schema 4 (current). `ui.bundle.external_origins` is empty. `form_factors` is not set, so Anna uses the default (desktop). Mobile is not declared and was not tested on a phone.

## 4. Phase 3: workflow and error cases

See [FINAL_QA_TEST_REPORT.md](FINAL_QA_TEST_REPORT.md) for each test, its status and evidence. In short:

* All four AI features were run with real Anna AI: two locally and two inside hosted Anna.
* Review-before-save, confirm dialogs, undo and history all worked.
* The error paths are covered by unit tests: quota, rate limit, not granted, network, timeout, storage conflict, value too large, empty note, over-long note.
* Not tested or blocked:
  * isolation between two real users (needs a second account);
  * opening the app from Anna chat;
  * Translate inside hosted Anna (only run locally with real AI);
  * a real network failure inside hosted Anna.

## 5. Phase 4: security audit

| Check | Result |
|---|---|
| Secrets in git history (OpenAI-style keys, GitHub tokens, private keys, AWS keys, Anna credential files) | None found in any commit |
| `.env` | Not tracked. `.gitignore` covers `.env`, `.env.local`, logs, databases, `node_modules`, `.anna/`, `.config/anna/` |
| `logs/app.log` content | No `sk-` or `Authorization` strings. Now untracked |
| XSS in the bundle | `escapeHtml` escapes `& < > " '`. The Markdown renderer was tested with 6 XSS payloads. Only `http(s)` links become anchors. Every `innerHTML` value is escaped, a constant, or a fixed enum |
| Data isolation | All storage goes through `anna.storage` with scope `app`. Anna picks the user from the session token; the app sends no user ID |
| External network | None. `external_origins` is empty; no analytics, fonts or CDNs |
| AI cost control | AI runs only on a click; buttons are disabled while busy; identical requests are cached; input size is capped (30,000 characters per note, 6,000 for translation) |
| Dependencies | pip-audit: "No known vulnerabilities found". npm audit: "found 0 vulnerabilities" |
| Web app (Render) | OpenAI key removed and debug off (problems 1 and 6). The notes API still has no authentication |

Critical issues fixed: none were found. High issues fixed: 2, 3, 4. High issue 1 is partly fixed: with the key removed, nobody can spend OpenAI credit. Adding a login to the web app is a larger design change and was not done.

## 6. Phase 5: UX and listing assets

* **Name, slug and category:** "AI Notes", `ai-notes`, Productivity. Accurate.
* **Description and tagline:** match the four features that exist. They make no claims about features the app lacks.
* **Logo:** set.
* **Cover:** empty (optional).
* **Screenshots:** all are real captures of the app with real Anna AI output; none are mock-ups. The prepared listing uses 6 of them: 01–04, 06 and 07. Screenshot 05 is kept in the repo but left out of the listing.
* **Homepage:** <https://github.com/OlehDatsyk/ai-notes-app#ai-notes-on-anna-ai-os> (returns 200). Live in the listing.
* **Support:** <https://github.com/OlehDatsyk/ai-notes-app/issues> (returns 200). Live in the listing.
* **Privacy:** [PRIVACY.md](PRIVACY.md), published on `main` and live in the listing: <https://github.com/OlehDatsyk/ai-notes-app/blob/main/PRIVACY.md> (returns 200).

## 7. Phase 6: performance and reliability

* **Bundle:** 129 KB with no external requests, so it loads quickly in Anna.
* **AI calls:** the timeout is 90 s (the SDK default is 180 s). The busy flag stops double clicks, and a cache stops paying twice for the same request.
* **Storage:** writes use `if_match` (etag), so two windows cannot silently overwrite each other. A conflict is tested.
* **Web app:** starts in about 5 s on the patched dependencies. Pages and the API answer in 4–24 ms locally.
* **Error reporting:** unexpected errors go to `report_error`. Every user-facing AI error message says "Nothing was changed".

## 8. What was changed in this branch

* `anna-app/bundle/ai.js`:
  * the error mapper `mapHostError` now handles upper-case hosted codes;
  * `maxTokens` is at most 4096.
* `anna-app/bundle/app.js`:
  * storage and host error messages;
  * new side-panel screens open scrolled to the top.
* `anna-app/bundle/styles.css`: a compact selection bar in short windows.
* `anna-app/tests/ai.test.js`: tests for the hosted error codes and the token caps.
* `anna-app/tests/util.test.js` (new): XSS tests for the Markdown renderer. 58 bundle tests in total.
* `anna-app/package.json`: vitest 4.1.12, which fixes the npm audit findings.
* `anna-app/app.json`: homepage and support URLs, 6 local screenshots and the 1.0.2 changelog. Synced to Anna on 3 Dec 2026.
* `anna-app/screenshots/06-…`, `07-…`: new real screenshots.
* `requirements.txt`: patched versions; pip-audit is clean.
* `main.py`:
  * the Starlette 1.x template call;
  * `lifespan` instead of the deprecated startup event.
* `config.py`: `debug` defaults to `False`.
* `pytest.ini`, `tests/test_pages.py`: page tests and the debug-default test. 42 backend tests in total.
* `.gitignore`: SQLite side files. Generated files were removed from the index.
* Docs:
  * README;
  * the integration guide;
  * `.env.example` warnings;
  * the old test report is marked superseded;
  * `PRIVACY.md` (published);
  * this report, the QA report and the Founding Builder readiness report.
