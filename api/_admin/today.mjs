// «مين دخل النهارده؟» وكل طالب عمل إيه (طلب المعلم ٢٣ ديسمبر): صفحة جوه قسم «الطلاب» (tab=today)، ونفس التفاصيل في ملف الطالب.
// كله من اللي بيتسجّل أصلًا: events (الدروس والفيديو والتدريبات والنماذج)، وtutor_log (أسئلته للمعلم الآلي)، وfeedback وteacher_chat (رسايله ليك).
// اليوم بتوقيت القاهرة. d=YYYY-MM-DD بيعرض يوم قديم (من ساعة ما الطلاب بقوا يدخلوا بحسابات: ١٧ ديسمبر ٢٠٢٦).
import { esc, AR, page, ALL_CLASSES, CLASS_NOTE, lessonName, lessonMeta, clock, count } from "./ui.mjs";
import { isFem } from "../_db.mjs";

const FIRST_DAY = "2026-12-17";
const cairoDay = x => new Date(x).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const shift = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);
export function dayOf(q){
  const today = cairoDay(Date.now()), d = String(q.d || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && d >= FIRST_DAY && d < today ? d : today;
}
export function dayName(d){
  const today = cairoDay(Date.now());
  if (d === today) return "النهارده";
  if (d === shift(today, -1)) return "امبارح";
  return "يوم " + new Date(d + "T12:00:00Z").toLocaleDateString("ar-EG", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
}
// زراير الأيام: url(d) بيرجّع لينك الصفحة ليوم معيّن (فاضي = النهارده)
export function dayChips(d, url){
  const today = cairoDay(Date.now()), yest = shift(today, -1), prev = shift(d, -1), next = shift(d, 1), chip = (x, label) => `<a href="${esc(url(x === today ? "" : x))}"${x === d ? ' aria-current="true"' : ""}>${label}</a>`;
  return `<div class="chips noprint" aria-label="اليوم">${chip(today, "النهارده")}${chip(yest, "امبارح")}${d < yest ? chip(d, esc(dayName(d).replace(/^يوم /, ""))) : ""}${prev >= FIRST_DAY && d <= yest ? chip(prev, "اليوم اللي قبله") : ""}${next < yest ? chip(next, "اليوم اللي بعده") : ""}</div>`;
}

const blankLesson = ts => ({ first: ts, opens: 0, video: 0, discover: 0, discoverDone: 0, groups: new Map(), exams: new Map(), qs: [] });
// شغل اليوم: Map من رقم الطالب للي عمله. id: طالب واحد بس (ملف الطالب)، ومن غيره كل الطلاب
export async function dayActivity(sql, d, id = null){
  const next = shift(d, 1);
  const [ev, qs, notes, msgs, seen, beats] = await Promise.all([
    sql`SELECT student_id, ts, kind, lesson, detail FROM events WHERE student_id IS NOT NULL AND (${id}::int IS NULL OR student_id = ${id}::int) AND kind <> 'tutor'
        AND ts >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND ts < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo') ORDER BY ts, id`,
    sql`SELECT id, student_id, ts, lesson, message FROM tutor_log WHERE student_id IS NOT NULL AND (${id}::int IS NULL OR student_id = ${id}::int)
        AND ts >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND ts < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo') ORDER BY ts, id`,
    sql`SELECT id, student_id, ts, message FROM feedback WHERE student_id IS NOT NULL AND (${id}::int IS NULL OR student_id = ${id}::int)
        AND ts >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND ts < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo') ORDER BY ts, id`,
    sql`SELECT student_id, ts, body FROM teacher_chat WHERE NOT from_teacher AND (${id}::int IS NULL OR student_id = ${id}::int)
        AND ts >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND ts < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo') ORDER BY ts, id`,
    // آخر دخول: بيكشف اللي فتح المنصة من غير ما يعمل حاجة متسجلة (زي اللي فتح «محادثاتي» بس)
    sql`SELECT id, last_seen FROM students WHERE (${id}::int IS NULL OR id = ${id}::int)
        AND last_seen >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND last_seen < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo')`,
    // نموذج استرشادي بدأه في يوم وكمّله في يوم تاني: مفيش حدث بيتسجّل، بس آخر نبضة (last_beat) بتقول اشتغل فيه إمتى
    sql`SELECT student_id, model, last_beat FROM guidance_attempts WHERE (${id}::int IS NULL OR student_id = ${id}::int)
        AND last_beat >= (${d}::date::timestamp AT TIME ZONE 'Africa/Cairo') AND last_beat < (${next}::date::timestamp AT TIME ZONE 'Africa/Cairo')`,
  ]);
  const out = new Map();
  const at = (sid, ts) => {
    const k = Number(sid), t = new Date(ts).getTime();
    if (!out.has(k)) out.set(k, { first: t, last: t, lessons: new Map(), models: new Map(), modelQs: [], homeQs: [], notes: [], msgs: [] });
    const a = out.get(k); a.first = Math.min(a.first, t); a.last = Math.max(a.last, t);
    return a;
  };
  const lessonOf = (a, l, ts) => { if (!a.lessons.has(l)) a.lessons.set(l, blankLesson(ts)); return a.lessons.get(l); };
  for (const r of ev) {
    const a = at(r.student_id, r.ts), detail = String(r.detail || "");
    if (r.kind === "visit" || !r.lesson) continue;
    if (r.lesson === "guidance") {
      const [, what, n] = /^(start|submit) (\d+)$/.exec(detail) || [];
      if (n) { if (!a.models.has(n)) a.models.set(n, {}); a.models.get(n)[what] = r.ts; }
      continue;
    }
    const L = lessonOf(a, r.lesson, r.ts), [item, score] = detail.split(":");
    if (r.kind === "lesson") L.opens++;
    else if (r.kind === "video") L.video++;
    else if (r.kind === "discover") L.discover++;
    else if (r.kind === "discoverdone") L.discoverDone++;
    else if (r.kind === "exam") L.exams.set(item, (L.exams.get(item) || 0) + 1);
    else if (r.kind === "group" || r.kind === "groupdone") {
      if (!L.groups.has(item)) L.groups.set(item, []);
      if (r.kind === "groupdone") L.groups.get(item).push(score || "");
    }
  }
  for (const r of beats) { const a = at(r.student_id, r.last_beat), n = String(r.model); if (!a.models.has(n)) a.models.set(n, {}); a.models.get(n).beat = r.last_beat; }
  for (const r of qs) { const a = at(r.student_id, r.ts); (r.lesson === "guidance" ? a.modelQs : !r.lesson || r.lesson === "home" ? a.homeQs : lessonOf(a, r.lesson, r.ts).qs).push(r); }
  for (const r of notes) at(r.student_id, r.ts).notes.push(r);
  for (const r of msgs) at(r.student_id, r.ts).msgs.push(r);
  for (const r of seen) at(r.id, r.last_seen);
  return out;
}
// درجات النماذج الاسترشادية اللي اتسلّمت: Map من «الطالب:النموذج» لصفها
async function modelScores(sql, act){
  const ids = [...act].filter(([, a]) => a.models.size).map(([k]) => k);
  return new Map((ids.length ? await sql`SELECT student_id, model, status, score FROM guidance_attempts WHERE student_id = ANY(${ids}::int[])` : []).map(r => [r.student_id + ":" + r.model, r]));
}

const clip = (s, n = 140) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
const nQs = n => count(n, "سؤال", "سؤال واحد", "سؤالين", "أسئلة");
const nMsgs = n => count(n, "رسالة", "رسالة واحدة", "رسالتين", "رسايل");
const finished = a => [...a.lessons.values()].reduce((n, L) => n + [...L.groups.values()].filter(s => s.length).length, 0);
const questions = a => a.homeQs.length + a.modelQs.length + [...a.lessons.values()].reduce((n, L) => n + L.qs.length, 0);

// سطر واحد بالمختصر (وش بطاقة الطالب في صفحة «دخلوا النهارده»)
function brief(a, V){
  const p = [], ls = [...a.lessons.keys()], done = finished(a), q = questions(a), sent = [...a.models.values()].filter(m => m.submit).length, open = a.models.size - sent, m = a.msgs.length + a.notes.length;
  if (ls.length) p.push(`${V("فتح", "فتحت")} ${ls.slice(0, 3).map(l => esc(lessonName(l))).join("، ")}${ls.length > 3 ? ` و${count(ls.length - 3, "درس", "درس كمان", "درسين كمان", "دروس كمان")}` : ""}`);
  if (done) p.push(`${V("خلّص", "خلّصت")} ${count(done, "تدريب", "تدريب واحد", "تدريبين", "تدريبات")}`);
  if (sent) p.push(`${V("سلّم", "سلّمت")} ${count(sent, "نموذج", "نموذج واحد", "نموذجين", "نماذج")}`);
  if (open) p.push(`${V("اشتغل", "اشتغلت")} في ${count(open, "نموذج", "نموذج واحد", "نموذجين", "نماذج")}`);
  if (q) p.push(`${V("سأل", "سألت")} المعلم الآلي ${nQs(q)}`);
  if (m) p.push(`${V("بعتلك", "بعتتلك")} ${nMsgs(m)}`);
  return p.join(" · ") || V("فتح المنصة بس، ومادخلش أي درس.", "فتحت المنصة بس، ومادخلتش أي درس.");
}

// التفاصيل: كل درس لوحده، وبعده النماذج والأسئلة العامة والرسايل. link(hash): أول لينك ملف الطالب (فاضي لو إحنا جواه)
function detailsHtml(a, { V, sid, scores, base }){
  const qList = list => `<ul>${list.map(r => `<li><a href="${base}#c${r.id}">${esc(clip(r.message))}</a> <span class="note">${esc(clock(r.ts))}</span></li>`).join("")}</ul>`;
  const asked = list => list.length ? `<li><b>${V("سأل", "سألت")} المعلم الآلي ${nQs(list.length)}:</b>${qList(list)}</li>` : "";
  const box = (title, note, items) => `<div class="today"><h3>${title}</h3>${note ? `<p class="note">${note}</p>` : ""}${items ? `<ul>${items}</ul>` : ""}</div>`;
  const blocks = [...a.lessons].map(([l, L]) => {
    const meta = lessonMeta(l), items = [];
    if (L.video) items.push(`<li>${V("فتح", "فتحت")} فيديو الشرح</li>`);
    if (L.discover || L.discoverDone) items.push(`<li><b>اكتشف القاعدة:</b> ${L.discoverDone ? V("خلّصها", "خلّصتها") : V("بدأها وماخلّصهاش", "بدأتها وماخلّصتهاش")}</li>`);
    for (const [g, s] of [...L.groups].sort((x, y) => meta.groupIndex(x[0]) - meta.groupIndex(y[0]))) {
      const it = meta.groups[meta.groupIndex(g)]?.verse ? "ه" : "ها";
      items.push(`<li><b>${esc(meta.groupName(g))}:</b> ${s.length ? `${V("خلّص", "خلّصت")}${it}${s.some(Boolean) ? `، ${s.filter(Boolean).length > 1 ? "الدرجات" : "الدرجة"}: ${s.filter(Boolean).map(x => esc(AR(x.replace("/", " من ")))).join(" ، ")}` : ""}` : `${V("بدأ", "بدأت")}${it} ${V("وماخلّص", "وماخلّصت")}${it === "ه" ? "هوش" : "هاش"}`}</li>`);
    }
    for (const [x, n] of [...L.exams].sort((p, q) => meta.examIndex(p[0]) - meta.examIndex(q[0])))
      items.push(`<li>${V("فتح", "فتحت")} ${esc(meta.examName(x))}${n > 1 ? ` (${count(n, "مرة", "مرة واحدة", "مرتين", "مرات")})` : ""}</li>`);
    items.push(asked(L.qs));
    const list = items.filter(Boolean).join("");
    return box(esc(lessonName(l)), `الساعة ${esc(clock(L.first))}${L.opens > 1 ? ` · ${V("فتحه", "فتحته")} ${count(L.opens, "مرة", "مرة واحدة", "مرتين", "مرات")}` : ""}${list ? "" : ` · ${V("فتح الدرس بس", "فتحت الدرس بس")}`}`, list);
  });
  if (a.models.size || a.modelQs.length) blocks.push(box("النماذج الاسترشادية", "", [...a.models].sort((x, y) => x[0] - y[0]).map(([n, m]) => {
    const r = scores.get(sid + ":" + n), link = r && (r.status === "graded" || r.status === "failed") ? `/api/admin?tab=guidance_one&sid=${sid}&m=${n}` : "";
    const pending = !r || r.status === "started" ? V(" ولسه ماسلّمهوش", " ولسه ماسلّمتهوش") : "";
    const state = m.submit ? `${V("سلّمه", "سلّمته")} الساعة ${esc(clock(m.submit))}${r?.status === "graded" ? `، الدرجة ${esc(AR(Number(r.score)))} من ٤٠` : ""}`
      : m.start ? `${V("بدأه", "بدأته")} الساعة ${esc(clock(m.start))}${pending}` : `${V("كمّل", "كمّلت")} فيه لحد الساعة ${esc(clock(m.beat))}${pending}`;
    return `<li><b>النموذج ${AR(n)}:</b> ${state}${link ? ` · <a href="${link}">افتحه</a>` : ""}</li>`;
  }).join("") + asked(a.modelQs)));
  if (a.homeQs.length) blocks.push(box("من الصفحة الرئيسية", "", asked(a.homeQs)));
  if (a.msgs.length || a.notes.length) blocks.push(box(`رسايل ${V("بعتها", "بعتتها")} ليك`, "",
    a.msgs.map(r => `<li><a href="/api/admin?tab=chat&id=${sid}">${esc(clip(r.body))}</a> <span class="note">${esc(clock(r.ts))}</span></li>`).join("")
    + a.notes.map(r => `<li><a href="${base}#f${r.id}">${esc(clip(r.message))}</a> <span class="note">${esc(clock(r.ts))}</span></li>`).join("")));
  return blocks.join("") || `<p class="note">${V("فتح المنصة بس، ومادخلش أي درس.", "فتحت المنصة بس، ومادخلتش أي درس.")}</p>`;
}
const span = a => clock(a.first) === clock(a.last) ? `الساعة ${esc(clock(a.last))}` : `من ${esc(clock(a.first))} لحد ${esc(clock(a.last))}`;

// قسم «عمل إيه النهارده» في ملف الطالب
export async function studentDay(sql, s, q){
  const d = dayOf(q), sid = Number(s.id), fem = isFem(s.class, s.name_ar), V = (m, f) => (fem ? f : m);
  const act = await dayActivity(sql, d, sid), a = act.get(sid);
  return `<h2 id="day">${V("عمل", "عملت")} إيه ${esc(dayName(d))}</h2>
    ${dayChips(d, x => `/api/admin?tab=student&id=${sid}${x ? "&d=" + x : ""}#day`)}
    ${a ? `<p class="note">${V("كان", "كانت")} على المنصة ${span(a)}.</p>${detailsHtml(a, { V, sid, scores: await modelScores(sql, act), base: "" })}`
      : `<p class="note">${V("مادخلش", "مادخلتش")} المنصة ${esc(dayName(d))}.</p>`}`;
}

/* ---------- صفحة «دخلوا النهارده» ---------- */
export async function todayTab({ sql, q, flash, bad }){
  const d = dayOf(q), cls = ALL_CLASSES.includes(q.cls) ? q.cls : "", name = dayName(d);
  const [all, act] = await Promise.all([sql`SELECT id, name_ar, class FROM students`, dayActivity(sql, d)]);
  const scores = await modelScores(sql, act);
  // أكواد التجربة (TEST) مش بتتعد في «الكل»، وبتظهر لما تختارها
  const inCls = c => all.filter(s => (c ? s.class === c : s.class !== "TEST")), came = list => list.filter(s => act.has(Number(s.id)));
  const list = inCls(cls), rows = came(list).sort((x, y) => act.get(Number(y.id)).last - act.get(Number(x.id)).last);
  const url = o => { const p = new URLSearchParams({ tab: "today", ...(cls && { cls }), ...(d !== cairoDay(Date.now()) && { d }) }); for (const [k, v] of Object.entries(o)) v ? p.set(k, v) : p.delete(k); return "/api/admin?" + p; };
  return page("دخلوا " + name, `
    <p class="note noprint"><a href="/api/admin?tab=students${cls ? "&cls=" + cls : ""}">→ كل الطلاب</a></p>
    <h1>دخلوا ${esc(name)}</h1>
    ${dayChips(d, x => url({ d: x }))}
    <div class="chips" aria-label="الفصل"><a href="${esc(url({ cls: "" }))}"${!cls ? ' aria-current="true"' : ""}>الكل (${AR(came(inCls("")).length)} من ${AR(inCls("").length)})</a>${ALL_CLASSES.filter(c => inCls(c).length).map(c => `<a href="${esc(url({ cls: c }))}"${cls === c ? ' aria-current="true"' : ""}>${c}${CLASS_NOTE[c] ? ` <span class="note">${CLASS_NOTE[c]}</span>` : ""} (${AR(came(inCls(c)).length)} من ${AR(inCls(c).length)})</a>`).join("")}</div>
    ${rows.length ? `<p class="note">آخر واحد كان على المنصة فوق. دوس على أي طالب عشان تشوف عمل إيه بالتفصيل.</p>
    ${rows.map(s => {
      const sid = Number(s.id), a = act.get(sid), fem = isFem(s.class, s.name_ar), V = (m, f) => (fem ? f : m);
      return `<details class="chat"><summary><div class="chat-meta"><b>${esc(s.name_ar)}</b> · ${esc(s.class)} · ${span(a)}</div><div class="q">${brief(a, V)}</div></summary>
      ${detailsHtml(a, { V, sid, scores, base: `/api/admin?tab=student&id=${sid}` })}
      <p class="note"><a href="/api/admin?tab=student&id=${sid}">افتح ملف ${V("الطالب", "الطالبة")}</a></p></details>`;
    }).join("")}` : `<p class="note">${list.length ? `محدش دخل ${esc(name)}${cls ? " من " + esc(cls) : ""}.` : "لسه مفيش طلاب."}</p>`}`,
    { tab: "today", flash, bad });
}
