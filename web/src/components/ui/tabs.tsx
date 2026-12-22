import { Tabs as Radix } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn.ts";

export const Tabs = Radix.Root;
export const TabsContent = Radix.Content;

export function TabsList({
  className,
  ...props
}: ComponentProps<typeof Radix.List>) {
  return (
    <Radix.List
      className={cn("flex gap-1 border-b px-2 py-1.5", className)}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentProps<typeof Radix.Trigger>) {
  return (
    <Radix.Trigger
      className={cn(
        "rounded-md px-3 py-1 text-muted hover:text-text data-[state=active]:bg-panel-hover data-[state=active]:font-semibold data-[state=active]:text-text",
        className,
      )}
      {...props}
    />
  );
}
