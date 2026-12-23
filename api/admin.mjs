// «إدارة منصة بيان» (طلب المعلم ١٧ ديسمبر، مكان صفحة الإحصائيات): الدخول بكلمة السر STATS_KEY (في إعدادات Vercel)،
// وبعدها كوكي للمعلم ١٢ ساعة. الأقسام في api/_admin: نظرة سريعة، والطلاب وأكوادهم، والرسايل ومراسلة الطلاب، والإحصائيات، والنماذج الاسترشادية.
// كل زرار بيبعت POST هنا، وبعده الصفحة بترجع لنفسها (عشان التحديث ميكررش اللي اتعمل).
import { createHash, timingSafeEqual } from "node:crypto";
import { sql, ensureTable } from "./_db.mjs";
import { sign, verify, readCookie, setCookie, clearCookie, ADMIN_COOKIE, ipOf } from "./_auth.mjs";
import { page, loginPage, esc } from "./_admin/ui.mjs";
import { overviewTab, statsTab } from "./_admin/stats.mjs";
import { messagesTab, messageAction } from "./_admin/messages.mjs";
import { studentsTab, studentTab, addTab, bulkPreview, batchTab, pdfTab, csv, studentAction } from "./_admin/students.mjs";
import { guidanceTab, guidanceOneTab, guidanceAction } from "./_admin/guidance.mjs";
import { chatTab, chatAction } from "./_admin/chat.mjs";
import { accountsTab, accountsPreview, accountAction } from "./_admin/accounts.mjs";
import { todayTab } from "./_admin/today.mjs";

const HOURS = 12;
const FLASH = "bayan_flash";

// محاولات كلمة السر الغلط: ١٠ في ربع الساعة من نفس الـ IP
const FAILS = new Map();
const recentFails = ip => (FAILS.get(ip) || []).filter(t => Date.now() - t < 15 * 60 * 1000);

const sameKey = (a, b) => { const h = s => createHash("sha256").update(String(s)).digest(); return timingSafeEqual(h(a), h(b)); };
// كلمة السر من موبايل بكيبورد عربي بتتكتب بأرقام عربية (٢٠٠…)، وأحيانًا بمسافة في الآخر: الاتنين بيتحسبوا زي الأرقام العادية (٢١ ديسمبر)
const normKey = s => String(s || "").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).trim();
const isAdmin = req => verify(readCookie(req, ADMIN_COOKIE))?.a === 1;

function field(req){
  const b = req.body;
  const obj = b && typeof b === "object" ? b : Object.fromEntries(new URLSearchParams(String(b || "")));
  return k => { const v = obj[k]; return Array.isArray(v) ? String(v[0] ?? "") : v == null ? "" : String(v); };
}
function go(res, to, flash, bad){
  if (flash) setCookie(res, FLASH, JSON.stringify({ t: flash, bad: !!bad }), 60);
  res.setHeader("Location", to);
  return res.status(303).end();
}

export default async function handler(req, res){
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  const html = (s, code = 200) => res.status(code).send(s);
  const q = req.query || {};

  if (!process.env.SESSION_SECRET) return html(page("إدارة منصة بيان", `<h1>إدارة منصة بيان</h1><p class="flash bad">لسه محتاج تحط SESSION_SECRET في إعدادات Vercel.</p>`, { bare: true }));
  if (!sql) return html(page("إدارة منصة بيان", `<h1>إدارة منصة بيان</h1><p class="flash bad">قاعدة البيانات لسه مش متوصلة. اربط Neon بالمشروع من Storage في Vercel.</p>`, { bare: true }));

  if (req.method === "POST") {
    // الطلب لازم ييجي من الإدارة نفسها (زيادة على SameSite في الكوكي)
    const origin = req.headers.origin;
    if (origin && origin !== "null" && new URL(origin).host !== req.headers.host) return html("forbidden", 403);
    const f = field(req), action = f("action");
    if (action === "login") {
      const ip = ipOf(req), KEY = process.env.STATS_KEY || "";
      if (!KEY) return html(loginPage("لسه محتاج تحط STATS_KEY في إعدادات Vercel."));
      if (recentFails(ip).length >= 10) return html(loginPage("جرّبت كلمة سر غلط كتير. استنى ربع ساعة وجرّب تاني."), 429);
      if (!sameKey(normKey(f("key")), normKey(KEY))) { FAILS.set(ip, recentFails(ip).concat(Date.now())); return html(loginPage("كلمة السر غلط."), 401); }
      setCookie(res, ADMIN_COOKIE, sign({ a: 1, exp: Math.floor(Date.now() / 1000) + HOURS * 3600 }), HOURS * 3600);
      return go(res, "/api/admin");
    }
    if (action === "logout") { clearCookie(res, ADMIN_COOKIE); return go(res, "/api/admin"); }
    if (!isAdmin(req)) return html(loginPage("الدخول خلص، ادخل تاني."), 401);
    try {
      await ensureTable();
      const ctx = { sql, f, q, res };
      if (action === "bulk_preview") return html(await bulkPreview(ctx));
      if (action === "accounts_preview") return html(await accountsPreview(ctx));
      const r = (await studentAction(action, ctx)) || (await accountAction(action, ctx)) || (await messageAction(action, ctx)) || (await chatAction(action, ctx)) || (await guidanceAction(action, ctx));
      if (!r) return go(res, "/api/admin", "الزرار ده مش معروف.", true);
      return go(res, r.to, r.flash, r.bad);
    } catch (e) {
      console.error("admin:", e.message);
      return go(res, "/api/admin", "حصلت مشكلة ومتحفظش: " + e.message, true);
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") return html("GET/POST only", 405);
  if (!isAdmin(req)) return html(loginPage());
  let flash = "", bad = false;
  try { const fl = JSON.parse(readCookie(req, FLASH) || "null"); if (fl) { flash = String(fl.t || ""); bad = !!fl.bad; clearCookie(res, FLASH); } } catch {}
  try {
    await ensureTable();
    const ctx = { sql, q, res, flash, bad };
    switch (q.tab) {
      case "students": return html(await studentsTab(ctx));
      case "today": return html(await todayTab(ctx));
      case "student": return html(await studentTab(ctx));
      case "add": return html(addTab(ctx));
      case "batch": return html(await batchTab(ctx));
      case "pdf": return html(await pdfTab(ctx));
      case "accounts": return html(await accountsTab(ctx));
      case "messages": return html(await messagesTab(ctx));
      case "chat": return html(await chatTab(ctx));
      case "stats": return html(await statsTab(ctx));
      case "guidance": return html(await guidanceTab(ctx));
      case "guidance_one": return html(await guidanceOneTab(ctx));
      case "csv": return await csv(ctx);
      default: return html(await overviewTab(ctx));
    }
  } catch (e) {
    console.error("admin:", e);
    return html(page("مشكلة", `<h1>حصلت مشكلة</h1><p class="flash bad">${esc(e.message)}</p><p><a href="/api/admin">ارجع للأول</a></p>`), 500);
  }
}
