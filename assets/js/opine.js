// خانتين اختياريين للطالب (طلب المعلم ٥ ديسمبر):
// ١) «رأيك في بيان؟» تحت نتيجة «اكتشف القاعدة» وكل مجموعة تدريب وكل بيت في مواطن الجمال. الرسالة بتروح لنفس مكان «قول ملاحظاتك»
//    (‏/api/feedback) ومعاها اتبعتت منين، وبتظهر للمعلم في صفحة الإحصائيات.
// ٢) «أخبر المعلم باسمك» تحت أول رد من المعلم الآلي. الاسم بيتحفظ على الجهاز وبيتبعت مع كل سؤال.
//    من ١٧ ديسمبر الطالب بيدخل بكود، فالمعلم بيعرف اسمه من الكود والخانتين دول مش بيظهروا (AUTH تحت).
// الاسم واحد للاتنين: اللي يكتبه في خانة منهم بيلاقيه مكتوب في التانية.
(function(){
  const KEY = "studentName:v1";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const api = p => (window.API_BASE || "https://arabic-lessons-nine.vercel.app/api") + p;
  const post = (p, body) => fetch(api(p), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  // الطالب داخل بكوده (auth.js): المعلم بيعرفه من الكود، فخانات «اسمك» و«أخبر المعلم باسمك» مش بتظهر
  const AUTH = () => !!window.BAYAN_AUTH;
  const PEN = `<svg class="bi" viewBox="0 0 24 24"><path d="M5 19l1-4.2L16.6 4.3a2 2 0 012.9 0l.2.2a2 2 0 010 2.9L9.2 18z"/><path class="d" d="M17.6 15.6l2.4 2.4-2.4 2.4-2.4-2.4z"/></svg>`;

  function getName(){ try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  // بيحفظ الاسم على الجهاز، ويحدّث أي خانة اسم مفتوحة في الصفحة
  function setName(n){
    n = String(n || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!n || n === getName()) return;
    try { localStorage.setItem(KEY, n); } catch (e) { return; }
    document.querySelectorAll("[data-opine-name]").forEach(i => { if (!i.value.trim()) i.value = n; });
    document.querySelectorAll(".tname:not(.edit)").forEach(el => { el.outerHTML = nameLine(); });
  }

  /* ---------- «رأيك في بيان؟» ---------- */
  // place: الرسالة اتبعتت منين، زي «اسم الفاعل · متوسط · … · ٨ من ١٠»
  function box(place){
    return `<form class="opine enter" data-place="${esc(place)}" novalidate>
      <div class="opine-head"><span class="ic" aria-hidden="true">${PEN}</span><div><b>ما رأيك في بيان؟</b><span>اختياري · يصل رأيك إلى المعلم مباشرة</span></div></div>
      <textarea rows="2" maxlength="2000" placeholder="ما الذي أعجبك؟ وما الذي يحتاج إلى تحسين؟" aria-label="رأيك في منصة بيان"></textarea>
      <div class="opine-row">${AUTH() ? "" : `<input type="text" maxlength="80" autocomplete="off" placeholder="اسمك (اختياري)" aria-label="اسمك (اختياري)" data-opine-name value="${esc(getName())}">`}<button class="btn" type="submit">${g("أرسل", "أرسلي")}</button></div>
      <div class="opine-st" role="status" aria-live="polite"></div>
    </form>`;
  }
  document.addEventListener("submit", e => {
    const form = e.target.closest && e.target.closest("form.opine");
    if (!form) return;
    e.preventDefault();
    const msg = form.querySelector("textarea"), nameIn = form.querySelector("input"), btn = form.querySelector("button"), st = form.querySelector(".opine-st");
    const text = msg.value.trim(), name = nameIn ? nameIn.value.trim() : "";
    if (!text) { st.textContent = g("اكتب رأيك أولًا.", "اكتبي رأيك أولًا."); st.className = "opine-st bad"; msg.focus(); return; }
    btn.disabled = true; st.textContent = "جارٍ الإرسال…"; st.className = "opine-st";
    post("/feedback", { device: window.deviceId, name, message: text, place: form.dataset.place })
      .then(r => r.json().catch(() => ({})).then(j => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok || !j.ok) throw new Error(j && j.error || "");
        if (name) setName(name);
        // المعلم يقدر يرد من صفحة الإحصائيات، والرد بيظهر على نفس الجهاز (track.js)
        const hint = AUTH() ? " وإن ردّ عليك، فسيظهر لك ردّه عند فتح المنصة." : window.deviceId && window.deviceId !== "anon" ? " وإن ردّ عليك، فسيظهر لك ردّه عند فتح المنصة من هذا الجهاز." : "";
        form.outerHTML = `<div class="opine sent" role="status"><span class="ic" aria-hidden="true">✓</span><span>وصل رأيك إلى المعلم، شكرًا لك!${hint}</span></div>`;
      })
      .catch(err => {
        st.textContent = (err && /[؀-ۿ]/.test(err.message) && err.message) || g("تعذّر الإرسال الآن، حاول مرة أخرى بعد قليل.", "تعذّر الإرسال الآن، حاولي مرة أخرى بعد قليل.");
        st.className = "opine-st bad"; btn.disabled = false;
      });
  });

  /* ---------- «أخبر المعلم باسمك» تحت رد المعلم الآلي ---------- */
  function nameLine(edit){
    const n = getName();
    if (n && !edit) return `<div class="tname saved"><span>سيعرف المعلم أن أسئلتك منك يا <b>${esc(n)}</b></span><button type="button" class="tname-edit" data-tname="edit">تغيير</button></div>`;
    return `<div class="tname${edit ? " edit" : ""}"><label>${g("أخبر المعلم باسمك", "أخبري المعلم باسمك")} <span>(اختياري)</span></label>
      <div class="tname-row"><input type="text" maxlength="80" autocomplete="off" placeholder="${g("اكتب اسمك", "اكتبي اسمك")}" aria-label="اسمك" value="${esc(n)}"><button type="button" class="btn ghost" data-tname="save">حفظ</button></div></div>`;
  }
  // بتتنادى بعد ما رد المعلم الآلي يوصل: بتحط السطر تحت الرسايل مرة واحدة في كل شات
  function afterReply(log){
    if (AUTH() || !log || log.parentElement.querySelector(".tname")) return;
    log.insertAdjacentHTML("afterend", nameLine());
  }
  function saveFrom(line){
    const input = line.querySelector("input"), n = input.value.trim();
    if (!n) { input.focus(); return; }
    line.classList.remove("edit");
    if (n === getName()) { line.outerHTML = nameLine(); return; }
    setName(n);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-tname]");
    if (!b) return;
    const line = b.closest(".tname");
    if (b.dataset.tname === "save") return saveFrom(line);
    line.outerHTML = nameLine(true);
    const fresh = document.querySelector(".tname.edit input");
    if (fresh) { fresh.focus(); fresh.select(); }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.closest || !e.target.closest(".tname input")) return;
    e.preventDefault(); saveFrom(e.target.closest(".tname"));
  });

  window.Opine = { box, afterReply, name: getName, setName };
})();
