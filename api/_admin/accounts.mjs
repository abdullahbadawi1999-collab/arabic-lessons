// «حسابات الطلاب» (طلب المعلم ٢١ ديسمبر): كل طالب بقى بيدخل باسم مستخدم وكلمة مرور بدل الكود.
// - رفع الشيت: المعلم بيلزق الشيت من Excel (أو بيختار الملف)، والصفحة بتطابق كل صف بطالب موجود (بالكود لو فيه،
//   أو بالاسم والفصل)، ويراجع المطابقة قبل ما الحسابات تتحفظ. اللي مش موجود يقدر يضيفه طالب جديد.
// - في ملف الطالب: اسم المستخدم، و«كلمة مرور جديدة» لو نسيها (بتظهر للمعلم مرة واحدة).
// كلمات المرور بتتحفظ متشفّرة (hashPass)، فمحدش يقدر يقراها بعد كده، حتى المعلم. اللي داخل فعلًا بيفضل داخل.
import { esc, AR, page, ALL_CLASSES, count } from "./ui.mjs";
import { suggestEn, uniqueCode } from "./names.mjs";
import { randomInt } from "node:crypto";
import { hashPass, normUser, normPass, randomPass } from "../_auth.mjs";

const MAX_ROWS = 400;
const jsq = s => esc(JSON.stringify(String(s)));

// الاسم بالعربي من غير تشكيل، والهمزات والتاء المربوطة والألف المقصورة حاجة واحدة، عشان «أحمد» = «احمد»
export function normName(s){
  return String(s || "").normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\u0621-\u064Aa-zA-Z0-9 ]/g, " ")
    .replace(/(^|\s)(عبد|ابو)\s+/g, "$1$2")
    .replace(/\s+/g, " ").trim().toLowerCase();
}
const digits = s => String(s ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0);
// «3 a» و«٣A» و«3/A» → 3A
const normClass = s => { const c = digits(s).toUpperCase().replace(/[\s/\\\-_.]/g, ""); return ALL_CLASSES.includes(c) ? c : ""; };

// شيت Excel ملزوق (بالتاب) أو CSV (بالفاصلة أو ;)، وبيفهم الخانات اللي بين علامتين تنصيص
export function parseSheet(text){
  text = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = text.split("\n").find(l => l.trim()) || "";
  const sep = first.includes("\t") ? "\t" : (first.split(";").length > first.split(",").length ? ";" : ",");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"' && cell === "") { q = true; continue; }
    if (ch === sep) { row.push(cell); cell = ""; continue; }
    if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
    cell += ch;
  }
  row.push(cell); rows.push(row);
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

// أنهي عمود فيه إيه: من عناوين أول صف، ولو مفيش عناوين من شكل اللي جوه العمود
const HEAD = {
  user: /اسم\s*المستخدم|المستخدم|يوزر|user|login/i,
  pass: /كلم[ةه]\s*(المرور|السر|السر)|الرقم\s*السري|باسو?ورد|الباسورد|pass|pwd/i,
  code: /^(ال)?كود$|الرمز|^code$/i,
  cls: /الفصل|الصف|فصل|class|section/i,
  name: /اسم|الطالب|name/i,
};
export function columns(rows){
  const head = rows[0] || [], roles = {};
  head.forEach((h, i) => {
    for (const k of ["user", "pass", "code", "cls", "name"]) if (roles[k] == null && HEAD[k].test(h)) { roles[k] = i; break; }
  });
  if (roles.user != null && (roles.pass != null || roles.name != null || roles.code != null)) return { roles, body: rows.slice(1), header: true };
  // من غير عناوين: العمود العربي = الاسم، و3A… = الفصل، وأول عمودين إنجليزي/أرقام = اسم المستخدم وكلمة المرور
  const sample = rows.slice(0, 30), n = Math.max(...rows.map(r => r.length));
  const r2 = {}, ascii = [];
  for (let i = 0; i < n; i++) {
    const vals = sample.map(r => r[i] || "").filter(Boolean);
    if (!vals.length) continue;
    if (r2.cls == null && vals.every(v => normClass(v))) r2.cls = i;
    else if (r2.name == null && vals.filter(v => /[\u0621-\u064A]/.test(v)).length > vals.length / 2) r2.name = i;
    else if (vals.every(v => !/\s/.test(v))) ascii.push(i);
  }
  [r2.user, r2.pass] = ascii;
  return { roles: r2, body: rows, header: false };
}

// اسم المستخدم لو رقم: Excel ساعات بيكتبه 5.143729294E9 أو 5143729294.0. لو الرقم اتقص (5.14E+09) بيرجع null
export function fixNumber(v){
  v = String(v ?? "").trim();
  const m = v.match(/^(\d)(?:\.(\d+))?e\+?(\d+)$/i);
  if (m) { const frac = m[2] || "", exp = Number(m[3]); return frac.length < exp ? null : m[1] + frac.slice(0, exp) + (frac.length > exp ? "." + frac.slice(exp) : ""); }
  return /^\d+\.0+$/.test(v) ? v.replace(/\.0+$/, "") : v;
}

// كل صف: مين الطالب ده؟ بالكود الأول، وبعدين الاسم بالظبط، وبعدين الاسم من أوله (اسم أطول أو أقصر بنفس البداية).
// على مرتين: الكود والاسم بالظبط الأول، وبعدين الأسامي القريبة، عشان الاسم القريب مياخدش طالب ليه صف بالظبط.
// والاسم القريب لازم يبقى طالب واحد بس، والطالب ده يطابق صف واحد بس في الشيت (لو اسمه في المنصة كلمتين وفيه صفين بيبدأوا بيهم، المعلم يختار).
export function matchRows(rows, roles, students){
  const byCode = new Map(students.map(s => [String(s.code).toLowerCase(), s]));
  const N = new Map(students.map(s => [s.id, normName(s.name_ar)]));
  const pre = (a, b) => { const v = a.split(" "), w = b.split(" "), k = Math.min(v.length, w.length); return k >= 2 && v.slice(0, k).join(" ") === w.slice(0, k).join(" "); };
  const used = new Set(), out = [];
  rows.slice(0, MAX_ROWS).forEach(r => {
    const get = k => (roles[k] != null ? r[roles[k]] || "" : "");
    const name = get("name").replace(/\s+/g, " ").trim(), cls = normClass(get("cls")), code = get("code").toLowerCase().replace(/[^a-z0-9]/g, "");
    const fixed = fixNumber(get("user"));
    const row = { name, nn: normName(name), clsRaw: get("cls"), cls, user: fixed == null ? "" : normUser(fixed), userCut: fixed == null ? get("user") : "", pass: normPass(fixNumber(get("pass")) ?? get("pass")), code, sid: null, how: "none", note: "" };
    if (!name && !row.user && !row.pass) return;
    row.pool = students.filter(s => (cls ? s.class === cls : s.class !== "TEST"));
    out.push(row);
  });
  const take = (row, id, how) => { if (used.has(id)) { row.note = "نفس الطالب في صف تاني فوق"; return; } used.add(id); row.sid = id; row.how = how; };
  for (const row of out) {
    if (row.code && byCode.has(row.code)) { take(row, byCode.get(row.code).id, "code"); continue; }
    if (!row.name) continue;
    const exact = row.pool.filter(s => N.get(s.id) === row.nn);
    if (exact.length === 1) take(row, exact[0].id, "exact");
    else if (exact.length > 1) row.note = "فيه أكتر من طالب بنفس الاسم";
  }
  for (const row of out) {
    if (row.sid != null || row.note || !row.name) continue;
    const cand = row.pool.filter(s => !used.has(s.id) && pre(N.get(s.id), row.nn));
    if (cand.length > 1) { row.note = "فيه أكتر من طالب اسمه بيبدأ كده"; continue; }
    if (cand.length !== 1) continue;
    const s = cand[0];
    if (out.filter(o => o.sid == null && o.name && (!o.cls || o.cls === s.class) && pre(N.get(s.id), o.nn)).length > 1) { row.note = "اسمه في المنصة بيطابق أكتر من صف"; continue; }
    take(row, s.id, "near");
  }
  out.forEach(r => { delete r.pool; delete r.nn; });
  return out;
}

/* ---------- الصفحة: رفع الشيت ---------- */
export async function accountsTab({ sql, flash, bad, sheet = "", defpass = "" }){
  const left = await sql`SELECT class, COUNT(*)::int AS n FROM students WHERE pass_hash IS NULL GROUP BY class ORDER BY class`;
  const [len] = await sql`SELECT length(username)::int AS l FROM students WHERE username ~ '^[0-9]+$' GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1`;
  const [c] = await sql`SELECT COUNT(*)::int AS all_n, COUNT(*) FILTER (WHERE pass_hash IS NOT NULL)::int AS acc,
      COUNT(*) FILTER (WHERE pass_changed_at IS NOT NULL)::int AS changed FROM students WHERE class <> 'TEST'`;
  return page("حسابات الطلاب", `
    <p class="note noprint"><a href="/api/admin?tab=students">→ الطلاب</a></p>
    <h1>حسابات الطلاب (اسم مستخدم وكلمة مرور)</h1>
    <p class="note">${c.acc ? `${count(c.acc, "طالب", "طالب واحد", "طالبين", "طلاب")} من ${AR(c.all_n)} عندهم حساب، و${c.changed ? count(c.changed, "طالب", "طالب واحد", "طالبين", "طلاب") + (c.changed === 1 ? " غيّر" : " غيّروا") + " كلمة المرور بنفسه" + (c.changed === 1 ? "" : "م") : "محدش غيّر كلمة المرور لسه"}.` : `لسه محدش عنده حساب، والطلاب بيدخلوا بالكود.`}
      أول ما الطالب ياخد حساب، صفحة الدخول بتطلب منه اسم المستخدم وكلمة المرور، والكود بتاعه بيبطل يدخّل. اللي داخل دلوقتي بيفضل داخل، ومش هيحس بحاجة.</p>
    <h2>ارفع الشيت</h2>
    <form method="post" action="/api/admin" class="panel"><input type="hidden" name="action" value="accounts_preview">
      <label for="file">اختار ملف الشيت (Excel أو CSV)</label>
      <input id="file" type="file" accept=".xlsx,.xls,.csv,.tsv,.txt">
      <p class="note" id="file-st">أو افتح الشيت في Excel، علّم الجدول كله بالعناوين (Ctrl+A)، وانسخه (Ctrl+C)، والزقه هنا.</p>
      <label for="sheet">الشيت</label>
      <textarea id="sheet" name="sheet" rows="10" dir="auto" placeholder="الاسم&#9;الفصل&#9;اسم المستخدم&#9;كلمة المرور&#10;أحمد محمد علي&#9;3A&#9;ahmed.ali&#9;483920" required>${esc(sheet)}</textarea>
      <div class="row"><div><label for="defpass">كلمة مرور واحدة للكل</label><input id="defpass" name="defpass" value="${esc(defpass)}" dir="ltr" maxlength="100" autocomplete="off" placeholder="مثلًا 00000000"></div></div>
      <p class="note">لازم يبقى فيه عمود لـ «اسم المستخدم»، وعمود للاسم أو للكود عشان أعرف مين ده. لو الشيت مافيهوش عمود «كلمة المرور» (أو فيه خانات فاضية)، اكتب كلمة المرور اللي هتبقى للكل في الخانة دي، وكل طالب يغيّرها بعد ما يدخل. عمود «الفصل» بيخلّي المطابقة أدق. هتشوف المطابقة الأول قبل ما أي حاجة تتحفظ.</p>
      <div class="actions"><button>اعرض المطابقة</button></div>
    </form>
    <h2>طلاب لسه مالهمش حساب</h2>
    ${left.length ? `<p class="note">${left.map(r => `${esc(r.class)}: ${count(r.n, "طالب", "طالب واحد", "طالبين", "طلاب")}`).join(" · ")}. دول بيدخلوا بالكود لحد ما يبقى لهم حساب. لو مش في الشيت (زي طلاب 3Z)، اعمل لهم حسابات من هنا: كل واحد ياخد اسم مستخدم أرقام عشوائي، وكلهم نفس كلمة المرور، وبعدها هتظهر لك ورقة بأساميهم وأسماء المستخدمين تطبعها أو تبعتها لهم.</p>
    <form method="post" action="/api/admin" class="panel" onsubmit="return confirm('تعمل حسابات لكل طلاب الفصل ده اللي مالهمش حساب؟')"><input type="hidden" name="action" value="accounts_auto">
      <div class="row"><div class="shrink"><label for="acls">الفصل</label><select id="acls" name="cls">${left.map(r => `<option value="${esc(r.class)}"${r.class === "3Z" ? " selected" : ""}>${esc(r.class)} (${AR(r.n)})</option>`).join("")}</select></div>
        <div class="shrink"><label for="adig">عدد أرقام اسم المستخدم</label><input id="adig" name="digits" type="number" min="6" max="14" value="${len ? len.l : 10}" dir="ltr" style="width:90px"></div>
        <div><label for="apw">كلمة المرور للكل</label><input id="apw" name="password" dir="ltr" maxlength="100" autocomplete="off" required placeholder="مثلًا 00000000"></div>
        <div class="shrink"><button>اعمل لهم حسابات</button></div></div>
      <p class="note">${len ? `عدد الأرقام زي أسامي المستخدمين اللي عند زمايلهم (${AR(len.l)}).` : ""}</p>
    </form>` : `<p class="note">كل الطلاب عندهم حسابات.</p>`}
    <script>
    (function(){
      const file = document.getElementById("file"), box = document.getElementById("sheet"), st = document.getElementById("file-st");
      const load = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      file.addEventListener("change", async () => {
        const f = file.files[0]; if (!f) return;
        st.textContent = "بقرا الملف…";
        try {
          const buf = await f.arrayBuffer();
          if (/\\.xlsx?$/i.test(f.name)) {
            if (!window.XLSX) await load("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js");
            const wb = XLSX.read(buf, { type: "array" });
            box.value = XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { FS: "\\t", blankrows: false, rawNumbers: true });
          } else {
            let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder("windows-1256").decode(buf); }
            box.value = t;
          }
          st.textContent = "اتقرا الملف (" + f.name + "). راجعه تحت ودوس «اعرض المطابقة».";
        } catch (e) { st.textContent = "مقدرتش أقرا الملف ده. افتحه في Excel وانسخ الجدول والزقه في الخانة."; }
      });
    })();
    </script>`, { tab: "accounts", flash, bad });
}

/* ---------- المعاينة: كل صف ومين الطالب بتاعه ---------- */
export async function accountsPreview({ sql, f }){
  const students = (await sql`SELECT id, code, name_ar, class, username, pass_hash IS NOT NULL AS has_pass FROM students ORDER BY class, name_ar`).map(s => ({ ...s, id: Number(s.id) }));
  const rows = parseSheet(f("sheet"));
  const defpass = normPass(f("defpass"));
  const back = msg => accountsTab({ sql, flash: msg, bad: true, sheet: f("sheet"), defpass: f("defpass") });
  if (!rows.length) return back("الشيت فاضي. الزق الجدول الأول.");
  const { roles, body, header } = columns(rows);
  if (roles.user == null) return back("مش لاقي عمود «اسم المستخدم». خلّي أول صف فيه عناوين الأعمدة.");
  if (roles.pass == null && !defpass) return back("الشيت مافيهوش عمود «كلمة المرور». اكتب كلمة مرور واحدة للكل في الخانة اللي تحت الشيت.");
  if (roles.name == null && roles.code == null) return back("مش لاقي عمود الاسم ولا الكود، فمش هعرف كل صف لمين. ضيف عمود «الاسم».");
  const list = matchRows(body, roles, students);
  if (!list.length) return back("مفيش صفوف في الشيت.");
  list.forEach(r => { if (!r.pass) r.pass = defpass; });
  const byId = new Map(students.map(s => [s.id, s]));
  // اسم المستخدم مكرر في الشيت، أو مع طالب تاني في المنصة
  const seen = new Map(); list.forEach(r => r.user && seen.set(r.user, (seen.get(r.user) || 0) + 1));
  const taken = new Map(students.filter(s => s.username).map(s => [s.username, s.id]));
  const st = { code: ["", "بالكود"], exact: ["", "بالاسم"], near: ["new", "اسم قريب، راجعه"], none: ["off", "مش لاقيه"] };
  const opt = (s, sel) => `<option value="${s.id}"${sel ? " selected" : ""}>${esc(s.name_ar)} · ${esc(s.class)}</option>`;
  const ok = list.filter(r => r.sid != null).length;
  const cols = Object.entries(roles).filter(([, i]) => i != null).map(([k, i]) => `${{ name: "الاسم", cls: "الفصل", user: "اسم المستخدم", pass: "كلمة المرور", code: "الكود" }[k]}: العمود ${AR(i + 1)}`).join(" · ");
  return page("مراجعة الحسابات", `
    <h1>مراجعة الحسابات (${AR(list.length)} صف)</h1>
    <p class="note">${count(ok, "صف", "صف واحد", "صفين", "صفوف")} اتعرف صاحبه${list.length - ok ? `، و${count(list.length - ok, "صف", "صف واحد", "صفين", "صفوف")} محتاجين تختار الطالب بنفسك (أو «طالب جديد»)` : ""}. اللي جنبه «اسم قريب» اتأكد إنه هو. ${header ? "" : `الشيت مالوش عناوين، فخمّنت الأعمدة: <span dir="auto">${esc(cols)}</span>`}</p>
    <form method="post" action="/api/admin" class="prev" onsubmit="return confirm('تحفظ الحسابات دي؟ اللي عنده حساب قبل كده كلمة مروره هتتغيّر للي في الشيت.')">
      <input type="hidden" name="action" value="accounts_apply"><input type="hidden" name="n" value="${list.length}">
      <div class="scroll"><table><tr><th>#</th><th>في الشيت</th><th>الطالب في المنصة</th><th>اسم المستخدم</th><th>كلمة المرور</th><th></th></tr>
      ${list.map((r, i) => {
        const s = r.sid != null ? byId.get(r.sid) : null, [cl, label] = st[r.how];
        const probs = [];
        if (r.userCut) probs.push(`اسم المستخدم اتقص في Excel (${esc(r.userCut)}): اختار الملف نفسه بدل النسخ، أو كبّر العمود قبل ما تنسخ`);
        else if (!r.user) probs.push("اسم المستخدم فاضي");
        else if (seen.get(r.user) > 1) probs.push("اسم المستخدم متكرر في الشيت");
        else if (taken.has(r.user) && taken.get(r.user) !== r.sid) probs.push("اسم المستخدم ده مع " + esc(byId.get(taken.get(r.user))?.name_ar || "طالب تاني"));
        if (!r.pass) probs.push("كلمة المرور فاضية");
        if (s?.has_pass) probs.push(`<span class="tag gray">عنده حساب، هيتغيّر</span>`);
        return `<tr><td>${AR(i + 1)}</td>
          <td><b>${esc(r.name) || "—"}</b>${r.clsRaw ? ` <span class="tag gray">${esc(r.clsRaw)}</span>` : ""}<input type="hidden" name="name_${i}" value="${esc(r.name)}"><input type="hidden" name="cls_${i}" value="${esc(r.cls)}"></td>
          <td><select name="sid_${i}" data-cls="${esc(r.cls)}" aria-label="الطالب في المنصة للصف ${AR(i + 1)}" style="min-width:210px">
            ${s ? opt(s, true) : ""}<option value=""${s ? "" : " selected"}>— سيبه (متعملوش حساب) —</option>${r.name && r.cls && r.cls !== "TEST" ? `<option value="new">+ ضيفه طالب جديد في ${esc(r.cls)}</option>` : ""}
          </select></td>
          <td><input name="user_${i}" value="${esc(r.user)}" dir="ltr" maxlength="60" style="width:150px" aria-label="اسم المستخدم"></td>
          <td><input name="pass_${i}" value="${esc(r.pass)}" dir="ltr" maxlength="100" style="width:120px" aria-label="كلمة المرور"></td>
          <td><span class="tag ${cl}">${label}</span>${r.note ? ` <span class="note">${esc(r.note)}</span>` : ""}${probs.length ? `<div class="note" style="color:var(--rose)">${probs.join(" · ")}</div>` : ""}</td></tr>`;
      }).join("")}</table></div>
      <div class="actions"><button>احفظ الحسابات</button><a class="btn ghost" href="/api/admin?tab=accounts">ارجع</a></div>
    </form>
    <script>
    // قايمة كل الطلاب بتتحط في الاختيار أول ما تفتحه (عشان الصفحة متبقاش تقيلة)
    (function(){
      const S = ${JSON.stringify(students.map(s => [s.id, s.name_ar, s.class])).replace(/</g, "\\u003c")};
      const fill = sel => {
        if (sel.dataset.full) return; sel.dataset.full = "1";
        const cur = sel.value, cls = sel.dataset.cls, groups = {};
        S.forEach(([id, n, c]) => (groups[c] = groups[c] || []).push([id, n]));
        const order = Object.keys(groups).sort((a, b) => (a === cls ? -1 : b === cls ? 1 : a < b ? -1 : 1));
        order.forEach(c => { const g = document.createElement("optgroup"); g.label = c; groups[c].forEach(([id, n]) => { if (String(id) === cur) return; const o = document.createElement("option"); o.value = id; o.textContent = n + " · " + c; g.appendChild(o); }); sel.appendChild(g); });
        sel.value = cur;
      };
      document.querySelectorAll("select[name^=sid_]").forEach(sel => ["mousedown", "focus", "keydown"].forEach(e => sel.addEventListener(e, () => fill(sel), { once: true })));
    })();
    </script>`, { tab: "accounts" });
}

/* ---------- الأزرار ---------- */
export async function accountAction(action, { sql, f }){
  if (!["accounts_apply", "accounts_auto", "account_set", "account_newpass"].includes(action)) return null;

  // حسابات لطلاب فصل مش في الشيت (زي 3Z): اسم مستخدم أرقام عشوائي (أوله مش صفر)، ونفس كلمة المرور للكل
  if (action === "accounts_auto") {
    const cls = ALL_CLASSES.includes(f("cls")) ? f("cls") : null, pass = normPass(f("password"));
    const digits = Math.min(Math.max(Number(f("digits")) || 10, 6), 14);
    if (!cls || !pass) return { to: "/api/admin?tab=accounts", flash: "اختار الفصل واكتب كلمة المرور.", bad: true };
    const list = (await sql`SELECT id FROM students WHERE class = ${cls} AND pass_hash IS NULL ORDER BY name_ar`).map(r => Number(r.id));
    if (!list.length) return { to: "/api/admin?tab=accounts", flash: `كل طلاب ${cls} عندهم حسابات.`, bad: true };
    const taken = new Set((await sql`SELECT username FROM students WHERE username IS NOT NULL`).map(r => r.username));
    const plan = list.map(id => { let u; do { u = String(randomInt(1, 10)) + Array.from({ length: digits - 1 }, () => randomInt(10)).join(""); } while (taken.has(u)); taken.add(u); return { id, u }; });
    for (let i = 0; i < plan.length; i += 4) await Promise.all(plan.slice(i, i + 4).map(async p => { p.h = await hashPass(pass); }));
    for (const p of plan) await sql`UPDATE students SET username = ${p.u}, pass_hash = ${p.h}, pass_changed_at = NULL WHERE id = ${p.id} AND pass_hash IS NULL`;
    return { to: "/api/admin?tab=batch&ids=" + plan.map(p => p.id).join(","), flash: `اتعمل حساب لـ ${count(plan.length, "طالب", "طالب واحد", "طالبين", "طلاب")} في ${cls}، وكلهم بكلمة المرور اللي كتبتها. دي أسامي المستخدمين: اطبعها أو ابعت لكل واحد بتاعه.` };
  }

  if (action === "accounts_apply") {
    const n = Math.min(Number(f("n")) || 0, MAX_ROWS);
    const students = new Map((await sql`SELECT id, name_ar, class, username FROM students`).map(s => [Number(s.id), s]));
    const owner = new Map([...students.values()].filter(s => s.username).map(s => [s.username, Number(s.id)]));
    const plan = [], skipped = [], users = new Set(), ids = new Set();
    for (let i = 0; i < n; i++) {
      const sid = f("sid_" + i), name = String(f("name_" + i) || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (!sid) continue;
      const user = normUser(f("user_" + i)), pass = normPass(f("pass_" + i)), label = name || "صف " + AR(i + 1);
      if (!user || !pass) { skipped.push(label + " (ناقص اسم المستخدم أو كلمة المرور)"); continue; }
      if (users.has(user)) { skipped.push(label + " (اسم المستخدم متكرر)"); continue; }
      let id = null, cls = null;
      if (sid === "new") { cls = ALL_CLASSES.includes(f("cls_" + i)) ? f("cls_" + i) : null; if (!cls || !name) { skipped.push(label + " (مفيش فصل)"); continue; } }
      else { id = Number(sid); if (!students.has(id)) { skipped.push(label + " (الطالب مش موجود)"); continue; } if (ids.has(id)) { skipped.push(label + " (نفس الطالب مرتين)"); continue; } }
      if (owner.has(user) && owner.get(user) !== id) { skipped.push(label + " (اسم المستخدم ده مع " + (students.get(owner.get(user))?.name_ar || "طالب تاني") + ")"); continue; }
      users.add(user); if (id) ids.add(id);
      plan.push({ id, name, cls, user, pass });
    }
    if (!plan.length) return { to: "/api/admin?tab=accounts", flash: "متحفظش حاجة." + (skipped.length ? " " + skipped.slice(0, 5).join("، ") : ""), bad: true };
    // التشفير بياخد وقت، فأربعة مع بعض
    for (let i = 0; i < plan.length; i += 4) await Promise.all(plan.slice(i, i + 4).map(async p => { p.hash = await hashPass(p.pass); }));
    // لو طالبين بدّلوا أسامي المستخدم بينهم: نفضّي القديم الأول عشان القاعدة متعترضش
    const swap = plan.filter(p => p.id && students.get(p.id).username && students.get(p.id).username !== p.user).map(p => p.id);
    if (swap.length) await sql`UPDATE students SET username = NULL WHERE id = ANY(${swap}::int[])`;
    let made = 0, added = 0;
    for (const p of plan) {
      if (p.id) await sql`UPDATE students SET username = ${p.user}, pass_hash = ${p.hash}, pass_changed_at = NULL WHERE id = ${p.id}`;
      else {
        const en = suggestEn(p.name) || "Student", code = await uniqueCode(sql, en);
        await sql`INSERT INTO students (code, name_ar, name_en, class, username, pass_hash) VALUES (${code}, ${p.name}, ${en}, ${p.cls}, ${p.user}, ${p.hash})`;
        added++;
      }
      made++;
    }
    const msg = `اتعمل حساب لـ ${count(made, "طالب", "طالب واحد", "طالبين", "طلاب")}${added ? ` (منهم ${count(added, "طالب جديد", "طالب جديد", "طالبين جداد", "طلاب جداد")})` : ""}.`
      + (skipped.length ? ` واتساب ${count(skipped.length, "صف", "صف واحد", "صفين", "صفوف")}: ${skipped.slice(0, 6).join("، ")}${skipped.length > 6 ? "…" : ""}` : "");
    return { to: "/api/admin?tab=accounts", flash: msg, bad: false };
  }

  const id = Number(f("id"));
  const [s] = Number.isInteger(id) ? await sql`SELECT id, name_ar, username, pass_hash FROM students WHERE id = ${id}` : [];
  if (!s) return { to: "/api/admin?tab=students", flash: "الطالب ده مش موجود.", bad: true };
  const profile = `/api/admin?tab=student&id=${id}`;

  // اسم المستخدم (وكلمة مرور لو اتكتبت أو لو ماكانش عنده حساب). كلمة المرور الجديدة بتظهر للمعلم مرة واحدة في الرسالة اللي فوق.
  if (action === "account_set") {
    const user = normUser(f("username"));
    if (!user) return { to: profile, flash: "اكتب اسم المستخدم.", bad: true };
    const [other] = await sql`SELECT name_ar FROM students WHERE username = ${user} AND id <> ${id}`;
    if (other) return { to: profile, flash: `اسم المستخدم «${user}» مع ${other.name_ar}. اختار اسم تاني.`, bad: true };
    let pass = normPass(f("password"));
    if (!pass && !s.pass_hash) pass = randomPass();
    if (pass) {
      await sql`UPDATE students SET username = ${user}, pass_hash = ${await hashPass(pass)}, pass_changed_at = NULL, ver = ver + 1 WHERE id = ${id}`;
      return { to: profile, flash: `اتحفظ. اسم المستخدم: ${user} · كلمة المرور: ${pass} — اكتبها أو اديها للطالب دلوقتي، مش هتظهر تاني.` };
    }
    await sql`UPDATE students SET username = ${user} WHERE id = ${id}`;
    return { to: profile, flash: `اتغيّر اسم المستخدم لـ ${user}. كلمة المرور زي ما هي.` };
  }
  if (action === "account_newpass") {
    if (!s.pass_hash) return { to: profile, flash: "الطالب ده لسه ماعندوش حساب.", bad: true };
    const pass = randomPass();
    await sql`UPDATE students SET pass_hash = ${await hashPass(pass)}, pass_changed_at = NULL, ver = ver + 1 WHERE id = ${id}`;
    return { to: profile, flash: `كلمة المرور الجديدة لـ ${s.name_ar}: ${pass} (اسم المستخدم: ${s.username}) — اديهاله دلوقتي، مش هتظهر تاني. خرج من أجهزته وهيدخل بالجديدة.` };
  }
  return null;
}

// قسم «الحساب» في ملف الطالب
export function accountBlock(s){
  const has = !!s.pass_hash;
  return `<h2>الحساب</h2>
    <p class="note">${has ? `بيدخل باسم المستخدم <b dir="ltr">${esc(s.username)}</b>، و${s.pass_changed_at ? "غيّر كلمة المرور بنفسه" : "لسه بكلمة المرور اللي اتدّتله"}. الكود بتاعه مبقاش بيدخّل.` : "لسه بيدخل بالكود. اكتب له اسم مستخدم عشان يبقى له حساب (ولو سبت كلمة المرور فاضية هتتعمل واحدة ٦ أرقام)."}</p>
    <form method="post" action="/api/admin" class="panel noprint"><input type="hidden" name="action" value="account_set"><input type="hidden" name="id" value="${s.id}">
      <div class="row"><div><label for="un">اسم المستخدم</label><input id="un" name="username" value="${esc(s.username || "")}" dir="ltr" maxlength="60" autocomplete="off" required></div>
        <div><label for="pw">كلمة مرور جديدة</label><input id="pw" name="password" dir="ltr" maxlength="100" autocomplete="off" placeholder="${has ? "سيبها فاضية لو مش عايز تغيّرها" : "سيبها فاضية وهتتعمل لوحدها"}"></div>
        <div class="shrink"><button>${has ? "احفظ" : "اعمل الحساب"}</button></div></div>
    </form>
    ${has ? `<form method="post" action="/api/admin" class="noprint"><input type="hidden" name="action" value="account_newpass"><input type="hidden" name="id" value="${s.id}">
      <button class="small warn" onclick="return confirm(${jsq("تعمل كلمة مرور جديدة لـ " + s.name_ar + "؟ القديمة هتبطل، وهيخرج من أجهزته ويدخل بالجديدة.")})">نسي كلمة المرور؟ اعمل له واحدة جديدة</button></form>` : ""}`;
}
