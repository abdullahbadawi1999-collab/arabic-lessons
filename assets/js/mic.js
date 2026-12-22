// زرار المايكروفون في خانة سؤال المعلم الآلي (طلب المعلم ٢٢ ديسمبر): الطالب يتكلم، وكلامه يتكتب في الخانة، ويراجعه ويبعته بنفسه.
// التحويل بيعمله المتصفح نفسه (Web Speech API، عربي مصري): مجاني، والصوت مبيوصلش لسيرفر بيان ولا بيتحفظ عندنا
// (المتصفح بيبعته لخدمة التحويل بتاعته: جوجل في Chrome وأبل في Safari).
// المتصفح اللي مبيدعمش التحويل (زي Firefox) الزرار مبيظهرش فيه خالص.
// بيتحمّل قبل engine.js وjamal.js وguidance.js والرئيسية وchats.html، وكل واحد فيهم بيحط BayanMic.button() جنب خانة السؤال.
(function(){
  "use strict";
  const Rec = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  const G = (m, f) => (window.g ? window.g(m, f) : m);
  const LABEL = "السؤال بالصوت";
  const button = () => (Rec() ? `<button class="mic" type="button" aria-pressed="false" aria-label="${LABEL}" title="${LABEL}"><svg class="bi" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3z"/><path d="M5.8 10.8a6.2 6.2 0 0012.4 0"/><path d="M12 17v1.6"/><path class="d" d="M12 18.2l1.7 1.7-1.7 1.7-1.7-1.7z"/></svg></button>` : "");

  const DENIED = () => G("المتصفح يمنع استخدام الميكروفون. اسمح به لهذا الموقع من إعدادات المتصفح، ثم حاول مرة أخرى.", "المتصفح يمنع استخدام الميكروفون. اسمحي به لهذا الموقع من إعدادات المتصفح، ثم حاولي مرة أخرى.");
  const UNAVAILABLE = () => G("تحويل الصوت إلى كتابة غير متاح في هذا المتصفح. افتح المنصة من Chrome أو Safari، أو اكتب سؤالك.", "تحويل الصوت إلى كتابة غير متاح في هذا المتصفح. افتحي المنصة من Chrome أو Safari، أو اكتبي سؤالك.");
  const SILENT = () => G("لم أسمع شيئًا. اضغط على الميكروفون وتكلّم مرة أخرى.", "لم أسمع شيئًا. اضغطي على الميكروفون وتكلّمي مرة أخرى.");
  const ERR = {
    "not-allowed": DENIED,
    "audio-capture": () => "لا يوجد ميكروفون يعمل على هذا الجهاز.",
    "network": () => G("تعذّر تحويل الصوت إلى كتابة. تأكد من اتصالك بالإنترنت، أو اكتب سؤالك.", "تعذّر تحويل الصوت إلى كتابة. تأكدي من اتصالك بالإنترنت، أو اكتبي سؤالك."),
    "service-not-allowed": UNAVAILABLE,
    "language-not-supported": UNAVAILABLE,
    "no-speech": SILENT,
    "aborted": () => "",
  };

  // السطر الصغير تحت الخانة: بيسمع، أو راجع سؤالك، أو المشكلة إيه
  function note(input, text, bad){
    const row = input.closest(".tutor-row");
    if (!row) return;
    let p = row.nextElementSibling;
    if (!p || !p.classList.contains("mic-note")) {
      if (!text) return;
      row.insertAdjacentHTML("afterend", `<p class="mic-note" role="status"></p>`);
      p = row.nextElementSibling;
    }
    p.textContent = text;
    p.classList.toggle("bad", !!bad);
  }

  let cur = null; // التسجيل الشغال دلوقتي (واحد بس في الصفحة)
  function finish(c, text, bad){
    if (cur !== c) return;
    cur = null;
    c.btn.classList.remove("on");
    c.btn.setAttribute("aria-pressed", "false");
    note(c.input, text, bad);
  }
  // إلغاء: أي كلام يوصل بعد كده مبيتكتبش (الطالب بعت السؤال، أو كتب بإيده، أو ساب الصفحة)
  function cancel(){
    const c = cur;
    if (!c) return;
    finish(c, "");
    try { c.rec.abort(); } catch (e) {}
  }
  // الطالب خلص كلام: نستنى آخر كلمة تتكتب
  function stop(){
    const c = cur;
    try { c.rec.stop(); } catch (e) {}
    setTimeout(() => finish(c, c.got ? review() : ""), 3000);
  }
  const review = () => G("راجع سؤالك ثم أرسله، أو اضغط على الميكروفون لتكمل كلامك.", "راجعي سؤالك ثم أرسليه، أو اضغطي على الميكروفون لتكملي كلامك.");

  function start(btn){
    cancel();
    const input = btn.closest(".tutor-row").querySelector(".tutor-input"), R = Rec();
    if (!R) return note(input, UNAVAILABLE(), true);
    const rec = new R(), base = input.value.trim(), max = input.maxLength > 0 ? input.maxLength : 600; // ٦٠٠: حد السؤال في api/ask.mjs
    const c = cur = { rec, btn, input, got: false };
    // جملة ورا جملة مش تسجيل مفتوح: المفتوح بيكرر الكلام على موبايلات أندرويد. لو سكت وعايز يزوّد، يضغط تاني والكلام بيكمّل على المكتوب
    rec.lang = "ar-EG"; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    btn.classList.add("on");
    btn.setAttribute("aria-pressed", "true");
    note(input, "جارٍ تشغيل الميكروفون…");
    rec.onstart = () => { if (cur === c) note(input, G("أسمعك الآن، تكلّم. اضغط على الميكروفون عندما تنتهي.", "أسمعكِ الآن، تكلّمي. اضغطي على الميكروفون عندما تنتهين.")); };
    rec.onresult = e => {
      if (cur !== c) return;
      if (!input.isConnected) return cancel();
      let said = "";
      Array.from(e.results).forEach(r => {
        const t = r[0].transcript.trim();
        if (t) said = t.startsWith(said) ? t : said + " " + t;
      });
      if (!said) return;
      c.got = true;
      input.value = (base ? base + " " : "") + said;
      if (input.value.length > max) input.value = input.value.slice(0, max);
      input.scrollTop = input.scrollHeight;
    };
    rec.onerror = e => {
      if (c.got) return finish(c, review());
      finish(c, (ERR[e.error] || UNAVAILABLE)(), e.error !== "aborted");
    };
    rec.onend = () => (c.got ? finish(c, review()) : finish(c, SILENT(), true));
    try { rec.start(); } catch (e) { finish(c, UNAVAILABLE(), true); }
  }

  document.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    if (btn.classList.contains("mic")) return cur && cur.btn === btn ? stop() : start(btn);
    // «أرسل» أو أي زرار تاني في نفس الصندوق
    const input = btn.closest(".tutor-chat")?.querySelector(".tutor-input");
    if (!input) return;
    if (cur && cur.input === input) cancel();
    note(input, "");
  }, true);
  const typed = e => {
    if (!e.target.classList?.contains("tutor-input")) return;
    if (cur && cur.input === e.target) cancel();
    note(e.target, "");
  };
  document.addEventListener("input", typed);
  document.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) typed(e); }, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancel(); });
  window.addEventListener("pagehide", cancel);

  window.BayanMic = { button };
})();
