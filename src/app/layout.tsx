import type { Metadata, Viewport } from "next";
import { Cairo, Plus_Jakarta_Sans } from "next/font/google";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/components/AuthProvider";
import { SitePreloader } from "@/components/SitePreloader";
import { APP_NAME, APP_TAGLINE_FR, STORAGE_KEY } from "@/lib/config";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700"],
});

const APP_BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
  "https://syndic-sahl-one.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(APP_BASE_URL),
  title: `${APP_NAME} — ${APP_TAGLINE_FR}`,
  description:
    "Application simple et transparente de gestion de syndic de copropriété au Maroc : suivi des cotisations, reçus PDF WhatsApp, photos des factures et portail résidents sans application.",
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
  openGraph: {
    type: "website",
    locale: "fr_MA",
    alternateLocale: ["ar_MA"],
    siteName: APP_NAME,
    title: `${APP_NAME} — ${APP_TAGLINE_FR}`,
    description:
      "Gestion transparente de copropriété au Maroc (Loi 18-00) : suivi des cotisations, quittances PDF WhatsApp, justificatifs de dépenses et portail résidents.",
  },
  twitter: {
    card: "summary",
    title: `${APP_NAME} — ${APP_TAGLINE_FR}`,
    description:
      "Gestion transparente de copropriété au Maroc (Loi 18-00) : cotisations, reçus PDF WhatsApp et portail résidents.",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F6F4" },
    { media: "(prefers-color-scheme: dark)", color: "#09090B" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const themeInitScript = `try{var r=localStorage.getItem(${JSON.stringify(
    STORAGE_KEY
  )});if(r){var d=JSON.parse(r);var h=document.documentElement;if(d&&d.theme==="dark"){h.classList.add("dark");}}var h=document.documentElement;var l=localStorage.getItem(${JSON.stringify(STORAGE_KEY + ":locale")});l=l||(d&&d.locale);if(l==="ar"||l==="en"){h.dir=l==="ar"?"rtl":"ltr";h.lang=l;}}catch(e){}`;

  return (
    <html
      lang="fr"
      dir="ltr"
      suppressHydrationWarning
      className={`${jakarta.variable} ${cairo.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full bg-[#F6F6F4] text-zinc-950 dark:bg-[#09090B] dark:text-zinc-100 flex flex-col transition-colors">
        <AuthProvider>
          <AppProvider>
            <SitePreloader />
            {children}
          </AppProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
