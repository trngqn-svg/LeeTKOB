import type { ComponentProps } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { cn } from "../lib/cn.ts";

export { Group as SplitGroup };

/** One pane of a work page: a card that fills its share of the split. */
export function SplitPane({
  className,
  children,
  ...props
}: ComponentProps<typeof Panel>) {
  return (
    <Panel {...props}>
      <div
        className={cn(
          "flex h-full flex-col overflow-hidden rounded-lg border bg-panel",
          className,
        )}
      >
        {children}
      </div>
    </Panel>
  );
}

export function SplitHandle() {
  return (
    <Separator className="shrink-0 rounded aria-[orientation=horizontal]:h-2 aria-[orientation=vertical]:w-2 transition-colors hover:bg-info/40 data-[separator=active]:bg-info/60" />
  );
}
