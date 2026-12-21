// قسم «الرسايل» في إدارة منصة بيان: «مراسلة الطلاب» فوق (chat.mjs)، وبعدها رسايل الطلاب للمعلم («قول ملاحظاتك» و«رأيك في بيان؟» وردودهم على ردوده)، وأسئلتهم للمعلم الآلي.
// نفس اللي كان في صفحة الإحصائيات، بس جنب كل رسالة اسم الطالب وفصله من كوده. الرسايل القديمة من قبل الأكواد (١٧ ديسمبر)
// اللي جهازها ما دخلش بكود لسه بيظهر جنبها «طالب ٣» زي الأول.
import { costUSD } from "../_db.mjs";
import { esc, AR, page, text, when, clock, lessonName, count } from "./ui.mjs";
import { chatsList } from "./chat.mjs";

const EGP_PER_USD = 50; // سعر الدولار بالجنيه للعرض بس (تقريبي) — غيّره لو السعر اتغيّر
export const money = usd => usd < 1 ? `${AR((usd * 100).toFixed(1))} سنت` : `${AR(usd.toFixed(2))} دولار`;
export const egp = usd => `≈ ${AR((usd * EGP_PER_USD).toFixed(usd * EGP_PER_USD < 10 ? 1 : 0))} جنيه`;
export const EGP_RATE = EGP_PER_USD;
export const PLACES = { rule: "تحت القاعدة", drill: "في التدريبات", exam: "في نماذج الامتحان", home: "من الصفحة الرئيسية" };
// أكواد التجربة (فصل TEST) وأجهزة التجربة القديمة (claude-test…) مش بتتعد ولا بتظهر هنا
export const testIds = async sql => (await sql`SELECT id FROM students WHERE class = 'TEST'`).map(r => Number(r.id));

// «طالب ١، ٢…» للأجهزة اللي لسه ما دخلتش بكود: نفس الترقيم القديم، وثابت لنفس الجهاز
async function numberLegacy(sql){
  for (const tbl of ["tutor_log", "feedback"]) {
    const firsts = tbl === "tutor_log"
      ? await sql`SELECT COALESCE(device, '?') AS d, MIN(ts) AS first FROM tutor_log WHERE student_id IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%') GROUP BY 1`
      : await sql`SELECT COALESCE(device, '?') AS d, MIN(ts) AS first FROM feedback WHERE student_id IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%') GROUP BY 1`;
    const known = new Set((await sql`SELECT device FROM student_no`).map(r => r.device));
    const fresh = firsts.filter(r => !known.has(r.d)).sort((a, b) => new Date(a.first) - new Date(b.first) || (a.d < b.d ? -1 : 1));
    if (!fresh.length) continue;
    const [{ m }] = await sql`SELECT COALESCE(MAX(num), 0) AS m FROM student_no`;
    await sql`INSERT INTO student_no (device, num) SELECT * FROM unnest(${fresh.map(r => r.d)}::text[], ${fresh.map((r, i) => Number(m) + i + 1)}::int[]) ON CONFLICT (device) DO NOTHING`;
  }
}

// بيرجّع who(row): اسم الطالب وفصله (لينك لملفه)، أو «طالب ٣» للرسايل القديمة
export async function whoFor(sql, rows){
  const ids = [...new Set(rows.map(r => r.student_id).filter(x => x != null).map(Number))];
  const st = new Map(ids.length ? (await sql`SELECT id, name_ar, class FROM students WHERE id = ANY(${ids}::int[])`).map(r => [Number(r.id), r]) : []);
  const legacy = rows.some(r => r.student_id == null);
  const no = legacy ? new Map((await sql`SELECT device, num FROM student_no`).map(r => [r.device, Number(r.num)])) : new Map();
  const named = legacy ? new Map((await sql`SELECT DISTINCT ON (device) device, name FROM (
      SELECT device, name, ts FROM tutor_log WHERE name IS NOT NULL AND device IS NOT NULL AND device <> 'anon' AND student_id IS NULL
      UNION ALL SELECT device, name, ts FROM feedback WHERE name IS NOT NULL AND device IS NOT NULL AND device <> 'anon' AND student_id IS NULL) x
    ORDER BY device, ts DESC`).map(r => [r.device, r.name])) : new Map();
  return r => {
    const s = r.student_id != null && st.get(Number(r.student_id));
    if (s) return `<a href="/api/admin?tab=student&id=${s.id}"><b>${esc(s.name_ar)}</b></a> · ${esc(s.class)}`;
    const n = no.get(r.device || "?"), label = `طالب ${n ? AR(n) : "؟"}`, nm = r.name || (r.device && named.get(r.device));
    return `<b>${nm ? `${esc(nm)} (${label})` : label}</b> <span class="tag gray">قبل الأكواد</span>`;
  };
}

// رسالة من رسايل الطالب للمعلم، ومعاها الرد عليها (back: الصفحة اللي يرجع لها بعد الحفظ).
// مقفولة زي سؤال المعلم الآلي (طلب المعلم ٢١ ديسمبر): فوق اسم الطالب ورسالته، ودوسة بتفتح اللي بيرد عليه وردك وخانة الرد
export function noteHtml(n, { who, back, open = false }){
  const canReply = n.student_id != null || (n.device && n.device !== "anon");
  return `<details class="chat" id="f${n.id}"${open ? " open" : ""}>
    <summary><div class="chat-meta">${who(n)}${n.place ? ` · ${esc(n.place)}` : ""} · <span>${esc(when(n.ts))}</span>${n.reply ? ` · <span class="tag">${n.seen_at ? "رديت والطالب شاف ردك" : "رديت"}</span>` : ` · <span class="tag gray">لسه ماردتش</span>`}</div>
      <div class="q">${n.re_text ? "رده: " : ""}${text(n.message)}</div></summary>
    ${n.re_text ? `<div class="msg fix"><span>${n.re_kind === "correction" ? "بيرد على تصحيحك:" : "بيرد على ردك:"}</span>${text(n.re_text)}${n.re_kind === "reply" && n.re_id ? `<i><a href="#f${n.re_id}">رسالته اللي رديت عليها</a></i>` : ""}</div>` : ""}
    ${n.reply ? `<div class="msg fix"><span>ردك:</span>${text(n.reply)}<i>${n.seen_at ? "الطالب شافه " + esc(when(n.seen_at)) : "لسه الطالب ما شافهوش"}</i></div>` : ""}
    ${canReply ? `<details class="fx"><summary>${n.reply ? "عدّل الرد أو امسحه" : "رد على الطالب"}</summary>
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="reply"><input type="hidden" name="fid" value="${n.id}"><input type="hidden" name="back" value="${esc(back + "#f" + n.id)}">
        <textarea name="reply" placeholder="اكتب ردك اللي هيوصل للطالب. لو مسحت الكلام وحفظت، الرد بيتشال.">${esc(n.reply || "")}</textarea>
        <button>${n.reply ? "احفظ الرد" : "ابعت الرد"}</button></form></details>`
      : `<p class="note" style="margin:6px 0 0">مينفعش ترد على الرسالة دي: الجهاز اللي اتبعتت منه مش بيحفظ رقمه.</p>`}
  </details>`;
}

// سؤال للمعلم الآلي، ورده، وخانة التصحيح
export function chatHtml(c, { who, back, full = false, open = false }){
  return `<details class="chat" id="c${c.id}"${open ? " open" : ""}>
    <summary><div class="chat-meta">${who(c)} · ${esc(lessonName(c.lesson))} · ${esc(PLACES[c.place] || c.place || "—")} · <span>${esc(full ? when(c.ts) : clock(c.ts))}</span>${c.correction ? ` · <span class="tag">${c.seen_at ? "صحّحته والطالب شافه" : "صحّحته"}</span>` : ""}</div>
      <div class="q">${text(c.message)}</div></summary>
    ${c.output_tokens != null ? `<div class="cost">تكلفة الرد: ${money(costUSD(c.model, c.input_tokens, c.output_tokens))} (${egp(costUSD(c.model, c.input_tokens, c.output_tokens))}) · ${AR(c.input_tokens)} توكن اتبعت · ${AR(c.output_tokens)} توكن اتكتب (مع التفكير) · ${esc(c.model || "")}</div>` : ""}
    ${c.context ? `<div class="msg ctx"><span>موضع السؤال (اللي كان قدام الطالب في الصفحة):</span>${text(c.context)}</div>` : ""}
    <div class="msg bot"><span>رد المعلم الآلي:</span>${text(c.reply)}</div>
    ${c.correction ? `<div class="msg fix"><span>تصحيحك:</span>${text(c.correction)}<i>${c.seen_at ? "الطالب شافه " + esc(when(c.seen_at)) : "لسه الطالب ما شافهوش"}</i></div>` : ""}
    <details class="fx"><summary>${c.correction ? "عدّل التصحيح أو امسحه" : "اكتب تصحيح للطالب"}</summary>
      <form method="post" action="/api/admin"><input type="hidden" name="action" value="correct"><input type="hidden" name="cid" value="${c.id}"><input type="hidden" name="back" value="${esc(back + "#c" + c.id)}">
        <textarea name="correction" placeholder="اكتب التصحيح اللي هيوصل للطالب. لو مسحت الكلام وحفظت، التصحيح بيتشال.">${esc(c.correction || "")}</textarea>
        <button>احفظ التصحيح</button></form></details>
  </details>`;
}

export async function messagesTab({ sql, q, flash, bad }){
  const T = await testIds(sql);
  await numberLegacy(sql);
  // زي أسئلة المعلم الآلي (طلب المعلم ٢١ ديسمبر): كل قسم بيفتح على النهارده بس، والقديم ورا زرار «اعرض …» لكل قسم لوحده
  // (all = أسئلة المعلم الآلي، nall = رسايل الطلاب، chall = المراسلة). «مستنية رد» بتعرض كل اللي مستني من أي يوم.
  const showAll = q.all === "1", notesAll = q.nall === "1", chatAll = q.chall === "1", wait = q.wait === "1";
  const notes = wait
    ? await sql`SELECT id, ts, device, student_id, name, message, place, reply, seen_at, re_kind, re_id, re_text FROM feedback
        WHERE reply IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[]) ORDER BY ts DESC LIMIT 200`
    : notesAll
    ? await sql`SELECT id, ts, device, student_id, name, message, place, reply, seen_at, re_kind, re_id, re_text FROM feedback
        WHERE (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[]) ORDER BY ts DESC LIMIT 200`
    : await sql`SELECT id, ts, device, student_id, name, message, place, reply, seen_at, re_kind, re_id, re_text FROM feedback
        WHERE (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[])
          AND (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date ORDER BY ts DESC`;
  // في عرض النهارده: كام رسالة قديمة لسه مستنية ردك، عشان متضيعش
  const [{ old_wait }] = wait || notesAll ? [{ old_wait: 0 }] : await sql`SELECT COUNT(*)::int AS old_wait FROM feedback
    WHERE reply IS NULL AND (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[])
      AND (ts AT TIME ZONE 'Africa/Cairo')::date < (now() AT TIME ZONE 'Africa/Cairo')::date`;
  const chats = showAll
    ? await sql`SELECT id, ts, device, student_id, name, lesson, place, context, message, reply, correction, seen_at, model, input_tokens, output_tokens FROM tutor_log
        WHERE (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[]) ORDER BY ts DESC LIMIT 300`
    : await sql`SELECT id, ts, device, student_id, name, lesson, place, context, message, reply, correction, seen_at, model, input_tokens, output_tokens FROM tutor_log
        WHERE (device IS NULL OR device NOT LIKE 'claude-test%') AND COALESCE(student_id, 0) <> ALL(${T}::int[])
          AND (ts AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date ORDER BY ts DESC`;
  const who = await whoFor(sql, [...notes, ...chats]);
  const params = { tab: "messages", ...(showAll && { all: "1" }), ...(notesAll && { nall: "1" }), ...(chatAll && { chall: "1" }), ...(wait && { wait: "1" }) };
  const back = "/api/admin?" + new URLSearchParams(params);
  const openId = Number(q.open) || null;
  const keep = (k, v) => { const p = new URLSearchParams(params); v ? p.set(k, v) : p.delete(k); return "/api/admin?" + p; };
  const notesTitle = wait ? "— مستنية ردك" : notesAll ? "— كلها" : "— النهارده";
  return page("الرسايل", `
    <h1>الرسايل</h1>
    ${await chatsList(sql, { all: chatAll, toggle: `${keep("chall", chatAll ? "" : "1")}#chat` })}
    <h2 id="notes">رسايل الطلاب ليك ${notesTitle}</h2>
    <p class="note">اللي الطلاب كتبوه في «رأيك في بيان؟» بعد كل مجموعة، وردودهم على ردودك وتصحيحاتك، ورسايل «قول ملاحظاتك» القديمة. ${wait || notesAll ? "" : count(notes.length, "رسالة", "رسالة واحدة", "رسالتين", "رسايل") + " النهارده، "}الأحدث فوق. دوس على أي رسالة عشان ترد عليها. ردك بيظهر للطالب أول ما يفتح المنصة من أي جهاز من جهازينه، وتحته خانة يرد بيها عليك.${old_wait ? ` <a href="${keep("wait", "1")}#notes">وفيه ${count(old_wait, "رسالة قديمة", "رسالة قديمة واحدة", "رسالتين قديمين", "رسايل قديمة")} لسه مستنية ردك</a>.` : ""}</p>
    <div class="chips"><a href="${keep("wait", "")}#notes"${!wait ? ' aria-current="true"' : ""}>${notesAll ? "كل الرسايل" : "النهارده"}</a><a href="${keep("wait", "1")}#notes"${wait ? ' aria-current="true"' : ""}>مستنية رد</a></div>
    ${notes.length ? notes.map(n => noteHtml(n, { who, back, open: openId === Number(n.id) })).join("") : `<p class="note">${wait ? "مفيش رسايل مستنية رد." : notesAll ? "لسه محدش بعت رسايل." : "النهارده لسه محدش بعتلك رسايل."}</p>`}
    ${wait ? "" : `<div class="actions"><a class="btn ghost" href="${keep("nall", notesAll ? "" : "1")}#notes">${notesAll ? "ارجع لرسايل النهارده بس" : "اعرض كل الرسايل القديمة"}</a></div>`}
    <h2 id="chats">أسئلة المعلم الآلي ${showAll ? "— كلها" : "— النهارده"}</h2>
    <p class="note">${showAll ? `آخر ${AR(chats.length)} سؤال` : count(chats.length, "سؤال", "سؤال واحد", "سؤالين", "أسئلة") + " النهارده"}، الأحدث فوق. دوس على أي سؤال عشان تشوف موضعه في الدرس، ورد المعلم الآلي، وتكتب تصحيح لو الرد غلط.</p>
    ${chats.map(c => chatHtml(c, { who, back, full: showAll, open: openId === Number(c.id) })).join("") || `<p class="note">${showAll ? "لسه مفيش أسئلة." : "النهارده لسه محدش سأل المعلم الآلي."}</p>`}
    <div class="actions"><a class="btn ghost" href="${keep("all", showAll ? "" : "1")}#chats">${showAll ? "ارجع لأسئلة النهارده بس" : "اعرض كل الأسئلة القديمة"}</a></div>`,
    { tab: "messages", flash, bad });
}

// الرد على رسالة طالب، أو تصحيح رد المعلم الآلي (لو اتمسح الكلام، الرد أو التصحيح بيتشال)
export async function messageAction(action, { sql, f }){
  const back = /^\/api\/admin\?[^\s"<>]*$/.test(String(f("back") || "")) ? f("back") : "/api/admin?tab=messages";
  if (action === "reply") {
    const fid = Number(f("fid")), rep = String(f("reply") || "").trim().slice(0, 2000);
    if (!Number.isInteger(fid)) return { to: back };
    if (rep) await sql`UPDATE feedback SET reply = ${rep}, replied_at = now(), seen_at = NULL WHERE id = ${fid}`;
    else await sql`UPDATE feedback SET reply = NULL, replied_at = NULL, seen_at = NULL WHERE id = ${fid}`;
    return { to: back, flash: rep ? "اتبعت ردك، وهيظهر للطالب أول ما يفتح المنصة." : "اتشال الرد." };
  }
  if (action === "correct") {
    const cid = Number(f("cid")), fix = String(f("correction") || "").trim().slice(0, 2000);
    if (!Number.isInteger(cid)) return { to: back };
    if (fix) await sql`UPDATE tutor_log SET correction = ${fix}, corrected_at = now(), seen_at = NULL WHERE id = ${cid}`;
    else await sql`UPDATE tutor_log SET correction = NULL, corrected_at = NULL, seen_at = NULL WHERE id = ${cid}`;
    return { to: back, flash: fix ? "اتحفظ التصحيح، وهيظهر للطالب أول ما يفتح المنصة." : "اتشال التصحيح." };
  }
  return null;
}
