// عدّاد الزيارات: الموقع بيبعت هنا لما حد يفتح الصفحة الرئيسية أو درس أو مجموعة أو نموذج امتحان.
// بيتسجّل باسم الطالب اللي داخل بكوده (كوكي الدخول)، ومن غير دخول مبيتسجّلش حاجة.
import { logEvent, cors } from "./_db.mjs";
import { getSession, bodyOf } from "./_auth.mjs";
import { isClosed } from "./_closed.mjs";

export default async function handler(req, res){
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  // sendBeacon بيبعت النص كـ text/plain، وbodyOf بيفكّه
  const body = bodyOf(req);
  if (isClosed()) return res.status(503).end();
  try {
    const s = await getSession(req);
    if (!s.ok) return res.status(401).end();
    await logEvent({ ...body, device: s.device, studentId: s.studentId });
  } catch (e) { console.error("hit:", e.message); }
  return res.status(204).end();
}
