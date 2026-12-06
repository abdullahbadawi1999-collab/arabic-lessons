// صفحة الإحصائيات للمعلم (أجهزة التجربة اللي بتبدأ بـ claude-test مش بتتعد): محمية بكلمة سر (STATS_KEY في إعدادات Vercel).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql, ensureTable, LESSONS, costUSD } from "./_db.mjs";

// سعر الدولار بالجنيه للعرض بس (تقريبي) — غيّره لو السعر اتغيّر
const EGP_PER_USD = 50;

// أسماء المجموعات ونماذج الامتحان بتتقري من ملفات الدروس نفسها (vercel.json بيضمّها للدالة)
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر", "الخامس عشر", "السادس عشر", "السابع عشر", "الثامن عشر", "التاسع عشر", "العشرون"];
const metaCache = new Map();
function lessonMeta(id){
  if (!metaCache.has(id)) {
    let L = null;
    try { if (/^[a-z0-9-]+$/.test(id || "")) L = JSON.parse(readFileSync(join(process.cwd(), "lessons", id + ".json"), "utf8")); } catch {}
    // درس مواطن الجمال مفيهوش مجموعات: كل بيت بيتسجّل زي مجموعة (group / groupdone) بالـ id بتاعه، واسمه من label (زي «تحية للشباب» · البيت الأول)
    const groups = L?.drill?.groups || (L?.verses || []).map((v, vi) => ({ id: v.id, verse: v.label || `البيت ${ORD[vi] || vi + 1}` })), exams = L?.exams || [];
    const gi = g => { const i = groups.findIndex(x => x.id === g); return i < 0 ? 99 : i; };
    const xi = x => { const i = exams.findIndex(e => e.id === x); return i < 0 ? 99 : i; };
    metaCache.set(id, {
      groupIndex: gi, examIndex: xi, hasDiscover: !!L?.discover,
      groupName: g => { const i = gi(g); return i >= 99 ? g : groups[i].verse ? groups[i].verse : `أسئلة الجزء ${ORD[i] || i + 1} (${groups[i].level})`; },
      examName: x => { const i = xi(x); return i < 99 ? exams[i].title : x; },
    });
  }
  return metaCache.get(id);
}
const PLACES = { rule: "تحت القاعدة", drill: "في التدريبات", exam: "في نماذج الامتحان", home: "من الصفحة الرئيسية" };
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const AR = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
const name = id => LESSONS[id] || (id === "home" ? "الصفحة الرئيسية" : id) || "—";

const page = (body) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>إحصائيات منصة بيان</title>
<style>body{font-family:"Segoe UI",Tahoma,sans-serif;max-width:760px;margin:0 auto;padding:20px 16px 40px;background:#F8F1E5;color:#2B2A22;line-height:1.7}
h1{font-size:24px;margin:8px 0 4px}h2{font-size:17px;margin:26px 0 10px;color:#2B2A22}h2::before{content:"";display:inline-block;width:8px;height:8px;margin-inline-end:8px;border-radius:2px;transform:rotate(45deg);vertical-align:1px;background:#2F7D5B}.note{color:#78685A;font-size:13.5px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.card{background:#FFFDF9;border:1px solid #E7D9C3;border-radius:14px;padding:12px 14px}
.card b{display:block;font-size:26px}.card span{font-size:13px;color:#78685A}table{width:100%;border-collapse:collapse;background:#FFFDF9;border:1px solid #E7D9C3;border-radius:12px;overflow:hidden}
th,td{padding:8px 12px;text-align:start;border-bottom:1px solid #E7D9C3;font-size:14.5px}th{background:#F3EADB;font-size:13px;color:#78685A}
form{background:#FFFDF9;border:1px solid #E7D9C3;border-radius:14px;padding:18px;margin-top:20px}input{font:inherit;padding:10px;border:1.5px solid #E7D9C3;border-radius:10px;width:100%;box-sizing:border-box;margin:8px 0}
button{font:inherit;font-weight:700;background:#2F7D5B;color:#fff;border:0;border-radius:10px;padding:10px 20px;cursor:pointer}.err{color:#B23A32}
.chat{background:#FFFDF9;border:1px solid #E7D9C3;border-radius:14px;padding:12px 14px;margin:10px 0}.chat-meta{font-size:13px;color:#78685A;margin-bottom:6px}.chat-meta b{color:#2B2A22}
details{font-size:13px;color:#78685A;margin-bottom:6px}summary{cursor:pointer}.ctx{background:#F3EADB;border-radius:8px;padding:6px 10px;margin-top:4px}
.msg{border-radius:10px;padding:8px 12px;margin-top:6px;font-size:15px}.msg span{display:block;font-size:12px;font-weight:700;color:#78685A}.msg.me{background:#F4DFC2}.msg.bot{background:#F3EADB}.msg.fix{background:#DDF0E4}.msg.fix i{display:block;font-size:12px;color:#78685A;font-style:normal;margin-top:4px}
.chat details.fx{margin:8px 0 0}.chat form{margin:6px 0 0;padding:10px;border-radius:10px}textarea{font:inherit;font-size:15px;width:100%;box-sizing:border-box;min-height:80px;padding:8px 10px;border:1.5px solid #E7D9C3;border-radius:10px;margin-bottom:8px}
.refresh{margin:10px 0;padding:10px 14px}
.today{background:#FFFDF9;border:1px solid #E7D9C3;border-radius:14px;padding:12px 16px;margin:10px 0}.today h3{margin:0;font-size:17px}.today p{margin:0 0 6px}.today ul{margin:0;padding-inline-start:20px}.today li{margin:3px 0}.today ul ul{font-size:14.5px}
details.chat{font-size:inherit;color:inherit;margin:8px 0;padding:0}details.chat>summary{cursor:pointer;list-style:none;padding:10px 14px}details.chat>summary::-webkit-details-marker{display:none}
details.chat[open]>summary{border-bottom:1px solid #E7D9C3}details.chat>:not(summary){margin-inline:14px}details.chat>:last-child{margin-bottom:12px}
details.chat .chat-meta{margin:0}details.chat .q{font-size:15.5px;font-weight:600}details.chat .q::before{content:"◂ ";color:#2F7D5B}details.chat[open] .q::before{content:"▾ "}
.cost{font-size:12.5px;color:#78685A;background:#F3EADB;border-radius:8px;padding:4px 10px;margin-top:8px;display:inline-block}.tag{background:#DDF0E4;color:#276D50;border-radius:99px;padding:0 8px;font-weight:700}.msg.ctx{background:#FBF1D9}.ok{background:#DDF0E4;color:#276D50;border-radius:10px;padding:8px 12px;font-weight:700}</style></head><body>${body}</body></html>`;

const form = (msg = "") => page(`<h1>إحصائيات منصة بيان</h1><form method="post"><label>كلمة السر</label><input type="password" name="key" autofocus>${msg ? `<p class="err">${msg}</p>` : ""}<button>دخول</button></form>`);

export default async function handler(req, res){
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const KEY = process.env.STATS_KEY || "";
  if (req.method !== "POST") return res.status(200).send(form());
  const field = n => typeof req.body === "object" ? req.body?.[n] : new URLSearchParams(String(req.body || "")).get(n);
  const key = field("key");
  if (!KEY) return res.status(200).send(form("لسه محتاج تحط STATS_KEY في إعدادات Vercel."));
  if (key !== KEY) return res.status(200).send(form("كلمة السر غلط."));
  if (!sql) return res.status(200).send(page(`<h1>إحصائيات منصة بيان</h1><p class="err">قاعدة البيانات لسه مش متوصلة. اربط Neon بالمشروع من Storage في Vercel.</p>`));
  await ensureTable();

  // المعلم كتب (أو مسح) تصحيح على رد من ردود المعلم الآلي
  let saved = "";
  if (field("action") === "correct") {
    const id = Number(field("id"));
    const fix = String(field("correction") || "").trim().slice(0, 2000);
    if (Number.isInteger(id)) {
      if (fix) await sql`UPDATE tutor_log SET correction = ${fix}, corrected_at = now(), seen_at = NULL WHERE id = ${id}`;
      else await sql`UPDATE tutor_log SET correction = NULL, corrected_at = NULL, seen_at = NULL WHERE id = ${id}`;
      saved = fix ? "اتحفظ التصحيح، وهيظهر للطالب ده أول ما يفتح المنصة من نفس الجهاز." : "اتشال التصحيح.";
    }
  }
  // المعلم كتب (أو مسح) رد على رسالة من ملاحظات الطلاب (fid عشان ميتلخبطش مع id بتاع رسايل المعلم الآلي)
  if (field("action") === "reply") {
    const fid = Number(field("fid"));
    const rep = String(field("reply") || "").trim().slice(0, 2000);
    if (Number.isInteger(fid)) {
      if (rep) await sql`UPDATE feedback SET reply = ${rep}, replied_at = now(), seen_at = NULL WHERE id = ${fid}`;
      else await sql`UPDATE feedback SET reply = NULL, replied_at = NULL, seen_at = NULL WHERE id = ${fid}`;
      saved = rep ? "اتبعت ردك، وهيظهر للطالب ده أول ما يفتح المنصة من نفس الجهاز." : "اتشال الرد.";
    }
  }

  // «النهارده» بتوقيت القاهرة
  const [tot] = await sql`SELECT
      COUNT(DISTINCT device) FILTER (WHERE (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date) AS today,
      COUNT(DISTINCT device) FILTER (WHERE ts > now() - interval '7 days') AS week,
      COUNT(DISTINCT device) AS ever,
      COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor_all,
      COUNT(*) FILTER (WHERE kind = 'tutor' AND ts > now() - interval '7 days') AS tutor_week,
      COUNT(DISTINCT device) FILTER (WHERE kind = 'tutor') AS tutor_devices,
      MIN(ts) AS since
    FROM events WHERE device NOT LIKE 'claude-test%'`;
  const lessons = await sql`SELECT lesson,
      COUNT(DISTINCT device) FILTER (WHERE kind = 'lesson') AS devices,
      COUNT(*) FILTER (WHERE kind = 'lesson') AS opens,
      COUNT(*) FILTER (WHERE kind = 'video') AS videos,
      COUNT(*) FILTER (WHERE kind = 'group') AS groups,
      COUNT(*) FILTER (WHERE kind = 'exam') AS exams,
      COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor,
      COUNT(DISTINCT device) FILTER (WHERE kind = 'tutor') AS tutor_devices
    FROM events WHERE lesson IS NOT NULL AND device NOT LIKE 'claude-test%' GROUP BY lesson ORDER BY opens DESC`;
  const places = await sql`SELECT detail, COUNT(*) AS n FROM events WHERE kind = 'tutor' AND device NOT LIKE 'claude-test%' GROUP BY detail ORDER BY n DESC`;
  const days = await sql`SELECT (ts AT TIME ZONE 'Africa/Cairo')::date AS day, COUNT(DISTINCT device) AS devices, COUNT(*) FILTER (WHERE kind = 'tutor') AS tutor
    FROM events WHERE ts > now() - interval '14 days' AND device NOT LIKE 'claude-test%' GROUP BY day ORDER BY day DESC`;
  // ===== النهارده بالتفصيل: كل درس اتفتح كام مرة ومن كام طالب، وعمل فيه إيه بالظبط =====
  const todayRows = await sql`SELECT lesson, kind, split_part(COALESCE(detail, ''), ':', 1) AS item,
      COUNT(*) AS n, COUNT(DISTINCT device) AS d,
      string_agg(split_part(detail, ':', 2), ' ، ' ORDER BY ts) FILTER (WHERE kind = 'groupdone') AS scores
    FROM events
    WHERE lesson IS NOT NULL AND device NOT LIKE 'claude-test%'
      AND (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date
    GROUP BY 1, 2, 3`;
  const byLesson = new Map();
  for (const r of todayRows) {
    if (!byLesson.has(r.lesson)) byLesson.set(r.lesson, []);
    byLesson.get(r.lesson).push(r);
  }
  // العدد بالعربي الصح: مرة واحدة، مرتين، ٣ مرات، ١١ مرة…
  const count = (n, unit, one, two, few) => { n = Number(n); return n === 1 ? one : n === 2 ? two : AR(n) + " " + (n >= 3 && n <= 10 ? few : unit); };
  const times = (n, d) => `${count(n, "مرة", "مرة واحدة", "مرتين", "مرات")} (${count(d, "طالب", "طالب واحد", "طالبين", "طلاب")})`;
  const scoreTxt = s => (s || "").split(" ، ").filter(Boolean).map(x => AR(x.replace("/", " من "))).join(" ، ");
  const lessonToday = id => {
    const rows = byLesson.get(id) || [];
    const get = (kind, item) => rows.filter(r => r.kind === kind && (item == null || r.item === item));
    const one = kind => get(kind)[0];
    const open = one("lesson"), video = one("video"), disc = one("discover"), discDone = one("discoverdone"), tutor = one("tutor");
    const meta = lessonMeta(id);
    const groupIds = [...new Set(rows.filter(r => r.kind === "group" || r.kind === "groupdone").map(r => r.item))];
    groupIds.sort((a, b) => meta.groupIndex(a) - meta.groupIndex(b));
    const examIds = [...new Set(rows.filter(r => r.kind === "exam").map(r => r.item))];
    examIds.sort((a, b) => meta.examIndex(a) - meta.examIndex(b));
    const lines = [];
    lines.push(`<li><b>فيديو الشرح:</b> ${video ? times(video.n, video.d) : "محدش فتحه"}</li>`);
    if (meta.hasDiscover) lines.push(`<li><b>اكتشف القاعدة:</b> ${disc ? "بدأها " + times(disc.n, disc.d) : "محدش بدأها"}${discDone ? ` · خلّصها ${times(discDone.n, discDone.d)}` : ""}</li>`);
    lines.push(`<li><b>التدريبات:</b> ${groupIds.length ? `<ul>${groupIds.map(g => {
      const st = get("group", g)[0], dn = get("groupdone", g)[0];
      return `<li>${esc(meta.groupName(g))}: ${st ? "بدأها " + times(st.n, st.d) : ""}${dn ? `${st ? " · " : ""}خلّصها ${times(dn.n, dn.d)} — الدرجات: ${scoreTxt(dn.scores)}` : ""}</li>`;
    }).join("")}</ul>` : "محدش دخلها"}</li>`);
    lines.push(`<li><b>نماذج الامتحان:</b> ${examIds.length ? `<ul>${examIds.map(x => { const r = get("exam", x)[0]; return `<li>${esc(meta.examName(x))}: ${times(r.n, r.d)}</li>`; }).join("")}</ul>` : "محدش فتحها"}</li>`);
    lines.push(`<li><b>أسئلة للمعلم الآلي:</b> ${tutor ? `${count(tutor.n, "سؤال", "سؤال واحد", "سؤالين", "أسئلة")} (${count(tutor.d, "طالب", "طالب واحد", "طالبين", "طلاب")})` : "مفيش"}</li>`);
    return `<div class="today"><h3>${esc(name(id))}</h3><p class="note">${open ? `اتفتح ${times(open.n, open.d)}` : "متفتحش من صفحة الدرس النهارده"}</p><ul>${lines.join("")}</ul></div>`;
  };
  const todayIds = Object.keys(LESSONS).filter(id => byLesson.has(id)).concat([...byLesson.keys()].filter(id => !LESSONS[id] && id !== "home"));

  // ===== تكلفة المعلم الآلي (الردود اللي اتسجّل معاها عدد التوكنز بس) =====
  const costRows = await sql`SELECT model,
      (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date AS today,
      ts > now() - interval '7 days' AS week,
      date_trunc('month', ts AT TIME ZONE 'Africa/Cairo') = date_trunc('month', now() AT TIME ZONE 'Africa/Cairo') AS month,
      COUNT(*) AS n, SUM(input_tokens) AS inp, SUM(output_tokens) AS outp
    FROM tutor_log WHERE output_tokens IS NOT NULL AND (device IS NULL OR device NOT LIKE 'claude-test%')
    GROUP BY 1, 2, 3, 4`;
  const bucket = key => costRows.filter(r => key === "all" || r[key]).reduce((a, r) => ({ n: a.n + Number(r.n), usd: a.usd + costUSD(r.model, Number(r.inp), Number(r.outp)) }), { n: 0, usd: 0 });
  const C = { today: bucket("today"), week: bucket("week"), month: bucket("month"), all: bucket("all") };
  // أسئلة قبل ما نبدأ نسجّل التوكنز (١٤ نوفمبر): اتحسبت في عدد الأسئلة بس، تكلفتها مش معروفة
  const [{ n: noCost }] = await sql`SELECT COUNT(*) AS n FROM tutor_log WHERE output_tokens IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%')`;
  const money = usd => usd < 1 ? `${AR((usd * 100).toFixed(1))} سنت` : `${AR(usd.toFixed(2))} دولار`;
  const egp = usd => `≈ ${AR((usd * EGP_PER_USD).toFixed(usd * EGP_PER_USD < 10 ? 1 : 0))} جنيه`;
  const costCard = (b, label) => `<div class="card"><b>${b.n ? money(b.usd) : "—"}</b><span>${label}${b.n ? ` · ${egp(b.usd)} · ${AR(b.n)} سؤال` : ""}</span></div>`;

  // ===== ملاحظات الطلاب («قول ملاحظاتك» في الصفحة الرئيسية، و«رأيك في بيان؟» بعد المجموعات) =====
  const notes = await sql`SELECT id, ts, device, name, message, place, reply, seen_at, re_kind, re_id, re_text FROM feedback
    WHERE device IS NULL OR device NOT LIKE 'claude-test%' ORDER BY ts DESC LIMIT 200`;

  // ===== رقم كل طالب («طالب ١، ٢…»): واحد في رسايل المعلم الآلي وفي الملاحظات، وثابت لنفس الجهاز =====
  // الجهاز الجديد بياخد الرقم اللي بعد آخر رقم: أجهزة المعلم الآلي الأول بترتيب أول سؤال (فالأرقام اللي كانت قبل ٦ ديسمبر فضلت زي ما هي)،
  // وبعدها أجهزة الملاحظات بترتيب أول رسالة. الرسايل اللي من غير جهاز خالص كلها رقم واحد («?»، زي ما كانت قبل كده).
  for (const tbl of ["tutor_log", "feedback"]) {
    const firsts = tbl === "tutor_log"
      ? await sql`SELECT COALESCE(device, '?') AS d, MIN(ts) AS first FROM tutor_log WHERE device IS NULL OR device NOT LIKE 'claude-test%' GROUP BY 1`
      : await sql`SELECT COALESCE(device, '?') AS d, MIN(ts) AS first FROM feedback WHERE device IS NULL OR device NOT LIKE 'claude-test%' GROUP BY 1`;
    const known = new Set((await sql`SELECT device FROM student_no`).map(r => r.device));
    const fresh = firsts.filter(r => !known.has(r.d)).sort((a, b) => new Date(a.first) - new Date(b.first) || (a.d < b.d ? -1 : 1));
    if (!fresh.length) continue;
    const [{ m }] = await sql`SELECT COALESCE(MAX(num), 0) AS m FROM student_no`;
    await sql`INSERT INTO student_no (device, num) SELECT * FROM unnest(${fresh.map(r => r.d)}::text[], ${fresh.map((r, i) => Number(m) + i + 1)}::int[]) ON CONFLICT (device) DO NOTHING`;
  }
  const studentNo = new Map((await sql`SELECT device, num FROM student_no`).map(r => [r.device, Number(r.num)]));
  // اسم الطالب لو كتبه في أي مكان (تحت رد المعلم الآلي أو مع رسالة): آخر اسم كتبه من الجهاز ده
  const knownName = new Map((await sql`SELECT DISTINCT ON (device) device, name FROM (
      SELECT device, name, ts FROM tutor_log WHERE name IS NOT NULL AND device IS NOT NULL AND device <> 'anon'
      UNION ALL SELECT device, name, ts FROM feedback WHERE name IS NOT NULL AND device IS NOT NULL AND device <> 'anon') x
    ORDER BY device, ts DESC`).map(r => [r.device, r.name]));
  const who = (device, nm) => {
    const no = studentNo.get(device || "?"), label = `طالب ${no ? AR(no) : "؟"}`;
    const n = nm || (device && knownName.get(device));
    return n ? `${esc(n)} (${label})` : label;
  };

  // ===== رسايل المعلم الآلي: النهارده بس، وزرار يعرض القديم =====
  const showAll = field("all") === "1";
  const openId = Number(field("id")) || null;
  const chats = showAll
    ? await sql`SELECT id, ts, device, name, lesson, place, context, message, reply, correction, seen_at, model, input_tokens, output_tokens FROM tutor_log
        WHERE device IS NULL OR device NOT LIKE 'claude-test%' ORDER BY ts DESC LIMIT 300`
    : await sql`SELECT id, ts, device, name, lesson, place, context, message, reply, correction, seen_at, model, input_tokens, output_tokens FROM tutor_log
        WHERE (device IS NULL OR device NOT LIKE 'claude-test%')
          AND (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date ORDER BY ts DESC`;
  const when = ts => new Date(ts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  const clock = ts => new Date(ts).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit" });
  const text = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
  const hidden = `<input type="hidden" name="key" value="${esc(key)}">`;
  const modeBtn = showAll
    ? `<form method="post" class="refresh">${hidden}<button>ارجع لرسايل النهارده بس</button></form>`
    : `<form method="post" class="refresh">${hidden}<input type="hidden" name="all" value="1"><button>اعرض كل الرسايل القديمة</button></form>`;

  const card = (n, label) => `<div class="card"><b>${AR(n)}</b><span>${label}</span></div>`;
  const since = tot.since ? new Date(tot.since).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" }) : "—";
  return res.status(200).send(page(`
    <h1>إحصائيات منصة بيان</h1>${saved ? `<p class="ok">${esc(saved)}</p>` : ""}<form method="post" class="refresh">${hidden}${showAll ? `<input type="hidden" name="all" value="1">` : ""}<button>حدّث الصفحة</button><span class="note"> عشان تشوف آخر الرسايل، واللي الطلاب شافوه من التصحيحات.</span></form><p class="note">كل جهاز بيتعد مرة واحدة (من غير أسماء). العدّ شغال من ${esc(since)}.</p>
    <h2>الطلاب اللي دخلوا</h2>
    <div class="cards">${card(tot.today, "النهارده")}${card(tot.week, "آخر ٧ أيام")}${card(tot.ever, "من الأول")}</div>
    <h2>الدروس النهارده بالتفصيل</h2>
    <p class="note">«بدأها» يعني دخل المجموعة، و«خلّصها» يعني جاوب على كل أسئلتها، ودرجته جنبها (تسجيل «خلّصها» والدرجات شغال من ١٢ نوفمبر).</p>
    ${todayIds.length ? todayIds.map(lessonToday).join("") : `<p class="note">النهارده لسه محدش فتح أي درس.</p>`}
    <h2>ملاحظات الطلاب</h2>
    <p class="note">اللي الطلاب كتبوه في «قول ملاحظاتك» في الصفحة الرئيسية، وفي «رأيك في بيان؟» بعد كل مجموعة، الأحدث فوق. وجنب كل رسالة اتبعتت منين. «طالب ١، ٢…» هو نفس رقم الطالب في رسايل المعلم الآلي. وتقدر ترد على أي رسالة: ردك بيظهر للطالب أول ما يفتح المنصة من نفس الجهاز، وتحته خانة يرد بيها عليك. ورده بيوصلك هنا رسالة جديدة («رد على ردك» أو «رد على تصحيحك») وفوقها كلامك اللي بيرد عليه.</p>
    ${notes.length ? notes.map(n => {
      const canReply = n.device && n.device !== "anon";
      return `<div class="chat" id="f${n.id}"><div class="chat-meta"><b>${who(n.device, n.name)}</b>${n.place ? ` · ${esc(n.place)}` : ""} · <span>${esc(when(n.ts))}</span>${n.reply ? ` · <span class="tag">${n.seen_at ? "رديت والطالب شاف ردك" : "رديت"}</span>` : ""}</div>
      ${n.re_text ? `<div class="msg fix"><span>${n.re_kind === "correction" ? "بيرد على تصحيحك:" : "بيرد على ردك:"}</span>${text(n.re_text)}${n.re_kind === "reply" && n.re_id ? `<i><a href="#f${n.re_id}">رسالته اللي رديت عليها</a></i>` : ""}</div>` : ""}
      <div class="msg me">${n.re_text ? "<span>رده:</span>" : ""}${text(n.message)}</div>
      ${n.reply ? `<div class="msg fix"><span>ردك:</span>${text(n.reply)}<i>${n.seen_at ? "الطالب شافه " + esc(when(n.seen_at)) : "لسه الطالب ما شافهوش"}</i></div>` : ""}
      ${canReply ? `<details class="fx"><summary>${n.reply ? "عدّل الرد أو امسحه" : "رد على الطالب"}</summary>
        <form method="post" action="#f${n.id}">${hidden}${showAll ? `<input type="hidden" name="all" value="1">` : ""}<input type="hidden" name="action" value="reply"><input type="hidden" name="fid" value="${n.id}">
          <textarea name="reply" placeholder="اكتب ردك اللي هيوصل للطالب. لو مسحت الكلام وحفظت، الرد بيتشال.">${esc(n.reply || "")}</textarea>
          <button>${n.reply ? "احفظ الرد" : "ابعت الرد"}</button></form></details>`
        : `<p class="note" style="margin:6px 0 0">مينفعش ترد على الرسالة دي: الجهاز اللي اتبعتت منه مش بيحفظ رقمه.</p>`}
    </div>`;
    }).join("") : `<p class="note">لسه محدش بعت ملاحظات.</p>`}
    <h2>اسأل المعلم الآلي</h2>
    <div class="cards">${card(tot.tutor_all, "سؤال من الأول")}${card(tot.tutor_week, "سؤال في آخر ٧ أيام")}${card(tot.tutor_devices, "طالب استخدمه")}</div>
    <h2>تكلفة المعلم الآلي</h2>
    <div class="cards">${costCard(C.today, "النهارده")}${costCard(C.week, "آخر ٧ أيام")}${costCard(C.month, "الشهر ده")}${costCard(C.all, "الإجمالي من أول يوم")}</div>
    <p class="note">${C.all.n ? `متوسط السؤال الواحد: ${money(C.all.usd / C.all.n)} (${egp(C.all.usd / C.all.n)}). ` : ""}التكلفة محسوبة من عدد التوكنز اللي اتسجّل مع كل رد (شغال من ١٤ نوفمبر)، والجنيه تقريبي على أساس ${AR(EGP_PER_USD)} جنيه للدولار. المصروف الرسمي في صفحة Usage في حساب Anthropic.${Number(noCost) ? ` وفيه ${AR(noCost)} سؤال قبل ١٤ نوفمبر متسجّلش معاهم عدد التوكنز، فمش داخلين في الإجمالي.` : ""}</p>
    ${places.length ? `<table style="margin-top:10px"><tr><th>المكان</th><th>عدد الأسئلة</th></tr>${places.map(p => `<tr><td>${esc(PLACES[p.detail] || p.detail || "—")}</td><td>${AR(p.n)}</td></tr>`).join("")}</table>` : ""}
    <h2>الدروس من الأول</h2>
    <table><tr><th>الدرس</th><th>طلاب فتحوه</th><th>مرات الفتح</th><th>فتحوا الفيديو</th><th>مجموعات اتحلت</th><th>نماذج امتحان</th><th>أسئلة للمعلم الآلي</th></tr>
      ${lessons.map(l => `<tr><td>${esc(name(l.lesson))}</td><td>${AR(l.devices)}</td><td>${AR(l.opens)}</td><td>${AR(l.videos)}</td><td>${AR(l.groups)}</td><td>${AR(l.exams)}</td><td>${AR(l.tutor)} (${AR(l.tutor_devices)} طالب)</td></tr>`).join("") || `<tr><td colspan="7">لسه مفيش بيانات</td></tr>`}
    </table>
    <h2>آخر ١٤ يوم</h2>
    <table><tr><th>اليوم</th><th>طلاب</th><th>أسئلة للمعلم الآلي</th></tr>
      ${days.map(d => `<tr><td>${esc(new Date(d.day).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" }))}</td><td>${AR(d.devices)}</td><td>${AR(d.tutor)}</td></tr>`).join("") || `<tr><td colspan="3">لسه مفيش بيانات</td></tr>`}
    </table>
    <h2 id="chats">رسايل المعلم الآلي ${showAll ? "— كل الرسايل" : "— النهارده"}</h2>
    <p class="note">${showAll ? `آخر ${AR(chats.length)} رسالة` : `${AR(chats.length)} ${chats.length === 1 ? "سؤال" : "أسئلة"} النهارده`}، الأحدث فوق. دوس على أي سؤال عشان تشوف موضعه في الدرس، ورد المعلم الآلي، وتكتب تصحيح لو الرد غلط. «طالب ١، ٢…» رقم للجهاز، وبيفضل ثابت لنفس الطالب. ولو الطالب كتب اسمه (تحت رد المعلم الآلي أو مع رسالة ليك)، اسمه بيظهر جنب الرقم في كل أسئلته ورسايله.</p>
    ${chats.map(c => `<details class="chat" id="c${c.id}"${openId === Number(c.id) ? " open" : ""}>
      <summary><div class="chat-meta"><b>${who(c.device, c.name)}</b> · ${esc(name(c.lesson))} · ${esc(PLACES[c.place] || c.place || "—")} · <span>${esc(showAll ? when(c.ts) : clock(c.ts))}</span>${c.correction ? ` · <span class="tag">${c.seen_at ? "صحّحته والطالب شافه" : "صحّحته"}</span>` : ""}</div>
        <div class="q">${text(c.message)}</div></summary>
      ${c.output_tokens != null ? `<div class="cost">تكلفة الرد: ${money(costUSD(c.model, c.input_tokens, c.output_tokens))} (${egp(costUSD(c.model, c.input_tokens, c.output_tokens))}) · ${AR(c.input_tokens)} توكن اتبعت · ${AR(c.output_tokens)} توكن اتكتب (مع التفكير) · ${esc(c.model || "")}</div>` : ""}
      ${c.context ? `<div class="msg ctx"><span>موضع السؤال (اللي كان قدام الطالب في الصفحة):</span>${text(c.context)}</div>` : ""}
      <div class="msg bot"><span>رد المعلم الآلي:</span>${text(c.reply)}</div>
      ${c.correction ? `<div class="msg fix"><span>تصحيحك:</span>${text(c.correction)}<i>${c.seen_at ? "الطالب شافه " + esc(when(c.seen_at)) : "لسه الطالب ما شافهوش"}</i></div>` : ""}
      <details class="fx"><summary>${c.correction ? "عدّل التصحيح أو امسحه" : "اكتب تصحيح للطالب"}</summary>
        <form method="post" action="#c${c.id}">${hidden}${showAll ? `<input type="hidden" name="all" value="1">` : ""}<input type="hidden" name="action" value="correct"><input type="hidden" name="id" value="${c.id}">
          <textarea name="correction" placeholder="اكتب التصحيح اللي هيوصل للطالب. لو مسحت الكلام وحفظت، التصحيح بيتشال.">${esc(c.correction || "")}</textarea>
          <button>احفظ التصحيح</button></form></details>
    </details>`).join("") || `<p class="note">${showAll ? "لسه مفيش رسايل." : "النهارده لسه محدش سأل المعلم الآلي."}</p>`}
    ${modeBtn}`));
}
