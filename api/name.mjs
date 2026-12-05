// «أخبر المعلم باسمك» (اختياري): الطالب بيكتب اسمه تحت رد المعلم الآلي، والاسم بيتحط جنب كل أسئلته من الجهاز ده في صفحة الإحصائيات،
// حتى الأسئلة اللي سألها قبل ما يكتبه. لو غيّر الاسم بعدين، الاسم الجديد بيتحط مكان القديم.
import { sql, ensureTable, cors } from "./_db.mjs";

// حد بسيط: ٢٠ مرة في الساعة لكل جهاز (بيتصفّر لما الدالة تتشغّل من جديد)
const HITS = new Map();
function tooMany(key){
  const now = Date.now(), list = (HITS.get(key) || []).filter(t => now - t < 60 * 60 * 1000);
  list.push(now); HITS.set(key, list);
  return list.length > 20;
}

export default async function handler(req, res){
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const device = String(body?.device || "").trim().slice(0, 64);
  const name = String(body?.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  // «anon» معناها إن الجهاز مقدرش يحفظ رقمه، فمينفعش نربط بيه اسم
  if (!device || device === "anon") return res.status(400).json({ error: "مقدرناش نحفظ الاسم على الجهاز ده." });
  if (!name) return res.status(400).json({ error: "اكتب اسمك الأول." });
  if (tooMany(device)) return res.status(429).json({ error: "جرّب تاني بعد شوية." });
  if (!sql) return res.status(500).json({ error: "مقدرناش نحفظ الاسم دلوقتي، جرّب تاني بعد شوية." });
  try {
    await ensureTable();
    await sql`UPDATE tutor_log SET name = ${name} WHERE device = ${device}`;
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("name:", e.message);
    return res.status(500).json({ error: "مقدرناش نحفظ الاسم دلوقتي، جرّب تاني بعد شوية." });
  }
}
