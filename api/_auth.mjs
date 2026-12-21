// الدخول بالكود (طلب المعلم ١٧ ديسمبر): كوكي موقّعة بالمفتاح SESSION_SECRET (في إعدادات Vercel).
// نفس طريقة التوقيع موجودة في middleware.js (اللي بيقفل صفحات المنصة قدام أي حد مدخلش)، فلو اتغيّرت هنا لازم تتغيّر هناك.
// الكوكي فيها رقم الطالب ورقم جهازه وver بتاعه بس، والتأكد إن الطالب مش موقوف وجهازه ما اتمسحش بيحصل هنا من القاعدة (getSession).
import { createHmac, timingSafeEqual, scrypt, randomBytes, randomInt } from "node:crypto";
import { sql, ensureTable, isFem } from "./_db.mjs";
import { isClosed, CLOSED_MSG } from "./_closed.mjs";

export const STUDENT_COOKIE = "bayan_s";
export const ADMIN_COOKIE = "bayan_admin";
export const STUDENT_DAYS = 30;   // الطالب بيفضل داخل ٣٠ يوم، وبتتجدد مع كل فتح للمنصة (me)
export const MAX_DEVICES = 2;     // الكود على جهازين بس

// ===== اسم المستخدم وكلمة المرور (طلب المعلم ٢١ ديسمبر) =====
// الأرقام العربية (١٢٣) بتتحوّل لأرقام عادية، عشان الطالب اللي كيبورده عربي يدخل عادي.
const digits = s => String(s ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6F0);
export const normUser = s => digits(s).normalize("NFKC").toLowerCase().replace(/\s+/g, "").slice(0, 60);
export const normPass = s => digits(s).normalize("NFC").trim().slice(0, 100);
export const PASS_MIN = 6;
// كلمة مرور عشوائية ٦ أرقام (لما المعلم يدوس «كلمة مرور جديدة» في الإدارة)
export const randomPass = () => String(randomInt(0, 1000000)).padStart(6, "0");
const scryptP = (pw, salt) => new Promise((ok, no) => scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPass(pw){
  const salt = randomBytes(16);
  return "s1$" + salt.toString("base64") + "$" + (await scryptP(normPass(pw), salt)).toString("base64");
}
export async function checkPass(pw, stored){
  const [v, salt, h] = String(stored || "").split("$");
  if (v !== "s1" || !salt || !h) return false;
  const k = await scryptP(normPass(pw), Buffer.from(salt, "base64")), H = Buffer.from(h, "base64");
  return H.length === k.length && timingSafeEqual(H, k);
}

const SECRET = () => process.env.SESSION_SECRET || "";

export function sign(payload){
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", SECRET()).update(body).digest("base64url");
  return body + "." + sig;
}

export function verify(token){
  if (!SECRET() || !token) return null;
  const [body, sig] = String(token).split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", SECRET()).update(body).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(want);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || typeof p.exp !== "number" || p.exp * 1000 < Date.now()) return null;
  return p;
}

export function readCookie(req, name){
  const raw = String(req.headers.cookie || "");
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

// بيضيف Set-Cookie من غير ما يمسح أي كوكي تانية اتحطت في نفس الرد
export function setCookie(res, name, value, maxAgeSec){
  const c = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.round(maxAgeSec))}`;
  const prev = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", prev ? [].concat(prev, c) : c);
}
export const clearCookie = (res, name) => setCookie(res, name, "", 0);

export function studentToken(studentId, deviceRowId, ver){
  return sign({ s: studentId, d: deviceRowId, v: ver, exp: Math.floor(Date.now() / 1000) + STUDENT_DAYS * 86400 });
}
export function setStudentCookie(res, studentId, deviceRowId, ver){
  setCookie(res, STUDENT_COOKIE, studentToken(studentId, deviceRowId, ver), STUDENT_DAYS * 86400);
}

// الطالب اللي داخل دلوقتي، بعد ما نتأكد من القاعدة. بيرجّع { ok: true, ... } أو { ok: false, why }:
// why = "none" (مفيش كوكي أو التوقيع غلط) / "blocked" (موقوف) / "removed" (الجهاز اتمسح) / "changed" (الكود اتغيّر) / "db"
export async function getSession(req){
  const p = verify(readCookie(req, STUDENT_COOKIE));
  if (!p || !Number.isInteger(p.s) || !Number.isInteger(p.d)) return { ok: false, why: "none" };
  if (!sql) return { ok: false, why: "db" };
  await ensureTable();
  const [row] = await sql`SELECT s.id, s.name_ar, s.name_en, s.class, s.status, s.ver, s.code, s.username, s.pass_hash, s.pass_changed_at,
      d.id AS device_row, d.device, d.removed_at, d.last_seen AS device_seen
    FROM students s JOIN student_devices d ON d.student_id = s.id
    WHERE s.id = ${p.s} AND d.id = ${p.d}`;
  if (!row) return { ok: false, why: "none" };
  if (row.status === "blocked") return { ok: false, why: "blocked" };
  if (row.removed_at) return { ok: false, why: "removed" };
  if (Number(row.ver) !== p.v) return { ok: false, why: "changed" };
  return {
    ok: true,
    studentId: Number(row.id), deviceRow: Number(row.device_row), device: row.device, ver: Number(row.ver),
    student: { id: Number(row.id), name: row.name_ar, nameEn: row.name_en, cls: row.class, code: row.code,
      username: row.username || "", hasPass: !!row.pass_hash, passDefault: !!row.pass_hash && !row.pass_changed_at },
    passHash: row.pass_hash || "",
    deviceSeen: row.device_seen,
  };
}

// آخر دخول للطالب وللجهاز، مرة كل ٥ دقايق بالكتير عشان ميكتبش في القاعدة مع كل طلب
export async function touch(s){
  if (!s?.ok || !sql) return;
  if (s.deviceSeen && Date.now() - new Date(s.deviceSeen).getTime() < 5 * 60 * 1000) return;
  await sql`UPDATE student_devices SET last_seen = now() WHERE id = ${s.deviceRow}`;
  await sql`UPDATE students SET last_seen = now() WHERE id = ${s.studentId}`;
}

// الكلام للطالب الداخل: نسخة البنات لو الطالب بنت (isFem في _db.mjs)
export const G = (s, m, f) => (s?.student && isFem(s.student.cls, s.student.name) ? f : m);

// للدوال اللي محتاجة طالب داخل: لو مفيش بيرد هو بـ 401 وبيرجّع null
export async function requireStudent(req, res){
  if (isClosed()) { res.status(503).json({ error: CLOSED_MSG, why: "closed" }); return null; }
  let s;
  try { s = await getSession(req); } catch (e) { console.error("session:", e.message); s = { ok: false, why: "db" }; }
  if (s.ok) return s;
  res.status(s.why === "db" ? 500 : 401).json({ error: s.why === "blocked" ? "حسابك موقوف. تواصل مع معلمك." : "يجب أن تدخل برمزك أولًا.", why: s.why });
  return null;
}

// حد بسيط في الذاكرة (بيتصفّر لما الدالة تتشغّل من جديد)، زي باقي الدوال
export function limiter(max, windowMs){
  const hits = new Map();
  return key => {
    const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < windowMs);
    list.push(now); hits.set(key, list);
    return list.length > max;
  };
}

export const ipOf = req => String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";

export function bodyOf(req){
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  return body && typeof body === "object" ? body : {};
}
