import type { Metadata, Viewport } from "next";
import { Geist, IBM_Plex_Sans_Arabic } from "next/font/google";
import { AppProvider } from "@/context/AppContext";
import { AuthProvider } from "@/components/AuthProvider";
import { SitePreloader } from "@/components/SitePreloader";
import { APP_NAME, APP_TAGLINE_FR, STORAGE_KEY } from "@/lib/config";
import "./globals.css";

const latin = Geist({
  variable: "--font-latin",
  subsets: ["latin"],
});

const arabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600"],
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
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0C0C0D" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Runs before the first paint, so dark mode and Arabic never flash the wrong way.
  const themeInitScript = `try{var g=function(k){return localStorage.getItem(k)},k=${JSON.stringify(
    STORAGE_KEY
  )},d=JSON.parse(g(k+":preferences")||g(k)||"{}")||{},h=document.documentElement,l=g(k+":locale")||d.locale;if(d.theme==="dark")h.classList.add("dark");if(l==="ar"||l==="en"){h.dir=l==="ar"?"rtl":"ltr";h.lang=l;}}catch(e){}`;

  return (
    <html
      lang="fr"
      dir="ltr"
      suppressHydrationWarning
      className={`${latin.variable} ${arabic.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <AppProvider>
          <AuthProvider>
            <SitePreloader />
            {children}
          </AuthProvider>
        </AppProvider>
      </body>
    </html>
  );
}
