// «مراسلة المعلم» (طلب المعلم ١٩ ديسمبر): محادثة الطالب مع المعلم في messages.html، والمعلم بيرد من «إدارة منصة بيان» (api/_admin/chat.mjs).
// الطالب بيشوف رسايله هو بس: الطالب بيتاخد من كوكي الدخول، مش من اللي الصفحة بتبعته.
// - op: "list": آخر ٣٠٠ رسالة (الصفحة بتسأل كل ١٥ ثانية وهي ظاهرة)، وبتعلّم رسايل المعلم إنها اتشافت (المعلم بيشوف «شافها»)
// - op: "send": رسالة جديدة من الطالب للمعلم
// - op: "unread": عدد رسايل المعلم اللي لسه ما اتشافتش (الرقم على «مراسلة المعلم» في الرئيسية)
// الطالب مبيعرفش المعلم قرا رسالته ولا لأ (قرار المعلم ١٩ ديسمبر)، فمفيش seen_at في اللي بيرجع له.
import { sql, cors } from "./_db.mjs";
import { requireStudent, bodyOf, limiter, G } from "./_auth.mjs";

const MAX = 2000;
const tooMany = limiter(30, 60 * 60 * 1000); // ٣٠ رسالة في الساعة لكل طالب
const out = r => ({ id: Number(r.id), me: !r.from_teacher, text: r.body, ts: r.ts });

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
    if (body.op === "unread") {
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM teacher_chat WHERE student_id = ${me} AND from_teacher AND seen_at IS NULL`;
      return res.status(200).json({ unread: Number(n) });
    }
    if (body.op === "send") {
      const text = String(body.text || "").trim().slice(0, MAX);
      if (!text) return res.status(400).json({ error: G(s, "اكتب رسالتك أولًا.", "اكتبي رسالتك أولًا.") });
      if (tooMany("s" + me)) return res.status(429).json({ error: G(s, "أرسلت رسائل كثيرة، حاول مرة أخرى بعد قليل.", "أرسلتِ رسائل كثيرة، حاولي مرة أخرى بعد قليل.") });
      const [row] = await sql`INSERT INTO teacher_chat (student_id, from_teacher, body, device)
        VALUES (${me}, false, ${text}, ${s.device}) RETURNING id, ts, from_teacher, body`;
      return res.status(200).json({ ok: true, message: out(row) });
    }
    if (body.op === "list") {
      const rows = await sql`SELECT * FROM (SELECT id, ts, from_teacher, body FROM teacher_chat WHERE student_id = ${me} ORDER BY id DESC LIMIT 300) x ORDER BY id`;
      // لحد آخر رسالة رجعت بس: رسالة المعلم اللي توصل بين القراءة والتعليم دي متتعلّمش إنها اتشافت قبل ما تظهر له
      const last = rows.length ? Number(rows[rows.length - 1].id) : 0;
      if (rows.some(r => r.from_teacher)) await sql`UPDATE teacher_chat SET seen_at = now() WHERE student_id = ${me} AND from_teacher AND seen_at IS NULL AND id <= ${last}`;
      return res.status(200).json({ messages: rows.map(out) });
    }
    return res.status(400).json({ error: "طلب غير معروف." });
  } catch (e) {
    console.error("chat:", e.message);
    return res.status(500).json({ error: G(s, "تعذّر الاتصال الآن، حاول مرة أخرى بعد قليل.", "تعذّر الاتصال الآن، حاولي مرة أخرى بعد قليل.") });
  }
}
