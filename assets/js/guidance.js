// «النماذج الاسترشادية» (البند ١١، طلب المعلم ١٨ ديسمبر). الكلام اللي الطالب بيشوفه فصحى، وملاحظات المعلم الآلي بالمصري.
// الصفحات (بالـ hash): القايمة (#)، والنموذج (#m=٣ بأرقام عادية) وده بيعرض حسب حالته:
//   new → شاشة التنبيه («ابدأ الامتحان» / «ليس الآن») · started → الامتحان بالعدّاد · grading → «جارٍ التصحيح» · graded → التصحيح · failed → «أعد محاولة التصحيح»
// الوقت: السيرفر هو اللي بيحسبه من نبضات الصفحة (كل ١٥ ثانية وهي ظاهرة)، فلما الطالب يقفل الصفحة الوقت بيقف (api/guidance.mjs).
// الإجابات بتتحفظ على السيرفر بعد كل تعديل بثانيتين، ونسخة على الجهاز لحد ما الحفظ ينجح (لو النت قطع).
(function(){
  "use strict";
  const API = (window.API_BASE || "/api") + "/guidance";
  const app = document.getElementById("app");
  const T = window.BayanTutor;
  const AR = "٠١٢٣٤٥٦٧٨٩";
  const ar = n => String(n).replace(/\d/g, d => AR[d]);
  // البنت بتتكلّم بالمؤنث (طلب المعلم ٢٠ ديسمبر): gg("مذكر", "مؤنث")، والنوع من auth.js
  const gg = (m, f) => (window.bayanFem ? f : m);
  const num = n => ar(Math.round(n * 100) / 100).replace(".", "٫");
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // نص السؤال والقطعة والأبيات: <u>…</u> في guidance.json = «ما تحته خط» (طلب المعلم ٢٨ ديسمبر)، وللمعلم الآلي بتتكتب بالكلام
  const stem = s => esc(s).replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, "<u>$1</u>").replace(/\n/g, "<br>");
  const stemText = s => String(s ?? "").replace(/<u>(.*?)<\/u>/g, "$1 (تحتها خط)");
  const SEC = { essay: "التعبير", reading: "القراءة", nusus: "النصوص", nahw: "النحو", khatt: "الخط والإملاء" };
  const marksWord = m => (m === 0.5 ? "نصف درجة" : m === 1 ? "درجة واحدة" : m === 2 ? "درجتان" : num(m) + " درجات");
  const minutesWord = m => (m === 1 ? "دقيقة واحدة" : m === 2 ? "دقيقتان" : ar(m) + (m >= 3 && m <= 10 ? " دقائق" : " دقيقة"));
  // عدد الكلمات بالعربي الصح: كلمة واحدة، كلمتان، ٣ كلمات، ١١ كلمة، ٩٫٢٥ كلمة
  const wordsWord = n => (n === 1 ? "كلمة واحدة" : n === 2 ? "كلمتين" : Number.isInteger(n) && n >= 3 && n <= 10 ? ar(n) + " كلمات" : num(n) + " كلمة");
  const clip = (s, n) => String(s ?? "").slice(0, n);

  let G = null, cur = null, beatTimer = null, tickTimer = null, saveTimer = null, pollTimer = null;

  async function api(op, body){
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, ...(body || {}) }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || gg("تعذّر الاتصال. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.", "تعذّر الاتصال. تأكدي من اتصالك بالإنترنت وحاولي مرة أخرى.")); e.status = r.status; e.data = d; throw e; }
    return d;
  }
  const topbar = (back, title, extra) => `<div class="top">
      ${back === "home" ? `<a class="icon-btn" href="./">→ الرئيسية</a>` : `<a class="icon-btn" href="#">→ النماذج</a>`}
      <div class="name">${esc(title)}</div>${extra || ""}
    </div>`;
  function render(html){ app.innerHTML = html; window.scrollTo({ top: 0 }); }
  const fail = (msg, back) => render(`${topbar(back || "list", "امتحانات النماذج الاسترشادية")}<div class="card enter" style="margin-top:14px"><p class="body">${esc(msg)}</p><div class="actions"><button class="btn" type="button" onclick="location.reload()">${gg("حاول مرة أخرى", "حاولي مرة أخرى")}</button></div></div>`);

  const modelData = n => G.models.find(m => m.n === n);
  const questionsOf = m => m.sections.flatMap(s => s.blocks.filter(b => b.k === "q").map(b => ({ ...b, section: s.id })));
  // السؤال الملغي (cancelled): مبيتحلش ودرجته كاملة، ونصه بيقول كده. الإملاء ملغي في النماذج من ١٣ لـ ١٧ (قرار المعلم ٢٨ ديسمبر)
  const hasDictation = m => questionsOf(m).some(q => q.type === "dictation" && !q.cancelled);
  // نص القطعة/الأبيات اللي قبل السؤال في نفس القسم (للمعلم الآلي في مناقشة التصحيح)
  function passageOf(m, n){
    for (const s of m.sections) {
      const i = s.blocks.findIndex(b => b.k === "q" && b.n === n);
      if (i < 0) continue;
      return s.blocks.slice(0, i).filter(b => b.k !== "q").map(b => stemText(b.t)).join("\n");
    }
    return "";
  }

  /* ---------- القايمة ---------- */
  function statusLine(x, limit){
    if (!x.ready) return { t: "سيُتاح قريبًا", c: "" };
    if (x.status === "new") return { t: gg("لم تبدأه بعد", "لم تبدئيه بعد"), c: "" };
    if (x.status === "started") {
      const left = Math.ceil((limit - x.usedSeconds) / 60);
      return { t: left > 0 ? `بدأته · بقي ${minutesWord(left)}` : "بدأته · انتهى الوقت المحدد", c: "g-st-run" };
    }
    if (x.status === "grading") return { t: "جارٍ التصحيح", c: "g-st-run" };
    if (x.status === "failed") return { t: "لم يكتمل التصحيح", c: "g-st-bad" };
    return { t: `درجتك ${num(x.score)} من ${ar(40)}`, c: "g-st-done" };
  }
  async function list(){
    stopExam();
    render(`${topbar("home", "امتحانات النماذج الاسترشادية")}<div id="glist"><p class="note">جارٍ تحميل النماذج…</p></div><footer class="sig">بيان · تعليم ذاتيّ</footer>`);
    let d;
    try { d = await api("list"); } catch (e) { return fail(e.message, "home"); }
    document.getElementById("glist").innerHTML = `
      <div class="hero enter"><div class="unit">الصف الثالث الإعدادي · الفصل الدراسي الأول</div><h1>امتحانات النماذج الاسترشادية</h1></div>
      <p class="note g-intro">سبعة عشر نموذجًا استرشاديًا في اللغة العربية. ${gg("تحلّ كل نموذج مرة واحدة في ساعتين ونصف، ثم يصحّحه المعلم الآلي ويبيّن لك أخطاءك، ويبقى التصحيح محفوظًا هنا ترجع إليه متى شئت.", "تحلّين كل نموذج مرة واحدة في ساعتين ونصف، ثم يصحّحه المعلم الآلي ويبيّن لكِ أخطاءكِ، ويبقى التصحيح محفوظًا هنا ترجعين إليه متى شئتِ.")}</p>
      <a class="btn ghost g-pdf" href="guidance/guidance-models.pdf" download="النماذج الاسترشادية - بيان.pdf">${gg("نزّل النماذج (PDF)", "نزّلي النماذج (PDF)")}<small>${gg("الأسئلة فقط، لتحلّها على الورق إن أردت", "الأسئلة فقط، لتحلّيها على الورق إن أردتِ")}</small></a>
      ${d.models.map((x, i) => {
        const st = statusLine(x, d.limitSeconds);
        return `<a class="grp enter g-item g-s-${x.status} ${x.ready ? "" : "g-off"}" ${x.ready ? `href="#m=${x.n}"` : `aria-disabled="true"`}>
          <span class="lv"></span>
          <span class="tx"><b>${esc(x.title)}</b><span class="${st.c}">${esc(st.t)}</span></span>
          <span class="sc">${x.status === "graded" ? `${num(x.score)}<em>من ${ar(40)}</em>` : ar(i + 1)}</span>
        </a>`;
      }).join("")}`;
  }

  /* ---------- شاشة التنبيه ---------- */
  function warning(n){
    const m = modelData(n);
    render(`${topbar("list", m.title)}
      <div class="card enter g-warn">
        <span class="chip">${gg("قبل أن تبدأ", "قبل أن تبدئي")}</span>
        <h2 class="title">${esc(m.title)}</h2>
        <ul>
          <li>${gg("استعدّ جيدًا، ولا تبدأ الامتحان إلا وأنت مستعد له.", "استعدّي جيدًا، ولا تبدئي الامتحان إلا وأنتِ مستعدة له.")}</li>
          <li>مدة الامتحان <b>ساعتان ونصف</b>${hasDictation(m) ? "، منها عشرون دقيقة للإملاء" : ""}، وسيظهر لك عدّاد بالوقت المتبقي.</li>
          <li><b>هذه فرصة واحدة:</b> ${gg("لن تستطيع", "لن تستطيعي")} حلّ هذا النموذج مرة أخرى، ولن يصحّحه المعلم الآلي مرة ثانية.</li>
          <li>${gg("إذا خرجت من الصفحة قبل التسليم يتوقف الوقت، وتُحفظ إجاباتك، وتكمل من حيث توقفت.", "إذا خرجتِ من الصفحة قبل التسليم يتوقف الوقت، وتُحفظ إجاباتكِ، وتكملين من حيث توقفتِ.")}</li>
          <li><b>${gg("بعد التسليم لن تستطيع الرجوع إلى الامتحان.", "بعد التسليم لن تستطيعي الرجوع إلى الامتحان.")}</b></li>
          <li>${hasDictation(m) ? `سؤال الإملاء تسجيل صوتي، ${gg("فاستعدّ", "فاستعدّي")} بسماعة أو مكان هادئ.` : "سؤال الإملاء مُلغى في هذا النموذج، ودرجته محسوبة كاملة."}</li>
          <li>يُفضَّل ${gg("أن تجيب", "أن تجيبي")} عن الامتحان على <b>جهاز حاسوب</b> لا على الهاتف، فالكتابة عليه أسهل والأسئلة أوضح.</li>
        </ul>
        <div class="actions"><button class="btn" type="button" id="gstart">${gg("ابدأ الامتحان", "ابدئي الامتحان")}</button><a class="btn ghost" href="#">ليس الآن</a></div>
        <p class="note" id="gwarn-msg" role="status"></p>
      </div>`);
    document.getElementById("gstart").addEventListener("click", async e => {
      e.target.disabled = true;
      try { const d = await api("start", { m: n }); show(n, d); }
      catch (err) { e.target.disabled = false; document.getElementById("gwarn-msg").textContent = err.message; }
    });
  }

  /* ---------- الامتحان ---------- */
  const LKEY = n => "guidance:m" + n + ":v1";
  const readLocal = n => { try { return JSON.parse(localStorage.getItem(LKEY(n)) || "null"); } catch (e) { return null; } };
  const writeLocal = () => { try { localStorage.setItem(LKEY(cur.n), JSON.stringify({ t: Date.now(), dirty: true, answers: cur.answers })); } catch (e) {} };
  const clearLocal = n => { try { localStorage.removeItem(LKEY(n)); } catch (e) {} };

  function blockHTML(b){
    if (b.k === "verse") {
      const [a, c] = b.t.split("✦").map(s => s.trim());
      return `<div class="g-verse">${c ? `<span>${stem(a)}</span><span>${stem(c)}</span>` : `<span>${stem(a)}</span>`}</div>`;
    }
    if (b.k === "text") return b.t.length > 140 ? `<div class="card g-passage"><div class="ptext">${stem(b.t)}</div></div>` : `<p class="g-tx">${stem(b.t)}</p>`;
    return "";
  }
  /* القطعة قدام الطالب طول ما بيحل أسئلتها (طلب المعلم ١٩ ديسمبر).
     كل قسم بيتقسم لوحدات: النصوص اللي قبل مجموعة أسئلة + الأسئلة دي. في القراءة والنصوص والنحو، لو الوحدة فيها قطعة أو أبيات،
     القطعة بتتحط في لوحة ثابتة: على الحاسوب جنب الأسئلة، وعلى الموبايل فوقها (وتتصغّر بزرار). اللوحة بتمشي مع أسئلتها بس. */
  const PINNED = new Set(["reading", "nusus", "nahw"]);
  // في النحو القطعة بتظهر عند الأسئلة اللي عليها بس، والأسئلة المستقلة (اللي ليها جملتها) من غيرها.
  // اتحددت بقراءة أسئلة النحو في كل نموذج (١٩ ديسمبر، والنماذج من ١٣ لـ ١٧ يوم ٢٨): السؤال على القطعة لو بيطلب منها أو بيسأل عن كلمة أو جملة منها.
  // أسئلة القطعة دايمًا الأول (النماذج ٥ و١١ و١٣ اترتبت كده في scripts/guidance-build.mjs).
  const NAHW_ON_TEXT = {
    1: [19, 20, 21, 22], 2: [19, 20], 3: [19, 20, 21, 22, 23], 4: [19, 20, 21], 5: [19, 20, 21, 22], 6: [19, 20, 21, 22],
    7: [19, 20, 21, 22, 23, 24], 8: [19, 20, 21, 22], 9: [19, 20], 10: [19, 20, 21, 22], 11: [19, 20, 21, 22], 12: [19, 20, 21, 22, 23],
    13: [19, 20, 21, 22], 14: [19, 20, 21, 22], 15: [19, 20, 21], 16: [19, 20, 21, 22], 17: [19, 20, 21, 22],
  };
  // أسئلة الوحدة متقسمة مجموعات متتالية: اللي على القطعة (pin) واللي مستقلة. السطر القصير بيروح مع السؤال اللي بعده.
  function runsOf(m, s, qs){
    if (s.id !== "nahw" || !NAHW_ON_TEXT[m.n]) return [{ pin: true, items: qs }];
    const on = new Set(NAHW_ON_TEXT[m.n]), runs = [];
    let pending = [];
    for (const b of qs) {
      if (b.k !== "q") { pending.push(b); continue; }
      const pin = on.has(b.n), last = runs[runs.length - 1];
      if (last && last.pin === pin) last.items.push(...pending, b); else runs.push({ pin, items: [...pending, b] });
      pending = [];
    }
    if (pending.length) runs[runs.length - 1].items.push(...pending);
    return runs;
  }
  const hasText = pre => pre.some(b => b.k === "verse" || b.t.length > 140);
  function unitsOf(s){
    const out = [];
    let u = null;
    for (const b of s.blocks) {
      if (!u || (b.k !== "q" && u.qs.length)) { u = { pre: [], qs: [] }; out.push(u); }
      (b.k === "q" ? u.qs : u.pre).push(b);
    }
    // سطر قصير بين أسئلة نفس القطعة (زي «أجب عن الأسئلة التالية») مبيفصلش الأسئلة عن قطعتها
    return out.reduce((acc, x) => {
      const prev = acc[acc.length - 1];
      if (prev && hasText(prev.pre) && !hasText(x.pre)) prev.qs.push(...x.pre, ...x.qs); else acc.push(x);
      return acc;
    }, []);
  }
  function paneHTML(pre){
    const title = pre[0].k === "text" && pre[0].t.length <= 140 ? pre[0] : null;
    const body = (title ? pre.slice(1) : pre).map(b => b.k === "verse" ? blockHTML(b) : b.t.length > 140 ? `<div class="ptext">${stem(b.t)}</div>` : `<p class="g-tx">${stem(b.t)}</p>`).join("");
    return `<aside class="card g-pane"><div class="g-pane-head"><b>${esc(title ? title.t : "النص")}</b><button class="g-pane-tog" type="button" aria-expanded="true">إخفاء النص</button></div><div class="g-pane-body">${body}</div></aside>`;
  }
  function sectionHTML(m, s, qHTML){
    const items = list => list.map(b => b.k === "q" ? qHTML(b) : blockHTML(b)).join("");
    return unitsOf(s).map(u => {
      if (!(PINNED.has(s.id) && u.qs.some(b => b.k === "q") && hasText(u.pre))) return u.pre.map(blockHTML).join("") + items(u.qs);
      const runs = runsOf(m, s, u.qs);
      return (runs[0].pin ? "" : u.pre.map(blockHTML).join("")) +
        runs.map(r => r.pin ? `<div class="g-unit">${paneHTML(u.pre)}<div class="g-qs">${items(r.items)}</div></div>` : items(r.items)).join("");
    }).join("");
  }
  // ارتفاع الشريط اللي فوق (فيه العدّاد)، عشان اللوحة تقف تحته بالظبط
  function paneTop(){ const tb = app.querySelector(".top"); if (tb) app.style.setProperty("--g-top", Math.ceil(tb.getBoundingClientRect().height) + "px"); }
  window.addEventListener("resize", paneTop);
  app.addEventListener("click", e => {
    const t = e.target.closest(".g-pane-tog");
    if (!t) return;
    const shut = t.closest(".g-pane").classList.toggle("shut");
    t.textContent = shut ? "إظهار النص" : "إخفاء النص";
    t.setAttribute("aria-expanded", String(!shut));
  });

  function qHead(q){
    return `<div class="stem"><span class="xlabel">(${ar(q.n)})</span> ${stem(q.prompt)} <span class="g-marks">${marksWord(q.marks)}</span></div>`;
  }
  function qInput(q, a){
    if (q.cancelled) return "";
    if (q.type === "mcq") return `<div class="opts">${q.options.map(o => `<button type="button" class="opt ${a === o.l ? "sel" : ""}" data-q="${q.n}" data-l="${o.l}" aria-pressed="${a === o.l}"><span class="n">${esc(o.l)}</span><span class="t">${esc(o.t)}</span></button>`).join("")}</div>`;
    if (q.type === "handwriting") return `<p class="note g-hw">${gg("اكتب", "اكتبي")} ما سبق على ورقة بخط ${q.n === 25 ? "النسخ" : "الرقعة"} ${gg("لتتدرب عليه", "لتتدربي عليه")}. سؤال الخط يأخذ الدرجة كاملة.</p>`;
    if (q.type === "dictation") return `<p class="note">${gg("استمع إلى التسجيل، ثم اكتب ما يُملى عليك. يمكنك تشغيله وإيقافه وإعادته كما تشاء.", "استمعي إلى التسجيل، ثم اكتبي ما يُملى عليكِ. يمكنكِ تشغيله وإيقافه وإعادته كما تشائين.")}</p>
      <audio class="g-audio" controls preload="none" src="${API}?op=audio&m=${cur.n}"></audio>
      <textarea class="xinput" data-q="${q.n}" rows="7" placeholder="${gg("اكتب ما يُملى عليك هنا", "اكتبي ما يُملى عليكِ هنا")}">${esc(a || "")}</textarea>`;
    if (q.type === "essay") return `<p class="note">يُكتب التعبير للتدريب، ويأخذ الدرجة كاملة دائمًا، ولا يصحّحه المعلم الآلي.</p>
      <textarea class="xinput" data-q="${q.n}" rows="${q.n === 1 ? 6 : 14}" placeholder="${gg("اكتب موضوعك هنا", "اكتبي موضوعك هنا")}">${esc(a || "")}</textarea>`;
    return `<textarea class="xinput" data-q="${q.n}" rows="3" placeholder="${gg("اكتب إجابتك هنا", "اكتبي إجابتك هنا")}">${esc(a || "")}</textarea>`;
  }

  function exam(n, d){
    const m = modelData(n);
    stopExam();
    cur = { n, m, answers: d.answers || {}, base: d.usedSeconds || 0, baseAt: performance.now(), limit: d.limitSeconds || 9000, dirty: false, saving: false, again: false, warned: false };
    const local = readLocal(n);
    if (local && local.dirty && local.answers) { cur.answers = { ...cur.answers, ...local.answers }; cur.dirty = true; }
    render(`${topbar("list", m.title, `<span class="g-timer" id="gtimer" aria-live="off"></span>`)}
      <p class="note g-save" id="gsave" role="status"></p>
      <div class="g-over" id="gover" hidden>انتهى الوقت المحدد للامتحان. يمكنك إكمال إجاباتك ثم التسليم، وسيُذكر الوقت الزائد في التصحيح.</div>
      ${m.sections.map(s => `<section class="g-sec"><h2 class="g-h">${esc(s.title)}</h2>
        ${sectionHTML(m, s, b => `<div class="card g-q" id="q${b.n}">${qHead(b)}${qInput(b, cur.answers[b.n])}</div>`)}
      </section>`).join("")}
      <div class="card g-submit" id="gsubmit">
        <p class="body">${gg("عندما تنتهي من الإجابة عن الأسئلة، سلّم الامتحان ليصحّحه المعلم الآلي.", "عندما تنتهين من الإجابة عن الأسئلة، سلّمي الامتحان ليصحّحه المعلم الآلي.")}</p>
        <div class="actions"><button class="btn" type="button" data-act="ask-submit">${gg("سلّم الامتحان", "سلّمي الامتحان")}</button></div>
      </div>`);
    app.addEventListener("click", onExamClick);
    app.addEventListener("input", onExamInput);
    paneTop();
    tick(); tickTimer = setInterval(tick, 1000);
    beatTimer = setInterval(() => { if (document.visibilityState === "visible") save(); }, 15000);
    if (cur.dirty) save();
  }
  function stopExam(){
    clearInterval(tickTimer); clearInterval(beatTimer); clearTimeout(saveTimer); clearTimeout(pollTimer);
    app.removeEventListener("click", onExamClick);
    app.removeEventListener("input", onExamInput);
    if (cur && cur.dirty) flush();
    cur = null;
  }
  const usedNow = () => cur.base + Math.min((performance.now() - cur.baseAt) / 1000, 45);
  function clock(s){
    s = Math.max(0, Math.round(s));
    const h = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    return ar(h) + ":" + ar(String(mm).padStart(2, "0")) + ":" + ar(String(ss).padStart(2, "0"));
  }
  function tick(){
    const el = document.getElementById("gtimer");
    if (!cur || !el) return;
    const left = cur.limit - usedNow();
    if (left > 0) { el.textContent = "بقي " + clock(left); el.classList.toggle("low", left < 600); }
    else {
      el.textContent = "تجاوزت الوقت " + clock(-left); el.classList.add("over");
      if (!cur.warned) { cur.warned = true; document.getElementById("gover").hidden = false; }
    }
  }
  function saveState(t, bad){ const el = document.getElementById("gsave"); if (el) { el.textContent = t; el.classList.toggle("bad", !!bad); } }
  function changed(){
    cur.dirty = true; writeLocal(); saveState("جارٍ الحفظ…");
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 2000);
  }
  async function save(){
    if (!cur) return;
    if (cur.saving) { cur.again = true; return; }
    const c = cur, sending = c.dirty;
    c.saving = true; c.dirty = false;
    try {
      const d = await api("save", sending ? { m: c.n, answers: c.answers } : { m: c.n });
      c.base = d.usedSeconds; c.baseAt = performance.now();
      if (sending && !c.dirty) { clearLocal(c.n); saveState("حُفظت إجاباتك"); }
    } catch (e) {
      if (sending) c.dirty = true;
      if (e.status === 409 || e.status === 404) { c.saving = false; return route(); }
      saveState(gg("لم تُحفظ آخر إجاباتك بعد. تأكد من اتصالك بالإنترنت، وستُحفظ تلقائيًا.", "لم تُحفظ آخر إجاباتكِ بعد. تأكدي من اتصالك بالإنترنت، وستُحفظ تلقائيًا."), true);
    }
    c.saving = false;
    if (c.again && cur === c) { c.again = false; save(); }
  }
  // الصفحة بتتقفل أو بتستخبى: آخر إجابات بتتبعت حتى لو الصفحة اتقفلت (keepalive)
  function flush(){
    if (!cur || !cur.dirty) return;
    try { fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true, body: JSON.stringify({ op: "save", m: cur.n, answers: cur.answers }) }); } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => {
    if (!cur) return;
    if (document.visibilityState === "visible") save(); else flush();
  });
  window.addEventListener("pagehide", flush);

  function onExamInput(e){
    const t = e.target.closest("textarea[data-q]");
    if (!t || !cur) return;
    cur.answers[t.dataset.q] = t.value;
    changed();
  }
  function onExamClick(e){
    const o = e.target.closest(".opt[data-q]");
    if (o && cur) {
      const q = o.dataset.q;
      cur.answers[q] = cur.answers[q] === o.dataset.l ? "" : o.dataset.l; // الضغط تاني على نفس الاختيار بيلغيه
      o.parentElement.querySelectorAll(".opt").forEach(b => { const on = b.dataset.l === cur.answers[q]; b.classList.toggle("sel", on); b.setAttribute("aria-pressed", String(on)); });
      changed();
      return;
    }
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "ask-submit") askSubmit();
    else if (act === "no-submit") document.getElementById("gsubmit").innerHTML = `<p class="body">${gg("عندما تنتهي من الإجابة عن الأسئلة، سلّم الامتحان ليصحّحه المعلم الآلي.", "عندما تنتهين من الإجابة عن الأسئلة، سلّمي الامتحان ليصحّحه المعلم الآلي.")}</p><div class="actions"><button class="btn" type="button" data-act="ask-submit">${gg("سلّم الامتحان", "سلّمي الامتحان")}</button></div>`;
    else if (act === "do-submit") submit(e.target);
  }
  function askSubmit(){
    const qs = questionsOf(cur.m).filter(q => q.type !== "handwriting" && !q.cancelled);
    const empty = qs.filter(q => !String(cur.answers[q.n] || "").trim()).map(q => q.n);
    document.getElementById("gsubmit").innerHTML = `<h3 class="g-h3">${gg("هل تريد تسليم الامتحان الآن؟", "هل تريدين تسليم الامتحان الآن؟")}</h3>
      ${empty.length ? `<p class="body">${gg("لم تُجب عن", "لم تُجيبي عن")} ${empty.length === 1 ? "سؤال واحد" : empty.length === 2 ? "سؤالين" : ar(empty.length) + " أسئلة"}: ${empty.map(n => `<a href="#" data-go="${n}">(${ar(n)})</a>`).join(" ")}</p>` : `<p class="body">أجبت عن كل الأسئلة.</p>`}
      <p class="body"><b>${gg("بعد التسليم لن تستطيع تعديل إجاباتك.", "بعد التسليم لن تستطيعي تعديل إجاباتكِ.")}</b></p>
      <div class="actions"><button class="btn" type="button" data-act="do-submit">${gg("نعم، سلّم الامتحان", "نعم، سلّمي الامتحان")}</button><button class="btn ghost" type="button" data-act="no-submit">ليس بعد</button></div>
      <p class="note" id="gsub-msg" role="status"></p>`;
    document.querySelectorAll("#gsubmit [data-go]").forEach(a => a.addEventListener("click", ev => { ev.preventDefault(); document.getElementById("q" + a.dataset.go)?.scrollIntoView({ behavior: "smooth", block: "center" }); }));
  }
  async function submit(btn){
    btn.disabled = true;
    const c = cur;
    clearTimeout(saveTimer);
    try {
      const d = await api("submit", { m: c.n, answers: c.answers });
      clearLocal(c.n);
      c.dirty = false;
      show(c.n, d);
    } catch (e) {
      btn.disabled = false;
      const el = document.getElementById("gsub-msg"); if (el) el.textContent = e.message;
    }
  }

  /* ---------- التصحيح ---------- */
  function waiting(n){
    const m = modelData(n);
    stopExam();
    render(`${topbar("list", m.title)}
      <div class="card enter g-wait"><div class="g-spin" aria-hidden="true"></div>
        <h2 class="title">يصحّح المعلم الآلي إجاباتك الآن</h2>
        <p class="body">قد يستغرق ذلك دقيقة أو دقيقتين. يمكنك مغادرة الصفحة والرجوع إليها لاحقًا، ${gg("وستجد", "وستجدين")} التصحيح محفوظًا.</p></div>`);
    const poll = async () => {
      let d = null;
      try { d = await api("result", { m: n }); } catch (e) {}
      if (location.hash !== "#m=" + n) return;
      if (d && d.status !== "grading") return show(n, d);
      pollTimer = setTimeout(poll, 4000);
    };
    pollTimer = setTimeout(poll, 4000);
  }
  function failed(n, d){
    const m = modelData(n);
    render(`${topbar("list", m.title)}
      <div class="card enter"><h2 class="title">لم يكتمل تصحيح إجاباتك</h2>
        <p class="body">حدثت مشكلة تقنية أثناء التصحيح. إجاباتك محفوظة كما سلّمتها، ولن تتغير.</p>
        ${d.canRegrade ? `<div class="actions"><button class="btn" type="button" id="gregrade">${gg("أعد محاولة التصحيح", "أعيدي محاولة التصحيح")}</button></div>` : `<p class="body">${gg("تواصل مع معلمك ليعيد تصحيح إجاباتك.", "تواصلي مع معلمك ليعيد تصحيح إجاباتكِ.")}</p>`}
        <p class="note" id="greg-msg" role="status"></p></div>`);
    document.getElementById("gregrade")?.addEventListener("click", async e => {
      e.target.disabled = true;
      try { const r = await api("regrade", { m: n }); show(n, r); }
      catch (err) { e.target.disabled = false; document.getElementById("greg-msg").textContent = err.message; }
    });
  }

  const VERDICT = { correct: ["إجابة صحيحة", "good"], partial: ["نصف الدرجة", "half"], wrong: ["إجابة خاطئة", "bad"], blank: [gg("لم تُجب", "لم تُجيبي"), "bad"], full: ["الدرجة كاملة", "good"] };
  function verdictChip(r){
    let [t, c] = VERDICT[r.verdict] || ["", ""];
    if (r.type === "dictation" && r.verdict !== "blank" && r.verdict !== "full") { t = r.deducted ? `خُصم ${marksWord(r.deducted)}` : "لم يُخصم شيء"; c = r.deducted ? (r.score ? "half" : "bad") : "good"; }
    return `<span class="g-verdict ${c}">${t} · ${num(r.score)} من ${num(r.marks)}</span>`;
  }
  function resultQ(m, q, r){
    let body = "";
    if (q.cancelled) body = ""; // نص السؤال نفسه بيقول إنه ملغي ودرجته كاملة
    else if (q.type === "mcq") {
      body = `<div class="opts g-ropts">${q.options.map(o => {
        const mine = r.answer === o.l, right = o.l === r.correct;
        return `<div class="opt ${right ? "right" : mine ? "wrong" : "dim"}"><span class="n">${esc(o.l)}</span><span class="t">${esc(o.t)}</span>${mine ? `<span class="g-mine">إجابتك</span>` : ""}</div>`;
      }).join("")}</div>`;
      if (!r.answer) body += `<p class="note">${gg("لم تختر إجابة.", "لم تختاري إجابة.")}</p>`;
    } else if (q.type === "essay" || q.type === "handwriting") {
      body = q.type === "essay" && r.answer ? `<div class="g-ans"><span class="lbl">ما كتبته</span>${esc(r.answer).replace(/\n/g, "<br>")}</div>` : "";
    } else if (q.type === "dictation") {
      const wrongs = r.wrong || [], notes = r.notes || [];
      body = `<div class="g-ans"><span class="lbl">ما كتبته</span>${r.answer ? esc(r.answer).replace(/\n/g, "<br>") : gg("لم تكتب شيئًا.", "لم تكتبي شيئًا.")}</div>
        <div class="explain"><span class="lbl">نص الإملاء</span><div class="g-dict">${esc(r.key)}</div></div>
        ${r.verdict !== "blank" ? `<p class="note">عدد كلمات القطعة ${ar(r.words)} كلمة، ويُخصم نصف درجة كلما بلغت الكلمات الخاطئة ربع هذا العدد (${wordsWord(r.unit)}). ${wrongs.length ? `أخطأت في ${wordsWord(wrongs.length)}.` : gg("لم تخطئ في أي كلمة.", "لم تخطئي في أي كلمة.")}</p>` : ""}
        ${wrongs.length ? `<div class="g-words bad"><b>كلمات خاطئة (يُخصم عليها)</b>${wrongs.map(w => `<span>${w.written ? `${gg("كتبتَ", "كتبتِ")} «${esc(w.written)}»` : gg("لم تكتبها", "لم تكتبيها")} ← الصواب «${esc(w.expected)}»</span>`).join("")}</div>` : ""}
        ${notes.length ? `<div class="g-words warn"><b>تنبيه في التاء المربوطة والهاء والهمزات (لا يُخصم عليه)</b>${notes.map(w => `<span>${gg("كتبتَ", "كتبتِ")} «${esc(w.written)}» ← الصواب «${esc(w.expected)}»</span>`).join("")}</div>` : ""}`;
    } else {
      body = `<div class="g-ans"><span class="lbl">إجابتك</span>${r.answer ? esc(r.answer).replace(/\n/g, "<br>") : gg("لم تكتب إجابة.", "لم تكتبي إجابة.")}</div>`;
    }
    const fb = r.feedback && q.type !== "mcq" ? `<div class="fb ${r.verdict === "correct" || r.verdict === "full" ? "good" : r.verdict === "partial" ? "half" : "bad"}"><b class="h">ملاحظة المعلم الآلي</b>${T.fmt(r.feedback)}</div>` : "";
    const key = q.type === "open" && r.key ? `<div class="explain"><span class="lbl">الإجابة النموذجية</span>${esc(r.key)}</div>` : q.type === "mcq" && r.verdict !== "correct" && r.key ? `<div class="explain"><span class="lbl">الإجابة الصحيحة</span>${esc(r.key)}</div>` : "";
    const talk = !q.cancelled && ["open", "mcq", "dictation"].includes(q.type) ? tutorBox(m, q, r) : "";
    return `<div class="card g-q g-r" id="q${q.n}">${qHead(q)}${verdictChip(r)}${body}${fb}${key}${talk}</div>`;
  }
  function result(n, d){
    const m = modelData(n), R = d.result;
    stopExam();
    const byN = new Map(R.questions.map(r => [r.n, r]));
    // ترتيب الأقسام من النموذج نفسه (القاعدة مبتحفظش ترتيب المفاتيح)
    const secRows = m.sections.filter(s => R.sections[s.id]).map(s => [s.id, R.sections[s.id]]).map(([k, v]) => `<div><span>${esc(SEC[k] || k)}</span><b>${num(v.score)} من ${num(v.marks)}</b></div>`).join("");
    render(`${topbar("list", m.title)}
      <div class="card enter g-score">
        <span class="chip">تصحيح المعلم الآلي</span>
        <div class="g-total"><b>${num(R.total)}</b><span>من ${ar(R.outOf)}</span></div>
        <div class="g-secs">${secRows}</div>
        ${R.overNote ? `<p class="g-overnote">${esc(R.overNote)}</p>` : ""}
        ${R.summary && R.summary.trim().length >= 15 ? `<div class="fb good"><b class="h">ملاحظة المعلم الآلي</b>${T.fmt(R.summary)}</div>` : ""}
        <p class="note">يمكنك مناقشة المعلم الآلي في تصحيح أي سؤال من زر «${gg("ناقش التصحيح", "ناقشي التصحيح")}» تحته. إجاباتك ودرجتك لا تتغير بالمناقشة، والمحادثة تصل إلى معلمك.</p>
      </div>
      ${m.sections.map(s => `<section class="g-sec"><h2 class="g-h">${esc(s.title)} <small>${num(R.sections[s.id]?.score ?? 0)} من ${num(R.sections[s.id]?.marks ?? 0)}</small></h2>
        ${s.id === "essay" ? `<div class="fb half g-essaynote"><b class="h">تنبيه</b>${T.fmt(R.essayNote)}</div>` : ""}
        ${s.blocks.some(b => b.k !== "q") ? `<details class="g-details"><summary>نص ${s.id === "khatt" ? "الخط" : "القطعة والأبيات"}</summary>${s.blocks.filter(b => b.k !== "q").map(blockHTML).join("")}</details>` : ""}
        ${s.blocks.filter(b => b.k === "q").map(b => resultQ(m, { ...b, section: s.id }, byN.get(b.n) || { verdict: "blank", score: 0, marks: b.marks })).join("")}
      </section>`).join("")}
      <div class="actions"><a class="btn ghost" href="#">كل النماذج</a></div>`);
    T.spots("guidance").then(set => document.querySelectorAll(".tutor-open[data-gspot]").forEach(b => { if (set.has(b.dataset.gspot)) b.textContent = TALK_AGAIN; }));
  }

  /* ---------- مناقشة التصحيح (المعلم الآلي) ---------- */
  // زرار المناقشة: «أكمل…» لو الطالب ناقش السؤال ده قبل كده (data-gspot مش data-spot، عشان tutor.js ميغيّرش الكلام لـ«اسأل المعلم الآلي»)
  const TALK = gg("ناقش التصحيح مع المعلم الآلي", "ناقشي التصحيح مع المعلم الآلي"), TALK_AGAIN = gg("أكمل مناقشة التصحيح", "أكملي مناقشة التصحيح");
  const TUT = {};
  function tutorBox(m, q, r){
    const spot = `g${m.n}:${q.n}`;
    const verdict = (VERDICT[r.verdict] || [""])[0];
    let ctx = `الطالب بيناقش تصحيح سؤال في «${m.title}» (نموذج استرشادي، حلّه واتصحح خلاص).\n`;
    const p = passageOf(m, q.n);
    if (p && q.type !== "dictation") ctx += `القطعة أو الأبيات:\n${clip(p, 1800)}\n`;
    ctx += `السؤال (${q.n}): ${stemText(q.prompt)}\n`;
    if (q.type === "mcq") ctx += `الاختيارات: ${q.options.map(o => o.l + ") " + o.t).join(" / ")}\nاختيار الطالب: ${r.answer || "(ما اختارش)"}\nالإجابة الصحيحة: ${r.key || r.correct}\n`;
    else if (q.type === "dictation") ctx += `نص الإملاء: ${r.key}\nكتابة الطالب: ${clip(r.answer, 1200) || "(فاضي)"}\nالكلمات الغلط اللي اتخصمت: ${(r.wrong || []).map(w => (w.written || "—") + " ← " + w.expected).join("، ") || "مفيش"}\nتنبيهات من غير خصم: ${(r.notes || []).map(w => w.written + " ← " + w.expected).join("، ") || "مفيش"}\nعدد الكلمات ${r.words}، وكل ${r.unit} كلمة غلط بنص درجة. الدرجة ${r.score} من ${r.marks}.\n`;
    else ctx += `إجابة الطالب: ${clip(r.answer, 1200) || "(فاضي)"}\nنموذج الإجابة: ${r.key}\n`;
    if (q.type !== "dictation") ctx += `حكم التصحيح: ${verdict} (${r.score} من ${r.marks})\n`;
    if (r.feedback) ctx += `ملاحظة التصحيح: ${r.feedback}\n`;
    const key = "gt" + q.n;
    TUT[key] = { context: clip(ctx, 4900), spot, title: `${m.title} · السؤال ${ar(q.n)}`, history: [], thread: null };
    return `<div class="tutor" id="${key}"><button class="btn ghost tutor-open" type="button" data-gspot="${esc(spot)}" data-tkey="${key}">${TALK}</button></div>`;
  }
  app.addEventListener("click", e => {
    const open = e.target.closest(".tutor-open[data-tkey]");
    if (open) return tutorOpen(open.dataset.tkey);
    const send = e.target.closest("[data-tsend]");
    if (send) tutorSend(send.dataset.tsend);
  });
  function tutorOpen(key){
    const box = document.getElementById(key), st = TUT[key];
    if (!box || !st) return;
    box.innerHTML = `<div class="tutor-chat enter">
      <div class="tutor-head"><b>المعلم الآلي</b><span>${gg("ناقشه", "ناقشيه")} في تصحيح هذا السؤال · لا تتغير درجتك بالمناقشة · تصل المحادثة إلى معلمك${T.allLink()}</span></div>
      <div class="tutor-log" aria-live="polite"></div>
      <div class="tutor-row"><textarea class="tutor-input" rows="2" maxlength="600" placeholder="${gg("اكتب اعتراضك أو سؤالك عن التصحيح", "اكتبي اعتراضك أو سؤالك عن التصحيح")}"></textarea>${window.BayanMic?.button() || ""}<button class="btn" type="button" data-tsend="${key}">${gg("أرسل", "أرسلي")}</button></div>
    </div>`;
    box.querySelector(".tutor-input").focus({ preventScroll: true });
    T.restore(box, st, "guidance");
  }
  async function tutorSend(key){
    const box = document.getElementById(key), st = TUT[key];
    if (!box || !st || st.busy) return;
    const input = box.querySelector(".tutor-input"), text = input.value.trim();
    if (!text) return;
    input.value = "";
    const log = box.querySelector(".tutor-log");
    log.insertAdjacentHTML("beforeend", T.bubble("me", esc(text)) + T.bubble("bot wait", "يكتب…"));
    st.busy = true;
    try {
      const d = await T.call({ lesson: "النماذج الاسترشادية", lessonId: "guidance", place: "grading", context: st.context, history: st.history, message: text, spot: st.spot, spotTitle: st.title, thread: st.thread || "" });
      if (!d.reply) throw new Error("");
      st.history.push({ role: "user", text }, { role: "assistant", text: d.reply });
      st.thread = d.thread || st.thread;
      T.remember("guidance", st.spot);
      log.querySelector(".wait").outerHTML = T.bubble("bot", T.fmt(d.reply));
    } catch (e) {
      log.querySelector(".wait").outerHTML = T.bubble("bot err", esc(e.message || gg("المعلم الآلي غير متاح الآن. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.", "المعلم الآلي غير متاح الآن. تأكدي من اتصالك بالإنترنت وحاولي مرة أخرى.")));
    }
    st.busy = false;
  }

  /* ---------- التنقل ---------- */
  function show(n, d){
    if (!d || d.status === "new") return warning(n);
    if (d.status === "started") return exam(n, d);
    if (d.status === "grading") return waiting(n);
    if (d.status === "failed") return failed(n, d);
    if (d.status === "graded") return result(n, d);
    return list();
  }
  async function route(){
    const n = Number((/^#m=(\d{1,2})$/.exec(location.hash) || [])[1]);
    if (!n || !modelData(n)) return list();
    stopExam();
    render(`${topbar("list", modelData(n).title)}<p class="note" style="margin-top:14px">جارٍ التحميل…</p>`);
    try {
      const d = await api("result", { m: n });
      if (d.status === "started") return show(n, await api("start", { m: n }));
      show(n, d);
    } catch (e) { fail(e.message); }
  }
  window.addEventListener("hashchange", route);

  fetch("lessons/guidance.json").then(r => { if (!r.ok) throw new Error(); return r.json(); })
    .then(j => { G = j; route(); })
    .catch(() => fail(gg("تعذّر تحميل النماذج. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.", "تعذّر تحميل النماذج. تأكدي من اتصالك بالإنترنت وحاولي مرة أخرى."), "home"));
})();
