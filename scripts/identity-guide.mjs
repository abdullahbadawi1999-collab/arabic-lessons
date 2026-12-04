// بيبني صفحة دليل هوية «بيان» (ملف واحد مستقل) من ملف الـ CSS الحقيقي بتاع المنصة، عشان كل اللي في الدليل يبقى هو اللي في المنصة بالظبط.
// التشغيل من مجلد المشروع: node scripts/identity-guide.mjs . "../هوية-بيان/index.html"
import fs from "node:fs";
const [, , ROOT, OUT] = process.argv;
let css = fs.readFileSync(ROOT + "/assets/css/app.css", "utf8");

// الوضع الليلي جوه إطار .dk (عشان نعرض الشاشتين جنب بعض)
const n = css.split(':root[data-theme="dark"]{').length - 1;
if (n !== 3) throw new Error("dark blocks: " + n);
css = css.replaceAll(':root[data-theme="dark"]{', ':root[data-theme="dark"],.dk{');
// صور «بيان» و«تعليم متمكن» بالديواني: الدليل ملف لوحده، فالصور بتتحط جواه
const img64 = f => "data:image/png;base64," + fs.readFileSync(ROOT + "/assets/img/" + f).toString("base64");
for (const f of ["bayan-diwani.png", "tagline-diwani.png"]) {
  const k = "url(../img/" + f + ")";
  if (!css.includes(k)) throw new Error("missing " + k);
  css = css.replaceAll(k, 'url("' + img64(f) + '")');
}
const pat = css.match(/body::after\{[^}]*?-webkit-mask:(url\("[^"]+"\))/);
if (!pat) throw new Error("pattern mask not found");

const mark = (bg, fg, dot, size = 64, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" ${extra}><rect width="64" height="64" rx="15" fill="${bg}"/><path d="M47 15v11a9.5 9.5 0 0 1-9.5 9.5h-11A9.5 9.5 0 0 1 17 26v-6" fill="none" stroke="${fg}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 42l6.5 6.5L32 55l-6.5-6.5z" fill="${dot}"/></svg>`;
const MK = ["#F4DFC2", "#2B2A22", "#2F7D5B"]; // العلامة الأساسية: مربع بني فاتح، وباء بالحبر، ونقطة خضرا

const ICONS = [
  ["المعلم الآلي", "مستخدمة", '<path d="M5 5h14a1.5 1.5 0 011.5 1.5v8A1.5 1.5 0 0119 16h-6.5L8 19.5V16H5a1.5 1.5 0 01-1.5-1.5v-8A1.5 1.5 0 015 5z"/><path class="d" d="M12 7.7l2.8 2.8-2.8 2.8-2.8-2.8z"/>'],
  ["ملاحظاتك", "مستخدمة", '<path d="M5 19l1-4.2L16.6 4.3a2 2 0 012.9 0l.2.2a2 2 0 010 2.9L9.2 18z"/><path class="d" d="M17.6 15.6l2.4 2.4-2.4 2.4-2.4-2.4z"/>'],
  ["فيديو الشرح", "مستخدمة", '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path class="d" d="M10.2 8.9l4.9 3.1-4.9 3.1z"/>'],
  ["اكتشف القاعدة", "جاهزة", '<path d="M12 6.5c-2-1.3-4.6-1.7-8-1.5v12.5c3.4-.2 6 .2 8 1.5 2-1.3 4.6-1.7 8-1.5V5c-3.4-.2-6 .2-8 1.5zM12 6.5V19"/><path class="d" d="M16 8.6l2 2-2 2-2-2z"/>'],
  ["التدريبات", "جاهزة", '<circle cx="12" cy="12" r="8.3"/><path class="d" d="M12 8.6l3.4 3.4-3.4 3.4L8.6 12z"/>'],
  ["الملخص", "جاهزة", '<path d="M10 7h10M10 12h10M10 17h10M4 12h2M4 17h2"/><path class="d" d="M5 4.6L7.4 7 5 9.4 2.6 7z"/>'],
  ["نماذج الامتحان", "جاهزة", '<path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 01-1.5 1.5H7a1.5 1.5 0 01-1.5-1.5V5A1.5 1.5 0 017 3.5zM14 3.5V8h4.5"/><path class="d" d="M12 11.2l2.7 2.7-2.7 2.7-2.7-2.7z"/>'],
  ["مواطن الجمال", "جاهزة", '<path d="M3.5 8.5h5.5M15 8.5h5.5M3.5 15.5h5.5M15 15.5h5.5"/><path class="d" d="M12 9l3 3-3 3-3-3z"/>'],
  ["الرئيسية", "جاهزة", '<path d="M4 11l8-6.5 8 6.5v7.5a1 1 0 01-1 1H5a1 1 0 01-1-1z"/><path class="d" d="M12 12.4l2.5 2.5-2.5 2.5-2.5-2.5z"/>'],
];
const icon = p => `<svg class="bi" viewBox="0 0 24 24">${p}</svg>`;

/* ---------- الشاشات: نفس الـ HTML اللي المنصة بتطلّعه ---------- */
const S_HOME = `<div class="wrap">
  <div class="hero home"><h1>بيان</h1><div class="unit">تعليم متمكن</div></div>
  <div id="list"><section class="year"><h2>الصف الثالث الإعدادي</h2><div class="unitname">المشتقات</div>
    <a class="lesson"><span class="num">١</span><span class="tx"><b>الميزان الصرفي</b><span>اكتشف القاعدة + ٣ مجموعات تدريب</span></span><span class="go">ابدأ ←</span></a>
    <a class="lesson"><span class="num">٢</span><span class="tx"><b>اسم الفاعل</b><span>اكتشف القاعدة + ٤ مجموعات تدريب</span></span><span class="go">ابدأ ←</span></a>
    <a class="lesson"><span class="num">٣</span><span class="tx"><b>اسم المفعول</b><span>اكتشف القاعدة + ٤ مجموعات تدريب</span></span><span class="go">ابدأ ←</span></a>
  </section></div>
  <section class="fbk hask"><button class="fbk-open" type="button"><span class="ic">${icon(ICONS[0][2])}</span><span class="tx"><b>اسأل المعلم الآلي</b><span>اسأل أي سؤال في النحو أو مواطن الجمال</span></span><span class="go">←</span></button></section>
  <footer class="sig">بيان · تعليم متمكن</footer>
</div>`;

const S_LESSON = `<div class="wrap">
  <div class="hero">
    <div class="unit">المشتقات · الصف الثالث الإعدادي</div>
    <h1>اسم الفاعل</h1>
    <div class="pattern" role="img" aria-label="وزن فاعل"><span>ف</span><span class="z">ا</span><span>ع</span><span>ل</span></div>
    <div class="pattern-cap">الحرف الملوّن هو الحرف الزايد… وده اللي هتكتشفه بنفسك.</div>
  </div>
  <div class="tiles">
    <a class="tile video"><span class="num">${icon(ICONS[2][2])}</span><span class="tx"><b>فيديو شرح الدرس</b><span>اتفرج على شرح المعلم للدرس</span></span></a>
    <button class="tile"><span class="num">١</span><span class="tx"><b>اكتشف القاعدة</b><span>٣٨ خطوة قصيرة · بتوصل للقاعدة بنفسك</span></span></button>
    <button class="tile"><span class="num">٢</span><span class="tx"><b>التدريبات</b><span>٤ مجموعات · ٧٠ سؤال</span></span></button>
    <button class="tile"><span class="num">٣</span><span class="tx"><b>الملخص</b><span>كل القواعد في مكان واحد</span></span></button>
  </div>
</div>`;

const S_Q = `<div class="wrap">
  <div class="top"><button class="icon-btn">→ رجوع</button><div class="name">اسم الفاعل<small>الثلاثي</small></div></div>
  <div class="bar"><i style="width:35%"></i></div>
  <div class="meta"><span class="chip lv-easy"><span class="dot"></span>الثلاثي</span><span>سؤال ٧ من ٢٠</span></div>
  <div class="card">
    <div class="kind">صياغة</div>
    <div class="stem">اسم الفاعل من الفعل «كَتَبَ»:</div>
    <div class="opts two"><button class="opt wrong" disabled><span class="n">١</span><span class="t">مَكتوب</span></button><button class="opt right" disabled><span class="n">٢</span><span class="t">كاتِب</span></button><button class="opt dim" disabled><span class="n">٣</span><span class="t">كَتّاب</span></button><button class="opt dim" disabled><span class="n">٤</span><span class="t">مُكتِب</span></button></div>
    <div class="fb bad"><b class="h">مش دي</b>ده اسم مفعول، يعني الحاجة اللي اتكتبت، مش اللي كتب.</div>
    <div class="explain"><span class="lbl">القاعدة على المثال ده</span>«كَتَبَ» ثلاثي، نحطه على <strong>فاعِل</strong> ← <strong>ك<span class="add">ا</span>تِب</strong>.</div>
    <div class="actions"><button class="btn">التالي</button></div>
  </div>
</div>`;

const S_RULE = `<div class="wrap">
  <div class="top"><button class="icon-btn">→ الرئيسية</button><div class="name">اسم الفاعل<small>اكتشف القاعدة</small></div></div>
  <div class="bar"><i style="width:14%"></i></div>
  <div class="meta"><span>خطوة ٥ من ٣٨</span><span>يعني إيه اسم فاعل؟</span></div>
  <div class="stage">يعني إيه اسم فاعل؟</div>
  <div class="rule"><span class="tag">القاعدة</span><h3>اسم الفاعل</h3><ol><li>اسمٌ مشتقٌّ من الفعل <strong>المبنيّ للمعلوم</strong> للدلالة على <strong>مَن قام بالفعل</strong> أو اتّصف به.</li><li>شارِح ← شَرَحَ ، فاهِم ← فَهِمَ</li></ol></div>
  <div class="tutor"><div class="tutor-chat">
    <div class="tutor-head"><b>المعلم الآلي</b><span>أسئلتك بتوصل لمعلمك</span></div>
    <div class="tutor-log"><div class="tmsg me">يعني إيه مبني للمعلوم؟</div><div class="tmsg bot">يعني الفاعل معروف ومذكور في الجملة، زي: <strong>شرحَ المعلمُ الدرسَ</strong>.</div></div>
    <div class="tutor-row"><textarea class="tutor-input" rows="1" placeholder="اكتب سؤالك هنا"></textarea><button class="btn">ابعت</button></div>
  </div></div>
</div>`;

const S_BAYT = `<div class="wrap">
  <div class="jhead">
    <div class="top jtop"><button class="icon-btn">→ الأبيات</button><div class="name">البيت الثاني<small>من ١٥ بيت</small></div></div>
    <div class="bar"><i style="width:40%"></i></div>
    <div class="bayt"><div class="lines"><span class="sh">أُحِبُّ الصّالِحينَ ولَسْتُ مِنهُمْ</span><span class="sh"><mark>لَعَلّي أنْ أنالَ بِهِمْ شَفاعَهْ</mark></span></div><div class="poet">الإمام الشافعي</div></div>
  </div>
  <div class="jmean"><button class="jmean-btn"><span class="jmean-t">اعرض معنى البيت</span><span class="jmean-ar">▾</span></button></div>
  <section class="card jsec">
    <div class="jsec-h"><span class="chip lv-brand">السؤال الرابع</span><h2>في علاقة بين الجمل؟</h2></div>
    <div class="jstep cur"><div class="jq">علاقة «لَعَلّي أنْ أنالَ بهمْ شفاعهْ» باللي قبلها:</div>
      <div class="opts two"><button class="opt right" disabled><span class="n">١</span><span class="t">تعليل</span></button><button class="opt dim" disabled><span class="n">٢</span><span class="t">نتيجة</span></button></div>
      <div class="jfb"><div class="fb good"><b class="h">صح</b>الشطر التاني بيقول هو بيحبهم ليه.</div></div>
    </div>
  </section>
</div>`;

const C = 2 * Math.PI * 54;
const S_RESULT = `<div class="wrap">
  <div class="top"><button class="icon-btn">→ رجوع</button><div class="name">اسم الفاعل<small>الثلاثي</small></div></div>
  <div class="card" style="margin-top:14px"><div class="center">
    <span class="chip lv-easy"><span class="dot"></span>الثلاثي</span>
    <div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="54" fill="none" stroke="var(--line)" stroke-width="10"/><circle cx="60" cy="60" r="54" fill="none" stroke="var(--mint)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(C * .9).toFixed(1)} ${C.toFixed(1)}"/></svg><div class="v">١٨<small>من ٢٠</small></div></div>
    <h2 class="title">عدّيت المجموعة</h2><p class="body">كمّل على المجموعة اللي بعدها.</p></div>
    <div class="mast"><div class="kind">نقاطك في المجموعة دي</div>
      <div class="mrow"><span class="lb">صياغة اسم الفاعل من الثلاثي</span><span class="mb"><i style="width:100%"></i></span><span class="pill ok">متقن</span></div>
      <div class="mrow"><span class="lb">الفعل الثلاثي ونوعه</span><span class="mb"><i style="width:70%"></i></span><span class="pill mid">قرّبت</span></div></div>
    <div class="actions" style="justify-content:center"><button class="btn">المجموعة اللي بعدها</button><button class="btn ghost">الملخص</button></div>
  </div>
</div>`;

const phone = (html, cap, dark) => `<figure class="g-ph${dark ? " dk" : ""}"><div class="phone">${html}</div><figcaption>${cap}</figcaption></figure>`;

const SW_MAIN = [
  ["رمل", "#F8F1E5", "خلفية كل الصفحات"],
  ["ورق", "#FFFDF9", "الكروت"],
  ["رمل غامق", "#F3EADB", "خانات الأمثلة والكتابة"],
  ["بني فاتح", "#F4DFC2", "الشارات وخلفية العلامة"],
  ["حبر", "#2B2A22", "الكلام والعناوين واسم «بيان» · والمعلم الآلي"],
  ["أخضر نخيلي", "#2F7D5B", "الأزرار وشريط التقدّم والنقطة"],
  ["بني بيان", "#8C5629", "العناوين الصغيرة والتمييز جوه الكلام"],
  ["ذهبي", "#B58A3A", "الفواصل وزخرفة بيت الشعر"],
];
const SW_FUNC = [
  ["أخضر الصح", "#276D50", "الإجابة الصح · مستوى سهل (نفس الأخضر بدرجة أغمق عشان الكلام الصغير)"],
  ["أحمر طوبي", "#B23A32", "الإجابة الغلط"],
  ["عسلي", "#8F6410", "كارت القاعدة · مستوى متوسط"],
  ["مرجاني", "#B5523A", "الحرف الزايد · مستوى صعب · الفيديو"],
];
const SW_DARK = [
  ["ليل", "#1A1510", "الخلفية"], ["كارت", "#241D16", "الكروت"], ["حبر الليل", "#F3E9DB", "الكلام والعناوين"], ["أخضر نخيلي", "#74C69D", "الأزرار والنقطة والصح"],
  ["بني", "#E3AE72", "العناوين الصغيرة"], ["ذهبي", "#D9B26A", "الفواصل"], ["غلط", "#F08A80", ""], ["عسلي", "#E8BE5A", ""],
];
const sw = a => a.map(([nm, hex, role]) => `<div class="g-sw"><i style="background:${hex}"></i><b>${nm}</b><code>${hex}</code>${role ? `<span>${role}</span>` : ""}</div>`).join("");

const html = `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>هوية «بيان» — النقطة</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Noto+Naskh+Arabic:wght@500;600;700&family=Aref+Ruqaa:wght@700&display=swap">
<style>
${css}
:root{--wm:url("${img64("bayan-diwani.png")}");--tg:url("${img64("tagline-diwani.png")}")}

/* ================= صفحة الدليل نفسها ================= */
body{padding-block:0 90px}
.g{max-width:1060px;margin:0 auto}
.g-cover{display:flex;align-items:center;gap:30px;flex-wrap:wrap;padding:52px 0 8px}
.g-cover svg{flex:none;border-radius:27px;box-shadow:0 10px 30px color-mix(in srgb, var(--brand) 22%, transparent)}
.g-cover h1, .g-word b{font-size:0;color:transparent;background:var(--ink);-webkit-mask:var(--wm) center/contain no-repeat;mask:var(--wm) center/contain no-repeat;margin:0}
.g-cover h1{width:170px;aspect-ratio:786/590}
.g-cover .tag, .g-word span{font-size:0;color:transparent;background:var(--brand);-webkit-mask:var(--tg) center/contain no-repeat;mask:var(--tg) center/contain no-repeat;aspect-ratio:874/499}
.g-cover .tag{width:120px;margin-top:14px}
@media (max-width:700px){.g-cover{gap:18px;padding-top:30px}.g-cover>svg{width:96px;height:96px}.g-cover h1{width:130px}}
.g-cover .sub{font-size:15px;color:var(--muted);margin-top:8px}
.g-draft{display:inline-block;margin-top:18px;font-size:13px;font-weight:700;color:var(--sun);background:var(--sun-soft);border:1px solid var(--sun-line);border-radius:99px;padding:3px 14px}
.g-sec{margin-top:60px}
.g-sec>h2{font-size:27px;font-weight:700;display:flex;align-items:center;gap:12px;margin:0}
.g-sec>h2::before{content:"";flex:none;width:15px;height:15px;border-radius:3.5px;transform:rotate(45deg);background:var(--palm)}
.g-sec>h2 small{font-size:14px;font-weight:600;color:var(--muted)}
.g-lead{color:var(--muted);max-width:70ch;margin:10px 0 24px;font-size:16.5px;line-height:1.9}
.g-lead b{color:var(--ink)}
.g-box{background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:22px;box-shadow:var(--shadow)}
.g-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}
.g-cap{font-size:13px;color:var(--muted);margin-top:14px;line-height:1.7}
.g-cap b{display:block;color:var(--ink);font-size:14.5px}

/* الفكرة */
.g-idea{display:grid;grid-template-columns:1fr auto 1.6fr;gap:10px 26px;align-items:center;text-align:center}
.g-idea .sk{font-family:var(--ar);font-size:74px;line-height:1.3;font-weight:600;color:var(--muted)}
.g-idea .ar{font-size:44px;color:var(--gold)}
.g-idea .ls{font-family:var(--ar);font-size:74px;line-height:1.3;font-weight:600;display:flex;justify-content:center;gap:.38em;flex-wrap:wrap}
.g-idea small{grid-column:auto;font-size:13.5px;color:var(--muted)}
@media (max-width:700px){.g-idea{grid-template-columns:1fr}.g-idea .ar{transform:rotate(-90deg)}}

/* العلامة */
.g-marks{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:16px}
.g-mk{border-radius:20px;border:1px solid var(--line);padding:24px 12px 14px;text-align:center;font-size:13px;color:var(--muted)}
.g-mk svg{display:block;margin:0 auto 12px}
.g-word{display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap}
.g-word b{width:104px;aspect-ratio:786/590}
.g-word span{width:84px}
.g-sizes{display:flex;align-items:flex-end;justify-content:center;gap:22px}

/* الألوان */
.g-sws{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
@media (min-width:760px){.g-sws.c4{grid-template-columns:repeat(4,1fr)}.g-sws.c5{grid-template-columns:repeat(5,1fr)}}
.g-sw{background:var(--surface);border:1px solid var(--line);border-radius:16px;overflow:hidden;padding-bottom:12px;font-size:13px;color:var(--muted);line-height:1.6}
.g-sw i{display:block;height:78px;border-bottom:1px solid var(--line);margin-bottom:10px}
.g-sw b,.g-sw code,.g-sw span{display:block;padding-inline:14px}
.g-sw b{color:var(--ink);font-size:15px}
.g-sw code{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;direction:ltr;text-align:right}
.g-sub{font-size:15px;font-weight:700;color:var(--brand);margin:26px 0 12px}
.g-darkrow{background:#1A1510;border-radius:20px;padding:18px;margin-top:8px}
.g-darkrow .g-sw{background:#241D16;border-color:#3B3125;color:#B9A995}
.g-darkrow .g-sw i{border-color:#3B3125}
.g-darkrow .g-sw b{color:#F3E9DB}
/* التلاتة: ورق وحبر ونقطة */
.g-trio{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;margin-bottom:8px}
.g-trio .g-box{text-align:center;font-size:14px;color:var(--muted);line-height:1.8}
.g-trio b{display:block;font-size:18px;color:var(--ink);margin-top:10px}
.g-trio .v{height:96px;border-radius:16px;display:grid;place-items:center;border:1px solid var(--line)}
.g-trio .paper{background:linear-gradient(135deg, var(--hero-1), var(--hero-2))}
.g-trio .inkv{background:var(--surface);font-family:"Aref Ruqaa",var(--ar);font-size:52px;line-height:1;color:var(--ink)}
.g-trio .dotv{background:var(--surface)}
.g-trio .dotv i{width:54px;height:54px;background:var(--palm);-webkit-mask:var(--dot-mask) center/contain no-repeat;mask:var(--dot-mask) center/contain no-repeat}
.g-trio .labv{background:var(--surface);font-weight:700;color:var(--brand);font-size:17px}

/* النقطة */
.g-dot .demo{min-height:86px;display:grid;place-items:center}
.g-dot .demo>*{margin:0}
.g-dot .row{display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap}
.g-dot .num, .g-dot .n{display:grid;place-items:center;font-weight:700}
.g-dot .wide{width:100%}
.g-bayt .lines{grid-template-columns:none;gap:0;font-size:19px}
.g-bayt .lines::after{display:none}
.g-rhs{display:flex;align-items:center;justify-content:center;gap:34px;flex-wrap:wrap;padding:8px 0}
.g-rhs div{text-align:center;font-size:13px;color:var(--muted)}
.g-rhs i{display:block;width:74px;height:74px;margin:0 auto 12px;background:var(--palm)}
.g-rhs .yes i{-webkit-mask:var(--dot-mask) center/contain no-repeat;mask:var(--dot-mask) center/contain no-repeat}
.g-rhs .no i{border-radius:50%;width:60px;height:60px;margin-block:7px 19px;background:var(--line)}
.g-rhs .no2 i{width:54px;height:54px;margin-block:10px 22px;background:var(--line)}

/* الأيقونات */
.g-icons{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
@media (min-width:900px){.g-icons{grid-template-columns:repeat(9,1fr)}}
.g-ic{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:18px 8px 12px;text-align:center;font-size:13px;color:var(--ink);font-weight:600}
.g-ic .bi{width:40px;height:40px;color:var(--ink);margin-bottom:8px}
.g-ic .bi .d{fill:var(--palm)}
.g-ic small{display:block;font-weight:500;color:var(--muted);font-size:12px}
.g-ic.used small{color:var(--mint);font-weight:700}

/* الخطوط */
.g-fonts{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}
.g-font .s{font-size:44px;line-height:1.5;color:var(--ink)}
.g-font.f0 .s{height:66px;background:var(--ink);-webkit-mask:var(--wm) right center/contain no-repeat;mask:var(--wm) right center/contain no-repeat;font-size:0}
.g-font.f1 .s{font-family:"Aref Ruqaa",var(--ar);color:var(--ink);font-size:54px}
.g-font.f2 .s{font-family:var(--ui);font-weight:700;font-size:30px;line-height:1.9}
.g-font.f3 .s{font-family:var(--ar);font-weight:600;font-size:34px;line-height:1.9}

/* الشاشات */
.g-phones{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:26px 22px;align-items:start}
.g-ph{margin:0}
.g-ph figcaption{text-align:center;font-size:14px;font-weight:600;color:var(--muted);margin-top:12px}
.phone{position:relative;isolation:isolate;overflow:hidden;border-radius:34px;border:1px solid var(--line);background:var(--bg);color:var(--ink);padding:6px 16px 22px;box-shadow:0 2px 4px rgba(74,47,27,.06),0 18px 44px rgba(74,47,27,.12)}
.phone::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--brand);opacity:var(--pattern-op);-webkit-mask:${pat[1]} 0 0/44px 44px repeat;mask:${pat[1]} 0 0/44px 44px repeat}
.phone .top,.phone .jhead{position:static;background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
.phone .hero.home h1{width:168px}.phone .hero.home .unit{width:112px}.phone .hero.home::before{width:24px;height:72px;top:16px;left:16px}
.phone .card + .card{margin-top:14px}
.phone .opts.two,.phone .opts.three{grid-template-columns:1fr}
.phone .bayt .lines{grid-template-columns:none;gap:0;font-size:20px}
.phone .bayt .lines::after{display:none}
.dk .phone{border-color:#3B3125}

/* القواعد */
.g-rules{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}
.g-rules ul{margin:10px 0 0;padding:0;list-style:none;display:grid;gap:10px}
.g-rules li{position:relative;padding-inline-start:22px;line-height:1.8}
.g-rules li::before{content:"";position:absolute;inset-inline-start:2px;top:.72em;width:8px;height:8px;border-radius:2px;transform:rotate(45deg);background:currentColor}
.g-rules .do li::before{color:var(--mint)} .g-rules .dont li::before{color:var(--rose)}
.g-rules h3{font-size:17px}
.g-rules .do h3{color:var(--mint)} .g-rules .dont h3{color:var(--rose)}
</style>
</head>
<body>
<div class="g">

<header class="g-cover">
  ${mark(...MK, 132)}
  <div>
    <h1>بيان</h1>
    <div class="tag">تعليم متمكن</div>
    <div class="sub">دليل هوية المنصة · فكرة واحدة: <b>النقطة</b></div>
    <div class="g-draft">نسخة للمراجعة — لسه ما اتنشرتش على الموقع</div>
  </div>
</header>

<section class="g-sec">
  <h2>الفكرة</h2>
  <p class="g-lead">«بيان» معناها <b>الوضوح</b>. وفي العربي، اللي بيوضّح الحرف هو <b>النقطة</b>: الباء والتاء والثاء والنون والياء رسمة واحدة في أول الكلمة، والنقطة هي اللي بتفرّق بينهم. والخطاط كمان بيقيس طول كل حرف وعرضه بالنقطة المعيّنة اللي بيرسمها سن القلم. فخدنا النقطة المعيّنة دي وخليناها علامة المنصة. الصحراء هنا <b>لون بس</b> (رملي وبني فاتح)، والنخل كمان <b>لون بس</b> (أخضر نخيلي)، من غير أي رسمة.</p>
  <div class="g-box g-idea">
    <div><div class="sk">ٮـ</div><small>رسمة واحدة من غير نقط</small></div>
    <div class="ar">←</div>
    <div><div class="ls"><span>بـ</span><span>تـ</span><span>ثـ</span><span>نـ</span><span>يـ</span></div><small>النقطة هي اللي بيّنت كل حرف</small></div>
  </div>
</section>

<section class="g-sec">
  <h2>العلامة</h2>
  <p class="g-lead">العلامة هي حرف <b>الباء بنقطته</b>: أول حرف في «بيان»، مكتوب بالحبر على ورق بني فاتح، ونقطته <b>خضرا</b> ومعيّنة زي نقطة القلم. بتظهر أيقونة للموقع في المتصفح، وجنب اسم الدرس في الشريط اللي فوق. واسم «بيان» وتحته «تعليم متمكن» مكتوبين بالخط الديواني.</p>
  <div class="g-marks">
    <div class="g-mk" style="background:var(--surface)">${mark(...MK, 84)}الأساسية</div>
    <div class="g-mk" style="background:var(--surface)">${mark("#2B2A22", "#F4DFC2", "#74C69D", 84)}على حبر</div>
    <div class="g-mk" style="background:#1A1510;border-color:#3B3125;color:#B9A995">${mark("#3A2B1B", "#F3E9DB", "#74C69D", 84)}الوضع الليلي</div>
    <div class="g-mk" style="background:var(--surface)">${mark("none", "#2B2A22", "#2B2A22", 84)}لون واحد</div>
    <div class="g-mk" style="background:var(--surface)"><div class="g-sizes">${mark(...MK, 56)}${mark(...MK, 32)}${mark(...MK, 16)}</div><div style="margin-top:12px">بتفضل واضحة وهي صغيرة</div></div>
  </div>
  <div class="g-box" style="margin-top:16px"><div class="g-word">${mark(...MK, 58)}<b>بيان</b><span>تعليم متمكن</span></div></div>
</section>

<section class="g-sec">
  <h2>الألوان</h2>
  <p class="g-lead">الأساس <b>رملي وبني فاتح</b>: ده الورق. وفوقه لونين بيدّوا الشكل حياة: <b>الحبر</b> للكتابة، و<b>الأخضر النخيلي</b> للنقطة ولكل حاجة الطالب بيدوس عليها. والبني الغامق بيفضل للعناوين الصغيرة والتمييز جوه الكلام. وباقي الألوان كل واحد ليه شغلانة واحدة: الأحمر يعني غلط، والعسلي يعني قاعدة.</p>
  <div class="g-trio">
    <div class="g-box"><div class="v paper"></div><b>الورق: رملي وبني فاتح</b>خلفية الصفحات والكروت والهيدر</div>
    <div class="g-box"><div class="v inkv">بيان</div><b>الكتابة: حبر</b>الكلام والعناوين واسم المنصة</div>
    <div class="g-box"><div class="v dotv"><i></i></div><b>النقطة: أخضر نخيلي</b>الأزرار وشريط التقدّم والنقط والصح</div>
    <div class="g-box"><div class="v labv">يعني إيه اسم فاعل؟</div><b>العناوين الصغيرة: بني</b>عنوان الخطوة والكلمة المهمة جوه الشرح</div>
  </div>
  <div class="g-sub">ألوان الهوية</div>
  <div class="g-sws c4">${sw(SW_MAIN)}</div>
  <div class="g-sub">ألوان ليها معنى</div>
  <div class="g-sws c4">${sw(SW_FUNC)}</div>
  <div class="g-sub">الوضع الليلي (بيشتغل لوحده لو موبايل الطالب على الوضع الليلي)</div>
  <div class="g-darkrow"><div class="g-sws c4">${sw(SW_DARK)}</div></div>
</section>

<section class="g-sec g-dot">
  <h2>النقطة في كل حتة</h2>
  <p class="g-lead">نفس النقطة المعيّنة هي اللي شايلة كل رقم وكل علامة وكل فاصل في المنصة. دي الأماكن اللي بتظهر فيها:</p>
  <div class="g-box" style="margin-bottom:16px"><div class="g-rhs">
    <div class="yes"><i></i>نقطة «بيان»: معيّنة وأركانها ناعمة</div>
    <div class="no"><i></i>مش دايرة</div>
    <div class="no2"><i></i>ومش مربع</div>
  </div></div>
  <div class="g-grid">
    <div class="g-box"><div class="demo"><div class="row"><span class="lesson" style="display:contents"><span class="num" style="background:var(--palm);color:var(--brand-ink)">١</span></span><span class="lesson" style="display:contents"><span class="num" style="background:var(--brand);color:var(--brand-ink)">٢</span></span><span class="lesson" style="display:contents"><span class="num" style="background:var(--ink);color:var(--brand-ink)">٣</span></span><span class="opt" style="display:contents"><span class="n">٤</span></span></div></div><div class="g-cap"><b>الأرقام</b>رقم الدرس والخطوة نقطة مليانة بلون من التلاتة (أخضر، بني، حبر)، ورقم الاختيار نقطة فاتحة</div></div>
    <div class="g-box"><div class="demo"><div class="wide"><div class="hero" style="margin:0"><div class="unit">المشتقات</div><h1 style="font-size:30px">اسم الفاعل</h1></div></div></div><div class="g-cap"><b>نقط الهيدر</b>تلات نقط بألوان الهوية في ركن كل هيدر، زي نقط الميزان اللي الخطاط بيقيس بيها الحرف</div></div>
    <div class="g-box"><div class="demo"><div class="wide"><div class="bar"><i style="width:62%"></i></div></div></div><div class="g-cap"><b>شريط التقدّم</b>أخضر، وآخره نقطة بتتحرك مع الطالب</div></div>
    <div class="g-box"><div class="demo"><div class="row"><span class="chip lv-easy"><span class="dot"></span>الثلاثي</span><span class="chip lv-med"><span class="dot"></span>غير الثلاثي</span><span class="chip lv-exam"><span class="dot"></span>امتحان</span></div></div><div class="g-cap"><b>شارات المستوى</b>نقطة بلون المستوى</div></div>
    <div class="g-box"><div class="demo"><div><div class="stage" style="margin:0 0 8px">يعني إيه اسم فاعل؟</div><div class="rule" style="padding:8px 14px;margin:0"><span class="tag" style="margin:0">القاعدة</span></div></div></div><div class="g-cap"><b>عناوين الأجزاء</b>نقطة خضرا قبل كل عنوان صغير</div></div>
    <div class="g-box"><div class="demo"><div class="wide"><div class="bayt g-bayt" style="margin:0;box-shadow:none"><div class="lines"><span class="sh">بَرَزَ الثَّعلَبُ يَومًا</span><span class="sh">في شِعارِ الواعِظينا</span></div><div class="poet">أحمد شوقي</div></div></div></div><div class="g-cap"><b>بيت الشعر</b>تلات نقط دهبي فوق كل بيت</div></div>
    <div class="g-box"><div class="demo"><footer class="sig" style="margin:0">بيان · تعليم متمكن</footer></div><div class="g-cap"><b>توقيع المنصة</b>نقط كلمة «بيان» بترتيبها بالأخضر: نقطة الباء، ونقطتين الياء، ونقطة النون</div></div>
    <div class="g-box"><div class="demo"><div class="row"><button class="btn ghost tutor-open">اسأل المعلم الآلي</button></div></div><div class="g-cap"><b>المعلم الآلي</b>بلون الحبر، والنقطة الخضرا جوه علامة الكلام</div></div>
  </div>
</section>

<section class="g-sec">
  <h2>الأيقونات</h2>
  <p class="g-lead">كل الأيقونات مرسومة بنفس القاعدة: <b>خط واحد بسُمك ثابت وأطراف ناعمة، وفي كل أيقونة نقطة معيّنة واحدة مليانة</b>. على الخلفية الفاتحة الخط بالحبر والنقطة خضرا، وجوه النقطة الملوّنة الأيقونة كلها بيضا. أول تلاتة شغّالين في المنصة دلوقتي، والباقي مرسوم بنفس الطريقة وجاهز لأي جزء جديد.</p>
  <div class="g-icons">${ICONS.map(([nm, st, p]) => `<div class="g-ic${st === "مستخدمة" ? " used" : ""}">${icon(p)}<div>${nm}</div><small>${st}</small></div>`).join("")}</div>
</section>

<section class="g-sec">
  <h2>الخطوط</h2>
  <p class="g-lead">أربع خطوط، كل واحد ليه مكانه.</p>
  <div class="g-fonts">
    <div class="g-box g-font f0"><div class="s">بيان</div><div class="g-cap"><b>الديواني (Aldhabi)</b>اسم «بيان» و«تعليم متمكن» بس. مرسومين صورة، لأن الخط ده بتاع ويندوز ومينفعش يترفع على الموقع</div></div>
    <div class="g-box g-font f1"><div class="s">اسم الفاعل</div><div class="g-cap"><b>الرقعة (Aref Ruqaa)</b>عناوين الدروس الكبيرة بس</div></div>
    <div class="g-box g-font f2"><div class="s">اكتشف القاعدة بنفسك</div><div class="g-cap"><b>IBM Plex Sans Arabic</b>كل كلام الواجهة: الأزرار والشرح والأسئلة</div></div>
    <div class="g-box g-font f3"><div class="s">المعلمُ شارحٌ الدرسَ</div><div class="g-cap"><b>النسخ (Noto Naskh Arabic)</b>الأمثلة وبيوت الشعر، عشان التشكيل يبان</div></div>
  </div>
</section>

<section class="g-sec">
  <h2>الهوية على الشاشات <small>نفس الكود اللي شغّال في المنصة</small></h2>
  <p class="g-lead">دي شاشات المنصة الحقيقية بعد الهوية، مش رسمة تقريبية.</p>
  <div class="g-phones">
    ${phone(S_HOME, "الصفحة الرئيسية")}
    ${phone(S_LESSON, "صفحة الدرس")}
    ${phone(S_Q, "سؤال: غلط وصح")}
    ${phone(S_RULE, "القاعدة والمعلم الآلي")}
    ${phone(S_BAYT, "مواطن الجمال: بيت شعر")}
    ${phone(S_RESULT, "نتيجة المجموعة")}
  </div>
  <div class="g-sub" style="margin-top:40px">الوضع الليلي</div>
  <div class="g-phones">
    ${phone(S_HOME, "الصفحة الرئيسية", true)}
    ${phone(S_Q, "سؤال: غلط وصح", true)}
    ${phone(S_BAYT, "مواطن الجمال: بيت شعر", true)}
  </div>
</section>

<section class="g-sec">
  <h2>قواعد سريعة</h2>
  <div class="g-rules" style="margin-top:18px">
    <div class="g-box do"><h3>بنعمل</h3><ul>
      <li>الورق رملي، والكتابة بالحبر، والنقطة والأزرار بالأخضر النخيلي.</li>
      <li>البني للعناوين الصغيرة والتمييز جوه الكلام.</li>
      <li>أي رقم أو علامة جديدة تتحط جوه النقطة المعيّنة، بلون من التلاتة: أخضر، بني، حبر.</li>
      <li>الأحمر للغلط بس، والعسلي للقاعدة بس.</li>
      <li>أي أيقونة جديدة: خط واحد + نقطة واحدة مليانة.</li>
    </ul></div>
    <div class="g-box dont"><h3>مبنعملش</h3><ul>
      <li>رسومات صحراء أو نخل أو شمس أو جِمال.</li>
      <li>دواير أو نجوم مكان النقطة.</li>
      <li>صفحة كلها بني أو كلها أخضر: الرملي والحبر والأخضر لازم يبانوا مع بعض.</li>
      <li>ألوان باردة (أزرق، بنفسجي).</li>
      <li>الديواني أو الرقعة في الكلام العادي أو الأسئلة.</li>
    </ul></div>
  </div>
</section>

</div>
</body>
</html>
`;
fs.writeFileSync(OUT, html, "utf8");
console.log("written", OUT, (html.length / 1024).toFixed(1) + " KB");
