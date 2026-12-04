import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

// shadcn/ui Badge (tema SWD Vid Pro)
const badgeVariants = cva("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide transition-colors", {
  variants: {
    variant: {
      default: "border-brand/40 bg-brand/15 text-brand-2",
      secondary: "border-white/10 bg-white/[.06] text-zinc-300",
      success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
      warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
      danger: "border-red-400/30 bg-red-400/10 text-red-300",
      new: "border-transparent bg-gradient-to-r from-brand to-brand-2 text-white",
    },
  },
  defaultVariants: { variant: "default" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
