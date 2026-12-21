// قفل المنصة (طلب المعلم ١٧ ديسمبر): Vercel بيشغّل الملف ده قبل أي صفحة أو ملف درس.
// اللي معاهوش كوكي دخول سليمة (bayan_s) بيروح لصفحة الدخول بالكود، وملف الـ JSON بيرجع 401.
// بنتأكد من التوقيع بس (من غير قاعدة بيانات عشان الموقع ميبطّأش). الطالب الموقوف أو اللي جهازه اتمسح
// بيطلع عن طريق /api/auth?op=me، اللي بيشيل الكوكي بتاعته أول ما يفتح أي صفحة.
// طريقة التوقيع لازم تفضل زي api/_auth.mjs بالظبط.
import { next } from "@vercel/functions";
// قفل المنصة على الطلاب: لازم يبقى زي CLOSED_FOR_STUDENTS في api/_closed.mjs بالظبط (لو اتغيّر هنا يتغيّر هناك).
// مكتوب هنا تاني لأن Vercel مبيشغّلش الـ middleware لو استورد ملف من api/.
const CLOSED_FOR_STUDENTS = false; // اتفتحت للطلاب ٢٠ ديسمبر بطلب المعلم
const CLOSED_MSG = "المنصة مغلقة الآن لإضافات جديدة، وستفتح قريبًا إن شاء الله.";
const isClosed = () => CLOSED_FOR_STUDENTS && (process.env.VERCEL_ENV === "production" || process.env.BAYAN_FORCE_CLOSED === "1");

export const config = {
  runtime: "nodejs",
  // كل حاجة ماعدا الدوال (ليها حمايتها) وملفات الشكل
  matcher: ["/((?!api/|assets/|favicon\\.ico).*)"],
};

const COOKIE = "bayan_s";
const enc = new TextEncoder();

function readCookie(header, name){
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromB64url(s){
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  return atob(s + "=".repeat((4 - s.length % 4) % 4));
}

async function valid(token, secret){
  if (!token || !secret) return false;
  const [body, sig] = token.split(".");
  if (!body || !sig) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const want = b64url(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
  if (want.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(fromB64url(body), c => c.charCodeAt(0))));
    return typeof p.exp === "number" && p.exp * 1000 > Date.now();
  } catch { return false; }
}

const go = path => new Response(null, { status: 302, headers: { location: path, "cache-control": "no-store" } });

export default async function middleware(request){
  const url = new URL(request.url);
  // المنصة مقفولة على الطلاب (api/_closed.mjs): كل صفحة بتروح لصفحة القفل، حتى لو الطالب داخل بكوده
  if (isClosed()) {
    if (url.pathname === "/closed.html") return next();
    if (/\.json$/i.test(url.pathname)) return new Response(JSON.stringify({ error: CLOSED_MSG }), { status: 503, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    return go("/closed.html");
  }
  if (url.pathname === "/closed.html") return go("/");
  if (url.pathname === "/login.html") return next();
  // تسجيلات الإملاء بتتسمع من /api/guidance?op=audio بس (للي بدأ النموذج)، مش من الملف نفسه
  if (url.pathname.startsWith("/guidance/audio/")) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  if (await valid(readCookie(request.headers.get("cookie"), COOKIE), process.env.SESSION_SECRET)) return next();
  if (/\.json$/i.test(url.pathname)) {
    return new Response(JSON.stringify({ error: "يجب أن تسجّل الدخول أولًا." }), { status: 401, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
  const to = new URL("/login.html", url);
  const back = url.pathname + url.search;
  if (back !== "/" && back !== "/index.html") to.searchParams.set("next", back);
  return go(to.pathname + to.search);
}
