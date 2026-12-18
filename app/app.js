/* Revision Quest app engine. Renders the hub, lessons and tests from content/*.js data files.
   Works on GitHub Pages (https) and when index.html is opened straight from a folder. */
(function () {
"use strict";
const $ = id => document.getElementById(id);
const app = $("app");
const Q = window.Quest = { cat: null, L: {}, wait: {}, pc: null, pass: null, keys: {} };
try { Q.pass = sessionStorage.getItem("rq-parent") || null; } catch (e) {}

/* ---------- data hooks called by content files ---------- */
Quest.catalog = d => { Q.cat = d; route(); };
Quest.lesson = d => { const k = d.base + "/" + d.id; Q.L[k] = d; (Q.wait[k] || []).forEach(f => f(d)); delete Q.wait[k]; };
Quest.parentCheck = d => { Q.pc = d; };
function loadLesson(base, id) {
  const k = base + "/" + id;
  if (Q.L[k]) return Promise.resolve(Q.L[k]);
  return new Promise((res, rej) => {
    (Q.wait[k] = Q.wait[k] || []).push(res);
    if (Q.wait[k].length > 1) return;
    const s = document.createElement("script");
    s.src = "content/" + base + "/" + id + ".js";
    s.onerror = () => rej(new Error("Could not load " + s.src));
    document.body.appendChild(s);
  });
}

/* ---------- helpers ---------- */
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SUPC = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ˣⁿᵐ";
function fmt(s, box) {
  let t = esc(s);
  const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
  t = t.replace(/\^□/g, "<sup>□</sup>").replace(new RegExp("([" + SUPC + "]+)□", "g"), "$1<sup>□</sup>");
  t = t.replace(/\(([^()]+)\)\/\(([^()]+)\)/g, (m, a, b) => fr(a, b));
  t = t.replace(/\(([^()]+)\)\/([\w□]+)/g, (m, a, b) => fr("(" + a + ")", b));
  t = t.replace(/(^|[^\w.])(\d+) (\d+|□)\/(\d+|□)(?!\w)/g, (m, p, w, a, b) => p + w + "&#8239;" + fr(a, b));
  t = t.replace(new RegExp("([\\w□" + SUPC + ".]+)\\/([\\w□" + SUPC + "]+)", "g"), (m, a, b) => fr(a, b));
  let n = 0;
  return t.replace(/□/g, () => box ? box(n++) : '<span class="tbox"></span>');
}
const KEYP = "rq:";
function load(k) { try { return JSON.parse(localStorage.getItem(KEYP + k) || "null"); } catch (e) { return null; } }
function store(k, v) { try { localStorage.setItem(KEYP + k, JSON.stringify(v)); } catch (e) {} }
const blank = () => ({ w: [], rk: false, ex: false, yt: {}, t: {}, p: {}, b: {}, q: {}, v: {}, tries: {}, mode: "online", cel: false, score: 0, done: false });
const sum = o => Object.values(o || {}).reduce((a, b) => a + (typeof b === "number" ? b : 0), 0);
const cnt = o => Object.values(o || {}).filter(v => v === true).length;
function xpOf(s, type) {
  if (!s) return 0;
  if (type === "test") return sum(s.q) * 10;
  return s.w.length * 10 + (s.rk ? 20 : 0) + cnt(s.yt) * 20 + cnt(s.t) * 10 + cnt(s.p) * 10 + sum(s.b) * 20;
}
const rank = p => p >= .85 ? "Grand Master" : p >= .6 ? "Master" : p >= .35 ? "Pro" : p >= .12 ? "Apprentice" : "Rookie";
const LRANK = p => p >= .8 ? "Level Master" : p >= .5 ? "Pro" : p >= .2 ? "Apprentice" : "Rookie";
function subjectOf(id) { return Q.cat.subjects.find(s => s.id === id) || Q.cat.subjects[0]; }
function setColour(c) {
  const r = document.documentElement.style;
  r.setProperty("--sc", c);
  r.setProperty("--sc2", `color-mix(in srgb, ${c} 82%, black)`);
  r.setProperty("--sc3", `color-mix(in srgb, ${c} 58%, black)`);
  document.querySelector('meta[name="theme-color"]').content = c;
}
function asset(base, id, f) { return "assets/" + base + "/" + (id ? id + "/" : "") + f; }

/* ---------- router ---------- */
let cur = null;
function route() {
  if (!Q.cat) return;
  const h = decodeURIComponent(location.hash.slice(1));
  const parts = h.split("--");
  cur = null;
  if (parts.length === 3) return openLesson(parts[0], parts[1], parts[2]);
  let sub = parts[0] && Q.cat.subjects.some(s => s.id === parts[0]) ? parts[0] : (load("hub") || {}).sub;
  hub(subjectOf(sub).id);
}
addEventListener("hashchange", () => { route(); scrollTo(0, 0); });

/* ---------- hub ---------- */
function courseStats(base, course) {
  let xp = 0, max = 0;
  const per = {};
  course.sections.forEach(sec => sec.lessons.forEach(l => {
    const s = load(base + "/" + l.id);
    const x = xpOf(s, l.type);
    per[l.id] = { s, x };
    xp += x; max += l.maxXP;
  }));
  return { xp, max, per };
}
/* progression: a level opens when the one before it has its boss beaten (or a parent unlocks it) */
function passOf(l) { return l.pass || Math.ceil(l.total * .6); }
function passed(base, l) { const s = load(base + "/" + l.id); return !!(s && s.done && s.score >= passOf(l)); }
function unlocks(base) { return Object.assign({ all: false, ids: [] }, load("unlock:" + base) || {}); }
function isOpen(base, flat, i) {
  if (i <= 0) return true;
  const u = unlocks(base);
  return u.all || u.ids.includes(flat[i].id) || passed(base, flat[i - 1]);
}
const LOCK = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg>';
function hub(subId) {
  const sub = subjectOf(subId);
  store("hub", { sub: sub.id });
  setColour(sub.colour);
  document.title = "Revision Quest · " + sub.name;
  let totalXP = 0, totalMax = 0;
  const courses = sub.courses.map(co => {
    const base = sub.id + "/" + co.id;
    const st = courseStats(base, co);
    totalXP += st.xp; totalMax += st.max;
    return { co, base, st };
  });
  const tabs = Q.cat.subjects.map(s => `<button data-act="sub" data-id="${esc(s.id)}" aria-pressed="${s.id === sub.id}">${esc(s.name)}${s.courses.length ? "" : ' <span class="soon">soon</span>'}</button>`).join("");
  const first = courses[0];
  const fflat = first ? first.co.sections.flatMap(sec => sec.lessons) : [];
  const path = first ? fflat.map((l, i) => {
    const p = first.st.per[l.id]; const s = p.s;
    const open = isOpen(first.base, fflat, i);
    const cls = (l.type === "test" ? "test " : "") + (s && s.done && s.score >= passOf(l) ? "done" : !open ? "locked" : p.x > 0 ? "prog" : "");
    return `<a class="${cls}" href="#${esc(first.base.replace("/", "--"))}--${esc(l.id)}" title="${esc(l.title)}${open ? "" : " (locked)"}">${open ? esc(l.level) : LOCK}</a>`;
  }).join("") : "";
  const pct = totalMax ? totalXP / totalMax : 0;
  let body = `<section class="band hubhero"><div class="wrap hh"><div>
    <div class="subs" role="group" aria-label="Subjects">${tabs}</div>
    <h1>${esc(sub.name)} quest</h1>
    <p>${esc(sub.courses.length ? (first.co.blurb || sub.blurb) : sub.blurb)}</p>
    <div class="xpw"><div class="xpt"><span>${rank(pct)}</span><span>${totalXP} / ${totalMax} XP</span></div><div class="bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div></div>
   </div>
   ${first ? `<div class="map"><h3><span>${esc(first.co.name)} level map</span><span style="color:#64748b;font-size:14px">${esc(first.co.teacher || "")}</span></h3><div class="path">${path}</div>
     <p style="margin:12px 0 0;font-size:14px;color:#334155">Yellow: started · Teal with a tick: boss beaten · Padlock: beat the level before to open it · Dashed: progress test</p></div>` : ""}
  </div></section>`;
  if (!sub.courses.length) {
    body += `<section class="band"><div class="wrap"><div class="empty"><h2>${esc(sub.name)} is coming soon</h2><p>New subjects are added as lesson files, so this space will fill up without changing the app.</p></div></div></section>`;
  }
  courses.forEach(({ co, base, st }) => {
    const flat = co.sections.flatMap(sec => sec.lessons), un = unlocks(base);
    body += `<section class="band"><div class="wrap">
     <div class="sh"><div><h2>${esc(co.name)}</h2><p class="lede">Every level takes about 30 minutes. Work through them in order, one a day.</p></div></div>
     <div class="how"><div><b>1 · Watch</b><span>The class video</span></div><div><b>2 · Rules</b><span>Learn the rule cards</span></div><div><b>3 · Examples</b><span>Step by step</span></div><div><b>4 · Your turn</b><span>Try, then check</span></div><div><b>5 · Worksheet</b><span>Online or in your book</span></div><div><b>6 · Boss</b><span>Exam-style, 60% to pass</span></div></div>
     ${Q.pass ? `<div class="pbar"><span><b>Parent:</b> ${un.all ? "every level is open." : "levels open one at a time, when the boss before is beaten."}</span><button class="btn2" data-act="unlockall" data-base="${esc(base)}">${un.all ? "Put levels back in order" : "Unlock every level"}</button></div>` : ""}
     ${co.downloads && co.downloads.length ? `<div class="dls">${co.downloads.map(d => `<a class="btnl btn2" href="${esc(asset(base, "", d.file))}" target="_blank" rel="noopener">${esc(d.title)}</a>`).join("")}</div>` : ""}
     ${co.sections.map(sec => `<div class="sec"><h3>${esc(sec.title)}</h3><div class="cards">${sec.lessons.map(l => {
       const p = st.per[l.id], s = p.s, pc = l.maxXP ? Math.min(1, p.x / l.maxXP) : 0;
       const pass = l.pass || Math.ceil(l.total * .6);
       const done = s && s.done && s.score >= pass;
       const fi = flat.findIndex(x => x.id === l.id), open = isOpen(base, flat, fi);
       const status = done ? `Boss beaten · ${s.score}/${l.total}` : !open ? `Locked: beat Level ${flat[fi - 1].level} first` : s && s.done ? `Score ${s.score}/${l.total} · try again` : p.x ? "In progress" : "Not started";
       return `<a class="lc${l.type === "test" ? " test" : ""}${done ? " done" : ""}${open ? "" : " locked"}" href="#${esc(base.replace("/", "--"))}--${esc(l.id)}">
         <div class="lh"><span class="num">${open ? esc(l.level) : LOCK}</span><div><h4>${esc(l.title)}</h4><p>${esc(l.sub)}</p></div></div>
         <div class="bar"><i style="width:${(pc * 100).toFixed(0)}%"></i></div>
         <div class="st"><span>${esc(status)}</span><span>${p.x} XP</span></div></a>`;
     }).join("")}</div></div>`).join("")}
    </div></section>`;
  });
  app.innerHTML = body;
}

/* ---------- lesson ---------- */
async function openLesson(subId, coId, id) {
  const sub = subjectOf(subId);
  setColour(sub.colour);
  const base = subId + "/" + coId;
  app.innerHTML = '<div class="loading">Loading level…</div>';
  let L;
  try { L = await loadLesson(base, id); } catch (e) { app.innerHTML = `<div class="loading">${esc(e.message)}</div>`; return; }
  const co = sub.courses.find(c => c.id === coId);
  const flat = co ? co.sections.flatMap(s => s.lessons) : [];
  const i = flat.findIndex(l => l.id === id);
  const key = base + "/" + id;
  const open = isOpen(base, flat, i), prev = flat[i - 1];
  if (!open && !Q.pass) {
    document.title = `Level ${L.level} is locked`;
    app.innerHTML = `<section class="band lhero"><div class="wrap"><span class="pill lv">Level ${esc(L.level)} · ${esc(L.title)}</span>
      <h1>Level ${esc(L.level)} is locked</h1>
      <p class="m">Beat the Level ${esc(prev.level)} boss battle (${esc(prev.title)}) with ${passOf(prev)} out of ${prev.total} or more to open it.</p>
      <div class="dls"><a class="btnl" style="background:#fff;color:var(--sc)" href="#${esc(base.replace("/", "--"))}--${esc(prev.id)}">Go to Level ${esc(prev.level)}</a><a class="btnl" style="background:#ffffff26;color:#fff" href="#${esc(subId)}">Back to the level map</a></div>
      <p class="m" style="margin-top:16px;font-size:15px">A parent can open it early with the Parent button.</p></div></section>`;
    return;
  }
  cur = { L, base, key, s: Object.assign(blank(), load(key) || {}), ex: 0, step: 0, next: flat[i + 1], co, sub, lockedFor: !open ? prev : null };
  document.title = `Level ${L.level}: ${L.title}`;
  draw();
  unlockKeyIfParent();
}
function save() { if (cur) store(cur.key, cur.s); }
function salt(k) { return cur.L.base + "/" + cur.L.id + "/" + k; }
function chk(k, val, hashes) { return QuestCheck.check(salt(k), val, hashes); }

function draw() {
  const y = scrollY;
  calc();
  const pb = cur.lockedFor && Q.pass ? `<div class="band" style="padding-block:12px"><div class="wrap pbar" style="margin:0"><span><b>Parent:</b> this level is still locked for your son until the Level ${esc(cur.lockedFor.level)} boss is beaten.</span><button class="btn2" data-act="unlockone">Unlock this level for him</button></div></div>` : "";
  app.innerHTML = pb + (cur.L.type === "test" ? testHTML() : lessonHTML());
  after();
  scrollTo(0, y);
}
function parentAns(k) {
  const key = Q.keys[cur.key];
  return key && key[k] != null ? `<div class="pans"><b>Answer:</b> ${fmt(key[k])}</div>` : "";
}
function hashBase() { return cur.base.replace("/", "--"); }

function lessonHTML() {
  const { L, s } = cur;
  const hero = `<section class="band lhero"><div class="wrap lg"><div>
    <a class="pill lv" href="#${esc(hashBase().split("--")[0])}" style="text-decoration:none">Level ${esc(L.level)} · ${esc(L.unit)}</a>
    <h1>${fmt(L.title)}</h1>
    <p class="m">Mission: ${fmt(L.mission)} About 30 minutes.</p>
    <div class="xpw"><div class="xpt"><span id="rank"></span><span id="xpn"></span></div><div class="bar"><i id="xpbar"></i></div>
     <nav class="steps" aria-label="Lesson steps">${[["watch", "Watch"], ["rules", "Rules"], ["examples", "Examples"], ["yourturn", "Your turn"], ["worksheet", "Worksheet"], ["boss", "Boss"]].map((x, i) => `<a href="#${hashBase()}--${esc(L.id)}" data-jump="${x[0]}" id="nav-${x[0]}"><b>${i + 1}</b>${x[1]}</a>`).join("")}</nav></div>
   </div>${L.widget === "powerCombiner" ? combinerHTML() : glanceHTML()}</div></section>`;
  const vids = `<section class="band" id="watch"><div class="wrap"><div class="sh"><div><h2>1 · Watch first</h2><p class="lede">The class videos open on YouTube. Watch, come back, then tick each one off for 10 XP.</p></div></div>
    <div class="vids">${L.videos.map((v, i) => `<div class="vid"><a href="${esc(v.url)}" target="_blank" rel="noopener"><span class="play"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M5 3l10 6-10 6z" fill="#fff"/></svg></span><span>${esc(v.title)}<br><small>Opens on YouTube</small></span></a><button class="btn2" data-act="watch" data-i="${i}" aria-pressed="${s.w.includes(i)}">${s.w.includes(i) ? "Watched" : "Mark as watched (+10 XP)"}</button></div>`).join("")}</div></div></section>`;
  const rules = `<section class="band tinted" id="rules"><div class="wrap"><div class="sh"><div><h2>2 · The rules</h2><p class="lede">Read each card and say the rule out loud. Then read the traps: these are the mistakes that lose the most marks.</p></div></div>
    <div class="rg">${L.rules.map(r => `<div class="rule"><h3>${fmt(r.name)}</h3><div class="big">${fmt(r.rule)}</div><div class="eg">e.g. ${fmt(r.eg)}</div><span class="say">${fmt(r.say)}</span></div>`).join("")}</div>
    <div class="tg"><div class="trap"><h3>Traps: don't fall for these</h3><ul>${L.traps.map(t => `<li>${fmt(t)}</li>`).join("")}</ul></div>
     <div class="pu"><h3>Power-ups</h3><ul>${L.powerups.map(t => `<li>${fmt(t)}</li>`).join("")}</ul></div></div>
    <div class="rk"><button class="btn2" data-act="rk" aria-pressed="${s.rk}">${s.rk ? "Rules learnt" : "I can say every rule (+20 XP)"}</button></div></div></section>`;
  const exs = `<section class="band" id="examples"><div class="wrap"><div class="sh"><div><h2>3 · Worked examples</h2><p class="lede">Press Next step (or the → key) to reveal one line at a time. Copy each line into your book as it appears.</p></div>
     <a class="btnl btn2" href="${esc(asset(cur.base, L.id, L.downloads.slides))}">Download the slides</a></div>
    <div class="deck"><div class="tabs" role="tablist">${L.examples.map((e, i) => `<button role="tab" data-act="extab" data-i="${i}" id="et${i}">Example ${i + 1}</button>`).join("")}</div>
     <div class="stage" id="stage" tabindex="0" aria-live="polite"><div class="q" id="exq"></div><div class="sbody"><ol class="sl" id="exsteps"></ol><img id="eximg" alt="" hidden></div>
      <div class="ctrl"><button class="btn2" data-act="exback" id="exback">Back</button><button class="btn" data-act="exnext" id="exnext">Next step</button><div class="dots" id="exdots"></div></div></div></div></div></section>`;
  const yt = `<section class="band tinted" id="yourturn"><div class="wrap"><div class="sh"><div><h2>4 · Your turn</h2><p class="lede">Work it out in your book first, then type your answer. Powers: use the keypad that pops up, or ^ (so 8m^9). The steps unlock after you check.</p></div></div>
    <div class="yg">${L.yourturn.map((y, i) => { const r = s.yt[i]; return `<div class="yt"><div class="q">${fmt(y.q)}</div><span class="pause">Pause: try it in your book first</span>
      <div class="row"><input class="ans${r === true ? " good" : r === false ? " wrong" : ""}" id="yt${i}" value="${esc(s.v["yt" + i] || "")}" aria-label="Your answer" autocomplete="off"><button class="btn" data-act="ytc" data-i="${i}">Check</button><button class="btn2" data-act="yts" data-i="${i}" ${r === undefined ? "disabled" : ""}>Show steps</button></div>
      <div class="fb">${r === true ? '<span class="ok">Correct! +20 XP</span>' : r === false ? '<span class="bad">Not quite. Compare your working with the steps, then try again.</span>' : ""}</div>
      <ol id="yto${i}" ${r === false ? "" : "hidden"}>${y.steps.map(st => `<li>${fmt(st[0])}</li>`).join("")}</ol></div>`; }).join("")}</div></div></section>`;
  return hero + vids + rules + exs + yt + worksheetHTML() + finishHTML();
}
function glanceHTML() {
  const L = cur.L;
  return `<div class="side"><h3>Rules at a glance</h3><div class="glance">${L.rules.slice(0, 3).map(r => `<div><b>${fmt(r.name)}</b><span>${fmt(r.rule)}</span></div>`).join("")}</div>
   <div class="marks"><b>Marks up for grabs:</b> ${esc(L.fixes)}</div></div>`;
}
function combinerHTML() {
  return `<div class="side" aria-label="Power combiner"><h3>Power combiner <span class="ops"><button data-act="op" data-op="m" id="opm" aria-pressed="true" aria-label="Multiply">×</button><button data-act="op" data-op="d" id="opd" aria-pressed="false" aria-label="Divide">÷</button></span></h3>
   <div class="eqn" id="eqn"></div><div class="tiles" id="tiles"></div>
   <div class="ctl"><label>First power: <span id="mv">5</span><input type="range" id="cm" min="1" max="7" value="5"></label><label>Second power: <span id="nv">3</span><input type="range" id="cn" min="1" max="7" value="3"></label></div>
   <p class="cap" id="cap"></p></div>`;
}
function modeBar(note) {
  const s = cur.s;
  return `<div class="modebar"><div class="seg" role="group" aria-label="How are you doing the questions?"><button data-act="mode" data-m="online" aria-pressed="${s.mode === "online"}">Online</button><button data-act="mode" data-m="book" aria-pressed="${s.mode === "book"}">In my book</button></div>
   <p>${s.mode === "book" ? "Write every question and all your working in your exercise book, then type just your final answer here to mark it." : "Type your working and answers here. You can switch to your book at any time."} ${note || ""}</p></div>`;
}
function worksheetHTML() {
  const { L, s } = cur;
  const book = s.mode === "book";
  const train = L.training.map((t, i) => {
    const html = fmt(t.q, j => `<input class="ans box${s.t[i] === true ? " good" : s.t[i] === false ? " wrong" : ""}" id="t${i}b${j}" value="${esc(s.v[`t${i}b${j}`] || "")}" aria-label="box ${j + 1}" autocomplete="off">`);
    return `<div class="qi"><div class="qt"><span class="num">${i + 1}</span><span class="math">${html}</span></div>${parentAns("t" + i)}</div>`;
  }).join("");
  const prac = L.practice.map((p, i) => {
    const r = s.p[i];
    if (p.self) return `<div class="qi"><div class="qt"><span class="num">${i + 1}</span><span class="math">${fmt(p.q)}</span></div><div class="selfq">Do this one in your book. ${r === true ? '<span class="ok">Parent marked: correct.</span>' : r === false ? '<span class="bad">Parent marked: not yet.</span>' : "A parent marks it."}</div>${parentAns("p" + i)}${Q.keys[cur.key] ? `<div class="award"><button data-act="award" data-k="p" data-i="${i}" data-m="1" aria-pressed="${r === true}">Correct</button><button data-act="award" data-k="p" data-i="${i}" data-m="0" aria-pressed="${r === false}">Not yet</button></div>` : ""}</div>`;
    return `<div class="qi"><div class="qt"><span class="num">${i + 1}</span><span class="math">${fmt(p.q)}</span></div>
      <div class="row" style="margin-top:6px"><input class="ans${r === true ? " good" : r === false ? " wrong" : ""}" id="p${i}" value="${esc(s.v["p" + i] || "")}" aria-label="Answer" autocomplete="off"><button class="btn2" data-act="pc" data-i="${i}">Check</button></div>
      <div class="fb" id="pf${i}">${r === true ? '<span class="ok">Nice! +10 XP</span>' : r === false ? `<span class="bad">Not yet. Check the rule cards and traps.${(s.tries["p" + i] || 0) >= 3 ? " Still stuck? Ask a parent to look at your working." : ""}</span>` : ""}</div>${parentAns("p" + i)}</div>`;
  }).join("");
  const bt = L.boss.questions.reduce((a, q) => a + q.marks, 0);
  const boss = L.boss.questions.map((b, i) => bossQ(b, i, "b", b.marks)).join("");
  return `<section class="band" id="worksheet"><div class="wrap"><div class="sh"><div><h2>5 · Worksheet</h2><p class="lede">Three levels, getting harder. Answers are checked but never shown: they're locked.</p></div>
    <div class="dls" style="margin:0"><a class="btnl btn2" href="${esc(asset(cur.base, L.id, L.downloads.worksheet))}" target="_blank" rel="noopener">Printable worksheet</a><a class="btnl btn2" href="${esc(asset(cur.base, L.id, L.downloads.guide))}" target="_blank" rel="noopener">Guide sheet</a></div></div>
    ${modeBar()}
    <div class="lvl l1"><h3><span class="pill">Level 1</span>Training</h3><p class="hint">${book ? "Copy each line into your book and fill the gaps, then type what goes in each box." : "Fill in each box."} 10 XP per question.</p>${train}
     <div class="lvlf"><button class="btn" data-act="tc">Check training</button><span class="score">${Object.keys(s.t).length ? cnt(s.t) + " / " + L.training.length : ""}</span></div></div>
    <div class="lvl l2"><h3><span class="pill">Level 2</span>Practice</h3><p class="hint">Write the rule, then one step per line${book ? " in your book" : ""}. Press Enter to check one answer. 10 XP each.</p>
     ${L.practiceImage ? `<img class="pimg" src="${esc(asset(cur.base, "img", L.practiceImage).replace("/img/", "/img/"))}" alt="Grid for the graph questions">` : ""}
     <div class="g2">${prac}</div>
     <div class="lvlf"><button class="btn" data-act="pall">Check all practice</button><span class="score">${Object.keys(s.p).length ? cnt(s.p) + " / " + L.practice.length : ""}</span></div></div>
    <div class="lvl l3" id="boss"><h3><span class="pill">Level 3</span>${esc(L.boss.title)}, ${bt} marks</h3>
     <p class="hint">Like a real test: ${book ? "write your working in your book and tick the box" : "write your working (at least two lines)"} for 2-mark questions, then your answer. Marks lock on the first check. 20 XP per mark.</p>
     ${boss}
     <div class="lvlf"><span class="score">Boss score: ${sum(s.b)} / ${bt}</span></div></div>
   </div></section>`;
}
function bossQ(b, i, pfx, marks, label) {
  const s = cur.s, book = s.mode === "book", k = pfx + (label || i), sc = s[pfx === "b" ? "b" : "q"][label || i];
  const store = pfx === "b" ? "b" : "q";
  const id = pfx + (label || i);
  const head = `<div class="top2"><span class="q">${label ? esc(label) + ". " : (i + 1) + ". "}${fmt(b.q)}</span><span class="mk">[${marks} mark${marks > 1 ? "s" : ""}]</span></div>`;
  if (b.self) {
    return `<div class="boss">${head}<div class="selfq">Do this in your book${b.q.toLowerCase().includes("draw") ? " (use graph paper or the printed grid)" : ""}. A parent marks it with the answer key. ${sc != null ? `<b>Marked: ${sc} / ${marks}</b>` : ""}</div>${parentAns(k)}${Q.keys[cur.key] ? `<div class="award">${Array.from({ length: marks + 1 }, (_, m) => `<button data-act="award" data-k="${store}" data-i="${esc(label || i)}" data-m="${m}" aria-pressed="${sc === m}">${m}</button>`).join("")}</div>` : ""}</div>`;
  }
  const need = marks >= 2;
  const work = !need ? "" : book
    ? `<label class="bookchk"><input type="checkbox" id="${id}c" ${s.v[id + "c"] ? "checked" : ""}> My working is written in my book</label>`
    : `<textarea id="${id}w" aria-label="Working" placeholder="Working: write the rule, then one step per line">${esc(s.v[id + "w"] || "")}</textarea>`;
  const ok = s.v[id + "ok"];
  return `<div class="boss">${head}${work}<div class="row"><label for="${id}a" style="font-weight:700">Answer:</label><input class="ans${ok === true ? " good" : ok === false ? " wrong" : ""}" id="${id}a" value="${esc(s.v[id + "a"] || "")}" autocomplete="off"><button class="btn" data-act="bc" data-p="${pfx}" data-i="${esc(label || i)}">Check</button></div>
   <div class="fb" id="${id}f">${sc != null ? (ok ? `<span class="ok">Correct. ${sc} / ${marks} marks${sc < marks ? " (locked from your first try)" : ""}.</span>` : `<span class="bad">Not right. Marks locked at ${sc} / ${marks}. Fix it anyway for practice.</span>`) : ""}</div>${parentAns(k)}</div>`;
}
function finishHTML() {
  const { L, s, next } = cur;
  const bt = L.type === "test" ? L.total : L.boss.questions.reduce((a, q) => a + q.marks, 0);
  const pass = L.type === "test" ? L.pass_mark : Math.ceil(bt * .6);
  const sc = L.type === "test" ? sum(s.q) : sum(s.b);
  const title = !s.done ? (L.type === "test" ? "Finish every question to see your result" : "Finish the boss battle to complete the level") : sc >= pass ? `Level complete! Score ${sc} / ${bt}` : `Score ${sc} / ${bt}: nearly there`;
  const qsAll = L.type === "test" ? L.parts.flatMap(p => p.questions.map(q => [q.label, q])) : L.boss.questions.map((q, i) => [i + 1, q]);
  const st_ = L.type === "test" ? s.q : s.b;
  const waiting = qsAll.filter(([k, q], j) => q.self && st_[L.type === "test" ? k : j] == null).map(([k]) => k);
  const msg = !s.done && waiting.length && qsAll.every(([k, q], j) => q.self || st_[L.type === "test" ? k : j] != null) ? `Nearly there: a parent needs to mark question${waiting.length > 1 ? "s" : ""} ${waiting.join(", ")} (Parent button) before the level can count.` : !s.done ? `Score ${pass} out of ${bt} (60%) or more to unlock the next level.${L.type === "test" ? " Questions marked by a parent count once they're marked." : ""}` : sc >= pass ? (next ? `Brilliant. Level ${next.level}, ${next.title}, is now unlocked.` : "Brilliant. That's the end of this course.") : "Rewatch the videos and step through the worked examples again, then redo the questions you got wrong before trying again.";
  return `<section class="band fin" id="finish"><div class="wrap fg"><div><h2>${esc(title)}</h2><p>${esc(msg)}</p>
   <div class="dls">${next && s.done && sc >= pass ? `<a class="btnl" href="#${hashBase()}--${esc(next.id)}">Go to Level ${esc(next.level)}</a>` : ""}<a class="btnl" href="#${esc(hashBase().split("--")[0])}">Back to the level map</a><button class="w" data-act="reset">Start this level again</button></div></div>
   <div><div class="fxp" id="finxp"></div><p id="finr"></p></div></div></section>`;
}

/* ---------- tests ---------- */
function testHTML() {
  const { L, s } = cur;
  const qs = L.parts.map(p => `<div class="lvl l3"><h3><span class="pill">Part ${esc(p.id)}</span>${esc(p.title)}</h3>${p.questions.map((q, i) => bossQ(q, i, "q", q.marks, q.label)).join("")}</div>`).join("");
  return `<section class="band lhero"><div class="wrap lg"><div>
    <a class="pill lv" href="#${esc(hashBase().split("--")[0])}" style="text-decoration:none">Level ${esc(L.level)} · Progress test</a>
    <h1>${esc(L.title)}</h1><p class="m">${esc(L.sub)}. ${L.total} marks, ${L.minutes} minutes. Set a timer and don't look at your notes.</p>
    <div class="xpw"><div class="xpt"><span>Score</span><span id="tsc">${sum(s.q)} / ${L.total}</span></div><div class="bar"><i id="xpbar"></i></div></div></div>
    <div class="side"><h3>How the test works</h3><div class="glance"><div><b>Paper or online</b><span>Print it, or work below</span></div><div><b>Marks lock</b><span>On your first check</span></div><div><b>Pass mark</b><span>${L.pass_mark} / ${L.total} (60%)</span></div></div>
     <div class="dls"><a class="btnl btn" href="${esc(asset(cur.base, L.id, L.downloads.test))}" target="_blank" rel="noopener">Printable test (PDF)</a></div></div></div></section>
   <section class="band" id="boss"><div class="wrap">${modeBar("Drawing questions are marked by a parent.")}${qs}</div></section>${finishHTML()}`;
}

/* ---------- after render: dynamic bits ---------- */
function after() {
  const { L, s } = cur;
  if (L.type !== "test") { drawEx(); if (L.widget === "powerCombiner") combo(); }
  upd();
}
function calc() {
  const { L, s } = cur, isT = L.type === "test";
  const qsAll = isT ? L.parts.flatMap(p => p.questions.map(q => [q.label, q])) : L.boss.questions.map((q, i) => [i, q]);
  const store_ = isT ? s.q : s.b;
  s.done = qsAll.every(([k]) => store_[k] != null);
  s.score = sum(store_);
}
function upd() {
  const { L, s } = cur;
  const isT = L.type === "test";
  const max = isT ? L.total * 10 : L.videos.length * 10 + 20 + L.yourturn.length * 20 + L.training.length * 10 + L.practice.length * 10 + L.boss.questions.reduce((a, q) => a + q.marks, 0) * 20;
  const x = xpOf(s, L.type);
  const bt = isT ? L.total : L.boss.questions.reduce((a, q) => a + q.marks, 0);
  calc();
  if ($("xpbar")) $("xpbar").style.width = Math.min(100, (isT ? s.score / bt : x / max) * 100) + "%";
  if ($("xpn")) $("xpn").textContent = `${x} / ${max} XP`;
  if ($("rank")) $("rank").textContent = LRANK(x / max);
  if ($("tsc")) $("tsc").textContent = `${s.score} / ${bt}`;
  if ($("finxp")) $("finxp").textContent = x + " XP";
  if ($("finr")) $("finr").textContent = isT ? `Marks: ${s.score} / ${bt}` : "Rank: " + LRANK(x / max);
  if (!isT) {
    const d = { watch: s.w.length === L.videos.length, rules: s.rk, examples: s.ex, yourturn: L.yourturn.every((y, i) => s.yt[i] === true), worksheet: Object.keys(s.t).length === L.training.length && L.practice.every((p, i) => s.p[i] != null), boss: s.done };
    for (const k in d) { const el = $("nav-" + k); if (el) el.classList.toggle("done", !!d[k]); }
  }
  const pass = isT ? L.pass_mark : Math.ceil(bt * .6);
  if (s.done && s.score >= pass && !s.cel) { s.cel = true; party(); }
  save();
}

/* ---------- worked example deck ---------- */
function drawEx() {
  const E = cur.L.examples[cur.ex], st = cur.step, n = E.steps.length + 1;
  cur.L.examples.forEach((e, i) => { const b = $("et" + i); if (b) b.setAttribute("aria-selected", i === cur.ex); });
  $("exq").innerHTML = fmt(E.q);
  const rows = E.steps.map((x, j) => `<li><span class="k">${j + 1}</span><span class="w">${fmt(x[0])}</span>${x[1] ? `<span class="nt">← ${fmt(x[1])}</span>` : ""}</li>`);
  rows.push(`<li><span class="an">Answer: ${fmt(E.a)}</span></li>`);
  $("exsteps").innerHTML = rows.join("");
  requestAnimationFrame(() => [...$("exsteps").children].forEach((li, j) => li.classList.toggle("on", j < st)));
  const img = $("eximg");
  if (E.img) { img.hidden = false; img.src = asset(cur.base, "img", E.img); img.alt = "Graph for this example"; img.classList.toggle("on", st >= E.steps.length); } else img.hidden = true;
  $("exdots").innerHTML = Array.from({ length: n }, (_, j) => `<i class="${j < st ? "on" : ""}"></i>`).join("");
  $("exnext").textContent = st >= n ? (cur.ex < cur.L.examples.length - 1 ? "Next example" : "Start again") : "Next step";
  $("exback").disabled = st === 0 && cur.ex === 0;
  if (st >= n && cur.ex === cur.L.examples.length - 1 && !cur.s.ex) { cur.s.ex = true; upd(); }
}
function nextEx() { const n = cur.L.examples[cur.ex].steps.length + 1; if (cur.step < n) cur.step++; else if (cur.ex < cur.L.examples.length - 1) { cur.ex++; cur.step = 0; } else { cur.ex = 0; cur.step = 0; } drawEx(); }
function backEx() { if (cur.step > 0) cur.step--; else if (cur.ex > 0) { cur.ex--; cur.step = cur.L.examples[cur.ex].steps.length + 1; } drawEx(); }

/* ---------- power combiner widget ---------- */
let op = "m";
function combo() {
  const m = +$("cm").value; let n = +$("cn").value;
  if (op === "d" && n > m) { n = m; $("cn").value = m; }
  $("mv").textContent = m; $("nv").textContent = n;
  const r = op === "m" ? m + n : m - n;
  $("eqn").innerHTML = `x<sup>${m}</sup> ${op === "m" ? "×" : "÷"} x<sup>${n}</sup> = <span class="res">x<sup>${r}</sup></span>`;
  let h = "";
  if (op === "m") { for (let i = 0; i < m; i++) h += '<span class="tl ta">x</span>'; h += '<span class="sep">×</span>'; for (let i = 0; i < n; i++) h += '<span class="tl tb">x</span>'; }
  else for (let i = 0; i < m; i++) h += `<span class="tl ${i < n ? "tx" : "ta"}">x</span>`;
  $("tiles").innerHTML = h;
  $("cap").textContent = op === "m" ? `${m} x's times ${n} more x's makes ${r} x's multiplied together, so add the powers: ${m} + ${n} = ${r}.` : `Dividing cancels ${n} of the x's. ${r} are left, so subtract the powers: ${m} − ${n} = ${r}.`;
  $("opm").setAttribute("aria-pressed", op === "m"); $("opd").setAttribute("aria-pressed", op === "d");
}

/* ---------- actions ---------- */
function markEl(el, ok) { el.classList.toggle("good", ok); el.classList.toggle("wrong", !ok && el.value.trim() !== ""); }
function checkTraining() {
  const { L, s } = cur;
  L.training.forEach((t, i) => {
    let all = true, any = false;
    t.h.forEach((h, j) => { const el = $(`t${i}b${j}`); if (!el) return; if (el.value.trim()) any = true; const ok = chk(`t${i}b${j}`, el.value, h); markEl(el, ok); all = all && ok; });
    if (any) s.t[i] = all;
  });
  draw();
}
function checkPractice(i, redraw = true) {
  const { L, s } = cur; const p = L.practice[i]; if (p.self) return;
  const el = $("p" + i); if (!el || !el.value.trim()) return;
  const ok = chk("p" + i, el.value, p.h);
  if (!ok) s.tries["p" + i] = (s.tries["p" + i] || 0) + 1;
  s.p[i] = ok;
  if (redraw) draw();
}
function checkBoss(pfx, idx) {
  const { L, s } = cur;
  const q = pfx === "b" ? L.boss.questions[idx] : L.parts.flatMap(p => p.questions).find(x => x.label === idx);
  const id = pfx + idx, store_ = pfx === "b" ? s.b : s.q;
  const el = $(id + "a"); if (!el || !el.value.trim()) return;
  if (q.marks >= 2) {
    const book = s.mode === "book";
    const okWork = book ? $(id + "c") && $(id + "c").checked : ($(id + "w") ? $(id + "w").value.split("\n").filter(l => l.trim()).length >= 2 : false);
    if (!okWork) { $(id + "f").innerHTML = `<span class="bad">${book ? "Write your working in your book first, then tick the box." : "Show your working first: at least two lines (the rule, then the steps)."}</span>`; return; }
  }
  const ok = chk(id, el.value, q.h);
  s.v[id + "ok"] = ok;
  if (store_[idx] == null) store_[idx] = ok ? q.marks : 0;
  draw();
}
app.addEventListener("click", e => {
  const j = e.target.closest("[data-jump]");
  if (j) { e.preventDefault(); const t = $(j.dataset.jump); if (t) t.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, i = b.dataset.i;
  if (a === "sub") { location.hash = b.dataset.id; return; }
  if (a === "unlockall") { if (!Q.pass) return; const u = unlocks(b.dataset.base); u.all = !u.all; store("unlock:" + b.dataset.base, u); route(); return; }
  if (a === "unlockone") { if (!Q.pass || !cur) return; const u = unlocks(cur.base); if (!u.ids.includes(cur.L.id)) u.ids.push(cur.L.id); store("unlock:" + cur.base, u); cur.lockedFor = null; draw(); return; }
  if (!cur) return;
  const s = cur.s;
  if (a === "watch") { const n = +i, k = s.w.indexOf(n); k < 0 ? s.w.push(n) : s.w.splice(k, 1); draw(); }
  else if (a === "rk") { s.rk = !s.rk; draw(); }
  else if (a === "extab") { cur.ex = +i; cur.step = 0; drawEx(); }
  else if (a === "exnext") nextEx();
  else if (a === "exback") backEx();
  else if (a === "op") { op = b.dataset.op; combo(); }
  else if (a === "ytc") { const el = $("yt" + i); if (!el.value.trim()) return; const ok = chk("y" + i, el.value, cur.L.yourturn[i].h); s.yt[i] = ok === true ? true : (s.yt[i] === true ? true : false); draw(); }
  else if (a === "yts") { const o = $("yto" + i); o.hidden = !o.hidden; }
  else if (a === "mode") { s.mode = b.dataset.m; draw(); }
  else if (a === "tc") checkTraining();
  else if (a === "pc") checkPractice(+i);
  else if (a === "pall") { cur.L.practice.forEach((p, k) => checkPractice(k, false)); draw(); }
  else if (a === "bc") checkBoss(b.dataset.p, b.dataset.p === "b" ? +i : i);
  else if (a === "award") {
    if (!Q.keys[cur.key]) return;
    const m = +b.dataset.m;
    if (b.dataset.k === "p") s.p[i] = m === 1;
    else s[b.dataset.k][b.dataset.k === "b" ? +i : i] = m;
    draw();
  }
  else if (a === "reset") { if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Tap again to wipe this level"; return; } cur.s = blank(); cur.ex = 0; cur.step = 0; draw(); }
});
app.addEventListener("keydown", e => {
  if (e.target.id === "stage") { if (e.key === "ArrowRight") { e.preventDefault(); nextEx(); } if (e.key === "ArrowLeft") { e.preventDefault(); backEx(); } return; }
  if (e.key !== "Enter" || !cur) return;
  const id = e.target.id || "";
  let m;
  if ((m = id.match(/^yt(\d+)$/))) { e.preventDefault(); app.querySelector(`[data-act=ytc][data-i="${m[1]}"]`).click(); }
  else if ((m = id.match(/^p(\d+)$/))) { e.preventDefault(); checkPractice(+m[1]); }
  else if ((m = id.match(/^t\d+b\d+$/))) { e.preventDefault(); checkTraining(); }
  else if ((m = id.match(/^([bq])(.+)a$/))) { e.preventDefault(); checkBoss(m[1], m[1] === "b" ? +m[2] : m[2]); }
});
app.addEventListener("input", e => {
  if (!cur) return;
  const el = e.target;
  if (el.id === "cm" || el.id === "cn") return combo();
  if (el.id) { cur.s.v[el.id] = el.type === "checkbox" ? el.checked : el.value; save(); }
});
app.addEventListener("change", e => { if (cur && e.target.type === "checkbox" && e.target.id) { cur.s.v[e.target.id] = e.target.checked; save(); } });

/* ---------- powers keypad ---------- */
const kp = $("kp");
kp.insertAdjacentHTML("beforeend", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻½".split("").map(c => `<button type="button" data-k="${c}" aria-label="insert ${c}">${c}</button>`).join(""));
let lastIn = null;
document.addEventListener("focusin", e => { if (e.target.matches && e.target.matches("input.ans")) { lastIn = e.target; kp.classList.add("on"); } });
document.addEventListener("focusout", e => { if (e.target.matches && e.target.matches("input.ans")) setTimeout(() => { if (!(document.activeElement && document.activeElement.matches("input.ans"))) kp.classList.remove("on"); }, 150); });
kp.addEventListener("pointerdown", e => {
  const b = e.target.closest("button"); if (!b || !lastIn) return; e.preventDefault();
  const st = lastIn.selectionStart ?? lastIn.value.length, en = lastIn.selectionEnd ?? st;
  lastIn.value = lastIn.value.slice(0, st) + b.dataset.k + lastIn.value.slice(en);
  lastIn.setSelectionRange(st + 1, st + 1);
  lastIn.dispatchEvent(new Event("input", { bubbles: true }));
});

/* ---------- confetti ---------- */
function party() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = $("confetti"), cols = ["#facc15", "#0b6f86", "#f97316", "#16a34a", "#7c3aed"];
  c.innerHTML = Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * 5)]};animation-delay:${Math.random() * .8}s"></i>`).join("");
  setTimeout(() => { c.innerHTML = ""; }, 4000);
}

/* ---------- parent area: decrypts the answer key with the parent password ---------- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function decrypt(blob, pass) {
  const enc = new TextEncoder();
  const km = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(blob.salt), iterations: blob.it, hash: "SHA-256" }, km, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(blob.iv) }, k, b64(blob.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function unlockKeyIfParent() {
  if (!Q.pass || !cur || Q.keys[cur.key]) return;
  try { Q.keys[cur.key] = await decrypt(cur.L.key, Q.pass); draw(); } catch (e) {}
}
const dlg = $("pdlg");
function parentButton() { $("parentBtn").textContent = Q.pass ? "Parent: unlocked (lock)" : "Parent"; }
$("parentBtn").addEventListener("click", () => {
  if (Q.pass) { Q.pass = null; Q.keys = {}; try { sessionStorage.removeItem("rq-parent"); } catch (e) {} parentButton(); route(); return; }
  $("perr").textContent = ""; $("ppass").value = "";
  if (!(window.crypto && crypto.subtle)) { $("perr").textContent = "This browser can't unlock answers here. Open the site from its GitHub Pages address (https) instead."; }
  dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", "");
});
$("pcancel").addEventListener("click", () => dlg.close());
$("pform").addEventListener("submit", async e => {
  e.preventDefault();
  const p = $("ppass").value;
  if (!p || !Q.pc) return;
  $("pgo").disabled = true; $("perr").textContent = "Checking…";
  try { await decrypt(Q.pc, p); Q.pass = p; try { sessionStorage.setItem("rq-parent", p); } catch (er) {} dlg.close(); parentButton(); if (cur) { unlockKeyIfParent(); draw(); } else route(); }
  catch (er) { $("perr").textContent = window.crypto && crypto.subtle ? "That password isn't right." : "This browser can't unlock answers here. Use the https address."; }
  $("pgo").disabled = false;
});
parentButton();

/* ---------- offline app (installable on GitHub Pages) ---------- */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
})();
