
import type { Metadata } from "next";
import { PracticeDirectory } from "./practice-directory";

export const metadata: Metadata = {
  title: "SyndicSahl | Owner practice",
  robots: { index: false, follow: false },
};

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return <PracticeDirectory initialLanguage={lang === "en" || lang === "ar" ? lang : "fr"} />;
}

