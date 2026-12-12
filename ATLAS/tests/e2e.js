// ATLAS end-to-end tests (Playwright). Run: node e2e.js  (serves ../ATLAS on :8765)
const { chromium } = require('' + (process.env.PLAYWRIGHT_PATH || '/opt/npm-tools/node_modules/playwright') + '');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = process.env.ATLAS_ROOT || path.resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(8765);
const BASE = 'http://localhost:8765/';
const results = []; const ok = (n, c, extra) => { results.push([n, !!c, extra || '']); console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + (extra || ''))); };

const STUB = `window.supabase={createClient:()=>{let session=null;const K='__stub_session';try{session=JSON.parse(localStorage.getItem(K))}catch(e){}
const ls=[];const emit=ev=>ls.forEach(f=>f(ev,session));const users={'a@x.com':{id:'u-a',pw:'pw123456'},'b@x.com':{id:'u-b',pw:'pw123456'}};
return{auth:{getUser:async()=>({data:{user:session?session.user:null}}),onAuthStateChange:f=>{ls.push(f);return{data:{subscription:{unsubscribe(){}}}}},
signInWithPassword:async({email,password})=>{const u=users[email];if(!u||u.pw!==password)return{data:{},error:{message:'Invalid login credentials'}};session={user:{id:u.id,email}};localStorage.setItem(K,JSON.stringify(session));setTimeout(()=>emit('SIGNED_IN'),0);return{data:{user:session.user,session},error:null}},
signUp:async()=>({data:{session:null},error:null}),resetPasswordForEmail:async(email,o)=>{localStorage.setItem('__reset',JSON.stringify({email,o}));return{error:null}},
updateUser:async x=>{localStorage.setItem('__upd',JSON.stringify(x));return{error:null}},signOut:async()=>{session=null;localStorage.removeItem(K);emit('SIGNED_OUT');return{error:null}}},
from:()=>({select:()=>({eq:(c,v)=>({maybeSingle:async()=>({data:await window.__dbGet(v),error:null})})}),upsert:async row=>{await window.__dbSet(row.user_id,row);return{error:null}}}),
functions:{invoke:async()=>({data:{reply:'stub'},error:null})}}}};`;
const CLOUD = new Map();
async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.exposeFunction('__dbGet', async id => CLOUD.get(id) || null);
  await ctx.exposeFunction('__dbSet', async (id, row) => { CLOUD.set(id, row); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ contentType: 'text/css', body: '' }));
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: opts.noStub ? '' : STUB }));
  await ctx.route('**/js/supabase-config.js', r => r.fulfill({ contentType: 'text/javascript', body: opts.noStub ? 'window.ATLAS_SUPABASE={url:"",anonKey:""};' : 'window.ATLAS_SUPABASE={url:"https://stub.supabase.co",anonKey:"anon"};' }));
  return ctx;
}
const watch = (page, bag) => { page.on('console', m => { if (m.type() === 'error') bag.push('console: ' + m.text()); }); page.on('pageerror', e => bag.push('pageerror: ' + e.message)); page.on('requestfailed', r => bag.push('requestfailed: ' + r.url())); page.on('response', r => { if (r.status() >= 400) bag.push(r.status() + ' ' + r.url()); }); };
const PAGES = ['index.html', 'library.html', 'intelligence.html', 'workspace.html', 'moments.html'];

(async () => {
  const browser = await chromium.launch();
  // ---------- 1. pages load clean (guest mode: no backend configured) ----------
  for (const [label, vp] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 780 }]]) {
    const ctx = await newCtx(browser, { viewport: vp, noStub: true }); const page = await ctx.newPage();
    for (const p of PAGES) {
      const errs = []; watch(page, errs); await page.goto(BASE + p); await page.waitForTimeout(500);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok(`[${label}] ${p} loads without console/network errors`, errs.length === 0, errs.join(' | '));
      ok(`[${label}] ${p} has no horizontal overflow`, over <= 1, 'overflow ' + over + 'px');
      page.removeAllListeners();
    }
    await ctx.close();
  }
  // ---------- 2. navigation ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); await page.goto(BASE + 'index.html');
    for (const [m, file] of [['library', 'library.html'], ['intelligence', 'intelligence.html'], ['workspace', 'workspace.html'], ['moments', 'moments.html']]) {
      await page.goto(BASE + 'index.html'); await page.click(`.module-card[data-module="${m}"]`); await page.waitForURL('**/' + file, { timeout: 4000 }).catch(() => {});
      ok(`nav: Command Centre card → ${file}`, page.url().endsWith(file), page.url());
    }
    for (const p of PAGES.slice(1)) { await page.goto(BASE + p); const links = await page.$$eval('.top-nav a', a => a.map(x => x.getAttribute('href'))); const bad = links.filter(h => !/^(index|library|intelligence|workspace|moments)\.html|^#/.test(h)); ok(`nav: ${p} top-nav links valid`, bad.length === 0, bad.join()); }
    await ctx.close(); }
  // ---------- 3. theme ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); await page.goto(BASE + 'index.html');
    const rgb = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--atlas-rgb').trim());
    const base = await rgb(); await page.click('.atlas-settings-launch'); await page.click('[data-theme="green"]'); const g = await rgb();
    ok('theme: green preset changes palette instantly (no reload)', g !== base, base + ' -> ' + g);
    const vars = await page.evaluate(() => ['--atlas-accent', '--atlas-accent-2', '--atlas-glow', '--atlas-border', '--atlas-hover', '--atlas-tint'].map(v => getComputedStyle(document.documentElement).getPropertyValue(v).trim()));
    ok('theme: coordinated palette generated (accent, secondary, glow, border, hover, tint)', vars.every(Boolean) && new Set(vars).size === vars.length, vars.join(' '));
    await page.reload(); ok('theme: preset persists after reload', (await rgb()) === g);
    await page.click('.atlas-settings-launch'); await page.$eval('#atlasColorPicker', e => { e.value = '#ff00aa'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const prev = await rgb(); ok('theme: custom colour previews live', prev !== g);
    await page.reload(); ok('theme: unsaved preview is NOT persisted', (await rgb()) === g);
    await page.click('.atlas-settings-launch'); await page.$eval('#atlasColorPicker', e => { e.value = '#ff00aa'; e.dispatchEvent(new Event('input', { bubbles: true })); }); await page.click('[data-act="apply"]');
    const applied = await rgb(); await page.reload(); ok('theme: applied custom colour persists', (await rgb()) === applied && applied !== g);
    const acc = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--atlas-accent').trim());
    const L = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); };
    const lum = h => { const [r, g, b] = L(h); return .2126 * r + .7152 * g + .0722 * b }; const cr = (lum(acc) + .05) / (lum('#06111f') + .05);
    ok('theme: custom accent keeps ≥ 7:1 contrast on navy', cr >= 7, acc + ' ' + cr.toFixed(1));
    await page.click('.atlas-settings-launch'); await page.click('[data-act="reset"]'); ok('theme: reset restores default blue', (await rgb()) === '85,223,245');
    await ctx.close(); }
  // ---------- 4. quiz engine ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); await page.goto(BASE + 'intelligence.html');
    const N = await page.evaluate(() => window.ATLAS_QUESTIONS.length); ok('quiz: question bank loaded (80)', N === 80, N);
    const integrity = await page.evaluate(() => { const ids = new Set(); let bad = 0; ATLAS_QUESTIONS.forEach(q => { if (ids.has(q.id)) bad++; ids.add(q.id); if (!(q.a >= 0 && q.a < q.o.length) || new Set(q.o).size !== q.o.length || !q.e) bad++; }); return bad; }); ok('quiz: bank integrity (unique ids, valid answers, explanations)', integrity === 0);
    const answerCurrent = async correct => {
      const qt = await page.textContent('.qe-question'); const q = await page.evaluate(t => ATLAS_QUESTIONS.find(x => x.q === t), qt);
      const want = correct ? q.o[q.a] : q.o.find((_, i) => i !== q.a); const btns = await page.$$('.quiz-options button');
      for (const b of btns) { const tx = (await b.textContent()).replace(/^[A-Z]\.\s/, ''); if (tx === want) { await b.click(); break; } }
      return q; };
    await page.click('[data-concept="cpu"]'); ok('quiz: setup shows selected topic', (await page.textContent('.qe-topic')).includes('CPU'));
    await page.click('text=5 questions'); await page.click('#adaptivePractice .qe-primary'); const diffs = [];
    for (let i = 0; i < 5; i++) { diffs.push((await page.textContent('.quiz-difficulty')).trim()); const q = await answerCurrent(i < 3); const fb = await page.textContent('.quiz-feedback'); if (i === 0) ok('quiz: immediate feedback + explanation', fb.startsWith('Correct.') && fb.includes(q.e.slice(0, 20))); await page.click('.quiz-next'); }
    ok('quiz: adaptive — starts Foundation and rises after correct answers', diffs[0].includes('FOUNDATION') && !diffs[1].includes('FOUNDATION'), diffs.join(' > '));
    ok('quiz: 5-question session scored 3/5', (await page.textContent('.qe-score')).trim() === '3 / 5');
    ok('quiz: review lists the 2 missed questions', (await page.$$('.qe-miss')).length === 2);
    const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('atlasQuizHistory'))); ok('quiz: session saved to history', hist.length === 1 && hist[0].score === 3 && hist[0].total === 5 && hist[0].answers.length === 5);
    await page.click('text=RETRY MISSED'); ok('quiz: retry-missed starts a 2-question session', (await page.textContent('.qe-top')).includes('1 / 2'));
    await answerCurrent(true); await page.click('.quiz-next'); await answerCurrent(true); await page.click('.quiz-next');
    ok('quiz: retry session completes 2/2', (await page.textContent('.qe-score')).trim() === '2 / 2');
    await page.click('#adaptivePractice >> text=NEW SESSION'); ok('quiz: dashboard shows progress after sessions', (await page.textContent('.qe-stats')).includes('SESSIONS'));
    await page.click('text=10 questions'); await page.click('text=Mix all concepts'); await page.click('#adaptivePractice .qe-primary'); const seen = new Set(); let tenOk = true;
    for (let i = 0; i < 10; i++) { const t = await page.textContent('.qe-question'); if (seen.has(t)) tenOk = false; seen.add(t); if (i === 0) { const before = (await page.$$('.quiz-options button:not([disabled])')).length; await page.click('text=HINT'); const after = (await page.$$('.quiz-options button:not([disabled])')).length; ok('quiz: hint removes one wrong option', before - after === 1, before + '→' + after); } await answerCurrent(i % 2 === 0); await page.click('.quiz-next'); }
    ok('quiz: 10-question mixed session has no repeats', tenOk && seen.size === 10); ok('quiz: 10-question session scored 5/10', (await page.textContent('.qe-score')).trim() === '5 / 10');
    await page.reload(); ok('quiz: history persists after reload', (await page.evaluate(() => JSON.parse(localStorage.getItem('atlasQuizHistory')).length)) === 3);
    ok('quiz: weak-topic analysis rendered', (await page.textContent('#adaptivePractice')).includes('Weak topics') || (await page.textContent('#adaptivePractice')).includes('No weak topics'));
    await page.goto(BASE + 'index.html'); ok('home: learning progress panel reflects quiz history', (await page.textContent('.atlas-progress-panel')).includes('QUIZ SESSIONS') && /LAST SESSION/.test(await page.textContent('.atlas-progress-panel')));
    await ctx.close(); }
  // ---------- 5. workspace ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); await page.goto(BASE + 'workspace.html');
    await page.fill('#noteTitle', 'AXI notes'); await page.fill('#noteSubject', 'SoC'); await page.fill('#noteBody', 'valid/ready handshake'); await page.click('#noteForm [type=submit]');
    ok('workspace: note created', (await page.textContent('#notesList')).includes('AXI notes'));
    await page.click('[data-edit-note]'); await page.fill('#noteBody', 'valid/ready handshake EDITED'); await page.click('#noteForm [type=submit]');
    ok('workspace: note edited', (await page.textContent('#notesList')).includes('EDITED') && (await page.$$('.note-item')).length === 1);
    await page.fill('#taskInput', 'Finish HDLBits'); await page.click('#taskForm [type=submit]'); await page.check('[data-toggle-task]');
    ok('workspace: task created and completed', (await page.textContent('#tasksDone')).trim() === '01');
    await page.reload(); ok('workspace: data persists after reload', (await page.textContent('#notesList')).includes('EDITED') && (await page.textContent('#tasksList')).includes('Finish HDLBits'));
    await page.click('[data-delete-note]'); await page.click('[data-delete-task]'); ok('workspace: note and task deleted', (await page.$$('.note-item')).length === 0 && (await page.$$('.task-item')).length === 0);
    await ctx.close(); }
  // ---------- 6. library ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); await page.goto(BASE + 'library.html');
    ok('library: 23 resources listed', (await page.$$('.library-card')).length === 23, (await page.$$('.library-card')).length);
    await page.selectOption('#levelFilter', 'Advanced'); const adv = await page.$$eval('.library-meta', e => e.map(x => x.textContent)); ok('library: difficulty filter works, prerequisites shown', adv.length > 0 && adv.every(t => t.includes('ADVANCED') && t.includes('Prerequisites')), adv.length);
    await page.selectOption('#levelFilter', 'all'); await page.fill('#librarySearch', 'verilog'); ok('library: search filters', (await page.$$('.library-card')).length > 0 && (await page.$$('.library-card')).length < 23);
    await page.fill('#librarySearch', ''); await page.click('[data-save]'); await page.reload(); ok('library: bookmark persists after reload', (await page.$$('.save-resource.saved')).length === 1);
    await ctx.close(); }
  // ---------- 7. accounts + sync (stubbed Supabase; client logic only) ----------
  { const A = await newCtx(browser), B = await newCtx(browser); const a = await A.newPage(), b = await B.newPage();
    const signIn = async (pg, email) => { await pg.click('#atlasAccountTrigger'); await pg.fill('#atlasEmail', email); await pg.fill('#atlasPassword', 'pw123456'); await pg.click('#atlasSignIn'); await pg.waitForTimeout(1500); await pg.waitForLoadState('load'); await pg.waitForTimeout(500); };
    await a.goto(BASE + 'workspace.html'); await a.evaluate(() => localStorage.setItem('atlas-workspace-notes-v1', JSON.stringify([{ id: 'n1', title: 'Guest note A', subject: 'X', body: 'a', createdAt: '2026-01-01T00:00:00Z' }])));
    await a.reload(); await signIn(a, 'a@x.com');
    ok('sync: guest note uploaded to account on first sign-in', JSON.parse(CLOUD.get('u-a')?.payload?.['atlas-workspace-notes-v1'] || '[]').some(n => n.id === 'n1'));
    ok('sync: guest backup kept', await a.evaluate(() => !!localStorage.getItem('atlasGuestBackup')));
    await b.goto(BASE + 'workspace.html'); await b.evaluate(() => localStorage.setItem('atlas-workspace-notes-v1', JSON.stringify([{ id: 'n2', title: 'Guest note B', subject: 'Y', body: 'b', createdAt: '2026-02-01T00:00:00Z' }]))); await b.reload(); await signIn(b, 'a@x.com');
    const merged = await b.evaluate(() => JSON.parse(localStorage.getItem('atlas-workspace-notes-v1')).map(n => n.id).sort()); ok('sync: second device merges guest + cloud (no overwrite, no duplicates)', JSON.stringify(merged) === '["n1","n2"]', merged.join());
    ok('sync: cloud now holds both notes', JSON.parse(CLOUD.get('u-a').payload['atlas-workspace-notes-v1']).length === 2);
    await b.reload(); await b.waitForTimeout(800); ok('sync: no duplicate on repeat sign-in/reload', (await b.evaluate(() => JSON.parse(localStorage.getItem('atlas-workspace-notes-v1')).length)) === 2);
    // theme travels with the account
    await a.goto(BASE + 'index.html'); await a.click('.atlas-settings-launch'); await a.click('[data-theme="purple"]'); await a.waitForTimeout(1500);
    ok('sync: appearance pushed to account', (CLOUD.get('u-a').payload.atlasAppearance || '').includes('purple'));
    // isolation: different user on the same browser must not inherit or leak
    await a.click('#atlasAccountTrigger'); await a.click('#atlasSignOut'); await a.waitForTimeout(300); await a.keyboard.press('Escape');
    await a.goto(BASE + 'workspace.html'); await signIn(a, 'b@x.com');
    const bNotes = await a.evaluate(() => localStorage.getItem('atlas-workspace-notes-v1')); ok("isolation: user B does not receive user A's local notes", !bNotes || !bNotes.includes('n1'), bNotes);
    ok("isolation: user A's notes not written into user B's cloud row", !JSON.stringify(CLOUD.get('u-b') || {}).includes('Guest note'));
    // password reset
    await a.click('#atlasSignOut'); await a.waitForTimeout(200);
    await a.fill('#atlasEmail', 'a@x.com'); await a.click('#atlasForgot'); await a.waitForTimeout(300);
    const reset = await a.evaluate(() => JSON.parse(localStorage.getItem('__reset') || 'null')); ok('account: password reset email requested with redirect', reset && reset.email === 'a@x.com' && /index\.html$/.test(reset.o.redirectTo));
    await a.fill('#atlasPassword', 'x'); await a.click('#atlasSignIn'); ok('account: bad credentials show an error (no fake login)', /Invalid/.test(await a.textContent('#atlasAuthStatus')));
    await A.close(); await B.close(); }
  // ---------- 8. self-update ----------
  { const ctx = await newCtx(browser, { noStub: true }); const page = await ctx.newPage(); let v = JSON.parse(fs.readFileSync(ROOT + '/version.json')); const orig = JSON.stringify(v);
    await page.goto(BASE + 'index.html'); await page.waitForTimeout(1200);
    const reg = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r; }); ok('update: service worker registered', reg);
    ok('update: manifest + icons served', (await (await page.request.get(BASE + 'manifest.webmanifest')).ok()) && (await (await page.request.get(BASE + 'assets/icon-192.png')).ok()));
    // simulate a deployment: change version.json while the page is open, trigger a check
    v.build = 'deployed2'; v.version = '1.0.1'; fs.writeFileSync(ROOT + '/version.json', JSON.stringify(v)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForTimeout(1200);
    ok('update: open page shows "new version ready" banner after a deploy', (await page.$$('.atlas-update-banner')).length === 1 && /new version/i.test(await page.textContent('.atlas-update-banner')));
    await page.click('.atlas-update-banner button'); await page.waitForLoadState('load'); await page.waitForTimeout(1500); const note = await page.$('.atlas-update-banner'); ok('update: after reload the user is told what changed', !!note && /updated to v1\.0\.1/.test(await note.textContent()));
    // offline fallback
    await page.goto(BASE + 'library.html'); await page.waitForTimeout(800); await ctx.setOffline(true); const off = await page.goto(BASE + 'library.html').then(r => r ? r.status() : 'ok').catch(e => 'ERR ' + e.message.slice(0, 40)); ok('update: previously visited page opens offline from cache', (off === 200 || off === 'ok') && /Library|LIBRARY/.test(await page.content()) && (await page.$$('.library-card')).length > 0, off);
    await ctx.setOffline(false); fs.writeFileSync(ROOT + '/version.json', orig); await ctx.close(); }
  { const ctx = await newCtx(browser, { noStub: true, viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage(); for (const p of ['index','intelligence','library','workspace']) { await page.goto(BASE + p + '.html'); await page.waitForTimeout(700); await page.screenshot({ path: __dirname + '/shot-' + p + '.png' }); } await ctx.close(); }
  await browser.close(); server.close();
  const fails = results.filter(r => !r[1]); console.log(`\n${results.length - fails.length}/${results.length} passed`); fs.writeFileSync(__dirname + '/results.json', JSON.stringify(results, null, 1)); process.exit(fails.length ? 1 : 0);
})();
