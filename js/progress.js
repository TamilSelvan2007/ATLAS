// ATLAS Progress — learning summary for the Command Centre and Workspace, read from local data.
(() => {
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch { return d; } };
  const hist = read("atlasQuizHistory", []), notes = read("atlas-workspace-notes-v1", []), tasks = read("atlas-workspace-tasks-v1", []), marks = read("atlas-library-bookmarks-v2", []);
  const total = hist.reduce((s, h) => s + h.total, 0), ok = hist.reduce((s, h) => s + h.score, 0);
  const cell = (n, l) => { const d = document.createElement("div"); d.className = "pp-cell"; const s = document.createElement("strong"); s.textContent = n; const sp = document.createElement("span"); sp.textContent = l; d.append(s, sp); return d; };
  const last = hist[0];
  const sec = document.createElement("section"); sec.className = "atlas-progress-panel"; sec.setAttribute("aria-label", "Learning progress");
  const e = document.createElement("div"); e.className = "eyebrow"; e.textContent = "LEARNING PROGRESS"; const h = document.createElement("h2"); h.textContent = "Your learning, at a glance.";
  const g = document.createElement("div"); g.className = "pp-grid";
  g.append(cell(hist.length, "QUIZ SESSIONS"), cell(total ? Math.round(100 * ok / total) + "%" : "—", "QUIZ ACCURACY"), cell(tasks.filter(t => t.done).length + "/" + tasks.length, "TASKS DONE"), cell(notes.length, "NOTES"), cell(Array.isArray(marks) ? marks.length : 0, "SAVED RESOURCES"));
  sec.append(e, h, g);
  const a = document.createElement("a"); a.className = "pp-link"; a.href = "intelligence.html#adaptivePractice";
  a.textContent = last ? `LAST SESSION: ${last.label} ${last.score}/${last.total} → CONTINUE LEARNING` : "TAKE YOUR FIRST KNOWLEDGE CHECK →"; sec.append(a);
  const host = document.querySelector("footer.footer"); if (host) host.before(sec);
})();
