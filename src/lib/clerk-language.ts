import type { LocalizationResource } from "@clerk/nextjs/types";
import { APP_NAME, APP_NAME_AR } from "@/lib/config";
import type { Locale } from "@/lib/types";

type Texts = { [key: string]: Texts | string | undefined };

/**
 * Clerk prints the application name from its dashboard ("syndic-sahl-clerk") wherever a text
 * holds this token. Customers should read the product's name instead.
 */
const APPLICATION_NAME = /\{\{\s*applicationName\s*\}\}/g;

function merge(base: Texts, extra: Texts): Texts {
  const out: Texts = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const current = out[key];
    out[key] =
      value && typeof value === "object"
        ? merge(current && typeof current === "object" ? current : {}, value)
        : value;
  }
  return out;
}

function withBrand(texts: Texts, brand: string): Texts {
  return Object.fromEntries(
    Object.entries(texts).map(([key, value]) => [
      key,
      typeof value === "string"
        ? value.replace(APPLICATION_NAME, brand)
        : value && withBrand(value, brand),
    ])
  );
}

/** Clerk already speaks English: only the texts that name the application change. */
const EN_CONTINUE = { subtitle: "to continue to {{applicationName}}" };
const EN: Texts = {
  signIn: {
    start: {
      title: "Sign in to {{applicationName}}",
      titleCombined: "Continue to {{applicationName}}",
    },
    emailCode: EN_CONTINUE,
    emailCodeMfa: EN_CONTINUE,
    emailLink: EN_CONTINUE,
    emailLinkMfa: EN_CONTINUE,
    phoneCode: EN_CONTINUE,
  },
  signUp: { emailLink: EN_CONTINUE },
};

const FR_CHECK_FAILED = "La vérification n'a pas abouti. Veuillez réessayer.";

/** Texts Clerk's French package leaves in English, plus clearer or shorter wording for phones. */
const FR: Texts = {
  formFieldInputPlaceholder__emailAddress: "Entrez votre adresse e-mail",
  formFieldInputPlaceholder__signUpPassword: "Créez un mot de passe",
  formFieldInput__emailAddress_format: "Exemple : nom@exemple.com",
  signIn: {
    start: { actionText: "Pas encore de compte ?" },
    emailCode: { formTitle: "Code de vérification" },
    passwordCompromised: { title: "Mot de passe compromis" },
    passwordUntrusted: { title: "Mot de passe à changer" },
  },
  signUp: { emailCode: { formTitle: "Code de vérification" } },
  unstable__errors: {
    action_blocked:
      "Cette action n'a pas pu aboutir. Réessayez plus tard ou contactez-nous si le problème persiste.",
    external_account_not_found:
      "Compte introuvable. Créez un compte ou connectez-vous avec un autre.",
    form_new_password_matches_current:
      "Le nouveau mot de passe doit être différent de l'actuel.",
    form_password_matches_identifier:
      "Le mot de passe ne peut pas être identique à votre adresse e-mail. Choisissez-en un autre.",
    form_password_untrusted__sign_in:
      "Votre mot de passe est peut-être compromis. Connectez-vous d'une autre façon ; vous devrez ensuite le changer.",
    oauth_access_denied: "Vous n'avez pas autorisé l'accès à votre compte.",
    protect_check_execution_failed: FR_CHECK_FAILED,
    protect_check_invalid_script: FR_CHECK_FAILED,
    protect_check_invalid_sdk_url: FR_CHECK_FAILED,
    protect_check_required:
      "Une vérification supplémentaire est nécessaire. Réessayez ou connectez-vous d'une autre façon.",
    protect_check_script_load_failed:
      "La vérification n'a pas pu se charger. Vérifiez votre connexion et réessayez.",
    protect_check_timed_out: "La vérification a pris trop de temps. Veuillez réessayer.",
    protect_check_unsupported_environment:
      "La vérification ne fonctionne pas ici. Ouvrez la page dans un navigateur classique.",
    signup_rate_limit_exceeded: "Trop de tentatives. Réessayez dans un moment.",
    something_went_wrong: "Une erreur est survenue. Veuillez réessayer.",
    ticket_expired_code: "Ce lien a expiré. Demandez-en un nouveau.",
    ticket_invalid_code: "Ce lien n'est plus valable ou a déjà servi. Demandez-en un nouveau.",
    too_many_requests: "Trop de tentatives. Réessayez dans un moment.",
  },
};

const AR_CHECK_FAILED = "لم تكتمل عملية التحقق. يرجى المحاولة مرة أخرى.";
const AR_ANOTHER_METHOD = "استخدام طريقة أخرى";

/** Texts Clerk's Arabic package leaves in English, plus a few spelling and wording fixes. */
const AR: Texts = {
  socialButtonsBlockButton: "المتابعة باستخدام {{provider|titleize}}",
  footerActionLink__useAnotherMethod: AR_ANOTHER_METHOD,
  formFieldLabel__emailAddress: "البريد الإلكتروني",
  formFieldInputPlaceholder__emailAddress: "أدخل بريدك الإلكتروني",
  formFieldInputPlaceholder__password: "أدخل كلمة المرور",
  formFieldInputPlaceholder__signUpPassword: "أنشئ كلمة مرور",
  formFieldInputPlaceholder__firstName: "الاسم الشخصي",
  formFieldInputPlaceholder__lastName: "الاسم العائلي",
  formFieldInput__emailAddress_format: "مثال: name@example.com",
  signIn: {
    start: { titleCombined: "المتابعة إلى {{applicationName}}" },
    password: { title: "أدخل كلمة المرور", actionLink: AR_ANOTHER_METHOD },
    passwordCompromised: { title: "كلمة المرور غير آمنة" },
    passwordUntrusted: { title: "يجب تغيير كلمة المرور" },
    emailCode: { title: "تحقق من بريدك الإلكتروني", resendButton: "لم يصلك الرمز؟ إعادة الإرسال" },
  },
  signUp: {
    start: {
      title: "إنشاء حساب جديد",
      titleCombined: "إنشاء حساب جديد",
      subtitleCombined: "للمتابعة إلى {{applicationName}}",
      actionLink__use_email: "استخدام البريد الإلكتروني",
    },
    emailCode: { resendButton: "لم يصلك الرمز؟ إعادة الإرسال" },
    restrictedAccess: {
      title: "الوصول مقيد",
      subtitle: "إنشاء الحسابات متوقف حاليا. إذا كنت تعتقد أن لك الحق في الوصول، فتواصل معنا.",
      actionText: "لديك حساب بالفعل؟",
      actionLink: "تسجيل الدخول",
    },
  },
  unstable__errors: {
    action_blocked: "تعذر إتمام هذه العملية. حاول لاحقا أو تواصل معنا إذا استمرت المشكلة.",
    external_account_not_found: "الحساب غير موجود. أنشئ حسابا أو سجل الدخول بحساب آخر.",
    form_new_password_matches_current: "يجب أن تختلف كلمة المرور الجديدة عن الحالية.",
    form_password_length_too_short: "كلمة المرور قصيرة جدا. يجب ألا تقل عن 8 أحرف.",
    form_password_matches_identifier:
      "لا يمكن أن تطابق كلمة المرور بريدك الإلكتروني. اختر كلمة مرور أخرى.",
    form_password_untrusted__sign_in:
      "قد تكون كلمة المرور غير آمنة. سجل الدخول بطريقة أخرى، ثم سيطلب منك تغييرها.",
    oauth_access_denied: "لم تسمح بالوصول إلى حسابك.",
    protect_check_execution_failed: AR_CHECK_FAILED,
    protect_check_invalid_script: AR_CHECK_FAILED,
    protect_check_invalid_sdk_url: AR_CHECK_FAILED,
    protect_check_required: "يلزم تحقق إضافي. حاول مرة أخرى أو سجل الدخول بطريقة أخرى.",
    protect_check_script_load_failed: "تعذر تحميل التحقق. تأكد من اتصالك ثم حاول مرة أخرى.",
    protect_check_timed_out: "استغرق التحقق وقتا طويلا. يرجى المحاولة مرة أخرى.",
    protect_check_unsupported_environment: "التحقق لا يعمل هنا. افتح الصفحة في متصفح عادي.",
    signup_rate_limit_exceeded: "محاولات كثيرة. حاول مرة أخرى بعد قليل.",
    something_went_wrong: "حدث خطأ. يرجى المحاولة مرة أخرى.",
    ticket_expired_code: "انتهت صلاحية هذا الرابط. اطلب رابطا جديدا.",
    ticket_invalid_code: "هذا الرابط غير صالح أو سبق استعماله. اطلب رابطا جديدا.",
    too_many_requests: "محاولات كثيرة. حاول مرة أخرى بعد قليل.",
  },
};

/** Each language is its own download (about 90 KB before compression): only the one in use is fetched. */
export async function loadClerkLanguage(locale: Locale): Promise<LocalizationResource> {
  const texts =
    locale === "fr"
      ? merge((await import("@clerk/localizations/fr-FR")).frFR as Texts, FR)
      : locale === "ar"
        ? merge((await import("@clerk/localizations/ar-SA")).arSA as Texts, AR)
        : EN;
  return withBrand(texts, locale === "ar" ? APP_NAME_AR : APP_NAME) as LocalizationResource;
}
