// يتأكد إن ملفات lessons/*.json ماشية على schema/lesson.schema.json وعلى قواعد المحتوى.
// الاستخدام: npm run validate            (كل الدروس)
//            npm run validate -- lessons/ism-alfa3il.json
// بيخرج بـ 1 لو فيه أي ERROR. الـ WARN للتنبيه بس.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LESSONS = join(ROOT, "lessons");
const GH = !!process.env.GITHUB_ACTIONS;

const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
const checkSchema = ajv.compile(JSON.parse(readFileSync(join(ROOT, "schema/lesson.schema.json"), "utf8")));

/* ---------- التقرير ---------- */
const reports = [];
function report(file){
  const r = { file: relative(ROOT, file).replace(/\\/g, "/"), raw: "", errors: [], warnings: [], note: "" };
  const add = list => (at, msg, qid) => list.push({ at, msg, qid });
  r.error = add(r.errors); r.warn = add(r.warnings);
  reports.push(r);
  return r;
}
function lineOf(r, qid){
  if (!qid || !r.raw) return 0;
  const m = new RegExp(`"id"\\s*:\\s*"${qid.replace(/[-]/g, "\\-")}"`).exec(r.raw);
  return m ? r.raw.slice(0, m.index).split("\n").length : 0;
}
function readJson(file, r){
  try { r.raw = readFileSync(file, "utf8"); } catch (e) { r.error("", "الملف مش موجود"); return null; }
  try { return JSON.parse(r.raw.replace(/^﻿/, "")); } catch (e) { r.error("", "JSON مش سليم: " + e.message); return null; }
}

/* ---------- أخطاء الـ schema ---------- */
const TYPES = { string: "نص", array: "قايمة", object: "object", boolean: "true أو false", integer: "رقم صحيح", number: "رقم", null: "null" };
function schemaMessage(e){
  const p = e.params;
  switch (e.keyword) {
    case "required": return `ناقص الحقل «${p.missingProperty}»`;
    case "additionalProperties": return `حقل مش معروف «${p.additionalProperty}»`;
    case "type": return `لازم يبقى ${String(p.type).split(",").map(t => TYPES[t] || t).join(" أو ")}`;
    case "enum": return `لازم يبقى واحد من: ${p.allowedValues.join("، ")}`;
    case "const": return `لازم يبقى «${p.allowedValue}»`;
    case "minItems": return `لازم يبقى فيه ${p.limit} على الأقل`;
    case "maxItems": return `لازم يبقى فيه ${p.limit} على الأكتر`;
    case "minProperties": return "فاضي";
    case "minLength": return "نص فاضي";
    case "pattern": return `الشكل مش مسموح (${p.pattern})`;
    case "minimum": return `أقل رقم مسموح ${p.limit}`;
    case "maximum": return `أكبر رقم مسموح ${p.limit}`;
  }
  return e.message;
}
const dotted = ptr => ptr.split("/").slice(1).map(s => /^\d+$/.test(s) ? `[${s}]` : "." + s).join("").replace(/^\./, "");

/* ---------- قواعد المحتوى ---------- */
const plain = t => t.replace(/\[\[|\]\]|\*\*|[{}]/g, "").replace(/\s+/g, " ").trim();
function noDuplicates(options, at, r, qid){
  const seen = new Map();
  options.forEach((o, k) => {
    const t = plain(o.t);
    if (seen.has(t)) r.error(`${at}.options[${k}]`, `اختيار مكرر: «${o.t}» زي الاختيار ${seen.get(t)}`, qid);
    else seen.set(t, k);
  });
}
function walkStrings(v, at, fn){
  if (typeof v === "string") fn(v, at);
  else if (Array.isArray(v)) v.forEach((x, i) => walkStrings(x, `${at}[${i}]`, fn));
  else if (v && typeof v === "object") for (const k in v) walkStrings(v[k], at ? `${at}.${k}` : k, fn);
}

function checkLesson(L, file, r){
  const want = basename(file, ".json");
  if (L.id !== want) r.error("id", `الـ id «${L.id}» لازم يبقى زي اسم الملف «${want}»`);

  // الاكتشاف
  let screens = 0;
  L.discover.forEach((st, si) => st.screens.forEach((sc, i) => {
    screens++;
    if (sc.type !== "q") return;
    const at = `discover[${si}].screens[${i}]`;
    const ok = sc.options.filter(o => o.ok).length;
    if (ok !== 1) r.error(at, `لازم يبقى فيه اختيار صح واحد بالظبط (لقيت ${ok})`);
    noDuplicates(sc.options, at, r);
    if (!(sc.example && sc.example.length) && !/\[\[|«/.test(sc.prompt + (sc.body || "")))
      r.warn(at, "السؤال مفيهوش example ولا كلمة مميزة في نصه، فممكن يعتمد على حاجة اتعرضت قبله");
  }));

  // التدريبات
  const D = L.drill, all = [], ids = new Map(), groupIds = new Set();
  D.groups.forEach((g, gi) => {
    const at = `drill.groups[${gi}]`;
    if (groupIds.has(g.id)) r.error(`${at}.id`, `id المجموعة «${g.id}» متكرر`);
    groupIds.add(g.id);
    const unlock = g.unlockScore ?? D.unlockScore;
    if (unlock > g.questions.length) r.error(g.unlockScore != null ? `${at}.unlockScore` : "drill.unlockScore", `${unlock} أكبر من عدد أسئلة المجموعة «${g.id}» (${g.questions.length})`);
    g.questions.forEach((q, qi) => {
      all.push([`${at}.questions[${qi}]`, q]);
      if (q.twin) all.push([`${at}.questions[${qi}].twin`, { ...q, ...q.twin }]);
      if (g.showRule && !q.rule) r.warn(`${at}.questions[${qi}]`, "المجموعة بتعرض القاعدة بس السؤال مفيهوش rule", q.id);
    });
  });
  for (const [tag, list] of Object.entries(D.reserve)) {
    if (!(tag in D.tags)) r.error(`drill.reserve.${tag}`, `الـ tag «${tag}» مش متعرّف في drill.tags`);
    list.forEach((q, qi) => {
      const at = `drill.reserve.${tag}[${qi}]`;
      all.push([at, q]);
      if (q.tag !== tag) r.error(`${at}.tag`, `الـ tag «${q.tag}» مش زي المفتاح اللي السؤال جواه «${tag}»`, q.id);
    });
  }

  for (const [at, q] of all) {
    if (ids.has(q.id)) r.error(`${at}.id`, `id السؤال «${q.id}» متكرر، أول مرة في ${ids.get(q.id)}`, q.id);
    else ids.set(q.id, at);
    if (!(q.tag in D.tags)) r.error(`${at}.tag`, `الـ tag «${q.tag}» مش متعرّف في drill.tags`, q.id);
    q.options.forEach((o, k) => { if (k !== q.answer && !o.fb) r.error(`${at}.options[${k}]`, "اختيار غلط ومفيش له fb", q.id); });
    if (q.options[q.answer].fb) r.warn(`${at}.options[${q.answer}]`, "الإجابة الصح ليها fb، والمحرّك مش بيعرضه", q.id);
    noDuplicates(q.options, at, r, q.id);
  }

  const used = new Set(D.groups.flatMap(g => g.questions.map(q => q.tag)));
  for (const tag of used) if (!(D.reserve[tag] || []).length) r.error("drill.reserve", `الـ tag «${tag}» مستخدم في الأسئلة ومفيش له أسئلة في reserve`);
  for (const tag in D.tags) if (!used.has(tag)) r.warn(`drill.tags.${tag}`, "tag متعرّف ومش مستخدم في أي سؤال");

  // نماذج الامتحان
  const examIds = new Set();
  (L.exams || []).forEach((e, ei) => {
    if (examIds.has(e.id)) r.error(`exams[${ei}].id`, `id النموذج «${e.id}» متكرر`);
    examIds.add(e.id);
  });

  // الترميز
  walkStrings(L, "", (s, at) => {
    const n = re => (s.match(re) || []).length;
    if (n(/\[\[/g) !== n(/\]\]/g) || n(/\{/g) !== n(/\}/g) || n(/\*\*/g) % 2) r.error(at, `ترميز مش مقفول: «${s}»`);
  });

  const reserve = Object.values(D.reserve).reduce((a, l) => a + l.length, 0);
  const twins = D.groups.reduce((a, g) => a + g.questions.filter(q => q.twin).length, 0);
  r.note = `${screens} شاشة، ${all.length - reserve - twins} سؤال، ${twins} مثال شبيه، ${reserve} احتياطي` + (L.exams ? `، ${L.exams.length} نموذج امتحان` : "");
}

/* ---------- صفحة امتحانات بس (type: "exams"، زي lessons/nahw-exams.json) ---------- */
function checkExams(L, file, r){
  const want = basename(file, ".json");
  if (L.id !== want) r.error("id", `الـ id «${L.id}» لازم يبقى زي اسم الملف «${want}»`);
  for (const k of ["title", "grade", "unit"]) if (typeof L[k] !== "string" || !L[k].trim()) r.error(k, "ناقص أو فاضي");
  if (!Array.isArray(L.exams) || !L.exams.length) { r.error("exams", "لازم يبقى فيه امتحان واحد على الأقل"); return; }
  const ids = new Set(), str = v => typeof v === "string" && v.trim();
  const strs = a => Array.isArray(a) && a.length > 0 && a.every(str), pair = a => Array.isArray(a) && a.length === 2 && a.every(str);
  let parts = 0;
  // texts (امتحانات النصوص، زي lessons/nusus-exams.json): كل نص بأبياته ومعانيها، وكل سؤال بيشاور على نصه وأرقام أبياته بدل الفقرة
  const texts = new Map();
  if (L.texts != null && !strs((L.texts || []).map?.(t => t?.id))) r.error("texts", "لازم يبقى قايمة نصوص، كل واحد ليه id");
  else (L.texts || []).forEach((t, ti) => {
    const at = `texts[${ti}]`;
    if (texts.has(t.id)) r.error(`${at}.id`, `id النص «${t.id}» متكرر`);
    texts.set(t.id, t);
    for (const k of ["title", "name", "poet"]) if (!str(t[k])) r.error(`${at}.${k}`, "ناقص أو فاضي");
    if (!Array.isArray(t.verses) || !t.verses.length) { r.error(`${at}.verses`, "لازم يبقى فيه بيت واحد على الأقل"); return; }
    t.verses.forEach((v, vi) => {
      if (!pair(v.lines)) r.error(`${at}.verses[${vi}].lines`, "لازم شطرين (صدر وعجز)");
      if (!Array.isArray(v.words) || !v.words.length || !v.words.every(pair)) r.error(`${at}.verses[${vi}].words`, "كل كلمة لازم يبقى معاها معناها");
      if (!str(v.meaning)) r.error(`${at}.verses[${vi}].meaning`, "ناقص معنى البيت");
      if (v.more != null && !str(v.more)) r.error(`${at}.verses[${vi}].more`, "التوضيح بعد «أي» فاضي");
    });
    if (!L.exams.some(e => e.text === t.id)) r.error(at, "النص ملوش أسئلة");
  });
  if (L.pdf != null && !existsSync(join(ROOT, String(L.pdf)))) r.error("pdf", `الملف «${L.pdf}» مش موجود`);
  L.exams.forEach((e, ei) => {
    const at = `exams[${ei}]`;
    if (!str(e.id) || !/^[a-z0-9-]+$/.test(e.id)) r.error(`${at}.id`, "ناقص أو شكله مش مسموح");
    else if (ids.has(e.id)) r.error(`${at}.id`, `id الامتحان «${e.id}» متكرر`);
    ids.add(e.id);
    for (const k of texts.size ? ["title"] : ["title", "passage"]) if (!str(e[k])) r.error(`${at}.${k}`, "ناقص أو فاضي");
    if (texts.size) {
      const t = texts.get(e.text);
      if (!t) r.error(`${at}.text`, `النص «${e.text}» مش موجود في texts`);
      else if (!Array.isArray(e.verses) || !e.verses.length || !e.verses.every(n => Number.isInteger(n) && n >= 1 && n <= (t.verses || []).length)) r.error(`${at}.verses`, "أرقام الأبيات لازم تبقى من أبيات النص");
    }
    if (!Array.isArray(e.parts) || !e.parts.length) { r.error(`${at}.parts`, "لازم يبقى فيه سؤال واحد على الأقل"); return; }
    e.parts.forEach((p, pi) => {
      const pa = `${at}.parts[${pi}]`;
      for (const k of ["label", "prompt"]) if (!str(p[k])) r.error(`${pa}.${k}`, "ناقص أو فاضي");
      for (const k of ["answer", "explain"]) if (!strs(p[k])) r.error(`${pa}.${k}`, "لازم يبقى قايمة سطور مش فاضية");
      if (p.quote != null && !(Array.isArray(p.quote) && p.quote.length && p.quote.every(pair))) r.error(`${pa}.quote`, "كل بيت لازم يبقى شطرين");
      for (const k of ["prompt_f", "ask", "ask_f", "note"]) if (p[k] != null && !str(p[k])) r.error(`${pa}.${k}`, "فاضي");
      parts++;
    });
    // كل كلمة تحتها خط في الفقرة لازم تبقى مقفولة صح
    if (str(e.passage) && (e.passage.match(/\[\[/g) || []).length !== (e.passage.match(/\]\]/g) || []).length) r.error(`${at}.passage`, "[[ و ]] مش متساويين");
  });
  r.note = texts.size ? `${texts.size} نصوص، ${L.exams.length} سؤال، ${parts} فرع` : `${L.exams.length} امتحان، ${parts} سؤال`;
}

/* ---------- درس مواطن الجمال (type: "jamal"، الصفحة في assets/js/jamal.js) ---------- */
// الأسئلة: الأربعة اللي في ملف المعلم والخامس القافية (music). أي موطن تاني بيتكتب في more ويظهر في آخر البيت بس (طلب المعلم ٥ ديسمبر)
const JKEYS = ["style", "image", "words", "sentences", "music"];
const MKEYS = ["expr", "kalima", "text", "feel"];
// العلامة (mark) بتتدوّر في البيت من غير تشكيل، وككلمة كاملة (نفس اللي في assets/js/jamal.js)
const JDIA = "[\\u064B-\\u0652\\u0670\\u0640]*";
const JCLS = { "ا": "[اأإآ]", "أ": "[اأإآ]", "إ": "[اأإآ]", "آ": "[اأإآ]", "ي": "[يى]", "ى": "[يى]", "ه": "[هة]", "ة": "[هة]" };
const markRe = m => new RegExp("(?<![\\u0621-\\u064A]" + JDIA + ")" + [...m.replace(/[ً-ْٰـ]/g, "").trim()]
  .map(c => /\s/.test(c) ? "\\s+" : (JCLS[c] || c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) + JDIA).join("") + "(?!" + JDIA + "[\\u0621-\\u064A])");
function checkJamal(L, file, r){
  const want = basename(file, ".json");
  if (L.id !== want) r.error("id", `الـ id «${L.id}» لازم يبقى زي اسم الملف «${want}»`);
  for (const k of ["title", "grade", "unit"]) if (typeof L[k] !== "string" || !L[k].trim()) r.error(k, "ناقص أو فاضي");
  if (L.video != null && !String(L.video).startsWith("https://")) r.error("video", "لازم يبقى رابط يبدأ بـ https://");
  if (L.summaryUrl != null && !String(L.summaryUrl).startsWith("https://")) r.error("summaryUrl", "لازم يبقى رابط يبدأ بـ https://");
  if (!Array.isArray(L.verses) || !L.verses.length) { r.error("verses", "لازم يبقى فيه بيت واحد على الأقل"); return; }
  const ids = new Set();
  let steps = 0;
  L.verses.forEach((v, vi) => {
    const at = `verses[${vi}]`;
    if (typeof v.id !== "string" || !/^[A-Za-z0-9_-]+$/.test(v.id)) r.error(`${at}.id`, "ناقص أو شكله مش مسموح");
    else if (ids.has(v.id)) r.error(`${at}.id`, `«${v.id}» متكرر`);
    else ids.add(v.id);
    if (typeof v.poet !== "string" || !v.poet.trim()) r.error(`${at}.poet`, "ناقص اسم الشاعر");
    const lines = Array.isArray(v.lines) ? v.lines : [];
    // البيت شطرين، و«النص كله» (whole) كل شطور النص
    if (v.whole ? lines.length < 2 || lines.length % 2 : lines.length !== 2) r.error(`${at}.lines`, v.whole ? "لازم كل شطور النص (عدد زوجي)" : "لازم شطرين (صدر وعجز)");
    if (lines.some(l => typeof l !== "string" || !l.trim())) r.error(`${at}.lines`, "فيه شطر فاضي");
    if (v.group != null && !(L.groups || []).some(g => g.id === v.group)) r.error(`${at}.group`, `المجموعة «${v.group}» مش موجودة في groups`);
    if (v.text != null && !(L.texts || []).some(t => t.id === v.text)) r.error(`${at}.text`, `النص «${v.text}» مش موجود في texts`);
    const inVerse = m => (Array.isArray(m) ? m : [m]).every(x => typeof x === "string" && x.trim() && lines.some(l => typeof l === "string" && markRe(x).test(l)));
    if (v.more != null) {
      if (!Array.isArray(v.more)) r.error(`${at}.more`, "لازم يبقى قايمة");
      else v.more.forEach((m, mi) => {
        const mat = `${at}.more[${mi}]`;
        if (!m || !MKEYS.includes(m.key)) r.error(`${mat}.key`, `لازم يبقى واحد من: ${MKEYS.join("، ")}`);
        if (!m || typeof m.label !== "string" || !m.label.trim()) r.error(`${mat}.label`, "ناقص");
        if (!m || typeof m.answer !== "string" || !m.answer.trim()) r.error(`${mat}.answer`, "ناقص");
        if (m && m.mark != null && !inVerse(m.mark)) r.error(`${mat}.mark`, `«${[m.mark].flat().join("، ")}» مش موجودة في البيت`);
      });
    }
    // بيت من غير أسئلة مسموح لو مواطنه كلها في more (زي «اصنع بيدك مجدك» البيت الأول)
    if (!Array.isArray(v.sections) || (!v.sections.length && !(v.more || []).length)) return r.error(`${at}.sections`, "لازم يبقى فيه سؤال واحد على الأقل، أو مواطن في more");
    v.sections.forEach((s, si) => {
      const sat = `${at}.sections[${si}]`;
      if (!JKEYS.includes(s.key)) r.error(`${sat}.key`, `لازم يبقى واحد من: ${JKEYS.join("، ")}`);
      if (!Array.isArray(s.items) || !s.items.length) return r.error(`${sat}.items`, "فاضي");
      s.items.forEach((it, ii) => {
        const iat = `${sat}.items[${ii}]`;
        if (!it.answer === !it.note) r.error(iat, "لازم answer (اللي يتكتب في الامتحان) أو note (لو مفيش حاجة تتكتب)، واحد بس منهم");
        if (it.mark != null && !inVerse(it.mark)) r.error(`${iat}.mark`, `«${[it.mark].flat().join("، ")}» مش موجودة في البيت`);
        if (!Array.isArray(it.steps) || !it.steps.length) return r.error(`${iat}.steps`, "فاضي");
        it.steps.forEach((st, k) => {
          steps++;
          const pat = `${iat}.steps[${k}]`;
          if (typeof st.prompt !== "string" || !st.prompt.trim()) r.error(`${pat}.prompt`, "ناقص");
          if (st.mark != null && !inVerse(st.mark)) r.error(`${pat}.mark`, `«${[st.mark].flat().join("، ")}» مش موجودة في البيت`);
          if (!Array.isArray(st.options) || st.options.length < 2 || st.options.length > 6) return r.error(`${pat}.options`, "لازم من ٢ لـ ٦ اختيارات");
          const ok = st.options.filter(o => o && o.ok === true).length;
          if (ok !== 1) r.error(`${pat}.options`, `لازم اختيار واحد بس صح (لقيت ${ok})`);
          st.options.forEach((o, oi) => {
            if (!o || typeof o.t !== "string" || !o.t.trim()) return r.error(`${pat}.options[${oi}].t`, "نص فاضي");
            if (o.ok !== true && o.ok !== false) r.error(`${pat}.options[${oi}].ok`, "لازم true أو false");
            if (o.ok === false && (typeof o.fb !== "string" || !o.fb.trim())) r.error(`${pat}.options[${oi}].fb`, "اختيار غلط ومفيش له سبب (fb)");
          });
          noDuplicates(st.options, pat, r);
          // طلب المعلم: الإجابة الصح متبانش من طولها (يا كلهم طوال يا كلهم قصيرين)
          const right = st.options.find(o => o && o.ok === true), wrongs = st.options.filter(o => o && o.ok === false && typeof o.t === "string");
          if (right && typeof right.t === "string" && wrongs.length >= 1 && plain(right.t).length > Math.max(...wrongs.map(o => plain(o.t).length)) + 5)
            r.warn(`${pat}.options`, `الإجابة الصح «${right.t}» أطول بوضوح من باقي الاختيارات، فبتبان من طولها`);
        });
      });
    });
  });
  walkStrings(L, "", (s, at) => {
    const n = re => (s.match(re) || []).length;
    if (n(/\[\[/g) !== n(/\]\]/g) || n(/\*\*/g) % 2) r.error(at, `ترميز مش مقفول: «${s}»`);
  });
  r.note = `${L.verses.length} بيت، ${steps} خطوة`;
}

/* ---------- النماذج الاسترشادية (lessons/guidance.json، بيتبني بـ scripts/guidance-build.mjs) ---------- */
// الملف ده في الريبو المفتوح، فممنوع يبقى فيه أي إجابة أو نص إملاء
function checkGuidance(L, file, r){
  if (!Array.isArray(L.models) || L.models.length !== 17) return r.error("models", "لازم ١٧ نموذج");
  const lined = t => /<u>[^<>]+<\/u>/.test(t), stray = t => /[<>]/.test(String(t).replace(/<u>[^<>]+<\/u>/g, ""));
  const TYPES = new Set(["essay", "mcq", "open", "handwriting", "dictation"]);
  let nq = 0;
  L.models.forEach((m, mi) => {
    const at = `models[${mi}]`;
    if (m.n !== mi + 1) r.error(`${at}.n`, "الترقيم لازم من ١ لـ ١٧");
    const qs = (m.sections || []).flatMap(s => (s.blocks || []).filter(b => b.k === "q"));
    nq += qs.length;
    const ns = qs.map(q => q.n).join(",");
    if (ns !== Array.from({ length: 27 }, (_, i) => i + 1).join(",")) r.error(at, "الأسئلة لازم من ١ لـ ٢٧ بالترتيب");
    const total = qs.reduce((a, q) => a + (q.marks || 0), 0);
    if (total !== 40) r.error(at, `مجموع الدرجات ${total} مش ٤٠`);
    const linedText = new Set(); // أسئلة القسم اللي قطعته فيها كلمة تحتها خط
    for (const s of m.sections || []) {
      const texts = (s.blocks || []).filter(b => b.k !== "q");
      if (texts.some(b => stray(b.t))) r.error(`${at} ${s.id}`, "علامة غير <u>…</u> في القطعة أو الأبيات");
      if (texts.some(b => lined(b.t))) s.blocks.forEach(b => b.k === "q" && linedText.add(b.n));
    }
    for (const q of qs) {
      if (!TYPES.has(q.type)) r.error(`${at} س${q.n}`, "نوع السؤال غلط");
      // «ما تحته خط» من غير خط بيلخبط الطالب (العلامة <u>…</u> في السؤال أو في قطعته). السؤالين دول الكلمة مكتوبة فيهم بالاسم
      if (/تحته خط|تحتها خط/.test(q.prompt) && !lined(q.prompt) && !linedText.has(q.n) && !["3:20", "5:22"].includes(`${m.n}:${q.n}`)) r.error(`${at} س${q.n}`, "«ما تحته خط» ومفيش كلمة تحتها خط");
      if (stray(q.prompt) || (q.options || []).some(o => /[<>]/.test(o.t))) r.error(`${at} س${q.n}`, "علامة غير <u>…</u> في نص السؤال، أو علامة في الاختيارات");
      // السؤال الملغي (درجته كاملة لكل طالب): الإملاء والخط بس. والإملاء اللي مش ملغي لازم ليه تسجيل
      if ("cancelled" in q && (q.cancelled !== true || !["dictation", "handwriting"].includes(q.type))) r.error(`${at} س${q.n}`, "cancelled للإملاء والخط بس");
      if (q.type === "dictation" && !q.cancelled && !existsSync(join(ROOT, "guidance", "audio", m.n + ".mp3"))) r.error(`${at} س${q.n}`, `مفيش تسجيل للإملاء (guidance/audio/${m.n}.mp3)`);
      if (q.type === "mcq" && (!Array.isArray(q.options) || q.options.length !== 4)) r.error(`${at} س${q.n}`, "الاختيار من متعدد لازم ٤ اختيارات");
      for (const k of ["answer", "key", "choice", "correct", "dictation"]) if (k in q) r.error(`${at} س${q.n}`, `فيه «${k}»: الإجابات مكانها السيرفر بس`);
    }
  });
  if (/الإجابة النموذجية|نص الإملاء|يُقرأ على الطلاب/.test(JSON.stringify(L))) r.error("", "فيه كلام من نموذج الإجابة أو نص الإملاء");
  r.note = `${L.models.length} نموذج، ${nq} سؤال`;
}

/* ---------- الفهرس ---------- */
function checkIndex(){
  const file = join(LESSONS, "index.json"), r = report(file), listed = new Set();
  const idx = readJson(file, r);
  if (!idx) return listed;
  if (!Array.isArray(idx.years)) { r.error("years", "لازم يبقى قايمة"); return listed; }
  idx.years.forEach((y, yi) => {
    if (!Array.isArray(y.units)) return r.error(`years[${yi}].units`, "لازم يبقى قايمة");
    y.units.forEach((u, ui) => {
      if (!Array.isArray(u.lessons)) return r.error(`years[${yi}].units[${ui}].lessons`, "لازم يبقى قايمة");
      u.lessons.forEach((l, li) => {
        const at = `years[${yi}].units[${ui}].lessons[${li}]`;
        for (const k of ["id", "title", "desc"]) if (typeof l[k] !== "string" || (!l[k] && !(k === "desc" && l.url))) r.error(`${at}.${k}`, "ناقص أو فاضي");
        if (typeof l.ready !== "boolean") r.error(`${at}.ready`, "لازم يبقى true أو false");
        if (listed.has(l.id)) r.error(`${at}.id`, `الدرس «${l.id}» متكرر في الفهرس`);
        listed.add(l.id);
        if (l.url != null && !l.url.startsWith("https://")) r.error(`${at}.url`, "لازم يبقى رابط يبدأ بـ https://");
        // href: صفحة في المنصة نفسها (زي guidance.html للنماذج الاسترشادية)
        if (l.href != null && (!/^[a-z0-9-]+\.html$/.test(l.href) || !existsSync(join(ROOT, l.href)))) r.error(`${at}.href`, `الصفحة ${l.href} مش موجودة`);
        if (l.ready && !l.url && !l.href && !existsSync(join(LESSONS, `${l.id}.json`))) r.error(at, `معلّم ready والملف lessons/${l.id}.json مش موجود`);
      });
    });
  });
  r.note = `${listed.size} درس`;
  return listed;
}

/* ---------- التشغيل ---------- */
const listed = checkIndex();
const args = process.argv.slice(2);
const files = args.length ? args.map(f => resolve(f))
  : readdirSync(LESSONS).filter(f => f.endsWith(".json") && f !== "index.json").sort().map(f => join(LESSONS, f));
for (const file of files) {
  const r = report(file);
  const L = readJson(file, r);
  if (!L) continue;
  if (!listed.has(basename(file, ".json"))) r.warn("", "الدرس مش موجود في lessons/index.json");
  if (L.type === "jamal") { checkJamal(L, file, r); continue; }
  if (L.type === "exams") { checkExams(L, file, r); continue; }
  if (L.type === "guidance") { checkGuidance(L, file, r); continue; }
  if (!checkSchema(L)) {
    for (const e of checkSchema.errors) if (e.keyword !== "if" && e.keyword !== "propertyNames") r.error(dotted(e.instancePath), schemaMessage(e));
    continue; // قواعد المحتوى محتاجة الشكل يبقى سليم الأول
  }
  checkLesson(L, file, r);
}

let nErr = 0, nWarn = 0;
const esc = s => s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
for (const r of reports) {
  nErr += r.errors.length; nWarn += r.warnings.length;
  const ok = !r.errors.length && !r.warnings.length;
  console.log(`${ok ? "OK  " : r.errors.length ? "FAIL" : "WARN"} ${r.file}${r.note ? `  (${r.note})` : ""}`);
  for (const [kind, list] of [["ERROR", r.errors], ["WARN ", r.warnings]]) for (const i of list) {
    const where = `${i.at || "(الملف)"}${i.qid ? ` [${i.qid}]` : ""}`;
    console.log(`  ${kind} ${where}: ${i.msg}`);
    if (GH) { const line = lineOf(r, i.qid); console.log(`::${kind === "ERROR" ? "error" : "warning"} file=${r.file}${line ? `,line=${line}` : ""}::${esc(`${where}: ${i.msg}`)}`); }
  }
}
console.log(`\n${reports.length} ملفات · ${nErr} خطأ · ${nWarn} تحذير`);
process.exit(nErr ? 1 : 0);
