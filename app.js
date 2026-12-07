/* Zabaan: learn to read, write and speak Urdu and Arabic in 60 days.
   No server, no tracking: progress lives in this phone's localStorage. */
"use strict";
(() => {
  const KEY = "zabaan.v1";
  const THEMES = [
    ["liquid", "Liquid Glass", "linear-gradient(135deg,#7b5cff,#ff6b9a,#2ad1c9)"],
    ["glass", "Glassmorphism", "linear-gradient(135deg,#0b1020,#2563eb,#9333ea)"],
    ["neu", "Neumorphism", "linear-gradient(135deg,#e4e8ee,#c3c8d1)"],
    ["clay", "Claymorphism", "linear-gradient(135deg,#fde7f3,#e4f0ff)"],
    ["skeuo", "Skeuomorphism", "linear-gradient(135deg,#6b4a32,#efe6d2)"],
    ["brutal", "Brutalism", "linear-gradient(135deg,#fff36b 50%,#000 50%)"],
    ["minimal", "Minimalism", "linear-gradient(135deg,#fff,#eee)"],
    ["maximal", "Maximalism", "repeating-linear-gradient(45deg,#ff0080 0 8px,#7928ca 8px 16px,#ffe600 16px 24px)"],
    ["bento", "Bento Grid", "linear-gradient(135deg,#f2f2f7,#0a84ff)"],
    ["spatial", "Spatial UI", "linear-gradient(135deg,#07080d,#64d2ff)"],
  ];
  const TRACK = { S: "Script", U: "Urdu", A: "Arabic", ALL: "All" };
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60];   // Leitner boxes, in days
  const DAILY = [
    "Lesson (25 min): read Learn aloud, tap 🔊 on every word, say it back.",
    "Write (10 min): copy every new letter or word 5 times in your notebook, right to left.",
    "Cards (10 min): clear the flashcards that are due.",
    "Quiz (5 min): take the lesson quiz. Below 80%? Do it again tomorrow.",
  ];

  // ---------- state ----------
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => ymd(new Date());
  const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);
  const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
  const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const obj = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {});

  function loadState() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
    s = obj(s);
    const cards = {};
    for (const [k, v] of Object.entries(obj(s.cards))) {
      if (typeof k === "string" && k.length < 300 && v && Number.isInteger(v.b) && v.b >= 0 && v.b < INTERVALS.length && isDate(v.due)) cards[k] = { b: v.b, due: v.due };
    }
    return {
      start: isDate(s.start) ? s.start : today(),
      theme: THEMES.some((t) => t[0] === s.theme) ? s.theme : "liquid",
      fs: [14, 15, 16, 17, 18, 20].includes(s.fs) ? s.fs : 16,
      ss: [0.9, 1, 1.15, 1.3, 1.5].includes(s.ss) ? s.ss : 1,
      urdu: s.urdu === "naskh" ? "naskh" : "nastaliq",
      rate: [0.5, 0.7, 0.85, 1].includes(s.rate) ? s.rate : 0.7,
      done: obj(s.done), quiz: obj(s.quiz), rev: obj(s.rev), act: obj(s.act), ayah: obj(s.ayah), cards,
      tl: ["ur", "hi", "en"].includes(s.tl) ? s.tl : "ur",
    };
  }
  let S = loadState();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("Could not save progress"); } }
  function touch() { S.act[today()] = 1; save(); }
  function applyLook() {
    const r = document.documentElement;
    r.dataset.theme = S.theme; r.dataset.urdu = S.urdu;
    r.style.setProperty("--fs", S.fs + "px"); r.style.setProperty("--ss", S.ss);
  }
  applyLook();

  // ---------- data ----------
  let DATA = null, PLAN = null, AYAH = null;
  const BYID = {};
  async function getJSON(url) {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok) throw new Error(url + ": " + r.status);
    return r.json();
  }
  const cardKey = (it) => it.l + "|" + it.w;
  function lessonCards(l) {
    const out = [];
    for (const b of l.b) if (b.k === "words" || b.k === "phrases" || b.k === "quran") for (const it of b.items) out.push(it);
    return out;
  }
  const ALLCARDS = {};   // key -> item

  // ---------- DOM ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const view = $("#view");
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "style") e.style.cssText = v;        // CSSOM, allowed by the strict CSP
      else if (k === "html") e.innerHTML = v;            // only build-time escaped content from data/
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
    return e;
  }
  const sc = (text, lang, cls) => h("span", { class: "sc " + lang + (cls ? " " + cls : ""), lang, dir: "rtl" }, text);
  const plain = (html) => { const t = document.createElement("template"); t.innerHTML = html; return t.content.textContent; };
  function toast(msg) { const t = h("div", { class: "toast", role: "status" }, msg); document.body.append(t); setTimeout(() => t.remove(), 2400); }
  function setTitle(t, back) { $("#title").textContent = t; $("#back").hidden = !back; document.title = t + " · Zabaan"; }
  const pill = (tr) => h("span", { class: "pill s trk-" + tr }, TRACK[tr]);
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- speech ----------
  let VOICES = [];
  function loadVoices() { try { VOICES = speechSynthesis.getVoices() || []; } catch (e) { VOICES = []; } }
  if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.addEventListener("voiceschanged", loadVoices); }
  const voiceFor = (lang) => VOICES.find((v) => v.lang && v.lang.toLowerCase().startsWith(lang)) || null;
  function speak(text, lang) {
    if (!("speechSynthesis" in window)) { toast("Audio is not supported in this browser"); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[ۖۗۘۙۚۛۜ۩۞]/g, ""));
    u.lang = lang === "ur" ? "ur-PK" : "ar-SA";
    const v = voiceFor(lang); if (v) u.voice = v;
    u.rate = S.rate;
    u.onerror = () => toast("No " + (lang === "ur" ? "Urdu" : "Arabic") + " voice. See Settings → Audio.");
    speechSynthesis.speak(u);
  }
  const sayBtn = (text, lang) => h("button", { class: "say", "aria-label": "Listen", onclick: (e) => { e.stopPropagation(); speak(text, lang); } }, "🔊");

  // ---------- progress ----------
  const lessonDays = () => PLAN.days.filter((d) => d.lessons);
  const currentDay = () => Math.min(Math.max(daysBetween(S.start, today()) + 1, 1), PLAN.days.length);
  const dayDone = (d) => (d.lessons ? d.lessons.every((id) => S.done[id]) : !!S.rev[d.d]);
  function streak() {
    let n = 0; const d = new Date();
    if (!S.act[ymd(d)]) d.setDate(d.getDate() - 1);
    while (S.act[ymd(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const dueCards = () => Object.entries(S.cards).filter(([k, v]) => v.due <= today() && ALLCARDS[k]).map(([k]) => k);
  function markDone(id) {
    S.done[id] = today();
    for (const it of lessonCards(BYID[id])) { const k = cardKey(it); if (!S.cards[k]) S.cards[k] = { b: 0, due: today() }; }
    touch();
  }
  const planDayOf = (id) => { const d = PLAN.days.find((x) => x.lessons && x.lessons.includes(id)); return d ? d.d : null; };
  const lessonLink = (id) => {
    const l = BYID[id];
    return h("a", { class: "lessonlink trk-" + l.tr + (S.done[id] ? " done" : ""), href: "#/lesson/" + id },
      h("span", { class: "dot" }), h("span", { class: "t", html: l.t }), S.done[id] ? h("span", { class: "check" }, "✓") : h("span", { class: "muted" }, "›"));
  };

  // ---------- Today ----------
  function vToday() {
    setTitle("Zabaan · Urdu & Arabic");
    const cd = currentDay(), day = PLAN.days[cd - 1];
    const all = DATA.lessons.length, done = DATA.lessons.filter((l) => S.done[l.id]).length;
    const pending = lessonDays().filter((d) => d.d < cd).flatMap((d) => d.lessons).filter((id) => !S.done[id]);
    const due = dueCards().length, known = Object.values(S.cards).filter((c) => c.b >= 2).length;
    const g = h("div", { class: "bento" });
    const tc = h("section", { class: "card full" },
      h("div", { class: "kicker" }, "Day " + cd + " of 60" + (day.rev ? (day.rev === "final" ? " · final test" : " · review day") : "")),
      h("h2", null, day.rev ? day.title : "Today's lesson"));
    if (day.lessons) day.lessons.forEach((id) => tc.append(lessonLink(id)));
    else tc.append(revBlock(day));
    if (installEvt && !isStandalone()) g.append(installCard());
    g.append(tc);
    const ay = AYAH.days[cd - 1];
    g.append(h("a", { class: "card tile full trk-U", href: "#/ayah/" + cd },
      h("div", { class: "row between" }, h("div", { class: "kicker" }, "Today's ayah · " + ay.name + " " + ay.s + ":" + ay.a), S.ayah[cd] ? h("span", { class: "check" }, "✓") : h("span", { class: "muted" }, "›")),
      h("p", { style: "margin:4px 0 0;text-align:right" }, sc(ay.ar, "ar")), h("div", { class: "muted", style: "text-align:right" }, sc(ay.ur.length > 90 ? ay.ur.slice(0, 90) + "…" : ay.ur, "ur"))));
    g.append(h("a", { class: "card tile wide", href: "#/cards" }, h("div", { class: "kicker" }, "Flashcards due"), h("div", { class: "big" }, due), h("div", { class: "muted" }, due ? "Tap to review now" : "All clear for today")));
    g.append(h("section", { class: "card" }, h("div", { class: "kicker" }, "Streak"), h("div", { class: "big" }, streak()), h("div", { class: "muted" }, "days in a row")));
    g.append(h("section", { class: "card" }, h("div", { class: "kicker" }, "Words known"), h("div", { class: "big" }, known), h("div", { class: "muted" }, "of " + Object.keys(ALLCARDS).length)));
    if (pending.length) {
      const cu = h("section", { class: "card full" }, h("h2", null, "Catch up"), h("p", { class: "muted" }, "Lessons from earlier days you haven't finished. Do one extra a day until you're back on track."));
      pending.slice(0, 4).forEach((id) => cu.append(lessonLink(id)));
      g.append(cu);
    }
    g.append(h("section", { class: "card full" }, h("h2", null, "Your daily routine (about 50 min)"), h("ul", null, DAILY.map((t) => h("li", null, t)))));
    const grid = h("div", { class: "daygrid" });
    for (const d of PLAN.days) grid.append(h("a", { href: "#/day/" + d.d, class: (dayDone(d) ? "done " : "") + (d.d === cd ? "today " : "") + (d.rev ? "rev" : ""), "aria-label": "Day " + d.d }, d.d));
    g.append(h("section", { class: "card full" }, h("div", { class: "row between" }, h("h2", null, "60-day plan"), h("span", { class: "muted" }, done + "/" + all + " lessons")),
      h("div", { class: "bar" }, h("b", { style: "width:" + Math.round((done / all) * 100) + "%" })), h("div", { style: "height:10px" }), grid,
      h("p", { class: "muted" }, "Dashed = review or test day. Days 1–13: the script. Days 15–56: Urdu and Arabic take turns. Days 57–60: final tests.")));
    view.replaceChildren(g);
  }
  function revBlock(day) {
    const box = h("div", { class: "stack" }, h("ul", null, day.tasks.map((t) => h("li", null, t))));
    const scope = day.scope || "W" + day.d;
    box.append(h("div", { class: "btns" },
      h("a", { class: "btn primary", href: "#/quiz/" + scope }, "Start the quiz"),
      h("a", { class: "btn", href: "#/cards" }, "Flashcards"),
      S.rev[day.d] ? h("span", { class: "check" }, "✓ Done" + (S.quiz["rev" + day.d] != null ? " · quiz " + S.quiz["rev" + day.d] + "%" : ""))
        : h("button", { class: "btn good", onclick: () => { S.rev[day.d] = today(); touch(); route(); } }, "Mark day done")));
    return box;
  }
  function vDay(n) {
    const d = PLAN.days[n - 1]; if (!d) return vNotFound();
    setTitle("Day " + n, true);
    const c = h("section", { class: "card" }, h("div", { class: "kicker" }, d.rev ? "Review" : "Lesson day"), h("h2", null, d.rev ? d.title : "Day " + n));
    if (d.lessons) d.lessons.forEach((id) => c.append(lessonLink(id))); else c.append(revBlock(d));
    view.replaceChildren(c);
  }

  // ---------- Lessons list ----------
  function vLessons() {
    setTitle("Lessons");
    const wrap = h("div", { class: "stack" });
    for (const tr of ["S", "U", "A"]) {
      const ls = DATA.lessons.filter((l) => l.tr === tr);
      const n = ls.filter((l) => S.done[l.id]).length;
      const c = h("section", { class: "card trk-" + tr }, h("div", { class: "row between" }, h("h2", null, { S: "1 · Script (both languages)", U: "2 · Urdu", A: "3 · Arabic" }[tr]), pill(tr)),
        h("div", { class: "muted" }, n + " of " + ls.length + " done"), h("div", { class: "bar" }, h("b", { style: "width:" + Math.round((n / ls.length) * 100) + "%" })), h("div", { style: "height:10px" }));
      ls.forEach((l) => c.append(lessonLink(l.id)));
      wrap.append(c);
    }
    view.replaceChildren(wrap);
  }

  // ---------- Lesson ----------
  function wordRow(it, extra) {
    return h("div", { class: "w" + (it.q ? " q" : "") + (extra || "") },
      sayBtn(it.w, it.l),
      h("div", { class: "tx" }, sc(it.w, it.l, it.q ? "big" : ""), h("div", { class: "tr" }, it.t), h("div", { class: "mn" }, it.m, it.ref ? " " : "", it.ref ? h("span", { class: "qref" }, it.ref) : null)));
  }
  function vLesson(id) {
    const l = BYID[id]; if (!l) return vNotFound();
    setTitle(plain(l.t), true);
    const pd = planDayOf(id);
    const wrap = h("div", { class: "stack trk-" + l.tr });
    wrap.append(h("section", { class: "card" }, h("div", { class: "row between" }, pill(l.tr), h("span", { class: "muted" }, "Day " + pd)),
      h("h2", { style: "margin-top:8px", html: l.t }), h("p", { class: "hook", html: l.hook })));
    for (const b of l.b) {
      if (b.k === "text") wrap.append(h("section", { class: "card sec" }, h("h2", null, b.h), h("div", { html: b.html })));
      else if (b.k === "letters") {
        const g = h("div", { class: "lgrid" });
        b.items.forEach((it) => g.append(h("a", { class: "lt", href: "#/trace/" + encodeURIComponent(it.l + ":" + it.g) },
          h("span", { class: "g " + it.l, lang: it.l }, it.g), h("div", { class: "n" }, it.n), h("div", { class: "s" }, it.s + " · " + it.d))));
        const notes = h("div", { class: "wl" });
        b.items.forEach((it) => notes.append(h("div", { class: "w" }, sayBtn(it.g, it.l), h("div", { class: "tx" }, h("div", { class: "tr" }, it.n + " = " + it.s + "  (" + it.d + ")"), h("div", { class: "mn", html: it.x })))));
        wrap.append(h("section", { class: "card sec" }, h("h2", null, "Letters"), h("p", { class: "muted" }, "Tap a letter to see its 4 shapes and trace it with your finger."), g, h("div", { style: "height:12px" }), notes));
      } else if (b.k === "words" || b.k === "phrases" || b.k === "quran") {
        const title = { words: "Words", phrases: "Phrases", quran: "From the Quran" }[b.k];
        const sec = h("section", { class: "card sec" }, h("h2", null, title));
        if (b.k === "quran") sec.append(h("p", { class: "note" }, "Arabic text copied exactly from the Quran (Tanzil text) by surah and ayah. Check each one in your own Quran using the reference shown. For correct recitation (tajwīd), learn from a teacher; the 🔊 voice is a computer voice."));
        sec.append(h("div", { class: "wl" }, b.items.map((it) => wordRow(it))));
        wrap.append(sec);
      } else if (b.k === "dialogue") {
        wrap.append(h("section", { class: "card sec dia" }, h("h2", null, "Conversation"),
          h("div", { class: "wl" }, b.items.map((it) => h("div", null, h("div", { class: "who" }, it.who), wordRow(it)))),
          h("div", { class: "btns", style: "margin-top:10px" }, h("button", { class: "btn small", onclick: () => playAll(b.items) }, "▶ Play all"))));
      } else if (b.k === "read") {
        const list = h("div", { class: "wl drill" }, b.items.map((it) => {
          const r = wordRow(it); r.style.cursor = "pointer"; r.addEventListener("click", () => r.classList.toggle("open")); return r;
        }));
        wrap.append(h("section", { class: "card sec" }, h("h2", null, "Read aloud"),
          h("p", { class: "muted" }, "Read each line out loud first. Then tap it to check the reading and meaning."), list));
      } else if (b.k === "quiz") wrap.append(quizCard(b.items, (pct) => { S.quiz[id] = pct; touch(); }, "Quiz"));
    }
    const nextId = (() => { const order = lessonDays().flatMap((d) => d.lessons); return order[order.indexOf(id) + 1]; })();
    wrap.append(h("section", { class: "card" },
      S.done[id] ? h("p", null, h("span", { class: "check" }, "✓ "), "Done on " + S.done[id] + ". Its words are in your flashcards.")
        : h("button", { class: "btn primary", onclick: () => { markDone(id); toast("Lesson done · " + lessonCards(l).length + " cards added"); route(); } }, "✓ Mark lesson done (adds flashcards)"),
      h("div", { class: "btns", style: "margin-top:10px" }, nextId ? h("a", { class: "btn", href: "#/lesson/" + nextId }, "Next lesson ›") : null, h("a", { class: "btn", href: "#/today" }, "Today"))));
    view.replaceChildren(wrap);
    view.focus();
    window.scrollTo(0, 0);
  }
  function playAll(items) {
    let i = 0;
    const next = () => {
      if (i >= items.length) return;
      const it = items[i++];
      const u = new SpeechSynthesisUtterance(it.w);
      u.lang = it.l === "ur" ? "ur-PK" : "ar-SA"; const v = voiceFor(it.l); if (v) u.voice = v; u.rate = S.rate;
      u.onend = () => setTimeout(next, 500); u.onerror = () => toast("No voice available. See Settings → Audio.");
      speechSynthesis.speak(u);
    };
    if ("speechSynthesis" in window) { speechSynthesis.cancel(); next(); }
  }

  // ---------- Quiz ----------
  function quizCard(items, onDone, title) {
    const card = h("section", { class: "card sec quiz" }, h("h2", null, title));
    let answered = 0, right = 0;
    const score = h("p", { class: "muted" }, items.length + " questions");
    card.append(score);
    items.forEach((q, qi) => {
      const box = h("div", { class: "item" }, h("div", { class: "qn" }, (qi + 1) + ". ", h("span", { html: q.q })));
      const why = h("div", { class: "why", hidden: true, html: q.x || "" });
      const opts = q.o.map((o, oi) => h("button", { class: "opt", html: o, onclick: () => {
        if (box.dataset.done) return;
        box.dataset.done = 1; answered++;
        opts.forEach((b, bi) => { if (bi === q.a) b.classList.add("right"); });
        if (oi === q.a) right++; else opts[oi].classList.add("wrong");
        why.hidden = !q.x;
        score.textContent = "Score: " + right + " / " + answered + (answered === items.length ? " · " + Math.round((right / items.length) * 100) + "%" : "");
        if (answered === items.length) { const pct = Math.round((right / items.length) * 100); onDone(pct); toast(pct >= 80 ? "Great! " + pct + "%" : pct + "%. Review and try again tomorrow."); }
      } }));
      box.append(...opts, why);
      card.append(box);
    });
    return card;
  }
  function vocabQuestions(lessons, n) {
    const pool = lessons.flatMap((l) => lessonCards(l)).filter((it) => !it.q);
    return shuffle(pool).slice(0, n).map((it) => {
      const wrong = shuffle(pool.filter((p) => p.m !== it.m && p.l === it.l)).slice(0, 2).map((p) => p.m);
      const o = shuffle([it.m, ...wrong]);
      const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
      return { q: "What does <span class=\"sc " + it.l + "\" lang=\"" + it.l + "\" dir=\"rtl\">" + esc(it.w) + "</span> mean?", o: o.map(esc), a: o.indexOf(it.m), x: esc(it.t + " = " + it.m) };
    });
  }
  function vQuiz(scope) {
    let lessons, title, key;
    if (/^W\d+$/.test(scope)) {
      const d = +scope.slice(1);
      lessons = PLAN.days.filter((x) => x.lessons && x.d < d && x.d > d - 7).flatMap((x) => x.lessons).map((id) => BYID[id]);
      title = "Week review quiz"; key = "rev" + d;
    } else if (TRACK[scope]) {
      lessons = DATA.lessons.filter((l) => scope === "ALL" || l.tr === scope);
      title = TRACK[scope] + " mock test"; key = "rev" + (PLAN.days.find((x) => x.scope === scope) || {}).d;
    } else return vNotFound();
    setTitle(title, true);
    const n = scope === "ALL" ? 30 : 25;
    const fromLessons = shuffle(lessons.flatMap((l) => l.b.filter((b) => b.k === "quiz").flatMap((b) => b.items))).slice(0, Math.ceil(n * 0.6));
    const items = shuffle(fromLessons.concat(vocabQuestions(lessons, n - fromLessons.length)));
    view.replaceChildren(h("div", { class: "stack" },
      h("section", { class: "card" }, h("p", null, "Lessons covered: " + lessons.length + ". Questions are picked at random; take it again for a new set."),
        h("button", { class: "btn small", onclick: () => vQuiz(scope) }, "↻ New set")),
      quizCard(items, (pct) => { if (key) S.quiz[key] = pct; touch(); }, title)));
    window.scrollTo(0, 0);
  }

  // ---------- Flashcards ----------
  let session = null;
  function vCards() {
    setTitle("Flashcards");
    const due = dueCards();
    const total = Object.keys(S.cards).filter((k) => ALLCARDS[k]).length;
    const boxes = [0, 0, 0, 0, 0, 0, 0];
    for (const [k, v] of Object.entries(S.cards)) if (ALLCARDS[k]) boxes[v.b]++;
    const stats = h("div", { class: "stat" },
      h("div", null, h("b", null, due.length), h("span", null, "due now")),
      h("div", null, h("b", null, total), h("span", null, "in your deck")),
      h("div", null, h("b", null, boxes[4] + boxes[5] + boxes[6]), h("span", null, "well known")));
    const wrap = h("div", { class: "stack" }, h("section", { class: "card" }, h("h2", null, "Spaced repetition"),
      h("p", { class: "muted" }, "Cards come from lessons you mark done. Say each word aloud before you flip it. \"Again\" brings it back soon; \"Good\" and \"Easy\" push it days or weeks ahead."), stats));
    if (!total) wrap.append(h("section", { class: "card" }, h("p", null, "No cards yet. Finish today's lesson and tap ", h("b", null, "Mark lesson done"), "."), h("a", { class: "btn primary", href: "#/today" }, "Go to Today")));
    else if (!due.length) wrap.append(h("section", { class: "card" }, h("p", null, "Nothing due. Come back tomorrow, or practise anyway:"),
      h("button", { class: "btn", onclick: () => startSession(shuffle(Object.keys(S.cards).filter((k) => ALLCARDS[k])).slice(0, 20), "front") }, "Practise 20 random cards")));
    else wrap.append(h("section", { class: "card" }, h("h2", null, "Review " + Math.min(due.length, 30) + " cards"),
      h("div", { class: "btns" },
        h("button", { class: "btn primary", onclick: () => startSession(shuffle(due).slice(0, 30), "front") }, "Script → meaning"),
        h("button", { class: "btn", onclick: () => startSession(shuffle(due).slice(0, 30), "back") }, "Meaning → script"))));
    view.replaceChildren(wrap);
  }
  function startSession(keys, mode) { session = { q: keys, mode, n: keys.length, ok: 0 }; showCard(); }
  function showCard() {
    if (!session || !session.q.length) {
      setTitle("Flashcards", true);
      view.replaceChildren(h("section", { class: "card" }, h("h2", null, "Session complete"), h("p", null, session ? session.n + " cards reviewed." : ""),
        h("div", { class: "btns" }, h("a", { class: "btn primary", href: "#/today" }, "Today"), h("a", { class: "btn", href: "#/cards" }, "Cards"))));
      session = null; touch(); return;
    }
    const k = session.q[0], it = ALLCARDS[k];
    setTitle("Card " + (session.n - session.q.length + 1) + " of " + session.n, true);
    const ans = h("div", { hidden: true, class: "stack" });
    const front = session.mode === "front"
      ? [sc(it.w, it.l), h("div", null, sayBtn(it.w, it.l))]
      : [h("div", { class: "meaning" }, it.m), h("div", { class: "muted" }, it.l === "ur" ? "Urdu" : "Arabic")];
    ans.append(...(session.mode === "front"
      ? [h("div", { class: "meaning" }, it.m), h("div", { class: "muted" }, it.t, it.ref ? " · " + it.ref : "")]
      : [sc(it.w, it.l), h("div", { class: "muted" }, it.t), h("div", null, sayBtn(it.w, it.l))]));
    const grade = (g) => {
      const c = S.cards[k];
      session.q.shift();
      if (g === 0) { c.b = 0; c.due = today(); session.q.splice(Math.min(3, session.q.length), 0, k); }
      else { c.b = Math.min(c.b + g, INTERVALS.length - 1); c.due = addDays(today(), INTERVALS[c.b]); }
      save(); showCard();
    };
    const grades = h("div", { class: "grade", hidden: true },
      h("button", { class: "btn bad", onclick: () => grade(0) }, "Again"),
      h("button", { class: "btn good", onclick: () => grade(1) }, "Good"),
      h("button", { class: "btn primary", onclick: () => grade(2) }, "Easy"));
    const flip = h("button", { class: "btn primary", onclick: () => { ans.hidden = false; grades.hidden = false; flip.hidden = true; if (session.mode === "back") speak(it.w, it.l); } }, "Show answer");
    view.replaceChildren(h("section", { class: "card flash" }, ...front, ans), h("div", { style: "height:12px" }), flip, grades);
    if (session.mode === "front") setTimeout(() => speak(it.w, it.l), 250);
  }

  // ---------- Letters + tracing ----------
  function allLetters() {
    const out = [];
    for (const l of DATA.lessons) for (const b of l.b) if (b.k === "letters") for (const it of b.items) out.push(it);
    return out;
  }
  const NONJOIN = new Set(["ا", "د", "ذ", "ر", "ز", "و", "ڈ", "ڑ", "ژ", "ة", "ء", "آ"]);
  const ZWJ = "‍";
  function forms(g) {
    if (g === "ء") return [["Alone", g]];
    if (g === "ں" || g === "ے" || g === "ة") return [["Alone", g], ["End", ZWJ + g]];
    if (NONJOIN.has(g)) return [["Alone", g], ["End", ZWJ + g]];
    return [["Alone", g], ["Start", g + ZWJ], ["Middle", ZWJ + g + ZWJ], ["End", ZWJ + g]];
  }
  function vLetters() {
    setTitle("Letters");
    const ls = allLetters();
    const ar = ls.filter((x) => x.l === "ar"), ur = ls.filter((x) => x.l === "ur");
    const grid = (arr) => h("div", { class: "lgrid" }, arr.map((it) => h("a", { class: "lt", href: "#/trace/" + encodeURIComponent(it.l + ":" + it.g) },
      h("span", { class: "g " + it.l, lang: it.l }, it.g), h("div", { class: "n" }, it.n), h("div", { class: "s" }, it.d))));
    view.replaceChildren(h("div", { class: "stack" },
      h("section", { class: "card" }, h("h2", null, "How to practise writing"),
        h("ul", null, h("li", null, "Tap a letter: hear it, see its 4 shapes, then trace the faint letter with your finger."),
          h("li", null, "Then write it 5 times on paper, right to left: body first, dots last."),
          h("li", null, "Your hand learns faster than your eyes. Trace every new letter on the day you learn it."))),
      h("section", { class: "card" }, h("h2", null, "Arabic alphabet (used by both)"), grid(ar)),
      h("section", { class: "card" }, h("h2", null, "Urdu's extra letters"), grid(ur))));
  }
  function vTrace(param) {
    const ls = allLetters();
    const i = ls.findIndex((x) => x.l + ":" + x.g === param);
    if (i < 0) return vNotFound();
    const it = ls[i], fs = forms(it.g);
    let cur = 0;
    setTitle(it.n + " · trace", true);
    const canvas = h("canvas"), ctx = canvas.getContext("2d");
    const pad = h("div", { class: "pad" }, canvas);
    let strokes = [];
    const font = () => (it.l === "ur" && S.urdu === "nastaliq" ? "ZNastaliq" : "ZNaskh");
    function draw() {
      const r = pad.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      canvas.width = r.width * dpr; canvas.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, r.width, r.height);
      ctx.strokeStyle = "rgba(120,120,140,.35)"; ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(10, r.height * 0.62); ctx.lineTo(r.width - 10, r.height * 0.62); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "rgba(90,100,140,.3)"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.direction = "rtl";
      ctx.font = Math.round(r.width * 0.55) + "px " + font() + ", serif";
      ctx.fillText(fs[cur][1], r.width / 2, r.height * 0.62);
      ctx.strokeStyle = "#e4572e"; ctx.lineWidth = Math.max(6, r.width / 45); ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const s of strokes) { ctx.beginPath(); s.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
    }
    let drawing = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); drawing = [pos(e)]; strokes.push(drawing); draw(); });
    canvas.addEventListener("pointermove", (e) => { if (drawing) { drawing.push(pos(e)); draw(); } });
    const end = () => { drawing = null; };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    const fbox = h("div", { class: "forms" });
    const renderForms = () => fbox.replaceChildren(...fs.map(([name, txt], j) => h("div", { class: j === cur ? "on" : "", onclick: () => { cur = j; strokes = []; renderForms(); draw(); } },
      h("b", { lang: it.l, style: "font-family:" + font() + ",serif" }, txt), h("span", null, name))));
    renderForms();
    const prev = ls[i - 1], next = ls[i + 1];
    view.replaceChildren(h("div", { class: "stack" },
      h("section", { class: "card" }, h("div", { class: "row between" }, h("div", null, h("h2", null, it.n), h("div", { class: "muted" }, it.s + " · " + it.d)), sayBtn(it.g, it.l)),
        it.x ? h("p", { class: "muted", html: it.x }) : null, h("div", { class: "kicker", style: "margin:8px 0 6px" }, "Shapes (tap one to trace it)"), fbox),
      h("section", { class: "card" }, pad, h("div", { class: "btns", style: "margin-top:10px;justify-content:center" },
        h("button", { class: "btn", onclick: () => { strokes = []; draw(); } }, "Clear"),
        h("button", { class: "btn", onclick: () => { strokes.pop(); draw(); } }, "Undo"))),
      h("div", { class: "btns", style: "justify-content:space-between" },
        prev ? h("a", { class: "btn", href: "#/trace/" + encodeURIComponent(prev.l + ":" + prev.g) }, "‹ " + prev.n) : h("span"),
        next ? h("a", { class: "btn", href: "#/trace/" + encodeURIComponent(next.l + ":" + next.g) }, next.n + " ›") : h("span"))));
    const redraw = () => draw();
    requestAnimationFrame(draw);
    if (document.fonts) document.fonts.load("100px " + font()).then(redraw, redraw);
    window.addEventListener("resize", redraw, { once: true });
  }

  // ---------- Quran: one ayah a day ----------
  let AUDIO = null;
  const TL = { ur: "اردو ترجمہ", hi: "हिंदी तर्जुमा", en: "English" };
  function vQuran() {
    setTitle("Quran · daily ayah");
    const cd = currentDay();
    const list = h("div", null);
    let lastS = null;
    for (const a of AYAH.days) {
      if (a.s !== lastS) { list.append(h("div", { class: "kicker", style: "margin:14px 0 6px" }, "Surah " + a.name + " (" + a.s + ")")); lastS = a.s; }
      list.append(h("a", { class: "lessonlink trk-U" + (S.ayah[a.d] ? " done" : ""), href: "#/ayah/" + a.d },
        h("span", { class: "dot" }), h("span", { class: "t" }, "Day " + a.d + " · " + a.s + ":" + a.a, a.d === cd ? " · today" : ""),
        S.ayah[a.d] ? h("span", { class: "check" }, "✓") : h("span", { class: "muted" }, "›")));
    }
    view.replaceChildren(h("div", { class: "stack" },
      h("section", { class: "card" }, h("h2", null, "One ayah a day"),
        h("p", null, "Each day: read the ayah, understand its tarjama and every word, then learn to recite it from Sheikh Husary with its tajwīd notes. In 60 days you will know Surah Al-Fatiha, the last short surahs of the Quran, Āyat al-Kursī and two duʿās."),
        h("div", { class: "btns" }, h("a", { class: "btn primary", href: "#/ayah/" + cd }, "Today's ayah"), h("a", { class: "btn", href: "#/recite" }, "How to recite (tajwīd)"))),
      h("section", { class: "card" }, h("h2", null, "All 60 ayahs"), list)));
  }
  function audioPlayer(file) {
    if (AUDIO) AUDIO.pause();
    AUDIO = new Audio();
    AUDIO.preload = "none";
    let mode = "husary", loop = false, rate = 1;
    const status = h("span", { class: "muted" }, "");
    const load = () => { AUDIO.src = "audio/" + mode + "/" + file; AUDIO.playbackRate = rate; };
    load();
    AUDIO.onended = () => { if (loop) { AUDIO.currentTime = 0; AUDIO.play(); } else { playBtn.textContent = "▶ Play"; status.textContent = ""; } };
    AUDIO.onerror = () => { status.textContent = "Audio could not load. Open once while online."; playBtn.textContent = "▶ Play"; };
    const playBtn = h("button", { class: "btn primary", onclick: () => {
      if (AUDIO.paused) { AUDIO.playbackRate = rate; AUDIO.play().then(() => { playBtn.textContent = "⏸ Pause"; status.textContent = "Playing…"; }, () => { status.textContent = "Could not play audio."; }); }
      else { AUDIO.pause(); playBtn.textContent = "▶ Play"; status.textContent = ""; }
    } }, "▶ Play");
    const segMode = h("div", { class: "seg" });
    const renderMode = () => segMode.replaceChildren(
      h("button", { "aria-pressed": String(mode === "husary"), onclick: () => { mode = "husary"; AUDIO.pause(); load(); playBtn.textContent = "▶ Play"; renderMode(); } }, "Recitation"),
      h("button", { "aria-pressed": String(mode === "muallim"), onclick: () => { mode = "muallim"; AUDIO.pause(); load(); playBtn.textContent = "▶ Play"; renderMode(); } }, "Teacher mode (slower)"));
    renderMode();
    const segRate = h("div", { class: "seg" });
    const renderRate = () => segRate.replaceChildren(...[0.75, 1].map((r) => h("button", { "aria-pressed": String(rate === r), onclick: () => { rate = r; AUDIO.playbackRate = r; renderRate(); } }, r === 1 ? "Normal speed" : "Slower")));
    renderRate();
    const loopBtn = h("button", { class: "btn small", "aria-pressed": "false", onclick: () => { loop = !loop; loopBtn.textContent = loop ? "🔁 Repeat: on" : "🔁 Repeat: off"; } }, "🔁 Repeat: off");
    return h("div", { class: "stack" }, h("div", { class: "btns" }, playBtn, loopBtn), segMode, segRate, status);
  }
  function vAyah(n) {
    const a = AYAH.days[n - 1]; if (!a) return vNotFound();
    setTitle("Day " + n + " · " + a.name + " " + a.s + ":" + a.a, true);
    const tlSeg = h("div", { class: "seg" });
    const tlBox = h("p", { style: "font-size:1.08rem" });
    const renderTl = () => {
      tlSeg.replaceChildren(...["ur", "hi", "en"].map((k) => h("button", { "aria-pressed": String(S.tl === k), onclick: () => { S.tl = k; save(); renderTl(); } }, TL[k])));
      tlBox.replaceChildren(S.tl === "ur" ? sc(a.ur, "ur") : h("span", { lang: S.tl }, a[S.tl]));
      tlBox.style.textAlign = S.tl === "ur" ? "right" : "left";
    };
    renderTl();
    const wbw = h("div", { class: "wl wbw" }, a.w.map((w) => h("div", { class: "w q" },
      h("div", { class: "tx" }, sc(w.ar, "ar", "big"), h("div", { class: "tr" }, w.tr + " · " + w.en), h("div", { class: "mn", style: "text-align:right" }, sc(w.ur, "ur"))))));
    const tj = h("div", { class: "stack" }, a.tj.map((r) => h("div", { class: "qa open" },
      h("div", { class: "q" }, r.rule), r.words.length ? h("div", { style: "text-align:right" }, r.words.map((w) => sc(w + " ", "ar"))) : null, h("div", { class: "muted" }, r.how))));
    const startNote = a.a === 1 && a.s !== 1 && a.s !== 9
      ? h("p", { class: "note" }, "New surah: before its first ayah, say the istiʿādha and the basmala: ", sc(AYAH.taawwudh, "ar"), " ", sc(AYAH.basmala, "ar"))
      : null;
    const wrap = h("div", { class: "stack trk-U" },
      h("section", { class: "card" }, h("div", { class: "row between" }, h("span", { class: "pill s trk-U" }, "Surah " + a.name), h("span", { class: "muted" }, "Ayah " + a.a + " of " + a.n)),
        startNote,
        h("p", { style: "margin:10px 0" }, sc(a.ar, "ar", "ayah-ar")),
        h("p", { class: "muted", style: "font-style:italic" }, a.tl),
        audioPlayer(a.audio)),
      h("section", { class: "card sec" }, h("h2", null, "Tarjama (meaning)"), tlSeg, tlBox,
        h("p", { class: "muted", style: "font-size:.8rem" }, "Urdu: Fateh Muhammad Jalandhry · Hindi: Suhel Farooq Khan & Saifur Rahman Nadwi · English: Saheeh International. Words in brackets are added by the translator for clarity.")),
      h("section", { class: "card sec" }, h("h2", null, "Word by word"), wbw),
      h("section", { class: "card sec" }, h("h2", null, "How to recite this ayah"),
        h("ol", null,
          h("li", null, "Listen to Sheikh Husary 3 times while following the Arabic with your finger."),
          h("li", null, "Switch to Teacher mode (his slower teaching recording, al-Muṣḥaf al-Muʿallim). Repeat after him phrase by phrase; tap Pause whenever you need time to repeat."),
          h("li", null, "Read the tajwīd notes below and find each word in the ayah."),
          h("li", null, "Recite the whole ayah alone. Record yourself on your phone and compare with the Sheikh."),
          h("li", null, "Recite it in your next prayer or to a teacher.")),
        h("p", { class: "note" }, "Stopping: ", a.stop), tj,
        h("p", { class: "muted", style: "font-size:.82rem" }, "These notes are worked out automatically from the vowel marks of the Quran text (Hafs reading), using the standard rules. The recitation of a qualified teacher always comes first."),
        h("a", { class: "btn small", href: "#/recite" }, "Full guide: how to recite")),
      h("section", { class: "card" },
        S.ayah[n] ? h("p", null, h("span", { class: "check" }, "✓ "), "Learned on " + S.ayah[n])
          : h("button", { class: "btn good", onclick: () => { S.ayah[n] = today(); touch(); route(); } }, "✓ I can read, understand and recite it"),
        h("div", { class: "btns", style: "margin-top:10px;justify-content:space-between" },
          n > 1 ? h("a", { class: "btn", href: "#/ayah/" + (n - 1) }, "‹ Previous") : h("span"),
          n < 60 ? h("a", { class: "btn", href: "#/ayah/" + (n + 1) }, "Next ›") : h("span"))),
      h("p", { class: "muted", style: "font-size:.78rem" }, AYAH.credits));
    view.replaceChildren(wrap);
  }
  function vRecite() {
    setTitle("How to recite the Quran", true);
    const sec = (title, ...kids) => h("section", { class: "card sec" }, h("h2", null, title), ...kids);
    const li = (...k) => h("li", null, ...k);
    view.replaceChildren(h("div", { class: "stack trk-U" },
      sec("1 · The aim: tartīl",
        h("p", null, "Allah says in Surah Al-Muzzammil (73:4):"), h("p", { style: "text-align:right" }, sc(AYAH.tartil, "ar")),
        h("p", null, "\u201C…and recite the Quran with measured recitation (tartīl).\u201D Tartīl means slowly, clearly, every letter from its right place, every vowel its right length. Correct pronunciation comes first, a beautiful voice second.")),
      sec("2 · Before you begin",
        h("ul", null, li("Be in wuḍūʾ if you will touch the muṣḥaf; sit calmly, ideally facing the qibla."),
          li("Begin with the istiʿādha: ", sc(AYAH.taawwudh, "ar"), " (aʿūdhu billāhi mina sh-shayṭāni r-rajīm)."),
          li("At the start of a surah also say the basmala: ", sc(AYAH.basmala, "ar"), " (except Surah At-Tawbah, 9)."))),
      sec("3 · The right tone",
        h("ul", null, li("Use your normal, calm voice, a little slower than speech. Do not rush and do not shout."),
          li("There is no single required melody. Beautifying the voice is recommended (\u201CBeautify the Quran with your voices\u201D, hadith in Abu Dawud and an-Nasa'i), but never at the cost of correct letters and lengths."),
          li("Copy a teaching reciter: Sheikh Husary (used in this app) is famous for his slow, exact style made for learners."),
          li("Keep every long vowel the same length each time: rhythm comes from steady counts."))),
      sec("4 · Where letters come from (makhārij)",
        h("ul", null, li("Throat: ", sc("ء ه", "ar"), " (deep) · ", sc("ع ح", "ar"), " (middle) · ", sc("غ خ", "ar"), " (top). Hindi has none of ع ح غ, so practise them daily."),
          li(sc("ق", "ar"), " is from the very back of the tongue, deeper than ", sc("ك", "ar"), "."),
          li(sc("ث ذ ظ", "ar"), ": tip of the tongue between the teeth (th sounds). Do not say them as s/z like in Urdu."),
          li(sc("ض", "ar"), ": side of the tongue against the upper molars, heavy. Not a z."),
          li("Heavy letters ", sc("خ ص ض غ ط ق ظ", "ar"), " are always full-mouthed; the rest are light."))),
      sec("5 · Counting the lengths (madd)",
        h("p", null, "One count (ḥaraka) ≈ the time to fold one finger at a steady pace."),
        h("ul", null, li("Natural madd (ā ī ū): 2 counts."), li("Madd before hamza in the same word (muttaṣil): 4–5 counts."),
          li("Madd at a word's end before hamza (munfaṣil): 4–5 counts."), li("Madd before a doubled letter (lāzim): 6 counts, e.g. aḍ-ḍāāāllīn."),
          li("At a stop (ʿāriḍ): 2, 4 or 6, but keep the same choice throughout."), li("Ghunnah (nasal) on nّ and mّ: 2 counts."))),
      sec("6 · Noon sākin and tanwīn",
        h("ul", null, li(h("b", null, "Iẓhār"), ": before ", sc("ء ه ع ح غ خ", "ar"), ", say n clearly."),
          li(h("b", null, "Idghām"), ": before ", sc("ي ن م و", "ar"), " merge with ghunnah; before ", sc("ل ر", "ar"), " merge without ghunnah."),
          li(h("b", null, "Iqlāb"), ": before ", sc("ب", "ar"), " the n turns into m with ghunnah."),
          li(h("b", null, "Ikhfāʾ"), ": before the other 15 letters, hide the n with ghunnah."))),
      sec("7 · Qalqalah",
        h("p", null, sc("ق ط ب ج د", "ar"), " with sukūn (or at a stop) get a small echo: qul huwa llāhu aḥad (bounce on the d). Mnemonic: quṭbu jad.")),
      sec("8 · Stopping and pause signs",
        h("ul", null, li("At the end of each ayah you may stop. Drop the last vowel: ar-raḥīmi → ar-raḥīm. -an becomes -ā."),
          li(sc("ۘ", "ar"), " mīm: stop here · ", sc("ۗ", "ar"), " qalā: better to stop · ", sc("ۚ", "ar"), " jīm: either is fine"),
          li(sc("ۖ", "ar"), " ṣalā: better to continue · ", sc("ۙ", "ar"), " lā: do not stop · ", sc("ۛ", "ar"), " three dots: stop at only one of the pair"),
          li("If you run out of breath in the middle, go back a word or two and continue from there."))),
      sec("9 · The method that works (every day, 15 min)",
        h("ol", null, li("Listen ×3 while pointing at each word."), li("Teacher mode: repeat after the Sheikh, phrase by phrase, ×2."), li("Read the tarjama and word-by-word meaning; know what you are saying."),
          li("Recite alone, record, compare."), li("Revise yesterday's ayah first, then the new one. Recite them in ṣalāh."))),
      h("p", { class: "note" }, "The Quran is learned by hearing it from a teacher (talaqqī). This app helps you practise every day, but please recite to a qualified qāri or ustādh regularly so they can correct you.")));
  }

  // ---------- Settings ----------
  function vSettings() {
    setTitle("Settings");
    const themes = h("div", { class: "themes" }, THEMES.map(([k, name, sw]) => h("button", { "aria-pressed": String(S.theme === k), onclick: () => { S.theme = k; save(); applyLook(); vSettings(); } },
      h("span", { class: "sw", style: "background:" + sw }), name)));
    const seg = (vals, cur, set, fmt) => h("div", { class: "seg" }, vals.map((v) => h("button", { "aria-pressed": String(cur === v), onclick: () => { set(v); save(); applyLook(); vSettings(); } }, fmt(v))));
    const file = h("input", { type: "file", accept: "application/json", hidden: true, onchange: importProgress });
    const ar = voiceFor("ar"), ur = voiceFor("ur");
    view.replaceChildren(h("div", { class: "stack" },
      installCard() || h("section", { class: "card" }, h("h2", null, "Share with friends"),
        h("p", { class: "muted" }, "Send your friends the install link. They don't need a GitHub account or any sign-in."),
        h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: shareApp }, "Share Zabaan"))),
      h("section", { class: "card" }, h("h2", null, "Audio"),
        h("p", null, "Arabic voice: ", h("b", null, ar ? ar.name : "not found"), h("br"), "Urdu voice: ", h("b", null, ur ? ur.name : "not found")),
        h("div", { class: "btns" }, h("button", { class: "btn", onclick: () => speak("مَرْحَبًا، كَيْفَ حَالُكَ؟", "ar") }, "Test Arabic"),
          h("button", { class: "btn", onclick: () => speak("السلام علیکم، آپ کیسے ہیں؟", "ur") }, "Test Urdu")),
        h("p", { class: "note" }, "No sound? On Android: Settings → System → Languages → Text-to-speech → Google engine ⚙ → Install voice data → download Arabic and Urdu. Then restart the app."),
        h("div", { class: "kicker", style: "margin-top:10px" }, "Speaking speed"), seg([0.5, 0.7, 0.85, 1], S.rate, (v) => (S.rate = v), (v) => ({ 0.5: "Very slow", 0.7: "Slow", 0.85: "Medium", 1: "Normal" })[v])),
      h("section", { class: "card" }, h("h2", null, "Script"),
        h("div", { class: "kicker" }, "Urdu font"), seg(["nastaliq", "naskh"], S.urdu, (v) => (S.urdu = v), (v) => (v === "nastaliq" ? "Nastaliq (Urdu print)" : "Naskh (easier)")),
        h("p", null, sc("اردو زبان سیکھنا آسان ہے", "ur")),
        h("div", { class: "kicker" }, "Script size"), seg([0.9, 1, 1.15, 1.3, 1.5], S.ss, (v) => (S.ss = v), (v) => Math.round(v * 100) + "%"),
        h("div", { class: "kicker", style: "margin-top:10px" }, "Text size"), seg([14, 15, 16, 17, 18, 20], S.fs, (v) => (S.fs = v), (v) => v + "px")),
      h("section", { class: "card" }, h("h2", null, "Style"), themes),
      h("section", { class: "card" }, h("h2", null, "Plan"),
        h("label", { class: "field" }, "Day 1 of my 60-day plan was", h("input", { type: "date", value: S.start, onchange: (e) => { if (isDate(e.target.value)) { S.start = e.target.value; save(); toast("Plan start saved"); } } }))),
      h("section", { class: "card" }, h("h2", null, "Progress backup"),
        h("p", { class: "muted" }, "Progress is stored only on this phone. Export a backup before clearing browser data or changing phones."),
        h("div", { class: "btns" }, h("button", { class: "btn", onclick: exportProgress }, "Export backup"), h("button", { class: "btn", onclick: () => file.click() }, "Import backup"), file,
          h("button", { class: "btn", onclick: () => { if (confirm("Erase all progress on this phone?")) { localStorage.removeItem(KEY); S = loadState(); applyLook(); toast("Progress reset"); route(); } } }, "Reset"))),
      h("section", { class: "card" }, h("h2", null, "About"),
        h("p", { class: "muted" }, "Quran text: Tanzil (tanzil.net), Simple edition with full diacritics; every Quranic phrase is shown with its surah:ayah so you can check it. Fonts: Noto Nastaliq Urdu and Noto Naskh Arabic (SIL Open Font License). Arabic here is Modern Standard Arabic."))));
  }
  function exportProgress() {
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" })), download: "zabaan-backup-" + today() + ".json" });
    document.body.append(a); a.click(); a.remove();
  }
  function importProgress(e) {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2e6) { toast("File too large"); return; }
    const r = new FileReader();
    r.onload = () => {
      try { localStorage.setItem(KEY, JSON.stringify(JSON.parse(r.result))); S = loadState(); save(); applyLook(); toast("Progress imported"); route(); }
      catch (err) { toast("That file is not a Zabaan backup"); }
    };
    r.readAsText(f);
  }

  function vNotFound() { setTitle("Not found", true); view.replaceChildren(h("section", { class: "card" }, h("p", null, "That page doesn't exist."), h("a", { class: "btn", href: "#/today" }, "Go to Today"))); }

  // ---------- router ----------
  function route() {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    const p = (location.hash.slice(2) || "today").split("/");
    if (AUDIO && p[0] !== "ayah") { AUDIO.pause(); }
    const tab = { today: "today", day: "today", lessons: "lessons", lesson: "lessons", letters: "letters", trace: "letters", cards: "cards", quiz: "today", settings: "settings", quran: "quran", ayah: "quran", recite: "quran" }[p[0]];
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
    try {
      switch (p[0]) {
        case "today": return vToday();
        case "day": return vDay(+p[1]);
        case "lessons": return vLessons();
        case "lesson": return vLesson(decodeURIComponent(p[1] || ""));
        case "letters": return vLetters();
        case "trace": return vTrace(decodeURIComponent(p.slice(1).join("/")));
        case "cards": return vCards();
        case "quiz": return vQuiz(p[1] || "");
        case "settings": return vSettings();
        case "quran": return vQuran();
        case "ayah": return vAyah(+p[1]);
        case "recite": return vRecite();
        default: return vNotFound();
      }
    } catch (err) { console.error(err); view.replaceChildren(h("section", { class: "card" }, h("p", null, "Something went wrong: " + err.message))); }
  }
  // ---------- install & share ----------
  let installEvt = null;
  const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (!location.hash || /^#\/(today|settings)$/.test(location.hash)) route(); });
  window.addEventListener("appinstalled", () => { installEvt = null; toast("Installed ✓ Find Zabaan on your home screen"); });
  async function doInstall() {
    if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome !== "accepted") route(); }
    else location.href = "install.html";
  }
  const INSTALL_URL = new URL("install.html", location.href).href;
  async function shareApp() {
    const data = { title: "Zabaan · Urdu & Arabic", text: "Free app to learn Urdu & Arabic in 60 days. No sign-in needed, open and tap Install:", url: INSTALL_URL };
    try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(INSTALL_URL); toast("Link copied: send it to your friends"); }
    catch (e) { prompt("Copy this link and send it to your friends:", INSTALL_URL); }
  }
  function installCard() {
    if (isStandalone()) return null;
    return h("section", { class: "card full" }, h("div", { class: "kicker" }, "Get the app"),
      h("p", { class: "muted" }, "Install Zabaan on your home screen. It's free, needs no account and works offline."),
      h("div", { class: "btns" }, h("button", { class: "btn primary", onclick: doInstall }, "⬇ Install app"), h("button", { class: "btn", onclick: shareApp }, "Share with friends")));
  }
  $("#back").addEventListener("click", () => (history.length > 1 ? history.back() : (location.hash = "#/today")));
  window.addEventListener("hashchange", () => { window.scrollTo(0, 0); route(); });

  (async () => {
    try {
      [DATA, PLAN, AYAH] = await Promise.all([getJSON("data/lessons.json"), getJSON("data/plan.json"), getJSON("data/ayah.json")]);
      for (const l of DATA.lessons) { BYID[l.id] = l; for (const it of lessonCards(l)) ALLCARDS[cardKey(it)] = it; }
      route();
    } catch (e) { view.replaceChildren(h("p", { class: "loading" }, "Could not load lessons. Check your connection and reopen the app.")); }
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  })();
})();
