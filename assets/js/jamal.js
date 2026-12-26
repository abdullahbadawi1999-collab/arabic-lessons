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
// الأماكن اللي الطالب ليه فيها محادثة مع المعلم الآلي في الدرس ده (tutor.js)
window.BayanTutor?.spots(L.id);
const AR = "٠١٢٣٤٥٦٧٨٩", ar = n => String(n).replace(/\d/g, d => AR[d]);
// البنت بتتكلّم بالمؤنث (طلب المعلم ٢٠ ديسمبر): gg("مذكر", "مؤنث")، والنوع من auth.js
const gg = (m, f) => (window.bayanFem ? f : m);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const md = s => s == null ? "" : esc(s)
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/\[\[(.+?)\]\]/g, '<span class="kw">$1</span>');
const pick = a => a[Math.floor(Math.random() * a.length)];
const PRAISE = gg(["صحيح، أحسنت!", "إجابة موفقة!", "إجابة صحيحة!", "يسّلّااام، أحسنت", "يسّلّااام، أحسنت"], ["صحيح، أحسنتِ!", "إجابة موفقة!", "إجابة صحيحة!", "يسّلّااام، أحسنتِ", "يسّلّااام، أحسنتِ"]); // نفس كلمات التشجيع في باقي الدروس
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر", "الخامس عشر", "السادس عشر", "السابع عشر", "الثامن عشر", "التاسع عشر", "العشرون"];
const nth = i => ORD[i] || ar(i + 1);
// عدد الأبيات: «٣ أبيات» … «١٠ أبيات»، وبعد كده «١٥ بيت»
const abyat = n => ar(n) + (n >= 3 && n <= 10 ? " أبيات" : " بيت");
const SEC = {
  style: { title: "خبري أم إنشائي؟", label: "الأسلوب" },
  image: { title: "صورة أم حقيقة؟", label: "الصورة" },
  words: { title: "هل توجد علاقة بين الكلمات؟", label: "العلاقة بين الكلمات" },
  sentences: { title: "هل توجد علاقة بين الجمل؟", label: "العلاقة بين الجمل" },
  // السؤال الخامس في ملف المعلم: «بماذا تنتهي الأبيات؟»، وبيتسأل لو فيه بيتين أو أكتر بس («النص كله» في نصوص المنهج)
  music: { title: "بماذا تنتهي الأبيات؟ (القافية)", label: "القافية والموسيقى" },
};
// أي موطن غير الأسئلة دي (تعبير جميل، نكرة، معرفة، جمع، مضارع…) مبيتسألش: بيظهر في آخر البيت تحت «وبالإضافة إلى ذلك»
// (v.more في ملف الدرس، وكل واحد له label بتاعه)
// القسم ممكن يكون ليه عنوان خاص بيه (title) في ملف الدرس
const secTitle = sec => sec.title || (SEC[sec.key] || {}).title || "";
const secLabel = sec => sec.label || (SEC[sec.key] || {}).label || sec.title || "";
/* ---------- المجموعات: «في المنهج» (نصوص الكتاب) و«خارج المنهج» ---------- */
// لو الملف مفيهوش groups بترجع قايمة أبيات واحدة زي الأول
const GROUPS = Array.isArray(L.groups) && L.groups.length ? L.groups : null;
const TEXTS = {};
(L.texts || []).forEach(t => { TEXTS[t.id] = t; });
let G = null; // المجموعة المفتوحة
const groupIdx = g => L.verses.map((v, i) => i).filter(i => !GROUPS || L.verses[i].group === g);
// «البيت الأول» أو «النص كله» (رقم البيت جوه نصه أو مجموعته: n)
const vTitle = vi => { const v = L.verses[vi]; return v.whole ? "النص كله" : "البيت " + nth(v.n ? v.n - 1 : vi); };
function vSub(vi){
  const v = L.verses[vi], t = v.text && TEXTS[v.text];
  if (t) { const n = L.verses.filter(x => x.text === v.text && !x.whole).length; return `«${t.title}» · ${v.whole ? "" : "من "}${abyat(n)}`; }
  return "من " + abyat(groupIdx(v.group).length);
}
const vLabel = vi => L.verses[vi].label || vTitle(vi);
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
// t: وقت آخر حفظ. التقدّم بيتبعت كمان للسيرفر باسم الطالب (auth.js → BayanSync)، عشان يلاقيه على جهازه التاني
const save = () => { P.t = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} window.BayanSync?.push(L.id, P); };

// back: «home» (صفحة الدرس) أو «drills» (التدريبات) أو «group» (أبيات المجموعة المفتوحة)
function topbar(title, sub, back, extra){
  const label = back === "home" ? "الدرس" : back === "drills" && GROUPS ? "التدريبات" : "الأبيات";
  return `<div class="top jtop">
    <button class="icon-btn" data-act="${back}" aria-label="رجوع">→ ${label}</button>
    <div class="name">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>
    ${extra || ""}
  </div>`;
}
function render(html){ app.innerHTML = html; window.scrollTo({ top: 0 }); const f = app.querySelector("[data-focus]"); if (f) f.focus({ preventScroll: true }); }

/* ---------- اسأل المعلم الآلي ---------- */
// نفس شكل المعلم الآلي في باقي الدروس (assets/js/engine.js)، بس هنا بيرد على مواطن الجمال (تعليماته في api/ask.mjs):
// بيشرح اللي الطالب مفهموش، وبيحكم على أي موطن جمال الطالب لقاه من نفسه، حتى لو مش في إجابة الصفحة.
// بيظهر في: صفحة الدرس، وتحت كل سؤال بعد أول إجابة للطالب فيه، وفي آخر البيت تحت مواطن الجمال كلها.
// اللي بيتبعت مع السؤال: البيت ومعناه، والطالب وصل لفين في الحل، وإجابات الصفحة (اللي شافها واللي لسه قدامه).
const TUTOR_LIVE = true; // لو عايز تقفله بسرعة في الدرس ده: false
let tutorOverride = null;
try { tutorOverride = localStorage.getItem("tutorUrl"); } catch (e) {}
const TUTOR_URL = tutorOverride || (window.API_BASE || "https://arabic-lessons-nine.vercel.app/api") + "/ask";
const TUTOR_ON = TUTOR_LIVE || !!tutorOverride;
const plain = s => String(s ?? "").replace(/\[\[|\]\]|\*\*/g, "");
const TUTOR = {};
let tutorN = 0;
// context: نص، أو دالة بترجّع النص وقت الإرسال (عشان الطالب بيكون اتحرك في الحل من ساعة ما الزرار ظهر)
function tutorBox(context, place, o){
  if (!TUTOR_ON) return "";
  o = o || {};
  const key = "t" + (++tutorN);
  // o.spot: مكان الصندوق (ثابت)، وo.title: اسمه اللي بيظهر للطالب في صفحة «محادثاتي». المحادثة بتتحفظ بيهم (tutor.js)
  TUTOR[key] = { context, place, history: [], chip: o.chip, spot: o.spot, title: o.title, thread: null };
  return `<div class="tutor" id="${key}"${o.hidden ? " hidden" : ""}>${o.lead ? `<p class="tutor-lead">${esc(o.lead)}</p>` : ""}<button class="btn ghost tutor-open" data-act="tutor" data-tkey="${key}"${o.spot ? ` data-spot="${esc(o.spot)}"` : ""}>${window.BayanTutor ? window.BayanTutor.label(L.id, o.spot) : gg("اسأل المعلم الآلي", "اسألي المعلم الآلي")}</button></div>`;
}
function tutorOpen(key){
  const st = TUTOR[key];
  document.getElementById(key).innerHTML = `<div class="tutor-chat enter">
      <div class="tutor-head"><b>المعلم الآلي</b><span>يجيب عن أسئلة مواطن الجمال فقط · تصل أسئلتك إلى معلمك${window.BayanTutor ? window.BayanTutor.allLink() : ""}</span></div>
      <div class="tutor-log"></div>
      <div class="tutor-chips"><button class="chip" data-act="tquick" data-tkey="${key}">${esc(st.chip || "لم أفهم، اشرح لي بطريقة أسهل")}</button></div>
      <div class="tutor-row"><textarea class="tutor-input" rows="2" placeholder="${gg("اكتب سؤالك، أو موطن جمال وجدته", "اكتبي سؤالك، أو موطن جمال وجدتِه")}"></textarea>${window.BayanMic?.button() || ""}<button class="btn" data-act="tsend" data-tkey="${key}">${gg("أرسل", "أرسلي")}</button></div>
    </div>`;
  document.querySelector(`#${key} .tutor-input`).focus({ preventScroll: true });
  window.BayanTutor?.restore(document.getElementById(key), st, L.id); // محادثته السابقة هنا (لو فيه)
}
const bubble = (who, html) => `<div class="tmsg ${who}">${html}</div>`;
async function tutorSend(key, text){
  const box = document.getElementById(key), st = TUTOR[key];
  if (!box || !st || st.busy) return;
  const input = box.querySelector(".tutor-input");
  text = (text ?? input.value).trim();
  if (!text) return;
  input.value = "";
  const log = box.querySelector(".tutor-log");
  log.insertAdjacentHTML("beforeend", bubble("me", esc(text)) + bubble("bot wait", "يكتب…"));
  st.busy = true;
  let reply;
  try {
    const context = typeof st.context === "function" ? st.context() : st.context;
    const r = await fetch(TUTOR_URL, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lesson: L.title, lessonId: L.id, place: st.place, device: window.deviceId, name: window.Opine?.name() || "", context, history: st.history, message: text,
        spot: st.spot, spotTitle: st.title, thread: st.thread || "" }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.reply) throw new Error(data.error || "");
    reply = data.reply;
    st.history.push({ role: "user", text }, { role: "assistant", text: reply });
    // المحادثة اتحفظت على السيرفر (tutor.js): السؤال الجاي في نفس المحادثة
    st.thread = data.thread || st.thread;
    window.BayanTutor?.remember(L.id, st.spot);
  } catch (e) {
    reply = null;
    // رسالة الدالة لو رجعت رد، غير كده (النت قاطع مثلًا) رسالة عامة بالعربي
    const msg = e instanceof TypeError ? "" : e.message;
    log.querySelector(".wait").outerHTML = bubble("bot err", esc(msg || gg("المعلم الآلي غير متاح الآن. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.", "المعلم الآلي غير متاح الآن. تأكدي من اتصالك بالإنترنت وحاولي مرة أخرى.")));
  }
  if (reply != null) log.querySelector(".wait").outerHTML = bubble("bot", esc(reply).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>"));
  if (reply != null) window.Opine?.afterReply(log); // «أخبر المعلم باسمك (اختياري)» تحت أول رد
  st.busy = false;
}
// gloss: قايمة [الكلمة، معناها] (ولو نص قديم «كلمة: معنى · كلمة: معنى» بنقسّمه)
const glossOf = v => Array.isArray(v.gloss) ? v.gloss
  : v.gloss ? v.gloss.replace(/\.$/, "").split(" · ").map(p => { const i = p.indexOf(":"); return i < 0 ? [p, ""] : [p.slice(0, i), p.slice(i + 1).trim()]; }) : [];
/* اللي المعلم الآلي بيعرفه عن مكان الطالب */
const optT = o => "«" + plain(o.t) + "»";
function verseContext(){
  const v = S.v, g = glossOf(v), t = v.text && TEXTS[v.text];
  return `${v.whole ? "النص كله" : "البيت"} (${v.poet}):\n${v.lines.join("\n")}`
    + (t ? `\nده من نص «${t.title}» اللي في كتاب المنهج، وإجابات الصفحة منقولة من الكتاب بالظبط.` : "")
    + (v.meaning ? `\n${v.whole ? "مضمون النص" : "معنى البيت"}: ${plain(v.meaning)}` : "")
    + (g.length ? `\nمعاني الكلمات: ${g.map(([w, m]) => w + ": " + plain(m)).join(" · ")}` : "");
}
// الجزء (item) خلص لما إجابته النموذجية ظهرت للطالب
const itemDone = (n, ii) => n < S.si || S.doneSec > n || (n === S.si && ii < S.ii);
// إجابات الصفحة: اللي الطالب شافها، واللي لسه قدامه (المعلم الآلي ميكشفهاش)
function pageAnswers(){
  const seen = [], unseen = [];
  S.v.sections.forEach((sec, n) => sec.items.forEach((it, ii) => {
    const t = plain(it.answer || it.note || ""); if (!t) return;
    (itemDone(n, ii) ? seen : unseen).push(`- السؤال ${nth(n)} (${secLabel(sec)}): ${t}`);
  }));
  // «وبالإضافة إلى كده» بتظهر في آخر البيت بس
  (S.v.more || []).forEach(m => (S.finished ? seen : unseen).push(`- وبالإضافة إلى كده (${m.label}): ${plain(m.answer)}`));
  return (seen.length ? "\nإجابات الصفحة اللي الطالب شافها:\n" + seen.join("\n") : "")
    + (unseen.length ? "\nلسه قدامه (الطالب ما شافهاش، متكشفهاش):\n" + unseen.join("\n") : "");
}
function secContext(n){
  if (!S) return "";
  const sec = S.v.sections[n], finished = n < S.si || S.doneSec > n;
  const out = [`الطالب بيحل تدريب على ${S.v.whole ? "النص كله (مش بيت واحد)" : "بيت واحد"}: أسئلة باختيارات، خطوة خطوة.`, verseContext(),
    `هو دلوقتي في السؤال ${nth(n)} من ${ar(S.v.sections.length)}: «${secTitle(sec)}» (${finished ? "خلّصه" : "لسه بيحله"}).`, "اللي حصل في السؤال ده:"];
  sec.items.forEach((it, ii) => it.steps.forEach((st, k) => {
    const picks = S.picks[n + "_" + ii + "_" + k] || [], cur = !finished && ii === S.ii && k === S.st;
    if (!picks.length && !cur) return; // خطوة الطالب لسه ما وصلهاش
    const wrong = picks.filter(x => !st.options[x].ok), right = picks.find(x => st.options[x].ok);
    const wrongT = wrong.map(x => optT(st.options[x])).join("، ");
    if (right != null) out.push(`- «${plain(st.prompt)}» ← ${wrong.length ? `اختار غلط: ${wrongT}، وبعدين ` : ""}اختار صح: ${optT(st.options[right])}`);
    else out.push(`- الخطوة الحالية (لسه ما جاوبهاش صح): «${plain(st.prompt)}» · الاختيارات: ${st.options.map(optT).join(" / ")}`
      + (wrong.length ? ` · اختار غلط لحد دلوقتي: ${wrongT} (والصفحة قالتله: ${plain(st.options[wrong[wrong.length - 1]].fb)})` : ""));
  }));
  return out.join("\n") + pageAnswers();
}
function endContext(){
  if (!S) return "";
  const where = S.v.whole ? "النص كله" : "البيت ده";
  return (S.total ? `الطالب خلّص كل أسئلة ${where} (جاوب صح من أول مرة في ${ar(S.score)} من ${ar(S.total)} خطوة)، وقدامه دلوقتي مواطن الجمال كلها.\n`
    : `${where} مفيهوش أسئلة (مفيهوش موطن من الأسئلة الأربعة)، والطالب قدامه مواطن الجمال اللي فيه على طول.\n`) + verseContext() + pageAnswers();
}
function homeContext(){
  return "الطالب في صفحة الدرس نفسها، مش قدامه بيت معيّن. اللي قدامه: الأسئلة اللي بيسألها لأي بيت بالترتيب: "
    + (L.guide || []).map(plain).join(" · ") + (L.guideCaption ? "\n" + plain(L.guideCaption) : "");
}

/* ---------- صفحة الدرس: زي باقي الدروس (الفيديو، التدريبات، الملخص) ---------- */
let S = null;
const doneCount = () => L.verses.filter(v => (P.verses[v.id] || {}).done).length;
function home(){
  S = null;
  const done = doneCount();
  render(`
  <div class="hero enter">
    <div class="unit">${esc(L.unit)} · ${esc(L.grade)}</div>
    <h1>${esc(L.title)}</h1>
    ${L.guide ? `<ol class="jguide">${L.guide.map(g => `<li>${md(g)}</li>`).join("")}</ol>` : ""}
    ${L.guideCaption ? `<div class="pattern-cap">${md(gg(L.guideCaption, L.guideCaption_f || L.guideCaption))}</div>` : ""}
  </div>
  <div class="tiles">
    ${L.video ? `<a class="tile video" href="${esc(L.video)}" target="_blank" rel="noopener" data-video>
      <span class="num" aria-hidden="true"><svg class="bi" viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path class="d" d="M10.2 8.9l4.9 3.1-4.9 3.1z"/></svg></span>
      <span class="tx"><b>فيديو شرح الدرس</b><span>${gg("شاهد شرح المعلم للدرس", "شاهدي شرح المعلم للدرس")}</span></span>
    </a>` : ""}
    <button class="tile" data-act="drills" data-focus>
      <span class="num">١</span>
      <span class="tx"><b>التدريبات</b><span>${GROUPS ? `${GROUPS.length === 2 ? "مجموعتان" : ar(GROUPS.length) + " مجموعات"}: ${GROUPS.map(g => esc(g.short || g.title)).join("، و")}` : `${abyat(L.verses.length)} · ${gg("استخرج", "استخرجي")} مواطن الجمال من كل بيت`}</span></span>
      ${done ? `<span class="st">${ar(done)} من ${ar(L.verses.length)}</span>` : ""}
    </button>
    ${L.summaryUrl ? `<a class="tile" href="${esc(L.summaryUrl)}" target="_blank" rel="noopener">
      <span class="num">٢</span>
      <span class="tx"><b>الملخص</b><span>ملف ملخص الدرس (PDF)</span></span>
    </a>` : ""}
  </div>
  ${tutorBox(homeContext, "rule", { lead: "هل لديك سؤال في مواطن الجمال؟", chip: "كيف أستخرج مواطن الجمال من بيت؟", spot: "lesson", title: "صفحة الدرس" })}
  <div class="foot"><a class="btn" href="./">→ العودة للرئيسية</a></div>`);
}
const isDone = i => !!(P.verses[L.verses[i].id] || {}).done;
// التدريبات: المجموعتين، ولو الملف مفيهوش مجموعات قايمة الأبيات على طول
function drills(){
  S = null; G = null;
  if (!GROUPS) return verseList(null);
  render(`${topbar(L.title, "التدريبات", "home")}
    <div class="meta"><span>${GROUPS.length === 2 ? "مجموعتان" : ar(GROUPS.length) + " مجموعات"}</span><span>يمكنك البدء بأي واحدة منها</span></div>
    <div class="tiles" style="margin-top:0">
    ${GROUPS.map((g, i) => {
      const idx = groupIdx(g.id), done = idx.filter(isDone).length;
      const texts = new Set(idx.map(k => L.verses[k].text).filter(Boolean)).size;
      const n = idx.filter(k => !L.verses[k].whole).length;
      return `<button class="tile" data-act="group" data-g="${esc(g.id)}" ${i ? "" : "data-focus"}>
        <span class="num">${ar(i + 1)}</span>
        <span class="tx"><b>${esc(g.title)}</b><span>${texts ? `${ar(texts)} ${texts >= 3 && texts <= 10 ? "نصوص" : "نص"} · ` : ""}${abyat(n)}${g.sub ? ` · ${esc(g.sub)}` : ""}</span></span>
        ${done ? `<span class="st">${ar(done)} من ${ar(idx.length)}</span>` : ""}
      </button>`;
    }).join("")}
    </div>`);
}
// أبيات مجموعة (أو كل الأبيات لو مفيش مجموعات). نصوص المنهج: عنوان كل نص، وأبياته، وبعدها «النص كله»
function verseList(gid){
  S = null; G = gid;
  const g = GROUPS && (GROUPS.find(x => x.id === gid) || GROUPS[0]);
  if (g) G = g.id;
  const idx = groupIdx(G);
  let lastText = null;
  const tiles = idx.map((i, k) => {
    const v = L.verses[i], st = P.verses[v.id], t = v.text && TEXTS[v.text];
    let head = "";
    if (v.text && v.text !== lastText) {
      lastText = v.text;
      head = `<h2 class="jtext-h">نص «${esc(t ? t.title : v.text)}»${t && t.by ? `<small>${esc(t.by)}</small>` : ""}</h2>`;
    }
    return head + `<button class="tile${v.whole ? " jwhole" : ""}" data-verse="${i}" ${k ? "" : "data-focus"}>
        <span class="num">${v.whole ? "✦" : ar(v.n || i + 1)}</span>
        <span class="tx"><b>${esc(vTitle(i))}</b><span class="jfirst">${v.whole ? esc([...new Set([...v.sections.map(secLabel), ...(v.more || []).map(m => m.label)])].join("، ")) : esc(v.lines[0]) + " …"}</span></span>
        ${st && st.done ? `<span class="st">${st.total ? `${ar(st.best)} من ${ar(st.total)}` : "✓"}</span>` : ""}
      </button>`;
  }).join("");
  const n = idx.filter(i => !L.verses[i].whole).length;
  render(`${topbar(g ? g.title : L.title, "التدريبات", g ? "drills" : "home")}
    <div class="meta"><span>${abyat(n)}</span><span>يمكنك البدء بأي بيت</span></div>
    <div class="tiles" style="margin-top:0">${tiles}</div>`);
}

/* ---------- البيت ---------- */
// العلامة (mark): كلمة أو جملة، أو قايمة منهم. بتتدوّر من غير تشكيل وككلمة كاملة، وكل مكان تيجي فيه بيتعلّم
// (نفس markRe اللي في scripts/validate.mjs)
const DIA = "[\\u064B-\\u0652\\u0670\\u0640]*";
const CLS = { "ا": "[اأإآ]", "أ": "[اأإآ]", "إ": "[اأإآ]", "آ": "[اأإآ]", "ي": "[يى]", "ى": "[يى]", "ه": "[هة]", "ة": "[هة]" };
const markRe = m => new RegExp("(?<![\\u0621-\\u064A]" + DIA + ")" + [...m.replace(/[ً-ْٰـ]/g, "").trim()]
  .map(c => /\s/.test(c) ? "\\s+" : (CLS[c] || c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) + DIA).join("") + "(?!" + DIA + "[\\u0621-\\u064A])", "g");
function highlight(t, marks){
  const r = [];
  for (const m of marks) {
    if (typeof m !== "string" || !m.trim()) continue;
    const re = markRe(m); let x;
    while ((x = re.exec(t))) { if (!x[0]) { re.lastIndex++; continue; } r.push([x.index, x.index + x[0].length]); }
  }
  if (!r.length) return esc(t);
  r.sort((a, b) => a[0] - b[0]);
  let out = "", at = 0;
  for (const [a, b] of r) {
    if (b <= at) continue;
    const s = Math.max(a, at);
    out += esc(t.slice(at, s)) + `<mark>${esc(t.slice(s, b))}</mark>`;
    at = b;
  }
  return out + esc(t.slice(at));
}
function baytHTML(v, mark){
  const marks = mark == null ? [] : Array.isArray(mark) ? mark : [mark];
  const line = t => `<span class="sh">${highlight(t, marks)}</span>`;
  return `<div class="lines">${v.lines.map(line).join("")}</div><div class="poet">${esc(v.poet)}</div>`;
}
// «النص كله» شطوره كتير، فبيتحرك جوه مكانه: بعد التعليم بيفضل واقف مكانه، ولو الكلمة المتعلّمة مش باينة بيروح لها
const setMark = m => {
  const b = document.getElementById("bayt"); if (!b) return;
  const at = b.querySelector(".lines")?.scrollTop || 0;
  b.innerHTML = baytHTML(S.v, m);
  const box = b.querySelector(".lines"), mk = box.querySelector("mark");
  box.scrollTop = at;
  if (mk) { const d = mk.getBoundingClientRect().top - box.getBoundingClientRect().top; if (d < 0 || d > box.clientHeight - 30) box.scrollTop = at + d - 20; }
};
const flow = () => document.getElementById("flow");
const secBody = () => document.getElementById("secb" + S.si);
const section = () => S.v.sections[S.si];
const item = () => section().items[S.ii];
const setBar = () => { const b = document.getElementById("jbar"); if (b) b.style.width = Math.round(S.doneSec / S.v.sections.length * 100) + "%"; };

function verseView(vi){
  const v = L.verses[vi];
  // picks: اختيارات الطالب في كل خطوة بالترتيب (المعلم الآلي بيعرف منها هو غلط في إيه)
  S = { vi, v, si: 0, ii: 0, st: 0, first: true, score: 0, total: 0, doneSec: 0, answers: [], picks: {} };
  if (GROUPS) G = v.group || G;
  track("group", L.id, v.id);
  const gloss = glossOf(v), meanT = v.whole ? "مضمون النص" : "معنى البيت";
  // البيت وزراير الرجوع ثابتين فوق طول الحل: «→ الأبيات» و«صفحة الدرس» («النص كله» مش ثابت، شطوره كتير)
  render(`<div class="jhead">
      ${topbar(vTitle(vi), vSub(vi), GROUPS ? "group" : "drills", `<button class="icon-btn" data-act="home">صفحة الدرس</button>`)}
      <div class="bar" aria-label="التقدم"><i id="jbar" style="width:${v.sections.length ? 0 : 100}%"></i></div>
      <div class="bayt${v.lines.length > 2 ? " many" : ""}" id="bayt" aria-label="${v.whole ? "النص" : "البيت"}">${baytHTML(v, null)}</div>
      ${v.whole ? `<button class="g-pane-tog jtog" type="button" data-act="full" aria-expanded="true">إخفاء النص</button>` : ""}
    </div>
    ${gloss.length || v.meaning ? `<div class="jmean">
      <button class="jmean-btn" data-act="mean" aria-expanded="false" aria-controls="jmeanBody"><span class="jmean-t">${gg("اعرض", "اعرضي")} ${meanT}</span><span class="jmean-ar" aria-hidden="true">▾</span></button>
      <div class="jmean-body" id="jmeanBody" hidden>
        ${gloss.length ? `<h3>معاني الكلمات</h3><ul class="jgloss">${gloss.map(([w, m]) => `<li><b>${esc(w)}</b><span>${md(m)}</span></li>`).join("")}</ul>` : ""}
        ${v.meaning ? `<h3>${meanT}</h3><p class="jmean-p">${md(v.meaning)}</p>` : ""}
      </div>
    </div>` : ""}
    ${v.sections.length ? `<p class="note jhow">${gg("أجب عن الأسئلة بالترتيب. إذا اخترت إجابة خاطئة فسيظهر لك السبب، فحاول مرة أخرى.", "أجيبي عن الأسئلة بالترتيب. إذا اخترتِ إجابة خاطئة فسيظهر لكِ السبب، فحاولي مرة أخرى.")}</p>` : ""}
    <div id="flow"></div>`);
  // بيت مفيهوش موطن من الأسئلة الأربعة (مواطنه كلها في «وبالإضافة إلى كده»): مواطنه بتظهر على طول
  if (v.sections.length) openSection(); else finish(null);
}
function openSection(){
  const sec = section(), n = S.si;
  flow().insertAdjacentHTML("beforeend", `<section class="card jsec enter" id="sec${n}">
      <div class="jsec-h"><span class="chip lv-brand">السؤال ${nth(n)}</span><h2>${esc(secTitle(sec))}</h2></div>
      <div id="secb${n}"></div>
      ${tutorBox(() => secContext(n), "drill", { hidden: true, spot: `v:${S.v.id}:s${n}`, title: `${vLabel(S.vi)} · ${secTitle(sec)}` })}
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
  const pk = S.si + "_" + S.ii + "_" + S.st;
  (S.picks[pk] = S.picks[pk] || []).push(k);
  const tb = document.querySelector("#sec" + S.si + " > .tutor"); if (tb) tb.hidden = false;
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
    fb.innerHTML = `<div class="fb bad enter"><b class="h">خطأ</b>${md(o.fb)}</div>`;
  }
}
function next(){
  const sec = section(), it = item();
  if (S.st < it.steps.length - 1) { S.st++; return openStep(); }
  // خلص جزء من السؤال: الإجابة زي ما تتكتب في الامتحان، أو ملحوظة لو مفيش حاجة تتكتب
  if (it.answer) {
    secBody().insertAdjacentHTML("beforeend", `<div class="jans enter"><span class="lbl">${gg("اكتبها في الامتحان هكذا", "اكتبيها في الامتحان هكذا")}</span><p>${md(it.answer)}</p></div>`);
    S.answers.push({ key: sec.key, sec, text: it.answer });
  } else if (it.note) {
    secBody().insertAdjacentHTML("beforeend", `<div class="jnote enter">${md(it.note)}</div>`);
  }
  if (S.ii < sec.items.length - 1) { S.ii++; return openItem(); }
  // خلص السؤال كله
  S.doneSec++; setBar(); setMark(null);
  const last = S.si >= S.v.sections.length - 1;
  const card = document.getElementById("sec" + S.si);
  card.insertAdjacentHTML("beforeend", `<div class="actions jgo"><button class="btn" data-act="${last ? "jend" : "jnext"}" data-focus>${last ? gg("أنهيت البيت ← اعرض مواطن الجمال كلها", "أنهيتِ البيت ← اعرضي مواطن الجمال كلها") : `السؤال ${nth(S.si + 1)} ←`}</button></div>`);
  card.querySelector(".jgo .btn").focus({ preventScroll: true });
}
function goNext(btn){
  btn.closest(".jgo").remove();
  S.si++;
  openSection();
  under(document.getElementById("sec" + S.si));
}
function finish(btn){
  if (btn) btn.closest(".jgo").remove();
  S.finished = true;
  const v = S.v, st = (P.verses[v.id] = P.verses[v.id] || { best: 0, attempts: 0 }), asked = S.total > 0;
  const more = v.more || [], where = v.whole ? "النص كله" : "هذا البيت";
  st.attempts++; st.best = Math.max(st.best || 0, S.score); st.total = S.total; st.done = true; save();
  track("groupdone", L.id, v.id + ":" + S.score + "/" + S.total);
  // نفس القسم ممكن يتكرر بعنوان مختلف، فبنجمع الإجابات بالقسم نفسه
  const byKey = v.sections.map(s => ({ s, list: S.answers.filter(a => a.sec === s) })).filter(x => x.list.length);
  // البيت اللي بعده جوه نفس المجموعة
  const order = groupIdx(v.group), pos = order.indexOf(S.vi);
  const nextV = pos >= 0 && pos < order.length - 1 ? order[pos + 1] : null;
  const nv = nextV != null ? L.verses[nextV] : null;
  const nextT = !nv ? "" : nv.whole ? "النص كله" : nv.text && nv.text !== v.text ? "النص التالي" : "البيت التالي";
  // آخر بيت: كام بيت خلّصه من كل أبيات المجموعة
  const doneAll = order.filter(isDone).length, g = GROUPS && GROUPS.find(x => x.id === v.group);
  flow().insertAdjacentHTML("beforeend", `<div class="card jsum enter" id="jend">
      <div class="center">
        <h2 class="title">${asked ? `أنهيت ${esc(vTitle(S.vi))}!` : `مواطن الجمال في ${where}`}</h2>
        ${asked ? `<p class="body">أجبت إجابة صحيحة من أول محاولة في ${ar(S.score)} من ${ar(S.total)} خطوة.</p>`
          : `<p class="body">${where === "هذا البيت" ? "هذا البيت" : "هذا النص"} ليس فيه موطن من مواطن الأسئلة الأربعة، فلا أسئلة عليه. ${gg("اقرأ", "اقرئي")} مواطن الجمال التي فيه.</p>`}
        ${nextV == null ? `<p class="body">أنهيت ${ar(doneAll)} من ${ar(order.length)}${g ? ` في «${esc(g.title)}»` : ""}.</p>` : ""}
      </div>
      ${byKey.length || more.length ? `<div class="kind" style="margin-top:14px">مواطن الجمال في ${where}، كما تُكتب في الامتحان:</div>` : ""}
      ${byKey.length ? `<ul class="jlist">${byKey.map(x => x.list.map(a => `<li><span class="lb">${esc(secLabel(x.s))}</span><p>${md(a.text)}</p></li>`).join("")).join("")}</ul>` : ""}
      ${more.length ? `${byKey.length ? `<div class="kind jmore-h">وبالإضافة إلى ذلك:</div>` : ""}
      <ul class="jlist jmore">${more.map(m => `<li><span class="lb">${esc(m.label)}</span><p>${md(m.answer)}</p></li>`).join("")}</ul>` : ""}
      ${tutorBox(endContext, "drill", { spot: `v:${v.id}:end`, title: `${vLabel(S.vi)} · مواطن الجمال`, lead: `${gg("هل وجدت", "هل وجدتِ")} موطن جمال آخر في ${v.whole ? "النص" : "البيت"}؟ ${gg("اكتبه للمعلم الآلي ليخبرك أهو صحيح أم لا.", "اكتبيه للمعلم الآلي ليخبركِ أهو صحيح أم لا.")}`, chip: "اشرح لي مواطن الجمال هذه بطريقة أسهل" })}
      <div class="actions" style="justify-content:center">
        ${nextV != null ? `<button class="btn" data-verse="${nextV}" data-focus>${nextT}</button>` : ""}
        ${asked ? `<button class="btn ghost" data-verse="${S.vi}">${v.whole ? gg("أعِد النص كله", "أعيدي النص كله") : gg("أعِد البيت", "أعيدي البيت")}</button>` : ""}
        <button class="btn ghost" data-act="${GROUPS ? "group" : "drills"}" ${nextV == null ? "data-focus" : ""}>كل الأبيات</button>
      </div>
    </div>
    ${window.Opine?.box(`${L.title} · ${vLabel(S.vi)}${asked ? ` · ${ar(S.score)} من ${ar(S.total)}` : ""}`) || ""}`);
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
  const a = b.dataset.act;
  if (a === "home") home();
  else if (a === "drills") drills();
  else if (a === "group") verseList(b.dataset.g || G);
  else if (a === "mean") {
    const body = document.getElementById("jmeanBody"), open = body.hidden, t = S && S.v.whole ? "مضمون النص" : "معنى البيت";
    body.hidden = !open;
    b.setAttribute("aria-expanded", open);
    b.querySelector(".jmean-t").textContent = (open ? gg("أخفِ ", "أخفي ") : gg("اعرض ", "اعرضي ")) + t;
  }
  else if (a === "full") { const shut = b.closest(".jhead").classList.toggle("shut"); b.textContent = shut ? "إظهار النص" : "إخفاء النص"; b.setAttribute("aria-expanded", String(!shut)); }
  else if (a === "jnext") goNext(b);
  else if (a === "jend") finish(b);
  else if (a === "tutor") tutorOpen(b.dataset.tkey);
  else if (a === "tsend") tutorSend(b.dataset.tkey);
  else if (a === "tquick") tutorSend(b.dataset.tkey, b.textContent);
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
