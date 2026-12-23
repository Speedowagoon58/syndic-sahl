"use client";

import { useEffect } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { useApp } from "@/context/AppContext";

interface ReceiptLightboxProps {
  imageUrl: string | null;
  caption?: string;
  onClose: () => void;
}

export function ReceiptLightbox({
  imageUrl,
  caption,
  onClose,
}: ReceiptLightboxProps) {
  const { t } = useApp();

  useEffect(() => {
    if (!imageUrl) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [imageUrl, onClose]);

  if (!imageUrl) return null;

  return (
    <div
      className="ss-animate-backdrop dialog-back"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="dialog ss-animate-modal max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 py-3 ps-5 pe-3">
          <p className="section-title truncate">
            {caption || t.expenses.viewPhoto}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="btn btn-icon btn-ghost"
          >
            <X />
          </button>
        </div>
        <div className="flex max-h-[78vh] items-center justify-center overflow-auto p-4 pt-0">
          <Image
            src={imageUrl}
            alt={caption || "Receipt"}
            width={720}
            height={520}
            unoptimized
            className="h-auto max-h-[72vh] w-auto rounded-xl object-contain"
          />
        </div>
      </div>
    </div>
  );
}
