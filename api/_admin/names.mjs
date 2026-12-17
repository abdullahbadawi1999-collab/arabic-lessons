// الاسم بالإنجليزي والكود (طلب المعلم ١٧ ديسمبر): الكود = اسم الطالب الأول بالإنجليزي + ٤ أرقام عشوائية + حرفين عشوائيين، زي ahmed4827kq.
// الإدارة بتقترح الاسم بالإنجليزي: الأسامي المصرية المشهورة بكتابتها المعروفة، وأي اسم تاني بيتحوّل حرف حرف، والمعلم يعدّله قبل الحفظ.
// suggestEn بتشتغل على السيرفر وفي صفحة الإدارة نفسها (clientScript)، فلازم متستعملش غير NAMES وTR.
import { randomInt } from "node:crypto";

export const NAMES = {
  "محمد": "Mohamed", "أحمد": "Ahmed", "محمود": "Mahmoud", "مصطفى": "Mostafa", "مصطفي": "Mostafa", "علي": "Ali", "على": "Ali", "عمر": "Omar", "يوسف": "Youssef",
  "إبراهيم": "Ibrahim", "خالد": "Khaled", "حسن": "Hassan", "حسين": "Hussein", "كريم": "Karim", "ياسين": "Yassin", "زياد": "Ziad", "مازن": "Mazen",
  "سيف": "Seif", "آدم": "Adam", "مالك": "Malek", "أنس": "Anas", "عمرو": "Amr", "طارق": "Tarek", "هشام": "Hesham", "وليد": "Walid", "شريف": "Sherif",
  "سامح": "Sameh", "إسلام": "Islam", "أيمن": "Ayman", "رامي": "Ramy", "تامر": "Tamer", "مروان": "Marwan", "ياسر": "Yasser", "سعيد": "Saeed",
  "صلاح": "Salah", "جمال": "Gamal", "ناصر": "Nasser", "عادل": "Adel", "عماد": "Emad", "أشرف": "Ashraf", "حمزة": "Hamza", "معاذ": "Moaz", "بلال": "Belal",
  "فارس": "Fares", "هاني": "Hany", "باسم": "Bassem", "حازم": "Hazem", "رضا": "Reda", "سامي": "Samy", "مجدي": "Magdy", "فتحي": "Fathy", "رجب": "Ragab",
  "شعبان": "Shaaban", "رمضان": "Ramadan", "عصام": "Essam", "أسامة": "Osama", "عثمان": "Osman", "زين": "Zein", "أدهم": "Adham", "يحيى": "Yehia", "يحيي": "Yehia",
  "زكريا": "Zakaria", "موسى": "Mousa", "عيسى": "Eissa", "صهيب": "Sohaib", "البراء": "Albaraa", "براء": "Baraa", "سليم": "Selim", "تميم": "Tamim",
  "مهند": "Mohannad", "إياد": "Eyad", "مؤمن": "Moamen", "مومن": "Moamen", "نادر": "Nader", "شادي": "Shady", "حسام": "Hossam", "عاطف": "Atef", "السيد": "Elsayed",
  "سيد": "Sayed", "منصور": "Mansour", "جابر": "Gaber", "سمير": "Samir", "ممدوح": "Mamdouh", "فؤاد": "Fouad", "رأفت": "Raafat", "عزت": "Ezzat", "حمدي": "Hamdy",
  "شوقي": "Shawky", "فوزي": "Fawzy", "صبري": "Sabry", "لطفي": "Lotfy", "نبيل": "Nabil", "جلال": "Galal", "كمال": "Kamal", "بكر": "Bakr", "أبوبكر": "Abubakr",
  "حامد": "Hamed", "راشد": "Rashed", "مجد": "Magd", "نور": "Nour", "جاسر": "Gaser", "تيم": "Taim", "ريان": "Rayan", "عدي": "Oday", "قصي": "Qusai",
  "لؤي": "Loay", "هيثم": "Haitham", "وائل": "Wael", "إيهاب": "Ehab", "رامز": "Ramez", "شهاب": "Shehab", "إسماعيل": "Ismail", "صالح": "Saleh", "فهد": "Fahd",
  "عبدالله": "Abdallah", "عبدالرحمن": "Abdelrahman", "عبدالعزيز": "Abdelaziz", "عبدالرحيم": "Abdelrahim", "عبدالحميد": "Abdelhamid", "عبدالفتاح": "Abdelfattah",
  "عبدالمنعم": "Abdelmoneim", "عبدالناصر": "Abdelnasser", "عبدالحليم": "Abdelhalim", "عبدالقادر": "Abdelkader", "عبدالكريم": "Abdelkarim", "عبدالمجيد": "Abdelmagid",
  "عبدالسلام": "Abdelsalam", "عبدالغني": "Abdelghany", "عبدالجواد": "Abdelgawad", "عبدالتواب": "Abdeltawab", "عبدالباسط": "Abdelbaset", "عبدالوهاب": "Abdelwahab",
  "فاطمة": "Fatma", "مريم": "Mariam", "ملك": "Malak", "جنى": "Jana", "جنا": "Jana", "سارة": "Sara", "نورهان": "Nourhan", "هبة": "Heba", "منة": "Menna",
  "رحمة": "Rahma", "ياسمين": "Yasmin", "سلمى": "Salma", "حبيبة": "Habiba", "شهد": "Shahd", "رودينا": "Rodina", "روان": "Rawan", "آية": "Aya", "دينا": "Dina",
  "ندى": "Nada", "نادية": "Nadia", "هند": "Hend", "ريم": "Reem", "لمى": "Lama", "ليلى": "Laila", "خديجة": "Khadija", "زينب": "Zeinab", "عائشة": "Aisha",
  "أسماء": "Asmaa", "إسراء": "Esraa", "آلاء": "Alaa", "علاء": "Alaa", "بسملة": "Basmala", "تسنيم": "Tasneem", "جودي": "Judy", "لوجين": "Logain", "ريتاج": "Retag",
  "رنا": "Rana", "سما": "Sama", "حنين": "Haneen", "منى": "Mona", "مي": "Mai", "ميار": "Mayar", "نهى": "Noha", "هالة": "Hala", "يارا": "Yara", "يمنى": "Yomna",
  "ضحى": "Doha", "فرح": "Farah", "أمل": "Amal", "إيمان": "Eman", "نوران": "Nouran", "جميلة": "Gamila", "سلوى": "Salwa", "نجلاء": "Naglaa", "شيماء": "Shaimaa",
  "رغدة": "Raghda", "ميرنا": "Mirna", "جيهان": "Gihan", "أميرة": "Amira", "سمر": "Samar", "نسمة": "Nesma", "رضوى": "Radwa", "هاجر": "Hagar",
  "بسنت": "Basant", "كنزي": "Kenzy", "ليان": "Layan", "لين": "Leen", "تالا": "Tala", "أروى": "Arwa", "رقية": "Roqaya", "صفاء": "Safaa", "وفاء": "Wafaa", "سحر": "Sahar",
  "شروق": "Shorouk", "تقى": "Toka", "حسانين": "Hassanin", "الشحات": "Elshahat", "شحاتة": "Shehata", "فايز": "Fayez", "جرجس": "Gerges", "مينا": "Mina", "أبانوب": "Abanoub",
  "بيشوي": "Bishoy", "كيرلس": "Kirollos", "مارك": "Mark", "بيتر": "Peter", "مارينا": "Marina", "مريان": "Marian", "ماريا": "Maria", "إسحاق": "Ishak", "عوض": "Awad",
  "المتولي": "Elmetwally", "متولي": "Metwally", "الدسوقي": "Eldesouky", "عطية": "Attia", "سلامة": "Salama", "عبده": "Abdo", "حنفي": "Hanafy", "الشربيني": "Elsherbiny",
};
// الحروف لأي اسم مش في القايمة (تقريبي، والمعلم يعدّله)
export const TR = { "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "g", "ح": "h", "خ": "kh", "د": "d", "ذ": "z", "ر": "r", "ز": "z",
  "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "ة": "a",
  "و": "o", "ي": "y", "ى": "a", "ء": "", "ئ": "e", "ؤ": "o" };

// الاسم الأول والتاني بالإنجليزي، زي «أحمد محمد علي» ← «Ahmed Mohamed». «عبد» بيتلزق في اللي بعده (عبد الرحمن ← Abdelrahman)
export function suggestEn(ar){
  const clean = w => w.replace(/[ً-ْـ]/g, "");
  const norm = w => w.replace(/^[اأإآ]/, "ا").replace(/ة$/, "ه").replace(/ى$/, "ي");
  const lookup = w => {
    if (NAMES[w]) return NAMES[w];
    const n = norm(w);
    for (const k in NAMES) if (norm(k) === n) return NAMES[k];
    return "";
  };
  const tr = w => {
    let o = "";
    for (let i = 0; i < w.length; i++) {
      const c = w[i], next = w[i + 1];
      if (c === "ا" && i > 0 && i === w.length - 1) { o += "a"; continue; }
      if (c === "ي" && i > 0 && i < w.length - 1) { o += o.slice(-1) === "a" ? "y" : "e"; continue; }
      if (c === "و" && i > 0 && next && TR[next] === "a") { o += "w"; continue; }
      if (c === "ي" && i === w.length - 1) { o += "y"; continue; }
      if (c === "ل" && i === 1 && w[0] === "ا") { o = "el"; continue; }
      o += TR[c] ?? (/[a-z]/i.test(c) ? c : "");
    }
    o = o.replace(/aa+/g, "aa").replace(/(.)\1\1+/g, "$1$1");
    return o ? o[0].toUpperCase() + o.slice(1) : "";
  };
  const words = String(ar || "").trim().split(/\s+/).map(clean).filter(Boolean);
  const units = [];
  for (let i = 0; i < words.length && units.length < 2; i++) {
    let w = words[i];
    if ((w === "عبد" || w === "ابو" || w === "أبو") && words[i + 1]) { w = w + words[++i]; }
    if (/^[a-z]+$/i.test(w)) { units.push(w[0].toUpperCase() + w.slice(1).toLowerCase()); continue; }
    let en = lookup(w);
    if (!en && /^عبد/.test(w)) { const rest = w.slice(3); en = "Abdel" + (lookup(rest) || lookup("ال" + rest) || tr(rest)).toLowerCase().replace(/^el/, ""); }
    if (!en && /^(ابو|أبو)/.test(w)) en = "Abu" + tr(w.slice(3)).toLowerCase();
    units.push(en || tr(w));
  }
  return units.filter(Boolean).join(" ");
}

// للصفحة: نفس الدالة والقايمة، عشان الاسم بالإنجليزي يتقترح وانت بتكتب
export const clientScript = () => `const NAMES=${JSON.stringify(NAMES)};const TR=${JSON.stringify(TR)};${suggestEn.toString()}`;

const LETTERS = "abcdefghjkmnpqrstuvwxyz"; // من غير i وl وo عشان متتلخبطش مع ١ و٠
// أول اسم بالإنجليزي بحروف صغيرة بس (لو مفيش، student)
export const codeBase = en => (String(en || "").trim().split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z]/g, "").slice(0, 12) || "student";
export const newCode = en => codeBase(en) + String(randomInt(0, 10000)).padStart(4, "0") + LETTERS[randomInt(LETTERS.length)] + LETTERS[randomInt(LETTERS.length)];

// كود مش متكرر: بيتأكد من القاعدة ومن الأكواد اللي اتعملت في نفس المرة (taken)
export async function uniqueCode(sql, en, taken = new Set()){
  for (let i = 0; i < 30; i++) {
    const c = newCode(en);
    if (taken.has(c)) continue;
    const [row] = await sql`SELECT 1 FROM students WHERE code = ${c}`;
    if (!row) { taken.add(c); return c; }
  }
  throw new Error("مقدرناش نعمل كود جديد، جرّب تاني.");
}
