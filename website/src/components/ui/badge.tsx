import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "gold" | "outline" | "teal" | "draft" | "destructive";

const styles: Record<Variant, string> = {
  default: "bg-secondary text-secondary-foreground",
  gold: "bg-gold text-ink font-semibold",
  outline: "border border-border text-foreground",
  teal: "bg-teal text-white",
  draft: "border border-gold/70 bg-gold/15 text-[#6b5a22] uppercase tracking-widest",
  destructive: "bg-destructive/10 text-destructive",
};

export function Badge({ className, variant = "default", ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: Variant }) {
  return (
    <span
      className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", styles[variant], className)}
      {...props}
    />
  );
}
