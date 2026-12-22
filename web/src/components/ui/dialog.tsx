import { Dialog as Radix } from "radix-ui";
import type { ReactNode } from "react";

export const Dialog = Radix.Root;
export const DialogClose = Radix.Close;

export function DialogContent({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Radix.Portal>
      <Radix.Overlay className="fixed inset-0 z-40 bg-bg/80" />
      <Radix.Content className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-1/2 rounded-lg border bg-panel p-5">
        <Radix.Title className="text-base font-semibold">{title}</Radix.Title>
        <Radix.Description className="mt-1 mb-4 text-muted">
          {description}
        </Radix.Description>
        {children}
      </Radix.Content>
    </Radix.Portal>
  );
}
