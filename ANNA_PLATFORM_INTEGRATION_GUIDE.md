# Anna Platform Integration Guide — AI Notes

This document records what the Anna platform actually requires, where
each fact comes from, and the decisions made for AI Notes. It is based
on:

* the official Developer Hub at <https://anna.partners/developers>
  (all 60 articles, read on 2 December 2026, article dates up to
  2026-11-27);
* the official CLI **`@anna-ai/cli` 0.1.71** from npm (its `--help`
  output, the `minimal` template it scaffolds, and its listing-metadata
  code);
* the local machine.

No SDK method, endpoint or manifest field below was invented. Where the
docs leave something open, it says so.

---

## 1. Terminology (official)

| Term | Meaning |
|---|---|
| **Executa** | One capability the Anna agent can call. Two flavours: a **Tool** (a process speaking JSON-RPC over stdin/stdout: `describe` + `invoke`) or a **Skill** (a `SKILL.md` recipe). "Tool Executa" is the official name for what the brief called "Tool Executa / Executas". |
| **Anna App** | A curated bundle published to the App Store: optional Executas + prompt directives + listing metadata + an optional **UI bundle**. The user `#mentions` it in chat or opens its window. |
| **App UI / UI Runtime** | `schema ≥ 2` manifests add a `ui` section. Anna renders the uploaded static SPA in a **sandboxed iframe window** on the dashboard. |
| **Host API** | The RPC namespaces the iframe can call through the SDK: `window`, `storage`, `llm`, `agent`, `tools`, `image`, `upload`, … |
| **APS** | Anna Persistent Storage: per-user durable key/value + object store. |
| **CU quota** | The user's unified Anna usage quota. `llm.*` calls are billed against it. |

## 2. What was found on this machine

| Check | Result |
|---|---|
| Anna desktop application | **Found and running**: `Anna 1.1.0-beta.58`, a portable build extracted from `Downloads\Anna-1.1.0-beta.58-windows-x86_64.zip` and started from `Downloads\Anna-1.1.0-beta.58-windows-x86_64\Anna\Anna.exe` (no installer, so no Start-menu/registry entry). Its workspace is `C:\Users\rader\anna-workspace`. The package contents (`src/executa/runtime`, `nats_command_service`, `nexus_llm_client`, Playwright, chat-channel bots) show it is the **Anna Agent**: the local runtime that runs Executas and host-kit tools for your account. It contains **no** App UI development tools: no SDK, CLI or simulator. AI Notes has no Executa, so its window works without the agent; for development, the official route is the `anna-app` CLI (see §8). Tip: move the extracted `Anna` folder out of `Downloads` to somewhere permanent, such as `C:\Users\rader\Apps\Anna`. |
| Node.js | v24.20.0 (docs require 22+) ✅ |
| `uv` (Astral) | Not installed → installed `uv 0.13.12` with `python -m pip install --user uv` ✅ |
| `anna-app` CLI | Not installed → installed `@anna-ai/cli@0.1.71` with `npm i -g @anna-ai/cli` ✅ |
| `anna-app doctor` | `all required checks passed` (runtime `anna-app-runtime-local@0.2.0a41` is fetched by `uvx` on the first `anna-app dev`) |

There is **no** separate SDK package to install for the UI. The SDK is a
single ES module that Anna serves at
`/static/anna-apps/_sdk/latest/index.js`; the local harness serves the
same path.

## 3. App lifecycle (official)

```
DRAFT ──submit──▶ PENDING_REVIEW ──admin approve──▶ APPROVED ──publish version──▶ PUBLISHED
  ▲                      │                                                        │
  └──── REJECTED ◀───────┘                                                  ARCHIVED
```

* Creating/editing apps needs the **Verified Developer** flag (self-service
  on `/developer`; the owner reports it is active, handle `remixfox`).
* Versions are immutable SemVer snapshots (`X.Y.Z[-pre]`, strictly
  increasing, no `+build`). A UI version is bound 1:1 to an immutable
  bundle that must reach `bundle_ready` before it can be opened or
  published.
* There is a mutable **working draft** (`0.0.0-draft`) for testing inside
  Anna before cutting a version (`anna-app apps push`).
* Review targets one pinned version; there is no SLA and no email.
* Fair-use limits: 10 app creations/day, 5 review submissions/day.

## 4. Manifest (what AI Notes ships)

`anna-app/manifest.json`, validated by `anna-app validate --strict`:

```json
{
  "schema": 4,
  "required_executas": [],
  "system_prompt_addendum": "…when to open the AI Notes window…",
  "tags": ["notes", "productivity", "summaries", "organisation"],
  "ui": {
    "bundle": { "format": "static-spa", "entry": "index.html", "external_origins": [] },
    "views": [{ "name": "main", "title": "AI Notes", "default": true,
                "min_size": {"w": 360, "h": 480}, "default_size": {"w": 1040, "h": 680},
                "max_size": {"w": 1920, "h": 1200}, "single_instance": true,
                "icon": "icon.svg" }],
    "csp_overrides": {}
  },
  "dev": { "…": "local harness only — stripped by the CLI before upload" }
}
```

Key rules from the docs that shaped it:

* `extra="forbid"`: unknown fields are rejected. `permissions` and
  `host_capabilities` are retired in schema 4.
* **Installing the app is the consent.** `llm.*`, `storage.*` (own `app`
  scope), `window.*` need **no** declaration. Only five things are
  declared (third-party `credentials`, public `share`, durable
  `conversation`, local-device `agent.tools`, cross-app `storage.scopes`).
  AI Notes declares none of them, so its Store page shows no extra
  capability warnings.
* `required_executas: []` (bundle-only app, no Executa). The docs do not
  say this directly: the bundling page's older checklist (schema 1) asks for
  at least one entry, and the Console's Executas tab shows "At least one
  required Executa is needed before publishing." In practice, the manifest
  validates (`anna-app validate --strict` and Console **Validate** both return
  valid), the submit-review precheck accepted version 1.0.0, and Anna staff
  confirmed on the forum (topic 351, 28 Sep 2026) that bundle-only apps whose
  core task calls `llm.complete` can count as Qualified App Runs. Whether
  **Publish** accepts zero Executas can only be confirmed after approval.
* View sizes: `min_size.h ≤ 600`, `min_size.w ≤ 1024` recommended.
* `external_origins: []` — the bundle makes no network calls outside Anna.
* `ui.form_factors` is omitted, so it defaults to `["desktop"]`. The layout
  already works at 360 px wide (tested), but declaring `"mobile"` makes the
  mobile checklist a hard review requirement, so it is left for a later
  version after a walkthrough in the Anna mobile shell.

## 5. Executas — decision: none

The docs' decision rule (*Host API vs Executa*): default to the Host API;
use an Executa only for heavy CPU work, long-lived state, capabilities
the platform does not abstract, developer-owned secrets, or tools the
agent should orchestrate. Its anti-pattern list names "Executa `import
openai` calling OpenAI directly" and "Executa writing user data to a local
JSON file".

AI Notes needs an LLM, per-user storage and a UI, which the Host API
covers. So **the Executas tab stays empty on purpose**. Building a Tool
Executa that wraps the Render API would add a local process on the user's
machine, would need the developer's OpenAI key, and still could not
verify the user (see §7). If a future feature needs one (for example
bulk import of files from disk), the scaffolding command is `anna-app
executa`, and the protocol is in *Protocol Specification* /
*Quickstart — Python*.

## 6. UI Runtime (how the bundle works)

1. Anna's assistant (or the user, from the App Deck) opens the `main`
   view. Anna loads `/anna-apps/ai-notes/<version>/index.html?wid=…&t=…`
   in `<iframe sandbox>`.
2. `bundle/app.js` imports the SDK and calls
   `AnnaAppRuntime.connect()`, which performs the `window.hello`
   handshake and starts the heartbeat.
3. All later calls go `postMessage → Host Bridge →
   /api/v1/anna-apps/runtime/rpc`. Each returns `{ok, result}` or
   `{ok:false, error:{code,message}}`.

Methods used by AI Notes (all ✅ implemented per the Host API table):

| Call | Purpose |
|---|---|
| `anna.storage.list({prefix, cursor, limit})` | Enumerate notes / history keys |
| `anna.storage.get({key})` / `set({key, value})` / `delete({key})` | Read/write one note or one history snapshot |
| `anna.llm.complete({messages, maxTokens})` | Summaries, organisation suggestions, study materials and translations |
| `anna.window.set_title({title})` | Window title |
| `anna.theme`, `anna.onThemeChange(cb)` | Follow Anna's light/dark theme (SDK ≥ 0.24) |

LLM limits and errors (host-api-llm docs, checked 3 Dec 2026):

* The docs give a default per-call output cap of **4096 tokens**
  (`quota_caps.max_tokens_per_call`); larger `maxTokens` values are clamped
  silently, and the quota pre-check reserves the full `maxTokens`. AI Notes
  asks for at most 4096 (summary 1500, organisation 2000, study 2500,
  translation 4096) and limits a translation request to 6,000 characters so
  the answer fits.
* Hosted errors arrive with upper-case codes: `APP_QUOTA_EXCEEDED`,
  `APP_NOT_GRANTED`, `APP_PROVIDER_ERROR`, `APP_INVALID_REQUEST`. The local
  harness and SDK use lower-case codes (`quota_exceeded`, `rate_limited`,
  `invalid_token`, …). `ai.js` `mapHostError` maps both to plain messages.
* `stopReason: "maxTokens"` means the answer was cut off; AI Notes then
  refuses to show a partial result and asks for fewer notes.

Constraints respected:

* **CSP**: `default-src 'none'`, `script-src 'self' <sdk-origin>`,
  `connect-src 'self'`. So: no inline `<script>`, no CDN fonts, no
  external fetch. Everything ships in the bundle; fonts fall back to
  system stacks.
* **No `localStorage`** reliance: persistent state lives in APS.
* **APS limits**: one KV value ≈ 64 KB (advisory), so each note and each
  history snapshot is its own key; note content is capped at 30 000
  characters and the serialised size is checked before writing.
* In the local harness `storage.*` writes to the window's 256 KB
  `runtime_state`. In production the same calls hit APS
  (`scope='app'`, `owner_id=app_id`) and are durable across windows and
  devices.
* `llm.complete` output cap is 8 192 tokens; AI Notes asks for ≤ 2 048.
  Message roles shown in the docs are `user`/`assistant`, so the
  instruction prompt is sent inside the user message (no undocumented
  `system` role is used).

## 7. Authentication and user identity

What Anna documents:

* The iframe gets a short-lived JWT bound to
  `(window_uuid, user_id, app_id, version_id)`, TTL 120 s, audience
  `anna-app-window`. The SDK refreshes it on `auth.refresh`.
* Every RPC is authenticated by Anna's dispatcher (`decode_window_token`)
  before it runs. `storage` and `llm` are scoped to that user.
* APS `app` scope: "shared across the same app **for one user**".

What Anna does **not** document: any way for a **third-party server** to
verify an Anna user (no public JWKS, token-introspection endpoint or
OAuth "Sign in with Anna" for external backends). The window token is
meant for Anna's own dispatcher.

Decision (security-first, per the brief):

* AI Notes never handles user IDs or passwords. There is no user-mapping
  table, because Anna's storage is already per-user.
* The Render backend is **not** called from Anna: it has no accounts, and
  without verifiable identity every Anna user would share one note pool.
* **Open item for the future:** if Anna publishes an identity-verification
  mechanism for external backends, a sync feature could map
  `Anna user → web-app user`. Until then, the two stores stay separate.

## 8. Local development workflow (official)

| Step | Command |
|---|---|
| Scaffold (already done for this repo) | `anna-app init <dir> --slug <slug>` |
| Static checks | `anna-app validate` / `anna-app validate --strict` |
| Local harness, offline AI | `anna-app dev --mock-llm fixtures/llm-mock-summary.jsonl` (or `llm-mock-organise.jsonl`, `llm-mock-study.jsonl`, `llm-mock-translate.jsonl`). CLI 0.1.71 matches `contentIncludes` against `String(args.messages)`, which is `[object Object]` for a message array, so one fixture file can only serve one canned answer: keep one file per AI action |
| Local harness, AI disabled (error-state testing) | `anna-app dev --no-llm` (`anna.llm.complete` fails with `llm_disabled`) |
| Local harness, real AI on your own quota | `anna-app login --host https://anna.partners` once, then `anna-app dev --slug ai-notes` with no `--mock-llm` / `--no-llm` flag (without `--slug` the CLI registers the dev app under the folder name). `--llm-account <host>` picks a saved account when you have several; `--llm-app-slug` overrides the slug used to register the dev app on the platform |
| Real APS in local dev | `anna-app dev --slug ai-notes --storage aps` (needs login) |
| Bundle unit tests | `vitest` + `mountBundle` from `@anna-ai/cli/test` |

The harness serves a mock dashboard at `http://localhost:5180/` and runs
the **same dispatcher as production** (in-memory window store, no
Postgres/NATS). The desktop Anna app is not involved.

Step-by-step instructions: [ANNA_DEVELOPMENT_SETUP.md](ANNA_DEVELOPMENT_SETUP.md).

## 9. Publishing (official CLI path)

| Step | Command / Console |
|---|---|
| Log in (device flow, approve in browser) | `anna-app login --host https://anna.partners` |
| Create/update the working draft + upload bundle | `anna-app apps push` |
| Sync listing (name, tagline, description, category, logo, URLs) from `app.json` | `anna-app apps sync-meta` |
| Cut an immutable version | `anna-app apps cut 1.0.0` (or `apps publish` = push + cut) |
| Submit for review | `anna-app apps submit-review` or Console → Versions → *Submit for review* |
| Go live after approval | `anna-app apps release 1.0.0` or Console → Versions → *Publish* |

`app.json` keys read by the CLI (from its source): `slug`, `name`,
`version`, `category`, `tagline`, `description`, `changelog`,
`logo_file` / `logo_url`, `cover_url`, `screenshots[]`, `homepage_url`,
`support_url`, `privacy_url`. Listing limits: name ≤ 120, tagline ≤ 160,
description ≤ 20 000, URLs ≤ 500, ≤ 6 screenshots; slug immutable after
creation.

## 10. Founding Builder Program fit

The program counts real signed-in Anna users who use an AI feature that
consumes Anna AI quota, complete the primary task, and get a meaningful
result. In AI Notes:

* **AI on Anna quota:** every summary, organisation, study-materials or
  translation run is one
  `anna.llm.complete` call on the user's quota.
* **Primary task completed:** the workflow ends with the user approving
  and saving (a new summary, study or translated note, accepted
  title/folder/tag changes, or a translation that replaces the original).
* **No artificial usage:** one AI call per explicit click. Results are
  cached for an unchanged selection, so re-opening the review does not
  call the model again. There are no background or automatic calls.

Qualification is decided by Anna; nothing in the app can or should
guarantee it.
