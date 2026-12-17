// تقدّم الطالب في كل درس (طلب المعلم ١٧ ديسمبر): نفس اللي بيتحفظ على الجهاز (lesson:<id>:v1)، بيتحفظ هنا كمان باسم الطالب،
// عشان لو فتح من جهازه التاني يلاقي اللي خلّصه، والمعلم يشوفه في ملف الطالب في «إدارة منصة بيان».
// - get: قبل ما الدرس يبدأ (assets/js/auth.js → BayanSync.pull)
// - set: بعد كل حفظ على الجهاز بثانيتين. data.t هو وقت الحفظ على الجهاز، والأحدث بس هو اللي بيتكتب
import { sql, ensureTable } from "./_db.mjs";
import { requireStudent, bodyOf, limiter } from "./_auth.mjs";

const tooMany = limiter(300, 60 * 60 * 1000);

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = bodyOf(req);
  const lesson = String(body.lesson || "");
  if (!/^[a-z0-9-]{1,64}$/i.test(lesson)) return res.status(400).json({ error: "lesson?" });
  const s = await requireStudent(req, res);
  if (!s) return;
  try {
    await ensureTable();
    if (body.op === "get") {
      const [row] = await sql`SELECT data FROM progress WHERE student_id = ${s.studentId} AND lesson = ${lesson}`;
      return res.status(200).json({ data: row ? row.data : null });
    }
    if (body.op === "set") {
      const data = body.data;
      if (!data || typeof data !== "object" || Array.isArray(data)) return res.status(400).json({ error: "data?" });
      const json = JSON.stringify(data);
      if (json.length > 50000) return res.status(413).json({ error: "كبير" });
      if (tooMany("s" + s.studentId)) return res.status(429).json({ error: "كتير" });
      const t = Number.isFinite(data.t) ? Math.round(data.t) : 0;
      await sql`INSERT INTO progress (student_id, lesson, data) VALUES (${s.studentId}, ${lesson}, ${json}::jsonb)
        ON CONFLICT (student_id, lesson) DO UPDATE SET data = EXCLUDED.data, updated_at = now()
        WHERE COALESCE((progress.data->>'t')::numeric, 0) <= ${t}`;
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "op?" });
  } catch (e) {
    console.error("progress:", e.message);
    return res.status(500).json({ error: "db" });
  }
}
