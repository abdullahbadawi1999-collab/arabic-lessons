// ملف PDF بأسئلة «النماذج الاسترشادية» (من غير إجابات ولا نص إملاء)، للطالب اللي عايز يحل على ورق.
//   node scripts/guidance-pdf.mjs
// بيبني صفحة طباعة من lessons/guidance.json، وبيحوّلها PDF بـ Microsoft Edge (headless) على اللابتوب،
// وبيحطه في guidance/guidance-models.pdf (محمي بالدخول زي باقي الموقع).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const G = JSON.parse(fs.readFileSync(path.join(ROOT, "lessons", "guidance.json"), "utf8"));
const AR = "٠١٢٣٤٥٦٧٨٩", ar = n => String(n).replace(/\d/g, d => AR[d]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const marks = m => (m === 0.5 ? "نصف درجة" : m === 1 ? "درجة" : m === 2 ? "درجتان" : ar(m) + " درجات");
// <u>…</u> = «ما تحته خط» (في السؤال أو في القطعة)
const rich = s => esc(s).replace(/&lt;u&gt;(.*?)&lt;\/u&gt;/g, "<u>$1</u>");

const lines = (n, h = 34) => `<div class="lines" style="height:${n * h}px"></div>`;
function block(b){
  if (b.k === "text") return `<p class="tx">${rich(b.t)}</p>`;
  if (b.k === "verse") {
    const [a, c] = b.t.split("✦").map(s => s.trim());
    return c ? `<div class="verse"><span>${rich(a)}</span><span>${rich(c)}</span></div>` : `<div class="verse one"><span>${rich(a)}</span></div>`;
  }
  const head = `<div class="qh"><b class="qn">(${ar(b.n)})</b> <span>${rich(b.prompt).replace(/\n/g, "<br>")}</span> <em>[${marks(b.marks)}]</em></div>`;
  if (b.cancelled) return `<div class="q">${head}</div>`; // ملغي ودرجته كاملة: من غير سطور للكتابة
  if (b.type === "mcq") return `<div class="q">${head}<ol class="opts">${b.options.map(o => `<li><b>${o.l})</b> ${esc(o.t)}</li>`).join("")}</ol></div>`;
  if (b.type === "essay") return `<div class="q">${head}${lines(b.n === 1 ? 6 : 20)}</div>`;
  if (b.type === "handwriting") return `<div class="q">${head}${lines(2, 44)}</div>`;
  if (b.type === "dictation") return `<div class="q">${head}${lines(7, 40)}</div>`;
  return `<div class="q">${head}${lines(b.marks >= 2 ? 3 : 2)}</div>`;
}

const hasDictation = m => m.sections.some(s => s.blocks.some(b => b.type === "dictation" && !b.cancelled));
const body = G.models.map(m => `
<section class="model">
  <header><h1>${esc(m.title)}</h1><div class="meta">اللغة العربية · ${esc(G.grade)} · ${esc(G.term)}<br>الزمن: ساعتان ونصف${hasDictation(m) ? " (منها عشرون دقيقة للإملاء)" : ""} · الدرجة الكلية: ${ar(G.total)}</div></header>
  ${m.sections.map(s => `<h2>${esc(s.title)}</h2>${s.blocks.map(block).join("\n")}`).join("\n")}
  <p class="end">انتهت الأسئلة · منصة بيان</p>
</section>`).join("\n");

const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(G.title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Noto+Naskh+Arabic:wght@500;600;700&display=swap">
<style>
@page{size:A4;margin:14mm 14mm 16mm}
*{box-sizing:border-box}
body{margin:0;direction:rtl;color:#2B2A22;font-family:"Noto Naskh Arabic","Traditional Arabic",serif;font-size:15.5px;line-height:1.85}
.model{break-after:page}
.model:last-child{break-after:auto}
header{border:2px solid #8C5629;border-radius:12px;padding:10px 14px;margin-bottom:10px;text-align:center}
h1{font-family:"IBM Plex Sans Arabic",sans-serif;font-size:22px;margin:0;color:#8C5629}
.meta{font-family:"IBM Plex Sans Arabic",sans-serif;font-size:12.5px;color:#78685A;line-height:1.6}
h2{font-family:"IBM Plex Sans Arabic",sans-serif;font-size:17px;margin:14px 0 4px;padding:3px 10px;background:#F4DFC2;border-radius:8px;break-after:avoid}
.tx{margin:4px 0;font-weight:600}
.verse{display:flex;justify-content:space-between;gap:24px;margin:2px 24px;font-weight:700;font-size:16.5px}
.verse.one{justify-content:center}
.q{margin:6px 0 8px;break-inside:avoid}
.qh em{font-style:normal;font-family:"IBM Plex Sans Arabic",sans-serif;font-size:11.5px;color:#78685A}
.qn{color:#8C5629}
.qh u,.tx u,.verse u{text-decoration-thickness:1.5px;text-underline-offset:5px;text-decoration-skip-ink:none}
.opts{list-style:none;margin:2px 0 0;padding:0 18px;display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
.lines{background:repeating-linear-gradient(to bottom,transparent 0,transparent 33px,#C9B79C 33px,#C9B79C 34px);margin:4px 8px 0}
.end{text-align:center;color:#78685A;font-family:"IBM Plex Sans Arabic",sans-serif;font-size:12px;margin-top:12px}
</style></head><body>${body}</body></html>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bayan-pdf-"));
const htmlPath = path.join(tmp, "guidance-print.html");
fs.writeFileSync(htmlPath, html, "utf8");
const out = path.join(ROOT, "guidance", "guidance-models.pdf");
fs.mkdirSync(path.dirname(out), { recursive: true });
const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(p => fs.existsSync(p));
if (!EDGE) { console.error("Microsoft Edge مش موجود. صفحة الطباعة هنا: " + htmlPath); process.exit(1); }
execFileSync(EDGE, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=15000", `--user-data-dir=${path.join(tmp, "edge")}`, `--print-to-pdf=${path.join(tmp, "out.pdf")}`, pathToFileURL(htmlPath).href], { stdio: "inherit" });
// Edge مبيعرفش يكتب في مسار فيه حروف عربي، فبيكتب في الفولدر المؤقت وبعدين بننسخه
if (!fs.existsSync(path.join(tmp, "out.pdf"))) { console.error("Edge مطلّعش PDF. صفحة الطباعة هنا: " + htmlPath); process.exit(1); }
fs.copyFileSync(path.join(tmp, "out.pdf"), out);
console.log("PDF:", out, Math.round(fs.statSync(out).size / 1024) + " KB");
