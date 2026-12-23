import React from "react";

/** One figure with its name above and an optional line below. Use inside <Stats>. */
export function Stat({
  label,
  value,
  hint,
  tone = "",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: "" | "text-bad" | "text-good";
}) {
  return (
    <div className="min-w-0">
      <dt className="stat-label">{label}</dt>
      <dd className={`stat-value ${tone && "!" + tone}`}>{value}</dd>
      {hint && <dd className="mt-1 text-sm text-muted tabular-nums">{hint}</dd>}
    </div>
  );
}

export function Stats({ children, columns }: { children: React.ReactNode; columns: string }) {
  return <dl className={`grid gap-x-6 gap-y-5 border-y border-line py-5 ${columns}`}>{children}</dl>;
}
