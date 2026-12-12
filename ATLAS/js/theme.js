// ATLAS Theme Manager — one base colour -> a coordinated palette, applied with CSS custom properties.
(() => {
  const KEY = "atlasAppearance", DEFAULT = "blue";
  const presets = { blue: "#55dff5", green: "#65e6a7", purple: "#bd9cff", red: "#ff8d9a", amber: "#ffc66d" };
  const root = document.documentElement;

  const hexToHsl = hex => {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2; let h = 0, s = 0;
    if (max !== min) { const d = max - min; s = l > .5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s * 100, l * 100];
  };
  const hslToHex = (h, s, l) => { h = (h % 360 + 360) % 360; s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join(""); };
  const rgbOf = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = hex => { const [r, g, b] = rgbOf(hex).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const isHex = v => /^#[0-9a-f]{6}$/i.test(v);

  // Derive the palette. The accent is kept bright and saturated enough to read on the dark navy interface.
  function palette(base) {
    let [h, s, l] = hexToHsl(base);
    s = Math.max(s, 55); l = Math.min(Math.max(l, 62), 78);
    let accent = hslToHex(h, s, l);
    while (contrast(accent, "#06111f") < 7 && l < 92) { l += 2; accent = hslToHex(h, s, l); }
    const [r, g, b] = rgbOf(accent);
    return {
      accent, rgb: `${r},${g},${b}`,
      accent2: hslToHex(h + 28, Math.min(s, 90), Math.max(l - 8, 50)),
      hover: hslToHex(h, s, Math.min(l + 10, 94)),
      glow: `rgba(${r},${g},${b},.34)`, border: `rgba(${r},${g},${b},.42)`, soft: `rgba(${r},${g},${b},.12)`, mid: `rgba(${r},${g},${b},.25)`,
      tint: hslToHex(h, 45, 7), onAccent: contrast(accent, "#04101c") >= contrast(accent, "#ffffff") ? "#04101c" : "#ffffff"
    };
  }
  function paint(name, base) {
    const p = palette(base), set = (k, v) => root.style.setProperty(k, v);
    root.dataset.atlasTheme = name;
    set("--atlas-accent", p.accent); set("--atlas-rgb", p.rgb); set("--atlas-accent-2", p.accent2); set("--atlas-hover", p.hover);
    set("--atlas-glow", p.glow); set("--atlas-border", p.border); set("--atlas-accent-soft", p.soft); set("--atlas-accent-mid", p.mid);
    set("--atlas-accent-glow", p.glow); set("--atlas-tint", p.tint); set("--atlas-on-accent", p.onAccent);
    set("--atlas-custom", p.accent); set("--atlas-custom-rgb", p.rgb);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#06111f");
    return p;
  }
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  const persist = (name, color) => { try { localStorage.setItem(KEY, JSON.stringify({ name, color })); } catch { /* storage unavailable */ } };

  let saved = read(); if (!isHex(saved.color || "")) saved = { name: DEFAULT, color: presets[DEFAULT] };
  paint(saved.name, saved.color);

  function build() {
    const panel = document.createElement("section"); panel.className = "atlas-settings-panel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Appearance settings");
    panel.innerHTML = `<button class="atlas-settings-close" aria-label="Close appearance settings">×</button><strong>ATLAS / APPEARANCE ENGINE</strong>
      <p>Pick a base colour. ATLAS derives the accents, glow, borders, hover and background tint from it. The dark interface is preserved.</p>
      <div class="atlas-theme-swatches">${Object.entries(presets).map(([n, c]) => `<button class="atlas-swatch" data-theme="${n}" aria-pressed="false"><i style="--swatch:${c}"></i>${n[0].toUpperCase() + n.slice(1)}</button>`).join("")}</div>
      <label class="atlas-custom-row">Custom colour <input id="atlasColorPicker" type="color" aria-label="Custom colour"></label>
      <div class="atlas-preview-bar" hidden><span>PREVIEWING CUSTOM COLOUR</span><button type="button" data-act="apply">APPLY</button><button type="button" data-act="cancel">CANCEL</button></div>
      <div class="atlas-reset-row"><button type="button" class="atlas-reset" data-act="reset">RESET TO DEFAULT</button></div>
      <small class="atlas-note" id="atlasThemeNote"></small>`;
    const launch = document.createElement("button"); launch.className = "atlas-settings-launch"; launch.textContent = "⚙"; launch.title = "Appearance settings"; launch.setAttribute("aria-label", "Appearance settings"); launch.setAttribute("aria-expanded", "false");
    document.body.append(launch, panel);
    const picker = panel.querySelector("#atlasColorPicker"), bar = panel.querySelector(".atlas-preview-bar"), note = panel.querySelector("#atlasThemeNote");
    const noteText = () => note.textContent = window.ATLAS_AUTH?.user ? "APPEARANCE SYNCED TO YOUR ACCOUNT" : "APPEARANCE SAVED ON THIS DEVICE · SIGN IN TO SYNC";
    const mark = n => panel.querySelectorAll("[data-theme]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.theme === n)));
    const refresh = () => { mark(saved.name); picker.value = hslToHex(...hexToHsl(saved.color)); noteText(); };
    const open = o => { panel.hidden = !o; launch.setAttribute("aria-expanded", String(o)); if (o) { refresh(); panel.querySelector("button[data-theme]").focus(); } else launch.focus(); };
    launch.onclick = () => open(panel.hidden);
    panel.querySelector(".atlas-settings-close").onclick = () => { cancel(); open(false); };
    panel.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => { saved = { name: b.dataset.theme, color: presets[b.dataset.theme] }; paint(saved.name, saved.color); persist(saved.name, saved.color); bar.hidden = true; refresh(); });
    picker.oninput = e => { paint("custom", e.target.value); bar.hidden = false; mark("custom"); };           // live preview, not saved yet
    function cancel() { paint(saved.name, saved.color); bar.hidden = true; refresh(); }
    panel.querySelector('[data-act="apply"]').onclick = () => { saved = { name: "custom", color: palette(picker.value).accent }; paint("custom", saved.color); persist("custom", saved.color); bar.hidden = true; refresh(); };
    panel.querySelector('[data-act="cancel"]').onclick = cancel;
    panel.querySelector('[data-act="reset"]').onclick = () => { saved = { name: DEFAULT, color: presets[DEFAULT] }; paint(saved.name, saved.color); persist(saved.name, saved.color); bar.hidden = true; refresh(); };
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { cancel(); open(false); } });
    window.addEventListener("atlas:synced", () => { saved = read(); if (!isHex(saved.color || "")) saved = { name: DEFAULT, color: presets[DEFAULT] }; paint(saved.name, saved.color); refresh(); });
  }
  if (document.body) build(); else document.addEventListener("DOMContentLoaded", build);
  window.ATLAS_THEME = { palette, presets, apply: (n, c) => { saved = { name: n, color: c }; paint(n, c); persist(n, c); } };
})();
