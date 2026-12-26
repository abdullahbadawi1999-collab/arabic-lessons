// قاعدة Neon المشتركة بين الدوال. الملف ده بيبدأ بـ _ عشان Vercel ميعملوش دالة لوحده.
// رابط القاعدة بيتحط في Vercel تلقائيًا لما تربط Neon من Storage (DATABASE_URL أو POSTGRES_URL).
import { neon } from "@neondatabase/serverless";

const URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
export const sql = URL ? neon(URL) : null;

let ready = null;
// جدول واحد للأحداث: مفيش فيه أي بيانات شخصية، بس رقم عشوائي للجهاز.
export function ensureTable(){
  if (!sql) return Promise.resolve(false);
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS events (
      id BIGSERIAL PRIMARY KEY,
      ts TIMESTAMPTZ NOT NULL DEFAULT now(),
      device TEXT NOT NULL,
      kind TEXT NOT NULL,
      lesson TEXT,
      detail TEXT
    )`;
    await sql`CREATE INDEX IF NOT EXISTS events_ts ON events (ts)`;
    // نص رسايل المعلم الآلي وردوده، عشان المعلم يشوفها في صفحة الإحصائيات
    await sql`CREATE TABLE IF NOT EXISTS tutor_log (
      id BIGSERIAL PRIMARY KEY,
      ts TIMESTAMPTZ NOT NULL DEFAULT now(),
      device TEXT,
      lesson TEXT,
      place TEXT,
      context TEXT,
      message TEXT NOT NULL,
      reply TEXT
    )`;
    // تصحيح المعلم على رد المعلم الآلي: بيظهر للطالب على نفس الجهاز أول ما يفتح المنصة
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS correction TEXT`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ`;
    // الموديل اللي رد وعدد التوكنز، عشان صفحة الإحصائيات تحسب التكلفة
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS model TEXT`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS input_tokens INTEGER`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS output_tokens INTEGER`;
    // «قول ملاحظاتك»: رسايل الطلاب للمعلم من الصفحة الرئيسية (الاسم اختياري)
    await sql`CREATE TABLE IF NOT EXISTS feedback (
      id BIGSERIAL PRIMARY KEY,
      ts TIMESTAMPTZ NOT NULL DEFAULT now(),
      device TEXT,
      name TEXT,
      message TEXT NOT NULL
    )`;
    // «رأيك في بيان؟» بعد المجموعات: الرسالة اتبعتت منين (الدرس والمجموعة والدرجة). في الرئيسية «الصفحة الرئيسية»
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS place TEXT`;
    // «أخبر المعلم باسمك» تحت رد المعلم الآلي (اختياري): الاسم بيتحط جنب كل أسئلة الطالب من نفس الجهاز
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS name TEXT`;
    // رد المعلم على «قول ملاحظاتك» و«رأيك في بيان؟» (طلب المعلم ٦ ديسمبر): بيظهر للطالب على نفس الجهاز أول ما يفتح المنصة، زي التصحيحات
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS reply TEXT`;
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS replied_at TIMESTAMPTZ`;
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ`;
    // الطالب رد على رد المعلم (أو على تصحيحه) من مربع «رد من المعلم» (طلب المعلم ٧ ديسمبر): رسالته بتتحفظ رسالة جديدة هنا،
    // ومعاها هي بترد على إيه: re_kind (reply = رد على رسالة في الجدول ده، correction = تصحيح في tutor_log)، re_id، وre_text نص المعلم ساعتها
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS re_kind TEXT`;
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS re_id BIGINT`;
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS re_text TEXT`;
    // رقم ثابت لكل جهاز («طالب ١، ٢…») في صفحة الإحصائيات، واحد في رسايل المعلم الآلي وفي ملاحظات الطلاب.
    // الرقم بيتحفظ أول مرة الجهاز يظهر في الصفحة، فبيفضل ثابت مهما بعت بعدين (studentNumbers في stats.mjs)
    await sql`CREATE TABLE IF NOT EXISTS student_no (
      device TEXT PRIMARY KEY,
      num INTEGER NOT NULL
    )`;
    // ===== أكواد الطلاب (طلب المعلم ١٧ ديسمبر): المنصة مبتتفتحش غير بكود، والكود على جهازين بس =====
    // class: 3A / 3B / 3C / 3D، و3Z لأي طالب من بره المدرسة، وTEST لأكواد التجربة (مش بتتعد في الإحصائيات)
    // ver: بيزيد مع «كود جديد» من الإدارة، فأي دخول قديم بالكود القديم بيبطل
    await sql`CREATE TABLE IF NOT EXISTS students (
      id SERIAL PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      class TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      ver INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      last_seen TIMESTAMPTZ
    )`;
    // أجهزة كل طالب: device هو نفس الرقم العشوائي اللي الجهاز بيحفظه (device:v1)، فأسئلة الجهاز ورسايله القديمة بتتربط بالطالب.
    // removed_at: المعلم مسح الجهاز من الإدارة، فبيطلع منه ومبيتحسبش من الجهازين
    await sql`CREATE TABLE IF NOT EXISTS student_devices (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL REFERENCES students(id),
      device TEXT NOT NULL,
      label TEXT,
      first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
      last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
      removed_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS student_devices_student ON student_devices (student_id)`;
    // ===== اسم مستخدم وكلمة مرور بدل الكود (طلب المعلم ٢١ ديسمبر) =====
    // username بيتحفظ بحروف صغيرة ومن غير مسافات. pass_hash: كلمة المرور متشفّرة (hashPass في _auth.mjs)، محدش يقدر يقراها.
    // pass_changed_at: الطالب غيّرها بنفسه (لو فاضية يبقى لسه بالكلمة اللي المعلم إداها له).
    // اللي عنده كلمة مرور مبيدخلش بالكود تاني، واللي لسه ماعندوش بيدخل بالكود عادي.
    await sql`ALTER TABLE students ADD COLUMN IF NOT EXISTS username TEXT`;
    await sql`ALTER TABLE students ADD COLUMN IF NOT EXISTS pass_hash TEXT`;
    await sql`ALTER TABLE students ADD COLUMN IF NOT EXISTS pass_changed_at TIMESTAMPTZ`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS students_username ON students (username)`;
    // تقدّم الطالب في كل درس (نفس اللي بيتحفظ على الجهاز)، عشان يلاقيه على جهازه التاني
    await sql`CREATE TABLE IF NOT EXISTS progress (
      student_id INTEGER NOT NULL REFERENCES students(id),
      lesson TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (student_id, lesson)
    )`;
    // كل حدث وسؤال ورسالة بيتسجّل معاه الطالب. صفوف الأجهزة القديمة بتاخد الطالب أول ما يدخل بكوده من نفس الجهاز (linkDevice)
    await sql`ALTER TABLE events ADD COLUMN IF NOT EXISTS student_id INTEGER`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS student_id INTEGER`;
    await sql`ALTER TABLE feedback ADD COLUMN IF NOT EXISTS student_id INTEGER`;
    // محادثات الطالب مع المعلم الآلي (طلب المعلم ١٧ ديسمبر بالليل): كل سؤال بيتسجّل برقم محادثته (thread) ومكانه في الصفحة (spot)
    // واسم المكان للطالب (spot_title)، عشان يرجع للمحادثة في نفس المكان أو من صفحة «محادثاتي» (chats.html)
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS thread TEXT`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS spot TEXT`;
    await sql`ALTER TABLE tutor_log ADD COLUMN IF NOT EXISTS spot_title TEXT`;
    await sql`CREATE INDEX IF NOT EXISTS tutor_log_student_ts ON tutor_log (student_id, ts)`;
    // ===== «النماذج الاسترشادية» (البند ١١، طلب المعلم ١٨ ديسمبر) =====
    // نموذج الإجابة ونص الإملاء لكل نموذج: بيترفعوا من «إدارة منصة بيان» (مش في الريبو، لأنه مفتوح على GitHub)
    await sql`CREATE TABLE IF NOT EXISTS guidance_keys (
      model INTEGER PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    // حل الطالب: مرة واحدة لكل نموذج. status: started (بيحل) / grading (بيتصحح) / graded / failed (التصحيح فشل، ويقدر يعيده)
    // used_seconds: الوقت وهو فاتح النموذج بس (من نبضات الصفحة). input/output_tokens بسعرها، عشان التكلفة
    await sql`CREATE TABLE IF NOT EXISTS guidance_attempts (
      student_id INTEGER NOT NULL REFERENCES students(id),
      model INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'started',
      answers JSONB NOT NULL DEFAULT '{}'::jsonb,
      used_seconds INTEGER NOT NULL DEFAULT 0,
      last_beat TIMESTAMPTZ,
      started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      submitted_at TIMESTAMPTZ,
      grading_started_at TIMESTAMPTZ,
      grade_tries INTEGER NOT NULL DEFAULT 0,
      graded_at TIMESTAMPTZ,
      result JSONB,
      score NUMERIC,
      error TEXT,
      ai_model TEXT,
      input_tokens INTEGER,
      output_tokens INTEGER,
      PRIMARY KEY (student_id, model)
    )`;
    // ===== «مراسلة المعلم» (طلب المعلم ١٩ ديسمبر): محادثة نص واحدة متصلة بين المعلم وكل طالب، مكان «أرسل ملاحظاتك» في الرئيسية =====
    // from_teacher: الرسالة من المعلم (من الإدارة) ولا من الطالب. seen_at: لرسالة المعلم = الطالب فتح صفحة المراسلة وشافها
    // (والمعلم بيشوف «شافها»)، ولرسالة الطالب = المعلم فتح المحادثة في الإدارة (للعدّ في الإدارة بس، الطالب مبيشوفهاش)
    await sql`CREATE TABLE IF NOT EXISTS teacher_chat (
      id BIGSERIAL PRIMARY KEY,
      ts TIMESTAMPTZ NOT NULL DEFAULT now(),
      student_id INTEGER NOT NULL REFERENCES students(id),
      from_teacher BOOLEAN NOT NULL,
      body TEXT NOT NULL,
      device TEXT,
      seen_at TIMESTAMPTZ
    )`;
    await sql`CREATE INDEX IF NOT EXISTS teacher_chat_student ON teacher_chat (student_id, id)`;
    return true;
  })().catch(e => { ready = null; throw e; });
  return ready;
}

export const LESSONS = { "al-mizan-alsarfi": "الميزان الصرفي", "ism-alfa3il": "اسم الفاعل", "ism-almaf3ol": "اسم المفعول", "siyagh-almubalagha": "صيغ المبالغة", "ism-almakan": "اسم المكان", "ism-alzaman": "اسم الزمان", "ism-alala": "اسم الآلة", "mawatin-aljamal": "كيف أستخرج مواطن الجمال", "nahw-exams": "نماذج امتحان شاملة (نحو فقط)", "nusus-exams": "امتحانات شاملة (نصوص فقط)", "guidance": "النماذج الاسترشادية" };

// سعر الموديلات بالدولار لكل مليون توكن [اللي بيتبعت، اللي بيتكتب] — التفكير بيتحسب مع اللي بيتكتب
export const PRICES = { "claude-opus-5-5": [4, 20], "claude-opus-5": [5, 25], "claude-opus-4-8": [5, 25], "claude-sonnet-5-5": [2, 10], "claude-sonnet-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5] };
export const costUSD = (model, inTok, outTok) => { const [i, o] = PRICES[model] || PRICES["claude-opus-5-5"]; return ((inTok || 0) * i + (outTok || 0) * o) / 1e6; };

export const KINDS = ["visit", "lesson", "video", "discover", "group", "groupdone", "discoverdone", "exam", "tutor"];
const clip = (s, n) => (s == null ? null : String(s).slice(0, n));

export async function logEvent({ device, studentId, kind, lesson, detail }){
  if (!sql || !KINDS.includes(kind)) return false;
  const d = clip(device, 64);
  if (!d) return false;
  await ensureTable();
  await sql`INSERT INTO events (device, student_id, kind, lesson, detail) VALUES (${d}, ${studentId ?? null}, ${kind}, ${clip(lesson, 64)}, ${clip(detail, 64)})`;
  return true;
}

export async function logTutor({ device, studentId, name, lesson, place, context, message, reply, model, inputTokens, outputTokens, thread, spot, spotTitle }){
  if (!sql) return false;
  await ensureTable();
  const int = n => (Number.isFinite(n) ? Math.round(n) : null);
  // context بيتحفظ كله (لحد ٥٠٠٠ حرف زي اللي الدالة بتقبله)، عشان الطالب لما يكمّل محادثته من صفحة «محادثاتي» المعلم الآلي يلاقي نفس اللي كان قدامه
  await sql`INSERT INTO tutor_log (device, student_id, name, lesson, place, context, message, reply, model, input_tokens, output_tokens, thread, spot, spot_title)
    VALUES (${clip(device, 64)}, ${studentId ?? null}, ${clip(String(name || "").trim(), 80) || null}, ${clip(lesson, 64)}, ${clip(place, 16)}, ${clip(context, 5000)}, ${clip(message, 600)}, ${clip(reply, 4000)}, ${clip(model, 64)}, ${int(inputTokens)}, ${int(outputTokens)}, ${clip(thread, 40)}, ${clip(spot, 64)}, ${clip(String(spotTitle || "").trim(), 120) || null})`;
  return true;
}

export const ALLOWED_ORIGINS = [
  "https://abdullahbadawi1999.github.io", // لو الاسم اتغيّر تاني
  "https://abdullahbadawi1999-collab.github.io", // اسم حساب GitHub الحالي (اترجع للاسم ده)
  "http://localhost:8766",
  "http://127.0.0.1:8766",
];
export function cors(req, res){
  const origin = req.headers.origin || "";
  const host = req.headers.host ? `https://${req.headers.host}` : "";
  if (ALLOWED_ORIGINS.includes(origin) || origin === host) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

// ===== المذكر والمؤنث (طلب المعلم ٢٠ ديسمبر) =====
// 3A و3B أولاد كلهم، و3C و3D و3Z بنات كلهم. المعلم الآلي والصفحات بيكلّموا البنت بالمؤنث وبيندهوا الطالب باسمه.
// أكواد التجربة (TEST): بنت لو الاسم الأول آخره «ة» (زي «سارة تجربة»)، عشان المعلم يقدر يجرّب نسخة البنات.
export const GIRL_CLASSES = ["3C", "3D", "3Z"];
const MALE_TA = new Set(["حمزة", "أسامة", "اسامة", "طلحة", "عبيدة", "معاوية", "عروة"]);
// الاسم الأول، والمركّب بيتحسب اسم واحد: «عبد الرحمن»، «أبو بكر»، «نور الدين»، «سيف الإسلام»
export function firstName(name){
  const w = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "";
  if (["عبد", "أبو", "ابو"].includes(w[0]) && w[1]) return w[0] + " " + w[1];
  if (/^(الدين|الله|الإسلام|الاسلام)$/.test(w[1] || "")) return w[0] + " " + w[1];
  return w[0];
}
export function isFem(cls, name){
  if (GIRL_CLASSES.includes(cls)) return true;
  if (cls === "TEST") { const f = firstName(name); return /ة$/.test(f) && !MALE_TA.has(f); }
  return false;
}
