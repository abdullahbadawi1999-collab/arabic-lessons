// عدّاد الزيارات: كل جهاز بياخد رقم عشوائي (من غير أي اسم ولا بيانات شخصية)، وبنبعت للدالة على Vercel
// لما حد يفتح الرئيسية أو درس أو مجموعة أو نموذج امتحان. لو فيه أي مشكلة بيسكت ومش بيأثر على الموقع.
(function(){
  window.API_BASE = location.hostname.endsWith(".vercel.app") ? "/api" : "https://arabic-lessons-nine.vercel.app/api";
  let id = null, on = true;
  try {
    const o = localStorage.getItem("apiBase"); // للتجربة بس
    if (o) window.API_BASE = o;
    id = localStorage.getItem("device:v1");
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); localStorage.setItem("device:v1", id); }
    // بنعدّ على رابط الطلاب (GitHub) بس: مش وقت التجربة على الجهاز، ولا على نسخة Vercel اللي Vercel بيفتحها لوحده وقت النشر
    on = location.hostname.endsWith("github.io") || !!localStorage.getItem("trackTest");
  } catch (e) { id = "anon"; }
  window.deviceId = id;
  window.track = function(kind, lesson, detail){
    if (!on) return;
    const body = JSON.stringify({ device: id, kind, lesson: lesson || null, detail: detail || null });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(window.API_BASE + "/hit", body)) return;
      fetch(window.API_BASE + "/hit", { method: "POST", body, keepalive: true }).catch(function(){});
    } catch (e) {}
  };

  // رسايل المعلم للطالب، بتظهر في مربع أول ما يفتح المنصة من نفس الجهاز:
  // - تصحيح: المعلم صحّح رد من ردود المعلم الآلي على سؤال الطالب ده
  // - رد: المعلم رد على رسالة الطالب في «قول ملاحظاتك» أو «رأيك في بيان؟» (طلب المعلم ٦ ديسمبر)
  if (!on || id === "anon") return;
  function post(body){
    return fetch(window.API_BASE + "/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
  }
  // «شافه» بتتحفظ على الجهاز لحد ما السيرفر يأكّد إنها وصلت، ولو موصلتش بتتبعت تاني في الزيارة الجاية
  const PEND = "notesSeen:v1", PENDR = "repliesSeen:v1";
  const pending = k => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } };
  function markSeen(ids, rids){
    const all = Array.from(new Set(pending(PEND).concat(ids))), allR = Array.from(new Set(pending(PENDR).concat(rids)));
    try { localStorage.setItem(PEND, JSON.stringify(all)); localStorage.setItem(PENDR, JSON.stringify(allR)); } catch (e) {}
    return post({ device: id, seen: all, seenReplies: allR }).then(r => {
      if (r.ok) { try { localStorage.removeItem(PEND); localStorage.removeItem(PENDR); } catch (e) {} }
    }).catch(function(){});
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
  function show(notes, replies){
    const box = document.createElement("div");
    box.className = "tnote-back";
    const title = !notes.length ? "رد من المعلم" : !replies.length ? "تصحيح من المعلم" : "رسايل من المعلم";
    box.innerHTML = '<div class="tnote" role="dialog" aria-modal="true" aria-labelledby="tnote-h">'
      + '<h2 id="tnote-h">' + title + '</h2>'
      + (replies.length ? '<p class="tnote-sub">المعلم قرا ' + (replies.length > 1 ? "رسايلك ليه، وردّ عليك:" : "رسالتك ليه، وردّ عليك:") + '</p>'
        + replies.map(r => '<div class="tnote-item">'
          + '<div class="tnote-q"><span>رسالتك:</span>' + md(r.message) + '</div>'
          + '<div class="tnote-fix"><span>رد المعلم:</span>' + md(r.reply) + '</div></div>').join("") : '')
      + (notes.length ? '<p class="tnote-sub">المعلم راجع ' + (notes.length > 1 ? "أسئلة سألتها" : "سؤال سألته") + ' للمعلم الآلي، وكتبلك التصحيح ده:</p>'
        + notes.map(n => '<div class="tnote-item">'
          + '<div class="tnote-q"><span>سؤالك' + (n.lesson ? " في درس «" + esc(n.lesson) + "»" : "") + ':</span>' + md(n.message) + '</div>'
          + (n.reply ? '<div class="tnote-bot"><span>رد المعلم الآلي:</span>' + md(n.reply) + '</div>' : '')
          + '<div class="tnote-fix"><span>تصحيح المعلم:</span>' + md(n.correction) + '</div></div>').join("") : '')
      + '<div class="actions"><button class="btn" type="button">تمام، فهمت</button></div></div>';
    document.body.appendChild(box);
    const btn = box.querySelector("button");
    btn.focus();
    btn.addEventListener("click", function(){
      markSeen(notes.map(n => n.id), replies.map(r => r.id));
      box.remove();
    });
  }
  function check(){
    const left = pending(PEND), leftR = pending(PENDR);
    if (left.length || leftR.length) markSeen([], []);
    post({ device: id }).then(r => r.json()).then(j => {
      const list = (j && j.notes || []).filter(n => left.indexOf(n.id) < 0);
      const reps = (j && j.replies || []).filter(n => leftR.indexOf(n.id) < 0);
      if (list.length || reps.length) show(list, reps);
    }).catch(function(){});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check); else check();
})();
