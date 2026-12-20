// قفل المنصة على الطلاب (طلب المعلم ١٧ ديسمبر بالليل: مقفولة لحد ما الامتحانات تخلص).
// القفل على الموقع الحقيقي بس (VERCEL_ENV = production): نسخ Vercel التجريبية بتفضل شغالة للتجربة،
// والإدارة (/api/admin) شغالة على طول عشان المعلم يضيف الطلاب وهي مقفولة.
// وهي مقفولة: كل الصفحات بتروح لـ closed.html، ودوال الطالب (الدخول والمعلم الآلي والرسايل والتقدّم والعدّاد) بترفض.
// عشان تفتح المنصة: خلّي CLOSED_FOR_STUDENTS = false هنا وفي middleware.js كمان (نفس المفتاح مكتوب هناك)، وارفع على main.
// اتفتحت للطلاب ٢٠ ديسمبر بطلب المعلم. عشان تقفلها تاني: رجّعها true هنا وفي middleware.js وارفع على main.
export const CLOSED_FOR_STUDENTS = false;

export function isClosed(){
  return CLOSED_FOR_STUDENTS && (process.env.VERCEL_ENV === "production" || process.env.BAYAN_FORCE_CLOSED === "1");
}

export const CLOSED_MSG = "المنصة مغلقة الآن لإضافات جديدة، وستفتح قريبًا إن شاء الله.";
