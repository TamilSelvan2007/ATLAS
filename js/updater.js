// ATLAS Updater — registers the service worker and tells the user when a new version is live.
// Updating ATLAS = push your change to the hosting branch. Nobody re-downloads anything.
(() => {
  if (!/^https?:$/.test(location.protocol)) return;               // file:// cannot use service workers
  const SEEN = "atlasSeenVersion";
  let loaded = null;
  const stamp = v => v ? `${v.version}+${v.build}` : null;
  const get = async () => { try { const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" }); return r.ok ? await r.json() : null; } catch { return null; } };

  function banner(text, actions) {
    document.querySelector(".atlas-update-banner")?.remove();
    const b = document.createElement("div"); b.className = "atlas-update-banner"; b.setAttribute("role", "status");
    const t = document.createElement("span"); t.textContent = text; b.append(t);
    actions.forEach(([label, cls, fn]) => { const x = document.createElement("button"); x.type = "button"; x.textContent = label; if (cls) x.className = cls; x.onclick = fn; b.append(x); });
    document.body.append(b); return b;
  }
  async function check() {
    const v = await get(); if (!v) return;
    if (loaded === null) {
      loaded = stamp(v); let prev = null; try { prev = localStorage.getItem(SEEN); } catch {}
      if (prev && prev !== loaded) {
        const first = (v.notes || [])[0];
        const b = banner(`ATLAS updated to v${v.version}${first ? " — " + first : ""}`, [["OK", "", () => b.remove()]]); setTimeout(() => b.remove(), 9000);
      }
      try { localStorage.setItem(SEEN, loaded); } catch {}
      return;
    }
    if (stamp(v) !== loaded) {
      const b = banner("A new version of ATLAS is ready.", [["RELOAD", "", () => location.reload()], ["LATER", "later", () => b.remove()]]);
    }
  }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(reg => { reg.update().catch(() => {}); }).catch(() => {});
  check(); setInterval(check, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();
