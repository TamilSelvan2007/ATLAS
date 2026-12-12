# ATLAS — Adaptive Toolkit for Learning, Archives & Study (v1.0 Prime)

ECE / SoC learning command centre: Command Centre, Library, Intelligence, Workspace, Moments.
Plain HTML, CSS and JavaScript. No build step.

## 1. Run it locally
Extract the ZIP fully (never open it from inside the archive), then serve the folder:
```
cd ATLAS
python -m http.server 8000      # or VS Code "Live Server"
```
Open http://localhost:8000. Opening `index.html` directly (file://) also works for the learning features, but accounts, cloud sync and auto-update need http(s).

## 2. Make ATLAS update itself (no more ZIP files)
ATLAS is deployed from a Git repository. **Pushing a change = releasing it.** Every device that opens ATLAS gets the new version on its next load, and an open tab shows a "new version ready" banner within ~5 minutes.

One-time setup (about 10 minutes):
1. Create a GitHub repository and push this folder to the `main` branch.
2. GitHub → *Settings → Pages → Build and deployment → Source: GitHub Actions*.
3. The included `.github/workflows/deploy.yml` publishes the site on every push. Your link will be `https://<user>.github.io/<repo>/`. Share that link once, permanently.

Your update routine from then on: edit files → `git add . && git commit -m "…" && git push` → live in about a minute.
Add a line to `notes` in `version.json` and bump `version` to tell users what changed (they see it once, after updating). The `build` stamp is set automatically by the workflow.

How it works: `sw.js` is network-first (so new files always win, with an offline cache fallback), `js/updater.js` polls `version.json`, and the workflow stamps every release. Cloudflare Pages or Netlify work the same way: connect the repo, no build command, publish directory `/`.

Content-only updates (more quiz questions, more library resources) need no code: add entries to `js/question-bank.js` / `js/library.js` and push.

## 3. Accounts and cloud sync (Supabase) — NOT configured yet
Without credentials ATLAS runs in guest mode (everything stays on the device). To enable accounts:
1. Create a Supabase project.
2. SQL Editor → run `supabase/migrations/001_atlas_mark0.sql`, then `002_atlas_birthday_unlocks.sql`.
3. Put the project URL and **anon/publishable** key in `js/supabase-config.js`; push.
4. Supabase → Authentication → URL Configuration: set Site URL to your deployed link and add it to Redirect URLs (needed for email confirmation and password reset).
5. Test: create an account on two browsers and confirm data syncs.

Behaviour: on first sign-in on a device, guest notes/tasks/bookmarks/quiz history/appearance are **merged** with the account (no overwrite, no duplicates; a copy is kept under `atlasGuestBackup`). Afterwards the newest write wins. Signing in as a different user on the same browser clears the previous user's local copy first. Data lives in one row per user in `atlas_user_data`, protected by Row Level Security (`auth.uid() = user_id`).

## 4. AI tutor — PENDING backend
The tutor UI and the `atlas-ai-tutor` Edge Function are in place, but replies only work after you deploy the function and set `AI_PROVIDER_API_KEY` as a Supabase secret (see `supabase/functions/`). Until then the page says so; nothing is simulated. The quiz engine does not use AI: it runs entirely from the curated question bank. AI-generated questions are not built yet.

## 5. Structure
```
index.html library.html intelligence.html workspace.html moments.html
css/   style.css theme.css quiz-engine.css library.css ...
js/    theme.js (palette engine)  quiz-engine.js + question-bank.js  updater.js
       account.js cloud-sync.js progress.js workspace.js library.js moments.js ai-tutor.js
sw.js manifest.webmanifest version.json assets/
supabase/  migrations + edge functions (never deployed with the site)
tests/     e2e.js (Playwright)
```

## 6. Completed vs pending
| Area | Status |
|---|---|
| Five modules, navigation, original look | Done, tested |
| Appearance: 5 presets + custom, live preview, apply/cancel, reset, persistence, contrast guard | Done, tested |
| Intelligence: 80 questions (10 per topic), 5/10-question sessions, adaptive difficulty, hints, explanations, history, mastery and weak topics, review and retry | Done, tested |
| Library: 23 resources, search, category + difficulty filters, prerequisites, bookmarks | Done, tested |
| Workspace: notes create/edit/delete + subject filter, tasks, progress | Done, tested |
| Command Centre / Workspace learning-progress panel | Done, tested |
| Self-updating deployment (service worker, version banner, GitHub Pages workflow) | Built; browser behaviour tested locally; **real deployment not yet done** |
| Account UI: sign up/in/out, password reset, recovery flow, sync merge | Built; tested against a **stub** backend only; needs your Supabase project |
| Cloud RLS isolation | SQL provided; **not tested against a live database** |
| AI tutor | UI + function written; **pending** deployment and key |
| AI-generated quiz questions | Not built |
| Separate relational tables (profiles, notes, tasks...) | Not built; one JSON row per user is used instead |
| Moments birthday experience | Preserved unchanged (IST default); not re-tested in depth |

## 7. Required manual steps
GitHub repo + Pages; Supabase project, SQL, config values and redirect URLs; (optional) Edge Function deploy and AI provider key. Never paste keys into chat or into frontend files.

## 8. Tests
`node tests/e2e.js` (needs Playwright). See `TEST_REPORT.md`.
