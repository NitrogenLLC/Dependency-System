/* =====================================================================================
   FIRESIDE - MAINTENANCE NOTES (read before changing things)
   Database: fireside-setup.sql, then fireside-update.sql, -2, -3, -4, -5 (in that order).
   Keep in sync (client <-> SQL):
     GAMES regexes      <-> profiles_game_accounts_ok        (update 1)
     REACTS             <-> post_reactions emoji check       (update 3)
     YT_WARN keys       <-> posts_attachments_validate       (update 4)
     NOTE_TXT / NOTE_ICO / BN_TYPES <-> types sent by push_notification (update 3)
   Rules:
     - All user text goes through textContent, or md() (which is DOMPurify-sanitized). Never
       put user text into innerHTML any other way.
     - A new table keyed by post_id needs public.post_visible(post_id) in its policy/view (update 5).
     - Cards are built by postEl(). Extra data loads in batches (queueNote/Poll/Rp/Rx/Comm/...),
       so never fetch once per post.
     - Changing sw.js? Bump its cache name V.
   ===================================================================================== */
const SUPABASE_URL = "https://uwmfhftvuooywawkkcxc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_efjS1JKdBdtgFdXlgS2BZg_jnENKF5h";
const LOGO = "data:image/png;base64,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", VB = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgaGVpZ2h0PSIyNHB4IiB3aWR0aD0iMjRweCIgZmlsbD0iIzAxODRmZSI+PHBhdGggZD0iTTguNiwyMi41TDYuNywxOS4zTDMuMSwxOC41bDAuMzUtMy43TDEsMTJMMy40NSw5LjJMMy4xLDUuNUw2LjcsNC43TDguNiwxLjVMMTIsMi45NUwxNS40LDEuNWwxLjksMy4ybDMuNiwwLjhMMjAuNTUsOS4yTDIzLDEybC0yLjQ1LDIuOGwwLjM1LDMuN2wtMy42LDAuOGwtMS45LDMuMkwxMiwyMS4wNUw4LjYsMjIuNVptMC44NS0yLjU1TDEyLDE4Ljg1bDIuNiwxLjFsMS40LTIuNGwyLjc1LTAuNjVMMTguNSwxNC4xTDIwLjM1LDEyTDE4LjUsOS44NWwwLjI1LTIuOEwxNiw2LjQ1bC0xLjQ1LTIuNEwxMiw1LjE1TDkuNCw0LjA1TDgsNi40NUw1LjI1LDcuMDVMNS41LDkuODVMMy42NSwxMkw1LjUsMTQuMUw1LjI1LDE2Ljk1TDgsMTcuNTVsMS40NSwyLjRaTTEyLDEyWm0tMS4wNSwzLjU1TDE2LjYsOS45TDE1LjIsOC40NUwxMC45NSwxMi43TDguOCwxMC42TDcuNCwxMmwzLjU1LDMuNTVaIi8+PC9zdmc+";
const $ = id => document.getElementById(id);
document.querySelectorAll("[data-logo]").forEach(i => i.src = LOGO); $("fav").href = LOGO;
if (document.fonts) document.fonts.load('24px "Material Symbols Rounded"', "home").then(() => document.documentElement.classList.add("ms-ready")).catch(() => {});
const MAX = 1000;
const SOCIALS = [["youtube","YouTube","https://www.youtube.com/@"],["github","GitHub","https://github.com/"],["snapchat","Snapchat","https://www.snapchat.com/add/"],["tiktok","TikTok","https://www.tiktok.com/@"],["instagram","Instagram","https://www.instagram.com/"],["facebook","Facebook","https://www.facebook.com/"],["x","X","https://x.com/"]];
const GAMES = [
  ["game_roblox", "Roblox", "sports_esports", /^[A-Za-z0-9_]{3,20}$/, "3-20 letters, numbers or _"],
  ["game_minecraft", "Minecraft", "sports_esports", /^[A-Za-z0-9_]{3,16}$/, "3-16 letters, numbers or _"],
  ["game_epic", "Epic Games Store", "sports_esports", /^[A-Za-z0-9][A-Za-z0-9 ._\[\]-]{2,31}$/, "3-32 characters: letters, numbers, spaces and . _ - [ ]"],
  ["game_ps5", "PlayStation (PS5)", "sports_esports", /^[A-Za-z][A-Za-z0-9_-]{2,15}$/, "3-16 characters, starts with a letter; letters, numbers, - and _"],
  ["game_xbox", "Xbox", "sports_esports", /^[A-Za-z0-9][A-Za-z0-9 ]{0,14}(#[0-9]{1,4})?$/, "letters, numbers and spaces (up to 15), optional #1234"]
];
const EMOJIS = ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "🥲", "😊", "😇", "🙂", "😉", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😏", "😴", "🤔", "🫡", "🤫", "🤭", "🙄", "😬", "😤", "😡", "🥶", "🥵", "🤯", "😱", "🤗", "🤠", "🥸", "🤓", "🧐", "😈", "👿", "💀", "☠️", "👻", "👽", "👾", "🤖", "🎃", "🥷", "🧙", "🧛", "🧟", "🧑\u200d🚀", "🧑\u200d🚒", "🧑\u200d🎤", "🦸", "🦹", "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🙈", "🐔", "🐧", "🐦", "🦅", "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝", "🦋", "🐢", "🐍", "🐙", "🦑", "🦀", "🐠", "🐬", "🐳", "🦈", "🐊", "🦖", "🐉", "🦎", "🦂", "🕷️", "🌵", "🌲", "🌴", "🍀", "🌸", "🌻", "🌙", "⭐", "🌈", "🔥", "💧", "⚡", "❄️", "🌊", "🌋", "🏔️", "☀️", "☄️", "🍕", "🍔", "🌮", "🍣", "🍩", "🍪", "🍦", "🍓", "🍉", "🥑", "🌶️", "☕", "🍺", "🎮", "🎧", "🎸", "🎹", "🥁", "🎯", "🎲", "♟️", "🏀", "⚽", "🏈", "🏆", "🥇", "🚀", "✈️", "🚗", "🏍️", "🚁", "⚓", "🛡️", "⚔️", "🏴\u200d☠️", "🔮", "💎", "👑", "💰", "🔑", "🧠", "🦾", "💡", "📷", "🎬", "🔭", "🧲", "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💯", "✨", "💥", "🌀", "🔱", "☮️", "☯️", "🇺🇸"];
const BANNERS = { ember: "linear-gradient(120deg,rgba(255,45,61,.75),rgba(47,107,255,.75))", ocean: "linear-gradient(120deg,#0b3d91,#00b4d8)", forest: "linear-gradient(120deg,#0f5132,#52b788)", royal: "linear-gradient(120deg,#3a0ca3,#b5179e)", sunset: "linear-gradient(120deg,#ff512f,#dd2476)", mono: "linear-gradient(120deg,#111,#5a5f66)", mint: "linear-gradient(120deg,#00b09b,#96c93d)", rose: "linear-gradient(120deg,#ee0979,#ff6a00)" };
const AVBG = { dark: "#15171a", blue: "#2f6bff", red: "#ff2d3d", green: "#16a34a", purple: "#7c3aed", orange: "#f97316", teal: "#0d9488", pink: "#ec4899" };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), HEX = /^#[0-9a-fA-F]{6}$/;
const avColor = v => own(AVBG, v) ? AVBG[v] : (HEX.test(v || "") ? v : "");
const bannerCss = v => { if (own(BANNERS, v)) return BANNERS[v]; const [a, b] = String(v || "").split(","); if (!HEX.test(a || "")) return "";
  return HEX.test(b || "") && b !== a ? "linear-gradient(120deg," + a + "," + b + ")" : a; };
const mem = {};
const safeStorage = {
  getItem: k => { try { return localStorage.getItem(k); } catch { return mem[k] ?? null; } },
  setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { mem[k] = v; } },
  removeItem: k => { try { localStorage.removeItem(k); } catch { delete mem[k]; } }
};
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: safeStorage } });
let wasDown = false, freshId = null, feedTab = "all", fposts = null, degradedWhy = "", degraded = false, loaded = false, dismissed = false, session = null, profile = null, posts = [], mode = "in", q = "", pv = false, rid = 0;

// Users may only use our spoiler / text-colour classes; anything else could imitate app UI.
DOMPurify.addHook("uponSanitizeAttribute", (n, d) => { if (d.attrName === "class") { d.attrValue = d.attrValue.split(/\s+/).filter(c => /^(spoil|tc-(red|orange|yellow|green|blue|purple|pink|gray)|language-[\w-]+)$/.test(c)).join(" "); d.keepAttr = !!d.attrValue; } });
DOMPurify.addHook("afterSanitizeAttributes", n => { if (n.tagName === "A") { n.setAttribute("target","_blank"); n.setAttribute("rel","noopener noreferrer nofollow"); }
  if (n.tagName === "SPAN" && n.classList && n.classList.contains("spoil")) { n.setAttribute("tabindex","0"); n.setAttribute("role","button"); n.setAttribute("title","Spoiler: click to reveal"); } });
const TCOLORS = [["red", "#ff5c6a"], ["orange", "#ff9a3c"], ["yellow", "#ffd166"], ["green", "#5be584"], ["blue", "#5b8cff"], ["purple", "#b794ff"], ["pink", "#ff7ac6"], ["gray", "#9aa0a6"]];
const colorize = t => String(t).replace(/\[c=(red|orange|yellow|green|blue|purple|pink|gray)\]([\s\S]*?)\[\/c\]/gi, (m, k, x) => '<span class="tc-' + k.toLowerCase() + '">' + x + '</span>');
const spoilize = t => String(t).split(/(```[\s\S]*?```|`[^`\n]*`)/g).map((s, i) => i % 2 ? s : s.replace(/\|\|(?=\S)([^\n]*?\S)\|\|/g, '<span class="spoil">$1</span>')).join("");
const mdCache = new Map();
const md = t => { let h = mdCache.get(t); if (h === undefined) { h = mdRaw(t); if (mdCache.size > 500) mdCache.delete(mdCache.keys().next().value); mdCache.set(t, h); } return h; };
const mdRaw = t => { try { return DOMPurify.sanitize(marked.parse(spoilize(colorize(t)), { breaks: true, gfm: true }), {
  // SECURITY: allow-list only. No ids/names (DOM clobbering), data-*, style, buttons or dialogs from user text.
  ALLOWED_TAGS: ["p","br","strong","b","em","i","del","s","a","code","pre","blockquote","ul","ol","li","h1","h2","h3","h4","h5","h6","hr","span","table","thead","tbody","tr","th","td"],
  ALLOWED_ATTR: ["href","class","title","start","align","target","rel"], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false, ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i }); }
  catch (e) { const d = document.createElement("div"); d.textContent = t; return d.innerHTML.replace(/\n/g, "<br>"); } };
const ago = d => { const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return "now"; if (s < 3600) return Math.floor(s/60) + "m"; if (s < 86400) return Math.floor(s/3600) + "h";
  return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const icon = n => el("span", "ms", n);
const dn = p => (p && (p.display_name || p.username)) || "unknown";
const myName = () => profile ? profile.username : "";
function av(name, emoji, bg) { const d = el("div", "av" + (emoji ? " emo" : ""));
  if (emoji) { d.textContent = emoji; const col = avColor(bg); if (col) d.style.background = col; } else { d.textContent = (name || "?")[0].toUpperCase(); let h = 0; for (const c of name || "") h = (h * 31 + c.charCodeAt(0)) % 360;
    d.style.background = ["#2f6bff","#ff2d3d","#1a1a1a"][h % 3]; if (h % 3 === 2) d.style.border = "1px solid #fff"; } return d; }
const STAFF = "data:image/png;base64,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";
function staffMark() { const i = new Image(); i.className = "vbadge staff"; i.src = STAFF; i.alt = "Fireside staff"; i.title = "Fireside staff"; return i; }
function marks(u, host) { if (u && u.verified) host.append(badge()); if (u && u.staff) host.append(staffMark()); }
function badge() { const i = new Image(); i.className = "vbadge"; i.src = VB; i.alt = "Verified"; i.title = "Verified"; return i; }

// ---------- router (#home, #search, #profile, #profile/name, #settings) ----------
function hashTarget() { try { if (window.parent !== window) { void window.parent.location.href; return window.parent; } } catch (e) {} return window; }
const T = hashTarget();
const getRoute = () => { try { return decodeURIComponent((T.location.hash || "").replace(/^#\/?/, "")) || "home"; } catch { return "home"; } };
const go = r => { if (getRoute() === r) route(); else T.location.hash = r; window.scrollTo(0, 0); };
T.addEventListener("hashchange", () => route());
function setNav(page) { document.querySelectorAll("[data-p]").forEach(b => b.classList.toggle("on", b.dataset.p === (page === "community" ? "communities" : page))); }
function renderMain() { route(); }
function route() {
  const [page, arg] = getRoute().split("/"); setNav(page); if (page !== "community") curCommId = null; $("tabs").hidden = true; if (page !== "messages") closeThread();
  if (page === "profile") return renderProfile(arg || (session ? myName() : ""));
  if (page === "moderation") return renderModeration();
  if (page === "notifications") return renderNotifications();
  if (page === "messages") return renderMessages(arg);
  if (page === "tag") return renderTag(arg);
  if (page === "followers" || page === "following") return renderFollowList(page, arg);
  if (page === "post") return renderPost(arg);
  if (page === "settings") return renderSettings();
  if (page === "communities") return renderCommunities();
  if (page === "community") return renderCommunity(arg);
  if (page === "analytics") return renderAnalytics();
  if (page === "search") return renderSearch();
  renderHome();
}

// ---------- posts ----------
const cnt = a => (a && a[0] && a[0].count) || 0;
const myLikes = new Set();
// ---------- little effects ----------
function pop(node) { node.classList.remove("pop"); void node.offsetWidth; node.classList.add("pop"); setTimeout(() => node.classList.remove("pop"), 700); }
function tick(node) { node.classList.remove("tick"); void node.offsetWidth; node.classList.add("tick"); }
function burst(node, kind) {
  if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = node.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, like = kind === "like";
  const ring = el("span", "fxring"); ring.style.cssText = "left:" + cx + "px;top:" + cy + "px;border-color:" + (like ? "var(--red)" : "var(--blue2)"); document.body.append(ring); setTimeout(() => ring.remove(), 600);
  const n = like ? 9 : 12, cols = like ? ["#ff2d3d", "#ff7a1a", "#ffd166", "#fff"] : ["#2f6bff", "#5b8cff", "#fff", "#ff2d3d"];
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random() * 0.4, d = (like ? 26 : 40) + Math.random() * 18, f = el("span", "fx");
    f.style.cssText = "left:" + cx + "px;top:" + cy + "px;--dx:" + (Math.cos(a) * d).toFixed(1) + "px;--dy:" + (Math.sin(a) * d).toFixed(1) + "px;background:" + cols[i % cols.length];
    if (!like && i % 3 === 0) { f.textContent = "\u2728"; f.style.cssText += ";background:none;width:auto;height:auto;font-size:14px;line-height:1"; }
    document.body.append(f); setTimeout(() => f.remove(), 750); }
}
const live = { like: new Map(), reply: new Map(), follow: new Map(), rp: new Map(), rx: new Map() };
function track(kind, id, node, fn) { const m = live[kind]; if (!m.has(id)) m.set(id, new Set()); m.get(id).add({ node, fn }); }
// Drops listeners whose card has left the page. Call only after new cards are attached.
function sweepLive() { Object.values(live).forEach(m => m.forEach((set, id) => { set.forEach(x => { if (!x.node.isConnected) set.delete(x); }); if (!set.size) m.delete(id); })); }
function bump(kind, id, d) { const set = live[kind].get(id); if (!set) return; for (const x of [...set]) { if (!x.node.isConnected) set.delete(x); else x.fn(d); } }
function actions(p) {
  const w = el("div", "acts"), n = el("span"), rn = el("span");
  if (p._likes === undefined) p._likes = cnt(p.likes); if (p._replies === undefined) p._replies = cnt(p.replies);
  const rep = el("button", "act"); rep.title = "Reply"; rep.append(icon("chat_bubble"), rn); rep.onclick = () => go("post/" + p.id);
  const lk = el("button", "act like"); lk.title = "Like"; lk.append(icon("favorite"), n);
  let lastL = p._likes, lastR = p._replies;
  const paint = () => { lk.classList.toggle("liked", myLikes.has(p.id)); n.textContent = p._likes || ""; rn.textContent = p._replies || "";
    if (p._likes !== lastL) { tick(n); lastL = p._likes; } if (p._replies !== lastR) { tick(rn); lastR = p._replies; } }; paint();
  track("like", p.id, lk, d => { p._likes = Math.max(0, p._likes + d); paint(); });
  track("reply", p.id, rep, d => { p._replies = Math.max(0, p._replies + d); paint(); });
  lk.onclick = async () => { if (!session) { openAuth("in"); return; } lk.disabled = true; const had = myLikes.has(p.id);
    if (had) { myLikes.delete(p.id); p._likes = Math.max(0, p._likes - 1); } else { myLikes.add(p.id); p._likes++; } paint(); if (!had) { pop(lk.firstChild); burst(lk.firstChild, "like"); }
    const { error } = had ? await sb.from("likes").delete().eq("post_id", p.id).eq("user_id", session.user.id) : await sb.from("likes").insert({ post_id: p.id });
    if (error) { if (had) { myLikes.add(p.id); p._likes++; } else { myLikes.delete(p.id); p._likes = Math.max(0, p._likes - 1); } paint(); }
    lk.disabled = false; };
  const nb = el("button", "act"); nb.title = "Community notes"; nb.setAttribute("aria-label", "Community notes"); nb.append(icon("sticky_note_2")); nb.onclick = () => { notesJump = true; go("post/" + p.id); };
  const rb = el("button", "act rp"), rn2 = el("span"); rb.title = "Repost or quote"; rb.setAttribute("aria-label", "Repost or quote"); rb.append(icon("repeat"), rn2);
  const paintR = () => { const s = rpState.get(p.id) || { n: 0, mine: false }; rb.classList.toggle("reposted", !!s.mine); rn2.textContent = s.n || ""; }; paintR();
  track("rp", p.id, rb, paintR); queueRp(p.id, paintR);
  rb.onclick = e => { e.stopPropagation(); openRepostMenu(rb, p); };
  const xb = el("button", "act"); xb.title = "React"; xb.setAttribute("aria-label", "React"); xb.append(icon("add_reaction")); xb.onclick = e => { e.stopPropagation(); openRxPicker(xb, p); };
  w.append(rep, rb, lk, xb, nb); return w;
}
function ytIds(text) {
  const re = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?[^\s]*?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})([^\s<>"']*)/gi, out = [], seen = new Set(); let m;
  while ((m = re.exec(text || ""))) { if (seen.has(m[1])) continue; seen.add(m[1]); let t = 0; const q = /[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(\d+)?s?/i.exec(m[2] || "");
    if (q) t = (+q[1] || 0) * 3600 + (+q[2] || 0) * 60 + (+q[3] || 0); out.push({ id: m[1], t: Math.min(t, 86400) }); }
  return out;
}
function ytFrame(v) {
  const f = document.createElement("iframe");
  f.src = "https://www.youtube-nocookie.com/embed/" + v.id + "?rel=0" + (v.t ? "&start=" + v.t : ""); f.title = "YouTube video player"; f.loading = "lazy";
  f.allow = "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin";
  f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation allow-popups"); return f;
}
// warn: [] = declared clear (plays), [..] = warning gate, null/missing = never checked (neutral gate).
function ytEmbed(v) {
  const w = el("div", "yt"), warn = Array.isArray(v.warn) ? v.warn.filter(k => YT_WARN[k]) : null;
  const play = () => { w.innerHTML = ""; w.classList.remove("gated"); w.append(ytFrame(v)); };
  if (warn && !warn.length) { play(); return w; }
  w.classList.add("gated"); const g = el("div", "ytgate"), go2 = el("button", "pill ghost", warn ? "Click to watch anyway" : "Click to watch");
  go2.type = "button"; go2.onclick = e => { e.stopPropagation(); play(); };
  g.append(icon(warn ? "warning" : "visibility_off"), el("div", "ytgt", warn ? "This video may contain " + warnList(warn) : "This video hasn't been content-checked"),
    el("div", "ytgs", warn ? "The person who shared it flagged this content." : "It was shared before content labels existed."), go2); w.append(g); return w;
}
// Builds one post card. Also used by profile, search, thread and community views, so test those too.
function postEl(p, big) {
  const pr = p.profiles || {}, un = pr.username || "unknown", art = el("article", "post" + (big ? " big" : ""));
  const a = av(dn(pr), pr.avatar, pr.avatar_bg); a.style.cursor = "pointer"; a.onclick = () => go("profile/" + un);
  const c = el("div", "c"), meta = el("div", "meta"), nm = el("span", "nm", dn(pr)); nm.onclick = a.onclick; meta.append(nm);
  marks(pr, meta);
  const when = el("span", "", "@" + un + " \u00b7 " + ago(p.created_at)); meta.append(when);
  if (p.moderated_at) { const t = el("span", "ed", "(Moderated)"); t.title = "Edited by a Fireside moderator"; meta.append(t); } else if (p.edited_at) { const t = el("span", "ed lnk", "(Edited)"); t.title = "Edited " + new Date(p.edited_at).toLocaleString() + " \u00b7 view history"; t.onclick = e => { e.stopPropagation(); openHistory(p); }; meta.append(t); }
  if (freshId === p.id) { art.classList.add("fresh"); freshId = null; }
  if (session && p.user_id === session.user.id) {
    const ib = (ico, tip, cls) => { const b = el("button", "ib" + (cls ? " " + cls : "")); b.type = "button"; b.title = tip; b.setAttribute("aria-label", tip); b.append(icon(ico)); return b; };
    const grp = el("span", "ibs");
    if (!p.parent_id && /^profile/.test(getRoute()) && profile) { const pinned = profile.pinned_post_id === p.id, pb = ib("push_pin", pinned ? "Unpin from profile" : "Pin to profile"); if (pinned) pb.classList.add("on");
      pb.onclick = async () => { const { error } = await sb.from("profiles").update({ pinned_post_id: pinned ? null : p.id }).eq("id", session.user.id); if (!error) { await loadProfile(); route(); } }; grp.append(pb); }
    const eb = ib("edit", "Edit post"); eb.onclick = () => startEdit();
    const d = ib("delete", "Delete post", "dang");
    d.onclick = async () => { if (!d.dataset.s) { d.dataset.s = 1; d.classList.add("arm"); d.title = "Click again to delete"; d.firstChild.textContent = "delete_forever";
        setTimeout(() => { delete d.dataset.s; d.classList.remove("arm"); d.title = "Delete post"; d.firstChild.textContent = "delete"; }, 3000); return; }
      const { error } = await sb.from("posts").delete().eq("id", p.id); if (!error) { posts = (posts || []).filter(x => x.id !== p.id); if (fposts) fposts = fposts.filter(x => x.id !== p.id); older = older.filter(x => x.id !== p.id); folOlder = folOlder.filter(x => x.id !== p.id); dropCards(p.id); if (getRoute() === "post/" + p.id) go("home"); } };
    const ab = ib("bar_chart", "View analytics"); ab.onclick = () => openAnalytics(p); grp.append(ab, eb, d); meta.append(grp); } else if (session) { const rb = iconBtn("flag", "Report post"), g2 = el("span", "ibs"); rb.onclick = () => openReport("post", p.id, "Report this post by @" + un); g2.append(rb); meta.append(g2); }
  const body = el("div", "md"); body.innerHTML = md(p.body); linkify(body); resolveMentions(body); const eh = el("div", "embeds"), drawEmbeds = () => { eh.innerHTML = ""; const have = new Set();
    (Array.isArray(p.attachments) ? p.attachments : []).slice(0, 2).forEach(a => { if (a && a.type === "youtube" && /^[A-Za-z0-9_-]{11}$/.test(a.id || "")) { have.add(a.id); eh.append(ytEmbed({ id: a.id, t: +a.t || 0, warn: Array.isArray(a.warn) ? a.warn : null })); } });
    if ((pr.verified || pr.staff) && new Date(p.created_at) < YT_LEGACY) ytIds(p.body).filter(v => !have.has(v.id)).slice(0, Math.max(0, 2 - have.size)).forEach(v => eh.append(ytEmbed({ id: v.id, t: v.t, warn: null }))); }; drawEmbeds();
  art.dataset.post = p.id; const ns = el("div", "cnslot"), qs = el("div", "qslot"), ps = el("div", "pollslot"), ts = el("div", "thslot"), cs = el("div", "cchip"); c.append(meta, cs, body, qs, ps, eh); if (supportHit(p.body)) c.append(helpBar()); c.append(ts, ns, rxSlot(p), actions(p)); art.append(a, c); if (!big) queueNote(p.id, ns);
  if (p.community_id && p.community_id !== curCommId) queueComm(p.community_id, cs);
  { const mineP = session && p.user_id === session.user.id; if (viewObs && !mineP) { art.dataset.pid = p.id; viewObs.observe(art); } if (big && !mineP) trackPost(p.id, "open");
    body.addEventListener("click", e => { const a2 = e.target.closest("a"); if (a2 && !a2.classList.contains("tg") && !mineP) trackPost(p.id, "click"); }); }
  if (p.quote_of) queueQuote(p.quote_of, qs);
  if (!p.parent_id) queuePoll(p, ps);
  if (!big && !p.parent_id) queueThread(p.id, ts);
  if (p.thread_root && !big) { const tl = el("button", "thl"); tl.type = "button"; tl.append(icon("forum"), "Part of a thread \u00b7 View thread"); tl.onclick = () => go("post/" + p.thread_root); ts.append(tl); }
  if (p._rp) { const rl = el("div", "rpl"), u = PROF[p._rp.user_id], mineRp = session && p._rp.user_id === session.user.id, a2 = el("a", "", mineRp ? "You" : dn(u)); a2.onclick = e => { e.stopPropagation(); if (u) go("profile/" + u.username); }; rl.append(icon("repeat"), a2, " reposted"); c.prepend(rl); }
  const flash = n => { n.classList.remove("fresh"); void n.offsetWidth; n.classList.add("fresh"); setTimeout(() => n.classList.remove("fresh"), 1400); };
  function startEdit() {
    if (c.querySelector(".editor")) return;
    const edr = el("div", "editor"), ta = el("textarea"), row = el("div", "erow"), cn = el("span", "cnt"), sv = el("button", "pill", "Save"), cx = el("button", "pill ghost", "Cancel"), em = el("div", "msg");
    ta.value = p.body; ta.maxLength = MAX; ta.rows = 3; ta.setAttribute("aria-label", "Edit post");
    let flaggedE = false;
    const upd = () => { cn.textContent = ta.value.length + "/" + MAX; sv.disabled = !ta.value.trim() || ta.value.trim() === p.body || flaggedE; ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 320) + "px"; };
    ta.oninput = upd; modLive(ta, bad => { flaggedE = bad; em.textContent = bad ? MOD_MSG : ""; upd(); }); row.append(cn, cx, sv); edr.append(ta, row, em); attachMentions(ta, edr); body.hidden = true; body.after(edr); ta.focus(); upd();
    const close = () => { edr.remove(); body.hidden = false; };
    cx.onclick = close;
    sv.onclick = async () => { sv.disabled = true; em.textContent = ""; if (await modBad(ta.value)) { flaggedE = true; em.textContent = MOD_MSG; upd(); return; }
      const { data, error } = await sb.from("posts").update({ body: ta.value.trim() }).eq("id", p.id).select("body,edited_at").single();
      if (error) { em.textContent = isModErr(error) ? MOD_MSG : /column|schema cache|permission|policy/i.test(error.message) ? "Editing needs the latest fireside-setup.sql in Supabase." : error.message; upd(); return; }
      p.body = data.body; p.edited_at = data.edited_at || new Date().toISOString(); body.innerHTML = md(p.body); linkify(body); resolveMentions(body); drawEmbeds(); close();
      if (!meta.querySelector(".ed")) { const t = el("span", "ed lnk", "(Edited)"); t.title = "Edited just now \u00b7 view history"; t.onclick = e => { e.stopPropagation(); openHistory(p); }; when.after(t); } flash(art); };
    ta.onkeydown = e => { if (e.key === "Escape") close(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !sv.disabled) sv.click(); };
  }
  art.onclick = e => { const t = e.target.closest("a.tg"); if (t) { e.preventDefault(); go(t.dataset.r); return; } if (!e.target.closest("a,button,.nm,textarea,.editor,.yt,.poll,.qcard,.spoil,.thl,.rpl")) go("post/" + p.id); };
  { const fk = fxKind(p.body); if (fk) fxWatch(art, p.id, fk); }
  return art;
}
const note = (h, t) => { const n = el("div", "note"); n.append(el("b", "", h), el("span", "", t)); return n; };
// Reuses unchanged cards (never moving them, so videos keep playing); only new/changed ones are built.
function syncCards(host, list) {
  const key = p => p.id + "|" + (p._rp ? p._rp.user_id : "");
  // _sig = content, _cnt = like/reply counts. Cards with a video or opened spoiler ignore count changes.
  const sig = p => JSON.stringify([p.body, p.edited_at, p.moderated_at, p.attachments, p.profiles && [p.profiles.display_name, p.profiles.avatar]]), cnts = p => JSON.stringify([p.likes, p.replies]);
  const old = new Map([...host.children].filter(n => n._key).map(n => [n._key, n]));
  const nodes = list.map(p => { let n = old.get(key(p)); if (!n || n._sig !== sig(p) || (n._cnt !== cnts(p) && !n.querySelector("iframe,.spoil.rev"))) { n = postEl(p); n._key = key(p); n._sig = sig(p); n._cnt = cnts(p); } return n; });
  const want = new Set(nodes); [...host.children].forEach(n => { if (n._key && !want.has(n)) n.remove(); });
  let ref = [...host.children].find(n => n._key) || null;
  nodes.forEach(n => { if (n === ref) ref = ref.nextElementSibling; else host.insertBefore(n, ref); });
}
function dropCards(id) { document.querySelectorAll("article.post").forEach(n => { if (n.dataset.post === String(id)) n.remove(); }); }
function renderFeed() {
  const f = $("feed"); if (!f) return;
  const fol = feedTab === "following" && session, list = fol ? fposts : posts;
  if (!loaded || list === null) { f.innerHTML = '<div class="sk"></div>'.repeat(3); return; }
  f.querySelectorAll(":scope > :not(article)").forEach(n => n.remove()); if (degraded) { const d = el("div", "note err", "Likes and replies are off. Supabase said: " + degradedWhy + " \u2192 run the latest fireside-setup.sql, then refresh."); d.style.padding = "12px 16px"; f.prepend(d); }
  if (!list.length) { f.innerHTML = ""; f.append(fol ? note("Nothing here yet", "Follow people to see their posts in this tab.") : note("No posts yet", "Be the first to start the conversation.")); return; }
  syncCards(f, list);
  sweepLive();
}
function renderSide() { fillTrends($("trends")); fillSuggest($("suggest"), 3); }
async function withProfiles(list) {
  const ids = [...new Set(list.map(x => x.user_id))]; if (!ids.length) return;
  const { data } = await sb.from("profiles").select("*").in("id", ids);
  const by = {}; (data || []).forEach(u => by[u.id] = u); list.forEach(x => x.profiles = by[x.user_id] || null);
}
const PSEL = "*,likes(count)";
async function withReplyCounts(list) { const ids = list.map(x => x.id); if (!ids.length) return;
  let { data, error } = await sb.from("posts").select("parent_id,thread_root").in("parent_id", ids); if (error) ({ data } = await sb.from("posts").select("parent_id").in("parent_id", ids)); const c = {};
  (data || []).forEach(r => { if (!r.thread_root) c[r.parent_id] = (c[r.parent_id] || 0) + 1; }); list.forEach(x => x.replies = [{ count: c[x.id] || 0 }]); }
async function loadMyLikes(list) { if (!session || !list.length) return;
  const { data } = await sb.from("likes").select("post_id").eq("user_id", session.user.id).in("post_id", list.map(x => x.id)); (data || []).forEach(r => myLikes.add(r.post_id)); }
let loadSeq = 0, loadTm = 0, older = [], homeCur = null, folOlder = [], folCur = null;
const PAGE = 30, joinOlder = (top, extra) => { const have = new Set(top.filter(x => !x._rp).map(x => x.id)); return [...top, ...extra.filter(x => !have.has(x.id))]; };
// Next page of top-level posts older than "cursor". filter() narrows the query.
async function fetchPage(filter, cursor) {
  const r = await filter(sb.from("posts").select(PSEL).is("parent_id", null)).lt("created_at", cursor).order("created_at", { ascending: false }).limit(PAGE);
  if (r.error) throw r.error; const d = r.data || [], next = d.length ? d[d.length - 1].created_at : cursor; if (d.length) await hydrate(d); return { d, next, more: d.length === PAGE };
}
// Calls more() when the end of "host" nears the screen; more() resolves false when there is nothing left.
function infinite(host, more) {
  const s = el("div", "more"); s.style.cssText = "padding:18px;text-align:center;color:var(--dim);min-height:40px"; host.after(s); if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(async es => { if (!es[0].isIntersecting || s._busy) return; if (!s.isConnected) { io.disconnect(); return; } s._busy = true; s.textContent = "Loading\u2026";
    let go2; try { go2 = await more(); } catch (e) { s.textContent = "Couldn't load more. Scroll to retry."; s._busy = false; return; }
    s.textContent = go2 === false ? "You're all caught up." : ""; s._busy = false; io.unobserve(s); if (go2 === "wait") setTimeout(() => io.observe(s), 800); else if (go2) io.observe(s); }, { rootMargin: "600px" }); io.observe(s);
}
async function moreHome() {
  const fol = feedTab === "following" && session, cur = fol ? folCur : homeCur; if (!cur) return (fol ? fposts : posts) === null || !loaded ? "wait" : false;
  const ids = fol ? [session.user.id, ...myFollowing] : null, pg = await fetchPage(q2 => ids ? q2.in("user_id", ids) : q2, cur), add = pg.d.filter(x => !x.community_id);
  if (fol) { folCur = pg.more ? pg.next : null; folOlder.push(...add); fposts = joinOlder(fposts || [], add); } else { homeCur = pg.more ? pg.next : null; older.push(...add); posts = joinOlder(posts || [], add); }
  renderFeed(); return pg.more;
}
async function addReply(parentId, id, comp) {
  if (!id || !comp.isConnected) return; const r = await sb.from("posts").select(PSEL).eq("id", id).maybeSingle(); if (!r.data) return; await hydrate([r.data]);
  const empty = comp.parentElement.querySelector(".note:last-child"); if (empty && /No replies yet/.test(empty.textContent)) empty.remove(); comp.parentElement.append(postEl(r.data));
}
const loadPostsSoon = () => { clearTimeout(loadTm); loadTm = setTimeout(loadPosts, 500); };   // many realtime events -> one reload
async function loadPosts() {
  const seq = ++loadSeq;
  let res = await sb.from("posts").select(PSEL).is("parent_id", null).order("created_at", { ascending: false }).limit(PAGE);
  degraded = false;
  if (res.error) { const res0 = res.error; res = await sb.from("posts").select("id,body,created_at,user_id").order("created_at", { ascending: false }).limit(100); degraded = !res.error; if (degraded) degradedWhy = res0.message; }
  if (seq !== loadSeq) return; const { data, error } = res; loaded = true;
  if (error) { const f = $("feed"); if (f) { f.innerHTML = '<div class="note err"></div>'; f.firstChild.textContent = "Could not load posts [build 24]: " + error.message + " \u2192 Run fireside-setup.sql in Supabase (SQL Editor), then refresh."; } return; }
  await Promise.all([withProfiles(data), loadMyLikes(data), withReplyCounts(data)]); const merged = await mergeReposts(data.filter(x => !x.community_id)); if (seq !== loadSeq) return; if (!older.length) homeCur = data.length === PAGE ? data[data.length - 1].created_at : null; posts = joinOlder(merged, older); renderFeed(); renderSide(); if (getRoute().split("/")[0] === "search" && !q.trim()) route();
}
async function loadProfile() { profile = null; sugCache = null;
  if (session) { const { data } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle(); profile = data; } renderChip(); staffUI(); }
