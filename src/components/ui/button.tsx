"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps } from "react"

import { GlassButton, type GlassButtonSize } from "@/components/liquid-glass"
import { cn } from "@/lib/utils"

// UC-36 (ADR-13): screens keep importing this Button; it draws Liquid Glass.
//   default      → tinted glass in the primary colour (navy / light blue in dark)
//   destructive  → tinted glass in red (hard deletes only, STYLE-GUIDE §5)
//   outline, secondary → iOS gray capsule (not glass, see buttonVariants)
//   ghost, link  → iOS plain buttons: tint-coloured text
// The kit's rows are 40px or 48px tall, so our 44px touch target (`h-11`)
// becomes the kit's `lg` (48px) and a plain button its `md` (40px).

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all cursor-pointer outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "",
        // iOS 26 gray button: a filled grey capsule with tint-coloured text.
        // Not glass: clear glass inside a sheet would bend the page behind the
        // sheet instead of the sheet itself.
        outline: "rounded-full bg-secondary text-primary font-semibold hover:bg-secondary/80 active:opacity-70",
        secondary: "rounded-full bg-secondary text-primary font-semibold hover:bg-secondary/80 active:opacity-70",
        destructive: "",
        // iOS plain button: tint-coloured text, a soft fill only when pressed.
        ghost:
          "rounded-full text-primary hover:bg-[var(--ios-fill)] active:bg-[var(--ios-fill)] aria-expanded:bg-[var(--ios-fill)]",
        link: "text-primary underline-offset-4 hover:underline cursor-pointer",
      },
      size: {
        default: "h-10 gap-1.5 px-4 text-[14px]",
        xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-2.5 text-[0.8rem] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 px-4 text-[15px]",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonProps = ButtonPrimitive.Props & VariantProps<typeof buttonVariants>
type Size = NonNullable<ButtonProps["size"]>

const GLASS_SIZE: Record<Size, GlassButtonSize> = {
  default: "md",
  xs: "sm",
  sm: "sm",
  lg: "lg",
  icon: "md",
  "icon-xs": "sm",
  "icon-sm": "sm",
  "icon-lg": "lg",
}

// Square icon-only glass: the kit's height, the same width, no side padding.
const ICON_WIDTH: Partial<Record<GlassButtonSize, string>> = {
  sm: "w-8 !px-0",
  md: "w-10 !px-0",
  lg: "w-12 !px-0",
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonProps) {
  const ownBg = typeof className === "string" && /(^|\s)bg-/.test(className)
  if (variant === "ghost" || variant === "link" || ((variant === "outline" || variant === "secondary") && !ownBg)) {
    return (
      <ButtonPrimitive
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    )
  }

  // `h-11` (44px touch target) maps to the 48px glass row; the class itself is
  // dropped so it never fights the kit's own height.
  const own = typeof className === "string" ? className : ""
  const touch = /(^|\s)h-11(\s|$)/.test(own)
  const rest = own.replace(/(^|\s)h-11(?=\s|$)/g, " ").trim()
  const resolved = size ?? "default"
  const glassSize = touch ? "lg" : GLASS_SIZE[resolved]
  const iconOnly = resolved.startsWith("icon")

  // A button that brings its own background (Google sign-in, the PWA banner)
  // is tinted glass in that colour.
  const ownBackground = /(^|\s)bg-/.test(rest)
  const tinted = variant === "default" || variant === "destructive" || ownBackground
  const colour = ownBackground
    ? ""
    : variant === "default"
      ? "bg-primary text-primary-foreground"
      : variant === "destructive"
        ? "bg-destructive text-destructive-foreground"
        : ""

  return (
    <GlassButton
      data-slot="button"
      material={tinted ? "tinted" : "clear"}
      size={glassSize}
      className={cn(colour, iconOnly && ICON_WIDTH[glassSize], rest)}
      {...(props as Omit<ComponentProps<typeof GlassButton>, "className" | "size" | "material">)}
    />
  )
}

export { Button, buttonVariants }
