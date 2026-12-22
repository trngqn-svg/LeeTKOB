import type { ComponentProps } from "react";
import { cn } from "../../lib/cn.ts";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-lg border bg-panel", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn("border-b px-4 py-3 font-semibold", className)}
      {...props}
    />
  );
}

export function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <Card className="flex-1 px-4 py-3">
      <div className="text-muted">{label}</div>
      <div className={cn("text-2xl font-bold", className)}>{value}</div>
    </Card>
  );
}
