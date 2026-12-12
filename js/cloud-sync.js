// ATLAS Cloud Sync — per-user JSON snapshot in Supabase (table atlas_user_data, protected by RLS).
// First sign-in on a device MERGES guest data with the account (no overwrite, no duplicates).
// Afterwards the newest write wins. A copy of guest data is kept in "atlasGuestBackup".
(() => {
  const auth = window.ATLAS_AUTH; if (!auth?.configured) return;
  const KEYS = ["atlas-workspace-notes-v1", "atlas-workspace-tasks-v1", "atlas-library-bookmarks-v2", "atlasAppearance", "atlasQuizHistory"];
  const nativeSet = Storage.prototype.setItem;
  let busy = false, applying = false, timer = null;
  const parse = s => { try { return JSON.parse(s); } catch { return undefined; } };
  const snapshot = () => { const o = {}; KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) o[k] = v; }); return o; };
  const put = (k, v) => { applying = true; try { nativeSet.call(localStorage, k, v); } finally { applying = false; } };

  function merge(key, localStr, cloudStr) {
    if (cloudStr === undefined) return localStr; if (localStr === undefined) return cloudStr;
    const l = parse(localStr), c = parse(cloudStr);
    if (key === "atlasAppearance") return cloudStr;
    if (Array.isArray(l) && Array.isArray(c)) {
      if (l.every(x => typeof x === "string") && c.every(x => typeof x === "string")) return JSON.stringify([...new Set([...c, ...l])]);
      const map = new Map(); c.forEach(x => map.set(x.id, x));
      l.forEach(x => { const o = map.get(x.id); map.set(x.id, o ? { ...o, ...x, done: !!(o.done || x.done) } : x); });
      let out = [...map.values()];
      if (key === "atlasQuizHistory") out = out.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60);
      else out = out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
      return JSON.stringify(out);
    }
    return cloudStr;
  }
  async function upload(payload) {
    const u = auth.user; if (!u) return;
    const at = new Date().toISOString();
    const { error } = await auth.client.from("atlas_user_data").upsert({ user_id: u.id, payload, updated_at: at }, { onConflict: "user_id" });
    if (error) throw error; put("atlasSyncedAt", at);
  }
  function reloadOnce() {
    const last = Number(sessionStorage.getItem("atlasSyncReload") || 0);
    if (Date.now() - last > 30000) { sessionStorage.setItem("atlasSyncReload", String(Date.now())); location.reload(); }
  }
  async function sync() {
    const u = auth.user; if (!u || busy) return; busy = true;
    try {
      const { data, error } = await auth.client.from("atlas_user_data").select("payload,updated_at").eq("user_id", u.id).maybeSingle();
      if (error) throw error;
      const prior = localStorage.getItem("atlasSyncUser"), local = snapshot();
      if (prior && prior !== u.id) { KEYS.forEach(k => localStorage.removeItem(k)); localStorage.removeItem("atlasSyncedAt"); }   // never leak another account's data
      const firstOnDevice = prior !== u.id, cloud = data?.payload || {}, hasCloud = Object.keys(cloud).length > 0;
      put("atlasSyncUser", u.id);
      const before = JSON.stringify(snapshot());
      if (firstOnDevice) {
        const guest = prior && prior !== u.id ? {} : local;
        if (Object.keys(guest).length) put("atlasGuestBackup", JSON.stringify({ at: new Date().toISOString(), data: guest }));
        const merged = {}; KEYS.forEach(k => { const v = merge(k, guest[k], cloud[k]); if (v !== undefined) merged[k] = v; });
        Object.entries(merged).forEach(([k, v]) => put(k, v));
        await upload(merged);
      } else if (hasCloud && data.updated_at > (localStorage.getItem("atlasSyncedAt") || "")) {
        KEYS.forEach(k => { if (cloud[k] !== undefined) put(k, cloud[k]); }); put("atlasSyncedAt", data.updated_at);
      } else if (!hasCloud) await upload(snapshot());
      window.dispatchEvent(new Event("atlas:synced"));
      if (JSON.stringify(snapshot()) !== before) reloadOnce();
    } catch (e) { console.warn("ATLAS sync:", e.message); }
    finally { busy = false; }
  }
  function push() {
    clearTimeout(timer);
    timer = setTimeout(async () => { if (!auth.user || busy) return; try { await upload(snapshot()); } catch (e) { console.warn("ATLAS sync:", e.message); } }, 800);
  }
  Storage.prototype.setItem = function (k, v) { nativeSet.call(this, k, v); if (!applying && this === localStorage && KEYS.includes(k)) push(); };
  auth.client.auth.onAuthStateChange((_e, s) => { if (s?.user) setTimeout(sync, 0); });
  auth.client.auth.getUser().then(({ data }) => { if (data?.user) sync(); }).catch(() => {});
  document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
  window.ATLAS_CLOUD_SYNC = { sync, push };
})();
