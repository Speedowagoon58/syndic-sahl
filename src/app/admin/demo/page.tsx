import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PracticeDirectory } from "./practice-directory";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "SyndicSahl | Essai sans données réelles",
  robots: { index: false, follow: false },
};

export default function PracticePage() {
  if (process.env.VERCEL_ENV !== "preview" && process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <PracticeDirectory />;
}
