// «قول ملاحظاتك» في الصفحة الرئيسية، و«رأيك في بيان؟» بعد كل مجموعة، ورد الطالب على رد المعلم أو تصحيحه (مربع «رد من المعلم» في track.js):
// الطالب بيبعت رسالة للمعلم، وبتظهر في صفحة الإحصائيات تحت «ملاحظات الطلاب».
import { sql, ensureTable, cors } from "./_db.mjs";

// حد بسيط: ١٠ رسايل في الساعة لكل جهاز (بيتصفّر لما الدالة تتشغّل من جديد)
const HITS = new Map();
function tooMany(key){
  const now = Date.now(), list = (HITS.get(key) || []).filter(t => now - t < 60 * 60 * 1000);
  list.push(now); HITS.set(key, list);
  return list.length > 10;
}

export default async function handler(req, res){
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const message = String(body?.message || "").trim().slice(0, 2000);
  const name = String(body?.name || "").trim().slice(0, 80) || null;
  const device = String(body?.device || "").slice(0, 64) || null;
  // الرسالة اتبعتت منين، زي «اسم الفاعل · متوسط · … · ٨ من ١٠»
  let place = String(body?.place || "").trim().slice(0, 160) || null;
  // re: الطالب بيرد على رد المعلم أو تصحيحه من مربع «رد من المعلم» ({ kind: "reply" | "correction", id })
  const reKind = ["reply", "correction"].includes(body?.re?.kind) ? body.re.kind : null, reId = Number(body?.re?.id);
  if (!message) return res.status(400).json({ error: "اكتب ملاحظتك الأول." });
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  if (tooMany(device || ip || "?")) return res.status(429).json({ error: "بعتّ رسايل كتير، جرّب تاني بعد شوية." });
  if (!sql) return res.status(500).json({ error: "مقدرناش نبعت دلوقتي، جرّب تاني بعد شوية." });
  try {
    await ensureTable();
    // بنتأكد إن الرد أو التصحيح ده فعلًا اتبعت للجهاز ده، وبناخد نص المعلم زي ما هو دلوقتي (لو اتعدّل بعدين، الصفحة بتوري اللي الطالب رد عليه)
    let re = null;
    if (reKind && Number.isInteger(reId) && device && device !== "anon") {
      const [row] = reKind === "reply"
        ? await sql`SELECT reply AS t FROM feedback WHERE id = ${reId} AND device = ${device} AND reply IS NOT NULL`
        : await sql`SELECT correction AS t FROM tutor_log WHERE id = ${reId} AND device = ${device} AND correction IS NOT NULL`;
      if (row) { re = { kind: reKind, id: reId, text: row.t }; place = reKind === "reply" ? "رد على ردك" : "رد على تصحيحك"; }
    }
    await sql`INSERT INTO feedback (device, name, message, place, re_kind, re_id, re_text)
      VALUES (${device}, ${name}, ${message}, ${place}, ${re?.kind ?? null}, ${re?.id ?? null}, ${re?.text ?? null})`;
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error("feedback:", e.message);
    return res.status(500).json({ error: "مقدرناش نبعت دلوقتي، جرّب تاني بعد شوية." });
  }
}
