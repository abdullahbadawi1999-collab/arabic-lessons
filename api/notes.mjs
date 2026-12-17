// رسايل المعلم للطالب: الموقع بيسأل هنا أول ما الطالب يفتحه «فيه حاجة من المعلم ليّا؟» (من أي جهاز من جهازينه، طلب المعلم ١٧ ديسمبر):
// - تصحيحات المعلم على ردود المعلم الآلي (notes)
// - ردود المعلم على رسايل الطالب في «قول ملاحظاتك» و«رأيك في بيان؟» (replies، طلب المعلم ٦ ديسمبر)
// ولما الطالب يدوس «تمام، فهمت» بيبعت هنا إنه شافهم (seen للتصحيحات، seenReplies للردود) عشان ميظهروش تاني.
import { sql, ensureTable, cors, LESSONS } from "./_db.mjs";
import { requireStudent, bodyOf } from "./_auth.mjs";

const ids = v => (Array.isArray(v) ? v : []).map(Number).filter(Number.isInteger).slice(0, 50);

export default async function handler(req, res){
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  res.setHeader("Cache-Control", "no-store");
  const body = bodyOf(req);
  const s = await requireStudent(req, res);
  if (!s) return;
  const me = s.studentId;
  try {
    const seen = ids(body?.seen), seenReplies = ids(body?.seenReplies);
    if (seen.length || seenReplies.length) {
      const done = seen.length ? await sql`UPDATE tutor_log SET seen_at = now() WHERE student_id = ${me} AND id = ANY(${seen}::bigint[]) RETURNING id` : [];
      const doneR = seenReplies.length ? await sql`UPDATE feedback SET seen_at = now() WHERE student_id = ${me} AND id = ANY(${seenReplies}::bigint[]) AND reply IS NOT NULL RETURNING id` : [];
      return res.status(200).json({ ok: true, updated: done.length + doneR.length });
    }
    const rows = await sql`SELECT id, lesson, message, reply, correction FROM tutor_log
      WHERE student_id = ${me} AND correction IS NOT NULL AND seen_at IS NULL ORDER BY corrected_at LIMIT 10`;
    const reps = await sql`SELECT id, message, reply FROM feedback
      WHERE student_id = ${me} AND reply IS NOT NULL AND seen_at IS NULL ORDER BY replied_at LIMIT 10`;
    return res.status(200).json({
      notes: rows.map(r => ({ id: Number(r.id), lesson: LESSONS[r.lesson] || "", message: r.message, reply: r.reply || "", correction: r.correction })),
      replies: reps.map(r => ({ id: Number(r.id), message: r.message, reply: r.reply })),
    });
  } catch (e) {
    console.error("notes:", e.message);
    return res.status(500).json({ error: "db", notes: [], replies: [] });
  }
}
