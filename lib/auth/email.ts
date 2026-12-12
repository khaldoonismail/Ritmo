// The sign-in code email, branded "Ritmo Academy", in English and Arabic.
// Plain functions (no sending here) so scripts/check-plans.ts can check it.

export type CodeEmailPurpose = "sign_in" | "sign_up" | "new_device";

const SUBJECT: Record<CodeEmailPurpose, string> = {
  sign_in: "Your Ritmo Academy code · رمز الدخول إلى ريتمو أكاديمي",
  sign_up: "Welcome to Ritmo Academy · أهلاً بك في ريتمو أكاديمي",
  new_device: "New device sign-in · تسجيل دخول من جهاز جديد",
};

const LEAD_EN: Record<CodeEmailPurpose, string> = {
  sign_in: "Here is your code to sign in to Ritmo Academy.",
  sign_up: "Here is your code to finish creating your Ritmo Academy teacher account.",
  new_device: "Someone is signing in to your Ritmo Academy account on a new device. If it's you, use this code.",
};

const LEAD_AR: Record<CodeEmailPurpose, string> = {
  sign_in: "هذا رمز تسجيل الدخول إلى ريتمو أكاديمي.",
  sign_up: "هذا الرمز لإكمال إنشاء حساب المعلّم في ريتمو أكاديمي.",
  new_device: "هناك من يسجّل الدخول إلى حسابك في ريتمو أكاديمي من جهاز جديد. إذا كنت أنت، استخدم هذا الرمز.",
};

export function codeEmail(purpose: CodeEmailPurpose, code: string): { subject: string; text: string; html: string } {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const text = [
    "Ritmo Academy",
    "",
    LEAD_EN[purpose],
    "",
    `Your code: ${spaced}`,
    "It works for 10 minutes. Never share it with anyone — Ritmo will never ask you for it.",
    "If you didn't ask for this code, you can ignore this email.",
    "",
    "—",
    "",
    "ريتمو أكاديمي",
    "",
    LEAD_AR[purpose],
    "",
    `الرمز: ${spaced}`,
    "صالح لمدة 10 دقائق. لا تشاركه مع أي أحد — ريتمو لن يطلبه منك أبداً.",
    "إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة.",
  ].join("\n");

  const codeBox = `<div style="font:800 34px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:8px;background:#FFF4E6;color:#2B2B2B;border-radius:14px;padding:18px 0;text-align:center;margin:18px 0">${spaced}</div>`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#FFF9F0;font-family:-apple-system,Segoe UI,Roboto,Tahoma,Arial,sans-serif;color:#2B2B2B">
<div style="max-width:480px;margin:0 auto;padding:28px 20px">
  <div style="text-align:center;margin-bottom:18px">
    <div style="display:inline-block;width:52px;height:52px;border-radius:16px;background:#FF8A3D;color:#fff;font-size:28px;line-height:52px">♪</div>
    <div style="font-weight:800;font-size:22px;margin-top:8px">Ritmo Academy</div>
  </div>
  <div style="background:#fff;border-radius:18px;padding:22px">
    <p style="margin:0;font-size:16px;font-weight:600">${LEAD_EN[purpose]}</p>
    ${codeBox}
    <p style="margin:0 0 6px;font-size:14px">It works for <b>10 minutes</b>. Never share it with anyone — Ritmo will never ask you for it.</p>
    <p style="margin:0;font-size:13px;opacity:.7">If you didn't ask for this code, you can ignore this email.</p>
  </div>
  <div dir="rtl" lang="ar" style="background:#fff;border-radius:18px;padding:22px;margin-top:14px;text-align:right">
    <div style="font-weight:800;font-size:18px;margin-bottom:8px">ريتمو أكاديمي</div>
    <p style="margin:0;font-size:16px;font-weight:600">${LEAD_AR[purpose]}</p>
    ${codeBox}
    <p style="margin:0 0 6px;font-size:14px">صالح لمدة <b>10 دقائق</b>. لا تشاركه مع أي أحد — ريتمو لن يطلبه منك أبداً.</p>
    <p style="margin:0;font-size:13px;opacity:.7">إذا لم تطلب هذا الرمز، يمكنك تجاهل هذه الرسالة.</p>
  </div>
</div>
</body></html>`;
  return { subject: SUBJECT[purpose], text, html };
}

// The trial reminder (2 days and 1 day before it ends).
export function trialReminderEmail(daysLeft: 1 | 2, name: string, siteUrl: string): { subject: string; text: string; html: string } {
  const en = daysLeft === 1 ? "Your Ritmo Full trial ends tomorrow" : "Your Ritmo Full trial ends in 2 days";
  const ar = daysLeft === 1 ? "تنتهي تجربتك المجانية لريتمو الكامل غداً" : "تنتهي تجربتك المجانية لريتمو الكامل بعد يومين";
  const bodyEn =
    "After the trial you keep everything you made — classes, students, results and running assignments — and move to the free plan (every game at Easy, 1 class, up to 30 students). To keep Ritmo Full, reply to this email or use Contact us in Ritmo.";
  const bodyAr =
    "بعد انتهاء التجربة تحتفظ بكل ما أنشأته — الصفوف والطلاب والنتائج والواجبات الجارية — وتنتقل إلى الخطة المجانية (كل الألعاب بالمستوى السهل، صف واحد، حتى 30 طالباً). للاستمرار مع ريتمو الكامل، ردّ على هذه الرسالة أو استخدم «تواصل معنا» في ريتمو.";
  const text = `Hi ${name},\n\n${en}.\n\n${bodyEn}\n\n${siteUrl}\n\n—\n\n${ar}.\n\n${bodyAr}`;
  const html = `<!doctype html><html><body style="margin:0;background:#FFF9F0;font-family:-apple-system,Segoe UI,Roboto,Tahoma,Arial,sans-serif;color:#2B2B2B">
<div style="max-width:480px;margin:0 auto;padding:28px 20px">
  <div style="font-weight:800;font-size:22px;text-align:center;margin-bottom:14px">Ritmo Academy</div>
  <div style="background:#fff;border-radius:18px;padding:22px"><p style="margin:0 0 6px">Hi ${escapeHtml(name)},</p><p style="font-weight:800;font-size:17px;margin:0 0 10px">${en}</p><p style="margin:0">${bodyEn}</p>
  <p style="margin:16px 0 0"><a href="${siteUrl}" style="background:#FF8A3D;color:#fff;font-weight:800;text-decoration:none;padding:10px 18px;border-radius:12px;display:inline-block">Open Ritmo</a></p></div>
  <div dir="rtl" lang="ar" style="background:#fff;border-radius:18px;padding:22px;margin-top:14px;text-align:right"><p style="font-weight:800;font-size:17px;margin:0 0 10px">${ar}</p><p style="margin:0">${bodyAr}</p></div>
</div></body></html>`;
  return { subject: `${en} · ${ar}`, text, html };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
