// عدّاد الزيارات: كل جهاز بياخد رقم عشوائي (من غير أي اسم ولا بيانات شخصية)، وبنبعت للدالة على Vercel
// لما حد يفتح الرئيسية أو درس أو مجموعة أو نموذج امتحان. لو فيه أي مشكلة بيسكت ومش بيأثر على الموقع.
(function(){
  // المنصة كلها على Vercel دلوقتي ومقفولة بالكود (auth.js)، فالدوال على نفس الرابط وكوكي الدخول بتتبعت معاها لوحدها
  window.API_BASE = window.BAYAN_AUTH || location.hostname.endsWith(".vercel.app") ? "/api" : "https://arabic-lessons-nine.vercel.app/api";
  let id = null, on = true;
  try {
    const o = localStorage.getItem("apiBase"); // للتجربة بس
    if (o) window.API_BASE = o;
    id = localStorage.getItem("device:v1");
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); localStorage.setItem("device:v1", id); }
    // بنعدّ على رابط الطلاب بس (arabic-lessons-nine.vercel.app): مش وقت التجربة على الجهاز، ولا على نسخ Vercel التجريبية
    on = location.hostname === "arabic-lessons-nine.vercel.app" || location.hostname.endsWith("github.io") || !!localStorage.getItem("trackTest");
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
  // - رد: المعلم رد على رسالة الطالب في «قول ملاحظاتك» أو «رأيك في بيان؟» (طلب المعلم ٦ ديسمبر)، أو على رد الطالب عليه
  // وتحت كل واحدة خانة يرد بيها الطالب على المعلم (طلب المعلم ٧ ديسمبر)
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
  // الطالب يقدر يرد على رد المعلم أو تصحيحه من المربع نفسه (طلب المعلم ٧ ديسمبر): ردّه بيروح «ملاحظات الطلاب» في صفحة الإحصائيات
  // ومعاه هو بيرد على إيه، والمعلم يقدر يرد عليه تاني، فيظهرله المربع ده من جديد
  const reForm = (kind, rid) => '<form class="tnote-re" data-kind="' + kind + '" data-id="' + rid + '" novalidate>'
    + '<label>عايز ترد على المعلم؟ <span>(اختياري)</span></label>'
    + '<textarea rows="2" maxlength="2000" placeholder="اكتب ردك هنا…" aria-label="ردك على المعلم"></textarea>'
    + '<div class="tnote-re-row"><button class="btn ghost" type="submit">ابعت ردك</button><span class="tnote-re-st" role="status" aria-live="polite"></span></div></form>';
  const studentName = () => { try { return localStorage.getItem("studentName:v1") || ""; } catch (e) { return ""; } };
  function sendRe(form){
    const ta = form.querySelector("textarea"), st = form.querySelector(".tnote-re-st"), b = form.querySelector("button"), text = ta.value.trim();
    if (!text) { st.textContent = "اكتب ردك الأول."; st.className = "tnote-re-st bad"; ta.focus(); return Promise.resolve(false); }
    b.disabled = true; ta.disabled = true; st.textContent = "بيتبعت…"; st.className = "tnote-re-st";
    return fetch(window.API_BASE + "/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device: id, name: studentName(), message: text, re: { kind: form.dataset.kind, id: Number(form.dataset.id) } }) })
      .then(r => r.json().catch(() => ({})).then(j => { if (!r.ok || !j.ok) throw new Error(j && j.error || ""); }))
      .then(() => { form.outerHTML = '<div class="tnote-re sent" role="status">✓ وصل ردك للمعلم.</div>'; return true; })
      .catch(err => {
        st.textContent = (err && /[؀-ۿ]/.test(err.message) && err.message) || "مقدرناش نبعت دلوقتي، جرّب تاني بعد شوية.";
        st.className = "tnote-re-st bad"; b.disabled = false; ta.disabled = false; return false;
      });
  }
  function show(notes, replies){
    const box = document.createElement("div");
    box.className = "tnote-back";
    const title = !notes.length ? "رد من المعلم" : !replies.length ? "تصحيح من المعلم" : "رسايل من المعلم";
    box.innerHTML = '<div class="tnote" role="dialog" aria-modal="true" aria-labelledby="tnote-h">'
      + '<h2 id="tnote-h">' + title + '</h2>'
      + (replies.length ? '<p class="tnote-sub">المعلم قرا ' + (replies.length > 1 ? "رسايلك ليه، وردّ عليك:" : "رسالتك ليه، وردّ عليك:") + '</p>'
        + replies.map(r => '<div class="tnote-item">'
          + '<div class="tnote-q"><span>رسالتك:</span>' + md(r.message) + '</div>'
          + '<div class="tnote-fix"><span>رد المعلم:</span>' + md(r.reply) + '</div>' + reForm("reply", r.id) + '</div>').join("") : '')
      + (notes.length ? '<p class="tnote-sub">المعلم راجع ' + (notes.length > 1 ? "أسئلة سألتها" : "سؤال سألته") + ' للمعلم الآلي، وكتبلك التصحيح ده:</p>'
        + notes.map(n => '<div class="tnote-item">'
          + '<div class="tnote-q"><span>سؤالك' + (n.lesson ? " في درس «" + esc(n.lesson) + "»" : "") + ':</span>' + md(n.message) + '</div>'
          + (n.reply ? '<div class="tnote-bot"><span>رد المعلم الآلي:</span>' + md(n.reply) + '</div>' : '')
          + '<div class="tnote-fix"><span>تصحيح المعلم:</span>' + md(n.correction) + '</div>' + reForm("correction", n.id) + '</div>').join("") : '')
      + '<div class="actions"><button class="btn tnote-ok" type="button">تمام، فهمت</button></div></div>';
    document.body.appendChild(box);
    box.addEventListener("submit", function(e){ e.preventDefault(); sendRe(e.target); });
    const ok = box.querySelector(".tnote-ok");
    ok.focus();
    ok.addEventListener("click", function(){
      // لو الطالب كتب رد ومداسش «ابعت ردك»، بيتبعت هنا عشان كلامه ميضيعش. ولو موصلش، المربع بيفضل مفتوح والغلط ظاهر تحت الرد
      const unsent = Array.from(box.querySelectorAll("form.tnote-re")).filter(f => f.querySelector("textarea").value.trim());
      ok.disabled = true;
      Promise.all(unsent.map(sendRe)).then(res => {
        ok.disabled = false;
        if (res.some(x => !x)) return;
        markSeen(notes.map(n => n.id), replies.map(r => r.id));
        box.remove();
      });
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
