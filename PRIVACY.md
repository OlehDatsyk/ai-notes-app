# AI Notes for Anna: Privacy Policy

Last updated: 3 December 2026

This policy covers **AI Notes**, the app published in the Anna App Store
(app slug `ai-notes`), built from the `anna-app/` folder of
<https://github.com/OlehDatsyk/ai-notes-app>. It does not cover the separate
web version of AI Notes (`main.py`), which is a different deployment.

AI Notes is made by an independent developer (GitHub: OlehDatsyk). It is
not made by Anna. Anna's own privacy policy and terms apply to your Anna
account and to the Anna platform that runs this app.

## What AI Notes stores

* **Your notes**: title, content, folder, tags, status (active or in
  Trash) and timestamps.
* **Version history**: earlier versions of each note, so changes can be
  undone or restored.

These are stored with Anna's per-user app storage (`anna.storage`, scope
`app`). Anna keeps this storage separate for each signed-in user and each
app. AI Notes never sends a user ID with its requests; Anna decides whose
storage is used from your signed-in session. The developer of AI Notes runs
**no server and no database** for this app, and the app has no feature that
lets the developer read your notes.

## What is sent for AI processing

AI runs only when you click **Summarise**, **Suggest organisation**, **Study
materials** or **Translate…**. For that one request, AI Notes sends to
Anna's model service (`anna.llm.complete`):

* the title, content, folder and tags of the notes you selected;
* for organisation suggestions, the names of your existing folders and tags;
* for translation, the language you typed.

Anna routes the request to the AI model selected for your account and bills
it to your own Anna AI quota. The AI result is shown to you first. Nothing
is saved until you confirm.

## What AI Notes does not do

* No advertising, analytics or tracking code, and no cookies set by the app.
* No requests from the app to any server other than Anna.
* No sale or sharing of your notes with anyone.
* No access to your other Anna data, files or accounts.

## Error reports

If the app hits an unexpected error, it may send the error message and a
technical stack trace to Anna through Anna's standard error-reporting
function (`report_error`), so problems can be diagnosed. It does not
deliberately include note content in these reports.

## Keeping and deleting your data

Your notes stay in your Anna app storage until you delete them.
**Move to trash** hides a note and lets you restore it. **Delete forever**
(in Trash) permanently removes the note and all its versions from the app's
storage. What happens to app data when you uninstall the app or close your
Anna account is decided by Anna; see Anna's own policies.

## Children

AI Notes is a general productivity tool and is not directed at children.

## Changes

If this policy changes, the new version will be published at this address
with a new "Last updated" date. The full history of changes is visible in
the GitHub repository.

## Contact

Questions or requests about this policy:
<https://github.com/OlehDatsyk/ai-notes-app/issues> (GitHub issues are
public; do not post personal data or note content there).
