// «مراسلة المعلم» في الإدارة (طلب المعلم ١٩ ديسمبر): محادثة نص واحدة متصلة بين المعلم وكل طالب (جدول teacher_chat).
// - chatsList: قسم «مراسلة الطلاب» في أول تبويب «الرسايل»: كل طالب ليه محادثة، والأحدث فوق، وعدد رسايله اللي لسه ما اتقرتش
// - chatTab (?tab=chat&id=N): المحادثة كاملة وخانة «ابعت». فتحها بيعلّم رسايل الطالب إنها اتقرت، وتحت رسالتك «شافها» لو الطالب فتحها.
//   الصفحة بتسأل كل ٢٠ ثانية (&since=آخر رقم عندها) وبتضيف الرسايل الجديدة بس، فاللي إنت بتكتبه ميتمسحش
// - chatAction: chat_send (ابعت) وchat_delete (امسح رسالة من رسايلك)
// المعلم يقدر يبعت لأي طالب الأول، حتى لو لسه ما دخلش (هيلاقيها أول ما يدخل). الطالب بيشوفها في messages.html (api/chat.mjs)،
// ومبيعرفش المعلم قرا رسالته ولا لأ (قرار المعلم ١٩ ديسمبر).
// الملف ده مبيستوردش من messages.mjs عشان messages.mjs بيستورد منه.
import { esc, AR, page, text, clock, ago, count } from "./ui.mjs";
import { isClosed } from "../_closed.mjs";

const MAX = 2000;
const cairoDay = ts => new Date(ts).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
function dayLabel(ts){
  const d = cairoDay(ts);
  if (d === cairoDay(Date.now())) return "النهارده";
  if (d === cairoDay(Date.now() - 864e5)) return "امبارح";
  return new Date(ts).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long" });
}
const newTag = n => `<span class="tag new">${count(n, "رسالة جديدة", "رسالة جديدة", "رسالتين جداد", "رسايل جديدة")}</span>`;

// عدد رسايل الطلاب اللي لسه ما اتقرتش (لـ«نظرة سريعة»)، من غير أكواد التجربة
export async function chatUnreadTotal(sql){
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM teacher_chat c JOIN students s ON s.id = c.student_id
    WHERE NOT c.from_teacher AND c.seen_at IS NULL AND s.class <> 'TEST'`;
  return Number(n);
}

/* ---------- قسم «مراسلة الطلاب» في تبويب «الرسايل» ---------- */
// all: كل المحادثات، وإلا النهارده بس + اللي فيها رسالة جديدة (طلب المعلم ٢١ ديسمبر). toggle: لينك زرار «اعرض/ارجع»
export async function chatsList(sql, { all = true, toggle = "" } = {}){
  const rows = await sql`SELECT s.id, s.name_ar, s.class, c.n_new, l.body, l.from_teacher, l.ts, l.seen_at
    FROM (SELECT student_id, MAX(id) AS last_id, COUNT(*) FILTER (WHERE NOT from_teacher AND seen_at IS NULL) AS n_new
          FROM teacher_chat GROUP BY student_id) c
    JOIN students s ON s.id = c.student_id JOIN teacher_chat l ON l.id = c.last_id
    ORDER BY c.last_id DESC LIMIT 300`;
  const waiting = rows.filter(r => Number(r.n_new) && r.class !== "TEST").length;
  const today = cairoDay(Date.now());
  const shown = all ? rows : rows.filter(r => cairoDay(r.ts) === today || Number(r.n_new));
  const older = rows.length - shown.length;
  return `<h2 id="chat">مراسلة الطلاب ${all ? "— كلها" : "— النهارده"}</h2>
    <p class="note">محادثاتك مع الطلاب في «مراسلة المعلم» اللي في الصفحة الرئيسية للمنصة، والأحدث فوق.${all ? "" : " ظاهر بس المحادثات اللي فيها كلام النهارده، واللي فيها رسالة جديدة لسه ما قريتهاش."}${waiting ? ` ${count(waiting, "طالب", "طالب واحد", "طالبين", "طلاب")} ${waiting === 1 ? "باعتلك" : "باعتينلك"} رسايل لسه ما قريتهاش.` : ""}
      عشان تبعت لطالب لسه ما راسلكش، افتح ملفه من «الطلاب» ودوس «راسله».</p>
    ${shown.length ? shown.map(r => `<a class="chat chatrow" href="/api/admin?tab=chat&id=${r.id}">
        <div class="chat-meta"><b>${esc(r.name_ar)}</b> · ${esc(r.class)}${r.class === "TEST" ? ` <span class="tag gray">تجربة</span>` : ""} · <span>${esc(ago(r.ts))}</span>${Number(r.n_new) ? " " + newTag(Number(r.n_new)) : ""}</div>
        <div class="last">${r.from_teacher ? `<span class="note">إنت${r.seen_at ? " (شافها)" : ""}:</span> ` : ""}${esc(String(r.body).replace(/\s+/g, " ").slice(0, 160))}</div></a>`).join("")
      : `<p class="note">${rows.length ? "النهارده لسه محدش راسلك." : "لسه مفيش محادثات."}</p>`}
    ${toggle && (all || older) ? `<div class="actions"><a class="btn ghost" href="${esc(toggle)}">${all ? "ارجع لمحادثات النهارده بس" : `اعرض كل المحادثات القديمة (${AR(older)})`}</a></div>` : ""}`;
}

/* ---------- المحادثة مع طالب ---------- */
function bubble(m, sid){
  const mine = m.from_teacher;
  return `<div class="bub ${mine ? "me" : "st"}" data-id="${m.id}"${mine && !m.seen_at ? " data-unseen" : ""}>
    ${text(m.body)}
    <div class="meta"><span>${esc(clock(m.ts))}</span>${mine ? `<span class="st-seen">${m.seen_at ? `✓ شافها ${esc(ago(m.seen_at))}` : "لسه ما شافهاش"}</span>
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="chat_delete"><input type="hidden" name="sid" value="${sid}"><input type="hidden" name="mid" value="${m.id}">
        <button class="link" onclick="return confirm('تمسح الرسالة دي؟ هتتشال من عند الطالب كمان.')">امسح</button></form>` : ""}</div>
  </div>`;
}
// الفقاعات وبينها اليوم كل ما يتغيّر (prevDay: آخر يوم ظاهر في الصفحة، عشان التحديث ميكررش عنوان اليوم)
function bubbles(rows, sid, prevDay = ""){
  let d = prevDay, html = "";
  for (const m of rows) {
    const k = cairoDay(m.ts);
    if (k !== d) { d = k; html += `<div class="mday" data-day="${k}">${esc(dayLabel(m.ts))}</div>`; }
    html += bubble(m, sid);
  }
  return html;
}
// رسايل الطالب اللي ظهرت لحد آخر رسالة اتعرضت بس: رسالة توصل بين القراءة والتعليم دي متتعلّمش إنها اتقرت
async function markRead(sql, sid, rows){
  const last = rows.length ? Number(rows[rows.length - 1].id) : 0;
  if (rows.some(r => !r.from_teacher && !r.seen_at)) await sql`UPDATE teacher_chat SET seen_at = now() WHERE student_id = ${sid} AND NOT from_teacher AND seen_at IS NULL AND id <= ${last}`;
}

export async function chatTab({ sql, q, flash, bad }){
  const sid = Number(q.id);
  const [s] = Number.isInteger(sid) ? await sql`SELECT s.id, s.name_ar, s.class, s.status, EXISTS (SELECT 1 FROM student_devices d WHERE d.student_id = s.id) AS joined FROM students s WHERE s.id = ${sid}` : [];
  // التحديث كل ٢٠ ثانية: الفقاعات الجديدة بس (من غير الصفحة)
  if (q.since != null) {
    if (!s) return "";
    const since = Number(q.since) || 0;
    const rows = await sql`SELECT id, ts, from_teacher, body, seen_at FROM teacher_chat WHERE student_id = ${sid} AND id > ${since} ORDER BY id LIMIT 300`;
    await markRead(sql, sid, rows);
    // رسايلك اللي كانت «لسه ما شافهاش» في الصفحة والطالب شافها من ساعتها: بتتبعت مستخبية والصفحة بتحدّث الكلام تحتها
    const unseen = String(q.unseen || "").split(",").map(Number).filter(Number.isInteger).slice(0, 200);
    const seen = unseen.length ? await sql`SELECT id, seen_at FROM teacher_chat WHERE student_id = ${sid} AND from_teacher AND seen_at IS NOT NULL AND id = ANY(${unseen}::bigint[])` : [];
    return seen.map(r => `<i class="seen-up" hidden data-id="${r.id}">✓ شافها ${esc(ago(r.seen_at))}</i>`).join("") + bubbles(rows, sid, String(q.day || ""));
  }
  if (!s) return page("المراسلة", `<h1>الطالب ده مش موجود</h1><p><a href="/api/admin?tab=messages#chat">ارجع للمراسلة</a></p>`, { tab: "chat" });
  const rows = await sql`SELECT * FROM (SELECT id, ts, from_teacher, body, seen_at FROM teacher_chat WHERE student_id = ${sid} ORDER BY id DESC LIMIT 500) x ORDER BY id`;
  await markRead(sql, sid, rows);
  const last = rows.length ? Number(rows[rows.length - 1].id) : 0;
  const notes = [
    s.status === "blocked" && "الطالب ده موقوف، فمش هيشوف رسايلك لحد ما تسمح له يدخل.",
    !s.joined && "لسه ما دخلش بالكود، وهيلاقي رسايلك أول ما يدخل.",
    isClosed() && "المنصة مقفولة على الطلاب دلوقتي، فرسايلك هتوصل أول ما تتفتح.",
  ].filter(Boolean);
  return page("مراسلة " + s.name_ar, `
    <p class="note"><a href="/api/admin?tab=messages#chat">→ مراسلة الطلاب</a> · <a href="/api/admin?tab=student&id=${sid}">ملف الطالب</a></p>
    <h1>${esc(s.name_ar)} <span class="tag gray">${esc(s.class)}</span>${s.status === "blocked" ? ` <span class="tag off">موقوف</span>` : ""}</h1>
    <p class="note">الطالب بيشوف المحادثة دي في «مراسلة المعلم» في الصفحة الرئيسية، وبيعرف إن فيه رسالة جديدة من رقم على الزرار. ومبيعرفش إنت قريت رسالته ولا لأ.</p>
    ${notes.map(n => `<p class="flash bad">${n}</p>`).join("")}
    <div class="panel"><div class="thread" id="thread" data-last="${last}">${rows.length ? bubbles(rows, sid) : `<p class="note empty">لسه مفيش رسايل. اكتب أول رسالة تحت.</p>`}</div></div>
    <form method="post" action="/api/admin" class="panel" id="end">
      <input type="hidden" name="action" value="chat_send"><input type="hidden" name="sid" value="${sid}">
      <label for="chat-text">رسالتك لـ${esc(s.name_ar)}</label>
      <textarea id="chat-text" name="text" maxlength="${MAX}" required placeholder="اكتب رسالتك…"></textarea>
      <div class="actions"><button>ابعت</button><span class="note">Ctrl + Enter بيبعت كمان. الصفحة بتجيب رسايله الجديدة لوحدها كل ٢٠ ثانية.</span></div>
    </form>
    <script>
    (function(){
      var thread = document.getElementById("thread"), ta = document.getElementById("chat-text");
      ta.addEventListener("keydown", function(e){ if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && ta.value.trim()) { e.preventDefault(); ta.form.submit(); } });
      if (${rows.length ? "true" : "false"}) thread.lastElementChild.scrollIntoView({ block: "center" });
      var busy = false, stop = false;
      function poll(){
        if (busy || stop || document.visibilityState !== "visible") return;
        busy = true;
        var days = thread.querySelectorAll(".mday"), day = days.length ? days[days.length - 1].getAttribute("data-day") : "";
        var unseen = Array.prototype.map.call(thread.querySelectorAll(".bub[data-unseen]"), function(b){ return b.getAttribute("data-id"); }).join(",");
        fetch("/api/admin?tab=chat&id=${sid}&since=" + thread.getAttribute("data-last") + "&day=" + encodeURIComponent(day) + "&unseen=" + unseen, { credentials: "same-origin", cache: "no-store" })
          .then(function(r){ if (!r.ok) { stop = true; return ""; } return r.text(); })
          .then(function(h){
            if (!h || !h.trim()) return;
            // الدخول خلص: الإدارة بترجّع صفحة الدخول، فالتحديث بيقف
            if (h.trim().slice(0, 9).toLowerCase() === "<!doctype") { stop = true; return; }
            var box = document.createElement("div"); box.innerHTML = h;
            Array.prototype.forEach.call(box.querySelectorAll(".seen-up"), function(u){
              var b = thread.querySelector('.bub[data-id="' + u.getAttribute("data-id") + '"]');
              if (b) { b.removeAttribute("data-unseen"); b.querySelector(".st-seen").textContent = u.textContent; }
              u.remove();
            });
            if (!box.children.length) return;
            var near = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 400;
            var empty = thread.querySelector(".empty"); if (empty) empty.remove();
            while (box.firstChild) thread.appendChild(box.firstChild);
            var ids = thread.querySelectorAll(".bub[data-id]"); thread.setAttribute("data-last", ids[ids.length - 1].getAttribute("data-id"));
            if (near) thread.lastElementChild.scrollIntoView({ block: "center" });
          })
          .catch(function(){})
          .then(function(){ busy = false; });
      }
      setInterval(poll, 20000);
      document.addEventListener("visibilitychange", poll);
    })();
    </script>`,
    { tab: "chat", flash, bad });
}

/* ---------- الأزرار ---------- */
export async function chatAction(action, { sql, f }){
  if (action !== "chat_send" && action !== "chat_delete") return null;
  const sid = Number(f("sid"));
  const [s] = Number.isInteger(sid) ? await sql`SELECT id FROM students WHERE id = ${sid}` : [];
  if (!s) return { to: "/api/admin?tab=messages#chat", flash: "الطالب ده مش موجود.", bad: true };
  const back = `/api/admin?tab=chat&id=${sid}`;
  if (action === "chat_send") {
    const body = String(f("text") || "").replace(/\r\n/g, "\n").trim().slice(0, MAX);
    if (!body) return { to: back + "#end", flash: "اكتب الرسالة الأول.", bad: true };
    await sql`INSERT INTO teacher_chat (student_id, from_teacher, body) VALUES (${sid}, true, ${body})`;
    return { to: back + "#end" };
  }
  const mid = Number(f("mid"));
  if (Number.isInteger(mid)) await sql`DELETE FROM teacher_chat WHERE id = ${mid} AND student_id = ${sid} AND from_teacher`;
  return { to: back + "#end", flash: "اتمسحت الرسالة، ومبقتش ظاهرة عند الطالب." };
}
