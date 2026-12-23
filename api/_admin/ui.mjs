// شكل صفحات «إدارة منصة بيان» وحاجات صغيرة مشتركة بين أقسامها (الملفات اللي في _admin مش بتبقى دوال لوحدها في Vercel).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LESSONS } from "../_db.mjs";

export const CLASSES = ["3A", "3B", "3C", "3D", "3Z"];       // 3Z: أي طالب من بره المدرسة
export const CLASS_NOTE = { "3Z": "من بره المدرسة", TEST: "تجربة" };
export const ALL_CLASSES = [...CLASSES, "TEST"];              // TEST: أكواد تجربة، مش بتتعد في الإحصائيات

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const AR = n => String(n).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
export const lessonName = id => LESSONS[id] || (id === "home" ? "الصفحة الرئيسية" : id) || "—";
export const text = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
export const when = ts => ts ? new Date(ts).toLocaleString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "—";
export const day = ts => ts ? new Date(ts).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long" }) : "—";
export const clock = ts => new Date(ts).toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit" });
// «من قد إيه»: النهارده، امبارح، من ٣ أيام…
export function ago(ts){
  if (!ts) return "لسه ما دخلش";
  const d = new Date(ts), cairo = x => new Date(x).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const days = Math.round((new Date(cairo(Date.now())) - new Date(cairo(d))) / 86400000);
  if (days <= 0) return "النهارده " + clock(d);
  if (days === 1) return "امبارح";
  if (days === 2) return "من يومين";
  return days <= 10 ? `من ${AR(days)} أيام` : `من ${AR(days)} يوم`;
}
// العدد بالعربي الصح: مرة واحدة، مرتين، ٣ مرات، ١١ مرة…
export const count = (n, unit, one, two, few) => { n = Number(n); return n === 1 ? one : n === 2 ? two : AR(n) + " " + (n >= 3 && n <= 10 ? few : unit); };

// أسماء المجموعات ونماذج الامتحان بتتقري من ملفات الدروس نفسها (vercel.json بيضمّها للدالة)
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر", "الخامس عشر", "السادس عشر", "السابع عشر", "الثامن عشر", "التاسع عشر", "العشرون"];
const metaCache = new Map();
export function lessonMeta(id){
  if (!metaCache.has(id)) {
    let L = null;
    try { if (/^[a-z0-9-]+$/.test(id || "")) L = JSON.parse(readFileSync(join(process.cwd(), "lessons", id + ".json"), "utf8")); } catch {}
    // درس مواطن الجمال مفيهوش مجموعات: كل بيت بيتسجّل زي مجموعة (group / groupdone) بالـ id بتاعه، واسمه من label (زي «تحية للشباب» · البيت الأول)
    const groups = L?.drill?.groups || (L?.verses || []).map((v, vi) => ({ id: v.id, verse: v.label || `البيت ${ORD[vi] || vi + 1}` })), exams = L?.exams || [];
    const gi = g => { const i = groups.findIndex(x => x.id === g); return i < 0 ? 99 : i; };
    const xi = x => { const i = exams.findIndex(e => e.id === x); return i < 0 ? 99 : i; };
    metaCache.set(id, {
      groups, groupIndex: gi, examIndex: xi, hasDiscover: !!L?.discover,
      groupName: g => { const i = gi(g); return i >= 99 ? g : groups[i].verse ? groups[i].verse : `أسئلة الجزء ${ORD[i] || i + 1} (${groups[i].level})`; },
      examName: x => { const i = xi(x); return i < 99 ? exams[i].title : x; },
    });
  }
  return metaCache.get(id);
}

export const TABS = [["overview", "نظرة سريعة"], ["students", "الطلاب"], ["messages", "الرسايل"], ["guidance", "النماذج"], ["stats", "الإحصائيات"]];
const nav = tab => `<nav class="tabs" aria-label="أقسام الإدارة">${TABS.map(([k, t]) => `<a href="/api/admin?tab=${k}"${k === tab || ((tab === "student" || tab === "add" || tab === "batch" || tab === "pdf" || tab === "accounts" || tab === "today") && k === "students" || tab === "guidance_one" && k === "guidance" || tab === "chat" && k === "messages") ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>`;

export function page(title, body, { tab = "", flash = "", bad = false, bare = false } = {}){
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · إدارة منصة بيان</title><link rel="icon" href="/assets/img/mark.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Aref+Ruqaa:wght@700&display=swap">
<style>${CSS}</style></head><body>
${bare ? "" : `<header class="top"><a class="brand" href="/api/admin"><span>بيان</span><small>إدارة المنصة</small></a>${nav(tab)}<form method="post" action="/api/admin" class="out"><input type="hidden" name="action" value="logout"><button class="link">خروج</button></form></header>`}
<main>${flash ? `<p class="flash${bad ? " bad" : ""}" role="status">${esc(flash)}</p>` : ""}${body}</main><script>/* الرجوع بعد حفظ رد أو تصحيح بيفتح نفس الرسالة (#f… أو #c…) */(function(){const go=()=>{const d=location.hash&&document.getElementById(decodeURIComponent(location.hash.slice(1)));if(d&&d.tagName==="DETAILS")d.open=true;};go();addEventListener("hashchange",go);})();</script></body></html>`;
}

const CSS = `:root{--bg:#F8F1E5;--surface:#FFFDF9;--surface-2:#F3EADB;--line:#E7D9C3;--ink:#2B2A22;--muted:#78685A;--palm:#2F7D5B;--palm-soft:#DDF0E4;--brand:#8C5629;--brand-soft:#F4DFC2;--rose:#B23A32;--rose-soft:#F6DEDA;--gold:#8F6410;--gold-soft:#FBF1D9}
*{box-sizing:border-box}body{font-family:"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif;margin:0;background:var(--bg);color:var(--ink);line-height:1.7}
main{max-width:980px;margin:0 auto;padding:18px 16px 48px}
html{scroll-padding-top:72px}@media(max-width:760px){html{scroll-padding-top:150px}}
.top{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:8px 16px;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(6px);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:baseline;gap:8px;text-decoration:none;color:var(--brand)}.brand span{font-family:"Aref Ruqaa",serif;font-size:28px;line-height:1}.brand small{color:var(--muted);font-size:13px}
.tabs{display:flex;gap:4px;flex-wrap:wrap;flex:1}.tabs a{padding:6px 12px;border-radius:99px;text-decoration:none;color:var(--ink);font-weight:600;font-size:14.5px}.tabs a:hover{background:var(--surface-2)}.tabs a[aria-current]{background:var(--palm);color:#fff}
.out{margin:0}button.link{background:none;border:0;color:var(--muted);text-decoration:underline;padding:4px;font:inherit;font-size:13.5px;cursor:pointer;font-weight:400}
h1{font-size:24px;margin:6px 0 4px}h2{font-size:18px;margin:28px 0 10px}h2::before{content:"";display:inline-block;width:8px;height:8px;margin-inline-end:8px;border-radius:2px;transform:rotate(45deg);vertical-align:1px;background:var(--palm)}h3{font-size:16px;margin:0 0 6px}
.note{color:var(--muted);font-size:13.5px;margin:4px 0}a{color:var(--palm)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.card{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px}
.card b{display:block;font-size:26px;line-height:1.3}.card span{font-size:13px;color:var(--muted)}a.card{text-decoration:none;color:inherit}a.card:hover{border-color:var(--palm)}
table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:12px;overflow:hidden}
th,td{padding:8px 12px;text-align:start;border-bottom:1px solid var(--line);font-size:14.5px;vertical-align:top}th{background:var(--surface-2);font-size:13px;color:var(--muted);font-weight:600}tr:last-child td{border-bottom:0}
.scroll{overflow-x:auto}.code{font-family:ui-monospace,Consolas,monospace;direction:ltr;unicode-bidi:isolate;font-size:15px;letter-spacing:.03em;background:var(--surface-2);padding:1px 8px;border-radius:6px;white-space:nowrap}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:16px;margin:12px 0}
label{display:block;font-weight:600;font-size:14px;margin:8px 0 2px}input,select,textarea{font:inherit;font-size:15px;padding:9px 11px;border:1.5px solid var(--line);border-radius:10px;width:100%;background:#fff;color:var(--ink)}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--palm)}textarea{min-height:90px}input[dir=ltr]{text-align:left}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}.row>*{flex:1;min-width:150px}.row>.shrink{flex:0 0 auto;min-width:0}
button,.btn{font:inherit;font-weight:700;background:var(--palm);color:#fff;border:0;border-radius:10px;padding:9px 18px;cursor:pointer;text-decoration:none;display:inline-block;font-size:15px}
.btn.ghost,button.ghost{background:transparent;color:var(--ink);border:1.5px solid var(--line)}.btn.ghost:hover,button.ghost:hover{border-color:var(--palm)}
button.danger{background:var(--rose)}button.warn{background:var(--gold)}button.small,.btn.small{padding:4px 12px;font-size:13.5px;border-radius:8px}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}.actions form{margin:0}
.flash{background:var(--palm-soft);color:#276D50;border-radius:10px;padding:8px 14px;font-weight:700}.flash.bad{background:var(--rose-soft);color:var(--rose)}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.chips a{padding:3px 12px;border-radius:99px;border:1.5px solid var(--line);text-decoration:none;color:var(--ink);font-size:14px;background:var(--surface)}.chips a[aria-current]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.tag{display:inline-block;border-radius:99px;padding:0 9px;font-size:12.5px;font-weight:700;background:var(--palm-soft);color:#276D50;white-space:nowrap}.tag.off{background:var(--rose-soft);color:var(--rose)}.tag.new{background:var(--gold-soft);color:var(--gold)}.tag.gray{background:var(--surface-2);color:var(--muted)}
.chat{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin:10px 0}.chat-meta{font-size:13px;color:var(--muted);margin-bottom:6px}.chat-meta b{color:var(--ink)}
details{font-size:13px;color:var(--muted);margin-bottom:6px}summary{cursor:pointer}
.msg{border-radius:10px;padding:8px 12px;margin-top:6px;font-size:15px;color:var(--ink)}.msg span{display:block;font-size:12px;font-weight:700;color:var(--muted)}.msg.me{background:var(--brand-soft)}.msg.bot{background:var(--surface-2)}.msg.fix{background:var(--palm-soft)}.msg.fix i{display:block;font-size:12px;color:var(--muted);font-style:normal;margin-top:4px}.msg.ctx{background:var(--gold-soft)}
.chat details.fx{margin:8px 0 0}.chat form{margin:6px 0 0}
details.chat{font-size:inherit;color:inherit;margin:8px 0;padding:0}details.chat>summary{cursor:pointer;list-style:none;padding:10px 14px}details.chat>summary::-webkit-details-marker{display:none}
details.chat[open]>summary{border-bottom:1px solid var(--line)}details.chat>:not(summary){margin-inline:14px}details.chat>:last-child{margin-bottom:12px}
details.chat .chat-meta{margin:0}details.chat .q{font-size:15.5px;font-weight:600}details.chat .q::before{content:"◂ ";color:var(--palm)}details.chat[open] .q::before{content:"▾ "}
.cost{font-size:12.5px;color:var(--muted);background:var(--surface-2);border-radius:8px;padding:4px 10px;margin-top:8px;display:inline-block}
.today{background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:12px 16px;margin:10px 0}.today h3{margin:0;font-size:17px}.today p{margin:0 0 6px}.today ul{margin:0;padding-inline-start:20px}.today li{margin:3px 0}.today ul ul{font-size:14.5px}
.login{max-width:380px;margin:12vh auto 0;text-align:center}.login .brand{justify-content:center;margin-bottom:6px}.login .brand span{font-size:54px}
.sheet{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px}.slip{background:#fff;border:1.5px dashed var(--line);border-radius:14px;padding:14px 16px;break-inside:avoid}
.slip .n{font-weight:700;font-size:17px}.slip .c{color:var(--muted);font-size:13px}.slip .code{display:inline-block;font-size:22px;margin:8px 0;padding:4px 12px}.slip p{margin:4px 0 0;font-size:13px;color:var(--muted)}.slip .host{display:block;color:var(--ink)}
.prev input{padding:6px 9px}.prev td{vertical-align:middle}
.danger-zone{border-color:var(--rose-soft)}
/* «مراسلة الطلاب» (chat.mjs): قايمة المحادثات، والمحادثة نفسها (رسايلك على اليمين ورسايل الطالب على الشمال) */
a.chatrow{display:block;text-decoration:none;color:inherit}a.chatrow:hover{border-color:var(--palm)}.chatrow .last{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.thread{display:grid;gap:8px}.thread .empty{text-align:center}
.bub{max-width:85%;border-radius:12px;padding:8px 12px;font-size:15px;justify-self:end;background:var(--brand-soft)}.bub.me{justify-self:start;background:var(--palm-soft)}
.bub .meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--muted);margin-top:2px}.bub .meta form{margin:0}.bub .meta button.link{font-size:12px;padding:0}
.mday{justify-self:center;font-size:12.5px;color:var(--muted);background:var(--surface-2);border-radius:99px;padding:1px 12px}
@media print{@page{size:A4;margin:10mm}.top,.noprint,.flash{display:none!important}body{background:#fff}main{padding:0;max-width:none}.slip{border-color:#999}
  .sheet{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.slip{padding:12px 14px}.slip .code{font-size:18px}.slip .code.long{font-size:15.5px}}`;

// صفحة الدخول للمعلم (بنفس كلمة السر STATS_KEY اللي كانت لصفحة الإحصائيات)
export const loginPage = (msg = "") => page("دخول", `<form method="post" action="/api/admin" class="panel login">
  <div class="brand"><span>بيان</span></div><h1 style="font-size:20px">إدارة منصة بيان</h1>
  <input type="hidden" name="action" value="login"><label for="key" style="text-align:start">كلمة السر</label><input id="key" type="password" name="key" autocomplete="current-password" autofocus>
  ${msg ? `<p class="flash bad">${esc(msg)}</p>` : ""}<div class="actions" style="justify-content:center"><button>دخول</button></div></form>`, { bare: true });
