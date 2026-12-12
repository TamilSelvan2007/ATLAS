// ATLAS Quiz Engine — offline adaptive assessment: sessions, history, mastery, review.
// No AI is simulated here. Questions come from js/question-bank.js.
(() => {
  const HKEY = "atlasQuizHistory", MAX_HISTORY = 60;
  const DIFF = ["", "Foundation", "Application", "Challenge"];
  const bank = Array.isArray(window.ATLAS_QUESTIONS) ? window.ATLAS_QUESTIONS : [];
  const root = document.getElementById("adaptivePractice");
  if (!root) return;

  const topics = {};
  document.querySelectorAll("[data-concept]").forEach(b => { topics[b.dataset.concept] = b.textContent.trim(); });
  const topicName = id => id === "mixed" ? "Mixed review" : (topics[id] || id);
  const byId = Object.fromEntries(bank.map(q => [q.id, q]));

  const state = { topic: "soc", length: 5, start: "adaptive", session: null };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const btn = (label, cls, fn) => { const b = el("button", cls, label); b.type = "button"; b.onclick = fn; return b; };
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function loadHistory() { try { const v = JSON.parse(localStorage.getItem(HKEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
  function saveHistory(h) { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, MAX_HISTORY))); } catch { /* storage full or blocked */ } }

  // ---- analytics -----------------------------------------------------------
  function analytics(history) {
    const per = {}, latest = {};
    [...history].reverse().forEach(at => at.answers.forEach(a => {
      const p = per[a.t] = per[a.t] || { n: 0, ok: 0, recent: [] };
      p.n++; if (a.ok) p.ok++; p.recent.push(a.ok ? 1 : 0);
      latest[a.id] = a.ok;
    }));
    Object.values(per).forEach(p => { const r = p.recent.slice(-10); p.mastery = Math.round(100 * r.reduce((s, x) => s + x, 0) / r.length); });
    const missed = Object.keys(latest).filter(id => !latest[id] && byId[id]);
    const weak = Object.entries(per).filter(([, p]) => p.n >= 3 && p.mastery < 70).sort((a, b) => a[1].mastery - b[1].mastery).map(([t]) => t);
    return { per, missed, weak };
  }

  // ---- question selection --------------------------------------------------
  function pool() {
    if (state.topic === "mixed") return bank;
    return bank.filter(q => q.t === state.topic);
  }
  function pickNext(s) {
    const left = s.pool.filter(q => !s.used.has(q.id));
    if (!left.length) return null;
    const exact = left.filter(q => q.d === s.target);
    let set = exact;
    for (let off = 1; !set.length && off < 3; off++) set = left.filter(q => Math.abs(q.d - s.target) === off);
    const q = set[Math.floor(Math.random() * set.length)];
    s.used.add(q.id);
    const order = shuffle(q.o.map((_, i) => i));
    return { q, order, picked: null, hinted: false, hidden: null };
  }
  function startSession(questions, label) {
    const base = questions ? [...questions] : pool();
    const n = Math.min(state.length, base.length);
    if (!n) return;
    const startTarget = { foundation: 1, application: 2, challenge: 3, adaptive: 1 }[state.start];
    state.session = { pool: base, used: new Set(), len: n, target: startTarget, fixed: state.start !== "adaptive" && !questions, items: [], idx: 0, label: label || topicName(state.topic), mode: questions ? "review" : state.start, topic: questions ? "mixed" : state.topic };
    if (questions) state.session.pool = shuffle(base), state.session.fixedOrder = true;
    next();
  }
  function next() {
    const s = state.session;
    let item;
    if (s.fixedOrder) { const q = s.pool[s.items.length]; item = q && { q, order: shuffle(q.o.map((_, i) => i)), picked: null, hinted: false, hidden: null }; }
    else item = pickNext(s);
    if (!item) return finish();
    s.items.push(item); s.idx = s.items.length - 1; renderQuestion();
  }

  // ---- rendering -----------------------------------------------------------
  function mount(...nodes) { root.replaceChildren(...nodes); }
  function heading(kicker, title, sub) {
    const w = el("div", "qe-head");
    const e = el("div", "eyebrow"); e.append(el("span", "eyebrow-line"), document.createTextNode(" " + kicker));
    const h = el("h2"); h.append(document.createTextNode(title[0]), el("span", "cyan", title[1]));
    w.append(e, h); if (sub) w.append(el("p", "", sub)); return w;
  }
  function seg(name, values, current, set) {
    const wrap = el("div", "qe-seg"); wrap.setAttribute("role", "group"); wrap.setAttribute("aria-label", name);
    values.forEach(([v, label]) => { const b = btn(label, "qe-chip" + (current === v ? " on" : ""), () => { set(v); renderSetup(); }); b.setAttribute("aria-pressed", String(current === v)); wrap.append(b); });
    return wrap;
  }
  function renderSetup() {
    const history = loadHistory(), an = analytics(history);
    const setup = el("div", "qe-card");
    setup.append(el("div", "qe-label", "SESSION SETUP"));
    const topicLine = el("p", "qe-topic"); topicLine.append("Topic: ", el("b", "", topicName(state.topic)), document.createTextNode("  "));
    const mix = btn(state.topic === "mixed" ? "Use selected concept" : "Mix all concepts", "qe-link", () => {
      state.topic = state.topic === "mixed" ? (document.querySelector(".concept-choice.active")?.dataset.concept || "soc") : "mixed"; renderSetup(); });
    topicLine.append(mix); setup.append(topicLine);
    setup.append(el("div", "qe-label", "LENGTH"), seg("Session length", [[5, "5 questions"], [10, "10 questions"]], state.length, v => state.length = v));
    setup.append(el("div", "qe-label", "DIFFICULTY"), seg("Difficulty", [["adaptive", "Adaptive"], ["foundation", "Foundation"], ["application", "Application"], ["challenge", "Challenge"]], state.start, v => state.start = v));
    const avail = pool().length;
    const note = el("p", "qe-note", state.start === "adaptive" ? "Adaptive starts at Foundation and moves up after correct answers and down after mistakes." : `Questions are weighted toward ${state.start} level; if that level runs out, the nearest level is used.`);
    setup.append(note);
    const go = btn(`START ${Math.min(state.length, avail)}-QUESTION SESSION ↗`, "quiz-reset qe-primary", () => startSession());
    setup.append(go);
    if (an.missed.length) setup.append(btn(`PRACTISE MY ${an.missed.length} MISSED QUESTION${an.missed.length === 1 ? "" : "S"}`, "quiz-reset qe-secondary", () => startSession(shuffle(an.missed.map(id => byId[id])).slice(0, state.length), "Missed questions")));

    const dash = el("div", "qe-card");
    dash.append(el("div", "qe-label", "PROGRESS"));
    if (!history.length) dash.append(el("p", "qe-note", "No sessions yet. Complete a session and your scores, mastery and weak topics appear here."));
    else {
      const total = history.reduce((s, h) => s + h.total, 0), ok = history.reduce((s, h) => s + h.score, 0);
      const stats = el("div", "qe-stats");
      [[history.length, "SESSIONS"], [Math.round(100 * ok / total) + "%", "OVERALL ACCURACY"], [an.missed.length, "TO REVIEW"]].forEach(([n, l]) => { const d = el("div"); d.append(el("strong", "", String(n)), el("span", "", l)); stats.append(d); });
      dash.append(stats);
      const bars = el("div", "qe-bars");
      Object.keys(topics).forEach(t => {
        const p = an.per[t]; const row = el("div", "qe-bar-row"); row.append(el("span", "", topics[t]));
        const track = el("div", "qe-track"); const fill = el("i"); fill.style.width = (p ? p.mastery : 0) + "%"; if (p && p.mastery < 70) fill.className = "weak"; track.append(fill);
        row.append(track, el("em", "", p ? p.mastery + "%" : "—")); bars.append(row);
      });
      dash.append(bars);
      dash.append(el("p", "qe-note", an.weak.length ? "Weak topics: " + an.weak.map(topicName).join(", ") + ". Mastery is accuracy over your last 10 answers per topic." : "No weak topics detected yet (a topic needs 3+ answers and under 70% mastery to be flagged)."));
      const list = el("ul", "qe-history");
      history.slice(0, 5).forEach(h => { const li = el("li"); li.append(el("span", "", new Date(h.date).toLocaleDateString([], { day: "2-digit", month: "short" }) + " · " + h.label), el("b", "", `${h.score}/${h.total}`)); list.append(li); });
      dash.append(el("div", "qe-label", "RECENT SESSIONS"), list);
      dash.append(btn("CLEAR QUIZ HISTORY", "qe-link", () => { if (confirm("Delete all quiz history on this device?")) { saveHistory([]); renderSetup(); } }));
    }
    const grid = el("div", "qe-grid"); grid.append(setup, dash);
    mount(heading("ADAPTIVE KNOWLEDGE ENGINE", ["Test your ", "understanding."], "Study a concept above, then check what stuck. Each answer gets an explanation; your history shows which topics need work."), grid);
  }

  function renderQuestion() {
    const s = state.session, it = s.items[s.idx], q = it.q;
    const card = el("div", "qe-card qe-live");
    const top = el("div", "qe-top"); top.append(el("span", "quiz-number", `QUESTION ${s.idx + 1} / ${s.len}`), el("span", "quiz-difficulty", "DIFFICULTY · " + DIFF[q.d].toUpperCase()), el("span", "qe-topic-tag", topicName(q.t).toUpperCase()));
    const prog = el("div", "qe-track"); const f = el("i"); f.style.width = (s.idx / s.len * 100) + "%"; prog.append(f);
    const h = el("h3", "qe-question", q.q);
    const opts = el("div", "quiz-options"); opts.setAttribute("role", "group"); opts.setAttribute("aria-label", "Answer choices");
    const fb = el("p", "quiz-feedback", "Select the best answer."); fb.setAttribute("aria-live", "polite");
    const nxt = btn(s.idx === s.len - 1 ? "VIEW RESULTS →" : "NEXT QUESTION →", "quiz-reset quiz-next", () => s.idx === s.len - 1 ? finish() : next()); nxt.disabled = true;
    const hint = btn("HINT (REMOVE ONE WRONG OPTION)", "qe-link", () => {
      if (it.picked !== null || it.hinted) return;
      const wrong = it.order.filter(i => i !== q.a); it.hidden = wrong[Math.floor(Math.random() * wrong.length)]; it.hinted = true; draw(); });
    function draw() {
      opts.replaceChildren();
      it.order.forEach((orig, pos) => {
        const b = btn(String.fromCharCode(65 + pos) + ". " + q.o[orig], "", () => choose(orig));
        if (it.hidden === orig) { b.disabled = true; b.classList.add("eliminated"); }
        if (it.picked !== null) { b.disabled = true; if (orig === q.a) b.classList.add("correct"); else if (orig === it.picked) b.classList.add("incorrect"); }
        opts.append(b);
      });
      hint.hidden = it.picked !== null || it.hinted;
    }
    function choose(orig) {
      if (it.picked !== null) return;
      it.picked = orig; const ok = orig === q.a; it.ok = ok;
      fb.textContent = (ok ? "Correct. " : "Not quite. ") + q.e;
      if (!s.fixedOrder) s.target = ok ? Math.min(3, s.target + 1) : Math.max(1, s.target - 1);
      draw(); nxt.disabled = false; nxt.focus();
    }
    draw();
    card.append(top, prog, h, opts, hint, fb, nxt);
    if (!s.fixedOrder) card.append(el("p", "qe-note", s.mode === "adaptive" ? "Adaptive mode: the next question's difficulty reacts to your answer." : "Fixed starting level; difficulty still shifts with your answers."));
    card.append(btn("END SESSION", "qe-link", () => { if (confirm("End this session? Answered questions are saved.")) finish(true); }));
    mount(heading("ADAPTIVE KNOWLEDGE ENGINE", ["Session: ", s.label]), card);
  }

  function finish(early) {
    const s = state.session; if (!s) return;
    const done = s.items.filter(i => i.picked !== null);
    if (!done.length) { state.session = null; return renderSetup(); }
    const score = done.filter(i => i.ok).length;
    const attempt = { id: Date.now().toString(36), date: new Date().toISOString(), label: s.label, mode: s.mode, topic: s.topic, length: s.len, total: done.length, score, answers: done.map(i => ({ id: i.q.id, t: i.q.t, d: i.q.d, ok: !!i.ok, hint: i.hinted })) };
    saveHistory([attempt, ...loadHistory()]);
    renderResults(done, score);
    state.session = null;
  }
  function renderResults(done, score) {
    const pct = Math.round(100 * score / done.length);
    const card = el("div", "qe-card");
    card.append(el("div", "qe-label", "SESSION COMPLETE"), el("div", "qe-score", `${score} / ${done.length}`), el("p", "quiz-feedback", `${pct}% accuracy. ` + (pct >= 80 ? "Strong result — raise the difficulty or try Mixed review." : pct >= 60 ? "Solid. Re-read the explanations of anything you missed, then retry." : "Revisit the concept notes above, then retry the missed questions.")));
    const missed = done.filter(i => !i.ok);
    const rev = el("div", "qe-review");
    rev.append(el("div", "qe-label", missed.length ? "REVIEW: WHAT YOU MISSED" : "NOTHING MISSED"));
    missed.forEach(i => { const d = el("div", "qe-miss"); d.append(el("b", "", i.q.q), el("p", "", "Your answer: " + q_text(i, i.picked)), el("p", "ok", "Correct answer: " + i.q.o[i.q.a]), el("p", "", i.q.e)); rev.append(d); });
    const actions = el("div", "qe-actions");
    if (missed.length) actions.append(btn("RETRY MISSED QUESTIONS ↻", "quiz-reset qe-primary", () => startSession(missed.map(i => i.q), "Retry")));
    actions.append(btn("NEW SESSION", "quiz-reset qe-secondary", renderSetup));
    card.append(rev, actions);
    mount(heading("ADAPTIVE KNOWLEDGE ENGINE", ["Results: ", state.topic === "mixed" ? "mixed" : topicName(state.topic)]), card);
    root.scrollIntoView({ behavior: "smooth", block: "start" });
    window.dispatchEvent(new Event("atlas:quiz-updated"));
  }
  const q_text = (i, pick) => i.q.o[pick];

  // topic picking from the concept list + "check your knowledge" shortcut
  document.querySelectorAll("[data-concept]").forEach(b => b.addEventListener("click", () => { if (!state.session) { state.topic = b.dataset.concept; renderSetup(); } }));
  const nextStep = document.querySelector(".concept-detail .next-step");
  if (nextStep) {
    const go = btn("TEST MYSELF ON THIS CONCEPT ↓", "quiz-reset qe-primary qe-study-cta", () => {
      state.topic = document.querySelector(".concept-choice.active")?.dataset.concept || "soc"; state.session = null; renderSetup(); root.scrollIntoView({ behavior: "smooth", block: "start" }); });
    nextStep.after(go);
  }
  if (!bank.length) { mount(heading("ADAPTIVE KNOWLEDGE ENGINE", ["Question bank ", "unavailable."], "js/question-bank.js did not load. Check that the file exists and reload.")); return; }
  renderSetup();
})();
