// محادثات الطالب مع المعلم الآلي (طلب المعلم ١٧ ديسمبر بالليل).
// كل سؤال بيتحفظ على السيرفر باسم الطالب (api/ask.mjs → tutor_log) ومعاه رقم محادثته (thread) ومكانه في الصفحة (spot):
// بطاقة قاعدة، أو سؤال تدريب، أو نموذج امتحان، أو بيت في مواطن الجمال، أو الصفحة الرئيسية.
// - لما الطالب يفتح المعلم الآلي في نفس المكان تاني، بيلاقي محادثته السابقة ويكمّلها (أو يبدأ محادثة جديدة).
// - وكل محادثاته في صفحة «محادثاتي مع المعلم الآلي» (chats.html)، يقراها ويكمّلها من هناك.
// الملف ده مشترك بين engine.js وjamal.js والرئيسية وchats.html، وبيتحمّل بعد track.js (عشان API_BASE).
(function(){
  "use strict";
  const url = () => (window.API_BASE || "https://arabic-lessons-nine.vercel.app/api") + "/ask";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // الحفظ للطالب الداخل برمزه بس (على Vercel)
  const on = () => !!window.BAYAN_AUTH;

  // رقم قصير ثابت من النص، للأماكن اللي مالهاش رقم في ملف الدرس (زي بطاقة القاعدة)
  function hash(s){
    let h = 0x811c9dc5;
    for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  async function call(body){
    const r = await fetch(url(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "");
    return data;
  }

  // الأماكن اللي الطالب ليه فيها محادثة في الدرس ده: زرارها بيبقى «أكمل محادثتك مع المعلم الآلي»
  const ASK = g("اسأل المعلم الآلي", "اسألي المعلم الآلي"), AGAIN = g("أكمل محادثتك مع المعلم الآلي", "أكملي محادثتك مع المعلم الآلي");
  const SPOTS = {}, SPOTS_P = {};
  function spots(lessonId){
    if (!on()) return Promise.resolve(new Set());
    return SPOTS_P[lessonId] ??= call({ op: "spots", lessonId })
      .then(d => (SPOTS[lessonId] = new Set(d.spots || [])))
      .catch(() => (SPOTS[lessonId] = new Set()))
      .then(set => { mark(lessonId); return set; });
  }
  const label = (lessonId, spot) => (spot && SPOTS[lessonId]?.has(spot) ? AGAIN : ASK);
  function mark(lessonId){
    document.querySelectorAll(".tutor-open[data-spot]").forEach(b => { b.textContent = label(lessonId, b.dataset.spot); });
  }
  function remember(lessonId, spot){
    if (!spot) return;
    (SPOTS[lessonId] ??= new Set()).add(spot);
  }

  const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
  const bubble = (who, html) => `<div class="tmsg ${who}">${html}</div>`;
  // الأسئلة اللي فاتت بردودها، وتصحيح المعلم تحت الرد اللي صحّحه
  const pastHTML = messages => messages.map(m => bubble("me", esc(m.q))
    + (m.a ? bubble("bot", fmt(m.a)) : "")
    + (m.fix ? bubble("fix", `<span>تصحيح المعلم:</span>${fmt(m.fix)}`) : "")).join("");
  // آخر ٤ أسئلة وردودها بتتبعت مع السؤال الجديد (الدالة بتاخد آخر ٨ رسايل)، ومعاها تصحيح المعلم عشان المعلم الآلي ميكررش الغلط
  const historyOf = messages => messages.filter(m => m.a).slice(-4).flatMap(m => [
    { role: "user", text: m.q },
    { role: "assistant", text: m.a + (m.fix ? "\n\n[تصحيح المعلم لهذا الرد: " + m.fix + "]" : "") },
  ]);

  // بيجيب محادثة الطالب السابقة في المكان ده ويعرضها جوه صندوق المعلم الآلي (مرة واحدة لكل صندوق).
  // st: حالة الصندوق ({ spot, history, thread, busy }). بعد العرض: st.thread وst.history بيكمّلوا منها.
  async function restore(box, st, lessonId){
    const log = box.querySelector(".tutor-log");
    if (!on() || !st.spot || st.loaded || !log) return;
    st.loaded = true;
    if (SPOTS[lessonId] && !SPOTS[lessonId].has(st.spot)) return; // عارفين إن مفيش محادثة هنا
    st.busy = true;
    log.innerHTML = bubble("bot wait", "جارٍ تحميل محادثتك السابقة…");
    let d = null;
    try { d = await call({ op: "thread", lessonId, spot: st.spot }); } catch (e) {}
    st.busy = false;
    if (!d || !d.thread || !d.messages?.length) { log.innerHTML = ""; return; }
    st.thread = d.thread;
    st.history = historyOf(d.messages);
    log.innerHTML = `<div class="tutor-past"><span>محادثتك السابقة هنا</span><button type="button" class="chip tutor-new">${g("ابدأ محادثة جديدة", "ابدئي محادثة جديدة")}</button></div>` + pastHTML(d.messages);
    log.querySelector(".tutor-new").addEventListener("click", () => {
      if (st.busy) return;
      st.thread = null; st.history = []; log.innerHTML = "";
      box.querySelector(".tutor-input")?.focus();
    });
    log.lastElementChild?.scrollIntoView({ block: "nearest" });
  }

  // رابط صغير في رأس صندوق المعلم الآلي لصفحة «محادثاتي»
  const allLink = () => (on() ? ` · <a class="tutor-all" href="chats.html">كل محادثاتي</a>` : "");

  window.BayanTutor = { on, hash, call, spots, label, remember, restore, allLink, pastHTML, historyOf, fmt, bubble, esc };
})();
