// «نظرة سريعة» و«الإحصائيات» في إدارة منصة بيان. الإحصائيات نفس اللي كانت في صفحة الإحصائيات القديمة، بس بتعدّ طلاب بأكوادهم،
// والأجهزة اللي لسه ما دخلتش بكود (من قبل ١٧ ديسمبر) كل جهاز بيتعد طالب لوحده. أكواد التجربة (TEST) مش بتتعد.
import { LESSONS, costUSD } from "../_db.mjs";
import { esc, AR, page, CLASSES, CLASS_NOTE, lessonName, lessonMeta, count } from "./ui.mjs";
import { money, egp, EGP_RATE, PLACES, testIds } from "./messages.mjs";
import { chatUnreadTotal } from "./chat.mjs";

// تكلفة الذكاء الاصطناعي في المنصة كلها (طلب المعلم ٣٠ ديسمبر): المعلم الآلي (أسئلة الطلاب في الدروس ومناقشة التصحيح، tutor_log)
// وتصحيح النماذج الاسترشادية (guidance_attempts: توكنز كل تصحيح، ولو اتعاد بتتجمع على نفس الحل). «من أول الأكواد» = من يوم ما اتعمل
// أول كود لطالب (المنصة من ساعتها بتتفتح بالكود بس). أكواد التجربة (TEST) وأجهزة claude-test بتتحسب لوحدها ومش داخلة في الأرقام.
const PERIODS = ["today", "week", "month", "codes"];
async function costs(sql, T){
  const [{ start }] = await sql`SELECT MIN(created_at) AS start FROM students WHERE class <> 'TEST'`;
  const S = start || new Date(0);
  const tutor = await sql`SELECT model,
      (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date AS today,
      ts > now() - interval '7 days' AS week,
      date_trunc('month', ts AT TIME ZONE 'Africa/Cairo') = date_trunc('month', now() AT TIME ZONE 'Africa/Cairo') AS month,
      ts >= ${S} AS codes,
      (COALESCE(device, '') LIKE 'claude-test%' OR COALESCE(student_id, 0) = ANY(${T}::int[])) AS test,
      COUNT(*) AS n, SUM(input_tokens) AS inp, SUM(output_tokens) AS outp
    FROM tutor_log WHERE output_tokens IS NOT NULL
    GROUP BY 1, 2, 3, 4, 5, 6`;
  const grade = await sql`SELECT model,
      (t AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date AS today,
      t > now() - interval '7 days' AS week,
      date_trunc('month', t AT TIME ZONE 'Africa/Cairo') = date_trunc('month', now() AT TIME ZONE 'Africa/Cairo') AS month,
      t >= ${S} AS codes, test,
      COUNT(*) AS n, SUM(inp) AS inp, SUM(outp) AS outp
    FROM (SELECT a.ai_model AS model, COALESCE(a.graded_at, a.grading_started_at, a.submitted_at, a.started_at) AS t, s.class = 'TEST' AS test,
        COALESCE(a.input_tokens, 0) AS inp, COALESCE(a.output_tokens, 0) AS outp
      FROM guidance_attempts a JOIN students s ON s.id = a.student_id
      WHERE COALESCE(a.input_tokens, 0) + COALESCE(a.output_tokens, 0) > 0) g
    GROUP BY 1, 2, 3, 4, 5, 6`;
  const sum = (rows, keep) => rows.filter(keep).reduce((a, r) => ({ n: a.n + Number(r.n), usd: a.usd + costUSD(r.model, Number(r.inp), Number(r.outp)) }), { n: 0, usd: 0 });
  const side = rows => ({ ...Object.fromEntries(PERIODS.map(p => [p, sum(rows, r => !r.test && r[p])])),
    test: sum(rows, r => r.test && r.codes), before: sum(rows, r => !r.test && !r.codes) });
  const t = side(tutor), g = side(grade);
  return { start, tutor: t, grade: g, total: k => ({ n: t[k].n + g[k].n, usd: t[k].usd + g[k].usd }) };
}
const card = (n, label, href) => `<${href ? `a href="${href}"` : "div"} class="card"><b>${typeof n === "number" || /^\d+$/.test(String(n)) ? AR(n) : n}</b><span>${label}</span></${href ? "a" : "div"}>`;
const QS = n => count(n, "سؤال", "سؤال واحد", "سؤالين", "أسئلة"), GS = n => count(n, "نموذج", "نموذج واحد", "نموذجين", "نماذج");
const costCard = (b, label, unit) => `<div class="card"><b>${b.n ? money(b.usd) : "—"}</b><span>${label}${b.n ? ` · ${egp(b.usd)}${unit ? ` · ${unit(b.n)}` : ""}` : ""}</span></div>`;
const costCell = (b, unit) => b.n ? `<b>${money(b.usd)}</b><span class="note" style="display:block;margin:0">${egp(b.usd)}${unit ? ` · ${unit(b.n)}` : ""}</span>` : "—";

/* ---------- نظرة سريعة ---------- */
export async function overviewTab({ sql, flash, bad }){
  const T = await testIds(sql);
  // «دخل» = فتح المنصة بكوده (آخر دخول بيتحدّث مع فتح أي صفحة)
  const [act] = await sql`SELECT
      COUNT(*) FILTER (WHERE (last_seen AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date) AS today,
      COUNT(*) FILTER (WHERE last_seen > now() - interval '7 days') AS week
    FROM students WHERE class <> 'TEST'`;
  const [{ tutor_today }] = await sql`SELECT COUNT(*) AS tutor_today FROM tutor_log
    WHERE (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date
      AND (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[])`;
  act.tutor_today = tutor_today;
  const classes = await sql`SELECT s.class, COUNT(*) AS total,
      COUNT(*) FILTER (WHERE s.status = 'blocked') AS blocked,
      COUNT(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM student_devices d WHERE d.student_id = s.id)) AS fresh,
      COUNT(*) FILTER (WHERE s.last_seen > now() - interval '7 days') AS week
    FROM students s WHERE s.class <> 'TEST' GROUP BY s.class`;
  const byClass = new Map(classes.map(r => [r.class, r]));
  const [{ waiting }] = await sql`SELECT COUNT(*) AS waiting FROM feedback WHERE reply IS NULL AND ts > now() - interval '30 days'
    AND (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[])`;
  const chatNew = await chatUnreadTotal(sql);
  const C = await costs(sql, T);
  const total = classes.reduce((a, r) => a + Number(r.total), 0), fresh = classes.reduce((a, r) => a + Number(r.fresh), 0);
  return page("نظرة سريعة", `
    <h1>إدارة منصة بيان</h1>
    <div class="cards" style="margin-top:12px">
      ${card(act.today, "طالب دخل النهارده", "/api/admin?tab=today")}${card(act.week, "طالب دخل في آخر ٧ أيام")}${card(total, "طالب عنده كود", "/api/admin?tab=students")}
      ${card(chatNew, chatNew === 1 ? "رسالة جديدة في المراسلة" : "رسايل جديدة في المراسلة", "/api/admin?tab=messages#chat")}${card(waiting, "رسالة مستنية ردك", "/api/admin?tab=messages&wait=1")}${card(act.tutor_today, "سؤال للمعلم الآلي النهارده", "/api/admin?tab=messages")}
      <a class="card" href="/api/admin?tab=stats#cost"><b>${C.total("month").n ? money(C.total("month").usd) : "—"}</b><span>تكلفة الذكاء الاصطناعي الشهر ده${C.total("month").n ? ` · ${egp(C.total("month").usd)}` : ""}</span></a>
    </div>
    ${fresh ? `<p class="note" style="margin-top:10px"><a href="/api/admin?tab=students&st=new">${count(fresh, "طالب", "طالب واحد", "طالبين", "طلاب")} لسه ما دخلوش بالكود</a>.</p>` : ""}
    <h2>الفصول</h2>
    <div class="scroll"><table><tr><th>الفصل</th><th>الطلاب</th><th>دخلوا الأسبوع ده</th><th>لسه ما دخلوش</th><th>موقوفين</th></tr>
      ${CLASSES.map(c => { const r = byClass.get(c) || { total: 0, week: 0, fresh: 0, blocked: 0 }; return `<tr><td><a href="/api/admin?tab=students&cls=${c}"><b>${c}</b></a>${CLASS_NOTE[c] ? ` <span class="note">${CLASS_NOTE[c]}</span>` : ""}</td>
        <td>${AR(r.total)}</td><td>${AR(r.week)}</td><td>${Number(r.fresh) ? `<a href="/api/admin?tab=students&cls=${c}&st=new">${AR(r.fresh)}</a>` : "٠"}</td><td>${Number(r.blocked) ? `<a href="/api/admin?tab=students&cls=${c}&st=blocked">${AR(r.blocked)}</a>` : "٠"}</td></tr>`; }).join("")}</table></div>
    <div class="actions"><a class="btn" href="/api/admin?tab=add">إضافة طلاب</a><a class="btn ghost" href="/api/admin?tab=stats">الإحصائيات بالتفصيل</a></div>
    <h2>تقارير المستوى</h2>
    <p class="note">هتظهر هنا لما نضيف الامتحانات: بعد كل ٥ امتحانات يحلّهم الطالب، تقرير بالمهارات اللي بيغلط فيها.</p>`,
    { tab: "overview", flash, bad });
}

/* ---------- الإحصائيات ---------- */
export async function statsTab({ sql, flash, bad }){
  const T = await testIds(sql);
  const [tot] = await sql`SELECT
      COUNT(DISTINCT COALESCE('s' || student_id::text, device)) FILTER (WHERE (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date) AS today,
      COUNT(DISTINCT COALESCE('s' || student_id::text, device)) FILTER (WHERE ts > now() - interval '7 days') AS week,
      COUNT(DISTINCT COALESCE('s' || student_id::text, device)) AS ever,
      COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor_all,
      COUNT(*) FILTER (WHERE kind = 'tutor' AND ts > now() - interval '7 days') AS tutor_week,
      COUNT(DISTINCT COALESCE('s' || student_id::text, device)) FILTER (WHERE kind = 'tutor') AS tutor_people,
      MIN(ts) AS since
    FROM events WHERE device NOT LIKE 'claude-test%' AND COALESCE(student_id, 0) <> ALL(${T}::int[])`;
  const lessons = await sql`SELECT lesson,
      COUNT(DISTINCT COALESCE('s' || student_id::text, device)) FILTER (WHERE kind = 'lesson') AS people,
      COUNT(*) FILTER (WHERE kind = 'lesson') AS opens, COUNT(*) FILTER (WHERE kind = 'video') AS videos,
      COUNT(*) FILTER (WHERE kind = 'group') AS groups, COUNT(*) FILTER (WHERE kind = 'exam') AS exams,
      COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor, COUNT(DISTINCT COALESCE('s' || student_id::text, device)) FILTER (WHERE kind = 'tutor') AS tutor_people
    FROM events WHERE lesson IS NOT NULL AND device NOT LIKE 'claude-test%' AND COALESCE(student_id, 0) <> ALL(${T}::int[]) GROUP BY lesson ORDER BY opens DESC`;
  const places = await sql`SELECT detail, COUNT(*) AS n FROM events WHERE kind = 'tutor' AND device NOT LIKE 'claude-test%' AND COALESCE(student_id, 0) <> ALL(${T}::int[]) GROUP BY detail ORDER BY n DESC`;
  const days = await sql`SELECT (ts AT TIME ZONE 'Africa/Cairo')::date AS day, COUNT(DISTINCT COALESCE('s' || student_id::text, device)) AS people, COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor
    FROM events WHERE ts > now() - interval '14 days' AND device NOT LIKE 'claude-test%' AND COALESCE(student_id, 0) <> ALL(${T}::int[]) GROUP BY day ORDER BY day DESC`;
  // ===== النهارده بالتفصيل: كل درس اتفتح كام مرة ومن كام طالب، وعمل فيه إيه بالظبط =====
  const todayRows = await sql`SELECT lesson, kind, split_part(COALESCE(detail, ''), ':', 1) AS item,
      COUNT(*) AS n, COUNT(DISTINCT COALESCE('s' || student_id::text, device)) AS d,
      string_agg(split_part(detail, ':', 2), ' ، ' ORDER BY ts) FILTER (WHERE kind = 'groupdone') AS scores
    FROM events
    WHERE lesson IS NOT NULL AND device NOT LIKE 'claude-test%' AND COALESCE(student_id, 0) <> ALL(${T}::int[])
      AND (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date
    GROUP BY 1, 2, 3`;
  const byLesson = new Map();
  for (const r of todayRows) { if (!byLesson.has(r.lesson)) byLesson.set(r.lesson, []); byLesson.get(r.lesson).push(r); }
  const times = (n, d) => `${count(n, "مرة", "مرة واحدة", "مرتين", "مرات")} (${count(d, "طالب", "طالب واحد", "طالبين", "طلاب")})`;
  const scoreTxt = s => (s || "").split(" ، ").filter(Boolean).map(x => AR(x.replace("/", " من "))).join(" ، ");
  const lessonToday = id => {
    const rows = byLesson.get(id) || [];
    const get = (kind, item) => rows.filter(r => r.kind === kind && (item == null || r.item === item));
    const one = kind => get(kind)[0];
    const open = one("lesson"), video = one("video"), disc = one("discover"), discDone = one("discoverdone"), tutor = one("tutor");
    const meta = lessonMeta(id);
    const groupIds = [...new Set(rows.filter(r => r.kind === "group" || r.kind === "groupdone").map(r => r.item))].sort((a, b) => meta.groupIndex(a) - meta.groupIndex(b));
    const examIds = [...new Set(rows.filter(r => r.kind === "exam").map(r => r.item))].sort((a, b) => meta.examIndex(a) - meta.examIndex(b));
    const lines = [];
    lines.push(`<li><b>فيديو الشرح:</b> ${video ? times(video.n, video.d) : "محدش فتحه"}</li>`);
    if (meta.hasDiscover) lines.push(`<li><b>اكتشف القاعدة:</b> ${disc ? "بدأها " + times(disc.n, disc.d) : "محدش بدأها"}${discDone ? ` · خلّصها ${times(discDone.n, discDone.d)}` : ""}</li>`);
    lines.push(`<li><b>التدريبات:</b> ${groupIds.length ? `<ul>${groupIds.map(g => {
      const st = get("group", g)[0], dn = get("groupdone", g)[0];
      return `<li>${esc(meta.groupName(g))}: ${st ? "بدأها " + times(st.n, st.d) : ""}${dn ? `${st ? " · " : ""}خلّصها ${times(dn.n, dn.d)} — الدرجات: ${scoreTxt(dn.scores)}` : ""}</li>`;
    }).join("")}</ul>` : "محدش دخلها"}</li>`);
    lines.push(`<li><b>نماذج الامتحان:</b> ${examIds.length ? `<ul>${examIds.map(x => { const r = get("exam", x)[0]; return `<li>${esc(meta.examName(x))}: ${times(r.n, r.d)}</li>`; }).join("")}</ul>` : "محدش فتحها"}</li>`);
    lines.push(`<li><b>أسئلة للمعلم الآلي:</b> ${tutor ? `${count(tutor.n, "سؤال", "سؤال واحد", "سؤالين", "أسئلة")} (${count(tutor.d, "طالب", "طالب واحد", "طالبين", "طلاب")})` : "مفيش"}</li>`);
    return `<div class="today"><h3>${esc(lessonName(id))}</h3><p class="note">${open ? `اتفتح ${times(open.n, open.d)}` : "متفتحش من صفحة الدرس النهارده"}</p><ul>${lines.join("")}</ul></div>`;
  };
  const todayIds = Object.keys(LESSONS).filter(id => byLesson.has(id)).concat([...byLesson.keys()].filter(id => !LESSONS[id] && id !== "home"));
  const C = await costs(sql, T);
  const [{ n: noCost }] = await sql`SELECT COUNT(*) AS n FROM tutor_log WHERE output_tokens IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%')`;
  const since = tot.since ? new Date(tot.since).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" }) : "—";
  return page("الإحصائيات", `
    <h1>الإحصائيات</h1>
    <p class="note">الطالب اللي داخل بكوده بيتعد مرة واحدة حتى لو فتح من جهازين. الأجهزة اللي فتحت قبل الأكواد (١٧ ديسمبر) ومدخلتش بكود بعدها، كل جهاز بيتعد طالب. العدّ شغال من ${esc(since)}.</p>
    <h2>الطلاب اللي دخلوا</h2>
    <div class="cards">${card(tot.today, "النهارده")}${card(tot.week, "آخر ٧ أيام")}${card(tot.ever, "من الأول")}</div>
    <h2>الدروس النهارده بالتفصيل</h2>
    <p class="note">«بدأها» يعني دخل المجموعة، و«خلّصها» يعني جاوب على كل أسئلتها، ودرجته جنبها.</p>
    ${todayIds.length ? todayIds.map(lessonToday).join("") : `<p class="note">النهارده لسه محدش فتح أي درس.</p>`}
    <h2>اسأل المعلم الآلي</h2>
    <div class="cards">${card(tot.tutor_all, "سؤال من الأول")}${card(tot.tutor_week, "سؤال في آخر ٧ أيام")}${card(tot.tutor_people, "طالب استخدمه")}</div>
    ${places.length ? `<table style="margin-top:10px"><tr><th>المكان</th><th>عدد الأسئلة</th></tr>${places.map(p => `<tr><td>${esc(PLACES[p.detail] || p.detail || "—")}</td><td>${AR(p.n)}</td></tr>`).join("")}</table>` : ""}
    <h2 id="cost">تكلفة الذكاء الاصطناعي</h2>
    <p class="note">كل اللي المنصة بتصرفه على Claude: المعلم الآلي (أسئلة الطلاب في الدروس ومناقشة التصحيح)، وتصحيح النماذج الاسترشادية. من غير أكواد التجربة (TEST).</p>
    <div class="cards">${costCard(C.total("codes"), `الإجمالي من أول الأكواد (${esc(C.start ? new Date(C.start).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long" }) : "—")})`)}${costCard(C.tutor.codes, "المعلم الآلي", QS)}${costCard(C.grade.codes, "تصحيح النماذج", GS)}</div>
    <div class="scroll" style="margin-top:10px"><table><tr><th></th><th>النهارده</th><th>آخر ٧ أيام</th><th>الشهر ده</th><th>من أول الأكواد</th></tr>
      <tr><td>المعلم الآلي</td>${PERIODS.map(p => `<td>${costCell(C.tutor[p], QS)}</td>`).join("")}</tr>
      <tr><td>تصحيح النماذج</td>${PERIODS.map(p => `<td>${costCell(C.grade[p], GS)}</td>`).join("")}</tr>
      <tr><td><b>الإجمالي</b></td>${PERIODS.map(p => `<td>${costCell(C.total(p))}</td>`).join("")}</tr></table></div>
    <p class="note">${C.tutor.codes.n ? `متوسط السؤال الواحد: ${money(C.tutor.codes.usd / C.tutor.codes.n)} (${egp(C.tutor.codes.usd / C.tutor.codes.n)}). ` : ""}${C.grade.codes.n ? `متوسط تصحيح النموذج: ${money(C.grade.codes.usd / C.grade.codes.n)} (${egp(C.grade.codes.usd / C.grade.codes.n)}). ` : ""}${C.total("test").n ? `التجارب بأكواد TEST من أول الأكواد: ${money(C.total("test").usd)} (${egp(C.total("test").usd)})، ومش داخلة في الأرقام اللي فوق. ` : ""}${C.tutor.before.n ? `وقبل الأكواد (من ١٤ نوفمبر) المعلم الآلي صرف ${money(C.tutor.before.usd)} (${egp(C.tutor.before.usd)}). ` : ""}</p>
    <p class="note">التكلفة محسوبة من عدد التوكنز اللي بيتسجّل مع كل رد وكل تصحيح، والجنيه تقريبي على أساس ${AR(EGP_RATE)} جنيه للدولار. المصروف الرسمي في صفحة Usage في حساب Anthropic.${Number(noCost) ? ` وفيه ${AR(noCost)} سؤال قبل ١٤ نوفمبر متسجّلش معاهم عدد التوكنز، فمش داخلين في الحساب.` : ""}</p>
    <h2>الدروس من الأول</h2>
    <div class="scroll"><table><tr><th>الدرس</th><th>طلاب فتحوه</th><th>مرات الفتح</th><th>فتحوا الفيديو</th><th>مجموعات اتحلت</th><th>نماذج امتحان</th><th>أسئلة للمعلم الآلي</th></tr>
      ${lessons.map(l => `<tr><td>${esc(lessonName(l.lesson))}</td><td>${AR(l.people)}</td><td>${AR(l.opens)}</td><td>${AR(l.videos)}</td><td>${AR(l.groups)}</td><td>${AR(l.exams)}</td><td>${AR(l.tutor)} (${AR(l.tutor_people)} طالب)</td></tr>`).join("") || `<tr><td colspan="7">لسه مفيش بيانات</td></tr>`}
    </table></div>
    <h2>آخر ١٤ يوم</h2>
    <table><tr><th>اليوم</th><th>طلاب</th><th>أسئلة للمعلم الآلي</th></tr>
      ${days.map(d => `<tr><td>${esc(new Date(d.day).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }))}</td><td>${AR(d.people)}</td><td>${AR(d.tutor)}</td></tr>`).join("") || `<tr><td colspan="3">لسه مفيش بيانات</td></tr>`}
    </table>`, { tab: "stats", flash, bad });
}
