// ATLAS Account — Supabase Auth: sign up, sign in, sign out, password reset, persistent sessions.
// Without credentials in js/supabase-config.js ATLAS runs in guest mode. No fake authentication.
(() => {
  const cfg = window.ATLAS_SUPABASE || {};
  const ready = !!(cfg.url && cfg.anonKey && window.supabase);
  let client = null, user = null, recovering = false;
  if (ready) client = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const home = () => { try { return new URL("index.html", location.href).href; } catch { return undefined; } };

  const panel = document.createElement("div");
  panel.className = "atlas-account-panel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "ATLAS account");
  panel.innerHTML = `<div class="atlas-account-card"><button class="atlas-account-close" aria-label="Close account panel">×</button>
    <div class="eyebrow">ATLAS IDENTITY / SECURE ACCESS</div><h2 id="atlasAccTitle">Welcome to ATLAS.</h2>
    <p id="atlasAccLead" style="color:#9bb4c4;font-size:12px;line-height:1.7"></p>
    <div id="atlasFieldsEmail"><label for="atlasEmail">Email address</label><input id="atlasEmail" type="email" autocomplete="email" placeholder="you@example.com"></div>
    <div id="atlasFieldsPass"><label for="atlasPassword" id="atlasPassLabel">Password</label><input id="atlasPassword" type="password" autocomplete="current-password" placeholder="At least 8 characters"></div>
    <div class="atlas-account-actions"><button id="atlasSignIn">SIGN IN</button><button id="atlasSignUp">CREATE ACCOUNT</button><button id="atlasSetPass" hidden>SET NEW PASSWORD</button><button id="atlasSignOut" hidden>SIGN OUT</button></div>
    <div style="margin-top:10px"><button id="atlasForgot" class="atlas-account-link" type="button" style="background:none;border:0;color:var(--atlas-accent);text-decoration:underline;cursor:pointer;font-size:12px;padding:4px 0">Forgot password?</button></div>
    <div class="atlas-account-status" id="atlasAuthStatus" role="status" aria-live="polite"></div></div>`;
  document.body.append(panel);
  const $ = s => panel.querySelector(s), status = $("#atlasAuthStatus");
  const say = t => { status.textContent = t; };

  function layout() {
    const signedIn = !!user;
    $("#atlasAccTitle").textContent = recovering ? "Choose a new password." : signedIn ? "You're signed in." : "Welcome to ATLAS.";
    $("#atlasAccLead").textContent = recovering ? "Enter a new password of at least 8 characters." : signedIn ? `Signed in as ${user.email}. Notes, tasks, bookmarks, quiz history and appearance sync to your account.` : "Guest mode keeps data on this device. Sign in to sync across devices. Each account's data is isolated.";
    $("#atlasFieldsEmail").hidden = signedIn || recovering;
    $("#atlasFieldsPass").hidden = signedIn && !recovering;
    $("#atlasPassLabel").textContent = recovering ? "New password" : "Password";
    $("#atlasPassword").autocomplete = recovering ? "new-password" : "current-password";
    $("#atlasSignIn").hidden = signedIn || recovering; $("#atlasSignUp").hidden = signedIn || recovering;
    $("#atlasSetPass").hidden = !recovering; $("#atlasSignOut").hidden = !signedIn;
    $("#atlasForgot").hidden = signedIn || recovering;
    const t = document.getElementById("atlasAccountTrigger");
    if (t) t.textContent = user ? user.email.split("@")[0].toUpperCase() : "ATLAS ACCOUNT";
  }
  function open() {
    panel.hidden = false; layout();
    say(ready ? "" : "Account backend is not configured yet. ATLAS works in guest mode. Add your Supabase URL and publishable key to js/supabase-config.js (see README).");
    (panel.querySelector("input:not([hidden])") || $(".atlas-account-close")).focus();
  }
  const close = () => { panel.hidden = true; document.getElementById("atlasAccountTrigger")?.focus(); };
  function addTrigger() {
    const nav = document.querySelector(".topbar"); if (!nav || document.getElementById("atlasAccountTrigger")) return;
    const b = document.createElement("button"); b.id = "atlasAccountTrigger"; b.className = "atlas-account-trigger"; b.textContent = "ATLAS ACCOUNT"; b.onclick = open; nav.append(b);
  }
  const creds = () => ({ email: $("#atlasEmail").value.trim(), password: $("#atlasPassword").value });
  const guard = () => { if (!ready) { say("Supabase is not configured. See the README."); return false; } return true; };

  $(".atlas-account-close").onclick = close;
  panel.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  panel.addEventListener("click", e => { if (e.target === panel) close(); });

  $("#atlasSignIn").onclick = async () => {
    if (!guard()) return; const { email, password } = creds(); if (!email || !password) return say("Enter your email and password.");
    say("Signing in…"); const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return say(error.message); user = data.user; layout(); say("Signed in. Your guest data is being merged into your account.");
  };
  $("#atlasSignUp").onclick = async () => {
    if (!guard()) return; const { email, password } = creds(); if (!email || password.length < 8) return say("Enter an email and a password with at least 8 characters.");
    say("Creating account…"); const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: home() } });
    if (error) return say(error.message);
    user = data.session?.user || null; layout();
    say(data.session ? "Account created and signed in." : "Account created. Check your email to confirm your address, then sign in.");
  };
  $("#atlasForgot").onclick = async () => {
    if (!guard()) return; const email = $("#atlasEmail").value.trim(); if (!email) return say("Type your email above first, then press “Forgot password?”.");
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: home() });
    say(error ? error.message : "If that email has an account, a reset link is on its way. Open it on this device.");
  };
  $("#atlasSetPass").onclick = async () => {
    const password = $("#atlasPassword").value; if (password.length < 8) return say("Use at least 8 characters.");
    const { error } = await client.auth.updateUser({ password }); if (error) return say(error.message);
    recovering = false; $("#atlasPassword").value = ""; layout(); say("Password updated. You are signed in.");
  };
  $("#atlasSignOut").onclick = async () => {
    await client.auth.signOut(); user = null; layout(); say("Signed out. Local data stays on this device in guest mode.");
    window.dispatchEvent(new Event("atlas:signed-out"));
  };

  if (ready) {
    client.auth.getUser().then(({ data }) => { user = data?.user || null; layout(); }).catch(() => {});
    client.auth.onAuthStateChange((event, s) => {
      user = s?.user || null;
      if (event === "PASSWORD_RECOVERY") { recovering = true; open(); }
      layout(); window.dispatchEvent(new CustomEvent("atlas:auth", { detail: { event, user } }));
    });
  }
  addTrigger(); layout();
  window.ATLAS_AUTH = { get client() { return client; }, get user() { return user; }, get configured() { return ready; }, open };
})();
