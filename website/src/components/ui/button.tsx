import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** shadcn/ui-style button (CVA-free minimal variant of the standard recipe). */
const variants = {
  default: "bg-ink text-white hover:bg-ink/90 shadow",
  gold: "bg-gold text-ink hover:bg-gold/90 shadow font-semibold",
  outline: "border border-input bg-card hover:bg-secondary text-foreground",
  ghost: "hover:bg-secondary text-foreground",
  link: "text-[#2E6157] underline-offset-4 hover:underline",
  destructive: "bg-destructive text-white hover:bg-destructive/90",
} as const;

const sizes = {
  default: "h-10 px-4 py-2 text-sm",
  sm: "h-8 rounded-md px-3 text-xs",
  lg: "h-12 rounded-lg px-7 text-base",
  icon: "h-9 w-9",
} as const;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

export function buttonClasses(variant: keyof typeof variants = "default", size: keyof typeof sizes = "default") {
  return cn(
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonClasses(variant, size), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
