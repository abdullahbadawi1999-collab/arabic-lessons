// «كيف أستخرج مواطن الجمال»: درس نوعه "jamal" (ملف الدرس فيه type: "jamal" و verses).
// كل بيت قدامه أسئلة (الأسلوب، الصورة، العلاقة بين الكلمات، العلاقة بين الجمل) بتتفتح ورا بعض في نفس الصفحة.
// كل سؤال مقسوم لخطوات صغيرة، وكل خطوة ليها اختيار واحد صح: لو الطالب غلط بيظهرله «غلط» وليه ويجرّب تاني،
// ولو صح بتظهر الخطوة اللي بعدها. وفي آخر كل سؤال بتظهر الإجابة زي ما تتكتب في الامتحان (القوالب الجاهزة).
window.startJamal = function(L){
"use strict";
document.title = "درس " + L.title + " | بيان";
const track = window.track || function(){};
track("lesson", L.id);
const app = document.getElementById("app");
const AR = "٠١٢٣٤٥٦٧٨٩", ar = n => String(n).replace(/\d/g, d => AR[d]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const md = s => s == null ? "" : esc(s)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/\[\[(.+?)\]\]/g, '<span class="kw">$1</span>');
const pick = a => a[Math.floor(Math.random() * a.length)];
const PRAISE = ["صح، برافو!", "تمام كده!", "إجابة صح!", "يسّلّااام، أحسنت", "يسّلّااام، أحسنت"]; // نفس كلمات التشجيع في باقي الدروس
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
const nth = i => ORD[i] || ar(i + 1);
const SEC = {
  style: { title: "خبري ولا إنشائي؟", label: "الأسلوب" },
  image: { title: "صورة ولا حقيقة؟", label: "الصورة" },
  words: { title: "في علاقة بين الكلمات؟", label: "العلاقة بين الكلمات" },
  sentences: { title: "في علاقة بين الجمل؟", label: "العلاقة بين الجمل" },
};
const smooth = !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
// بيطلّع العنصر تحت البيت الثابت على طول، عشان السؤال اللي بيتحل يفضل قريب من البيت
function under(el){
  if (!el) return;
  const head = document.querySelector(".jhead");
  const off = (head ? head.getBoundingClientRect().height : 0) + 10;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - off), behavior: smooth ? "smooth" : "auto" });
}

/* ---------- حفظ التقدم على الجهاز ---------- */
const KEY = "lesson:" + L.id + ":v1";
let P = { verses: {} };
try { const raw = localStorage.getItem(KEY); if (raw) P = Object.assign(P, JSON.parse(raw)); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} };

// back: «home» (صفحة الدرس) أو «group» (أبيات المجموعة)
function topbar(title, sub, back){
  return `<div class="top jtop">
    <button class="icon-btn" data-act="${back}" aria-label="رجوع">→ ${back === "group" ? "الأبيات" : "رجوع"}</button>
    <div class="name">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>
  </div>`;
}
function render(html){ app.innerHTML = html; window.scrollTo({ top: 0 }); const f = app.querySelector("[data-focus]"); if (f) f.focus({ preventScroll: true }); }

/* ---------- صفحة الدرس: الأسئلة الأربعة + المجموعات ---------- */
// كل مجموعة فيها أبيات، والبيت بيتحفظ تقدّمه بالـ id بتاعه
let S = null, G = 0;
const groupDone = g => g.verses.filter(v => (P.verses[v.id] || {}).done).length;
function home(){
  S = null;
  render(`
  <div class="hero enter">
    <div class="unit">${esc(L.unit)} · ${esc(L.grade)}</div>
    <h1>${esc(L.title)}</h1>
    ${L.guide ? `<ol class="jguide">${L.guide.map(g => `<li>${md(g)}</li>`).join("")}</ol>` : ""}
    ${L.guideCaption ? `<div class="pattern-cap">${md(L.guideCaption)}</div>` : ""}
  </div>
  <div class="tiles">
    ${L.video ? `<a class="tile video" href="${esc(L.video)}" target="_blank" rel="noopener" data-video>
      <span class="num" aria-hidden="true">▶</span>
      <span class="tx"><b>فيديو شرح الدرس</b><span>اتفرج على شرح المعلم للدرس</span></span>
    </a>` : ""}
    ${L.groups.map((g, i) => {
      const done = groupDone(g);
      return `<button class="tile" data-group="${i}" ${i ? "" : "data-focus"}>
        <span class="num">${ar(i + 1)}</span>
        <span class="tx"><b>${esc(g.title)}</b><span>${ar(g.verses.length)} أبيات</span></span>
        ${done ? `<span class="st">${ar(done)} من ${ar(g.verses.length)}</span>` : ""}
      </button>`;
    }).join("")}
  </div>
  <div class="foot"><a class="btn" href="./">→ العودة للرئيسية</a></div>`);
}
function groupView(gi){
  S = null; G = gi;
  const g = L.groups[gi];
  render(`${topbar(L.title, g.title, "home")}
    <div class="meta"><span>${esc(g.title)} · ${ar(g.verses.length)} أبيات</span><span>تقدر تبدأ بأي بيت</span></div>
    <div class="tiles" style="margin-top:0">
    ${g.verses.map((v, i) => {
      const st = P.verses[v.id];
      return `<button class="tile" data-verse="${i}" ${i ? "" : "data-focus"}>
        <span class="num">${ar(i + 1)}</span>
        <span class="tx"><b>البيت ${nth(i)}</b><span class="jfirst">${esc(v.lines[0])} …</span></span>
        ${st && st.done ? `<span class="st">${ar(st.best)} من ${ar(st.total)}</span>` : ""}
      </button>`;
    }).join("")}
    </div>`);
}

/* ---------- البيت ---------- */
function baytHTML(v, mark){
  const line = t => {
    let h = esc(t);
    if (mark) { const m = esc(mark); if (h.includes(m)) h = h.replace(m, `<mark>${m}</mark>`); }
    return `<span class="sh">${h}</span>`;
  };
  return `<div class="lines">${v.lines.map(line).join("")}</div><div class="poet">${esc(v.poet)}</div>`;
}
const setMark = m => { const b = document.getElementById("bayt"); if (b) b.innerHTML = baytHTML(S.v, m); };
const flow = () => document.getElementById("flow");
const secBody = () => document.getElementById("secb" + S.si);
const section = () => S.v.sections[S.si];
const item = () => section().items[S.ii];
const setBar = () => { const b = document.getElementById("jbar"); if (b) b.style.width = Math.round(S.doneSec / S.v.sections.length * 100) + "%"; };

function verseView(vi){
  const g = L.groups[G], v = g.verses[vi];
  S = { vi, v, si: 0, ii: 0, st: 0, first: true, score: 0, total: 0, doneSec: 0, answers: [] };
  track("group", L.id, v.id);
  render(`${topbar(L.title, g.title + " · البيت " + nth(vi), "group")}
    <div class="jhead">
      <div class="bar" aria-label="التقدم"><i id="jbar" style="width:0%"></i></div>
      <div class="bayt" id="bayt" aria-label="البيت">${baytHTML(v, null)}</div>
    </div>
    ${v.gloss || v.meaning ? `<div class="bayt-help">
      ${v.gloss ? `<p><b>معاني الكلمات:</b> ${md(v.gloss)}</p>` : ""}
      ${v.meaning ? `<details><summary>اعرض معنى البيت</summary><p>${md(v.meaning)}</p></details>` : ""}
    </div>` : ""}
    <p class="note jhow">جاوب الأسئلة بالترتيب. لو اخترت غلط هيظهرلك ليه، وجرّب تاني.</p>
    <div id="flow"></div>`);
  openSection();
}
function openSection(){
  const sec = section(), n = S.si;
  flow().insertAdjacentHTML("beforeend", `<section class="card jsec enter" id="sec${n}">
      <div class="jsec-h"><span class="chip lv-brand">السؤال ${nth(n)}</span><h2>${esc(sec.title || (SEC[sec.key] || {}).title || "")}</h2></div>
      <div id="secb${n}"></div>
    </section>`);
  S.ii = 0;
  openItem();
}
function openItem(){
  const it = item();
  if (S.ii > 0 && it.intro) secBody().insertAdjacentHTML("beforeend", `<p class="jintro enter">${md(it.intro)}</p>`);
  S.st = 0;
  openStep();
}
function openStep(){
  const it = item(), st = it.steps[S.st];
  S.first = true;
  setMark(st.mark ?? it.mark ?? null);
  const old = app.querySelector(".jstep.cur"); if (old) old.classList.remove("cur");
  const short = st.options.every(o => o.t.length <= 18);
  const cls = !short ? "" : st.options.length === 3 ? "three" : "two";
  secBody().insertAdjacentHTML("beforeend", `<div class="jstep cur enter" id="st${S.si}_${S.ii}_${S.st}">
      <div class="jq">${md(st.prompt)}</div>
      <div class="opts ${cls}">${st.options.map((o, k) => `<button class="opt" data-jopt="${k}"><span class="n">${ar(k + 1)}</span><span class="t">${md(o.t)}</span></button>`).join("")}</div>
      <div class="jfb" aria-live="polite"></div>
    </div>`);
}
function answer(k, btn){
  const box = btn.closest(".jstep");
  if (!box || !box.classList.contains("cur")) return;
  const st = item().steps[S.st], o = st.options[k], fb = box.querySelector(".jfb");
  if (o.ok) {
    S.total++; if (S.first) S.score++;
    btn.classList.add("right");
    box.querySelectorAll(".opt").forEach(b => { b.disabled = true; if (b !== btn) b.classList.add("dim"); });
    box.classList.remove("cur");
    fb.innerHTML = `<div class="fb good enter"><b class="h">${pick(PRAISE)}</b>${o.fb ? md(o.fb) : ""}</div>`;
    next();
    // «صح» وتحتها على طول الخطوة اللي بعدها (أو الإجابة النموذجية)، والاتنين تحت البيت
    under(fb.firstElementChild);
  } else {
    S.first = false;
    btn.classList.add("wrong"); btn.disabled = true;
    box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
    fb.innerHTML = `<div class="fb bad enter"><b class="h">غلط</b>${md(o.fb)}</div>`;
  }
}
function next(){
  const sec = section(), it = item();
  if (S.st < it.steps.length - 1) { S.st++; return openStep(); }
  // خلص جزء من السؤال: الإجابة زي ما تتكتب في الامتحان، أو ملحوظة لو مفيش حاجة تتكتب
  if (it.answer) {
    secBody().insertAdjacentHTML("beforeend", `<div class="jans enter"><span class="lbl">اكتبها في الامتحان كده</span><p>${md(it.answer)}</p></div>`);
    S.answers.push({ key: sec.key, text: it.answer });
  } else if (it.note) {
    secBody().insertAdjacentHTML("beforeend", `<div class="jnote enter">${md(it.note)}</div>`);
  }
  if (S.ii < sec.items.length - 1) { S.ii++; return openItem(); }
  // خلص السؤال كله
  S.doneSec++; setBar(); setMark(null);
  const last = S.si >= S.v.sections.length - 1;
  secBody().insertAdjacentHTML("beforeend", `<div class="actions jgo"><button class="btn" data-act="${last ? "jend" : "jnext"}" data-focus>${last ? "خلّصت البيت ← شوف مواطن الجمال كلها" : `السؤال ${nth(S.si + 1)} ←`}</button></div>`);
  secBody().querySelector(".jgo .btn").focus({ preventScroll: true });
}
function goNext(btn){
  btn.closest(".jgo").remove();
  S.si++;
  openSection();
  under(document.getElementById("sec" + S.si));
}
function finish(btn){
  btn.closest(".jgo").remove();
  const v = S.v, st = (P.verses[v.id] = P.verses[v.id] || { best: 0, attempts: 0 });
  st.attempts++; st.best = Math.max(st.best || 0, S.score); st.total = S.total; st.done = true; save();
  track("groupdone", L.id, v.id + ":" + S.score + "/" + S.total);
  const byKey = v.sections.map(s => ({ s, list: S.answers.filter(a => a.key === s.key) })).filter(x => x.list.length);
  const g = L.groups[G];
  const nextV = S.vi + 1 < g.verses.length ? S.vi + 1 : null;
  const nextG = nextV == null && G + 1 < L.groups.length ? G + 1 : null;
  // آخر بيت في المجموعة: كام بيت خلّصه منها
  const gDone = nextV == null ? `<p class="body">خلّصت ${ar(groupDone(g))} من ${ar(g.verses.length)} أبيات في ${esc(g.title)}.</p>` : "";
  flow().insertAdjacentHTML("beforeend", `<div class="card jsum enter" id="jend">
      <div class="center">
        <h2 class="title">خلّصت البيت ${nth(S.vi)}!</h2>
        <p class="body">جاوبت صح من أول مرة في ${ar(S.score)} من ${ar(S.total)} خطوة.</p>
        ${gDone}
      </div>
      ${byKey.length ? `<div class="kind" style="margin-top:14px">مواطن الجمال في البيت ده، زي ما تتكتب في الامتحان:</div>
      <ul class="jlist">${byKey.map(x => x.list.map(a => `<li><span class="lb">${esc((SEC[x.s.key] || {}).label || "")}</span><p>${md(a.text)}</p></li>`).join("")).join("")}</ul>` : ""}
      <div class="actions" style="justify-content:center">
        ${nextV != null ? `<button class="btn" data-verse="${nextV}" data-focus>البيت اللي بعده</button>` : ""}
        ${nextG != null ? `<button class="btn" data-group="${nextG}" data-focus>المجموعة اللي بعدها</button>` : ""}
        <button class="btn ghost" data-verse="${S.vi}">عيد البيت</button>
        <button class="btn ghost" data-act="group">أبيات ${esc(g.title)}</button>
        ${nextV == null && nextG == null ? `<button class="btn ghost" data-act="home" data-focus>صفحة الدرس</button>` : ""}
      </div>
    </div>`);
  const end = document.getElementById("jend");
  const f = end.querySelector("[data-focus]"); if (f) f.focus({ preventScroll: true });
  under(end);
}

/* ---------- الأحداث ---------- */
app.addEventListener("click", e => {
  if (e.target.closest("[data-video]")) return track("video", L.id);
  const b = e.target.closest("button"); if (!b || b.disabled) return;
  if (b.dataset.jopt != null) return answer(+b.dataset.jopt, b);
  if (b.dataset.verse != null) return verseView(+b.dataset.verse);
  if (b.dataset.group != null) return groupView(+b.dataset.group);
  const a = b.dataset.act;
  if (a === "home") home();
  else if (a === "group") groupView(G);
  else if (a === "jnext") goNext(b);
  else if (a === "jend") finish(b);
});
document.addEventListener("keydown", e => {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.target.closest && e.target.closest("textarea, input, summary"))) return;
  const n = "123456".indexOf(e.key) >= 0 ? +e.key : "١٢٣٤٥٦".indexOf(e.key) >= 0 ? "١٢٣٤٥٦".indexOf(e.key) + 1 : 0;
  if (!n) return;
  const o = app.querySelectorAll(".jstep.cur .opt")[n - 1];
  if (o && !o.disabled) { o.click(); e.preventDefault(); }
});

home();
};
