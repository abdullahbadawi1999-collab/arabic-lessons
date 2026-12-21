// الدخول بالكود (طلب المعلم ١٧ ديسمبر). الملف ده بيتحمّل أول حاجة في index.html وlesson.html:
// - على رابط GitHub القديم: بيحوّل للمنصة على Vercel (صفحة الدخول).
// - على Vercel: بيسأل /api/auth?op=me «الطالب ده لسه مسموح له؟». لو اتوقف بتظهر شاشة «حسابك متوقف»، ولو جهازه اتمسح
//   أو الكود اتغيّر بيرجع لصفحة الدخول. ولو تمام: window.student فيه اسمه وفصله، وفي آخر الرئيسية «مش انت؟ اخرج».
// - BayanSync: تقدّم الطالب في الدروس بيتحفظ على السيرفر كمان (/api/progress)، عشان يلاقيه على جهازه التاني.
(function(){
  "use strict";
  // ولد ولا بنت (طلب المعلم ٢٠ ديسمبر: البنت بتتكلّم بالمؤنث). بييجي من /api/auth (fem)، ومتخزّن على الجهاز عشان الصفحة تتكتب صح من أول لحظة.
  // g("مذكر", "مؤنث") للكلام اللي بيتكتب بالجافاسكريبت، وفي الـ HTML: data-f (النص) وdata-fph (الـ placeholder) بنسخة البنات.
  const GKEY = "bayan:g";
  let cachedG = null;
  try { cachedG = localStorage.getItem(GKEY); } catch (e) {}
  window.bayanFem = cachedG === "f";
  window.g = (m, f) => (window.bayanFem ? f : m);
  function applyG(root){
    if (!window.bayanFem) return;
    (root || document).querySelectorAll("[data-f]").forEach(el => { el.textContent = el.dataset.f; });
    (root || document).querySelectorAll("[data-fph]").forEach(el => { el.placeholder = el.dataset.fph; });
  }
  window.bayanApplyG = applyG;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => applyG()); else applyG();

  const HOME = "https://arabic-lessons-nine.vercel.app";
  if (/github\.io$/.test(location.hostname)) {
    const lesson = /lesson\.html$/.test(location.pathname) ? "/lesson.html" + location.search : "";
    location.replace(HOME + (lesson ? "/login.html?next=" + encodeURIComponent(lesson) : "/"));
    return;
  }
  // الطالب داخل بكود: خانات «اسمك» بتستخبى (opine.js والرئيسية)، والاسم بيتاخد من الكود
  window.BAYAN_AUTH = location.protocol !== "file:";
  if (!window.BAYAN_AUTH) return;

  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const post = (path, body, keepalive) => fetch("/api/" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}), keepalive: !!keepalive });
  const ready = fn => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  const here = () => location.pathname + location.search;

  function blocked(){
    ready(() => {
      const g = document.createElement("div");
      g.className = "gate";
      g.setAttribute("role", "alertdialog");
      g.innerHTML = '<div class="card"><h2 class="title">حسابك موقوف</h2><p class="body">لا يمكنك متابعة استخدام المنصة الآن. ' + window.g("تواصل مع معلمك.", "تواصلي مع معلمك.") + '</p></div>';
      document.body.appendChild(g);
      document.getElementById("app")?.setAttribute("inert", "");
    });
  }
  function footer(st){
    ready(() => {
      const sig = document.querySelector("footer.sig");
      if (!sig || document.querySelector(".who")) return;
      sig.insertAdjacentHTML("beforebegin", `<p class="who">${st.fem ? "مسجَّلة" : "مسجَّل"} باسم <b>${esc(st.name)}</b> · ${esc(st.cls)} · ${st.hasPass && !/account\.html$/.test(location.pathname) ? `<a href="account.html">تغيير كلمة المرور</a> · ` : ""}<button type="button" class="who-out">${st.fem ? "لستِ أنتِ؟ سجّلي الخروج" : "لستَ أنت؟ سجّل الخروج"}</button></p>`);
      document.querySelector(".who-out").addEventListener("click", () => {
        post("auth?op=logout").catch(() => {}).finally(() => location.replace("/login.html"));
      });
    });
  }

  window.bayanMe = post("auth?op=me")
    .then(r => r.json().catch(() => ({})).then(j => ({ status: r.status, j })))
    .then(({ status, j }) => {
      if (status === 200 && j.ok) {
        const fem = !!j.fem;
        window.student = { name: j.name, cls: j.cls, fem, username: j.username || "", hasPass: !!j.hasPass, passDefault: !!j.passDefault };
        let stored = false;
        try { localStorage.setItem(GKEY, fem ? "f" : "m"); stored = localStorage.getItem(GKEY) === (fem ? "f" : "m"); } catch (e) {}
        if (fem !== window.bayanFem) {
          // الصفحة اتكتبت بالنوع الغلط (أول مرة على الجهاز ده بعد التعديل): تتحمّل تاني مرة واحدة بس
          let again = true;
          try { again = sessionStorage.getItem("bayan:g-reload") === "1"; sessionStorage.setItem("bayan:g-reload", "1"); } catch (e) {}
          if (stored && !again) { location.reload(); return null; }
          window.bayanFem = fem; applyG();
        }
        try { if (j.device) localStorage.setItem("device:v1", j.device); } catch (e) {}
        footer(window.student);
        document.dispatchEvent(new CustomEvent("bayan:me", { detail: window.student }));
        return window.student;
      }
      if (j.why === "blocked") { blocked(); return null; }
      if (status === 401) location.replace("/login.html" + (here() !== "/" ? "?next=" + encodeURIComponent(here()) : ""));
      return null; // مشكلة في السيرفر: الصفحة بتكمّل عادي
    })
    .catch(() => null);

  /* ---------- التقدّم على السيرفر ---------- */
  const KEY = id => "lesson:" + id + ":v1";
  const readLocal = id => { try { return JSON.parse(localStorage.getItem(KEY(id)) || "null"); } catch (e) { return null; } };
  const pending = {};
  let timer = null;
  function flush(keepalive){
    clearTimeout(timer); timer = null;
    for (const id of Object.keys(pending)) {
      const data = pending[id]; delete pending[id];
      post("progress", { op: "set", lesson: id, data }, keepalive).catch(function(){});
    }
  }
  window.BayanSync = {
    // قبل ما الدرس يبدأ: لو نسخة السيرفر أحدث من اللي على الجهاز بتتحط مكانها، ولو اللي على الجهاز أحدث بيتبعت. مش بيستنى أكتر من ٢٫٥ ثانية
    pull(id){
      const work = post("progress", { op: "get", lesson: id }).then(r => (r.ok ? r.json() : null)).then(j => {
        // تقدّم قديم من قبل الأكواد ملوش وقت (t)، فبيتحسب ١: بيتبعت للسيرفر لو مفيش هناك حاجة، ومبيغلبش أي حفظ جديد
        const local = readLocal(id), server = j && j.data;
        const lt = local ? local.t || 1 : 0, st = server ? server.t || 1 : 0;
        if (st > lt) { try { localStorage.setItem(KEY(id), JSON.stringify(server)); } catch (e) {} }
        else if (lt > st) { pending[id] = local; flush(); }
      }).catch(function(){});
      return Promise.race([work, new Promise(r => setTimeout(r, 2500))]);
    },
    // بعد كل حفظ على الجهاز: بيتبعت بعد ثانيتين من آخر تغيير
    push(id, data){
      pending[id] = data;
      clearTimeout(timer); timer = setTimeout(flush, 2000);
    },
  };
  addEventListener("pagehide", () => flush(true));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(true); });
})();
