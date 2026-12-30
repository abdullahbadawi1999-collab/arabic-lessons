// قسم «النماذج الاسترشادية» في «إدارة منصة بيان» (البند ١١، طلب المعلم ١٨ ديسمبر):
// - رفع نماذج الإجابة ونصوص الإملاء (ملف «مفاتيح النماذج (للرفع).json» اللي بيطلّعه scripts/guidance-build.mjs على اللابتوب).
//   الملف ده مبيدخلش الريبو (مفتوح على GitHub)، فبيترفع هنا مرة واحدة ويتحفظ في القاعدة (guidance_keys).
// - كل التسليمات: الطالب والنموذج والدرجة والوقت والتكلفة، وتصحيح أي طالب كامل سؤال سؤال.
import { page, esc, AR, when, ago, count } from "./ui.mjs";
import { costUSD } from "../_db.mjs";
import { guidanceData, modelOf, questionsOf, startGrading, SECTION_TITLES } from "../_guidance-grade.mjs";

const EGP = 50;
const num = n => AR(Math.round(Number(n) * 100) / 100).replace(".", "٫");
const STATUS = { started: ["بيحل", "new"], grading: ["بيتصحح", "new"], graded: ["اتصحح", ""], failed: ["التصحيح فشل", "off"] };
const egp = r => (r.input_tokens || r.output_tokens) ? costUSD(r.ai_model, r.input_tokens, r.output_tokens) * EGP : 0;
const minutes = s => Math.ceil((s || 0) / 60);

export async function guidanceTab({ sql, q, flash, bad }){
  const keys = await sql`SELECT model, updated_at FROM guidance_keys ORDER BY model`;
  const have = new Set(keys.map(k => Number(k.model)));
  const m = Number(q.m) || 0;
  const rows = await sql`SELECT a.student_id, a.model, a.status, a.score, a.used_seconds, a.started_at, a.submitted_at, a.ai_model, a.input_tokens, a.output_tokens, a.error,
      s.name_ar, s.class
    FROM guidance_attempts a JOIN students s ON s.id = a.student_id
    WHERE (${m}::int = 0 OR a.model = ${m}::int)
    ORDER BY COALESCE(a.submitted_at, a.started_at) DESC LIMIT 400`;
  // الكروت من كل الحلول (الجدول تحت بيعرض آخر ٤٠٠ بس)، ومن غير أكواد التجربة (TEST)، زي «تكلفة الذكاء الاصطناعي» في الإحصائيات
  const agg = await sql`SELECT a.ai_model, a.status, COUNT(*) AS n, SUM(a.score) AS score, SUM(COALESCE(a.input_tokens, 0)) AS input_tokens, SUM(COALESCE(a.output_tokens, 0)) AS output_tokens
    FROM guidance_attempts a JOIN students s ON s.id = a.student_id
    WHERE s.class <> 'TEST' AND (${m}::int = 0 OR a.model = ${m}::int)
    GROUP BY 1, 2`;
  const sumOf = (st, k) => agg.filter(r => r.status === st).reduce((a, r) => a + Number(r[k] || 0), 0);
  const graded = { length: sumOf("graded", "n") };
  const avg = graded.length ? sumOf("graded", "score") / graded.length : 0;
  const cost = agg.reduce((a, r) => a + egp({ ai_model: r.ai_model, input_tokens: Number(r.input_tokens), output_tokens: Number(r.output_tokens) }), 0);
  const missing = guidanceData().models.map(x => x.n).filter(n => !have.has(n));

  return page("النماذج الاسترشادية", `
    <h1>النماذج الاسترشادية</h1>
    <p class="note">البند ١٢ عند الطلاب. كل طالب بيحل النموذج مرة واحدة، والمعلم الآلي بيصححه بتفكير high. التكلفة بالجنيه تقريبًا (الدولار بـ ${AR(EGP)}).</p>
    <div class="cards">
      <div class="card"><b>${AR(have.size)} من ${AR(guidanceData().models.length)}</b><span>نماذج إجابتها اترفعت</span></div>
      <div class="card"><b>${AR(sumOf("started", "n"))}</b><span>بيحلوا دلوقتي</span></div>
      <div class="card"><b>${AR(graded.length)}</b><span>اتصححوا (من غير التجربة)</span></div>
      <div class="card"><b>${graded.length ? num(avg) : "—"}</b><span>متوسط الدرجة من ٤٠</span></div>
      <div class="card"><b>${num(cost)}</b><span>جنيه تكلفة التصحيح${m ? " في النموذج ده" : ""} (من غير التجربة)</span></div>
    </div>

    <h2>نماذج الإجابة ونصوص الإملاء</h2>
    <div class="panel">
      ${missing.length ? `<p class="flash bad" style="margin-top:0">لسه ناقص: ${missing.map(n => "النموذج " + AR(n)).join("، ")}. النموذج اللي من غير إجابة بيظهر للطالب «سيُتاح قريبًا».</p>` : `<p class="flash" style="margin-top:0">الـ${AR(guidanceData().models.length)} نموذج إجابتهم مرفوعة. آخر رفع: ${esc(when(keys.reduce((a, k) => (k.updated_at > a ? k.updated_at : a), keys[0].updated_at)))}</p>`}
      <form method="post" action="/api/admin" id="keysForm">
        <input type="hidden" name="action" value="guidance_keys">
        <label for="keysFile">ملف «مفاتيح النماذج (للرفع).json» (في فولدر «النماذج الاسترشادية» على اللابتوب)</label>
        <input type="file" id="keysFile" accept=".json,application/json">
        <textarea name="keys" id="keysText" hidden></textarea>
        <p class="note">الملف ده فيه الإجابات ونصوص الإملاء، فمتحطوش في أي مكان تاني. رفعه تاني بيحدّث الإجابات (التصحيحات اللي خلصت مبتتغيرش).</p>
        <div class="actions"><button id="keysBtn" disabled>ارفع نماذج الإجابة</button></div>
      </form>
      <script>
        document.getElementById("keysFile").addEventListener("change", e => {
          const f = e.target.files[0], b = document.getElementById("keysBtn");
          if (!f) return;
          f.text().then(t => { document.getElementById("keysText").value = t; b.disabled = false; });
        });
      </script>
    </div>

    <h2>التسليمات</h2>
    <div class="chips"><a href="/api/admin?tab=guidance"${m ? "" : ' aria-current="page"'}>الكل</a>${guidanceData().models.map(x => `<a href="/api/admin?tab=guidance&m=${x.n}"${m === x.n ? ' aria-current="page"' : ""}>${AR(x.n)}</a>`).join("")}</div>
    ${rows.length ? `<div class="scroll"><table>
      <tr><th>الطالب</th><th>النموذج</th><th>الحالة</th><th>الدرجة</th><th>الوقت</th><th>سلّم</th><th>التكلفة</th></tr>
      ${rows.map(r => {
        const [st, cls] = STATUS[r.status] || [r.status, "gray"];
        const over = Math.max(0, minutes(r.used_seconds) - 150);
        return `<tr>
          <td><a href="/api/admin?tab=student&id=${r.student_id}">${esc(r.name_ar)}</a> <span class="tag gray">${esc(r.class)}</span></td>
          <td>${AR(r.model)}</td>
          <td><span class="tag ${cls}">${st}</span></td>
          <td>${r.status === "graded" ? `<a href="/api/admin?tab=guidance_one&sid=${r.student_id}&m=${r.model}"><b>${num(r.score)}</b> من ٤٠</a>` : r.status === "failed" ? `<a href="/api/admin?tab=guidance_one&sid=${r.student_id}&m=${r.model}">افتح</a>` : "—"}</td>
          <td>${AR(minutes(r.used_seconds))} دقيقة${over ? ` <span class="tag off">+${AR(over)}</span>` : ""}</td>
          <td>${r.submitted_at ? esc(ago(r.submitted_at)) : "—"}</td>
          <td>${egp(r) ? num(egp(r)) + " ج" : "—"}</td>
        </tr>`;
      }).join("")}
    </table></div>` : `<p class="note">لسه محدش بدأ${m ? " النموذج ده" : " أي نموذج"}.</p>`}
  `, { tab: "guidance", flash, bad });
}

const VERDICT = { correct: "صح", partial: "نص الدرجة", wrong: "غلط", blank: "مجاوبش", full: "الدرجة كاملة" };
export async function guidanceOneTab({ sql, q, flash, bad }){
  const sid = Number(q.sid), n = Number(q.m);
  const [a] = Number.isInteger(sid) && n ? await sql`SELECT a.*, s.name_ar, s.class FROM guidance_attempts a JOIN students s ON s.id = a.student_id WHERE a.student_id = ${sid} AND a.model = ${n}` : [];
  const m = modelOf(n);
  if (!a || !m) return page("التصحيح", `<h1>مفيش حل هنا</h1><p><a href="/api/admin?tab=guidance">ارجع للنماذج</a></p>`, { tab: "guidance" });
  const R = a.result;
  const back = `<p class="note"><a href="/api/admin?tab=guidance&m=${n}">→ تسليمات النموذج ${AR(n)}</a> · <a href="/api/admin?tab=student&id=${sid}">ملف ${esc(a.name_ar)}</a></p>`;
  const tools = `<div class="actions">
      ${a.status === "failed" || a.status === "grading" ? `<form method="post" action="/api/admin"><input type="hidden" name="action" value="guidance_regrade"><input type="hidden" name="sid" value="${sid}"><input type="hidden" name="m" value="${n}"><button class="small">صحّحه تاني</button></form>` : ""}
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="guidance_reset"><input type="hidden" name="sid" value="${sid}"><input type="hidden" name="m" value="${n}">
        <button class="small danger" onclick="return confirm('تمسح حل ${esc(a.name_ar)} في النموذج ${AR(n)}؟ إجاباته وتصحيحه هيتمسحوا خالص، ويقدر يحل النموذج من الأول.')">امسح الحل (يحل من الأول)</button></form>
    </div>`;
  const head = `<h1>${esc(a.name_ar)} <span class="tag gray">${esc(a.class)}</span> · ${esc(m.title)}</h1>
    <p class="note">بدأ ${esc(when(a.started_at))}${a.submitted_at ? ` · سلّم ${esc(when(a.submitted_at))}` : ""} · الوقت ${AR(minutes(a.used_seconds))} دقيقة${egp(a) ? ` · التكلفة ${num(egp(a))} جنيه` : ""}${a.grade_tries > 1 ? ` · اتصحح ${count(a.grade_tries, "مرة", "مرة واحدة", "مرتين", "مرات")}` : ""}</p>`;
  if (!R) return page(m.title, `${back}${head}<p class="flash ${a.status === "failed" ? "bad" : ""}">${a.status === "failed" ? "التصحيح فشل" + (a.error ? ` (${esc(a.error)})` : "") : a.status === "grading" ? "بيتصحح دلوقتي" : "لسه بيحل"}</p>${tools}`, { tab: "guidance", flash, bad });

  const byN = new Map(R.questions.map(r => [r.n, r]));
  const qHtml = q2 => {
    const r = byN.get(q2.n) || {};
    let ans = "";
    if (q2.cancelled) ans = ""; // ملغي ودرجته كاملة، فمفيش إجابة تتعرض
    else if (q2.type === "mcq") ans = `<p><b>اختار:</b> ${esc(r.answer || "—")}${r.answer ? ` (${esc(q2.options.find(o => o.l === r.answer)?.t || "")})` : ""} · <b>الصح:</b> ${esc(r.key || r.correct || "")}</p>`;
    else if (q2.type === "dictation") ans = `<div class="msg me"><span>كتابة الطالب</span>${esc(r.answer || "—").replace(/\n/g, "<br>")}</div><div class="msg bot"><span>نص الإملاء (${AR(r.words || 0)} كلمة)</span>${esc(r.key || "")}</div>
      <p><b>كلمات غلط (${AR((r.wrong || []).length)}):</b> ${(r.wrong || []).map(w => `${esc(w.written || "(ناقصة)")} ← ${esc(w.expected)}`).join("، ") || "مفيش"}</p>
      <p><b>تنبيهات:</b> ${(r.notes || []).map(w => `${esc(w.written)} ← ${esc(w.expected)}`).join("، ") || "مفيش"}</p>`;
    else if (q2.type !== "handwriting") ans = `<div class="msg me"><span>إجابة الطالب</span>${esc(r.answer || "—").replace(/\n/g, "<br>")}</div>${r.key ? `<div class="msg bot"><span>نموذج الإجابة</span>${esc(r.key)}</div>` : ""}`;
    return `<div class="chat"><div class="chat-meta"><b>(${AR(q2.n)})</b> ${esc(q2.prompt).slice(0, 220).replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, "<u>$1</u>")} · <span class="tag ${r.verdict === "correct" || r.verdict === "full" ? "" : r.verdict === "partial" ? "new" : "off"}">${VERDICT[r.verdict] || ""} ${num(r.score || 0)} من ${num(q2.marks)}</span></div>
      ${ans}${r.feedback ? `<div class="msg fix"><span>ملاحظة المعلم الآلي للطالب</span>${esc(r.feedback).replace(/\n/g, "<br>")}</div>` : ""}</div>`;
  };
  return page(m.title, `${back}${head}
    <div class="cards"><div class="card"><b>${num(R.total)} من ${AR(R.outOf)}</b><span>الدرجة</span></div>
      ${Object.keys(SECTION_TITLES).filter(k => R.sections[k]).map(k => [k, R.sections[k]]).map(([k, v]) => `<div class="card"><b>${num(v.score)} من ${num(v.marks)}</b><span>${esc(SECTION_TITLES[k] || k)}</span></div>`).join("")}</div>
    ${R.overNote ? `<p class="flash bad">${esc(R.overNote)}</p>` : ""}
    ${R.summary && R.summary.trim().length >= 15 ? `<div class="panel"><b>ملخص المعلم الآلي للطالب:</b><br>${esc(R.summary).replace(/\n/g, "<br>")}</div>` : ""}
    ${tools}
    ${m.sections.map(s => `<h2>${esc(s.title)}</h2>${s.blocks.filter(b => b.k === "q").map(qHtml).join("")}`).join("")}
  `, { tab: "guidance", flash, bad });
}

// أسئلة النموذج اللي محتاجة إجابة في الملف المرفوع
function checkKeys(data){
  if (!data || data.kind !== "bayan-guidance-keys" || typeof data.models !== "object") return { error: "ده مش ملف نماذج الإجابة. ارفع «مفاتيح النماذج (للرفع).json»." };
  const ok = {}, problems = [];
  for (const m of guidanceData().models) {
    const k = data.models[m.n];
    if (!k) { problems.push(`النموذج ${AR(m.n)} مش في الملف`); continue; }
    const miss = questionsOf(m).filter(q => (q.type === "mcq" && !k.questions?.[q.n]?.choice) || (q.type === "open" && !k.questions?.[q.n]?.answer)).map(q => AR(q.n));
    if (miss.length) problems.push(`النموذج ${AR(m.n)}: ناقص إجابة ${miss.join("، ")}`);
    // الإملاء الملغي (النماذج من ١٣ لـ ١٧) ملوش نص
    const needs = questionsOf(m).some(q => q.type === "dictation" && !q.cancelled), has = !!k.dictation?.text && k.dictation.words > 0;
    if (needs && !has) problems.push(`النموذج ${AR(m.n)}: مفيش نص إملاء`);
    if (!miss.length && (has || !needs)) ok[m.n] = { title: k.title, questions: k.questions, ...(needs ? { dictation: { title: k.dictation.title || "", text: k.dictation.text, words: k.dictation.words } } : {}) };
  }
  return { ok, problems };
}

export async function guidanceAction(action, { sql, f }){
  if (!["guidance_keys", "guidance_regrade", "guidance_reset"].includes(action)) return null;
  if (action === "guidance_keys") {
    let data = null;
    try { data = JSON.parse(f("keys")); } catch {}
    const r = checkKeys(data);
    if (r.error) return { to: "/api/admin?tab=guidance", flash: r.error, bad: true };
    const ns = Object.keys(r.ok).map(Number);
    for (const n of ns) await sql`INSERT INTO guidance_keys (model, data) VALUES (${n}, ${JSON.stringify(r.ok[n])}::jsonb)
      ON CONFLICT (model) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`;
    return { to: "/api/admin?tab=guidance", flash: `اترفع ${AR(ns.length)} نموذج.${r.problems.length ? " ومتعرفش: " + r.problems.join(" · ") : ""}`, bad: !!r.problems.length };
  }
  const sid = Number(f("sid")), n = Number(f("m"));
  const to = `/api/admin?tab=guidance_one&sid=${sid}&m=${n}`;
  if (!Number.isInteger(sid) || !modelOf(n)) return { to: "/api/admin?tab=guidance", flash: "مش لاقي الحل ده.", bad: true };
  if (action === "guidance_regrade") {
    const [g] = await sql`UPDATE guidance_attempts SET status = 'grading', grading_started_at = now(), grade_tries = grade_tries + 1, error = NULL
      WHERE student_id = ${sid} AND model = ${n} AND status IN ('failed', 'grading') RETURNING model`;
    if (!g) return { to, flash: "الحل ده مش محتاج تصحيح تاني.", bad: true };
    startGrading(sid, n);
    return { to, flash: "التصحيح بدأ. حدّث الصفحة بعد دقيقة أو اتنين." };
  }
  if (action === "guidance_reset") {
    await sql`DELETE FROM guidance_attempts WHERE student_id = ${sid} AND model = ${n}`;
    return { to: `/api/admin?tab=guidance&m=${n}`, flash: `اتمسح الحل، والطالب يقدر يحل النموذج ${AR(n)} من الأول.` };
  }
  return null;
}

// في ملف الطالب: نماذجه الاسترشادية
export async function studentGuidance(sql, id){
  const rows = await sql`SELECT model, status, score, used_seconds, submitted_at FROM guidance_attempts WHERE student_id = ${id} ORDER BY model`;
  if (!rows.length) return `<p class="note">لسه ما بدأش أي نموذج.</p>`;
  return `<div class="scroll"><table><tr><th>النموذج</th><th>الحالة</th><th>الدرجة</th><th>الوقت</th><th>سلّم</th></tr>${rows.map(r => `<tr>
    <td>${AR(r.model)}</td><td><span class="tag ${(STATUS[r.status] || [])[1] || ""}">${(STATUS[r.status] || [r.status])[0]}</span></td>
    <td>${r.status === "graded" || r.status === "failed" ? `<a href="/api/admin?tab=guidance_one&sid=${id}&m=${r.model}">${r.status === "graded" ? `<b>${num(r.score)}</b> من ٤٠` : "افتح"}</a>` : "—"}</td>
    <td>${AR(minutes(r.used_seconds))} دقيقة</td><td>${r.submitted_at ? esc(ago(r.submitted_at)) : "—"}</td></tr>`).join("")}</table></div>`;
}
