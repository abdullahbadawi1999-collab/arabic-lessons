// بيبني «النماذج الاسترشادية» (البند ١١، طلب المعلم ١٨ ديسمبر) من النص المستخرج من ملف المعلم (Word):
//   node scripts/guidance-build.mjs "<النص المستخرج .txt>" "<ملف المفاتيح للرفع .json>"
// بيطلّع ملفين:
// - lessons/guidance.json (في الريبو): الأسئلة والقطع ونوع كل سؤال ودرجته. من غير أي إجابة ولا نص إملاء.
// - ملف المفاتيح (بره الريبو، لأن الريبو مفتوح على GitHub): نموذج الإجابة ونص الإملاء. بيترفع مرة واحدة من «إدارة منصة بيان».
// «ما تحته خط»: الكلمة بتتكتب في النص المستخرج <u>كده</u> (في السؤال أو في القطعة)، والموقع والـPDF بيعرضوها بخط تحتها.
// السؤال الملغي (cancelled: true): مبيتحلش ودرجته كاملة لكل طالب، والكلام اللي الطالب بيشوفه مكتوب في prompt (NO_DICTATION وNO_KHATT تحت).
// النص المستخرج: كل فقرة في سطر، والجداول «| خانة | خانة |» بين [جدول] و[/جدول].
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [, , SRC, KEYS_OUT] = process.argv;
if (!SRC || !KEYS_OUT) { console.error('usage: node scripts/guidance-build.mjs "<text.txt>" "<keys-out.json>"'); process.exit(1); }

const AR = "٠١٢٣٤٥٦٧٨٩";
const num = s => Number(String(s).replace(/[٠-٩]/g, d => AR.indexOf(d)));
const ar = n => String(n).replace(/\d/g, d => AR[d]);
const clean = s => String(s).replace(/\s+/g, " ").trim();
const LETTERS = ["أ", "ب", "ج", "د"];
const letterOf = s => (s === "جـ" ? "ج" : s);

const lines = fs.readFileSync(SRC, "utf8").replace(/\r/g, "").split("\n");
const ORD = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر", "الخامس عشر", "السادس عشر", "السابع عشر"];

// حدود كل نموذج: من «النموذج الاسترشادي …» لحد «نموذج إجابة …»، والمفتاح من بعدها لحد النموذج اللي بعده
const starts = [];
lines.forEach((l, i) => { if (/^النموذج الاسترشادي /.test(l)) starts.push(i); });
if (starts.length !== ORD.length) throw new Error(`expected ${ORD.length} models, found ${starts.length}`);

const SECTION_RE = /^(أولًا|أولاً|ثانيًا|ثانياً|ثالثًا|ثالثاً|رابعًا|رابعاً|خامسًا|خامساً)\s*[:：]?\s*(.*)$/;
const SECTION_IDS = ["essay", "reading", "nusus", "nahw", "khatt"];
const Q_RE = /^\s*(?:السؤال\s*)?\(?([٠-٩]{1,2})\)?\s*[):\-–]\s*:?\s*(.*)$/;
const OPT_RE = /\(?\s*(أ|ب|جـ|ج|د)\s*\)\s*/g;
const HEADER_WORDS = /من موضوع|من درس|من نص|اقرأ|أجب|\(نثر\)|\(شعر\)|إقناعي|اكتب|الشعر|النثر|✦/;

const isOptionLine = l => /^\s*\(?\s*(أ|ب|جـ|ج|د)\s*\)/.test(l) && !HEADER_WORDS.test(l);
function splitOptions(l){
  // سطر فيه اختيار أو اتنين (مفصولين بـ tab)
  const out = [];
  for (const part of l.split("\t")) {
    const m = /^\s*\(?\s*(أ|ب|جـ|ج|د)\s*\)\s*(.*)$/.exec(part);
    if (m) out.push({ l: letterOf(m[1]), t: clean(m[2]).replace(/[.،]$/, "") });
  }
  return out;
}

// درجات الأسئلة (قرار ١٨ ديسمبر): الاختيار ١، والمقالي في النصوص والنحو ٢، والمقالي في القراءة: س٤ وس١٠ وس٩ = ١، وس٥ وس٦ = ٢
const READ_OPEN = { 4: 1, 5: 2, 6: 2, 9: 1, 10: 1 };
// نموذج ١٣: أسئلة النحو الستة كلها مقالية، فالإعراب ونوع المشتق بدرجة (زي ما هما في النماذج اللي بيبقوا فيها اختيار) عشان المجموع يفضل ٤٠
const MARKS_FIX = { 13: { 19: 1, 21: 1 } };
function marksOf(m, n, type){
  if (MARKS_FIX[m]?.[n]) return MARKS_FIX[m][n];
  if (n === 1) return 2;
  if (n === 2) return 5;
  if (n === 25 || n === 26) return 0.5;
  if (n === 27) return 2;
  if (type === "mcq") return 1;
  if (n >= 3 && n <= 10) return READ_OPEN[n];
  return 2;
}
// ترتيب أسئلة النحو (طلب المعلم ١٩ ديسمبر): الأسئلة اللي على قطعة النحو الأول، وبعدها الأسئلة المستقلة.
// الأرقام القديمة بالترتيب الجديد، والأسئلة بتتعاد أرقامها من ١٩ (ومعاها نموذج إجابتها). في الباقي الترتيب كده أصلًا.
const NAHW_ORDER = { 5: [19, 20, 23, 24, 21, 22], 11: [19, 20, 21, 23, 22, 24], 13: [19, 20, 21, 23, 22, 24] };
// قرار المعلم ٢٨ ديسمبر: الإملاء ملغي في النماذج من ١٣ لـ ١٧، والطالب بياخد درجته كاملة دايمًا (من غير نص ولا تسجيل).
const NO_DICTATION = new Set([13, 14, 15, 16, 17]);
// نص الخط مش موجود في ملف المعلم للنموذجين دول، فدرجته كاملة. لو المعلم بعت الجملة: تتكتب في النص المستخرج ويتشال الرقم من هنا.
const NO_KHATT = new Set([16, 17]);
const sectionOfQ = n => (n <= 2 ? "essay" : n <= 10 ? "reading" : n <= 18 ? "nusus" : n <= 24 ? "nahw" : "khatt");

const models = [], keys = {}, problems = [];

starts.forEach((s, mi) => {
  const m = mi + 1;
  const keyStart = lines.findIndex((l, i) => i > s && /^نموذج إجابة الاختبار الاسترشادي/.test(l));
  const end = mi + 1 < starts.length ? starts[mi + 1] : lines.length;
  const body = lines.slice(s + 1, keyStart);

  // ----- الأسئلة -----
  const sections = [];
  let sec = null, q = null, inTable = false;
  const pushText = t => { if (sec && clean(t)) sec.blocks.push({ k: "text", t: clean(t) }); };
  for (const raw of body) {
    const l = raw.trimEnd();
    if (l === "[جدول]") { inTable = true; continue; }
    if (l === "[/جدول]") { inTable = false; continue; }
    if (inTable || !l.trim()) continue;
    const sm = SECTION_RE.exec(l.trim());
    if (sm) {
      sec = { id: SECTION_IDS[sections.length], title: clean(l), blocks: [] };
      sections.push(sec); q = null;
      continue;
    }
    if (!sec) continue;
    // الخط والإملاء: بنبني الأسئلة التلاتة بإيدينا تحت (الترقيم فيها مختلف من نموذج لنموذج)
    if (sec.id === "khatt") { sec.raw = (sec.raw || []).concat(clean(l)); continue; }
    const qm = Q_RE.exec(l);
    if (qm && num(qm[1]) >= 1 && num(qm[1]) <= 27 && (!q || num(qm[1]) > q.n)) {
      q = { k: "q", n: num(qm[1]), prompt: clean(qm[2]), options: [] };
      sec.blocks.push(q);
      continue;
    }
    if (q && sec.id !== "essay" && q.options.length < 4 && isOptionLine(l)) { q.options.push(...splitOptions(l)); continue; }
    if (q && sec.id === "essay") { q.prompt += "\n" + clean(l); continue; }
    // نص (قطعة، بيت، عنوان، تعليمات) بيقطع السؤال اللي قبله
    q = null;
    pushText(l);
  }

  // الخط والإملاء: التعليمات والبيت، وبعدين س٢٥ وس٢٦ وس٢٧
  const kh = sections.find(x => x.id === "khatt");
  if (kh) {
    const raw = kh.raw || [];
    const instr = raw.find(t => /بخط النسخ/.test(t) && /الرقعة/.test(t));
    // البيت أو الجملة اللي بتتنسخ: السطور اللي بعد التعليمات لحد أول سؤال
    const verse = [];
    for (let i = raw.indexOf(instr) + 1; instr && i < raw.length; i++) {
      if (/^\(?[٠-٩]|خط النسخ|خط الرقعة|^سادس/.test(raw[i])) break;
      verse.push(raw[i].replace(/^«|»$/g, ""));
    }
    kh.blocks = [];
    if (instr) kh.blocks.push({ k: "text", t: clean(instr.replace(/^.*?(?=اكتب)/, "")) });
    verse.forEach(v => kh.blocks.push({ k: "verse", t: clean(v) }));
    if (!verse.length && !NO_KHATT.has(m)) problems.push(`نموذج ${m}: مفيش نص للخط`);
    const add = (n, prompt, off) => kh.blocks.push({ k: "q", n, prompt: off || prompt, options: [], ...(off ? { cancelled: true } : {}) });
    const noKhatt = t => NO_KHATT.has(m) && `${t}: نصّ السؤال غير متاح في هذا النموذج، ودرجته محسوبة كاملة.`;
    add(25, "خط النسخ", noKhatt("خط النسخ"));
    add(26, "خط الرقعة", noKhatt("خط الرقعة"));
    add(27, "اكتب ما يُملى عليك.", NO_DICTATION.has(m) && "أُلغي سؤال الإملاء في هذا النموذج، ودرجته محسوبة كاملة."); // من غير عنوان بعده (طلب المعلم ١٨ ديسمبر)
    delete kh.raw;
  }

  // نوع كل سؤال ودرجته، والأبيات
  for (const sc of sections) {
    for (const b of sc.blocks) {
      if (b.k === "text" && /✦/.test(b.t)) b.k = "verse";
      if (b.k !== "q") continue;
      b.type = b.n <= 2 ? "essay" : b.n === 25 || b.n === 26 ? "handwriting" : b.n === 27 ? "dictation" : b.options.length >= 3 ? "mcq" : "open";
      b.marks = marksOf(m, b.n, b.type);
      if (b.type !== "mcq") delete b.options;
    }
  }

  // ----- نموذج الإجابة -----
  const rows = [];
  let cur = null;
  for (let i = keyStart + 1; i < end; i++) {
    const l = lines[i];
    if (l === "[جدول]" || l === "[/جدول]") { if (cur) { rows.push(cur); cur = null; } continue; }
    if (/^\| /.test(l) && !cur) cur = l; else if (cur) cur += "\n" + l; else continue;
    if (/\|\s*$/.test(cur)) { rows.push(cur); cur = null; }
  }
  const answers = {};
  let dictation = null;
  for (const r of rows) {
    const cells = r.replace(/^\|\s*/, "").replace(/\s*\|\s*$/, "").split(" | ");
    if (cells.length < 3 || /رقم السؤال/.test(cells[0])) continue;
    const ns = (cells[0].match(/[٠-٩]+/g) || []).map(num);
    const ans = cells.slice(2).join(" | ").trim();
    if (ns.includes(27) || (ns.length === 2 && ns[0] === 25 && /إملاء|الإملاء/.test(ans) && ns[1] === 27)) {
      dictation = ans;
      continue;
    }
    if (ns.length === 1) answers[ns[0]] = ans;
  }

  // نص الإملاء وعنوانه
  let dTitle = "", dText = "";
  if (dictation) {
    const nl = dictation.indexOf("\n");
    const q2 = /«([^»]+)»/.exec(dictation);
    if (nl > 0) { const first = dictation.slice(0, nl); dText = dictation.slice(nl + 1); dTitle = clean(first.split(/[.،]\s*/).pop()); }
    else if (q2) dText = q2[1];
    else { const mm = /^([^:]{2,40}):\s*(.+)$/.exec(dictation); if (mm) { dTitle = clean(mm[1]); dText = mm[2]; } }
  }
  dText = clean(dText);
  const dWords = dText.split(/\s+/).filter(w => /[\u0621-\u064A]/.test(w)).length;
  if (!dText && !NO_DICTATION.has(m)) problems.push(`نموذج ${m}: مفيش نص إملاء`);

  // التأكد من كل نموذج
  const qs = sections.flatMap(x => x.blocks.filter(b => b.k === "q"));
  const ns = qs.map(b => b.n);
  for (let n = 1; n <= 27; n++) if (!ns.includes(n)) problems.push(`نموذج ${m}: السؤال ${n} مش موجود`);
  if (qs.length !== 27) problems.push(`نموذج ${m}: ${qs.length} سؤال مش ٢٧`);
  const total = qs.reduce((a, b) => a + b.marks, 0);
  if (total !== 40) problems.push(`نموذج ${m}: المجموع ${total}`);
  for (const b of qs) if (sectionOfQ(b.n) !== sections.find(x => x.blocks.includes(b)).id) problems.push(`نموذج ${m}: السؤال ${b.n} في قسم غلط`);

  const key = { title: `النموذج الاسترشادي ${ORD[mi]}`, questions: {} };
  if (!NO_DICTATION.has(m)) key.dictation = { title: dTitle, text: dText, words: dWords };
  for (const b of qs) {
    if (b.type === "essay" || b.type === "handwriting" || b.type === "dictation") continue;
    const a = answers[b.n];
    if (!a) { problems.push(`نموذج ${m}: مفيش إجابة للسؤال ${b.n}`); continue; }
    const k = { answer: clean(a) };
    if (b.type === "mcq") {
      if (b.options.length !== 4) problems.push(`نموذج ${m}: السؤال ${b.n} ليه ${b.options.length} اختيارات`);
      const lm = /^\(?\s*(أ|ب|جـ|ج|د)\s*(?:\)|\s[-–]\s)/.exec(a.trim());
      if (!lm) { problems.push(`نموذج ${m}: إجابة السؤال ${b.n} من غير حرف: ${a.slice(0, 40)}`); }
      else {
        k.choice = letterOf(lm[1]);
        // «وتُقبل أيضًا: ب) …» = حرف تاني مقبول
        const also = [...a.matchAll(/وت[ُ]?قبل أيض[ًا]*ا?\s*:?\s*\(?\s*(أ|ب|جـ|ج|د)\s*\)/g)].map(x => letterOf(x[1]));
        if (also.length) k.also = also;
        const opt = b.options.find(o => o.l === k.choice);
        const said = clean(a.replace(/^\(?\s*(أ|ب|جـ|ج|د)\s*(?:\)|\s[-–]\s)\s*/, "")).replace(/[.،]$/, "");
        if (!opt) problems.push(`نموذج ${m}: حرف إجابة السؤال ${b.n} (${k.choice}) مش في الاختيارات`);
        else if (said && opt.t.replace(/[«»"]/g, "") !== said.replace(/[«»"]/g, "")) problems.push(`تنبيه نموذج ${m} س${b.n}: نص الإجابة «${said}» ≠ الاختيار «${opt.t}»`);
      }
    }
    key.questions[b.n] = k;
  }
  if (NAHW_ORDER[m]) {
    const sec = sections.find(x => x.id === "nahw");
    const byN = new Map(sec.blocks.filter(b => b.k === "q").map(b => [b.n, b]));
    const order = NAHW_ORDER[m].map(n => byN.get(n));
    if (order.some(b => !b) || order.length !== byN.size) problems.push(`نموذج ${m}: ترتيب النحو مش مظبوط`);
    else {
      const old = { ...key.questions };
      let i = 0;
      sec.blocks = sec.blocks.map(b => (b.k === "q" ? order[i++] : b));
      order.forEach((b, j) => { const was = b.n; b.n = 19 + j; if (old[was]) key.questions[b.n] = old[was]; else delete key.questions[b.n]; });
    }
  }
  keys[m] = key;
  models.push({ n: m, title: key.title, sections });
});

const out = {
  id: "guidance",
  type: "guidance",
  title: "النماذج الاسترشادية",
  grade: "الصف الثالث الإعدادي",
  term: "الفصل الدراسي الأول ٢٠٢٦ / ٢٠٢٧م",
  minutes: 150,
  dictationMinutes: 20,
  total: 40,
  models,
};
fs.writeFileSync(path.join(ROOT, "lessons", "guidance.json"), JSON.stringify(out, null, 1) + "\n", "utf8");
fs.writeFileSync(KEYS_OUT, JSON.stringify({ kind: "bayan-guidance-keys", version: 1, built: new Date().toISOString(), models: keys }, null, 1) + "\n", "utf8");

for (const mm of models) {
  const qs = mm.sections.flatMap(x => x.blocks.filter(b => b.k === "q"));
  const t = qs.map(b => (b.type === "mcq" ? "M" : b.type === "open" ? "O" : b.type[0])).join("");
  const d = keys[mm.n].dictation;
  console.log(`نموذج ${ar(mm.n)}: ${t} · ${d ? `إملاء ${ar(d.words)} كلمة${d.title ? " · «" + d.title + "»" : ""}` : "الإملاء ملغي"}`);
}
console.log(problems.length ? "\n" + problems.join("\n") : "\nمفيش مشاكل");
