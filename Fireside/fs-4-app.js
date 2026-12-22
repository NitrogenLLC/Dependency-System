// ---------- reporting ----------
const REPORT_REASONS = [["spam", "Spam or scam"], ["harassment", "Harassment or bullying"], ["hate", "Hate or slurs"], ["sexual", "Sexual or explicit content"], ["violence", "Threats or violence"],
  ["selfharm", "Self-harm or suicide concern"], ["impersonation", "Impersonation"], ["illegal", "Illegal activity"], ["other", "Something else"]];
const REASON_LABEL = Object.fromEntries(REPORT_REASONS); let repCtx = null, repReason = "";
function openReport(kind, ref, label) {
  if (!session) { openAuth("in"); return; }
  repCtx = { kind, ref }; repReason = ""; $("repS").textContent = label; $("repM").textContent = ""; $("repD").value = ""; $("repH").innerHTML = "";
  const box = $("repR"); box.innerHTML = ""; box.className = "reasons";
  REPORT_REASONS.forEach(([k, t]) => { const l = el("label"), i = el("input"); i.type = "radio"; i.name = "repr"; i.value = k;
    i.onchange = () => { repReason = k; $("repH").innerHTML = ""; if (k === "selfharm") $("repH").append(helpBar()); }; l.append(i, el("span", "", t)); box.append(l); });
  $("rep").showModal();
}
async function sendReport() {
  if (!repReason) { $("repM").textContent = "Choose a reason."; return; } const go2 = $("repGo"); go2.disabled = true;
  const { error } = await sb.rpc("report_content", { kind: repCtx.kind, target: String(repCtx.ref), reason: repReason, details: $("repD").value.trim() }); go2.disabled = false;
  if (error) { $("repM").textContent = /function|schema cache/i.test(error.message) ? "Reporting needs the latest fireside-setup.sql in Supabase." : error.message; return; }
  $("rep").close(); toast("Thanks. Our moderators will review this.");
}

// ---------- staff moderation (the database only answers staff) ----------
let repCount = 0, modTab = "open";
const setRdot = n => { repCount = n; document.querySelectorAll(".rdot").forEach(d => { d.hidden = !n; d.textContent = n > 9 ? "9+" : String(n || ""); }); };
async function refreshReports() { if (!(profile && profile.staff)) { setRdot(0); return; } const { count, error } = await sb.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"); if (!error) setRdot(count || 0); }
function staffUI() { const st = !!(profile && profile.staff); $("modsep").hidden = $("modnav").hidden = !st; if (st) refreshReports(); else setRdot(0); }
function onReport() { if (!(profile && profile.staff)) return; if (getRoute() === "moderation" && modTab === "open") route(); else setRdot(repCount + 1); }
const ACTION_LABEL = { delete: "Deleted", fix: "Fixed and reposted", dismiss: "Dismissed", clear_profile: "Profile cleared" };
async function renderModeration() {
  $("pTitle").textContent = "Moderation"; closeThread(); const m = $("main"), my = ++rid;
  if (!session) { $("pTitle").textContent = "Not found"; m.innerHTML = ""; m.append(note("Page not found", "")); return; }
  m.innerHTML = SK.repeat(2); const { data: ok } = await sb.rpc("is_staff"); if (my !== rid) return; m.innerHTML = "";
  if (ok !== true) { $("pTitle").textContent = "Not found"; m.append(note("Page not found", "")); return; }
  const top = el("div", "mtop"), tOpen = el("button", "pill" + (modTab === "open" ? "" : " ghost"), "Open"), tDone = el("button", "pill" + (modTab === "done" ? "" : " ghost"), "Resolved");
  top.append(el("span", "betatag", "Staff"), tOpen, tDone); m.append(top); tOpen.onclick = () => { modTab = "open"; route(); }; tDone.onclick = () => { modTab = "done"; route(); };
  let q = sb.from("reports").select("*"); q = modTab === "open" ? q.eq("status", "open").order("created_at", { ascending: true }) : q.neq("status", "open").order("resolved_at", { ascending: false });
  const { data, error } = await q.limit(150); if (my !== rid) return;
  if (error) { m.append(note("Reports need setup", "Run the latest fireside-setup.sql in Supabase.")); return; }
  if (modTab === "open") setRdot(data.length);
  if (!data.length) { m.append(note(modTab === "open" ? "All clear" : "Nothing resolved yet", modTab === "open" ? "No open reports right now." : "Resolved reports will be listed here.")); return; }
  const ids = new Set(); data.forEach(r => [r.reporter_id, r.target_user_id, r.resolved_by].forEach(i => i && ids.add(i)));
  (data.flatMap(r => Array.isArray(r.context) ? r.context.map(c => c.sender) : [])).forEach(i => i && ids.add(i)); await profilesFor([...ids]); if (my !== rid) return;
  const groups = new Map(); data.forEach(r => { const k = r.kind + "|" + r.target_ref + "|" + (r.status === "open" ? "o" : r.resolved_at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  groups.forEach(list => m.append(reportCard(list)));
}
function reportCard(list) {
  const r = list[0], card = el("div", "rcard"), head = el("div", "rhead"), tu = PROF[r.target_user_id], who = el("div", "rwho"), reporters = list.map(x => PROF[x.reporter_id] ? "@" + PROF[x.reporter_id].username : "deleted account").join(", ");
  head.append(el("span", "rkind", { post: "Post", message: "Direct message", profile: "Profile" }[r.kind]));
  [...new Set(list.map(x => x.reason))].forEach(k => head.append(el("span", "rchip", REASON_LABEL[k] || k)));
  head.append(el("span", "rtime", list.length + (list.length === 1 ? " report" : " reports") + " \u00b7 " + ago(r.created_at)));
  const ua = el("a", "", tu ? "@" + tu.username : "unknown"); ua.href = "#"; ua.onclick = e => { e.preventDefault(); if (tu) go("profile/" + tu.username); };
  who.append("Reported user: ", ua, "  \u00b7  Reported by: " + reporters); card.append(head, who, el("div", "rsnap", r.snapshot || "(empty)"));
  if (Array.isArray(r.attachments) && r.attachments.length) card.append(el("div", "rdet", "Attached YouTube video: " + r.attachments.map(a => "youtu.be/" + a.id + (Array.isArray(a.warn) ? (a.warn.length ? " [declared: " + a.warn.join(", ") + "]" : " [declared clear]") : " [not content-checked]")).join(", ")));
  list.filter(x => x.details).forEach(x => card.append(el("div", "rdet", "\u201c" + x.details + "\u201d \u2014 " + (PROF[x.reporter_id] ? "@" + PROF[x.reporter_id].username : "reporter"))));
  if (Array.isArray(r.context) && r.context.length) { const d = el("details", "rctx"); d.append(el("summary", "", "Conversation context (" + r.context.length + " earlier messages)"));
    r.context.forEach(c => d.append(el("div", "rdet", (PROF[c.sender] ? "@" + PROF[c.sender].username : "someone") + ": " + c.body))); card.append(d); }
  if (r.kind === "post" && r.status === "open") { const o = el("a", "", "Open post"); o.href = "#"; o.onclick = e => { e.preventDefault(); go("post/" + r.target_ref); }; card.append(o); }
  if (r.status !== "open") { card.append(el("div", "rres", (r.status === "dismissed" ? "Dismissed" : ACTION_LABEL[r.action] || "Actioned") + " by " + (PROF[r.resolved_by] ? "@" + PROF[r.resolved_by].username : "staff") + (r.resolved_at ? " \u00b7 " + ago(r.resolved_at) : "") + (r.staff_note ? " \u2014 " + r.staff_note : ""))); return card; }
  const noteIn = el("input"), act = el("div", "ract"), msg = el("div", "msg"), fixBox = el("div"); noteIn.placeholder = "Staff note (optional)"; noteIn.maxLength = 300; noteIn.setAttribute("aria-label", "Staff note");
  const run = async (a, extra) => { card.querySelectorAll("button").forEach(b => b.disabled = true); msg.textContent = "";
    const { error } = await sb.rpc("resolve_report", { rid: r.id, act: a, note: noteIn.value.trim(), new_body: extra && extra.body != null ? extra.body : null, strip: !!(extra && extra.strip) });
    if (error) { msg.textContent = error.message; card.querySelectorAll("button").forEach(b => b.disabled = false); return; }
    card.replaceChildren(el("div", "rres", "Resolved: " + ACTION_LABEL[a])); setTimeout(() => card.remove(), 1400); refreshReports(); };
  const mk = (txt, cls, fn) => { const b = el("button", "pill " + cls, txt); b.onclick = fn; return b; };
  if (r.kind === "profile") act.append(mk("Clear profile fields", "ghost danger", () => run("clear_profile")));
  else {
    const del = mk("Delete content", "ghost danger", () => { if (!del.dataset.s) { del.dataset.s = 1; del.textContent = "Click again to delete"; setTimeout(() => { delete del.dataset.s; del.textContent = "Delete content"; }, 3000); return; } run("delete"); });
    const fix = mk("Fix & repost", "ghost", () => { if (fixBox.childNodes.length) { fixBox.innerHTML = ""; return; }
      const ta = el("textarea"), strip = el("input"), sl = el("label", "chk"), go2 = mk("Post fixed version", "", () => run("fix", { body: ta.value, strip: strip.checked }));
      ta.value = r.snapshot || ""; ta.maxLength = r.kind === "post" ? 1000 : 2000; ta.rows = 4; ta.setAttribute("aria-label", "Fixed text"); strip.type = "checkbox";
      sl.append(strip, el("span", "", "Also remove the attached video")); fixBox.append(el("div", "rdet", "Edit out the problem. The fixed text replaces the original and is marked (Moderated)."), ta);
      if (r.kind === "post" && Array.isArray(r.attachments) && r.attachments.length) fixBox.append(sl); fixBox.append(go2); ta.focus(); });
    act.append(del, fix); }
  act.append(mk("Dismiss", "ghost", () => run("dismiss"))); card.append(fixBox, noteIn, act, msg); return card;
}

// ---------- attachments (📎) ----------
function openAttachMenu(anchor, canYT, onYT) {
  document.querySelectorAll(".amenu").forEach(x => x.remove());
  const mn = el("div", "amenu"), item = (ico, text, on, soon, locked) => { const b = el("button", "ai"); b.type = "button"; b.append(icon(ico), el("span", "", text));
    if (soon) { b.disabled = true; b.append(el("em", "", "Coming soon")); } else if (locked) { b.disabled = true; b.title = "Only Verified accounts can attach videos"; b.append(el("em", "", "Verified only")); } else b.onclick = () => { mn.remove(); on(); }; return b; };
  mn.append(item("smart_display", "Embed YouTube Video", onYT, false, false), item("gif_box", "Attach GIF", null, true), item("image", "Attach an Image", null, true), item("videocam", "Attach a Video", null, true));
  const r = anchor.getBoundingClientRect(); mn.style.left = Math.max(8, Math.min(r.left, innerWidth - 276)) + "px"; mn.style.top = (r.bottom + 6) + "px"; document.body.append(mn);
  setTimeout(() => document.addEventListener("click", function close(e) { if (!mn.contains(e.target)) { mn.remove(); document.removeEventListener("click", close); } }), 0);
}

// ---------- account menu ----------
async function signOut() { await sb.auth.signOut(); go("home"); }
function renderChip() {
  const c = $("chip"); c.innerHTML = "";
  if (session) { const b = el("button", "chip"); b.append(av(myName(), profile && profile.avatar, profile && profile.avatar_bg));
    const t = el("div"); t.append(el("b", "", dn(profile)), el("small", "", "@" + myName())); b.append(t, icon("more_horiz")); b.lastChild.classList.add("more"); b.onclick = openMenu; c.append(b); }
  else { const w = el("div", "authbtns"), a = el("button", "pill", "Sign in"), s = el("button", "pill ghost", "Create account"); a.style.height = s.style.height = "44px"; a.onclick = () => openAuth("in"); s.onclick = () => openAuth("up"); w.append(a, s); c.append(w); }
}
function openMenu() {
  const m = $("menu"); if (!m.hidden) { m.hidden = true; return; } m.innerHTML = "";
  const add = (ic, text, fn, cls) => { const b = el("button", cls || ""); b.append(icon(ic), el("span", "", text)); b.onclick = () => { m.hidden = true; fn(); }; m.append(b); };
  if (session) { const h = el("div", "mh"), t = el("div"); t.append(el("b", "", dn(profile)), el("small", "", "@" + myName())); h.append(av(myName(), profile && profile.avatar, profile && profile.avatar_bg), t); m.append(h);
    add("person", "View profile", () => go("profile")); add("groups", "Camps", () => go("communities")); add("insights", "Analytics", () => go("analytics")); add("tune", "Edit profile & settings", () => go("settings"));
    if (profile && profile.staff) { m.append(document.createElement("hr")); add("shield_person", "Moderation", () => go("moderation")); } m.append(document.createElement("hr")); add("logout", "Log out @" + myName(), signOut, "out"); }
  else { add("groups", "Camps", () => go("communities")); add("login", "Sign in", () => openAuth("in")); add("person_add", "Create account", () => openAuth("up")); }
  m.append(legalBox("lg mlg"));
  m.hidden = false;
}
document.addEventListener("click", e => { if (!e.target.closest("#menu,#chip,#bMenu")) $("menu").hidden = true; });

function banner() {
  const d = document.createElement("div"); d.className = "join"; d.style.flexWrap = "wrap";
  d.innerHTML = '<div style="flex:1;min-width:200px"><b>Verify your email (recommended)</b><div style="color:var(--dim)">Get a verified check and keep your account recoverable.</div><div class="msg" id="vMsg" role="alert" style="margin:6px 0 0"></div></div><span id="vAct" style="display:flex;gap:8px"></span>';
  const act = d.querySelector("#vAct"), msg = d.querySelector("#vMsg");
  const mk = (t, c, f) => { const b = document.createElement("button"); b.className = "pill " + c; b.textContent = t; b.onclick = f; return b; };
  const later = mk("Later", "ghost", () => { dismissed = true; renderMain(); });
  const send = mk("Send code", "", async () => {
    send.disabled = true; msg.textContent = "";
    const { error } = await sb.auth.signInWithOtp({ email: session.user.email, options: { shouldCreateUser: false } });
    if (error) { msg.textContent = error.message; send.disabled = false; return; }
    const inp = document.createElement("input"); inp.placeholder = "6-digit code"; inp.inputMode = "numeric"; inp.maxLength = 6; inp.autocomplete = "one-time-code"; inp.oninput = () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); };
    inp.style.cssText = "background:none;border:1px solid var(--line);border-radius:999px;padding:0 14px;height:36px;width:150px;color:var(--text)";
    const go = mk("Verify", "", async () => {
      if (inp.value.length !== 6) { msg.textContent = "Enter the 6-digit code from your email."; return; }
      go.disabled = true; msg.textContent = "";
      const v = await sb.auth.verifyOtp({ email: session.user.email, token: inp.value, type: "email" });
      if (v.error) { msg.textContent = v.error.message; go.disabled = false; return; }
      await sb.rpc("mark_verified"); await loadProfile(); renderMain(); loadPosts();
    });
    act.innerHTML = ""; act.append(inp, go, later);
  });
  act.append(send, later); return d;
}


// New post / reply / quote / community post. opts: { quote, community, scope, onDone }. A new field on a post
// must be added to: post(), getState()/setState() (drafts) and the reset.
function composer(parent, opts) {
  opts = opts || {}; const quote = opts.quote || null, thr = !parent && !quote, uid = session ? session.user.id : "anon", scope = opts.scope || (parent ? "r:" + parent : "home"), AKEY = "fs_auto_" + uid + "_" + scope, MAXP = 10;
  const c = document.createElement("div"); c.className = "comp"; c.append(av(myName(), profile && profile.avatar, profile && profile.avatar_bg));
  const b = document.createElement("div"); b.className = "body";
  b.innerHTML = `<textarea ${quote ? "" : 'id="body" '}rows="2" placeholder="${quote ? "Add a comment" : parent ? "Post your reply" : "What's happening?"}" aria-label="Post text"></textarea>
   <div class="prev md" id="pv" hidden></div>
   <div class="qslot"></div>
   <div class="pbuild" hidden></div>
   <div class="parts"></div>
   <div class="ctools" id="ctools"></div>
   <div class="atts" id="atts"></div>
   <div class="bar"><button class="ib" id="att" type="button" title="Attach" aria-label="Attach"><span class="ms">attach_file</span></button><button class="ib" id="spl" type="button" title="Spoiler: hide text with ||like this||" aria-label="Spoiler"><span class="ms">visibility_off</span></button>${thr ? '<button class="ib" id="pol" type="button" title="Add a poll" aria-label="Add a poll"><span class="ms">poll</span></button><button class="ib" id="thr" type="button" title="Add another post (thread)" aria-label="Add to thread"><span class="ms">add_comment</span></button>' : ""}<button class="ib" id="drf" type="button" title="Drafts" aria-label="Drafts"><span class="ms">draft</span></button><span class="dsv"></span><button class="t" id="tg" type="button">Preview</button><span class="cnt" id="cnt"></span><button class="pill" id="send">${parent ? "Reply" : quote ? "Post" : "Post"}</button></div>
   <div class="msg" id="pMsg" role="alert"></div>`;
  c.append(b);
  const ta = b.querySelector("textarea"), pvw = b.querySelector("#pv"), cnt = b.querySelector("#cnt"), send = b.querySelector("#send"), tg = b.querySelector("#tg"), msg = b.querySelector("#pMsg"), dsv = b.querySelector(".dsv"), partsBox = b.querySelector(".parts"), pb = b.querySelector(".pbuild");
  let flagged = false, pvv = false, curTa = ta, cont = null, pollOn = false, popts = ["", ""], pdur = "1d", loadingState = false, st = 0, dsT = 0; const attach = [], extra = [];
  b.addEventListener("focusin", e => { if (e.target.tagName === "TEXTAREA") curTa = e.target; });
  if (quote) b.querySelector(".qslot").append(quoteCard(quote, quote.id));
  const autosize = t => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 300) + "px"; };
  const getState = () => ({ p: [ta.value, ...extra.map(x => x.ta.value)], poll: pollOn ? { o: popts.slice(), d: pdur } : null, att: attach.slice() });
  const isEmpty = s => !s.p.some(x => x.trim()) && !s.att.length && !(s.poll && s.poll.o.some(x => x.trim()));
  const schedSave = () => { if (loadingState || !session) return; clearTimeout(st); st = setTimeout(() => { const s = getState(); if (isEmpty(s)) safeStorage.removeItem(AKEY); else { safeStorage.setItem(AKEY, JSON.stringify(s)); dsv.textContent = "Draft saved"; clearTimeout(dsT); dsT = setTimeout(() => dsv.textContent = "", 1600); } }, 600); };
  const renumber = () => extra.forEach((x, i) => x.w.querySelector(".plab").textContent = "Post " + (i + 2) + " of " + (extra.length + 1));
  const upd = () => { const n = ta.value.length; cnt.textContent = n + "/" + MAX; cnt.className = "cnt" + (n > MAX ? " over" : "");
    let ok = !!(ta.value.trim() || attach.length) && n <= MAX && !flagged;
    if (quote && !ta.value.trim()) ok = false;
    if (pollOn && (!ta.value.trim() || popts.filter(s => s.trim()).length < 2)) ok = false;
    extra.forEach(x => { const l = x.ta.value.length; x.cn.textContent = l + "/" + MAX; if (!x.ta.value.trim() || l > MAX || x.flagged) ok = false; autosize(x.ta); });
    send.disabled = !ok; autosize(ta); schedSave(); };
  tg.onclick = () => { pvv = !pvv; ta.hidden = pvv; pvw.hidden = !pvv; tg.textContent = pvv ? "Edit" : "Preview";
    if (pvv) pvw.innerHTML = ta.value.trim() ? md(ta.value) : '<span style="color:var(--dim)">Nothing to preview.</span>'; };
  ta.oninput = upd; modLive(ta, bad => { flagged = bad; msg.textContent = bad ? MOD_MSG : ""; upd(); });
  attachMentions(ta, b); const sup = helpBar(); sup.hidden = true; b.append(sup); ta.addEventListener("input", () => { sup.hidden = !supportHit(ta.value); });
  const tools = b.querySelector("#ctools"); tools.append(el("span", "clbl", "Text color"));
  TCOLORS.forEach(([k, hex]) => { const bt = el("button", "cdot"); bt.type = "button"; bt.title = "Color text " + k; bt.setAttribute("aria-label", "Color text " + k); bt.style.background = hex;
    bt.onclick = () => { const t = curTa, a = t.selectionStart, z = t.selectionEnd, sel = t.value.slice(a, z), ins = "[c=" + k + "]" + sel + "[/c]"; t.setRangeText(ins, a, z, "end"); if (!sel) t.setSelectionRange(a + ins.length - 4, a + ins.length - 4); t.focus(); t.dispatchEvent(new Event("input")); };
    tools.append(bt); });
  let commId = opts.community ? opts.community.id : null; const commList = [...myComms.values()].filter(x => x.status === "active").map(x => COMM.get(x.community_id)).filter(Boolean);
  if (thr && !opts.community && commList.length) { const cs = el("select", "csel"), o0 = el("option", "", "Everyone"); o0.value = ""; cs.setAttribute("aria-label", "Post to"); cs.append(o0); commList.forEach(c2 => { const o = el("option", "", (c2.icon || "") + " c/" + c2.slug); o.value = c2.id; cs.append(o); }); cs.onchange = () => { commId = cs.value || null; }; tools.append(el("span", "clbl", "Post to"), cs); }
  else if (opts.community) tools.append(el("span", "clbl", "Posting in c/" + opts.community.slug));
  b.querySelector("#spl").onclick = () => { const t = curTa, a = t.selectionStart, z = t.selectionEnd, sel = t.value.slice(a, z); t.setRangeText("||" + sel + "||", a, z, "end"); if (!sel) t.setSelectionRange(a + 2, a + 2); t.focus(); t.dispatchEvent(new Event("input")); };
  // attachments (YouTube)
  const atts = b.querySelector("#atts"), attBtn = b.querySelector("#att"), canYT = true;
  const drawAtts = () => { atts.innerHTML = ""; attach.forEach((v, i) => { const w = el("div", "attitem"), x = iconBtn("close", "Remove attachment"); x.classList.add("attx"); x.onclick = () => { attach.splice(i, 1); drawAtts(); upd(); }; w.append(ytEmbed(v), x); atts.append(w); }); };
  const ytPanel = () => { if (b.querySelector(".ytflow")) return; if (attach.length >= 2) { msg.textContent = "You can attach up to 2 videos."; return; }
    const fl = ytFlow(v => { if (attach.some(a => a.id === v.id)) { msg.textContent = "That video is already attached."; return false; } msg.textContent = ""; attach.push(v); drawAtts(); upd(); return true; }, () => fl.remove()); atts.before(fl); };
  attBtn.onclick = e => { e.stopPropagation(); openAttachMenu(attBtn, canYT, ytPanel); };
  // poll builder
  const POLL_DUR = { "1h": 3600e3, "6h": 21600e3, "1d": 86400e3, "3d": 259200e3, "7d": 604800e3 }, POLL_LBL = { "1h": "1 hour", "6h": "6 hours", "1d": "1 day", "3d": "3 days", "7d": "7 days" };
  const drawPoll = () => { pb.innerHTML = ""; pb.hidden = !pollOn; if (!pollOn) return;
    const hd = el("div", "phd"), x = iconBtn("close", "Remove poll"); x.onclick = () => { pollOn = false; drawPoll(); upd(); }; hd.append(el("b", "", "Poll"), x); pb.append(hd);
    popts.forEach((v, i) => { const r = el("div", "prow"), inp = el("input"); inp.maxLength = 80; inp.value = v; inp.placeholder = "Option " + (i + 1); inp.setAttribute("aria-label", "Poll option " + (i + 1)); inp.oninput = () => { popts[i] = inp.value; upd(); }; r.append(inp);
      if (popts.length > 2) { const rm = iconBtn("close", "Remove option"); rm.onclick = () => { popts.splice(i, 1); drawPoll(); upd(); }; r.append(rm); } pb.append(r); });
    const r2 = el("div", "row2"); if (popts.length < 4) { const ad = el("button", "swap", "+ Add option"); ad.type = "button"; ad.onclick = () => { popts.push(""); drawPoll(); upd(); }; r2.append(ad); }
    const sel = el("select"); sel.setAttribute("aria-label", "Poll length"); Object.keys(POLL_DUR).forEach(k => { const o = el("option", "", POLL_LBL[k]); o.value = k; if (k === pdur) o.selected = true; sel.append(o); }); sel.onchange = () => { pdur = sel.value; schedSave(); };
    r2.append(el("span", "", "Poll length"), sel); pb.append(r2); };
  const polBtn = b.querySelector("#pol"); if (polBtn) polBtn.onclick = () => { pollOn = !pollOn; if (pollOn && !ta.value.trim()) ta.placeholder = "Ask a question\u2026"; drawPoll(); upd(); };
  // thread parts
  const addPart = txt => { if (extra.length >= MAXP - 1) { msg.textContent = "Threads can have up to " + MAXP + " posts."; return null; }
    const w = el("div", "part"), t = el("textarea"), foot = el("div", "pfoot"), cn2 = el("span", "cnt"), rm = iconBtn("close", "Remove this post"), lab = el("span", "plab");
    t.rows = 2; t.placeholder = "Add another post to the thread"; t.setAttribute("aria-label", "Thread post"); t.value = txt || ""; const x = { w, ta: t, cn: cn2, flagged: false }; extra.push(x);
    t.oninput = upd; modLive(t, bad => { x.flagged = bad; msg.textContent = (bad || flagged || extra.some(y => y.flagged)) ? MOD_MSG : ""; upd(); });
    rm.onclick = () => { extra.splice(extra.indexOf(x), 1); w.remove(); renumber(); upd(); };
    foot.append(lab, cn2, rm); w.append(t, foot); partsBox.append(w); attachMentions(t, w); renumber(); upd(); return x; };
  const thrBtn = b.querySelector("#thr"); if (thrBtn) thrBtn.onclick = () => { const x = addPart(); if (x) x.ta.focus(); };
  // state / drafts
  const setState = s => { loadingState = true; ta.value = (s.p && s.p[0]) || ""; extra.length = 0; partsBox.innerHTML = "";
    if (thr) { (s.p || []).slice(1).forEach(t => addPart(t)); pollOn = !!s.poll; popts = pollOn ? (s.poll.o || ["", ""]).slice(0, 4) : ["", ""]; while (popts.length < 2) popts.push(""); pdur = pollOn && POLL_DUR[s.poll.d] ? s.poll.d : "1d"; } else pollOn = false;
    attach.length = 0; (s.att || []).slice(0, 2).forEach(v => { if (v && /^[A-Za-z0-9_-]{11}$/.test(v.id || "") && Array.isArray(v.warn)) attach.push({ id: v.id, t: +v.t || 0, warn: v.warn.filter(k => YT_WARN[k]) }); }); drawAtts(); drawPoll(); loadingState = false; upd(); };
  const resetAll = () => { loadingState = true; ta.value = ""; extra.length = 0; partsBox.innerHTML = ""; pollOn = false; popts = ["", ""]; attach.length = 0; drawAtts(); drawPoll(); cont = null; loadingState = false; safeStorage.removeItem(AKEY); upd(); };
  b.querySelector("#drf").onclick = e => { e.stopPropagation(); const n = loadDrafts().length;
    popMenu(e.currentTarget, [{ ico: "save", text: "Save as draft", off: isEmpty(getState()), fn: () => { const s = getState(); if (isEmpty(s)) return; const arr = loadDrafts(); arr.unshift({ id: Date.now() + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), s }); saveDrafts(arr); resetAll(); toast("Draft saved"); } },
      { ico: "folder_open", text: "Open drafts", em: n ? String(n) : "", fn: () => openDrafts(setState) }]); };
  try { const sv = JSON.parse(safeStorage.getItem(AKEY) || "null"); if (sv && sv.p && !isEmpty(sv)) { setState(sv); dsv.textContent = "Draft restored"; setTimeout(() => dsv.textContent = "", 2200); } } catch (e) {}
  upd();
  const friendly = e => isModErr(e) ? MOD_MSG : /attachments|posts_has_content/i.test(e.message) ? "Attachments need the latest fireside-setup.sql in Supabase." : /quote_of|thread_root|polls|poll_votes|poll_|community_id/i.test(e.message) ? "Run fireside-update-2.sql in Supabase to enable quotes, threads and polls." : String(e.message).replace(/this community|the community/gi, "this camp");
  const post = async () => { if (send.disabled) return; send.disabled = true; msg.textContent = "";
    const texts = [ta.value.trim(), ...extra.map(x => x.ta.value.trim())], po = pollOn ? popts.map(s => s.trim()).filter(Boolean) : null;
    if (await modBad(texts.join("\n\n") + (po ? "\n\n" + po.join("\n") : ""))) { flagged = true; msg.textContent = MOD_MSG; upd(); return; }
    let root = cont ? cont.root : null, prev = cont ? cont.prev : null, firstId = null, done = 0;
    for (let i = 0; i < texts.length; i++) {
      const row = { body: texts[i] }, first = i === 0 && !cont;
      if (prev) { row.parent_id = prev; row.thread_root = root; } else if (parent) row.parent_id = parent;
      if (first) { if (quote) row.quote_of = quote.id; if (attach.length) row.attachments = attach.map(v => ({ type: "youtube", id: v.id, t: v.t || 0, warn: v.warn, v: 2 })); if (commId) row.community_id = commId; }
      const { data: ins, error } = await sb.from("posts").insert(row).select("id").single();
      if (error) { const em = friendly(error);
        if (done) { const rest = texts.slice(i); loadingState = true; ta.value = rest[0]; extra.length = 0; partsBox.innerHTML = ""; rest.slice(1).forEach(t => addPart(t)); pollOn = false; attach.length = 0; drawAtts(); drawPoll(); loadingState = false; cont = { root, prev };
          msg.textContent = "Posted " + done + " of " + texts.length + ". " + em + " Press Post to retry the rest."; loadPosts(); } else msg.textContent = em;
        upd(); return; }
      done++; if (first) firstId = ins.id; if (!root && texts.length > 1) root = ins.id; prev = ins.id;
      if (first && po) { const pr = await sb.from("polls").insert({ post_id: ins.id, options: po, ends_at: new Date(Date.now() + POLL_DUR[pdur]).toISOString() });
        if (pr.error) { await sb.from("posts").delete().eq("id", ins.id); msg.textContent = "Poll could not be created: " + friendly(pr.error); upd(); return; } }
    }
    const wasParent = !!parent; resetAll(); if (firstId) freshId = firstId; const sl = parent ? "Reply" : "Post"; send.textContent = "\u2713 Posted"; send.classList.add("done"); setTimeout(() => { send.textContent = sl; send.classList.remove("done"); }, 1200);
    if (pvv) tg.click();
    if (opts.onDone) { opts.onDone(firstId); return; }
    if (commId) { const tc = COMM.get(commId); if (tc) { toast("Posted in c/" + tc.slug); go("community/" + tc.slug); return; } }
    if (wasParent) { await addReply(parent, firstId, c); loadPostsSoon(); return; } await loadPosts();
    if (firstId && !posts.some(x => x.id === firstId)) msg.textContent = "Posted, but the feed can't read it back. Run fireside-setup.sql in Supabase.";
  };
  send.onclick = post; ta.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) post(); };
  return c;
}

let rstep = 0;
function openAuth(m) { mode = m; rstep = 0; const up = m === "up", rs = m === "reset";
  $("aTitle").textContent = up ? "Create your account" : rs ? "Reset your password" : "Sign in to Fireside";
  $("aSub").textContent = up ? "Pick a callsign. It's how others see you." : rs ? "We'll email you a one-time code." : "Welcome back to the fire.";
  $("nameWrap").hidden = !up; $("codeWrap").hidden = true; $("aResend").hidden = true; $("aPassL").hidden = $("aPass").hidden = rs; $("aForgot").hidden = m !== "in";
  $("aPassL").textContent = "Password"; $("aPass").autocomplete = up ? "new-password" : "current-password";
  $("aGo").textContent = up ? "Sign up" : rs ? "Send code" : "Sign in";
  $("aSwap").textContent = up ? "I have an account" : rs ? "Back to sign in" : "Create an account";
  $("aMsg").textContent = ""; $("aMsg").style.color = "";
  if (!$("auth").open) $("auth").showModal(); }
$("aCode").oninput = e => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6); };
let cdT; function startCooldown() { const b = $("aResend"); let n = 30; b.disabled = true; clearInterval(cdT);
  cdT = setInterval(() => { n--; if (n <= 0) { clearInterval(cdT); b.disabled = false; b.textContent = "Resend code"; } else b.textContent = "Resend code in " + n + "s"; }, 1000); b.textContent = "Resend code in 30s"; }
$("aResend").onclick = async () => { const email = $("aEmail").value.trim(), msg = $("aMsg"); msg.style.color = ""; msg.textContent = "";
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) { msg.textContent = error.message; return; } msg.style.color = "var(--ok)"; msg.textContent = "New code sent."; startCooldown(); };
$("aSwap").onclick = () => openAuth(mode === "in" ? "up" : "in");
$("aForgot").onclick = () => openAuth("reset");
$("aCancel").onclick = () => $("auth").close();
$("aGo").onclick = async () => {
  const email = $("aEmail").value.trim(), password = $("aPass").value, msg = $("aMsg"); msg.textContent = ""; msg.style.color = ""; let res;
  if (mode === "reset") {
    if (!email) { msg.textContent = "Enter your email."; return; }
    if (rstep === 0) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (error) { msg.textContent = error.message; return; }
      rstep = 1; $("codeWrap").hidden = false; $("aResend").hidden = false; startCooldown(); $("aCode").focus(); $("aPass").hidden = $("aPassL").hidden = false;
      $("aPassL").textContent = "New password (6+ characters)"; $("aPass").autocomplete = "new-password"; $("aGo").textContent = "Reset password";
      msg.style.color = "var(--ok)"; msg.textContent = "Code sent. Check your email."; return;
    }
    if (password.length < 6) { msg.textContent = "Password must be at least 6 characters."; return; }
    const code = $("aCode").value.replace(/\D/g, "");
    if (code.length !== 6) { msg.textContent = "Enter the 6-digit code from your email."; return; }
    const v = await sb.auth.verifyOtp({ email, token: code, type: "email" });
    if (v.error) { msg.textContent = v.error.message; return; }
    const u = await sb.auth.updateUser({ password });
    if (u.error) { msg.textContent = u.error.message; return; }
    await sb.rpc("mark_verified"); $("auth").close(); await loadProfile(); renderMain(); return;
  }
  if (mode === "up") { const username = $("aName").value.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) { msg.textContent = "Callsign must be 3-20 letters, numbers or _."; return; }
    if (await modBad(username)) { msg.textContent = "That callsign isn't allowed. Please pick another."; return; }
    res = await sb.auth.signUp({ email, password, options: { data: { username }, ...(location.protocol.startsWith("http") ? { emailRedirectTo: location.origin + location.pathname } : {}) } });
    if (!res.error && !res.data.session) { msg.style.color = "var(--ok)"; msg.textContent = "Check your email to confirm, then sign in."; return; }
  } else res = await sb.auth.signInWithPassword({ email, password });
  if (res.error) msg.textContent = res.error.message; else $("auth").close(); };


$("q").oninput = e => { q = e.target.value; if (getRoute().split("/")[0] !== "search") go("search"); else route(); };
document.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const p = b.dataset.p; if ((p === "profile" || p === "settings" || p === "messages" || p === "notifications" || p === "moderation") && !session) { openAuth("in"); return; } go(p); });
$("bMenu").onclick = openMenu;
$("repC").onclick = () => $("rep").close(); $("repGo").onclick = sendReport;
$("docX").onclick = () => $("doc").close(); $("doc").addEventListener("click", e => { if (e.target === $("doc")) $("doc").close(); });
setInterval(() => { if (session && !document.hidden) { refreshUnread(); refreshNotifs(); refreshReports(); } }, 60000); window.addEventListener("focus", () => { refreshUnread(); refreshNotifs(); });
$("foot").append(legalBox("lg"));
$("tAll").onclick = () => setTab("all"); $("tFol").onclick = () => setTab("following");
const compose = () => { if (!session) { openAuth("in"); return; } go("home"); setTimeout(() => { const t = $("body"); if (t) t.focus(); }, 60); };
$("nPost").onclick = $("fab").onclick = compose;
$("draftsX").onclick = () => $("drafts").close(); $("histX").onclick = () => $("hist").close(); $("anaX").onclick = () => $("ana").close(); $("cdX").onclick = () => $("cdlg").close(); $("qX").onclick = () => $("qdlg").close();

(async function () {
  renderChip(); $("main").innerHTML = '<div class="sk"></div>'.repeat(3);
  const { data } = await sb.auth.getSession(); session = data.session; await supportReady;
  await loadProfile(); await loadFollowing(); await loadBlocks(); await loadMyCommunities(); route(); loadPosts(); refreshUnread(); refreshNotifs();
  sb.auth.onAuthStateChange(async (_e, s) => { const ch = s?.user?.id !== session?.user?.id; session = s;
    if (ch) { myLikes.clear(); myFollowing.clear(); myBlocks.clear(); sugCache = null; feedTab = "all"; fposts = null; await loadProfile(); await loadFollowing(); await loadBlocks(); await loadMyCommunities(); route(); loadPosts(); refreshUnread(); refreshNotifs(); } });
  sb.channel("fireside")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, e => onMsg(e.new))
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, e => onMsgDel(e.old))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members" }, e => onRead(e.new))
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, e => onNotif(e.new))
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "reports" }, () => onReport())
    .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, e => { const r = e.new || {}; if (/^community\//.test(getRoute()) && !r.parent_id) refreshCommFeed();
      if (e.eventType === "INSERT" && r.parent_id) { if (!(session && r.user_id === session.user.id)) bump("reply", r.parent_id, 1); return; }
      loadPostsSoon(); })
    .on("postgres_changes", { event: "*", schema: "public", table: "likes" }, e => { const r = (e.new && e.new.post_id) ? e.new : (e.old || {});
      if (!r.post_id || (session && r.user_id === session.user.id)) return; bump("like", r.post_id, e.eventType === "DELETE" ? -1 : 1); })
    .subscribe(st => { if (st === "SUBSCRIBED") { if (wasDown) { wasDown = false; if (curThread) curThread.catchUp(); refreshUnread(); refreshNotifs(); loadPosts(); } } else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") wasDown = true; });
})();
