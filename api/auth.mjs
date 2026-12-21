// دخول الطالب (طلب المعلم ١٧ ديسمبر بالكود، و٢١ ديسمبر باسم مستخدم وكلمة مرور). دالة واحدة فيها كل العمليات (?op=) عشان عدد الدوال يفضل قليل:
// - login: الطالب بيكتب اسم المستخدم وكلمة المرور (أو الكود لو لسه ماعندوش حساب) في login.html. على جهازين بس، والجهاز التالت بيترفض لحد ما المعلم يمسح جهاز من الإدارة.
// - passwd: الطالب بيغيّر كلمة المرور من account.html. أي جهاز تاني داخل بيطلع (ver بيزيد) ويدخل بالجديدة.
// - me: كل صفحة بتسأل هنا أول ما تتفتح (assets/js/auth.js): الطالب لسه مسموح له؟ وبتجدد الدخول ٣٠ يوم كمان.
// - logout: «مش انت؟ اخرج» في آخر الرئيسية. الجهاز بيفضل محسوب من الجهازين.
import { randomUUID } from "node:crypto";
import { sql, ensureTable, isFem } from "./_db.mjs";
import { getSession, touch, setStudentCookie, clearCookie, STUDENT_COOKIE, MAX_DEVICES, ipOf, bodyOf, normUser, normPass, checkPass, hashPass, PASS_MIN } from "./_auth.mjs";
import { isClosed, CLOSED_MSG } from "./_closed.mjs";

// محاولات الكود الغلط في ربع الساعة: ١٠ من نفس الجهاز، و١٠٠ من نفس الـ IP.
// الفصل كله ممكن يبقى على نفس الشبكة (نفس الـ IP)، فطالب بيغلط كتير بيتقفل هو بس مش الفصل كله.
// والتخمين مستحيل: كل اسم ليه أكتر من ٥ مليون كود ممكن.
const FAILS = new Map();
const recentFails = key => (FAILS.get(key) || []).filter(t => Date.now() - t < 15 * 60 * 1000);
const addFail = key => FAILS.set(key, recentFails(key).concat(Date.now()));

// وصف الجهاز اللي بيظهر للمعلم في الإدارة (Android · Chrome …)
function deviceLabel(ua){
  ua = String(ua || "");
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux" : "جهاز";
  const br = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera"
    : /Firefox\/|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return br ? `${os} · ${br}` : os;
}

// أسئلة الجهاز ده ورسايله وأحداثه القديمة (من قبل الأكواد) بتتنقل على اسم الطالب أول ما يدخل منه
async function linkDevice(studentId, device){
  await sql`UPDATE events SET student_id = ${studentId} WHERE device = ${device} AND student_id IS NULL`;
  await sql`UPDATE tutor_log SET student_id = ${studentId} WHERE device = ${device} AND student_id IS NULL`;
  await sql`UPDATE feedback SET student_id = ${studentId} WHERE device = ${device} AND student_id IS NULL`;
}

const DUMMY = "s1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
const MSG = {
  wrong: "الرمز غير صحيح. تأكد منه وحاول مرة أخرى.",
  blocked: "حسابك موقوف. تواصل مع معلمك.",
  full: "فُتح هذا الرمز على جهازين من قبل. إن غيّرت هاتفك، فتواصل مع معلمك ليحذف الجهاز القديم.",
  many: "حاولت الدخول ببيانات خاطئة مرات كثيرة. انتظر ربع ساعة ثم حاول مرة أخرى.",
  wrongUser: "اسم المستخدم أو كلمة المرور غير صحيح. تأكد منهما وحاول مرة أخرى.",
  emptyUser: "اكتب اسم المستخدم وكلمة المرور.",
  useUser: "أصبح الدخول باسم المستخدم وكلمة المرور اللذين أعطاهما لك المعلم.",
  later: "تعذّر الدخول الآن، حاول مرة أخرى بعد قليل.",
};

async function login(req, res, body){
  const ip = ipOf(req), devKey = ip + "|" + String(body.device || "").slice(0, 64);
  // ٢٠٠ غلطة من نفس الشبكة (كانت ١٠٠ أيام الكود): أول يوم كلمات المرور كتير من الطلاب هيغلطوا فيها، وممكن يبقوا على واي فاي واحد
  if (recentFails(devKey).length >= 10 || recentFails(ip).length >= 200) return res.status(429).json({ error: MSG.many });
  if (!process.env.SESSION_SECRET) { console.error("auth: SESSION_SECRET missing"); return res.status(500).json({ error: MSG.later }); }
  let st;
  if (body.username !== undefined) {
    // اسم المستخدم وكلمة المرور: ١٠ محاولات غلط لنفس الاسم في ربع الساعة، وبعدها الاسم ده بيستنى (عشان محدش يخمّن كلمة مرور غيره)
    const u = normUser(body.username), pw = normPass(body.password), uKey = "u|" + u;
    if (!u || !pw) return res.status(400).json({ error: MSG.emptyUser });
    if (recentFails(uKey).length >= 10) return res.status(429).json({ error: MSG.many });
    [st] = await sql`SELECT id, name_ar, class, status, ver, pass_hash, pass_changed_at FROM students WHERE username = ${u}`;
    // لو الاسم مش موجود بنشفّر برضه، عشان الرد ياخد نفس الوقت ومحدش يعرف من السرعة إن الاسم موجود
    if (!st?.pass_hash) await checkPass(pw, DUMMY);
    if (!st || !st.pass_hash || !(await checkPass(pw, st.pass_hash))) { addFail(ip); addFail(devKey); addFail(uKey); return res.status(401).json({ error: MSG.wrongUser }); }
  } else {
    const code = String(body.code || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 40);
    if (!code) return res.status(400).json({ error: "اكتب الرمز أولًا." });
    [st] = await sql`SELECT id, name_ar, class, status, ver, pass_hash, pass_changed_at FROM students WHERE code = ${code}`;
    if (!st) { addFail(ip); addFail(devKey); return res.status(401).json({ error: MSG.wrong }); }
    // اللي اتعمله حساب مبيدخلش بالكود تاني (اللي داخل فعلًا بيفضل داخل)
    if (st.pass_hash) return res.status(401).json({ error: MSG.useUser, why: "useuser" });
  }
  if (st.status === "blocked") return res.status(403).json({ error: MSG.blocked, why: "blocked" });

  // رقم الجهاز: نفس الرقم اللي الجهاز حافظه من قبل الأكواد (device:v1)، عشان حاجاته القديمة تتربط بيه
  let device = String(body.device || "");
  if (!/^[A-Za-z0-9-]{8,64}$/.test(device)) device = randomUUID();
  const devs = await sql`SELECT id, device FROM student_devices WHERE student_id = ${st.id} AND removed_at IS NULL ORDER BY first_seen, id`;
  let row = devs.find(d => d.device === device);
  if (row) {
    await sql`UPDATE student_devices SET last_seen = now() WHERE id = ${row.id}`;
  } else {
    if (devs.length >= MAX_DEVICES) return res.status(403).json({ error: MSG.full, why: "full" });
    [row] = await sql`INSERT INTO student_devices (student_id, device, label) VALUES (${st.id}, ${device}, ${deviceLabel(req.headers["user-agent"])}) RETURNING id, device`;
    devs.push(row);
    await linkDevice(st.id, device);
  }
  await sql`UPDATE students SET last_seen = now() WHERE id = ${st.id}`;
  setStudentCookie(res, Number(st.id), Number(row.id), Number(st.ver));
  return res.status(200).json({
    ok: true, name: st.name_ar, cls: st.class, fem: isFem(st.class, st.name_ar), device,
    deviceNo: devs.findIndex(d => Number(d.id) === Number(row.id)) + 1, maxDevices: MAX_DEVICES,
    passDefault: !!st.pass_hash && !st.pass_changed_at,
  });
}

// تغيير كلمة المرور (account.html). الكلام للطالب الداخل، فبالمذكر أو المؤنث.
async function passwd(req, res, body){
  const s = await getSession(req);
  if (!s.ok) return res.status(s.why === "db" ? 500 : 401).json({ error: "يجب أن تدخل أولًا.", why: s.why });
  const fem = isFem(s.student.cls, s.student.name), g = (m, f) => (fem ? f : m);
  if (!s.student.hasPass) return res.status(400).json({ error: g("ليس لحسابك كلمة مرور بعد. تواصل مع معلمك.", "ليس لحسابك كلمة مرور بعد. تواصلي مع معلمك.") });
  const key = "pw|" + s.studentId;
  if (recentFails(key).length >= 5) return res.status(429).json({ error: g("أدخلت كلمة المرور الحالية خطأً مرات كثيرة. انتظر ربع ساعة ثم حاول مرة أخرى.", "أدخلتِ كلمة المرور الحالية خطأً مرات كثيرة. انتظري ربع ساعة ثم حاولي مرة أخرى.") });
  const old = normPass(body.old), nw = normPass(body.new);
  if (!old || !nw) return res.status(400).json({ error: g("اكتب كلمة المرور الحالية والجديدة.", "اكتبي كلمة المرور الحالية والجديدة.") });
  if (!(await checkPass(old, s.passHash))) { addFail(key); return res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة.", field: "old" }); }
  if (nw.length < PASS_MIN) return res.status(400).json({ error: "يجب أن تكون كلمة المرور الجديدة ستة أحرف أو أرقام على الأقل.", field: "new" });
  if (nw === old) return res.status(400).json({ error: g("اختر كلمة مرور جديدة غير الحالية.", "اختاري كلمة مرور جديدة غير الحالية."), field: "new" });
  if (normUser(nw) === s.student.username) return res.status(400).json({ error: g("لا تجعل كلمة المرور مثل اسم المستخدم.", "لا تجعلي كلمة المرور مثل اسم المستخدم."), field: "new" });
  const [r] = await sql`UPDATE students SET pass_hash = ${await hashPass(nw)}, pass_changed_at = now(), ver = ver + 1 WHERE id = ${s.studentId} RETURNING ver`;
  setStudentCookie(res, s.studentId, s.deviceRow, Number(r.ver));
  return res.status(200).json({ ok: true });
}

async function me(req, res){
  const s = await getSession(req);
  if (!s.ok) {
    // الكوكي بتتشال لو الطالب اتوقف أو جهازه اتمسح أو الكود اتغيّر، فالصفحات نفسها بتتقفل عليه (middleware.js) مش البيانات بس
    if (s.why !== "db") clearCookie(res, STUDENT_COOKIE);
    // mode: صفحة الدخول بتبدأ باسم المستخدم وكلمة المرور أول ما يبقى فيه حسابات، وقبلها بالكود
    const mode = s.why === "db" ? "code" : (await sql`SELECT 1 FROM students WHERE pass_hash IS NOT NULL LIMIT 1`).length ? "user" : "code";
    return res.status(s.why === "db" ? 500 : s.why === "blocked" ? 403 : 401).json({ ok: false, why: s.why, mode });
  }
  await touch(s);
  setStudentCookie(res, s.studentId, s.deviceRow, s.ver);
  return res.status(200).json({ ok: true, name: s.student.name, cls: s.student.cls, fem: isFem(s.student.cls, s.student.name), device: s.device,
    username: s.student.username, hasPass: s.student.hasPass, passDefault: s.student.passDefault });
}

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const body = bodyOf(req);
  const op = String(req.query?.op || body.op || "");
  if (op === "logout") { clearCookie(res, STUDENT_COOKIE); return res.status(200).json({ ok: true }); }
  if (isClosed()) return res.status(503).json({ error: CLOSED_MSG, why: "closed" });
  if (!sql) return res.status(500).json({ error: MSG.later });
  try {
    await ensureTable();
    if (op === "login") return await login(req, res, body);
    if (op === "me") return await me(req, res);
    if (op === "passwd") return await passwd(req, res, body);
    return res.status(400).json({ error: "op?" });
  } catch (e) {
    console.error("auth:", e.message);
    return res.status(500).json({ error: MSG.later, why: "db" });
  }
}
