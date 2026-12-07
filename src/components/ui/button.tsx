import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg" | "icon";
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps["variant"]>, string> = {
  default: "bg-amber-500 text-zinc-950 hover:bg-amber-400 font-semibold",
  outline:
    "border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800 font-medium",
  ghost: "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 font-medium",
  destructive: "bg-red-500 text-white hover:bg-red-400 font-semibold",
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs rounded-xl",
  md: "h-9 px-4 text-xs rounded-xl",
  lg: "h-11 px-5 text-sm rounded-xl",
  icon: "h-8 w-8 rounded-xl",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "md", ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
