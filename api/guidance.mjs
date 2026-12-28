// «النماذج الاسترشادية» (البند ١١، طلب المعلم ١٨ ديسمبر): الطالب بيحل كل نموذج مرة واحدة، والمعلم الآلي بيصححه.
// كل العمليات POST بـ op (ماعدا الصوت GET):
// - list: حالة كل نموذج ودرجته
// - start: بيبدأ النموذج أول مرة (بعد شاشة التنبيه)، ولو كان بدأ بيكمّل منه بإجاباته ووقته
// - save: الإجابات + نبضة الوقت. الصفحة بتبعت نبضة كل ١٥ ثانية وهي قدام الطالب، والوقت بيزيد بالفرق من آخر نبضة
//   لحد ٤٥ ثانية بس. لو الفرق أكبر يبقى الطالب كان قافل الصفحة، فالوقت ده مبيتحسبش (الوقت بيقف لما يخرج)
// - submit: التسليم. التصحيح بيشتغل في الخلفية (waitUntil)، والصفحة بتسأل result لحد ما يخلص
// - result: الحالة والنتيجة. regrade: يعيد التصحيح بس (مش الحل) لو فشل لسبب تقني
// - GET ?op=audio&m=٣: تسجيل الإملاء، للطالب اللي بدأ النموذج بس
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql, ensureTable, logEvent, isFem } from "./_db.mjs";
import { requireStudent, bodyOf, limiter, G } from "./_auth.mjs";
import { guidanceData, modelOf, questionsOf, keyOf, startGrading, TIME_LIMIT_MIN, MAX_GRADE_TRIES, essayNote, overNote } from "./_guidance-grade.mjs";

const tooMany = limiter(1500, 60 * 60 * 1000);
const BEAT_GAP = 45; // ثانية: أكبر فرق بين نبضتين بيتحسب وقت
const LETTERS = ["أ", "ب", "ج", "د"];

const modelNum = v => { const n = Number(v); return modelOf(n) ? n : 0; };

// الإجابات: { "٣": "ب", "٤": "نص…" } بأرقام عادية. الاختيار من متعدد حرف من الأربعة بس، والباقي نص. السؤال الملغي ملوش إجابة
function cleanAnswers(raw, m){
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const types = new Map(questionsOf(m).filter(q => !q.cancelled).map(q => [q.n, q.type]));
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(k), t = types.get(n);
    if (!t || typeof v !== "string") continue;
    if (t === "handwriting") continue;
    if (t === "mcq") { if (LETTERS.includes(v)) out[n] = v; continue; }
    const s = v.slice(0, t === "essay" ? 8000 : 3000);
    if (s.trim()) out[n] = s;
  }
  return out;
}

const view = (r, fem) => r && ({
  status: r.status, answers: r.status === "started" ? r.answers : undefined, usedSeconds: r.used_seconds,
  // تنبيه التعبير وتنبيه الوقت بيتبعتوا بآخر نص دايمًا وبنوع الطالب (ولد/بنت)، حتى للتصحيح القديم (بيتحفظوا مع التصحيح وقت ما يطلع)
  limitSeconds: TIME_LIMIT_MIN * 60, result: r.status === "graded" && r.result ? { ...r.result, essayNote: essayNote(fem), overNote: r.result.overMinutes != null ? overNote(r.result.overMinutes, fem) : r.result.overNote } : undefined,
  submittedAt: r.submitted_at, canRegrade: r.status === "failed" && r.grade_tries < MAX_GRADE_TRIES,
});

// تسجيل الإملاء: بيتقرا من الملفات اللي مع الدالة (vercel.json → includeFiles)، وبيدعم Range عشان التقديم والترجيع
const AUDIO = new Map();
function sendAudio(req, res, n){
  let buf = AUDIO.get(n);
  if (!buf) { try { buf = readFileSync(join(process.cwd(), "guidance", "audio", n + ".mp3")); AUDIO.set(n, buf); } catch { return res.status(404).json({ error: "التسجيل غير موجود." }); } }
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, max-age=3600");
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : buf.length - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : buf.length - 1;
    start = Math.max(0, start); end = Math.min(buf.length - 1, end);
    if (start > end) { res.setHeader("Content-Range", `bytes */${buf.length}`); return res.status(416).end(); }
    res.setHeader("Content-Range", `bytes ${start}-${end}/${buf.length}`);
    res.setHeader("Content-Length", end - start + 1);
    return res.status(206).end(buf.subarray(start, end + 1));
  }
  res.setHeader("Content-Length", buf.length);
  return res.status(200).end(buf);
}

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  const s = await requireStudent(req, res);
  if (!s) return;
  const fem = isFem(s.student.cls, s.student.name);
  if (!sql) return res.status(500).json({ error: "تعذّر الاتصال الآن." });
  const body = req.method === "POST" ? bodyOf(req) : {};
  const op = String(req.query?.op || body.op || "");
  if (tooMany("s" + s.studentId)) return res.status(429).json({ error: G(s, "طلبات كثيرة، انتظر قليلًا.", "طلبات كثيرة، انتظري قليلًا.") });
  try {
    await ensureTable();
    const me = s.studentId;

    if (op === "audio" && (req.method === "GET" || req.method === "HEAD")) {
      const n = modelNum(req.query?.m);
      if (!n) return res.status(400).json({ error: "m?" });
      const [row] = await sql`SELECT status FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`;
      if (!row) return res.status(403).json({ error: G(s, "ابدأ النموذج أولًا.", "ابدئي النموذج أولًا.") });
      return sendAudio(req, res, n);
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

    if (op === "list") {
      const rows = await sql`SELECT model, status, score, used_seconds, last_beat, grading_started_at FROM guidance_attempts WHERE student_id = ${me}`;
      const keys = await sql`SELECT model FROM guidance_keys`;
      const ready = new Set(keys.map(k => Number(k.model)));
      const by = new Map(rows.map(r => [Number(r.model), r]));
      return res.status(200).json({
        limitSeconds: TIME_LIMIT_MIN * 60,
        models: guidanceData().models.map(m => {
          const r = by.get(m.n);
          return { n: m.n, title: m.title, ready: ready.has(m.n), status: r?.status || "new", score: r?.score == null ? null : Number(r.score), usedSeconds: r?.used_seconds || 0 };
        }),
      });
    }

    const n = modelNum(body.m);
    if (!n) return res.status(400).json({ error: "m?" });
    const m = modelOf(n);

    if (op === "start") {
      if (!(await keyOf(n))) return res.status(409).json({ error: "هذا النموذج لم يُجهَّز بعد." });
      await sql`INSERT INTO guidance_attempts (student_id, model) VALUES (${me}, ${n}) ON CONFLICT DO NOTHING`;
      // الرجوع للنموذج: آخر نبضة بتبقى دلوقتي، ومن غير ما يتحسب وقت الغياب
      const [r] = await sql`UPDATE guidance_attempts SET last_beat = now() WHERE student_id = ${me} AND model = ${n} AND status = 'started'
        RETURNING *`;
      const row = r || (await sql`SELECT * FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`)[0];
      if (row.used_seconds === 0 && row.status === "started") logEvent({ device: s.device, studentId: me, kind: "exam", lesson: "guidance", detail: "start " + n }).catch(() => {});
      return res.status(200).json(view(row, fem));
    }

    if (op === "save" || op === "submit") {
      let json = null;
      if (body.answers !== undefined) {
        const a = cleanAnswers(body.answers, m);
        if (!a) return res.status(400).json({ error: "answers?" });
        json = JSON.stringify(a);
        if (json.length > 90000) return res.status(413).json({ error: "الإجابات أطول من المسموح." });
      }
      const [r] = await sql`UPDATE guidance_attempts SET
          used_seconds = used_seconds + CASE WHEN last_beat IS NOT NULL AND now() - last_beat <= make_interval(secs => ${BEAT_GAP})
            THEN GREATEST(0, EXTRACT(EPOCH FROM now() - last_beat))::int ELSE 0 END,
          last_beat = now(),
          answers = COALESCE(${json}::jsonb, answers)
        WHERE student_id = ${me} AND model = ${n} AND status = 'started'
        RETURNING *`;
      if (!r) {
        const [row] = await sql`SELECT * FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`;
        if (!row) return res.status(404).json({ error: G(s, "لم تبدأ هذا النموذج.", "لم تبدئي هذا النموذج.") });
        return res.status(op === "submit" ? 200 : 409).json(view(row, fem));
      }
      if (op === "save") return res.status(200).json({ status: r.status, usedSeconds: r.used_seconds });
      const [g] = await sql`UPDATE guidance_attempts SET status = 'grading', submitted_at = now(), grading_started_at = now(), grade_tries = grade_tries + 1
        WHERE student_id = ${me} AND model = ${n} AND status = 'started' RETURNING *`;
      if (!g) { const [row] = await sql`SELECT * FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`; return res.status(200).json(view(row, fem)); }
      logEvent({ device: s.device, studentId: me, kind: "exam", lesson: "guidance", detail: "submit " + n }).catch(() => {});
      startGrading(me, n);
      return res.status(200).json(view(g, fem));
    }

    if (op === "result") {
      // التصحيح وقف في النص (الدالة اتقفلت): بعد ٦ دقايق بيتحسب فشل، والطالب يقدر يعيده
      await sql`UPDATE guidance_attempts SET status = 'failed', error = 'timeout' WHERE student_id = ${me} AND model = ${n} AND status = 'grading' AND grading_started_at < now() - interval '6 minutes'`;
      const [row] = await sql`SELECT * FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`;
      if (!row) return res.status(200).json({ status: "new" });
      return res.status(200).json(view(row, fem));
    }

    if (op === "regrade") {
      const [g] = await sql`UPDATE guidance_attempts SET status = 'grading', grading_started_at = now(), grade_tries = grade_tries + 1, error = NULL
        WHERE student_id = ${me} AND model = ${n} AND status = 'failed' AND grade_tries < ${MAX_GRADE_TRIES} RETURNING *`;
      if (!g) { const [row] = await sql`SELECT * FROM guidance_attempts WHERE student_id = ${me} AND model = ${n}`; return res.status(409).json(view(row, fem) || { status: "new" }); }
      startGrading(me, n);
      return res.status(200).json(view(g, fem));
    }

    return res.status(400).json({ error: "op?" });
  } catch (e) {
    console.error("guidance:", e.message);
    return res.status(500).json({ error: G(s, "حدثت مشكلة، حاول مرة أخرى.", "حدثت مشكلة، حاولي مرة أخرى.") });
  }
}
