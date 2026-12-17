import type { Locale } from "./types";

/** Copy for joining a building with the syndic's code or link. Mirrored in the mobile app. */
export const joinCopy: Record<
  Locale,
  {
    back: string;
    done: string;
    enterCodeTitle: string;
    enterCodeHint: string;
    codePlaceholder: string;
    continueBtn: string;
    invalidCode: string;
    pageTitle: string;
    pickApartment: string;
    apartmentUnknown: string;
    yourName: string;
    requestBtn: string;
    sending: string;
    signInFirst: string;
    pendingTitle: string;
    pendingBody: (building: string) => string;
    alreadyMember: string;
    openBuilding: string;
    notFoundTitle: string;
    notFoundBody: string;
    pendingListTitle: string;
    adminCardTitle: string;
    adminCardBody: string;
    codeLabel: string;
    linkLabel: string;
    copy: string;
    copied: string;
    shareWhatsApp: string;
    newCode: string;
    newCodeConfirm: string;
    requestsTitle: string;
    noRequests: string;
    approve: string;
    decline: string;
    declineConfirm: string;
    unitNotChosen: string;
    shareMessage: (building: string, code: string, link: string) => string;
  }
> = {
  en: {
    back: "Back",
    done: "Done",
    enterCodeTitle: "Have a building code?",
    enterCodeHint: "Your syndic can give you an 8-character code, or a link to open.",
    codePlaceholder: "ABCD-2345",
    continueBtn: "Continue",
    invalidCode: "That code doesn't look right. Codes have 8 letters and numbers.",
    pageTitle: "Join your building",
    pickApartment: "Your apartment",
    apartmentUnknown: "I'm not sure",
    yourName: "Your name",
    requestBtn: "Ask to join",
    sending: "Sending…",
    signInFirst: "Sign in or create an account to ask to join.",
    pendingTitle: "Request sent",
    pendingBody: (b) => `The syndic of ${b} will approve your request. You'll see your dues here as soon as they do.`,
    alreadyMember: "You already have access to this building.",
    openBuilding: "Open my building",
    notFoundTitle: "Code not found",
    notFoundBody: "Check the code with your syndic. They may have replaced it with a new one.",
    pendingListTitle: "Waiting for approval",
    adminCardTitle: "Residents join with a code",
    adminCardBody: "Post this code or link in your building's WhatsApp group. Each resident signs up, picks their apartment, and you approve them below.",
    codeLabel: "Building code",
    linkLabel: "Join link",
    copy: "Copy",
    copied: "Copied",
    shareWhatsApp: "Send to the WhatsApp group",
    newCode: "New code",
    newCodeConfirm: "Replace the code? The old code and link will stop working. People already approved keep their access.",
    requestsTitle: "Join requests",
    noRequests: "No requests waiting.",
    approve: "Approve",
    decline: "Decline",
    declineConfirm: "Decline this join request?",
    unitNotChosen: "Apartment not chosen",
    shareMessage: (b, c, l) => `Hello neighbours! ${b} now uses SyndicSahl to track dues and expenses. Join here: ${l}\nOr enter the building code ${c} after signing up.`,
  },
  fr: {
    back: "Retour",
    done: "Terminé",
    enterCodeTitle: "Vous avez un code d'immeuble ?",
    enterCodeHint: "Votre syndic peut vous donner un code de 8 caractères, ou un lien à ouvrir.",
    codePlaceholder: "ABCD-2345",
    continueBtn: "Continuer",
    invalidCode: "Ce code ne semble pas correct. Il contient 8 lettres et chiffres.",
    pageTitle: "Rejoindre votre immeuble",
    pickApartment: "Votre appartement",
    apartmentUnknown: "Je ne sais pas",
    yourName: "Votre nom",
    requestBtn: "Demander à rejoindre",
    sending: "Envoi…",
    signInFirst: "Connectez-vous ou créez un compte pour demander à rejoindre.",
    pendingTitle: "Demande envoyée",
    pendingBody: (b) => `Le syndic de ${b} va valider votre demande. Vos cotisations apparaîtront ici dès sa validation.`,
    alreadyMember: "Vous avez déjà accès à cet immeuble.",
    openBuilding: "Ouvrir mon immeuble",
    notFoundTitle: "Code introuvable",
    notFoundBody: "Vérifiez le code auprès de votre syndic. Il l'a peut-être remplacé.",
    pendingListTitle: "En attente de validation",
    adminCardTitle: "Les résidents rejoignent avec un code",
    adminCardBody: "Publiez ce code ou ce lien dans le groupe WhatsApp de l'immeuble. Chaque résident s'inscrit, choisit son appartement, et vous le validez ci-dessous.",
    codeLabel: "Code de l'immeuble",
    linkLabel: "Lien d'adhésion",
    copy: "Copier",
    copied: "Copié",
    shareWhatsApp: "Envoyer au groupe WhatsApp",
    newCode: "Nouveau code",
    newCodeConfirm: "Remplacer le code ? L'ancien code et l'ancien lien ne fonctionneront plus. Les personnes déjà validées gardent leur accès.",
    requestsTitle: "Demandes d'adhésion",
    noRequests: "Aucune demande en attente.",
    approve: "Valider",
    decline: "Refuser",
    declineConfirm: "Refuser cette demande ?",
    unitNotChosen: "Appartement non choisi",
    shareMessage: (b, c, l) => `Bonjour les voisins ! ${b} utilise maintenant SyndicSahl pour suivre les cotisations et les dépenses. Rejoignez ici : ${l}\nOu saisissez le code de l'immeuble ${c} après inscription.`,
  },
  ar: {
    back: "رجوع",
    done: "تم",
    enterCodeTitle: "لديك رمز العمارة؟",
    enterCodeHint: "يمكن للسانديك أن يعطيك رمزًا من 8 خانات، أو رابطًا تفتحه.",
    codePlaceholder: "ABCD-2345",
    continueBtn: "متابعة",
    invalidCode: "يبدو أن الرمز غير صحيح. الرمز يتكون من 8 حروف وأرقام.",
    pageTitle: "انضم إلى عمارتك",
    pickApartment: "شقتك",
    apartmentUnknown: "لست متأكدًا",
    yourName: "اسمك",
    requestBtn: "طلب الانضمام",
    sending: "جارٍ الإرسال…",
    signInFirst: "سجّل الدخول أو أنشئ حسابًا لطلب الانضمام.",
    pendingTitle: "تم إرسال الطلب",
    pendingBody: (b) => `سيوافق سانديك ${b} على طلبك. ستظهر مستحقاتك هنا فور الموافقة.`,
    alreadyMember: "لديك بالفعل صلاحية الوصول إلى هذه العمارة.",
    openBuilding: "فتح عمارتي",
    notFoundTitle: "الرمز غير موجود",
    notFoundBody: "تحقق من الرمز مع السانديك. ربما استبدله برمز جديد.",
    pendingListTitle: "في انتظار الموافقة",
    adminCardTitle: "ينضم السكان برمز",
    adminCardBody: "انشر هذا الرمز أو الرابط في مجموعة واتساب العمارة. يسجل كل ساكن ويختار شقته، ثم توافق عليه أدناه.",
    codeLabel: "رمز العمارة",
    linkLabel: "رابط الانضمام",
    copy: "نسخ",
    copied: "تم النسخ",
    shareWhatsApp: "إرسال إلى مجموعة واتساب",
    newCode: "رمز جديد",
    newCodeConfirm: "استبدال الرمز؟ سيتوقف الرمز والرابط القديمان عن العمل. من تمت الموافقة عليهم يحتفظون بصلاحيتهم.",
    requestsTitle: "طلبات الانضمام",
    noRequests: "لا توجد طلبات في الانتظار.",
    approve: "موافقة",
    decline: "رفض",
    declineConfirm: "رفض طلب الانضمام هذا؟",
    unitNotChosen: "لم يتم اختيار الشقة",
    shareMessage: (b, c, l) => `مرحبًا بالجيران! تستخدم ${b} الآن SyndicSahl لتتبع المستحقات والمصاريف. انضموا من هنا: ${l}\nأو أدخلوا رمز العمارة ${c} بعد التسجيل.`,
  },
};
