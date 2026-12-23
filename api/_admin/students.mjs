// قسم «الطلاب» في إدارة منصة بيان (طلب المعلم ١٧ ديسمبر): الجدول، وإضافة طالب أو فصل كامل، وورقة الأكواد للطباعة،
// وملف كل طالب (بياناته، والإيقاف، و«كود جديد»، وأجهزته، ودروسه ودرجاته، وأسئلته ورسايله، و«راسله» للمراسلة)، وتصدير Excel.
// ١٩ ديسمبر (طلب المعلم): تصدير الأسامي بالأكواد PDF (للكل أو لفصل)، ومسح أي طالب، ومسح فصل كامل.
import { esc, AR, page, CLASSES, ALL_CLASSES, CLASS_NOTE, lessonName, lessonMeta, ago, when, day, count } from "./ui.mjs";
import { suggestEn, clientScript, uniqueCode } from "./names.mjs";
import { chatHtml, noteHtml, whoFor } from "./messages.mjs";
import { LESSONS } from "../_db.mjs";
import { studentGuidance } from "./guidance.mjs";
import { accountBlock } from "./accounts.mjs";
import { studentDay } from "./today.mjs";

const MAX_DEVICES = 2;
// نص جوه confirm(…) في onclick: JSON عشان أي علامة في الاسم متكسرش الكود، وesc عشان الـ attribute
const jsq = s => esc(JSON.stringify(String(s)));
const clsLabel = c => esc(c) + (CLASS_NOTE[c] ? ` <span class="note">(${CLASS_NOTE[c]})</span>` : "");
const classOptions = (sel = "") => ALL_CLASSES.map(c => `<option value="${c}"${c === sel ? " selected" : ""}>${c}${CLASS_NOTE[c] ? " · " + CLASS_NOTE[c] : ""}</option>`).join("");
const cleanAr = s => String(s || "").replace(/\s+/g, " ").trim().slice(0, 80);
const cleanEn = s => String(s || "").replace(/[^A-Za-z ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const statusTag = s => s.status === "blocked" ? `<span class="tag off">موقوف</span>`
  : Number(s.devs_ever) === 0 ? `<span class="tag new">لسه ما دخلش</span>` : `<span class="tag">شغال</span>`;

// بطاقة كود الطالب (ورقة الأكواد بعد الإضافة، والأسامي والأكواد PDF). الكلام اللي جواها للطالب، فبالفصحى،
// والكود اسمه «الرمز» زي صفحة الدخول (طلب المعلم ١٩ ديسمبر). الكود الطويل بيصغر شوية عشان يفضل في سطر واحد.
const HOST = "arabic-lessons-nine.vercel.app";
const slip = s => `<div class="slip"><div class="n">${esc(s.name_ar)}${s.status === "blocked" ? ` <span class="tag off">موقوف</span>` : ""}</div><div class="c">منصة بيان · الفصل <bdi>${esc(s.class)}</bdi></div>
      ${s.username ? `<p>اسم المستخدم:</p><span class="code${String(s.username).length > 15 ? " long" : ""}" dir="ltr">${esc(s.username)}</span><p>افتح موقع المنصة <b class="host" dir="ltr">${HOST}</b> وادخل باسم المستخدم هذا وكلمة المرور التي أعطاك إياها معلمك.</p><p>يعمل على <b>جهازين فقط</b>، فلا تُعطِ كلمة المرور لأحد.</p></div>`
      : `<span class="code${String(s.code).length > 15 ? " long" : ""}">${esc(s.code)}</span><p>افتح موقع المنصة <b class="host" dir="ltr">${HOST}</b> واكتب فيه هذا الرمز.</p><p>يعمل على <b>جهازين فقط</b>، فلا تُعطِه لأحد.</p></div>`}`;

export async function allStudents(sql){
  return sql`SELECT s.id, s.code, s.name_ar, s.name_en, s.class, s.status, s.ver, s.created_at, s.last_seen, s.username, s.pass_changed_at, s.pass_hash IS NOT NULL AS has_pass,
      COUNT(d.id) FILTER (WHERE d.removed_at IS NULL) AS devs, COUNT(d.id) AS devs_ever
    FROM students s LEFT JOIN student_devices d ON d.student_id = s.id
    GROUP BY s.id ORDER BY s.class, s.name_ar`;
}

// مسح طلاب خالص (طالب واحد أو فصل كامل): كودهم وأجهزتهم وتقدّمهم ودرجاتهم ومحادثاتهم مع المعلم الآلي ورسايلهم و«مراسلة المعلم» وحلول النماذج.
// أي دخول مفتوح بكودهم بيطلع أول ما يفتح صفحة (getSession مبيلاقيش الطالب). تكلفة أسئلتهم بتتشال من إحصائيات التكلفة كمان.
async function wipeStudents(sql, ids){
  if (!ids.length) return;
  await sql`DELETE FROM events WHERE student_id = ANY(${ids}::int[])`;
  await sql`DELETE FROM tutor_log WHERE student_id = ANY(${ids}::int[])`;
  await sql`DELETE FROM feedback WHERE student_id = ANY(${ids}::int[])`;
  // جدول النماذج الاسترشادية ممكن ميبقاش اتعمل لسه في القاعدة (42P01)، فمسحه ميوقفش المسح
  try { await sql`DELETE FROM guidance_attempts WHERE student_id = ANY(${ids}::int[])`; } catch (e) { if (e.code !== "42P01") throw e; }
  // «مراسلة المعلم» (١٩ ديسمبر): نفس الحكاية لو الجدول لسه ما اتعملش
  try { await sql`DELETE FROM teacher_chat WHERE student_id = ANY(${ids}::int[])`; } catch (e) { if (e.code !== "42P01") throw e; }
  await sql`DELETE FROM student_devices WHERE student_id = ANY(${ids}::int[])`;
  await sql`DELETE FROM progress WHERE student_id = ANY(${ids}::int[])`;
  await sql`DELETE FROM students WHERE id = ANY(${ids}::int[])`;
}

/* ---------- جدول الطلاب ---------- */
export async function studentsTab({ sql, q, flash, bad }){
  const all = await allStudents(sql);
  const cls = ALL_CLASSES.includes(q.cls) ? q.cls : "", st = ["new", "blocked", "idle"].includes(q.st) ? q.st : "";
  const term = String(q.q || "").trim().toLowerCase();
  const weekAgo = Date.now() - 7 * 86400000;
  const rows = all.filter(s => (!cls || s.class === cls)
    && (!st || (st === "new" ? Number(s.devs_ever) === 0 : st === "blocked" ? s.status === "blocked" : Number(s.devs_ever) > 0 && (!s.last_seen || new Date(s.last_seen) < weekAgo)))
    && (!term || s.name_ar.toLowerCase().includes(term) || s.code.includes(term) || (s.username || "").includes(term) || s.name_en.toLowerCase().includes(term)));
  const link = (k, v) => { const p = new URLSearchParams({ tab: "students", ...(cls && { cls }), ...(st && { st }), ...(term && { q: term }) }); v ? p.set(k, v) : p.delete(k); return "/api/admin?" + p; };
  const perClass = c => all.filter(s => s.class === c).length;
  return page("الطلاب", `
    <h1>الطلاب</h1>
    <div class="actions noprint"><a class="btn" href="/api/admin?tab=today${cls ? "&cls=" + cls : ""}">مين دخل النهارده؟</a><a class="btn ghost" href="/api/admin?tab=add">إضافة طلاب</a><a class="btn ghost" href="/api/admin?tab=accounts">حسابات الطلاب (ارفع الشيت)</a><a class="btn ghost" href="/api/admin?tab=pdf${cls ? "&cls=" + cls : ""}">الأسامي والأكواد PDF${cls ? " (" + cls + ")" : ""}</a><a class="btn ghost" href="/api/admin?tab=csv${cls ? "&cls=" + cls : ""}">تصدير Excel${cls ? " (" + cls + ")" : ""}</a></div>
    <div class="chips" aria-label="الفصل"><a href="${link("cls", "")}"${!cls ? ' aria-current="true"' : ""}>الكل (${AR(all.length)})</a>${ALL_CLASSES.map(c => `<a href="${link("cls", c)}"${cls === c ? ' aria-current="true"' : ""}>${c} (${AR(perClass(c))})</a>`).join("")}</div>
    <div class="chips" aria-label="الحالة"><a href="${link("st", "")}"${!st ? ' aria-current="true"' : ""}>أي حالة</a><a href="${link("st", "new")}"${st === "new" ? ' aria-current="true"' : ""}>لسه ما دخلوش</a><a href="${link("st", "idle")}"${st === "idle" ? ' aria-current="true"' : ""}>مدخلوش من أسبوع</a><a href="${link("st", "blocked")}"${st === "blocked" ? ' aria-current="true"' : ""}>موقوفين</a></div>
    <form method="get" action="/api/admin" class="row noprint" style="margin:8px 0 12px"><input type="hidden" name="tab" value="students">${cls ? `<input type="hidden" name="cls" value="${cls}">` : ""}${st ? `<input type="hidden" name="st" value="${st}">` : ""}
      <input type="search" name="q" value="${esc(term)}" placeholder="دوّر بالاسم أو الكود أو اسم المستخدم" aria-label="بحث"><button class="shrink ghost">دوّر</button></form>
    ${rows.length ? `<div class="scroll"><table><tr><th>الاسم</th><th>الفصل</th><th>الكود</th><th>اسم المستخدم</th><th>الحالة</th><th>الأجهزة</th><th>آخر دخول</th></tr>
      ${rows.map(s => `<tr><td><a href="/api/admin?tab=student&id=${s.id}"><b>${esc(s.name_ar)}</b></a><div class="note">${esc(s.name_en)}</div></td><td>${esc(s.class)}</td><td><span class="code">${esc(s.code)}</span></td>
        <td>${s.username ? `<span dir="ltr">${esc(s.username)}</span>${s.pass_changed_at ? "" : ` <span class="tag gray">كلمة المرور الأولى</span>`}` : `<span class="note">—</span>`}</td>
        <td>${statusTag(s)}</td><td>${AR(s.devs)} من ${AR(MAX_DEVICES)}</td><td>${esc(Number(s.devs_ever) ? ago(s.last_seen) : "—")}</td></tr>`).join("")}</table></div>`
      : `<p class="note">${all.length ? "مفيش طلاب بالشكل ده." : "لسه مفيش طلاب. دوس «إضافة طلاب» وابدأ بفصل."}</p>`}
    ${cls && perClass(cls) ? `<form method="post" action="/api/admin" class="panel danger-zone noprint" style="margin-top:28px"
        onsubmit="return confirm(${jsq(`تمسح فصل ${cls} كله (${count(perClass(cls), "طالب", "طالب واحد", "طالبين", "طلاب")}) خالص؟ مفيش رجوع.`)})">
      <input type="hidden" name="action" value="delete_class"><input type="hidden" name="cls" value="${esc(cls)}">
      <h3>امسح فصل ${esc(cls)} كله</h3>
      <p class="note">ده بيمسح كل طلاب الفصل (${count(perClass(cls), "طالب", "طالب واحد", "طالبين", "طلاب")}، مش اللي ظاهرين في البحث بس) خالص: أكوادهم وأجهزتهم ودرجاتهم ومحادثاتهم مع المعلم الآلي ورسايلهم ومراسلتك معاهم وحلول النماذج. ومفيش رجوع فيه. لو عايز تمنع طالب من الدخول بس، وقّفه من ملفه.</p>
      <div class="row"><div><label for="cc">اكتب اسم الفصل (<span dir="ltr">${esc(cls)}</span>) عشان تأكد</label><input id="cc" name="confirm" dir="ltr" autocomplete="off" required></div>
        <div class="shrink"><button class="danger">امسح الفصل</button></div></div>
    </form>` : ""}`, { tab: "students", flash, bad });
}

/* ---------- الأسامي بالأكواد PDF (طلب المعلم ١٩ ديسمبر): للكل (كل فصل من أول صفحة) أو لفصل واحد ---------- */
// كل طالب في بطاقة زي ورقة الأكواد (مش صف في جدول): ٣ جنب بعض و٤ صفوف في الصفحة، عشان تتقص وتتوزع.
// الصفحات متقسمة هنا بمقاس A4، و«نزّل PDF» بيصوّر كل صفحة في المتصفح (html2canvas) ويحطها في ملف (jsPDF)،
// عشان العربي يطلع زي ما هو على الشاشة. ولو المكتبات مقدرتش تتحمّل، «اطبع» بيعمل نفس الصفحات (ومنه «حفظ كـ PDF»).
const PER_PAGE = 12;
export async function pdfTab({ sql, q }){
  const cls = ALL_CLASSES.includes(q.cls) ? q.cls : "";
  const all = await allStudents(sql);
  // «الكل» من غير أكواد التجربة (TEST)
  const groups = (cls ? [cls] : CLASSES).map(c => [c, all.filter(s => s.class === c)]).filter(([, l]) => l.length);
  const pages = [];
  for (const [c, list] of groups) for (let i = 0; i < list.length; i += PER_PAGE) pages.push({ c, list: list.slice(i, i + PER_PAGE), from: i, total: list.length });
  const today = new Date().toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long", year: "numeric" });
  const file = "bayan-codes-" + (cls || "all") + ".pdf";
  const has = c => all.some(s => s.class === c);
  const chip = (c, label) => `<a href="/api/admin?tab=pdf${c ? "&cls=" + c : ""}"${c === cls ? ' aria-current="true"' : ""}>${label}</a>`;
  const sheet = (p, i) => `<section class="pg">
      <header class="pg-h"><div class="pg-brand">بيان</div><div><b>طلاب فصل <bdi>${esc(p.c)}</bdi> ورموز دخولهم</b><span>عدد الطلاب: ${AR(p.total)} · ${esc(today)}</span></div></header>
      <div class="pg-g">${p.list.map(slip).join("")}</div>
      <footer class="pg-f">منصة بيان · صفحة ${AR(i + 1)} من ${AR(pages.length)}</footer>
    </section>`;
  return page("الأسامي والأكواد PDF", `
    <style>
      .pgs{display:flex;flex-direction:column;align-items:center;gap:16px;margin-top:16px}
      .pg{width:794px;height:1123px;flex:none;background:#fff;color:#2B2A22;padding:40px 36px 26px;display:flex;flex-direction:column;border:1px solid var(--line)}
      .pg-h{display:flex;align-items:center;gap:18px;border-bottom:2px solid var(--palm);padding-bottom:12px}.pg-brand{font-family:"Aref Ruqaa",serif;font-size:46px;color:var(--brand);line-height:1.2}
      .pg-h b{display:block;font-size:21px}.pg-h span{color:var(--muted);font-size:14px}
      .pg-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:226px;gap:10px;margin-top:18px}
      .pg .slip{display:flex;flex-direction:column;align-items:flex-start;padding:14px 14px 12px;border-color:#B9AC98;overflow:hidden}
      .pg .slip .code{font-size:19px;margin:10px 0 6px}.pg .slip .code.long{font-size:16px}.pg .slip p{line-height:1.55}.pg .slip p:last-child{margin-top:auto}
      .pg-f{margin-top:auto;text-align:center;color:var(--muted);font-size:12.5px}
      @media print{@page{size:A4;margin:0}.pgs{zoom:1!important;gap:0;margin:0}.pg{border:0;break-after:page}}
    </style>
    <p class="note noprint"><a href="/api/admin?tab=students${cls ? "&cls=" + cls : ""}">→ الطلاب</a></p>
    <h1 class="noprint">الأسامي والأكواد PDF</h1>
    <div class="chips noprint" aria-label="الفصل">${chip("", "كل الفصول")}${CLASSES.filter(has).map(c => chip(c, c)).join("")}${has("TEST") ? chip("TEST", "TEST (تجربة)") : ""}</div>
    ${pages.length ? `<p class="note noprint">${cls ? `فصل ${esc(cls)}` : "كل الفصول، وكل فصل بيبدأ من صفحة جديدة"} · ${count(pages.length, "صفحة", "صفحة واحدة", "صفحتين", "صفحات")}.${cls ? "" : " أكواد التجربة (TEST) مش معاهم."}</p>
    <div class="actions noprint"><button type="button" id="dl">نزّل PDF</button><button type="button" class="ghost" onclick="print()">اطبع</button><span class="note" id="dlst" role="status" aria-live="polite"></span></div>
    <div class="pgs">${pages.map(sheet).join("")}</div>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script>(function(){
      const wrap = document.querySelector(".pgs"), btn = document.getElementById("dl"), st = document.getElementById("dlst");
      // على الموبايل الصفحات بتصغر عشان تبان كلها، والتصوير بيرجعها لمقاسها
      const fit = () => { wrap.style.zoom = Math.min(1, (wrap.parentElement.clientWidth - 4) / 796); };
      fit(); addEventListener("resize", fit);
      btn.addEventListener("click", async () => {
        if (!window.html2canvas || !window.jspdf) { st.textContent = "مكتبة الـ PDF ما اتحمّلتش. دوس «اطبع» واختار «حفظ كـ PDF»."; return; }
        btn.disabled = true;
        try {
          await document.fonts.ready;
          const pdf = new jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
          const pages = [...wrap.querySelectorAll(".pg")];
          for (let i = 0; i < pages.length; i++) {
            st.textContent = "بيجهّز صفحة " + (i + 1).toLocaleString("ar-EG") + " من " + pages.length.toLocaleString("ar-EG") + "…";
            const c = await html2canvas(pages[i], { scale: 2, backgroundColor: "#ffffff", logging: false, onclone: d => { d.querySelector(".pgs").style.zoom = 1; } });
            if (i) pdf.addPage("a4");
            pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
          }
          pdf.save(${JSON.stringify(file)});
          st.textContent = "اتنزّل الملف ${file}.";
        } catch (e) { console.error(e); st.textContent = "حصلت مشكلة في تجهيز الملف. دوس «اطبع» واختار «حفظ كـ PDF»."; }
        finally { btn.disabled = false; }
      });
    })();</script>`
    : `<p class="note">${cls ? `مفيش طلاب في فصل ${esc(cls)}.` : "لسه مفيش طلاب."}</p>`}`, { tab: "pdf" });
}

/* ---------- إضافة طالب أو فصل كامل ---------- */
export function addTab({ q, flash, bad }){
  const cls = ALL_CLASSES.includes(q.cls) ? q.cls : "3A";
  return page("إضافة طلاب", `
    <h1>إضافة طلاب</h1>
    <p class="note">كل طالب بياخد كود: اسمه الأول بالإنجليزي و٤ أرقام وحرفين، زي <span class="code">ahmed4827kq</span>. الكود بيشتغل على جهازين بس، والطالب بيتقاله كده أول ما يدخل.</p>
    <h2>فصل كامل</h2>
    <form method="post" action="/api/admin" class="panel"><input type="hidden" name="action" value="bulk_preview">
      <label for="names">أسامي الطلاب (كل اسم في سطر)</label>
      <textarea id="names" name="names" rows="10" placeholder="أحمد محمد علي&#10;مريم خالد حسن&#10;…" required></textarea>
      <div class="row"><div><label for="bcls">الفصل</label><select id="bcls" name="cls">${classOptions(cls)}</select></div><div class="shrink"><button>اعرض الأسامي بالإنجليزي</button></div></div>
      <p class="note">هتظهرلك الأسامي بالإنجليزي قبل ما الأكواد تتعمل، وتقدر تعدّلها.</p>
    </form>
    <h2>طالب واحد</h2>
    <form method="post" action="/api/admin" class="panel"><input type="hidden" name="action" value="add_one">
      <div class="row"><div><label for="ar">الاسم بالعربي</label><input id="ar" name="name_ar" maxlength="80" required autocomplete="off"></div>
        <div><label for="en">الاسم بالإنجليزي</label><input id="en" name="name_en" dir="ltr" maxlength="60" autocomplete="off" placeholder="بيتكتب لوحده وانت بتكتب العربي"></div>
        <div class="shrink"><label for="cls">الفصل</label><select id="cls" name="cls">${classOptions(cls)}</select></div></div>
      <div class="actions"><button>اعمل الكود</button></div>
    </form>
    <script>${clientScript()}
    (function(){const ar=document.getElementById("ar"),en=document.getElementById("en");let touched=false;
      en.addEventListener("input",()=>{touched=!!en.value.trim();});
      ar.addEventListener("input",()=>{if(!touched)en.value=suggestEn(ar.value);});})();</script>`, { tab: "add", flash, bad });
}

export async function bulkPreview({ sql, f }){
  const cls = ALL_CLASSES.includes(f("cls")) ? f("cls") : "3A";
  const names = [...new Set(String(f("names") || "").split(/\r?\n/).map(cleanAr).filter(Boolean))].slice(0, 80);
  if (!names.length) return addTab({ q: { cls }, flash: "اكتب الأسامي الأول، كل اسم في سطر.", bad: true });
  const same = new Set((await sql`SELECT name_ar FROM students WHERE class = ${cls}`).map(r => r.name_ar));
  return page("إضافة فصل", `
    <h1>إضافة ${count(names.length, "طالب", "طالب واحد", "طالبين", "طلاب")} لفصل ${esc(cls)}</h1>
    <p class="note">راجع الأسامي بالإنجليزي وعدّل أي اسم. الكود بيتعمل من أول اسم. شيل علامة ✓ من أي طالب مش عايز تضيفه.</p>
    <form method="post" action="/api/admin" class="prev"><input type="hidden" name="action" value="bulk_create"><input type="hidden" name="cls" value="${esc(cls)}"><input type="hidden" name="n" value="${names.length}">
      <div class="scroll"><table><tr><th>ضيفه</th><th>الاسم بالعربي</th><th>الاسم بالإنجليزي</th><th></th></tr>
      ${names.map((n, i) => `<tr><td><input type="checkbox" name="on_${i}" value="1" checked aria-label="ضيف ${esc(n)}" style="width:auto"></td>
        <td><input name="ar_${i}" value="${esc(n)}" maxlength="80"></td><td><input name="en_${i}" value="${esc(suggestEn(n))}" dir="ltr" maxlength="60"></td>
        <td>${same.has(n) ? `<span class="tag new">فيه طالب بنفس الاسم في ${esc(cls)}</span>` : ""}</td></tr>`).join("")}</table></div>
      <div class="actions"><button>اعمل الأكواد</button><a class="btn ghost" href="/api/admin?tab=add&cls=${esc(cls)}">ارجع</a></div>
    </form>`, { tab: "add" });
}

/* ---------- ورقة الأكواد للطباعة (بعد الإضافة أو «كود جديد») ---------- */
export async function batchTab({ sql, q, flash }){
  const ids = String(q.ids || "").split(",").map(Number).filter(Number.isInteger).slice(0, 200);
  const rows = ids.length ? await sql`SELECT id, code, name_ar, class, username FROM students WHERE id = ANY(${ids}::int[])` : [];
  rows.sort((a, b) => ids.indexOf(Number(a.id)) - ids.indexOf(Number(b.id)));
  const host = HOST;
  return page("الأكواد", `
    ${rows.some(s => s.username) ? `<h1 class="noprint">${rows.length === 1 ? "حساب الطالب" : "حسابات " + count(rows.length, "طالب", "طالب واحد", "طالبين", "طلاب")}</h1>
    <p class="note noprint">اطبع الورقة دي وقصّها، أو ابعت لكل طالب اسم المستخدم بتاعه وكلمة المرور. كل طالب يفتح <b dir="ltr">${host}</b> ويدخل بيهم.</p>
    <div class="scroll noprint" style="margin-bottom:12px"><table><tr><th>الاسم</th><th>الفصل</th><th>اسم المستخدم</th></tr>${rows.map(s => `<tr><td>${esc(s.name_ar)}</td><td>${esc(s.class)}</td><td dir="ltr" style="text-align:right">${esc(s.username || "—")}</td></tr>`).join("")}</table></div>`
    : `<h1 class="noprint">${rows.length === 1 ? "كود الطالب" : "أكواد " + count(rows.length, "طالب", "طالب واحد", "طالبين", "طلاب")}</h1>
    <p class="note noprint">اطبع الورقة دي وقصّها، أو ابعت لكل طالب كوده. كل طالب يفتح <b dir="ltr">${host}</b> ويكتب الكود.</p>`}
    <div class="actions noprint"><button type="button" onclick="print()">اطبع</button><a class="btn ghost" href="/api/admin?tab=students${rows[0] ? "&cls=" + esc(rows[0].class) : ""}">ارجع للطلاب</a></div>
    <div class="sheet" style="margin-top:14px">${rows.map(slip).join("")}</div>`,
    { tab: "batch", flash });
}

/* ---------- ملف الطالب ---------- */
export async function studentTab({ sql, q, flash, bad }){
  const id = Number(q.id);
  const [s] = Number.isInteger(id) ? await sql`SELECT * FROM students WHERE id = ${id}` : [];
  if (!s) return page("الطالب", `<h1>الطالب ده مش موجود</h1><p><a href="/api/admin?tab=students">ارجع للطلاب</a></p>`, { tab: "student" });
  const devices = await sql`SELECT id, label, first_seen, last_seen, removed_at FROM student_devices WHERE student_id = ${id} ORDER BY first_seen, id`;
  const active = devices.filter(d => !d.removed_at);
  const progress = await sql`SELECT lesson, data, updated_at FROM progress WHERE student_id = ${id}`;
  const ev = await sql`SELECT lesson, COUNT(*) FILTER (WHERE kind = 'lesson') AS opens, COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor, MAX(ts) AS last
    FROM events WHERE student_id = ${id} AND lesson IS NOT NULL AND lesson <> 'home' GROUP BY lesson`;
  const done = await sql`SELECT lesson, detail, ts FROM events WHERE student_id = ${id} AND kind = 'groupdone' ORDER BY ts DESC LIMIT 80`;
  const chats = await sql`SELECT id, ts, device, student_id, name, lesson, place, context, message, reply, correction, seen_at, model, input_tokens, output_tokens
    FROM tutor_log WHERE student_id = ${id} ORDER BY ts DESC LIMIT 200`;
  const notes = await sql`SELECT id, ts, device, student_id, name, message, place, reply, seen_at, re_kind, re_id, re_text FROM feedback WHERE student_id = ${id} ORDER BY ts DESC LIMIT 60`;
  const [mc] = await sql`SELECT COUNT(*)::int AS n, COUNT(*) FILTER (WHERE NOT from_teacher AND seen_at IS NULL)::int AS fresh, MAX(ts) AS last FROM teacher_chat WHERE student_id = ${id}`;
  const who = await whoFor(sql, [...chats, ...notes]);
  const back = `/api/admin?tab=student&id=${id}`;

  // الدروس: من التقدّم اللي على السيرفر (أحسن درجة وعدد المحاولات) ومن العدّاد (مرات الفتح وكل درجة خدها)
  const P = new Map(progress.map(r => [r.lesson, r.data])), E = new Map(ev.map(r => [r.lesson, r]));
  const ids = Object.keys(LESSONS).filter(l => P.has(l) || E.has(l)).concat([...new Set([...P.keys(), ...E.keys()])].filter(l => !LESSONS[l]));
  const lessonBlock = l => {
    const p = P.get(l) || {}, e = E.get(l), meta = lessonMeta(l), items = [];
    if (meta.hasDiscover) items.push(`<li><b>اكتشف القاعدة:</b> ${p.discoverDone ? "خلّصها" : p.discoverAt ? `وصل لحد الخطوة ${AR(p.discoverAt + 1)}` : "لسه"}</li>`);
    const groups = Object.entries(p.groups || p.verses || {}).sort((a, b) => meta.groupIndex(a[0]) - meta.groupIndex(b[0]));
    for (const [g, st] of groups) {
      const total = meta.groups[meta.groupIndex(g)]?.questions?.length;
      const scores = done.filter(r => r.lesson === l && String(r.detail || "").split(":")[0] === g).map(r => AR(String(r.detail).split(":")[1] || "").replace("/", " من ")).reverse();
      items.push(`<li><b>${esc(meta.groupName(g))}:</b> ${st.best != null ? `أحسن درجة ${AR(st.best)}${total ? " من " + AR(total) : ""}` : st.done ? "خلّصه" : "بدأها"}${st.attempts ? ` · ${count(st.attempts, "محاولة", "محاولة واحدة", "محاولتين", "محاولات")}` : ""}${scores.length ? ` <span class="note">(الدرجات: ${scores.join(" ، ")})</span>` : ""}</li>`);
    }
    return `<div class="today"><h3>${esc(lessonName(l))}</h3><p class="note">${e ? `${Number(e.opens) ? `فتحه ${count(e.opens, "مرة", "مرة واحدة", "مرتين", "مرات")} · ` : ""}آخر مرة ${esc(ago(e.last))}${Number(e.tutor) ? ` · سأل المعلم الآلي ${count(e.tutor, "سؤال", "سؤال واحد", "سؤالين", "أسئلة")}` : ""}` : ""}</p>${items.length ? `<ul>${items.join("")}</ul>` : ""}</div>`;
  };
  const blocked = s.status === "blocked";
  return page(s.name_ar, `
    <p class="note noprint"><a href="/api/admin?tab=students&cls=${esc(s.class)}">→ طلاب ${esc(s.class)}</a></p>
    <h1>${esc(s.name_ar)} <span class="tag gray">${esc(s.class)}</span> ${blocked ? `<span class="tag off">موقوف</span>` : ""}</h1>
    <p class="note">${esc(s.name_en)} · الكود <span class="code">${esc(s.code)}</span> · اتضاف ${esc(day(s.created_at))} · آخر دخول: ${esc(devices.length ? ago(s.last_seen) : "لسه ما دخلش")}</p>
    <div class="actions noprint">
      <a class="btn small" href="/api/admin?tab=chat&id=${id}">راسله</a>
      <a class="btn ghost small" href="/api/admin?tab=batch&ids=${id}">اطبع الكود</a>
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="${blocked ? "allow" : "block"}"><input type="hidden" name="id" value="${id}">
        <button class="small ${blocked ? "" : "danger"}"${blocked ? "" : ` onclick="return confirm(${jsq("توقف " + s.name_ar + "؟ هيطلع من المنصة على طول ومش هيقدر يدخل لحد ما تسمح له.")})"`}>${blocked ? "اسمح له يدخل تاني" : "وقّف الطالب"}</button></form>
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="newcode"><input type="hidden" name="id" value="${id}">
        <button class="small warn" onclick="return confirm(${jsq("تعمل كود جديد لـ " + s.name_ar + "؟ الكود القديم هيبطل، وهيطلع من كل أجهزته، ويدخل بالجديد على جهازين.")})">كود جديد</button></form>
    </div>

    ${await studentDay(sql, s, q)}

    ${accountBlock(s)}

    <h2>الأجهزة (${AR(active.length)} من ${AR(MAX_DEVICES)})</h2>
    <p class="note">الكود بيشتغل على جهازين بس. لو الطالب غيّر موبايله، امسح الجهاز القديم وهيقدر يدخل من الجديد.</p>
    ${devices.length ? `<div class="scroll"><table><tr><th>الجهاز</th><th>أول دخول</th><th>آخر دخول</th><th></th></tr>${devices.map((d, i) => `<tr${d.removed_at ? ' style="opacity:.55"' : ""}>
      <td>${esc(d.label || "جهاز")} <span class="note">#${AR(i + 1)}</span></td><td>${esc(when(d.first_seen))}</td><td>${esc(ago(d.last_seen))}</td>
      <td>${d.removed_at ? `<span class="tag gray">اتمسح ${esc(day(d.removed_at))}</span>` : `<form method="post" action="/api/admin" style="margin:0"><input type="hidden" name="action" value="device_remove"><input type="hidden" name="id" value="${id}"><input type="hidden" name="dev" value="${d.id}"><button class="small ghost" onclick="return confirm('تمسح الجهاز ده؟ هيطلع منه، ويقدر يدخل من جهاز تاني مكانه.')">امسح</button></form>`}</td></tr>`).join("")}</table></div>`
      : `<p class="note">لسه ما دخلش بالكود من أي جهاز.</p>`}

    <h2>الدروس والدرجات</h2>
    ${ids.length ? ids.map(lessonBlock).join("") : `<p class="note">لسه ما فتحش أي درس بالكود.</p>`}

    <h2>النماذج الاسترشادية</h2>
    ${await studentGuidance(sql, id)}

    <h2>المراسلة</h2>
    <p class="note">${mc.n ? `${count(mc.n, "رسالة", "رسالة واحدة", "رسالتين", "رسايل")} بينكم، آخرها ${esc(ago(mc.last))}${mc.fresh ? ` · <span class="tag new">${count(mc.fresh, "رسالة جديدة", "رسالة جديدة", "رسالتين جداد", "رسايل جديدة")}</span>` : ""}. <a href="/api/admin?tab=chat&id=${id}">افتح المحادثة</a>` : `لسه مفيش رسايل بينكم. <a href="/api/admin?tab=chat&id=${id}">ابعتله رسالة</a>`}</p>

    <h2>رسايله ليك (${AR(notes.length)})</h2>
    ${notes.length ? notes.map(n => noteHtml(n, { who, back })).join("") : `<p class="note">مبعتش رسايل.</p>`}

    <h2>أسئلته للمعلم الآلي (${AR(chats.length)})</h2>
    ${chats.length ? chats.map(c => chatHtml(c, { who, back, full: true })).join("") : `<p class="note">مسألش المعلم الآلي.</p>`}

    <h2>تعديل بياناته</h2>
    <form method="post" action="/api/admin" class="panel noprint"><input type="hidden" name="action" value="edit"><input type="hidden" name="id" value="${id}">
      <div class="row"><div><label for="ar">الاسم بالعربي</label><input id="ar" name="name_ar" value="${esc(s.name_ar)}" maxlength="80" required></div>
        <div><label for="en">الاسم بالإنجليزي</label><input id="en" name="name_en" value="${esc(s.name_en)}" dir="ltr" maxlength="60"></div>
        <div class="shrink"><label for="cls">الفصل</label><select id="cls" name="cls">${classOptions(s.class)}</select></div></div>
      <p class="note">تغيير الاسم بالإنجليزي مش بيغيّر الكود. لو عايز الكود يتغيّر، دوس «كود جديد».</p>
      <div class="actions"><button>احفظ</button></div></form>
    <form method="post" action="/api/admin" class="panel danger-zone noprint"><input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${id}">
      <p class="note" style="margin-top:0">${devices.length ? "مسح الطالب بيمسح كوده وأجهزته ودرجاته ومحادثاته مع المعلم الآلي ورسايله ومراسلتك معاه وحلول النماذج خالص، ومفيش رجوع فيه. لو عايز تمنعه من الدخول بس، دوس «وقّف الطالب» فوق." : "الطالب ده لسه ما دخلش بالكود خالص، فتقدر تمسحه لو اتضاف بالغلط."}</p>
      <button class="small danger" onclick="return confirm(${jsq("تمسح " + s.name_ar + " وكوده" + (devices.length ? " وكل درجاته ومحادثاته ورسايله" : "") + " خالص؟ مفيش رجوع.")})">امسح الطالب</button></form>`,
    { tab: "student", flash, bad });
}

/* ---------- تصدير Excel (CSV بـ BOM عشان العربي يظهر صح) ---------- */
export async function csv({ sql, q, res }){
  const cls = ALL_CLASSES.includes(q.cls) ? q.cls : "";
  const rows = (await allStudents(sql)).filter(s => !cls || s.class === cls);
  const cell = v => { let t = String(v ?? ""); if (/^[=+\-@]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const lines = [["الاسم", "الاسم بالإنجليزي", "الفصل", "الكود", "اسم المستخدم", "الحالة", "الأجهزة", "آخر دخول"].map(cell).join(",")]
    .concat(rows.map(s => [s.name_ar, s.name_en, s.class, s.code, s.username || "", s.status === "blocked" ? "موقوف" : Number(s.devs_ever) ? "شغال" : "لسه ما دخلش", s.devs,
      s.last_seen ? new Date(s.last_seen).toLocaleString("en-GB", { timeZone: "Africa/Cairo" }) : ""].map(cell).join(",")));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="bayan-students${cls ? "-" + cls : ""}.csv"`);
  return res.status(200).send("﻿" + lines.join("\r\n"));
}

/* ---------- الأزرار (كلها POST وبعدها بيرجع للصفحة) ---------- */
// بترجّع { to, flash, bad } أو { html } (معاينة الفصل)
export async function studentAction(action, { sql, f }){
  if (!["add_one", "bulk_create", "edit", "block", "allow", "newcode", "device_remove", "delete", "delete_class"].includes(action)) return null;
  const id = Number(f("id"));
  const one = async () => { const [s] = Number.isInteger(id) ? await sql`SELECT * FROM students WHERE id = ${id}` : []; return s; };
  const profile = `/api/admin?tab=student&id=${id}`;

  if (action === "add_one" || action === "bulk_create") {
    const cls = ALL_CLASSES.includes(f("cls")) ? f("cls") : null;
    if (!cls) return { to: "/api/admin?tab=add", flash: "اختار الفصل.", bad: true };
    const list = action === "add_one" ? [{ ar: f("name_ar"), en: f("name_en") }]
      : Array.from({ length: Math.min(Number(f("n")) || 0, 80) }, (_, i) => (f("on_" + i) ? { ar: f("ar_" + i), en: f("en_" + i) } : null)).filter(Boolean);
    const taken = new Set(), made = [];
    for (const x of list) {
      const ar = cleanAr(x.ar);
      if (!ar) continue;
      const en = cleanEn(x.en) || suggestEn(ar) || "Student";
      const code = await uniqueCode(sql, en, taken);
      const [row] = await sql`INSERT INTO students (code, name_ar, name_en, class) VALUES (${code}, ${ar}, ${en}, ${cls}) RETURNING id`;
      made.push(Number(row.id));
    }
    if (!made.length) return { to: "/api/admin?tab=add&cls=" + cls, flash: "مفيش أسامي تتضاف.", bad: true };
    return { to: "/api/admin?tab=batch&ids=" + made.join(","), flash: made.length === 1 ? "اتضاف الطالب، وده كوده." : "اتضاف " + count(made.length, "طالب", "طالب واحد", "طالبين", "طلاب") + "، ودي أكوادهم." };
  }

  // مسح فصل كامل: لازم المعلم يكتب اسم الفصل في الخانة، زيادة على confirm في الصفحة
  if (action === "delete_class") {
    const cls = ALL_CLASSES.includes(f("cls")) ? f("cls") : null;
    if (!cls) return { to: "/api/admin?tab=students", flash: "الفصل ده مش معروف.", bad: true };
    if (f("confirm").trim().toUpperCase() !== cls) return { to: "/api/admin?tab=students&cls=" + cls, flash: `اكتب ${cls} في الخانة بالظبط عشان الفصل يتمسح. ماتمسحش حاجة.`, bad: true };
    const ids = (await sql`SELECT id FROM students WHERE class = ${cls}`).map(r => Number(r.id));
    if (!ids.length) return { to: "/api/admin?tab=students&cls=" + cls, flash: `مفيش طلاب في ${cls}.`, bad: true };
    await wipeStudents(sql, ids);
    return { to: "/api/admin?tab=students", flash: `اتمسح فصل ${cls} كله (${count(ids.length, "طالب", "طالب واحد", "طالبين", "طلاب")}).` };
  }

  const s = await one();
  if (!s) return { to: "/api/admin?tab=students", flash: "الطالب ده مش موجود.", bad: true };

  if (action === "edit") {
    const ar = cleanAr(f("name_ar")), en = cleanEn(f("name_en")) || s.name_en, cls = ALL_CLASSES.includes(f("cls")) ? f("cls") : s.class;
    if (!ar) return { to: profile, flash: "الاسم بالعربي مينفعش يبقى فاضي.", bad: true };
    await sql`UPDATE students SET name_ar = ${ar}, name_en = ${en}, class = ${cls} WHERE id = ${id}`;
    return { to: profile, flash: "اتحفظت بياناته." };
  }
  if (action === "block") { await sql`UPDATE students SET status = 'blocked' WHERE id = ${id}`; return { to: profile, flash: "الطالب اتوقف، وهيطلع من المنصة أول ما يفتح أي صفحة." }; }
  if (action === "allow") { await sql`UPDATE students SET status = 'active' WHERE id = ${id}`; return { to: profile, flash: "الطالب يقدر يدخل تاني بنفس الكود." }; }
  if (action === "newcode") {
    const code = await uniqueCode(sql, s.name_en);
    await sql`UPDATE students SET code = ${code}, ver = ver + 1 WHERE id = ${id}`;
    await sql`UPDATE student_devices SET removed_at = now() WHERE student_id = ${id} AND removed_at IS NULL`;
    return { to: "/api/admin?tab=batch&ids=" + id, flash: "اتعمل كود جديد، والقديم بطل وكل أجهزته طلعت. ده الكود الجديد." };
  }
  if (action === "device_remove") {
    const dev = Number(f("dev"));
    if (Number.isInteger(dev)) await sql`UPDATE student_devices SET removed_at = now() WHERE id = ${dev} AND student_id = ${id} AND removed_at IS NULL`;
    return { to: profile, flash: "اتمسح الجهاز. الطالب يقدر يدخل من جهاز تاني مكانه." };
  }
  if (action === "delete") {
    // أي طالب بيتمسح بكل حاجته (طلب المعلم ١٩ ديسمبر؛ قبلها كان اللي لسه ما دخلش وطلاب التجربة بس)
    await wipeStudents(sql, [id]);
    return { to: "/api/admin?tab=students&cls=" + s.class, flash: `اتمسح ${s.name_ar}.` };
  }
  return null;
}
