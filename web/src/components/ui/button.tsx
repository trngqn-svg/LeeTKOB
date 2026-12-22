import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn.ts";

const button = cva(
  "inline-flex h-8 items-center justify-center gap-2 rounded-md px-3 whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        accent: "bg-accent font-semibold text-bg enabled:hover:bg-accent/85",
        secondary: "bg-panel-hover enabled:hover:bg-border",
        outline: "border text-muted enabled:hover:text-text",
        ghost:
          "text-muted enabled:hover:bg-panel-hover enabled:hover:text-text",
      },
    },
    defaultVariants: { variant: "secondary" },
  },
);

export function Button({
  className,
  variant,
  asChild = false,
  type = "button",
  ...props
}: ComponentProps<"button"> &
  VariantProps<typeof button> & { asChild?: boolean }) {
  const classes = cn(button({ variant }), className);
  return asChild ? (
    <Slot.Root className={classes} {...props} />
  ) : (
    <button type={type} className={classes} {...props} />
  );
}
