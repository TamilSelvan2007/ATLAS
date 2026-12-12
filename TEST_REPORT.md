# ATLAS v1.0 — Test Report

Automated end-to-end run (Playwright, headless Chromium): **77/77 checks passed** on 12 Dec 2026.

## What was tested
- All 5 pages on desktop (1280px) and mobile (390px): load with no console or network errors, no horizontal overflow
- Navigation from the Command Centre and every top-nav link
- Appearance: presets, coordinated palette, live custom preview, apply vs cancel, persistence, contrast, reset
- Quiz engine: bank integrity, 5- and 10-question sessions, scoring, explanations, adaptive difficulty, hints, no repeats, review, retry-missed, history persistence, progress panel
- Workspace: note create/edit/delete, task create/complete/delete, persistence
- Library: filters, difficulty + prerequisites, search, bookmark persistence
- Accounts and sync **against a stubbed Supabase client**: guest-to-account merge, second-device merge without duplicates, appearance sync, user-to-user local isolation, password-reset request, bad-credential error
- Self-update: service worker registration, manifest and icons, new-version banner after a simulated deploy, post-update notice, offline reopening of a visited page

## Not tested (be aware)
- A real Supabase project: RLS policies, real email confirmation and password-reset emails, real network sync
- A real GitHub Pages deployment of the workflow
- The AI tutor against a real model (not configured)
- Real phones/tablets and Safari/Firefox (only Chromium emulation)
- Library external links were not link-checked (the build sandbox had no general internet access); Google Fonts were stubbed out for the same reason
- Visual sign-off beyond the home page (home confirmed dark navy in screenshots; other pages not individually inspected).

## Bugs found and fixed during testing
- Library cards overflowed the screen on phones by ~10px (present in the original build)
- v1.0.1: a theme rule inherited from Mark 0.2 turned the ambient glows into solid cyan discs and replaced the navy page background; removed. Screenshots now show the original dark look.

## Results
| Check | Result |
|---|---|
| [desktop] index.html loads without console/network errors | PASS |
| [desktop] index.html has no horizontal overflow | PASS |
| [desktop] library.html loads without console/network errors | PASS |
| [desktop] library.html has no horizontal overflow | PASS |
| [desktop] intelligence.html loads without console/network errors | PASS |
| [desktop] intelligence.html has no horizontal overflow | PASS |
| [desktop] workspace.html loads without console/network errors | PASS |
| [desktop] workspace.html has no horizontal overflow | PASS |
| [desktop] moments.html loads without console/network errors | PASS |
| [desktop] moments.html has no horizontal overflow | PASS |
| [mobile] index.html loads without console/network errors | PASS |
| [mobile] index.html has no horizontal overflow | PASS |
| [mobile] library.html loads without console/network errors | PASS |
| [mobile] library.html has no horizontal overflow | PASS |
| [mobile] intelligence.html loads without console/network errors | PASS |
| [mobile] intelligence.html has no horizontal overflow | PASS |
| [mobile] workspace.html loads without console/network errors | PASS |
| [mobile] workspace.html has no horizontal overflow | PASS |
| [mobile] moments.html loads without console/network errors | PASS |
| [mobile] moments.html has no horizontal overflow | PASS |
| nav: Command Centre card → library.html | PASS |
| nav: Command Centre card → intelligence.html | PASS |
| nav: Command Centre card → workspace.html | PASS |
| nav: Command Centre card → moments.html | PASS |
| nav: library.html top-nav links valid | PASS |
| nav: intelligence.html top-nav links valid | PASS |
| nav: workspace.html top-nav links valid | PASS |
| nav: moments.html top-nav links valid | PASS |
| theme: green preset changes palette instantly (no reload) | PASS |
| theme: coordinated palette generated (accent, secondary, glow, border, hover, tint) | PASS |
| theme: preset persists after reload | PASS |
| theme: custom colour previews live | PASS |
| theme: unsaved preview is NOT persisted | PASS |
| theme: applied custom colour persists | PASS |
| theme: custom accent keeps ≥ 7:1 contrast on navy | PASS |
| theme: reset restores default blue | PASS |
| quiz: question bank loaded (80) | PASS |
| quiz: bank integrity (unique ids, valid answers, explanations) | PASS |
| quiz: setup shows selected topic | PASS |
| quiz: immediate feedback + explanation | PASS |
| quiz: adaptive — starts Foundation and rises after correct answers | PASS |
| quiz: 5-question session scored 3/5 | PASS |
| quiz: review lists the 2 missed questions | PASS |
| quiz: session saved to history | PASS |
| quiz: retry-missed starts a 2-question session | PASS |
| quiz: retry session completes 2/2 | PASS |
| quiz: dashboard shows progress after sessions | PASS |
| quiz: hint removes one wrong option | PASS |
| quiz: 10-question mixed session has no repeats | PASS |
| quiz: 10-question session scored 5/10 | PASS |
| quiz: history persists after reload | PASS |
| quiz: weak-topic analysis rendered | PASS |
| home: learning progress panel reflects quiz history | PASS |
| workspace: note created | PASS |
| workspace: note edited | PASS |
| workspace: task created and completed | PASS |
| workspace: data persists after reload | PASS |
| workspace: note and task deleted | PASS |
| library: 23 resources listed | PASS |
| library: difficulty filter works, prerequisites shown | PASS |
| library: search filters | PASS |
| library: bookmark persists after reload | PASS |
| sync: guest note uploaded to account on first sign-in | PASS |
| sync: guest backup kept | PASS |
| sync: second device merges guest + cloud (no overwrite, no duplicates) | PASS |
| sync: cloud now holds both notes | PASS |
| sync: no duplicate on repeat sign-in/reload | PASS |
| sync: appearance pushed to account | PASS |
| isolation: user B does not receive user A's local notes | PASS |
| isolation: user A's notes not written into user B's cloud row | PASS |
| account: password reset email requested with redirect | PASS |
| account: bad credentials show an error (no fake login) | PASS |
| update: service worker registered | PASS |
| update: manifest + icons served | PASS |
| update: open page shows "new version ready" banner after a deploy | PASS |
| update: after reload the user is told what changed | PASS |
| update: previously visited page opens offline from cache | PASS |
