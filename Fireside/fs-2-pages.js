// ---------- pages ----------
function renderHome() {
  const m = $("main"); m.innerHTML = ""; $("pTitle").textContent = "Home"; $("tabs").hidden = !session; if (!session) feedTab = "all"; syncTabs();
  if (session && profile && !profile.email_verified && !dismissed) m.append(banner());
  if (session) m.append(composer());
  else { const j = el("div", "join"); j.innerHTML = '<div><b>Join the conversation</b><div style="color:var(--dim)">Sign in to post. Reading is open to everyone.</div></div>';
    const b = el("button", "pill", "Sign in"); b.onclick = () => openAuth("in"); j.append(b); m.append(j); }
  const f = el("div"); f.id = "feed"; m.append(f); if (feedTab === "following" && session) loadFollowingFeed(); else renderFeed(); infinite(f, moreHome);
}
async function renderPost(id) {
  const m = $("main"); $("pTitle").textContent = "Post"; const my = ++rid; m.innerHTML = '<div class="sk"></div>'.repeat(2);
  const { data: p, error: pe } = await sb.from("posts").select(PSEL).eq("id", id).maybeSingle();
  if (my !== rid) return;
  if (!p) { m.innerHTML = ""; m.append(note("Post not found", pe ? pe.message : "It may have been deleted.")); return; }
  const { data: reps } = await sb.from("posts").select(PSEL).eq("parent_id", p.id).order("created_at", { ascending: true }).limit(200);
  const rootId = p.thread_root || p.id; let tAll = [];
  { const tr = await sb.from("posts").select(PSEL).eq("thread_root", rootId).order("created_at", { ascending: true }).limit(30);
    if (!tr.error && tr.data && tr.data.length) { let root = p.id === rootId ? p : null; if (!root) { const rr = await sb.from("posts").select(PSEL).eq("id", rootId).maybeSingle(); root = rr.data; }
      if (root) tAll = [root, ...tr.data].map(x => x.id === p.id ? p : x); } }
  const all = [p, ...(reps || []), ...tAll.filter(x => x !== p)]; await Promise.all([withProfiles(all), loadMyLikes(all), withReplyCounts(all)]); if (my !== rid) return; m.innerHTML = "";
  if (p.parent_id && !p.thread_root) { const b = el("button", "swap", "\u2190 View parent post"); b.style.cssText = "margin:12px 16px;display:block"; b.onclick = () => go("post/" + p.parent_id); m.append(b); }
  if (tAll.length) { const th = el("div", "thh"); th.append(icon("forum"), "Thread \u00b7 " + tAll.length + " posts"); m.append(th); tAll.forEach(x => { m.append(postEl(x, x.id === p.id)); if (x.id === p.id) m.append(notesPanel(p)); }); }
  else { m.append(postEl(p, true)); m.append(notesPanel(p)); }
  if (session) m.append(composer(p.id));
  else { const j = el("div", "join"); j.innerHTML = '<div><b>Join the conversation</b><div style="color:var(--dim)">Sign in to reply.</div></div>'; const b = el("button", "pill", "Sign in"); b.onclick = () => openAuth("in"); j.append(b); m.append(j); }
  const reps2 = (reps || []).filter(x => !x.thread_root); reps2.forEach(x => m.append(postEl(x)));
  if (!reps2.length) m.append(note("No replies yet", "Be the first to reply."));
  if (notesJump) { notesJump = false; setTimeout(() => { const n = $("cnotes"); if (n) n.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80); }
}
function signInPrompt(t) { const m = $("main"); m.innerHTML = ""; const n = note("Sign in", t); const b = el("button", "pill", "Sign in"); b.style.marginTop = "16px"; b.onclick = () => openAuth("in"); n.append(document.createElement("br"), b); m.append(n); }
async function renderProfile(name) {
  const m = $("main"); $("pTitle").textContent = "Profile";
  if (!name) { if (session) { m.innerHTML = ""; m.append(note("Profile missing", "Run fireside-setup.sql in Supabase, then refresh.")); } else signInPrompt("to see your profile."); return; }
  const my = ++rid; m.innerHTML = '<div class="sk"></div>'.repeat(2);
  const { data: p } = await sb.from("profiles").select("*").eq("username", name).maybeSingle();
  if (my !== rid) return; m.innerHTML = "";
  if (!p) { m.append(note("This account doesn't exist", "Try searching for another callsign.")); return; }
  $("pTitle").textContent = dn(p);
  const own = session && p.id === session.user.id, ph = el("div", "ph"), r1 = el("div", "row1");
  const big = el("div", "big", p.avatar || dn(p)[0].toUpperCase()); const bcol = avColor(p.avatar_bg); if (p.avatar && bcol) big.style.background = bcol; r1.append(big);
  if (own) { const e = el("button", "pill ghost", "Edit profile"); e.onclick = () => go("settings"); r1.append(e); } else { const bw = el("div", "pbtns"), blocked = myBlocks.has(p.id);
    if (!blocked) { const mb = el("button", "pill ghost", "Message"); mb.onclick = () => startDM(p.id); bw.append(mb); const fb = followBtn(p.id); if (fb) bw.append(fb); }
    const bb = iconBtn(blocked ? "lock_open" : "block", blocked ? "Unblock @" + p.username : "Block @" + p.username, "dang");
    if (blocked) bb.onclick = async () => { if (await unblockUser(p.id)) route(); };
    else bb.onclick = async () => { if (!session) { openAuth("in"); return; } if (!bb.dataset.s) { bb.dataset.s = 1; bb.classList.add("arm"); bb.title = "Click again to block @" + p.username; setTimeout(() => { delete bb.dataset.s; bb.classList.remove("arm"); bb.title = "Block @" + p.username; }, 3000); return; } if (await blockUser(p.id)) route(); };
    const fl = iconBtn("flag", "Report @" + p.username); fl.onclick = () => openReport("profile", p.id, "Report @" + p.username); bw.append(fl, bb); r1.append(bw); }
  const h = el("h2"); h.append(dn(p)); marks(p, h);
  ph.append(r1, h, el("div", "un", "@" + p.username)); if (p.status) ph.append(el("div", "stat", p.status));
  if (!own && myBlocks.has(p.id)) ph.append(el("div", "blocknote", "You blocked @" + p.username + ". You won't see each other's posts, and neither of you can message or follow the other. Unblock to undo."));
  if (p.bio) ph.append(el("div", "bio", p.bio));
  const soc = el("div", "soc"); for (const [k, label, base] of SOCIALS) if (p[k] && /^[A-Za-z0-9._-]{1,40}$/.test(p[k])) { const a = el("a", "", label); a.href = base + p[k]; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; soc.append(a); }
  if (soc.children.length) ph.append(soc);
  { const gl = GAMES.filter(([k]) => p[k]); if (gl.length && (p.game_public !== false || own)) { const gw = el("div", "games");
      gl.forEach(([k, label, ico]) => { const b = el("button", "gchip"); b.type = "button"; b.title = "Copy " + label + " username"; b.append(icon(ico), el("span", "gl", label), el("b", "", p[k]));
        b.onclick = async () => { try { await navigator.clipboard.writeText(p[k]); toast("Copied " + p[k]); } catch (e) { toast(label + ": " + p[k]); } }; gw.append(b); });
      ph.append(gw); if (own && p.game_public === false) ph.append(el("div", "un", "Your Game Accounts are hidden from other people.")); } }
  
  const j = el("div", "joined", "Joined " + new Date(p.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })); ph.append(j); profileStats(ph, p);
  const cv = el("div", "cover"); const bcss = bannerCss(p.banner); if (bcss) cv.style.background = bcss; m.append(cv, ph);
  const f = el("div"); m.append(f);
  let lr = await sb.from("posts").select(PSEL).eq("user_id", p.id).is("parent_id", null).order("created_at", { ascending: false }).limit(100);
  if (lr.error) lr = await sb.from("posts").select("id,body,created_at,user_id").eq("user_id", p.id).order("created_at", { ascending: false }).limit(100);
  if (my !== rid) return; if (lr.error) { f.append(note("Could not load posts", lr.error.message)); return; }
  let list = lr.data; if (list) { list.forEach(x => x.profiles = p); list = await mergeReposts(list.filter(x => !x.community_id), [p.id]); }
  await Promise.all([loadMyLikes(list || []), withReplyCounts(list || [])]); if (my !== rid) return; const nOwn = (list || []).filter(x => !x._rp).length; j.textContent += " · " + nOwn + (nOwn === 1 ? " post" : " posts");
  if (!list || !list.length) f.append(note("No posts yet", own ? "Say something from Home." : "Nothing here yet."));
  else { let pin = null;
    if (p.pinned_post_id) { pin = list.find(x => x.id === p.pinned_post_id) || null;
      if (!pin) { const pr = await sb.from("posts").select(PSEL).eq("id", p.pinned_post_id).maybeSingle(); pin = pr.data; if (pin) await Promise.all([loadMyLikes([pin]), withReplyCounts([pin])]); } }
    if (pin) { pin.profiles = p; const lab = el("div", "pinl"); lab.append(icon("push_pin"), "Pinned"); f.append(lab, postEl(pin)); }
    list.filter(x => !pin || x.id !== pin.id).forEach(x => { if (!x._rp) x.profiles = p; f.append(postEl(x)); }); }
  { const own2 = (list || []).filter(x => !x._rp); let cur = own2.length ? own2[own2.length - 1].created_at : null;
    if (cur) infinite(f, async () => { const pg = await fetchPage(q => q.eq("user_id", p.id), cur); cur = pg.next; pg.d.filter(x => !x.community_id && !(pin && x.id === pin.id)).forEach(x => { if (!document.querySelector('article[data-post="' + x.id + '"]')) f.append(postEl(x)); }); return pg.more; }); }
}
const g1 = s => { s = (s || "").trim(); if (!s) return ""; return (window.Intl && Intl.Segmenter) ? [...new Intl.Segmenter().segment(s)][0].segment : Array.from(s)[0]; };
const hnd = v => (v || "").trim().replace(/[?#].*$/, "").replace(/\/+$/, "").split("/").pop().replace(/^@/, "");
function renderSettings() {
  const m = $("main"); $("pTitle").textContent = "Settings"; if (!session) return signInPrompt("to edit your profile.");
  if (!profile) { m.innerHTML = ""; m.append(note("Profile missing", "Run fireside-setup.sql in Supabase, then refresh.")); return; }
  let sel = profile.avatar || ""; m.innerHTML = "";
  const f = el("div", "form"); m.append(f);
  f.append(el("h3", "", "Profile picture"));
  const row = el("div", "pickrow"), prev = el("div", "big", sel || dn(profile)[0].toUpperCase()); const cu = el("input"); cu.placeholder = "Or type any emoji"; cu.maxLength = 12; cu.setAttribute("aria-label", "Custom emoji");
  row.append(prev, cu); f.append(row);
  const grid = el("div", "emogrid"); const mark = () => grid.querySelectorAll("button").forEach(b => b.classList.toggle("sel", b.textContent === sel));
  let at; const autosave = () => { clearTimeout(at); at = setTimeout(async () => {
    const { error } = await sb.from("profiles").update({ avatar: sel || null }).eq("id", session.user.id);
    msg.style.color = error ? "" : "var(--ok)"; msg.textContent = error ? error.message : "Profile picture saved.";
    if (!error) { await loadProfile(); loadPosts(); } }, 350); };
  const pick = e => { sel = e; prev.textContent = sel || dn(profile)[0].toUpperCase(); mark(); applyPrev(); autosave(); };
  EMOJIS.forEach(e => { const b = el("button", "", e); b.type = "button"; b.onclick = () => { cu.value = ""; pick(e); }; grid.append(b); });
  cu.oninput = () => { const e = g1(cu.value); if (e) pick(e); }; f.append(grid); mark();
  const swatchRow = (map, cur, onPick) => { const w = el("div", "swatches"); const paint = () => w.querySelectorAll("button").forEach(b => b.classList.toggle("sel", b.dataset.k === cur()));
    Object.entries(map).forEach(([k, c]) => { const b = el("button", "sw"); b.type = "button"; b.dataset.k = k; b.title = k; b.setAttribute("aria-label", k); b.style.background = c; b.onclick = () => { onPick(k); paint(); }; w.append(b); }); paint(); return w; };
  let abg = avColor(profile.avatar_bg) ? profile.avatar_bg : "dark", ban = bannerCss(profile.banner) ? profile.banner : "ember";
  const applyPrev = () => { prev.style.background = sel ? avColor(abg) : ""; }; applyPrev();
  const clr = w => w.querySelectorAll(".sw").forEach(b => b.classList.remove("sel"));
  const cpick = (label, val, on) => { const l = el("label", "cc"), i = el("input"); i.type = "color"; i.value = val; i.setAttribute("aria-label", label); i.oninput = () => on(i.value.toLowerCase()); l.append(i, el("span", "", label)); return l; };
  const swA = swatchRow(AVBG, () => abg, k => { abg = k; applyPrev(); });
  const cb = ban.split(","), c1 = HEX.test(cb[0]) ? cb[0] : "#ff2d3d", c2 = HEX.test(cb[1] || "") ? cb[1] : (HEX.test(cb[0]) ? cb[0] : "#2f6bff");
  f.append(el("h3", "", "Picture color"), swA, cpick("Custom color", HEX.test(abg) ? abg : "#2f6bff", v => { abg = v; clr(swA); applyPrev(); }));
  const bp = el("div", "cover"); bp.style.cssText = "height:72px;border-radius:12px;margin:8px 0"; const setBp = () => bp.style.background = bannerCss(ban); setBp();
  const swB = swatchRow(BANNERS, () => ban, k => { ban = k; setBp(); }); let gA = c1, gB = c2;
  const setCustom = () => { ban = gA + "," + gB; clr(swB); setBp(); };
  const crow = el("div", "crow"); crow.append(cpick("From", c1, v => { gA = v; setCustom(); }), cpick("To", c2, v => { gB = v; setCustom(); }));
  f.append(el("h3", "", "Banner"), bp, swB, el("div", "un", "Or make your own gradient:"), crow);
  f.append(el("h3", "", "About you"));
  const lab = (t, for_) => { const l = el("label", "", t); l.htmlFor = for_; return l; };
  const nick = el("input"); nick.id = "sNick"; nick.maxLength = 30; nick.value = profile.display_name || ""; nick.placeholder = profile.username;
  const bio = el("textarea"); bio.id = "sBio"; bio.maxLength = 250; bio.value = profile.bio || ""; bio.placeholder = "Tell people about yourself";
  const bc = el("div", "count", ""); bc.style.cssText = "text-align:right;color:var(--dim);font-size:13px"; const upd = () => bc.textContent = bio.value.length + "/250"; bio.oninput = upd; upd();
  f.append(lab("Nickname", "sNick"), nick, lab("Bio", "sBio"), bio, bc);
  const mkI = (id, max, val, ph) => { const i = el("input"); i.id = id; i.maxLength = max; i.value = val || ""; i.placeholder = ph; return i; };
  const sta = mkI("sSta", 60, profile.status, "What are you up to?");
  f.append(lab("Status", "sSta"), sta);
  f.append(el("h3", "", "Socials"), el("div", "un", "Just your handle (or paste your profile link)."));
  const g = el("div", "grid2"), ins = {};
  for (const [k, label] of SOCIALS) { const w = el("div"), i = el("input"); i.id = "s_" + k; i.value = profile[k] || ""; i.placeholder = "@handle"; i.maxLength = 120; ins[k] = i; w.append(lab(label, i.id), i); g.append(w); }
  f.append(g);
  f.append(el("h3", "", "Game Accounts"), el("div", "un", "Your usernames, so friends can find you. Only add accounts you're happy to share."));
  const gg = el("div", "grid2"), gins = {};
  for (const [k, label, , , hint] of GAMES) { const w = el("div"), i = el("input"); i.id = "g_" + k; i.value = profile[k] || ""; i.placeholder = "Username"; i.maxLength = 32; i.title = hint; gins[k] = i; w.append(lab(label, i.id), i); gg.append(w); }
  f.append(gg);
  const gpl = el("label", "chk"), gpc = el("input"); gpc.type = "checkbox"; gpc.checked = profile.game_public !== false; gpl.append(gpc, el("span", "", "Show Game Accounts on my profile")); f.append(gpl);
  const msg = el("div", "msg"); msg.setAttribute("role", "alert"); const save = el("button", "pill", "Save changes"); save.style.marginTop = "18px";
  save.onclick = async () => {
    const patch = { display_name: nick.value.trim() || null, bio: bio.value.trim() || null, avatar: sel || null, avatar_bg: abg || null, banner: ban || null, status: sta.value.trim() || null }; msg.style.color = ""; msg.textContent = "";
    if (await modBad([nick.value, bio.value, sta.value, ...GAMES.map(([k]) => gins[k].value)].join(" "))) { msg.textContent = MOD_MSG; return; }
    for (const [k, label] of SOCIALS) { const h = hnd(ins[k].value); if (!/^[A-Za-z0-9._-]{0,40}$/.test(h)) { msg.textContent = label + " handle can only use letters, numbers, . _ -"; return; } patch[k] = h || null; }
    for (const [k, label, , re, hint] of GAMES) { const v = gins[k].value.trim(); if (v && !re.test(v)) { msg.textContent = label + " username: " + hint + "."; return; } patch[k] = v || null; }
    patch.game_public = gpc.checked;
    save.disabled = true; const { error } = await sb.from("profiles").update(patch).eq("id", session.user.id); save.disabled = false;
    if (error) { msg.textContent = isModErr(error) ? MOD_MSG : /game_/i.test(error.message) ? "Run fireside-update.sql in Supabase to enable Game Accounts." : /column|schema cache|profile_fields_ok/i.test(error.message) ? "Run the latest fireside-setup.sql in Supabase to enable the new profile options." : error.message; return; }
    msg.style.color = "var(--ok)"; msg.textContent = "Saved."; save.textContent = "\u2713 Saved"; save.classList.add("done"); setTimeout(() => { save.textContent = "Save changes"; save.classList.remove("done"); }, 1400); await loadProfile(); loadPosts();
  };
  f.append(save, msg);
  f.append(el("h3", "", "Account"), el("div", "un", session.user.email || ""));
  const fxl = el("label", "chk"), fxc = el("input"); fxc.type = "checkbox"; fxc.checked = fxOn();
  fxc.onchange = () => { try { safeStorage.setItem("fs_fx", fxc.checked ? "on" : "off"); } catch (e) {} if (fxc.checked) runFx("fireworks", true); };
  fxl.append(fxc, el("span", "", "Celebration & holiday effects")); f.append(fxl);
  const out = el("button", "pill ghost danger", "Log out @" + myName()); out.style.marginTop = "12px"; out.onclick = signOut; f.append(out);
  const bl = el("div"); f.append(el("h3", "", "Blocked accounts"), bl);
  (async () => { const ids = [...myBlocks]; if (!ids.length) { bl.append(el("div", "un", "You haven't blocked anyone.")); return; } await profilesFor(ids);
    ids.forEach(id => { const u = PROF[id], r = el("div", "person"), t = el("div"), ub = el("button", "pill ghost", "Unblock"); t.style.flex = "1"; t.append(el("b", "", dn(u)), el("small", "", u ? " @" + u.username : ""));
      ub.onclick = async () => { if (await unblockUser(id)) r.remove(); }; r.append(av(dn(u), u && u.avatar, u && u.avatar_bg), t, ub); bl.append(r); }); })();
  bnSettings(f); { const an = el("button", "pill ghost", "View my analytics"); an.type = "button"; an.style.marginTop = "10px"; an.onclick = () => go("analytics"); f.append(el("h3", "", "Analytics"), el("div", "un", "Impressions, opens and link clicks for your posts."), an); }
  f.append(el("h3", "", "Your data"), el("div", "un", "Download a copy of what Fireside has saved for you: profile, posts, likes, follows, blocks, notes, reposts, poll votes, messages you sent and drafts."));
  const dbar = el("div", "pbtns wrap"), dmsg = el("div", "msg"); dmsg.setAttribute("role", "status");
  const dbtn = (txt, ico, fn) => { const b = el("button", "pill ghost hasic"); b.type = "button"; const i = icon(ico); i.classList.add("bi"); b.append(i, txt); b.onclick = async () => { b.disabled = true; dmsg.style.color = ""; dmsg.textContent = "Preparing your data\u2026"; try { await fn(); dmsg.style.color = "var(--ok)"; dmsg.textContent = "Download started."; } catch (e) { dmsg.style.color = ""; dmsg.textContent = "Could not export: " + (e.message || e); } b.disabled = false; }; return b; };
  dbar.append(dbtn("Download all (JSON)", "download", () => downloadMyData("json")), dbtn("Posts only (CSV)", "table_view", () => downloadMyData("csv"))); f.append(dbar, dmsg);
  f.append(el("h3", "", "Install app"), el("div", "un", "Add Fireside to your home screen or desktop for a full-screen app."));
  const inst = dbtn("Install Fireside", "install_mobile", async () => { if (isStandalone()) { toast("Fireside is already installed."); return; } if (deferredPrompt) { deferredPrompt.prompt(); try { await deferredPrompt.userChoice; } catch (e) {} deferredPrompt = null; } else toast("Use your browser menu: Install app, or Add to Home Screen."); });
  inst.style.marginTop = "10px"; f.append(inst);
  f.append(el("h3", "", "Legal & help"), legalBox("lg slg"));
}
function renderSearch() {
  const m = $("main"); $("pTitle").textContent = "Search"; m.innerHTML = "";
  const w = el("div", "sbox"), inp = el("input"); inp.type = "search"; inp.placeholder = "Search people and posts"; inp.value = q; inp.setAttribute("aria-label", "Search"); w.append(inp);
  const out = el("div"); out.style.marginTop = "8px"; m.append(w, out); let t, tok = 0;
  const run = async () => { const my = ++tok, s = q.trim(); out.innerHTML = "";
    if (!s) { const b1 = el("div", "box"), b2 = el("div", "box"); b1.style.margin = b2.style.margin = "14px 16px"; out.append(b1, b2); fillTrends(b1); fillSuggest(b2, 6); return; }
    const safe = s.replace(/[,()%*\\]/g, " ").trim();
    const { data: ppl } = await sb.from("profiles").select("username,display_name,avatar,verified,bio").or("username.ilike.%" + safe + "%,display_name.ilike.%" + safe + "%").limit(8);
    if (my !== tok) return; const hits = posts.filter(p => (p.body + " @" + (p.profiles?.username || "")).toLowerCase().includes(s.toLowerCase()));
    const pp = (ppl || []).filter(u => !myBlocks.has(u.id)); if (pp.length) { out.append(el("div", "sh", "People")); for (const p of pp) out.append(personRow(p)); }
    if (hits.length) { out.append(el("div", "sh", "Posts")); hits.forEach(p => out.append(postEl(p))); }
    if (!pp.length && !hits.length) out.append(note("No results", "Nothing matches \u201c" + s + "\u201d."));
  };
  inp.oninput = () => { q = inp.value; $("q").value = q; clearTimeout(t); t = setTimeout(run, 250); };
  inp.focus(); inp.setSelectionRange(q.length, q.length); run();
}

// ---------- tags, trends, suggestions, following ----------
const myFollowing = new Set();
function linkify(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentNode.closest && n.parentNode.closest("a,code,pre") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  const re = /(^|[^\w&\/])([#@])([A-Za-z]\w{1,29})/g;
  for (const n of nodes) { const t = n.nodeValue; if (!/[#@]/.test(t)) continue; re.lastIndex = 0;
    let m, last = 0, hit = false; const frag = document.createDocumentFragment();
    while ((m = re.exec(t))) { hit = true; const start = m.index + m[1].length; frag.append(t.slice(last, start));
      const a = document.createElement("a"); a.textContent = m[2] + m[3]; a.href = "#"; a.className = "tg"; a.dataset.r = (m[2] === "#" ? "tag/" : "profile/") + m[3];
      frag.append(a); last = start + 1 + m[3].length; }
    if (hit) { frag.append(t.slice(last)); n.replaceWith(frag); } }
}
async function postsQ(fn) { let r = await fn(PSEL, true); if (r.error) r = await fn("id,body,created_at,user_id", false); return r; }
const hydrate = d => Promise.all([withProfiles(d), loadMyLikes(d), withReplyCounts(d)]);
const SK = '<div class="sk"></div>';

function syncTabs() { $("tAll").classList.toggle("on", feedTab === "all"); $("tFol").classList.toggle("on", feedTab === "following"); }
function setTab(t) { feedTab = t; syncTabs(); if (t === "following") loadFollowingFeed(); else renderFeed(); }
async function loadFollowingFeed() {
  fposts = null; renderFeed(); const ids = [...myFollowing]; if (profile) ids.push(profile.id);
  if (!ids.length) { fposts = []; renderFeed(); return; }
  const r = await postsQ((sel, top) => { let qb = sb.from("posts").select(sel).in("user_id", ids); if (top) qb = qb.is("parent_id", null); return qb.order("created_at", { ascending: false }).limit(PAGE); });
  const d = r.data || []; await hydrate(d); if (!folOlder.length) folCur = d.length >= PAGE ? d[d.length - 1].created_at : null; fposts = joinOlder(await mergeReposts(d.filter(x => !x.community_id), ids), folOlder); renderFeed();
}
async function loadFollowing() { myFollowing.clear(); if (!session) return;
  const { data } = await sb.from("follows").select("following_id").eq("follower_id", session.user.id).limit(1000); (data || []).forEach(r => myFollowing.add(r.following_id)); }

function followBtn(uid) {
  if (session && uid === session.user.id) return null;
  const b = el("button", "pill fol"); const paint = () => { const f = myFollowing.has(uid); b.textContent = f ? "Following" : "Follow"; b.className = "pill fol" + (f ? " ghost on" : ""); }; paint();
  b.onclick = async e => { e.stopPropagation(); if (!session) { openAuth("in"); return; } b.disabled = true; const had = myFollowing.has(uid);
    if (had) myFollowing.delete(uid); else myFollowing.add(uid); paint(); if (!had) { pop(b); burst(b, "follow"); }
    const { error } = had ? await sb.from("follows").delete().eq("follower_id", session.user.id).eq("following_id", uid) : await sb.from("follows").insert({ following_id: uid });
    if (error) { if (had) myFollowing.add(uid); else myFollowing.delete(uid); paint(); } else bump("follow", uid, had ? -1 : 1);
    b.disabled = false; };
  return b;
}
function personRow(u, noBio) {
  const r = el("div", "person"), c = el("div"), l = el("div", "meta"); c.style.cssText = "flex:1;min-width:0";
  const nm = el("b", "", dn(u)); nm.style.color = "var(--text)"; l.append(nm); marks(u, l); l.append(el("span", "", "@" + u.username)); c.append(l);
  if (u.bio && !noBio) { const b = el("div", "", u.bio); b.style.cssText = "font-size:14px;color:var(--dim);overflow-wrap:anywhere"; c.append(b); }
  r.append(av(dn(u), u.avatar, u.avatar_bg), c); const fb = followBtn(u.id); if (fb) r.append(fb);
  r.onclick = () => go("profile/" + u.username); return r;
}
function fillTrends(host) {
  host.innerHTML = ""; host.append(el("h2", "", "What's happening"));
  const now = Date.now(), recent = posts.filter(p => now - new Date(p.created_at) < 7 * 864e5), src = recent.length ? recent : posts, tags = {};
  for (const p of src) { const seen = new Set(); (p.body.match(/(^|[^\w&\/])#[A-Za-z]\w{1,29}/g) || []).forEach(t => { const k = t.replace(/^[^#]*/, "").toLowerCase(); if (!seen.has(k)) { seen.add(k); tags[k] = (tags[k] || 0) + 1; } }); }
  const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 5);
  host.append(el("div", "sub", "Trends"));
  if (!top.length) host.append(el("div", "note", "Use #hashtags in posts and they show up here."));
  for (const [k, v] of top) { const b = el("button", "row"); b.append(el("b", "", k), el("small", "", v + (v === 1 ? " post" : " posts"))); b.onclick = () => go("tag/" + k.slice(1)); host.append(b); }
  host.append(el("div", "sub", "Trending posts"));
  const sc = p => cnt(p.likes) * 2 + cnt(p.replies) * 3, hot = src.filter(p => sc(p) > 0).sort((a, b) => sc(b) - sc(a)).slice(0, 3);
  if (!hot.length) host.append(el("div", "note", "Posts with likes and replies show up here."));
  for (const p of hot) { const pr = p.profiles || {}, t = (p.body || "").replace(/[#*_`>\[\]()!]/g, "").replace(/\s+/g, " ").trim(), n = cnt(p.likes), c = cnt(p.replies);
    const b = el("button", "row tp"), a = av(dn(pr), pr.avatar, pr.avatar_bg), box = el("div"), who = el("div", "meta"); a.classList.add("sm"); box.style.minWidth = "0";
    const nm = el("b", "", dn(pr)); nm.style.display = "inline"; who.append(nm); marks(pr, who);
    box.append(who, el("div", "tpt", t.length > 90 ? t.slice(0, 90) + "\u2026" : t), el("small", "", n + (n === 1 ? " like" : " likes") + " \u00b7 " + c + (c === 1 ? " reply" : " replies")));
    b.append(a, box); b.onclick = () => go("post/" + p.id); host.append(b); }
}
let sugCache = null;
async function fillSuggest(host, n) {
  if (!sugCache || Date.now() - sugCache.t > 8000) { const { data } = await sb.from("profiles").select("*").limit(60); sugCache = { t: Date.now(), data: data || [] }; }
  const by = {}; posts.forEach(p => by[p.user_id] = (by[p.user_id] || 0) + 1); const score = u => (u.verified ? 1000 : 0) + (by[u.id] || 0) * 10;
  const list = sugCache.data.filter(u => !(session && u.id === session.user.id) && !myFollowing.has(u.id) && !myBlocks.has(u.id)).sort((a, b) => score(b) - score(a)).slice(0, n);
  host.innerHTML = ""; host.append(el("h2", "", "You might like"));
  if (!list.length) { host.append(el("div", "note", "No suggestions right now.")); return; }
  list.forEach(u => host.append(personRow(u, true)));
}
function profileStats(ph, p) {
  const st = el("div", "stats"), a = el("a"), b = el("a"); let fg = 0, fr = 0;
  const set = (x, n, label, route) => { x.textContent = ""; x.href = "#"; x.append(el("b", "", String(n)), " " + label); x.onclick = e => { e.preventDefault(); go(route + p.username); }; };
  set(a, "\u2013", "Following", "following/"); set(b, "\u2013", "Followers", "followers/"); st.append(a, b); ph.append(st);
  (async () => { const cq = col => sb.from("follows").select("*", { count: "exact", head: true }).eq(col, p.id);
    const [g, h] = await Promise.all([cq("follower_id"), cq("following_id")]); if (g.error || h.error) { st.remove(); return; }
    fg = g.count || 0; fr = h.count || 0; set(a, fg, "Following", "following/"); set(b, fr, "Followers", "followers/");
    track("follow", p.id, b, d => { fr = Math.max(0, fr + d); set(b, fr, "Followers", "followers/"); }); })();
}
async function renderFollowList(kind, name) {
  const m = $("main"); const my = ++rid; $("pTitle").textContent = kind === "followers" ? "Followers" : "Following"; m.innerHTML = SK.repeat(2);
  const { data: p } = await sb.from("profiles").select("id,username").eq("username", name || "").maybeSingle(); if (my !== rid) return; m.innerHTML = "";
  if (!p) { m.append(note("This account doesn't exist", "")); return; }
  const back = el("button", "swap", "\u2190 @" + p.username); back.style.cssText = "margin:12px 16px;display:block"; back.onclick = () => go("profile/" + p.username); m.append(back);
  const col = kind === "followers" ? "following_id" : "follower_id", other = kind === "followers" ? "follower_id" : "following_id";
  const { data: rows, error } = await sb.from("follows").select(other).eq(col, p.id).order("created_at", { ascending: false }).limit(200); if (my !== rid) return;
  if (error) { m.append(note("Following isn't set up yet", "Run the latest fireside-setup.sql in Supabase.")); return; }
  const ids = (rows || []).map(r => r[other]);
  if (!ids.length) { m.append(note(kind === "followers" ? "No followers yet" : "Not following anyone yet", "")); return; }
  const { data: ppl } = await sb.from("profiles").select("*").in("id", ids); if (my !== rid) return;
  const by = {}; (ppl || []).forEach(u => by[u.id] = u); ids.forEach(i => { if (by[i]) m.append(personRow(by[i])); });
}
async function renderTag(tag) {
  const m = $("main"); $("pTitle").textContent = "#" + (tag || ""); const my = ++rid; m.innerHTML = SK.repeat(2);
  if (!/^[A-Za-z]\w{1,29}$/.test(tag || "")) { m.innerHTML = ""; m.append(note("Not a valid tag", "Tags start with a letter.")); return; }
  const r = await postsQ((sel) => sb.from("posts").select(sel).ilike("body", "%#" + tag + "%").order("created_at", { ascending: false }).limit(100));
  if (my !== rid) return; const re = new RegExp("(^|[^\\w])#" + tag + "(?![\\w])", "i"), d = (r.data || []).filter(p => re.test(p.body));
  await hydrate(d); if (my !== rid) return; m.innerHTML = "";
  m.append(el("div", "sh", "#" + tag + " \u00b7 " + d.length + (d.length === 1 ? " post" : " posts")));
  if (!d.length) m.append(note("Nothing with #" + tag + " yet", "Be the first to post it.")); else d.forEach(p => m.append(postEl(p)));
}

// ---------- celebration & holiday effects ----------
const FX_RULES = [
  ["fireworks", /\b(4th of july|fourth of july|july 4(th)?|independence day|fireworks?|new year'?s?( eve| day)?|happy new year|celebrat\w*)\b/i],
  ["confetti",  /\b(birthday|bday|b-day|congrat\w*|anniversary|graduat\w*)\b/i],
  ["snow",      /\b(christmas|xmas|santa claus|winter wonderland)\b/i],
  ["leaves",    /\b(thanksgiving|friendsgiving|turkey day)\b/i],
  ["hearts",    /\b(valentine'?s?( day)?|galentine'?s?( day)?)\b/i],
  ["clover",    /\b(st\.? patrick'?s?( day)?|saint patrick'?s?( day)?)\b/i],
  ["spooky",    /\b(halloween|trick or treat)\b/i],
  ["eggs",      /\b(easter)\b/i],
  ["stars",     /\b(hanukkah|chanukah)\b/i]
];
const fxSeen = new Set(); let fxBusy = false, fxLast = 0, fxIOv = null;
const fxOn = () => { try { return safeStorage.getItem("fs_fx") !== "off"; } catch (e) { return true; } };
const fxKind = t => { for (const [k, re] of FX_RULES) if (re.test(t || "")) return k; return ""; };
function fxWatch(node, id, kind) {
  if (!window.IntersectionObserver) return; node._fx = { id, k: kind };
  if (!fxIOv) fxIOv = new IntersectionObserver(es => es.forEach(en => { const d = en.target._fx;
    if (!en.target.isConnected) { fxIOv.unobserve(en.target); return; }
    if (en.isIntersecting && en.intersectionRatio >= 0.6 && d && !fxSeen.has(d.id) && runFx(d.k)) fxSeen.add(d.id); }), { threshold: [0, 0.6, 1] });
  fxIOv.observe(node);
}
function runFx(kind, force) {
  if (!kind || !fxOn() || fxBusy) return false;
  if (!force && Date.now() - fxLast < 6000) return false;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight, cv = el("canvas", "fxc");
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const g = cv.getContext && cv.getContext("2d"); if (!g) return false;
  document.body.append(cv); fxBusy = true; fxLast = Date.now(); g.scale(dpr, dpr);
  const R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const P = [], rockets = []; const shots = []; let END = 6800; const t0 = performance.now(); let last = t0;
  const add = o => P.push(Object.assign({ x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, s: 10, a: 1, col: "#fff", glyph: "", shape: "dot", sway: 0, ph: R(0, 6.28), life: 0, max: 0 }, o));
  const rain = (n, f) => { for (let i = 0; i < n; i++) add(f(i)); };
  const PAL = ["#ff2d3d", "#2f6bff", "#ffffff", "#ffd166", "#ff7a1a", "#7cf29a"];
  if (kind === "fireworks") { const cols = [["#ff2d3d", "#ffffff", "#2f6bff"], ["#ffd166", "#ff7a1a"], ["#ffffff", "#5b8cff"], ["#ff2d3d", "#ffd166"]];
    for (let i = 0; i < 7; i++) shots.push({ t: i * 430 + R(0, 160), x: R(0.15, 0.85) * W, y: R(0.14, 0.42) * H, c: pick(cols), fired: false }); END = 5400; }
  else if (kind === "confetti") { rain(150, () => ({ x: R(0, W), y: R(-H * 0.6, 0), vx: R(-1, 1), vy: R(3, 6.5), g: 0.02, vr: R(-0.2, 0.2), shape: "rect", s: R(6, 11), col: pick(PAL), sway: R(0, 1.2) }));
    rain(10, () => ({ x: R(0, W), y: H + R(0, H * 0.3), vy: -R(2.6, 4.4), glyph: "🎈", s: R(30, 44), sway: R(0.4, 1.1) })); }
  else if (kind === "snow") rain(120, i => i % 9 === 0 ? { x: R(0, W), y: R(-H * 0.6, 0), vy: R(2.2, 3.8), glyph: pick(["❄️", "🎄", "🎁", "⭐"]), s: R(16, 26), sway: R(0.4, 1), vr: R(-0.03, 0.03) }
    : { x: R(0, W), y: R(-H * 0.6, 0), vy: R(2.4, 4.2), shape: "dot", s: R(1.6, 4.2), col: "#fff", sway: R(0.3, 1.2) });
  else if (kind === "hearts") rain(46, () => ({ x: R(0, W), y: H + R(0, H * 0.35), vy: -R(2.6, 5), glyph: pick(["❤️", "💖", "💕", "💗"]), s: R(18, 34), sway: R(0.5, 1.3) }));
  else { const G = { leaves: ["🍂", "🍁", "🍂", "🦃"], clover: ["☘️", "🍀", "🍀"], spooky: ["🎃", "🦇", "👻", "🎃"], eggs: ["🥚", "🐣", "🌷", "🐰"], stars: ["🕎", "✨", "💙", "✨"] }[kind] || ["✨"];
    rain(58, () => ({ x: R(0, W), y: R(-H * 0.6, 0), vy: R(2.4, 4.6), glyph: pick(G), s: R(20, 34), sway: R(0.5, 1.4), vr: R(-0.04, 0.04) })); }
  const boom = (x, y, cols) => { const n = 54, ring = Math.random() < 0.35;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R(-0.05, 0.05), sp = ring ? 3.4 : R(1.2, 5);
      add({ x, y, px: x, py: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.05, shape: "spark", col: pick(cols), max: R(50, 85), s: 2.1 }); } };
  function frame(now) {
    const dt = Math.min(2.5, (now - last) / 16.67); last = now; const t = now - t0;
    g.clearRect(0, 0, W, H);
    shots.forEach(sh => { if (!sh.fired && t >= sh.t) { sh.fired = true; rockets.push({ x: sh.x + R(-30, 30), tx: sh.x, ty: sh.y, p: 0, c: sh.c, dead: false }); } });
    for (const r of rockets) { if (r.dead) continue; r.p += dt * 0.035; const e = 1 - Math.pow(1 - Math.min(r.p, 1), 2), nx = r.x + (r.tx - r.x) * e, ny = H + (r.ty - H) * e;
      g.globalAlpha = 1; g.strokeStyle = "#ffe9a8"; g.lineWidth = 2; g.beginPath(); g.moveTo(r.lx || nx, r.ly || ny + 8); g.lineTo(nx, ny); g.stroke(); r.lx = nx; r.ly = ny;
      if (r.p >= 1) { r.dead = true; boom(r.tx, r.ty, r.c); } }
    const fade = Math.max(0, Math.min(1, (END - t) / 700));
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i];
      p.ph += 0.04 * dt; p.x += (p.vx + Math.sin(p.ph) * p.sway) * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.rot += p.vr * dt;
      if (p.shape === "spark") { p.life += dt; p.vx *= 0.985; if (p.life > p.max) { P.splice(i, 1); continue; }
        g.globalAlpha = fade * (1 - p.life / p.max); g.strokeStyle = p.col; g.lineWidth = p.s; g.lineCap = "round"; g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); g.stroke(); p.px = p.x; p.py = p.y; continue; }
      if ((p.vy > 0 && p.y > H + 60) || (p.vy < 0 && p.y < -80)) { P.splice(i, 1); continue; }
      g.globalAlpha = fade * p.a;
      if (p.glyph) { g.font = p.s + "px serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillText(p.glyph, 0, 0); g.restore(); }
      else if (p.shape === "rect") { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.ph * 3)); g.fillStyle = p.col; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }
      else { g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 6.283); g.fill(); } }
    g.globalAlpha = 1;
    if (t < END && (P.length || rockets.some(r => !r.dead) || shots.some(s => !s.fired))) requestAnimationFrame(frame); else { cv.remove(); fxBusy = false; }
  }
  requestAnimationFrame(frame); return true;
}

// ---------- legal + status links ----------
const LEGAL = [["Terms of Service", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Resources/Legal%20Documents/TermsOfService.txt"],
  ["Privacy Policy", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Resources/Legal%20Documents/PrivacyPolicy.txt"],
  ["EULA", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Resources/Legal%20Documents/EndUserLicenseAgreement.txt"],
  ["AB043 Waiver", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Resources/Legal%20Documents/AB043_Waiver.txt"],
  ["Fireside Acceptable Use", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Fireside/AcceptableUsePolicy.md"],
  ["AI Usage Disclosure", "https://raw.githubusercontent.com/NitrogenLLC/Dependency-System/refs/heads/main/Resources/Legal%20Documents/AI_Usage_Disclosure.md"]];
const STATUS_URL = "https://nitrogen-webscout.framer.media/";
const docCache = {};
const MIRROR = u => { const m = /\/refs\/heads\/([^/]+)\/(.+)$/.exec(u); return m ? "https://cdn.jsdelivr.net/gh/NitrogenLLC/Dependency-System@" + m[1] + "/" + m[2] : ""; };
async function fetchText(u) { const res = await fetch(u); if (!res.ok) throw new Error(res.status); return res.text(); }
async function openDoc(title, url) {
  const d = $("doc"), b = $("docB"), f = $("docF"); $("docT").textContent = title; b.className = "dbody"; b.innerHTML = '<div class="sk"></div>'.repeat(2); f.textContent = "";
  if (!d.open) d.showModal(); b.scrollTop = 0;
  const key = "fs_doc:" + url; let t = docCache[url], stale = false;
  if (t == null) { try { t = await fetchText(url); } catch (e) { try { const mu = MIRROR(url); if (!mu) throw e; t = await fetchText(mu); } catch (e2) { try { t = safeStorage.getItem(key); } catch (e3) {} stale = !!t; } }
    if (t != null && !stale) { docCache[url] = t; try { safeStorage.setItem(key, t); } catch (e) {} } }
  if (t == null) { b.className = "dbody"; b.innerHTML = ""; const rb = el("button", "pill", "Try again"); rb.onclick = () => openDoc(title, url); b.append(el("p", "", "Couldn't load this document right now."), rb); return; }
  if (/\.md($|\?)/i.test(url)) { b.className = "dbody md"; b.innerHTML = md(t); } else { b.className = "dbody txt"; b.textContent = t; }
  f.textContent = stale ? "Showing your last saved copy (couldn't reach the server right now)." : "";
}
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest("a[data-doc]"); if (!a) return; e.preventDefault(); openDoc(a.dataset.title || a.textContent, a.dataset.url); });
function legalBox(cls) {
  const w = el("div", cls || "lg"), ext = (a, t, u) => { a.textContent = t; a.href = u; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
  LEGAL.forEach(([t, u], i) => { if (i) w.append(" \u00b7 "); const a = el("a", "", t); a.href = "#"; a.dataset.doc = "1"; a.dataset.url = u; a.dataset.title = t; w.append(a); });
  const st = el("div", "stl"); st.append("Service problems? ", ext(el("a"), "Check status", STATUS_URL)); w.append(st); return w;
}

// ---------- text moderation (checked as you type; the database enforces it too) ----------
const MOD_MSG = "This text includes language that isn't allowed on Fireside.", modCache = new Map();
async function modBad(text) { const t = (text || "").trim(); if (!t) return false; if (modCache.has(t)) return modCache.get(t);
  const { data, error } = await sb.rpc("moderation_check", { t }); const bad = !error && data === true; if (modCache.size > 300) modCache.clear(); modCache.set(t, bad); return bad; }
const isModErr = e => !!e && /moderation/i.test(e.message || "");
function modLive(input, onState) { let tm, tok = 0; input.addEventListener("input", () => { clearTimeout(tm); const my = ++tok;
  tm = setTimeout(async () => { const bad = await modBad(input.value); if (my === tok) onState(bad); }, 350); }); }
function toast(t) { const d = el("div", "toast", t); document.body.append(d); setTimeout(() => d.remove(), 3400); }

// ---------- support banner: shown with suicide-related words (never blocks) ----------
let supportRe = null;
async function loadSupport() { try { const { data, error } = await sb.rpc("support_terms"); if (error || !data || !data.length) return;
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  supportRe = new RegExp("(^|[^a-z0-9])(" + data.map(t => esc(String(t).toLowerCase())).join("|") + ")($|[^a-z0-9])", "i"); } catch (e) {} }
const supportReady = loadSupport();
const supportHit = t => !!supportRe && supportRe.test(String(t || "").replace(/[\u2018\u2019]/g, "'"));
function helpBar() { const d = el("div", "helpbar"), ext = (txt, url) => { const a = el("a", "", txt); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
  d.setAttribute("role", "note");
  d.append(el("b", "", "You're not alone. "), "If you're struggling or thinking about suicide, help is available right now. In the U.S., call or text ", ext("988", "https://988lifeline.org"),
    " (Suicide & Crisis Lifeline) or text HOME to 741741 (Crisis Text Line). Outside the U.S., find a helpline at ", ext("findahelpline.com", "https://findahelpline.com"), "."); return d; }

// ---------- blocking ----------
const myBlocks = new Set();
async function loadBlocks() { myBlocks.clear(); if (!session) return; const { data } = await sb.from("blocks").select("blocked_id").eq("blocker_id", session.user.id).limit(1000); (data || []).forEach(r => myBlocks.add(r.blocked_id)); }
async function blockUser(uid) { const { error } = await sb.rpc("block_user", { target: uid });
  if (error) { toast(/function|schema cache/i.test(error.message) ? "Blocking needs the latest fireside-setup.sql in Supabase." : error.message); return false; }
  myBlocks.add(uid); myFollowing.delete(uid); sugCache = null; toast("Blocked"); return true; }
async function unblockUser(uid) { const { error } = await sb.from("blocks").delete().eq("blocker_id", session.user.id).eq("blocked_id", uid);
  if (error) { toast(error.message); return false; } myBlocks.delete(uid); sugCache = null; toast("Unblocked"); return true; }
function iconBtn(ico, tip, cls) { const b = el("button", "ib" + (cls ? " " + cls : "")); b.type = "button"; b.title = tip; b.setAttribute("aria-label", tip); b.append(icon(ico)); return b; }
function armBtn(b, ico, tip, armIco, armTip, action) {
  b.onclick = async () => { if (!b.dataset.s) { b.dataset.s = 1; b.classList.add("arm"); b.title = armTip; b.firstChild.textContent = armIco;
      setTimeout(() => { delete b.dataset.s; b.classList.remove("arm"); b.title = tip; b.firstChild.textContent = ico; }, 3000); return; } await action(); };
}

// ---------- notifications ----------
let msgCount = 0, notifCount = 0;
const updateTitle = () => { const n = msgCount + notifCount; document.title = (n ? "(" + (n > 99 ? "99+" : n) + ") " : "") + "Fireside"; };
const setNdot = n => { notifCount = n; document.querySelectorAll(".ndot").forEach(d => { d.hidden = !n; d.textContent = n > 9 ? "9+" : String(n || ""); }); updateTitle(); };
async function refreshNotifs() { if (!session) { setNdot(0); return; } await syncNotifs(); const { count, error } = await sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null); if (!error) setNdot(count || 0); }
const NOTE_TXT = { like: "liked your post", reply: "replied to your post", follow: "started following you", mention: "mentioned you in a post" };
const NOTE_ICO = { like: ["favorite", "var(--red)"], reply: ["chat_bubble", "var(--blue2)"], follow: ["person_add", "var(--blue2)"], mention: ["alternate_email", "#ffd166"] };
function onNotif(n) { if (!session || !n || n.user_id !== session.user.id) return; bnShow(n); if (getRoute() === "notifications") route(); else setNdot(notifCount + 1); }

// ---------- messages & group messages (beta) ----------
const PROF = {}; let curThread = null;
async function profilesFor(ids) { const need = [...new Set(ids)].filter(i => i && !PROF[i]); if (!need.length) return;
  const { data } = await sb.from("profiles").select("*").in("id", need); (data || []).forEach(u => PROF[u.id] = u); }
const pname = id => PROF[id] ? dn(PROF[id]) : "Someone";
const otherOf = c => (c.member_ids || []).find(i => i !== session.user.id);
function convoLabel(c) { if (c.is_group) return c.title || (((c.member_ids || []).filter(i => i !== session.user.id).map(pname).slice(0, 3).join(", ")) || "Group"); const o = otherOf(c); return o ? pname(o) : "Unknown"; }
function convoAvatar(c) { if (c.is_group) return el("div", "av emo", "\u{1F465}"); const u = PROF[otherOf(c)]; return av(dn(u), u && u.avatar, u && u.avatar_bg); }
const setDot = n => { msgCount = n; document.querySelectorAll(".mdot").forEach(d => { d.hidden = !n; d.textContent = n > 9 ? "9+" : String(n || ""); }); updateTitle(); };
async function refreshUnread() { if (!session) { setDot(0); return; } const { data } = await sb.rpc("my_conversations"); setDot((data || []).reduce((a, c) => a + (c.unread || 0), 0)); }
async function startDM(uid) { if (!session) { openAuth("in"); return; } const { data, error } = await sb.rpc("start_dm", { other: uid });
  if (error) { toast(/function|schema cache/i.test(error.message) ? "Messages need the latest fireside-setup.sql in Supabase." : error.message); return; } go("messages/" + data); }
function closeThread() { if (curThread) { try { if (curThread.ch) sb.removeChannel(curThread.ch); } catch (e) {} window.removeEventListener("scroll", curThread.onScroll); } curThread = null; }
function onMsg(x) { if (!session || !x) return; bnMsg(x); if (curThread && x.conversation_id === curThread.cid) { curThread.add(x); return; }
  refreshUnread(); if (getRoute() === "messages" && !document.querySelector(".picker")) route(); }
const onMsgDel = o => { if (curThread && o && o.id != null) curThread.remove(o.id); };
const onRead = r => { if (curThread && r && r.conversation_id === curThread.cid && r.user_id !== session.user.id) curThread.read(r.user_id, r.last_read_at); };

function picker(multi, onDone, mode) {
  const box = el("div", "picker"), inp = el("input"), res = el("div"), chips = el("div", "chips"), sel = new Map(); let tm, title = null;
  if (multi && mode !== "add") { title = el("input"); title.placeholder = "Group name (optional)"; title.maxLength = 40; title.setAttribute("aria-label", "Group name"); box.append(title); }
  inp.placeholder = "Search people by name or @callsign"; inp.setAttribute("aria-label", "Search people");
  const go2 = el("button", "pill", mode === "add" ? "Add" : "Create group"); go2.disabled = true; go2.style.marginTop = "10px";
  const draw = () => { chips.innerHTML = ""; sel.forEach((u, id) => { const c = el("button", "chip2", dn(u) + " \u00d7"); c.type = "button"; c.onclick = () => { sel.delete(id); draw(); }; chips.append(c); }); go2.disabled = !sel.size; };
  const run = async () => { const t = inp.value.trim().replace(/[,()%*\\]/g, " ").trim(); res.innerHTML = ""; if (!t) return;
    const { data } = await sb.from("profiles").select("*").or("username.ilike.%" + t + "%,display_name.ilike.%" + t + "%").limit(8);
    (data || []).filter(u => u.id !== session.user.id && !myBlocks.has(u.id)).forEach(u => { PROF[u.id] = u; const r = el("div", "person"), c = el("div"), l = el("div", "meta"); c.style.cssText = "flex:1;min-width:0";
      l.append(el("b", "", dn(u))); marks(u, l); l.append(el("span", "", "@" + u.username)); c.append(l); r.append(av(dn(u), u.avatar, u.avatar_bg), c);
      r.onclick = () => { if (!multi) { onDone([u.id]); return; } sel.set(u.id, u); draw(); }; res.append(r); }); };
  inp.oninput = () => { clearTimeout(tm); tm = setTimeout(run, 250); };
  go2.onclick = async () => { go2.disabled = true; await onDone([...sel.keys()], title ? title.value.trim() : ""); go2.disabled = !sel.size; };
  box.append(inp, res); if (multi) box.append(chips, go2); setTimeout(() => inp.focus(), 30); return box;
}
async function renderMessages(arg) {
  if (!session) { $("pTitle").textContent = "Messages"; return signInPrompt("to use messages."); }
  if (arg) return renderThread(arg);
  const m = $("main"); $("pTitle").textContent = "Messages"; const my = ++rid; closeThread(); m.innerHTML = SK.repeat(2);
  const { data, error } = await sb.rpc("my_conversations"); if (my !== rid) return; m.innerHTML = "";
  const top = el("div", "mtop"), b1 = el("button", "pill", "New message"), b2 = el("button", "pill ghost", "New group"), slot = el("div");
  top.append(el("span", "betatag", "Beta"), b1, b2); m.append(top, slot);
  const open = multi => { slot.innerHTML = ""; slot.append(picker(multi, async (ids, title) => {
    if (!multi) { startDM(ids[0]); return; }
    if (title && await modBad(title)) { toast(MOD_MSG); return; }
    const { data: id, error: e } = await sb.rpc("create_group", { title: title || "", members: ids }); if (e) { toast(isModErr(e) ? MOD_MSG : e.message); return; } go("messages/" + id); })); };
  b1.onclick = () => open(false); b2.onclick = () => open(true);
  if (error) { m.append(note("Messages need setup", "Run the latest fireside-setup.sql in Supabase.")); return; }
  if (!data.length) { m.append(note("No messages yet", "Start one with New message.")); return; }
  await profilesFor(data.flatMap(c => c.member_ids || [])); if (my !== rid) return;
  data.forEach(c => { const r = el("div", "person convo"), t = el("div"), l = el("div", "meta"); t.style.cssText = "flex:1;min-width:0";
    l.append(el("b", "", convoLabel(c)), el("span", "", c.last_message_at ? "\u00b7 " + ago(c.last_message_at) : ""));
    const who = c.last_sender === session.user.id ? "You: " : (c.is_group && c.last_sender ? pname(c.last_sender) + ": " : "");
    t.append(l, el("div", "snip", c.last_body ? who + c.last_body : "No messages yet")); r.append(convoAvatar(c), t);
    if (c.unread) r.append(el("span", "badge", String(c.unread))); r.onclick = () => go("messages/" + c.id); m.append(r); });
  setDot(data.reduce((a, c) => a + (c.unread || 0), 0));
}
async function renderThread(cid) {
  const m = $("main"), my = ++rid, me = session.user.id; $("pTitle").textContent = "Messages"; closeThread(); m.innerHTML = SK.repeat(2);
  const { data: convos } = await sb.rpc("my_conversations"); if (my !== rid) return;
  const c = (convos || []).find(x => x.id === cid); m.innerHTML = "";
  if (!c) { m.append(note("Conversation not found", "You may have left it.")); return; }
  await profilesFor(c.member_ids || []);
  const [r1, r2] = await Promise.all([sb.from("messages").select("*").eq("conversation_id", cid).order("created_at", { ascending: false }).limit(200),
    sb.from("conversation_members").select("user_id,role,last_read_at").eq("conversation_id", cid)]); if (my !== rid) return;
  const msgs = (r1.data || []).reverse(), reads = {}; (r2.data || []).forEach(x => reads[x.user_id] = x.last_read_at); $("pTitle").textContent = convoLabel(c);
  const head = el("div", "thead"), back = el("button", "swap", "\u2190 Messages"); back.onclick = () => go("messages"); head.append(back, el("span", "betatag", "Beta"));
  const panel = el("div", "gpanel"); panel.hidden = true;
  if (c.is_group) { const mb = el("button", "pill ghost", "Members"); mb.style.cssText = "margin-left:auto;height:32px"; mb.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) draw(); }; head.append(mb); }
  else { const u = PROF[otherOf(c)]; if (u) { const pb = el("button", "pill ghost", "Profile"); pb.style.cssText = "margin-left:auto;height:32px"; pb.onclick = () => go("profile/" + u.username); head.append(pb); } }
  async function draw() { panel.innerHTML = "";
    const { data: mem } = await sb.from("conversation_members").select("user_id,role").eq("conversation_id", cid); await profilesFor((mem || []).map(x => x.user_id));
    const admin = (mem || []).some(x => x.user_id === me && x.role === "admin");
    (mem || []).forEach(x => { const u = PROF[x.user_id], r = el("div", "person"), t = el("div"); t.style.flex = "1"; t.append(el("b", "", pname(x.user_id)), el("small", "", x.role === "admin" ? " \u00b7 admin" : ""));
      r.append(av(dn(u), u && u.avatar, u && u.avatar_bg), t); r.onclick = () => { if (u) go("profile/" + u.username); }; panel.append(r); });
    const act = el("div", "gact"), slot = el("div");
    if (admin) { const add = el("button", "pill ghost", "Add people"), ren = el("button", "pill ghost", "Rename");
      add.onclick = () => { slot.innerHTML = ""; slot.append(picker(true, async ids => { const { error } = await sb.rpc("add_members", { cid, members: ids }); if (error) { toast(error.message); return; } slot.innerHTML = ""; draw(); refreshOne(); }, "add")); };
      ren.onclick = () => { slot.innerHTML = ""; const i = el("input"), s2 = el("button", "pill", "Save"); i.value = c.title || ""; i.maxLength = 40; i.placeholder = "Group name"; s2.style.marginTop = "8px";
        s2.onclick = async () => { if (await modBad(i.value)) { toast(MOD_MSG); return; } const { error } = await sb.from("conversations").update({ title: i.value.trim() || null }).eq("id", cid); if (error) { toast(isModErr(error) ? MOD_MSG : error.message); return; } c.title = i.value.trim() || null; $("pTitle").textContent = convoLabel(c); slot.innerHTML = ""; };
        slot.append(i, s2); i.focus(); };
      act.append(add, ren); }
    const lv = el("button", "pill ghost danger", "Leave group");
    lv.onclick = async () => { if (!lv.dataset.s) { lv.dataset.s = 1; lv.textContent = "Tap again to leave"; return; }
      const { error } = await sb.from("conversation_members").delete().eq("conversation_id", cid).eq("user_id", me); if (error) toast(error.message); else { go("messages"); refreshUnread(); } };
    act.append(lv); panel.append(act, slot); }
  const refreshOne = async () => { const { data } = await sb.rpc("my_conversations"); const n = (data || []).find(x => x.id === cid); if (n) { c.member_ids = n.member_ids; await profilesFor(c.member_ids); } };
  const list = el("div", "mlist"), rows = new Map(), seen = new Set(), tyEl = el("div", "typing"), pill = el("button", "newpill"); let behind = false; tyEl.hidden = true;
  pill.append(icon("arrow_downward"), "New messages"); pill.hidden = true; m.append(head, panel, list, tyEl, pill);
  const nearBottom = () => innerHeight + scrollY >= document.body.scrollHeight - 180, toEnd = () => window.scrollTo(0, document.body.scrollHeight);
  const markRead = async () => { await sb.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", cid).eq("user_id", me); refreshUnread(); };
  pill.onclick = () => { toEnd(); pill.hidden = true; if (behind) { behind = false; markRead(); } };
  const onScroll = () => { if (nearBottom()) { pill.hidden = true; if (behind) { behind = false; markRead(); } } };
  function paintSeen() { list.querySelectorAll(".seen").forEach(e => e.remove()); let last = null; rows.forEach(r => { if (r.x.sender_id === me && (!last || r.x.id > last.x.id)) last = r; }); if (!last) return;
    const who = Object.keys(reads).filter(u => u !== me && reads[u] && new Date(reads[u]) >= new Date(last.x.created_at)); if (who.length) last.row.querySelector(".bub").append(el("div", "seen", c.is_group ? "Seen by " + who.length : "Seen")); }
  const bubble = (x, pend) => { const mine = x.sender_id === me, row = el("div", "mrow" + (mine ? " me" : "") + (pend ? " pend" : "")), col = el("div", "bub");
    if (c.is_group && !mine) col.append(el("div", "bn", pname(x.sender_id)));
    const bt = el("div", "bt", x.body);
    if (!mine && myBlocks.has(x.sender_id)) { bt.hidden = true; const rv = el("button", "swap", "Hidden: blocked account. Show"); rv.onclick = () => { bt.hidden = false; rv.remove(); }; col.append(rv); }
    col.append(bt); const bw = el("div", "bw", pend ? "Sending\u2026" : ago(x.created_at) + (x.moderated_at ? " \u00b7 Moderated" : ""));
    if (mine && !pend) { const d = iconBtn("delete", "Delete message", "dang sm");
      armBtn(d, "delete", "Delete message", "delete_forever", "Click again to delete", async () => { const { error } = await sb.from("messages").delete().eq("id", x.id); if (!error) { row.remove(); rows.delete(x.id); seen.delete(x.id); paintSeen(); } }); bw.append(d); }
    if (!mine && !pend) { const fb = iconBtn("flag", "Report message", "sm"); fb.onclick = () => openReport("message", x.id, "Report this message from " + pname(x.sender_id)); bw.append(fb); }
    col.append(bw); row.append(col); return row; };
  const addMsg = x => { if (seen.has(x.id)) return; seen.add(x.id); const row = bubble(x); rows.set(x.id, { x, row }); list.append(row); };
  const typers = new Map();
  function paintTyping() { const now = Date.now(); typers.forEach((t, u) => { if (t <= now) typers.delete(u); }); const names = [...typers.keys()].map(pname);
    tyEl.textContent = names.length ? (names.length > 2 ? "Several people are typing\u2026" : names.join(" and ") + (names.length > 1 ? " are" : " is") + " typing\u2026") : ""; tyEl.hidden = !names.length; }
  const ch = sb.channel("typing:" + cid, { config: { broadcast: { self: false } } });
  ch.on("broadcast", { event: "typing" }, async ({ payload }) => { if (!payload || payload.uid === me) return; await profilesFor([payload.uid]); typers.set(payload.uid, Date.now() + 3500); paintTyping(); setTimeout(paintTyping, 3600); }).subscribe();
  const blockedDM = !c.is_group && myBlocks.has(otherOf(c));
  if (blockedDM) { const bn = note("You blocked this person", "Unblock them to send messages."), ub = el("button", "pill", "Unblock"); ub.style.marginTop = "12px"; ub.onclick = async () => { if (await unblockUser(otherOf(c))) route(); }; bn.append(document.createElement("br"), ub); m.append(bn); }
  else {
    const comp = el("div", "mcomp"), ta = el("textarea"), send = el("button", "pill", "Send"), warn = el("div", "msg"), sup = helpBar(); let flagged = false, lastTyped = 0; sup.hidden = true;
    ta.placeholder = "Message"; ta.rows = 1; ta.maxLength = 2000; ta.setAttribute("aria-label", "Message");
    const upd = () => { send.disabled = !ta.value.trim() || flagged; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; };
    ta.oninput = upd; modLive(ta, bad => { flagged = bad; warn.textContent = bad ? MOD_MSG : ""; upd(); }); upd();
    ta.addEventListener("input", () => { sup.hidden = !supportHit(ta.value); if (ta.value.trim() && Date.now() - lastTyped > 2000) { lastTyped = Date.now(); try { ch.send({ type: "broadcast", event: "typing", payload: { uid: me } }); } catch (e) {} } });
    const doSend = async () => { if (send.disabled) return; const body = ta.value.trim();
      if (await modBad(body)) { flagged = true; warn.textContent = MOD_MSG; upd(); return; }
      send.disabled = true; ta.value = ""; upd(); const pend = bubble({ id: "t" + Date.now(), sender_id: me, body, created_at: new Date().toISOString() }, true); list.append(pend); toEnd();
      const { data, error } = await sb.from("messages").insert({ conversation_id: cid, body }).select().single(); pend.remove();
      if (error) { ta.value = body; warn.textContent = isModErr(error) ? MOD_MSG : error.message; upd(); return; }
      warn.textContent = ""; addMsg(data); paintSeen(); toEnd(); };
    send.onclick = doSend; ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); doSend(); } };
    comp.append(ta, send); m.append(sup, comp, warn);
  }
  curThread = { cid, ch, onScroll,
    add: async x => { if (seen.has(x.id)) return; await profilesFor([x.sender_id]); const stick = nearBottom(), mine = x.sender_id === me; addMsg(x); typers.delete(x.sender_id); paintTyping();
      if (stick || mine) { toEnd(); if (!mine) markRead(); } else { behind = true; pill.hidden = false; } paintSeen(); },
    remove: id => { const r = rows.get(id); if (r) { r.row.remove(); rows.delete(id); seen.delete(id); paintSeen(); } },
    read: (u, at) => { reads[u] = at; paintSeen(); },
    catchUp: async () => { const last = Math.max(0, ...[...seen].filter(n => typeof n === "number")); const { data } = await sb.from("messages").select("*").eq("conversation_id", cid).gt("id", last).order("id", { ascending: true }); for (const x of data || []) await curThread.add(x); } };
  window.addEventListener("scroll", onScroll, { passive: true });
  msgs.forEach(addMsg); paintSeen(); toEnd(); markRead();
}

// ---------- icons on action buttons ----------
const BTN_ICONS = [[/^follow$/i, "person_add"], [/^following$/i, "check"], [/^message$/i, "mail"], [/^edit profile$/i, "edit"], [/^(save changes|save)$/i, "check"], [/^cancel$/i, "close"],
  [/^post$/i, "send"], [/^reply$/i, "reply"], [/^send$/i, "send"], [/^preview$/i, "visibility"], [/^edit$/i, "edit"], [/^delete$/i, "delete"], [/^sign in$/i, "login"], [/^(create account|sign up)$/i, "person_add"],
  [/^new message$/i, "edit_square"], [/^new group$/i, "group_add"], [/^create group$/i, "group_add"], [/^members$/i, "group"], [/^(add people|add)$/i, "person_add"], [/^rename$/i, "drive_file_rename_outline"],
  [/^leave group$/i, "logout"], [/^log out/i, "logout"], [/^profile$/i, "person"], [/^verify$/i, "verified"], [/^send code$/i, "mail"], [/^resend code/i, "refresh"], [/^later$/i, "schedule"],
  [/^start$/i, "chat"], [/^unblock$/i, "lock_open"], [/^try again$/i, "refresh"], [/^reset password$/i, "lock_reset"], [/^clear all$/i, "delete_sweep"], [/^(show|hide)$/i, "visibility"], [/^attach$/i, "attach_file"], [/^submit report$/i, "flag"], [/^delete content$/i, "delete"], [/^fix & repost$/i, "edit"], [/^dismiss$/i, "check"], [/^clear profile fields$/i, "cleaning_services"], [/^post fixed version$/i, "publish"], [/^open$/i, "inbox"], [/^resolved$/i, "task_alt"]];
function decorate(root) { if (!root || !root.querySelectorAll) return; const bs = root.matches && root.matches("button") ? [root] : []; root.querySelectorAll("button").forEach(b => bs.push(b));
  for (const b of bs) { if (b.classList.contains("ib") || b.classList.contains("sw") || b.classList.contains("cdot") || b.classList.contains("chip2") || b.querySelector(".ms") || b.closest(".tabs")) continue;
    const t = (b.textContent || "").trim(), hit = BTN_ICONS.find(([re]) => re.test(t)); if (!hit) continue; const i = icon(hit[1]); i.classList.add("bi"); b.prepend(i); b.classList.add("hasic"); } }
new MutationObserver(ms => { for (const m of ms) { if (m.type === "childList") { m.addedNodes.forEach(n => { if (n.nodeType === 1) decorate(n); }); if (m.target.nodeType === 1 && m.target.tagName === "BUTTON") decorate(m.target); }
  else if (m.type === "characterData" && m.target.parentElement) decorate(m.target.parentElement.closest("button") || m.target.parentElement); } }).observe(document.body, { childList: true, subtree: true, characterData: true });
decorate(document.body);
