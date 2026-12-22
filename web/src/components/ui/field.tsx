import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/cn.ts";

const box =
  "w-full rounded-md border bg-bg px-3 py-1.5 placeholder:text-muted/70 disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(box, "h-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn(box, "min-h-16 resize-y", className)} {...props} />
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(box, "h-8 py-0", className)} {...props} />;
}

/** A label around its control, so a click on the text focuses it. */
export function Field({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}
