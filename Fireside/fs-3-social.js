// ---------- community notes ----------
let notesJump = false, notesOff = false, noteQ = new Map(), noteTm = null; const noteCache = new Map(), NOTE_MIN = 20, NOTE_MAX = 500, NOTE_TTL = 60000;
// True only when a table/function is missing (SQL not run). Never match "violates row-level security ... relation".
const notesMissing = e => !!e && /does not exist|schema cache|Could not find/i.test(e.message || "");
const safeUrl = u => /^https?:\/\/[^\s]+$/i.test(u || "") ? u : "";
function noteBox(n) {
  const b = el("div", "cnb"), h = el("div", "cnb-h"); h.append(icon("sticky_note_2"), "Readers added context");
  b.append(h, el("div", "cnb-t", n.body));
  const su = safeUrl(n.source_url); if (su) { const s = el("div", "cnb-s"), a = el("a", "", "Source: " + su.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 60)); a.href = su; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; s.append(a); b.append(s); }
  b.append(el("div", "cnb-f", "Rated helpful by " + n.helpful_count + (n.helpful_count === 1 ? " person" : " people") + " \u00b7 Click to see all notes and rate")); return b;
}
function queueNote(pid, host) {
  if (notesOff) return; const c = noteCache.get(pid);
  if (c && Date.now() - c.t < NOTE_TTL) { if (c.n) host.append(noteBox(c.n)); return; }
  if (!noteQ.has(pid)) noteQ.set(pid, new Set()); noteQ.get(pid).add(host); clearTimeout(noteTm); noteTm = setTimeout(flushNotes, 40);
}
async function flushNotes() {
  const q = noteQ; noteQ = new Map(); const ids = [...q.keys()]; if (!ids.length) return;
  const { data, error } = await sb.from("community_notes_v").select("id,post_id,body,source_url,helpful_count").in("post_id", ids).eq("status", "helpful").order("helpful_count", { ascending: false });
  if (error) { if (notesMissing(error)) notesOff = true; return; }
  const by = {}; (data || []).forEach(n => { if (!by[n.post_id]) by[n.post_id] = n; });
  ids.forEach(id => noteCache.set(id, { n: by[id] || null, t: Date.now() }));
  q.forEach((hosts, id) => { const n = by[id]; if (n) hosts.forEach(h => { if (h.isConnected && !h.firstChild) h.append(noteBox(n)); }); });
}
function notesPanel(p) {
  const box = el("section", "cnp"); box.id = "cnotes";
  const h = el("div", "cnp-h"); h.append(icon("sticky_note_2"), el("b", "", "Community notes")); box.append(h, el("div", "cnp-sub", "Add context that helps people understand this post. A note appears on the post once enough people rate it helpful."));
  const list = el("div"), form = el("div", "cnw"); box.append(list, form);
  const STAT = { helpful: ["Rated helpful", "ok"], not_helpful: ["Rated not helpful", "bad"], pending: ["Needs more ratings", ""] };
  const refresh = async () => { noteCache.delete(p.id); await load(); };
  async function rate(n, val) { if (!session) { openAuth("in"); return; }
    const { error } = n.my_rating === val ? await sb.from("community_note_ratings").delete().eq("note_id", n.id).eq("user_id", session.user.id)
      : await sb.from("community_note_ratings").upsert({ note_id: n.id, helpful: val }, { onConflict: "note_id,user_id" });
    if (error) { toast(error.message); return; } refresh(); }
  async function load() {
    const { data, error } = await sb.from("community_notes_v").select("*").eq("post_id", p.id).order("helpful_count", { ascending: false }).order("created_at", { ascending: true });
    list.innerHTML = "";
    if (error) { list.append(el("div", "un", notesMissing(error) ? "Community notes need fireside-update.sql run in Supabase." : error.message)); form.innerHTML = ""; return; }
    if (!data.length) list.append(el("div", "un", "No notes yet. Be the first to add context."));
    let mineExists = false;
    data.forEach(n => { if (n.mine) mineExists = true; const st = STAT[n.status] || STAT.pending, it = el("div", "cni" + (n.status === "not_helpful" ? " nh" : "")), top = el("div", "cni-top");
      top.append(el("span", "cstat " + st[1], st[0])); if (n.mine) top.append(el("span", "ed", "Your note"));
      if (n.mine || (profile && profile.staff)) { const d = iconBtn("delete", "Delete note", "dang"); d.style.marginLeft = "auto"; armBtn(d, "delete", "Delete note", "delete_forever", "Click again to delete", async () => {
        const { error: e2 } = await sb.from("community_notes").delete().eq("id", n.id); if (e2) { toast(e2.message); return; } refresh(); }); top.append(d); }
      it.append(top, el("div", "cni-t", n.body));
      const su = safeUrl(n.source_url); if (su) { const s = el("div", "cnb-s"), a = el("a", "", "Source: " + su.replace(/^https?:\/\/(www\.)?/i, "").slice(0, 70)); a.href = su; a.target = "_blank"; a.rel = "noopener noreferrer nofollow"; s.append(a); it.append(s); }
      const r = el("div", "cni-r");
      if (!n.mine) { const mk = (val, ico, txt) => { const b = el("button", "pill ghost" + (n.my_rating === val ? " sel" : "")); b.type = "button"; b.append(icon(ico), txt); b.onclick = () => rate(n, val); return b; };
        r.append(mk(true, "thumb_up", "Helpful"), mk(false, "thumb_down", "Not helpful")); }
      r.append(el("small", "", n.helpful_count + " helpful \u00b7 " + n.not_helpful_count + " not helpful")); it.append(r); list.append(it); });
    form.innerHTML = "";
    if (!session) { const b = el("button", "pill", "Sign in to add a note"); b.onclick = () => openAuth("in"); form.append(b); return; }
    if (mineExists) { form.append(el("div", "un", "You've already added a note to this post.")); return; }
    const ta = el("textarea"), su = el("input"), row = el("div", "erow"), cn = el("span", "cnt"), sv = el("button", "pill", "Submit note"), em = el("div", "msg"); let flagged = false;
    ta.maxLength = NOTE_MAX; ta.placeholder = "Explain what's missing or misleading. Be neutral and factual."; ta.setAttribute("aria-label", "Community note");
    su.placeholder = "Source link (optional, https://...)"; su.maxLength = 300; su.setAttribute("aria-label", "Source link");
    const upd = () => { const n = ta.value.trim().length; cn.textContent = ta.value.length + "/" + NOTE_MAX; sv.disabled = n < NOTE_MIN || flagged; }; ta.oninput = upd;
    modLive(ta, bad => { flagged = bad; em.textContent = bad ? MOD_MSG : ""; upd(); });
    row.append(cn, sv); form.append(ta, su, row, em); upd();
    sv.onclick = async () => { em.textContent = ""; const body = ta.value.trim(), url = su.value.trim();
      if (url && !safeUrl(url)) { em.textContent = "The source must be a link starting with http:// or https://"; return; }
      sv.disabled = true; if (await modBad(body)) { flagged = true; em.textContent = MOD_MSG; upd(); return; }
      const { error: e3 } = await sb.from("community_notes").insert({ post_id: p.id, body, source_url: url || null });
      if (e3) { em.textContent = isModErr(e3) ? MOD_MSG : /duplicate|unique/i.test(e3.message) ? "You've already added a note to this post." : notesMissing(e3) ? "Community notes need fireside-update.sql run in Supabase." : e3.message; upd(); return; }
      toast("Note submitted. It shows on the post once people rate it helpful."); refresh(); };
  }
  load(); return box;
}

// ---------- reposts, quotes, polls, threads, drafts, data export, PWA ----------
const rpState = new Map(); let rpQ = new Set(), rpCbs = [], rpTm = 0, rpOff = false, pollsOff = false, threadsOff = false, draftApply = null, deferredPrompt = null;
const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });
addEventListener("appinstalled", () => { deferredPrompt = null; toast("Fireside installed"); });
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
// spoilers
document.addEventListener("click", e => { const s = e.target.closest && e.target.closest(".spoil"); if (!s) return; if (!s.classList.contains("rev")) { e.preventDefault(); e.stopPropagation(); s.classList.add("rev"); } }, true);
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("spoil")) { e.preventDefault(); e.target.classList.toggle("rev"); } });
function popMenu(anchor, items) {
  document.querySelectorAll(".amenu").forEach(x => x.remove()); const mn = el("div", "amenu");
  items.forEach(it => { const bt = el("button", "ai"); bt.type = "button"; bt.append(icon(it.ico), el("span", "", it.text)); if (it.em) bt.append(el("em", "", it.em)); if (it.off) bt.disabled = true; else bt.onclick = () => { mn.remove(); it.fn(); }; mn.append(bt); });
  const r = anchor.getBoundingClientRect(); mn.style.left = Math.max(8, Math.min(r.left, innerWidth - 276)) + "px"; mn.style.top = Math.max(8, Math.min(r.bottom + 6, innerHeight - items.length * 48 - 16)) + "px"; document.body.append(mn);
  setTimeout(() => document.addEventListener("click", function close(e) { if (!mn.contains(e.target)) { mn.remove(); document.removeEventListener("click", close); } }), 0);
}
// reposts
function queueRp(id, cb) { if (rpOff) return; const s = rpState.get(id); if (s && Date.now() - s.t < 60000) return; rpQ.add(id); rpCbs.push(cb); clearTimeout(rpTm); rpTm = setTimeout(flushRp, 40); }
async function flushRp() {
  const ids = [...rpQ], cbs = rpCbs; rpQ = new Set(); rpCbs = []; if (!ids.length) return;
  const { data, error } = await sb.from("reposts").select("post_id,user_id").in("post_id", ids); if (error) { if (notesMissing(error)) rpOff = true; return; }
  const n = {}, mine = new Set(); (data || []).forEach(r => { n[r.post_id] = (n[r.post_id] || 0) + 1; if (session && r.user_id === session.user.id) mine.add(r.post_id); });
  ids.forEach(id => rpState.set(id, { n: n[id] || 0, mine: mine.has(id), t: Date.now() })); cbs.forEach(f => f());
}
function openRepostMenu(anchor, p) { if (!session) { openAuth("in"); return; } const s = rpState.get(p.id) || { mine: false };
  popMenu(anchor, [{ ico: "repeat", text: s.mine ? "Undo repost" : "Repost", fn: () => toggleRepost(p) }, { ico: "format_quote", text: "Quote", fn: () => openQuote(p) }]); }
async function toggleRepost(p) {
  const s = rpState.get(p.id) || { n: 0, mine: false, t: Date.now() }, had = s.mine; s.mine = !had; s.n = Math.max(0, s.n + (had ? -1 : 1)); rpState.set(p.id, s); bump("rp", p.id, 0);
  const { error } = had ? await sb.from("reposts").delete().eq("post_id", p.id).eq("user_id", session.user.id) : await sb.from("reposts").insert({ post_id: p.id });
  if (error) { s.mine = had; s.n = Math.max(0, s.n + (had ? 1 : -1)); bump("rp", p.id, 0); toast(notesMissing(error) ? "Reposts need fireside-update-2.sql run in Supabase." : error.message); return; }
  toast(had ? "Repost removed" : "Reposted"); if (getRoute().split("/")[0] === "home") { if (feedTab === "following") loadFollowingFeed(); else loadPosts(); }
}
async function mergeReposts(list, userIds) {
  if (rpOff) return list;
  let qb = sb.from("reposts").select("post_id,user_id,created_at").order("created_at", { ascending: false }).limit(40); if (userIds) qb = qb.in("user_id", userIds);
  const { data, error } = await qb; if (error) { if (notesMissing(error)) rpOff = true; return list; } if (!data || !data.length) return list;
  const have = new Map(list.map(x => [x.id, x])), need = [...new Set(data.map(r => r.post_id))].filter(id => !have.has(id)); let extra = [];
  if (need.length) { const r = await postsQ((sel, top) => { let q2 = sb.from("posts").select(sel).in("id", need); if (top) q2 = q2.is("parent_id", null); return q2; }); extra = r.data || []; await hydrate(extra); }
  await profilesFor(data.map(r => r.user_id));
  const byId = new Map([...list, ...extra].map(x => [x.id, x])), seen = new Set(), entries = [];
  data.forEach(r => { const base = byId.get(r.post_id); if (!base || base.parent_id || base.community_id) return; const k = r.post_id + ":" + r.user_id; if (seen.has(k)) return; seen.add(k); entries.push(Object.assign({}, base, { _rp: { user_id: r.user_id, at: r.created_at } })); });
  const when = x => new Date(x._rp ? x._rp.at : x.created_at).getTime();
  return [...list, ...entries].sort((a, b) => when(b) - when(a)).slice(0, 120);
}
// quotes
const quoteCache = new Map(); let quoteQ = new Map(), quoteTm = 0;
function quoteCard(q, id) {
  const box = el("div", "qcard"); if (!q) { box.classList.add("gone"); box.textContent = "This post is unavailable."; return box; }
  const u = q.profiles || PROF[q.user_id] || {}, h = el("div", "qh"), nm = el("b", "", dn(u)); h.append(nm); marks(u, h); h.append(el("span", "", "@" + (u.username || "unknown") + " \u00b7 " + ago(q.created_at)));
  const body = el("div", "md"); body.innerHTML = md(q.body); linkify(body); resolveMentions(body); box.append(h, body); box.onclick = e => { if (e.target.closest("a,.spoil")) return; e.stopPropagation(); go("post/" + q.id); }; return box;
}
function queueQuote(id, host) {
  const c = quoteCache.get(id); if (c && Date.now() - c.t < 60000) { host.append(quoteCard(c.q, id)); return; }
  if (!quoteQ.has(id)) quoteQ.set(id, new Set()); quoteQ.get(id).add(host); clearTimeout(quoteTm); quoteTm = setTimeout(flushQuotes, 40);
}
async function flushQuotes() {
  const q = quoteQ; quoteQ = new Map(); const ids = [...q.keys()]; if (!ids.length) return;
  const { data } = await sb.from("posts").select("id,body,created_at,user_id").in("id", ids); await profilesFor((data || []).map(x => x.user_id)); const by = {}; (data || []).forEach(x => by[x.id] = x);
  ids.forEach(id => { quoteCache.set(id, { q: by[id] || null, t: Date.now() }); q.get(id).forEach(h => { if (h.isConnected && !h.firstChild) h.append(quoteCard(by[id] || null, id)); }); });
}
function openQuote(p) { if (!session) { openAuth("in"); return; } const host = $("qhost"); host.innerHTML = "";
  host.append(composer(null, { quote: p, scope: "q:" + p.id, onDone: () => { $("qdlg").close(); toast("Posted"); if (getRoute().split("/")[0] === "home") loadPosts(); else route(); } })); $("qdlg").showModal(); const t = host.querySelector("textarea"); if (t) t.focus(); }
// polls
const pollCache = new Map(); let pollQ = new Map(), pollTm = 0;
function queuePoll(p, host) {
  if (pollsOff) return; const c = pollCache.get(p.id); if (c && Date.now() - c.t < 30000) { if (c.poll) host.append(pollEl(p, c, host)); return; }
  if (!pollQ.has(p.id)) pollQ.set(p.id, { p, hosts: new Set() }); pollQ.get(p.id).hosts.add(host); clearTimeout(pollTm); pollTm = setTimeout(flushPolls, 40);
}
async function flushPolls() {
  const q = pollQ; pollQ = new Map(); const ids = [...q.keys()]; if (!ids.length) return;
  const r1 = await sb.from("polls").select("post_id,options,ends_at").in("post_id", ids); if (r1.error) { if (notesMissing(r1.error)) pollsOff = true; return; }
  const info = {}; (r1.data || []).forEach(x => info[x.post_id] = x); const wp = Object.keys(info), counts = {}, mine = {};
  if (wp.length) { const [r2, r3] = await Promise.all([sb.from("poll_counts_v").select("post_id,option_idx,votes").in("post_id", wp), session ? sb.from("poll_votes").select("post_id,option_idx").eq("user_id", session.user.id).in("post_id", wp) : Promise.resolve({ data: [] })]);
    (r2.data || []).forEach(x => { (counts[x.post_id] = counts[x.post_id] || [])[x.option_idx] = +x.votes; }); (r3.data || []).forEach(x => mine[x.post_id] = x.option_idx); }
  ids.forEach(id => { const poll = info[id] || null, c = { poll, counts: poll ? poll.options.map((_, i) => (counts[id] || [])[i] || 0) : [], mine: mine[id] === undefined ? null : mine[id], t: Date.now() }; pollCache.set(id, c);
    const o = q.get(id); if (poll) o.hosts.forEach(h => { if (h.isConnected && !h.firstChild) h.append(pollEl(o.p, c, h)); }); });
}
function timeLeft(t) { const s = (new Date(t) - Date.now()) / 1000; if (s <= 0) return ""; if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m left"; if (s < 86400) return Math.round(s / 3600) + "h left"; return Math.round(s / 86400) + "d left"; }
function pollEl(p, c, host) {
  const w = el("div", "poll"), ended = new Date(c.poll.ends_at) <= Date.now(), total = c.counts.reduce((a, x) => a + x, 0), voted = c.mine !== null, own2 = session && p.user_id === session.user.id, show = ended || voted || own2 || c.peek;
  const redraw = () => { host.innerHTML = ""; host.append(pollEl(p, c, host)); };
  c.poll.options.forEach((o, i) => {
    if (show) { const r = el("div", "popt res" + (c.mine === i ? " mine" : "")), pct = total ? Math.round(c.counts[i] * 100 / total) : 0, bar = el("div", "pbar"), l = el("span"); bar.style.width = pct + "%"; if (c.mine === i) l.append(icon("check")); l.append(o);
      r.append(bar, l, el("span", "", pct + "%")); r.title = c.counts[i] + (c.counts[i] === 1 ? " vote" : " votes"); w.append(r); }
    else { const bt = el("button", "popt", o); bt.type = "button"; bt.onclick = async () => { if (!session) { openAuth("in"); return; } bt.disabled = true;
      const { error } = await sb.from("poll_votes").insert({ post_id: p.id, option_idx: i });
      if (error) { toast(/duplicate|unique/i.test(error.message) ? "You already voted." : /policy|ended/i.test(error.message) ? "This poll has ended." : error.message); pollCache.delete(p.id); bt.disabled = false; return; }
      c.mine = i; c.counts[i]++; c.t = Date.now(); redraw(); }; w.append(bt); } });
  const ft = el("div", "pfootr"); ft.append(total + (total === 1 ? " vote" : " votes"), " \u00b7 ", ended ? "Final results" : timeLeft(c.poll.ends_at));
  if (!show) { const pk = el("button", "swap", "Show results"); pk.type = "button"; pk.onclick = () => { c.peek = true; redraw(); }; ft.append(" \u00b7 ", pk); } w.append(ft); return w;
}
// threads
const threadCache = new Map(); let threadQ = new Map(), threadTm = 0;
function threadBtn(id, n) { const b = el("button", "thl"); b.type = "button"; b.append(icon("forum"), "Thread \u00b7 " + (n + 1) + " posts \u00b7 Show thread"); b.onclick = e => { e.stopPropagation(); go("post/" + id); }; return b; }
function queueThread(id, host) {
  if (threadsOff) return; const c = threadCache.get(id); if (c && Date.now() - c.t < 60000) { if (c.n) host.append(threadBtn(id, c.n)); return; }
  if (!threadQ.has(id)) threadQ.set(id, new Set()); threadQ.get(id).add(host); clearTimeout(threadTm); threadTm = setTimeout(flushThreads, 40);
}
async function flushThreads() {
  const q = threadQ; threadQ = new Map(); const ids = [...q.keys()]; if (!ids.length) return;
  const { data, error } = await sb.from("posts").select("thread_root").in("thread_root", ids); if (error) { if (/thread_root|schema cache|column/i.test(error.message)) threadsOff = true; return; }
  const n = {}; (data || []).forEach(r => n[r.thread_root] = (n[r.thread_root] || 0) + 1);
  ids.forEach(id => { threadCache.set(id, { n: n[id] || 0, t: Date.now() }); if (n[id]) q.get(id).forEach(h => { if (h.isConnected && !h.firstChild) h.append(threadBtn(id, n[id])); }); });
}
// drafts (saved on this device)
const draftKey = () => "fs_drafts_" + (session ? session.user.id : "anon");
function loadDrafts() { try { const a = JSON.parse(safeStorage.getItem(draftKey()) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function saveDrafts(a) { safeStorage.setItem(draftKey(), JSON.stringify(a.slice(0, 30))); }
function openDrafts(apply) { draftApply = apply; renderDrafts(); $("drafts").showModal(); }
function renderDrafts() {
  const box = $("draftsB"); box.innerHTML = ""; const arr = loadDrafts(); if (!arr.length) { box.append(el("div", "un", "No saved drafts yet. Use the draft button in the composer to save one.")); return; }
  arr.forEach(d => { const r = el("div", "drow2"), t = el("div"), first = ((d.s.p && d.s.p[0]) || "").trim().slice(0, 140) || "(empty)";
    t.append(el("div", "dsn", first), el("small", "", ago(d.at) + (d.s.p && d.s.p.length > 1 ? " \u00b7 thread of " + d.s.p.length : "") + (d.s.poll ? " \u00b7 poll" : "")));
    const use = el("button", "pill ghost", "Use"), del = iconBtn("delete", "Delete draft", "dang");
    use.onclick = () => { saveDrafts(loadDrafts().filter(x => x.id !== d.id)); if (draftApply) draftApply(d.s); $("drafts").close(); };
    del.onclick = () => { saveDrafts(loadDrafts().filter(x => x.id !== d.id)); renderDrafts(); }; r.append(t, use, del); box.append(r); });
}
// export my data
function downloadBlob(name, type, text) { const u = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a"); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
async function downloadMyData(kind) {
  const uid = session.user.id, stamp = new Date().toISOString().slice(0, 10), un = myName() || "me";
  const pg = async mk => { let all = [], from = 0; for (let i = 0; i < 10; i++) { const r = await mk().range(from, from + 999); if (r.error) throw r.error; all = all.concat(r.data || []); if (!r.data || r.data.length < 1000) break; from += 1000; } return all; };
  const posts2 = await pg(() => sb.from("posts").select("*").eq("user_id", uid).order("created_at", { ascending: false }));
  if (kind === "csv") { const q = v => '"' + String(v == null ? "" : v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"', cols = ["id", "created_at", "edited_at", "parent_id", "quote_of", "thread_root", "body"];
    downloadBlob("fireside-posts-" + un + "-" + stamp + ".csv", "text/csv;charset=utf-8", "\ufeff" + cols.join(",") + "\n" + posts2.map(r => cols.map(k => q(r[k])).join(",")).join("\n")); return; }
  const out = { app: "Fireside", exported_at: new Date().toISOString(), account: { id: uid, email: session.user.email, created_at: session.user.created_at }, profile, posts: posts2 };
  const t = async (name, fn) => { try { const r = await fn(); out[name] = r.error ? { unavailable: r.error.message } : r.data; } catch (e) { out[name] = { unavailable: String(e.message || e) }; } };
  await Promise.all([
    t("likes", () => sb.from("likes").select("*").eq("user_id", uid).limit(5000)), t("reposts", () => sb.from("reposts").select("*").eq("user_id", uid).limit(5000)),
    t("poll_votes", () => sb.from("poll_votes").select("*").eq("user_id", uid).limit(5000)), t("community_notes", () => sb.from("community_notes").select("*").eq("user_id", uid).limit(2000)),
    t("community_note_ratings", () => sb.from("community_note_ratings").select("*").eq("user_id", uid).limit(5000)), t("blocked_user_ids", () => sb.from("blocks").select("blocked_id,created_at").eq("blocker_id", uid).limit(2000)),
    t("following", () => sb.from("follows").select("following_id,created_at").eq("follower_id", uid).limit(5000)), t("followers", () => sb.from("follows").select("follower_id,created_at").eq("following_id", uid).limit(5000)),
    t("messages_sent", () => sb.from("messages").select("*").eq("sender_id", uid).order("created_at", { ascending: true }).limit(5000)), t("notifications", () => sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(1000))]);
  try { const ids = [...(Array.isArray(out.following) ? out.following.map(x => x.following_id) : []), ...(Array.isArray(out.followers) ? out.followers.map(x => x.follower_id) : [])]; await profilesFor(ids);
    const nm = id => PROF[id] ? "@" + PROF[id].username : id; if (Array.isArray(out.following)) out.following = out.following.map(x => ({ user: nm(x.following_id), since: x.created_at })); if (Array.isArray(out.followers)) out.followers = out.followers.map(x => ({ user: nm(x.follower_id), since: x.created_at })); } catch (e) {}
  out.drafts_on_this_device = loadDrafts();
  downloadBlob("fireside-data-" + un + "-" + stamp + ".json", "application/json", JSON.stringify(out, null, 2));
}

// ---------- v3: reactions, history, mentions, communities, analytics, browser notifications ----------
// reactions
const REACTS = ["\u{1F525}", "\u{1F602}", "\u{1F440}", "\u{1F62E}", "\u{1F622}", "\u{1F44F}"];
const rxState = new Map(); let rxQ = new Set(), rxCbs = [], rxTm = 0, rxOff = false;
function queueRx(id, cb) { if (rxOff) return; const s = rxState.get(id); if (s && Date.now() - s.t < 60000) return; rxQ.add(id); rxCbs.push(cb); clearTimeout(rxTm); rxTm = setTimeout(flushRx, 40); }
async function flushRx() {
  const ids = [...rxQ], cbs = rxCbs; rxQ = new Set(); rxCbs = []; if (!ids.length) return;
  const [r1, r2] = await Promise.all([sb.from("reaction_counts_v").select("post_id,emoji,n").in("post_id", ids), session ? sb.from("post_reactions").select("post_id,emoji").eq("user_id", session.user.id).in("post_id", ids) : Promise.resolve({ data: [] })]);
  if (r1.error) { if (notesMissing(r1.error)) rxOff = true; return; }
  const c = {}, mine = {}; (r1.data || []).forEach(r => { (c[r.post_id] = c[r.post_id] || {})[r.emoji] = +r.n; }); (r2.data || []).forEach(r => { (mine[r.post_id] = mine[r.post_id] || new Set()).add(r.emoji); });
  ids.forEach(id => rxState.set(id, { c: c[id] || {}, mine: mine[id] || new Set(), t: Date.now() })); cbs.forEach(f => f());
}
function rxSlot(p) {
  const w = el("div", "rxslot"), paint = () => { w.innerHTML = ""; const s = rxState.get(p.id); if (s) REACTS.forEach(e => { const n = s.c[e] || 0; if (!n) return; const b = el("button", "rxc" + (s.mine.has(e) ? " mine" : ""), e + " " + n); b.type = "button"; b.title = s.mine.has(e) ? "Remove your reaction" : "React " + e; b.onclick = ev => { ev.stopPropagation(); toggleReact(p, e); }; w.append(b); }); w.hidden = !w.children.length; };
  w.hidden = true; track("rx", p.id, w, paint); paint(); queueRx(p.id, paint); return w;
}
async function toggleReact(p, e) {
  if (!session) { openAuth("in"); return; } let s = rxState.get(p.id); if (!s) { s = { c: {}, mine: new Set(), t: Date.now() }; rxState.set(p.id, s); }
  const had = s.mine.has(e), flip = add => { if (add) { s.mine.add(e); s.c[e] = (s.c[e] || 0) + 1; } else { s.mine.delete(e); s.c[e] = Math.max(0, (s.c[e] || 0) - 1); } bump("rx", p.id, 0); }; flip(!had);
  const { error } = had ? await sb.from("post_reactions").delete().eq("post_id", p.id).eq("user_id", session.user.id).eq("emoji", e) : await sb.from("post_reactions").insert({ post_id: p.id, emoji: e });
  if (error) { flip(had); toast(notesMissing(error) ? "Reactions need fireside-update-3.sql run in Supabase." : error.message); }
}
function openRxPicker(anchor, p) {
  if (!session) { openAuth("in"); return; } document.querySelectorAll(".amenu").forEach(x => x.remove()); const mn = el("div", "amenu rxpick"), s = rxState.get(p.id);
  REACTS.forEach(e => { const b = el("button", "rxp" + (s && s.mine.has(e) ? " mine" : ""), e); b.type = "button"; b.title = "React " + e; b.onclick = () => { mn.remove(); toggleReact(p, e); }; mn.append(b); });
  const r = anchor.getBoundingClientRect(); mn.style.left = Math.max(8, Math.min(r.left - 40, innerWidth - 300)) + "px"; mn.style.top = Math.max(8, r.top - 54) + "px"; document.body.append(mn);
  setTimeout(() => document.addEventListener("click", function close(ev) { if (!mn.contains(ev.target)) { mn.remove(); document.removeEventListener("click", close); } }), 0);
}
// edit history
function wordDiff(a, b) {
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/), n = A.length, m = B.length, out = document.createDocumentFragment(); if (n * m > 160000) { out.append(b); return out; }
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const add = (t, k) => { if (!t) return; out.append(k ? el(k === "d" ? "del" : "ins", "", t) : document.createTextNode(t)); }; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { add(A[i], ""); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { add(A[i], "d"); i++; } else { add(B[j], "i"); j++; } }
  while (i < n) add(A[i++], "d"); while (j < m) add(B[j++], "i"); return out;
}
async function openHistory(p) {
  const dlg = $("hist"), box = $("histB"); box.innerHTML = ""; box.append(el("div", "un", "Loading\u2026")); dlg.showModal();
  const { data, error } = await sb.from("post_edits").select("id,body,edited_at").eq("post_id", p.id).order("edited_at", { ascending: false }).limit(50); box.innerHTML = "";
  if (error) { box.append(el("div", "un", notesMissing(error) ? "Edit history needs fireside-update-3.sql run in Supabase." : error.message)); return; }
  if (!data || !data.length) { box.append(el("div", "un", "No earlier versions were saved. This post was edited before history was turned on.")); return; }
  const vs = [{ body: p.body, label: "Current version \u00b7 edited " + new Date(p.edited_at || Date.now()).toLocaleString(), cur: true }, ...data.map((r, i) => ({ body: r.body, label: i === data.length - 1 ? "Original post \u00b7 posted " + new Date(p.created_at).toLocaleString() : "Earlier version \u00b7 replaced " + new Date(r.edited_at).toLocaleString() }))];
  const tg = el("label", "bnrow"), cb = el("input"); cb.type = "checkbox"; cb.checked = true; tg.append(cb, el("span", "", "Highlight changes (green added, red removed)")); const list = el("div");
  const draw = () => { list.innerHTML = ""; vs.forEach((v, i) => { const r = el("div", "hv" + (v.cur ? " cur" : "")), b = el("div", "hvb"); r.append(el("div", "hvh", v.label)); if (cb.checked && vs[i + 1]) b.append(wordDiff(vs[i + 1].body, v.body)); else b.textContent = v.body; r.append(b); list.append(r); }); };
  cb.onchange = draw; draw(); box.append(tg, list);
}
// mentions
// @-autocomplete. Uses capture-phase keydown so Enter picks a name before other handlers see it.
function attachMentions(ta, host) {
  const pop = el("div", "mnpop"); pop.hidden = true; host.append(pop); let items = [], sel = 0, tmr = 0, seq = 0;
  const ctx = () => { const pos = ta.selectionStart, m = /(^|[^\w@&\/])@([A-Za-z]\w{0,28})?$/.exec(ta.value.slice(0, pos)); return m ? { q: m[2] || "", start: pos - (m[2] || "").length - 1, pos } : null; };
  const close = () => { pop.hidden = true; items = []; };
  const pick = u => { const c = ctx(); if (!c) return; ta.value = ta.value.slice(0, c.start) + "@" + u.username + " " + ta.value.slice(c.pos); const np = c.start + u.username.length + 2; ta.setSelectionRange(np, np); close(); ta.dispatchEvent(new Event("input")); ta.focus(); };
  const draw = () => { pop.innerHTML = ""; if (!items.length) { pop.hidden = true; return; } pop.hidden = false; pop.style.top = (ta.offsetTop + ta.offsetHeight + 4) + "px";
    items.forEach((u, i) => { const r = el("button", "mnr" + (i === sel ? " on" : "")), t = el("div"); r.type = "button"; t.append(el("b", "", dn(u)), el("small", "", "@" + u.username + (myFollowing.has(u.id) ? " \u00b7 following" : ""))); r.append(av(dn(u), u.avatar, u.avatar_bg), t); r.onmousedown = e => { e.preventDefault(); pick(u); }; pop.append(r); }); };
  const rank = (a, q) => a.filter(u => u && u.username && (u.username.toLowerCase().startsWith(q) || (u.display_name || "").toLowerCase().startsWith(q))).sort((x, y) => (myFollowing.has(y.id) - myFollowing.has(x.id)) || x.username.localeCompare(y.username));
  const run = async () => { const c = ctx(); if (!c) { close(); return; } const my = ++seq, q = c.q.toLowerCase();
    if (!q) await profilesFor([...myFollowing].slice(0, 30)); if (my !== seq) return; items = rank(Object.values(PROF), q).slice(0, 6); sel = 0; draw(); if (!q) return;
    const { data } = await sb.from("profiles").select("*").ilike("username", q.replace(/[%_\\]/g, "") + "%").limit(8); if (my !== seq || !data) return; data.forEach(u => { PROF[u.id] = u; });
    const seen = new Set(items.map(u => u.id)); items = [...items, ...data.filter(u => !seen.has(u.id))]; items = rank(items, q).slice(0, 6); sel = 0; draw(); };
  ta.addEventListener("input", () => { clearTimeout(tmr); tmr = setTimeout(run, 120); });
  ta.addEventListener("keydown", e => { if (pop.hidden || !items.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % items.length; draw(); } else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel + items.length - 1) % items.length; draw(); }
    else if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); pick(items[sel]); } else if (e.key === "Escape") { e.stopPropagation(); close(); } }, true);
  ta.addEventListener("blur", () => setTimeout(close, 160));
}
const PROFN = new Map(); let mnQ = new Map(), mnTm = 0;
function applyMention(a, u) { if (!a.isConnected) return; if (!u) { a.replaceWith(document.createTextNode(a.textContent)); return; } a.classList.add("mn"); a.dataset.r = "profile/" + u.username; a.title = dn(u) + " (@" + u.username + ")"; if (session && u.id === session.user.id) a.classList.add("me"); }
function resolveMentions(root) {
  root.querySelectorAll('a.tg[data-r^="profile/"]').forEach(a => { const k = a.dataset.r.slice(8).toLowerCase(), c = PROFN.get(k); if (c !== undefined) { applyMention(a, c); return; } if (!mnQ.has(k)) mnQ.set(k, new Set()); mnQ.get(k).add(a); });
  if (mnQ.size) { clearTimeout(mnTm); mnTm = setTimeout(flushMentions, 40); }
}
async function flushMentions() {
  const q = mnQ; mnQ = new Map(); const names = [...q.keys()]; if (!names.length) return;
  const { data, error } = await sb.from("profiles").select("*").or(names.map(n => "username.ilike." + n).join(",")); if (error) return;
  const by = new Map(); (data || []).forEach(u => { PROF[u.id] = u; by.set(u.username.toLowerCase(), u); });
  names.forEach(n => { const u = by.get(n) || null; PROFN.set(n, u); q.get(n).forEach(a => applyMention(a, u)); });
}
// communities
const COMM = new Map(), myComms = new Map(); let commOff = false, curCommId = null, commQ = new Map(), commTm = 0, commManageOpen = false, commFeedTm = 0, curCommFeed = null;
const commErr = e => isModErr(e) ? MOD_MSG : /does not exist|schema cache|Could not find/i.test(e.message || "") ? "Communities need fireside-update-3.sql run in Supabase." : e.message;
async function commRpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) { toast(commErr(error)); return null; } return data == null ? "ok" : data; }
async function loadMyCommunities() {
  myComms.clear(); if (!session || commOff) return; const { data, error } = await sb.from("community_members").select("community_id,role,status").eq("user_id", session.user.id); if (error) { if (notesMissing(error)) commOff = true; return; }
  const ids = (data || []).map(r => r.community_id), cs = ids.length ? (await sb.from("communities_v").select("*").in("id", ids)).data || [] : []; cs.forEach(c => COMM.set(c.id, c)); (data || []).forEach(r => myComms.set(r.community_id, r));
}
function commChip(c) { const a = el("a"); a.append(icon("groups"), "c/" + c.slug); a.onclick = e => { e.stopPropagation(); go("community/" + c.slug); }; return a; }
function queueComm(id, host) {
  if (commOff) return; const c = COMM.get(id); if (c) { host.append(commChip(c)); return; }
  if (!commQ.has(id)) commQ.set(id, new Set()); commQ.get(id).add(host); clearTimeout(commTm); commTm = setTimeout(flushComm, 40);
}
async function flushComm() {
  const q = commQ; commQ = new Map(); const ids = [...q.keys()]; if (!ids.length) return; const { data, error } = await sb.from("communities_v").select("*").in("id", ids); if (error) { if (notesMissing(error)) commOff = true; return; }
  (data || []).forEach(c => COMM.set(c.id, c)); ids.forEach(id => { const c = COMM.get(id); q.get(id).forEach(h => { if (c && h.isConnected && !h.firstChild) h.append(commChip(c)); }); });
}
function commJoinBtn(c, done) {
  const b = el("button", "pill fol"), paint = () => { const m = myComms.get(c.id); b.textContent = !m ? (c.is_private ? "Request to join" : "Join") : m.status === "pending" ? "Requested" : m.status === "banned" ? "Banned" : m.role === "owner" ? "Owner" : "Joined"; b.className = "pill fol" + (m ? " ghost on" : ""); b.disabled = !!m && (m.role === "owner" || m.status === "banned"); }; paint();
  b.onclick = async e => { e.stopPropagation(); if (!session) { openAuth("in"); return; } const m = myComms.get(c.id); b.disabled = true;
    if (m) { if (m.status === "active" && !confirm("Leave c/" + c.slug + "?")) { paint(); return; } const r = await commRpc("community_leave", { cid: c.id }); if (r) myComms.delete(c.id); }
    else { const r = await commRpc("community_join", { cid: c.id }); if (r) myComms.set(c.id, { community_id: c.id, role: "member", status: r === "pending" ? "pending" : "active" }); }
    paint(); if (done) done(); };
  return b;
}
function commRow(c) {
  const r = el("div", "person crow"), t = el("div"), l = el("div", "meta"), nm = el("b", "", c.name); nm.style.color = "var(--text)"; t.style.cssText = "flex:1;min-width:0"; l.append(nm); if (c.is_private) l.append(icon("lock")); t.append(l, el("div", "csub", "c/" + c.slug + " \u00b7 " + c.member_count + (c.member_count === 1 ? " member" : " members")));
  if (c.description) t.append(el("div", "cdesc", c.description.length > 140 ? c.description.slice(0, 140) + "\u2026" : c.description));
  r.append(el("div", "av emo cic", c.icon || "\u{1F525}"), t, commJoinBtn(c)); r.onclick = () => go("community/" + c.slug); return r;
}
async function renderCommunities() {
  $("pTitle").textContent = "Communities"; const m = $("main"), my = ++rid; closeThread(); m.innerHTML = "";
  const top = el("div", "ctop"), inp = el("input"), cb = el("button", "pill", "Create"), list = el("div"); inp.placeholder = "Search communities"; inp.setAttribute("aria-label", "Search communities"); top.append(inp, cb); m.append(top, list);
  cb.onclick = () => { if (!session) { openAuth("in"); return; } openCommunityForm(null, c => go("community/" + c.slug)); };
  const load = async q => { list.innerHTML = SK; let qb = sb.from("communities_v").select("*").order("member_count", { ascending: false }).limit(40); const t = (q || "").replace(/[%,()*\\_]/g, " ").trim(); if (t) qb = qb.or("name.ilike.%" + t + "%,slug.ilike.%" + t + "%");
    const { data, error } = await qb; if (my !== rid) return; list.innerHTML = ""; if (error) { list.append(note("Communities need setup", "Run fireside-update-3.sql in Supabase, then refresh.")); return; }
    (data || []).forEach(c => COMM.set(c.id, c)); await loadMyCommunities(); if (my !== rid) return;
    const mine = [...myComms.values()].filter(x => x.status !== "banned").map(x => COMM.get(x.community_id)).filter(Boolean), mineIds = new Set(mine.map(c => c.id));
    if (!t && mine.length) { list.append(el("div", "csec", "Your communities")); mine.forEach(c => list.append(commRow(c))); }
    const rest = (data || []).filter(c => t || !mineIds.has(c.id)); list.append(el("div", "csec", t ? "Results" : "Discover")); if (!rest.length) list.append(note(t ? "No matches" : "No communities yet", t ? "Try another search." : "Create the first one.")); rest.forEach(c => list.append(commRow(c))); };
  let tm; inp.oninput = () => { clearTimeout(tm); tm = setTimeout(() => load(inp.value), 250); }; load("");
}
function refreshCommFeed() { clearTimeout(commFeedTm); commFeedTm = setTimeout(() => { if (curCommFeed && curCommFeed.host.isConnected) loadCommFeed(curCommFeed.c, curCommFeed.host); }, 400); }
async function loadCommFeed(c, host) {
  const r = await postsQ((sel, top) => { let q = sb.from("posts").select(sel).eq("community_id", c.id); if (top) q = q.is("parent_id", null); return q.order("created_at", { ascending: false }).limit(PAGE); });
  if (!host.isConnected) return; const d = r.data || []; await hydrate(d); if (!host.isConnected) return;
  if (!host._st) host._st = { older: [], cur: d.length === PAGE ? d[d.length - 1].created_at : null };
  const list = joinOlder(d, host._st.older); [...host.children].forEach(n => { if (!n._key) n.remove(); });
  if (!list.length) { host.innerHTML = ""; host.append(note("No posts yet", "Start the conversation in c/" + c.slug + ".")); } else syncCards(host, list);
  if (!host._inf) { host._inf = true; infinite(host, async () => { const st = host._st; if (!st.cur) return false; const pg = await fetchPage(q => q.eq("community_id", c.id), st.cur); st.cur = pg.more ? pg.next : null; st.older.push(...pg.d); pg.d.forEach(p => { const n = postEl(p); n._key = p.id + "|"; host.append(n); }); return pg.more; }); }
}
async function renderCommunity(slug) {
  const m = $("main"), my = ++rid; closeThread(); m.innerHTML = SK; $("pTitle").textContent = "Community"; await loadMyCommunities();
  const { data: c, error } = await sb.from("communities_v").select("*").eq("slug", String(slug || "").toLowerCase()).maybeSingle(); if (my !== rid) return; m.innerHTML = "";
  if (error) { m.append(note("Communities need setup", "Run fireside-update-3.sql in Supabase, then refresh.")); return; } if (!c) { m.append(note("Community not found", "c/" + slug + " doesn't exist.")); return; }
  COMM.set(c.id, c); curCommId = c.id; $("pTitle").textContent = "c/" + c.slug;
  const mem = myComms.get(c.id), active = !!mem && mem.status === "active", isMod = active && (mem.role === "owner" || mem.role === "mod"), isOwner = active && mem.role === "owner", canSee = !c.is_private || active || !!(profile && profile.staff);
  const h = el("div", "chead"), info = el("div"), t1 = el("h2", "", c.name); info.style.cssText = "flex:1;min-width:0"; t1.append(el("span", "cbadge", c.is_private ? "Private" : "Public"));
  info.append(t1, el("div", "csub", "c/" + c.slug + " \u00b7 " + c.member_count + (c.member_count === 1 ? " member" : " members"))); if (c.description) info.append(el("div", "cd", c.description));
  const bt = el("div", "cbtns"); bt.append(commJoinBtn(c, () => renderCommunity(slug)));
  if (isMod) { const mg = el("button", "pill ghost", "Manage"); mg.onclick = () => { mp.hidden = !mp.hidden; if (!mp.hidden) loadManage(c, mp, isOwner); }; bt.append(mg); }
  if (isOwner) { const ed = el("button", "pill ghost", "Edit"); ed.onclick = () => openCommunityForm(c, () => renderCommunity(slug)); bt.append(ed); }
  info.append(bt); h.append(el("div", "av emo", c.icon || "\u{1F525}"), info); m.append(h);
  if (c.rules) { const d = el("details", "crules"); d.append(el("summary", "", "Community rules"), el("div", "", c.rules)); m.append(d); }
  const mp = el("div", "cmanage"); mp.hidden = true; m.append(mp); if (isMod && commManageOpen) { commManageOpen = false; mp.hidden = false; loadManage(c, mp, isOwner); }
  if (!canSee) { m.append(note("This community is private", mem && mem.status === "pending" ? "Your request is waiting for a moderator to approve it." : "Request to join to see and share posts.")); return; }
  if (active) m.append(composer(null, { community: c, scope: "c:" + c.id, onDone: () => refreshCommFeed() })); else if (session && !(mem && mem.status === "banned")) m.append(note("Join to post", "Join c/" + c.slug + " to share posts here.")); else if (!session) { const j = el("div", "join"); j.innerHTML = "<div><b>Join the conversation</b></div>"; const b = el("button", "pill", "Sign in"); b.onclick = () => openAuth("in"); j.append(b); m.append(j); }
  const feed = el("div"); feed.append(el("div", "sk")); m.append(feed); curCommFeed = { c, host: feed }; loadCommFeed(c, feed);
  if (isOwner) { const dz = el("div"); dz.style.cssText = "padding:16px;text-align:center"; const db = el("button", "pill ghost dang", "Delete community"); db.onclick = async () => { if (!confirm("Delete c/" + c.slug + " and all of its posts? This cannot be undone.")) return; const r = await commRpc("community_delete", { cid: c.id }); if (r) { toast("Community deleted"); go("communities"); } }; dz.append(db); m.append(dz); }
}
async function loadManage(c, host, isOwner) {
  host.innerHTML = ""; host.append(el("div", "un", "Loading\u2026")); const { data, error } = await sb.from("community_members").select("user_id,role,status,created_at").eq("community_id", c.id).order("created_at", { ascending: false }).limit(300); host.innerHTML = "";
  if (error) { host.append(el("div", "un", commErr(error))); return; } await profilesFor((data || []).map(r => r.user_id));
  const act = async (uid, a) => { const r = await commRpc("community_manage", { cid: c.id, uid, act: a }); if (r) { await loadManage(c, host, isOwner); } };
  const sec = (title, rows, btns) => { if (!rows.length) return; host.append(el("h4", "", title)); rows.forEach(r => { const u = PROF[r.user_id], row = el("div", "mrow2"), t = el("div"); t.append(el("b", "", dn(u)), el("small", "", " @" + (u ? u.username : "?") + (r.role !== "member" ? " \u00b7 " + r.role : ""))); row.append(av(dn(u), u && u.avatar, u && u.avatar_bg), t);
    btns(r).forEach(([txt, a, ghost]) => { const b = el("button", "pill" + (ghost ? " ghost" : ""), txt); b.onclick = () => act(r.user_id, a); row.append(b); }); host.append(row); }); };
  const rows = data || [];
  sec("Join requests", rows.filter(r => r.status === "pending"), () => [["Approve", "approve"], ["Reject", "reject", true]]);
  sec("Members", rows.filter(r => r.status === "active"), r => r.role === "owner" || r.user_id === session.user.id ? [] : r.role === "mod" ? (isOwner ? [["Demote", "demote", true], ["Remove", "remove", true]] : []) : [...(isOwner ? [["Make mod", "promote", true]] : []), ["Remove", "remove", true], ["Ban", "ban", true]]);
  sec("Banned", rows.filter(r => r.status === "banned"), () => [["Unban", "unban", true]]); if (!rows.length) host.append(el("div", "un", "No members yet."));
}
function openCommunityForm(ex, done) {
  const dlg = $("cdlg"), box = $("cdB"); box.innerHTML = ""; $("cdT").textContent = ex ? "Edit community" : "Create a community";
  const fld = (lab2, node) => { const w = el("div", "fld"); w.append(el("label", "", lab2), node); return w; }, name = el("input"), slug = el("input"), desc = el("textarea"), rules = el("textarea"), vis = el("select"), msg = el("div", "msg"), go2 = el("button", "pill", ex ? "Save" : "Create");
  name.maxLength = 40; slug.maxLength = 24; desc.maxLength = 300; rules.maxLength = 1000; desc.rows = 3; rules.rows = 4; name.value = ex ? ex.name : ""; slug.value = ex ? ex.slug : ""; slug.disabled = !!ex; desc.value = ex ? ex.description || "" : ""; rules.value = ex ? ex.rules || "" : "";
  [["0", "Public: anyone can join and read"], ["1", "Private: members must be approved; only members see posts"]].forEach(([v, t]) => { const o = el("option", "", t); o.value = v; vis.append(o); }); vis.value = ex && ex.is_private ? "1" : "0";
  if (!ex) { name.oninput = () => { if (!slug.dataset.t) slug.value = name.value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24); }; slug.oninput = () => { slug.dataset.t = 1; }; }
  let icon2 = ex ? ex.icon : "\u{1F525}"; const ip = el("div", "icpick"); ["\u{1F525}", "\u{1F3AE}", "\u{1F3A8}", "\u{1F3B5}", "\u{1F4DA}", "\u{1F30D}", "\u26BD", "\u{1F680}", "\u{1F355}", "\u{1F4BB}", "\u{1F43E}", "\u{1F6E1}\uFE0F"].forEach(e => { const b = el("button", e === icon2 ? "on" : "", e); b.type = "button"; b.onclick = () => { icon2 = e; ip.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); }; ip.append(b); });
  box.append(fld("Name", name), fld("Handle (c/…)", slug), fld("Icon", ip), fld("Description", desc), fld("Rules (optional)", rules), fld("Visibility", vis), go2, msg);
  go2.onclick = async () => { msg.textContent = ""; const n = name.value.trim(), s = slug.value.trim().toLowerCase();
    if (n.length < 3) { msg.textContent = "Name must be at least 3 characters."; return; } if (!ex && !/^[a-z0-9_]{3,24}$/.test(s)) { msg.textContent = "Handle: 3-24 letters, numbers or _."; return; }
    go2.disabled = true; if (await modBad([n, s, desc.value, rules.value].join(" "))) { msg.textContent = MOD_MSG; go2.disabled = false; return; }
    const args = { p_name: n, p_description: desc.value.trim(), p_rules: rules.value.trim(), p_icon: icon2, p_private: vis.value === "1" }, r = ex ? await commRpc("community_update", { cid: ex.id, ...args }) : await commRpc("community_create", { p_slug: s, ...args });
    go2.disabled = false; if (!r) return; dlg.close(); await loadMyCommunities(); done(ex ? ex : (typeof r === "object" ? r : { slug: s })); };
  dlg.showModal(); name.focus();
}
// analytics
let statsOff = false, statTm = 0; const seenStat = { view: new Set(), open: new Set(), click: new Set() }; let statQ = { view: new Set(), open: new Set(), click: new Set() };
function trackPost(id, kind) { if (statsOff || seenStat[kind].has(id)) return; seenStat[kind].add(id); statQ[kind].add(id); clearTimeout(statTm); statTm = setTimeout(flushStats, 3000); }
async function flushStats() { for (const k of ["view", "open", "click"]) { const ids = [...statQ[k]]; statQ[k] = new Set(); for (let i = 0; i < ids.length; i += 30) { const { error } = await sb.rpc("track_post", { ids: ids.slice(i, i + 30), kind: k }); if (error) { if (/function|schema cache|does not exist/i.test(error.message)) statsOff = true; break; } } } }
const viewObs = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => { const t = e.target; clearTimeout(t._vt); if (!t.isConnected) viewObs.unobserve(t); else if (e.isIntersecting) t._vt = setTimeout(() => { if (t.isConnected) trackPost(t.dataset.pid, "view"); viewObs.unobserve(t); }, 1000); }), { threshold: 0.6 }) : null;
const anaTile = (k, v) => { const t = el("div", "anat"); t.append(el("b", "", v == null ? "\u2014" : String(v)), el("span", "", k)); return t; };
function anaBars(days, key) { const max = Math.max(1, ...days.map(d => +d[key] || 0)), w = el("div", "anabars"); days.forEach(d => { const i = document.createElement("i"); i.style.height = Math.max(2, Math.round((+d[key] || 0) / max * 100)) + "%"; i.title = d.day + ": " + (d[key] || 0); w.append(i); }); return w; }
async function openAnalytics(p) {
  const dlg = $("ana"), box = $("anaB"); box.innerHTML = ""; box.append(el("div", "un", "Loading\u2026")); dlg.showModal(); const { data, error } = await sb.rpc("post_analytics", { pid: p.id }); box.innerHTML = "";
  if (error) { box.append(el("div", "un", /function|schema cache|does not exist/i.test(error.message) ? "Analytics need fireside-update-3.sql run in Supabase." : error.message)); return; }
  const d = data || {}, rxn = Object.values(d.reactions || {}).reduce((a, x) => a + (+x), 0), eng = (d.likes || 0) + (d.replies || 0) + (d.reposts || 0) + (d.quotes || 0) + rxn, g = el("div", "anag");
  [["Impressions", d.views], ["Post opens", d.opens], ["Link clicks", d.clicks], ["Likes", d.likes], ["Replies", d.replies], ["Reposts", d.reposts], ["Quotes", d.quotes], ["Reactions", rxn], ["Engagement", d.views ? (eng / d.views * 100).toFixed(1) + "%" : "\u2014"]].forEach(([k, v]) => g.append(anaTile(k, v)));
  if (d.poll_votes) g.append(anaTile("Poll votes", d.poll_votes)); if (d.notes) g.append(anaTile("Community notes", d.notes)); box.append(g);
  const rk = Object.entries(d.reactions || {}); if (rk.length) { const r = el("div", "rxslot"); rk.forEach(([e, n]) => r.append(el("span", "rxc", e + " " + n))); box.append(r); }
  if (d.daily && d.daily.length) box.append(anaBars(d.daily, "views"), el("div", "anacap", "Impressions, last " + d.daily.length + " days"));
  box.append(el("div", "anacap", "An impression counts when your post is on someone's screen for a moment. Your own views aren't counted, and numbers start from when analytics was turned on."));
}
async function renderAnalytics() {
  $("pTitle").textContent = "Analytics"; if (!session) return signInPrompt("to see your analytics."); const m = $("main"), my = ++rid; closeThread(); m.innerHTML = SK;
  const { data, error } = await sb.rpc("my_analytics"); if (my !== rid) return; m.innerHTML = ""; const box = el("div"); box.style.padding = "12px 16px"; m.append(box);
  if (error) { box.append(note("Analytics need setup", /function|schema cache|does not exist/i.test(error.message) ? "Run fireside-update-3.sql in Supabase, then refresh." : error.message)); return; }
  const d = data || {}, t = d.totals || {}, g = el("div", "anag"); [["Impressions", t.views], ["Post opens", t.opens], ["Link clicks", t.clicks]].forEach(([k, v]) => g.append(anaTile(k, v)));
  box.append(el("h3", "", "Last 28 days"), g); if (d.daily && d.daily.length) box.append(anaBars(d.daily, "views"), el("div", "anacap", "Impressions per day"));
  box.append(el("h3", "", "Top posts")); const top = d.top || []; if (!top.length) box.append(el("div", "un", "No impressions yet. Numbers appear as people see your posts."));
  top.forEach(x => { const r = el("div", "atop"); r.append(el("div", "", (x.body || "").replace(/\[\/?c(=[a-z]+)?\]/gi, "").slice(0, 120) || "(no text)"), el("small", "", x.views + " impressions \u00b7 " + x.opens + " opens \u00b7 " + x.clicks + " clicks \u00b7 " + x.likes + " likes")); r.onclick = () => go("post/" + x.id); box.append(r); });
}
// notifications: new types, filters, browser alerts
Object.assign(NOTE_TXT, { repost: "reposted your post", quote: "quoted your post", note: "A community note was added to your post", note_helpful: "Your community note was rated helpful", poll_end: "A poll has ended" });
Object.assign(NOTE_ICO, { repost: ["repeat", "#5be584"], quote: ["format_quote", "var(--blue2)"], reaction: ["add_reaction", "#ffd166"], note: ["sticky_note_2", "var(--blue2)"], note_helpful: ["thumb_up", "#5be584"], poll_end: ["poll", "var(--blue2)"], community_request: ["groups", "#ffd166"], community_approved: ["groups", "#5be584"] });
const NOTE_SYS = new Set(["note", "note_helpful", "poll_end"]);
const NF = { all: ["All", null], mentions: ["Mentions", ["mention"]], replies: ["Replies", ["reply"]], reactions: ["Reactions", ["like", "reaction", "repost", "quote"]], communities: ["Communities", ["community_request", "community_approved"]] };
let notifFilter = "all", lastSync = 0, syncOff = false;
function notifText(n) { const m = n.meta || ""; return n.type === "reaction" ? "reacted " + m + " to your post" : n.type === "community_request" ? "wants to join c/" + m : n.type === "community_approved" ? "approved your request to join c/" + m : NOTE_TXT[n.type] || "interacted with you"; }
function notifRoute(n, ps, u) { if (n.type === "follow") return "profile/" + (u ? u.username : ""); if (/^community_/.test(n.type)) { if (n.type === "community_request") commManageOpen = true; return "community/" + n.meta; } if (n.type === "note" || n.type === "note_helpful") notesJump = true; return "post/" + ((ps && ps.parent_id) || n.post_id); }
async function syncNotifs() { if (!session || syncOff || Date.now() - lastSync < 300000) return; lastSync = Date.now(); const { error } = await sb.rpc("sync_notifications"); if (error && /function|schema cache|does not exist/i.test(error.message)) syncOff = true; }
async function renderNotifications() {
  $("pTitle").textContent = "Notifications"; if (!session) return signInPrompt("to see your notifications."); const m = $("main"), my = ++rid; closeThread(); m.innerHTML = SK; lastSync = 0; syncNotifs();
  const { data, error } = await sb.from("notifications").select("*").order("created_at", { ascending: false }).limit(100); if (my !== rid) return; m.innerHTML = "";
  if (error) { m.append(note("Notifications need setup", "Run the latest fireside-setup.sql in Supabase.")); return; } if (!data.length) { m.append(note("Nothing yet", "Likes, replies, mentions, reposts, reactions and more will show up here.")); return; }
  await profilesFor(data.map(n => n.actor_id)); const pids = [...new Set(data.filter(n => n.post_id).map(n => n.post_id))], PM = {};
  if (pids.length) { const { data: ps } = await sb.from("posts").select("id,body,parent_id").in("id", pids); (ps || []).forEach(x => PM[x.id] = x); } if (my !== rid) return;
  const bar = el("div", "nflt"), list = el("div"), chips = {}, clr = el("button", "pill ghost", "Clear all");
  Object.entries(NF).forEach(([k, [lab2]]) => { const b = el("button", k === notifFilter ? "on" : "", lab2); b.type = "button"; b.onclick = () => { notifFilter = k; Object.entries(chips).forEach(([kk, bb]) => bb.classList.toggle("on", kk === k)); draw(); }; chips[k] = b; bar.append(b); }); bar.append(clr); m.append(bar, list);
  clr.onclick = async () => { await sb.from("notifications").delete().eq("user_id", session.user.id); setNdot(0); route(); };
  const draw = () => { list.innerHTML = ""; const types = NF[notifFilter][1], rows = data.filter(n => !types || types.includes(n.type)); if (!rows.length) { list.append(note("Nothing here", "No notifications in this view.")); return; }
    rows.forEach(n => { const sys = NOTE_SYS.has(n.type), u = sys ? null : PROF[n.actor_id], ps = PM[n.post_id], r = el("div", "person notif" + (n.read_at ? "" : " unread")), box = el("div"), line = el("div", "nline"), bi = el("span", "nico"), [ico, col] = NOTE_ICO[n.type] || ["notifications", "var(--dim)"];
      bi.append(icon(ico)); bi.style.color = col; if (!sys) line.append(el("b", "", dn(u)), " "); line.append(notifText(n), el("span", "ntime", " \u00b7 " + ago(n.created_at))); box.append(line); box.style.cssText = "flex:1;min-width:0";
      if (ps) { const s = (ps.body || "").replace(/\[\/?c(=[a-z]+)?\]/gi, "").replace(/\|\|/g, "").replace(/\s+/g, " ").trim(); box.append(el("div", "nsnip", s.length > 110 ? s.slice(0, 110) + "\u2026" : s)); }
      r.append(bi, sys ? el("div", "av emo", "\u{1F514}") : av(dn(u), u && u.avatar, u && u.avatar_bg), box); r.onclick = () => go(notifRoute(n, ps, u)); list.append(r); }); }; draw();
  const ids = data.filter(n => !n.read_at).map(n => n.id); if (ids.length) { await sb.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids); refreshNotifs(); }
}
const BN_TYPES = [["mention", "Mentions"], ["reply", "Replies"], ["follow", "New followers"], ["repost", "Reposts"], ["quote", "Quotes"], ["reaction", "Reactions"], ["like", "Likes"], ["note", "Community notes on your posts"], ["note_helpful", "Your notes rated helpful"], ["poll_end", "Poll results"], ["community_request", "Community join requests"], ["community_approved", "Community approvals"], ["message", "Direct messages"]], BN_OFF = new Set(["like", "reaction"]);
const bnKey = () => "fs_bn_" + (session ? session.user.id : "x");
function bnPrefs() { try { const p = JSON.parse(safeStorage.getItem(bnKey()) || "{}"); return { on: !!p.on, types: p.types || {} }; } catch (e) { return { on: false, types: {} }; } }
const bnSave = p => safeStorage.setItem(bnKey(), JSON.stringify(p)), bnWants = (p, t) => p.types[t] === undefined ? !BN_OFF.has(t) : !!p.types[t];
const bnIdle = () => !(document.visibilityState === "visible" && document.hasFocus());
async function bnFire(title, body, route2, tag) {
  const pr = bnPrefs(); if (!pr.on || !("Notification" in window) || Notification.permission !== "granted") return; const opts = { body, icon: "icon-192.png", badge: "icon-192.png", tag, data: { go: route2 } };
  try { const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null; if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; } } catch (e) {}
  try { const nt = new Notification(title, opts); nt.onclick = () => { window.focus(); go(route2); nt.close(); }; } catch (e) {}
}
// Browser alerts work only while the app is open somewhere. Closed-app push needs a server sending Web Push
// (sw.js already has the "push" handler).
async function bnShow(n) {
  const pr = bnPrefs(); if (!pr.on || !bnWants(pr, n.type) || !bnIdle()) return; await profilesFor([n.actor_id]); let snip = "";
  if (n.post_id) { const { data } = await sb.from("posts").select("body,parent_id").eq("id", n.post_id).maybeSingle(); if (data) snip = (data.body || "").replace(/\[\/?c(=[a-z]+)?\]/gi, "").replace(/\|\|[\s\S]*?\|\|/g, "\u2588\u2588\u2588").replace(/\s+/g, " ").trim().slice(0, 120); }
  const sys = NOTE_SYS.has(n.type), u = PROF[n.actor_id]; bnFire(sys ? "Fireside" : dn(u), notifText(n) + (snip ? ": " + snip : ""), notifRoute(n, null, u), "fs-" + n.type + "-" + (n.post_id || n.id));
}
async function bnMsg(x) {
  if (!session || x.sender_id === session.user.id) return; const pr = bnPrefs(); if (!pr.on || !bnWants(pr, "message") || !bnIdle()) return; await profilesFor([x.sender_id]);
  bnFire(pname(x.sender_id), (x.body || "New message").slice(0, 140), "messages/" + x.conversation_id, "fs-msg-" + x.conversation_id);
}
if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data && e.data.go) go(e.data.go); });
function bnSettings(f) {
  f.append(el("h3", "", "Browser notifications")); const info = el("div", "un"), host = el("div"); f.append(info, host);
  const draw = () => { host.innerHTML = ""; const sup = "Notification" in window, perm = sup ? Notification.permission : "denied", pr = bnPrefs();
    info.textContent = !sup ? "This browser doesn't support notifications. On iPhone, install Fireside to your home screen first." : perm === "denied" ? "Notifications are blocked for this site. Allow them in your browser's site settings, then come back." : "Get alerts when Fireside is open in a tab or installed as an app but you're looking at something else. Fireside can't send alerts after it has been fully closed.";
    if (!sup || perm === "denied") return;
    const b = el("button", "pill" + (pr.on && perm === "granted" ? " ghost" : ""), pr.on && perm === "granted" ? "Turn off" : "Turn on notifications");
    b.onclick = async () => { if (pr.on && perm === "granted") { pr.on = false; bnSave(pr); draw(); return; } let p2 = Notification.permission; if (p2 !== "granted") p2 = await Notification.requestPermission(); if (p2 === "granted") { pr.on = true; bnSave(pr); bnFire("Fireside", "Browser notifications are on.", "notifications", "fs-test"); } draw(); }; host.append(b);
    if (pr.on && perm === "granted") BN_TYPES.forEach(([k, lab2]) => { const r = el("label", "bnrow"), c = el("input"); c.type = "checkbox"; c.checked = bnWants(pr, k); c.onchange = () => { pr.types[k] = c.checked; bnSave(pr); }; r.append(c, el("span", "", lab2)); host.append(r); }); };
  draw();
}

// ---------- YouTube content labels + guided attach flow ----------
// Keys are stored in the database: add new ones here AND in the SQL check; never rename old ones.
const YT_WARN = { violence: "violence", gore: "gore", blood: "blood", language: "strong language", scary: "scary or disturbing scenes", flashing: "flashing lights", drugs: "drugs or alcohol", selfharm: "self-harm or suicide topics" };
const YT_Q = [["violence", "Violence", "Fighting, assault, weapons used on people"], ["gore", "Gore", "Graphic injury, death or dead bodies"], ["blood", "Blood", "Visible blood, even without gore"], ["language", "Strong language", "Frequent swearing or slurs"],
  ["scary", "Scary or disturbing scenes", "Horror, jump scares, distressing events"], ["flashing", "Flashing lights", "Could affect people sensitive to flashing"], ["drugs", "Drugs or alcohol", "Use or promotion"], ["selfharm", "Self-harm or suicide", "Discussed or shown"]];
const YT_LEGACY = Date.parse("2026-12-21T00:00:00Z");
const warnList = ks => { const t = ks.map(k => YT_WARN[k]).filter(Boolean); return t.length < 2 ? t.join("") : t.length === 2 ? t.join(" and ") : t.slice(0, -1).join(", ") + " and " + t[t.length - 1]; };
function ytFlow(onAttach, onClose) {
  const box = el("div", "ytflow"), head = el("div", "ytfh"), body = el("div", "ytfb"), foot = el("div", "ytff"); box.append(head, body, foot); box.setAttribute("role", "group"); box.setAttribute("aria-label", "Embed a YouTube video");
  let step = 0, vid = null, nsfw = null, none = false; const picked = new Set();
  const nav = (back, txt, on, next) => { if (back) { const bk = el("button", "pill ghost", "Back"); bk.type = "button"; bk.onclick = () => { step--; draw(); }; foot.append(bk); } const n = el("button", "pill", txt); n.type = "button"; n.disabled = !on; n.onclick = next; foot.append(n); return n; };
  const s1 = () => {
    body.append(el("h4", "", "Paste a YouTube link"), el("div", "hint", "youtube.com, youtu.be, Shorts and live links all work. A start time like ?t=1m30s is kept."));
    const inp = el("input", "yturl"), em = el("div", "msg"); inp.type = "url"; inp.placeholder = "https://www.youtube.com/watch?v=\u2026"; inp.setAttribute("aria-label", "YouTube link"); inp.value = vid ? vid.raw || "" : ""; body.append(inp, em);
    const nx = nav(false, "Next", !!ytIds(inp.value).length, () => { const v = ytIds(inp.value)[0]; if (!v) return; vid = { id: v.id, t: v.t, raw: inp.value }; step = 1; draw(); });
    inp.oninput = () => { const ok = !!ytIds(inp.value).length; nx.disabled = !ok; em.textContent = !ok && inp.value.trim() ? "That doesn't look like a YouTube link." : ""; };
    inp.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); if (!nx.disabled) nx.click(); } if (e.key === "Escape") onClose(); }; setTimeout(() => inp.focus(), 0);
  };
  const s2 = () => {
    body.append(el("h4", "", "What's in this video?"), el("div", "hint", "Be honest. Videos with sensitive content can still be shared, but viewers get a warning first. NSFW videos are not allowed."));
    const pv = el("div", "yt ytprev"); pv.append(ytFrame(vid)); body.append(pv);
    const q1 = el("div", "ytq"), blk = el("div", "ytblock", "NSFW videos aren't allowed on Fireside, so this one can't be embedded."), q2 = el("div", "ytq"), noneBox = el("input"); let nxt;
    const sync = () => { blk.hidden = nsfw !== true; nxt.disabled = !(nsfw === false && (picked.size > 0 || none)); };
    q1.append(el("b", "", "Is this video NSFW?"), el("div", "hint", "Sexual content, nudity or porn."));
    [["No", false], ["Yes", true]].forEach(([l, val]) => { const r = el("label", "ytopt"), i = el("input"), t = el("div"); i.type = "radio"; i.name = "ytnsfw"; i.checked = nsfw === val; i.onchange = () => { nsfw = val; sync(); }; t.append(el("b", "", l)); r.append(i, t); q1.append(r); });
    q2.append(el("b", "", "Does it contain any of these?"), el("div", "hint", "Select all that apply."));
    YT_Q.forEach(([k, l, d]) => { const r = el("label", "ytopt"), i = el("input"), t = el("div"); i.type = "checkbox"; i.dataset.k = k; i.checked = picked.has(k);
      i.onchange = () => { if (i.checked) { picked.add(k); none = false; noneBox.checked = false; } else picked.delete(k); sync(); }; t.append(el("b", "", l), el("small", "", d)); r.append(i, t); q2.append(r); });
    { const r = el("label", "ytopt"), t = el("div"); noneBox.type = "checkbox"; noneBox.checked = none; noneBox.onchange = () => { none = noneBox.checked; if (none) { picked.clear(); q2.querySelectorAll("input[data-k]").forEach(x => { x.checked = false; }); } sync(); }; t.append(el("b", "", "None of these")); r.append(noneBox, t); q2.append(r); }
    body.append(q1, blk, q2); nxt = nav(true, "Next", false, () => { step = 2; draw(); }); sync();
  };
  const s3 = () => {
    const warn = [...picked], v = { id: vid.id, t: vid.t, warn }; body.append(el("h4", "", "Review"), el("div", "hint", warn.length ? "Viewers will see a warning first: This video may contain " + warnList(warn) + "." : "No warning will be shown. Viewers can watch right away."), ytEmbed(v));
    const c = el("label", "ytopt"), i = el("input"); i.type = "checkbox"; c.append(i, el("div", "", "I confirm these answers are accurate and this video is not NSFW.")); body.append(c);
    const ad = nav(true, "Attach video", false, () => { if (onAttach(v) !== false) onClose(); }); i.onchange = () => { ad.disabled = !i.checked; };
  };
  const draw = () => { head.innerHTML = ""; ["Link", "Content", "Review"].forEach((s, i) => head.append(el("span", "ytstep" + (i === step ? " on" : i < step ? " done" : ""), (i + 1) + ". " + s)));
    const x = iconBtn("close", "Cancel"); x.onclick = onClose; head.append(x); body.innerHTML = ""; foot.innerHTML = ""; [s1, s2, s3][step](); };
  draw(); return box;
}
