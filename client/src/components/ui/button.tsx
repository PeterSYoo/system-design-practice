import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Liquid glass (styles/liquid-glass.css): prominent tinted glass and red-tinted glass. Hover raises
        // the glass's opacity through --dl-glass-look. Outline and secondary sit on glass panels, where nested
        // glass has nothing to blur and turns flat, so they are a faint see-through fill instead.
        default: "dl-glass dl-glass--tinted hover:[--dl-glass-look:0.5]",
        destructive:
          "dl-glass dl-glass--tinted [--dl-glass-tint-color:var(--dl-color-destructive-fill)] focus-visible:ring-destructive/20 hover:[--dl-glass-look:0.5] dark:focus-visible:ring-destructive/40",
        outline: "border border-foreground/12 bg-foreground/[0.04] hover:bg-foreground/[0.09]",
        secondary: "bg-foreground/[0.06] hover:bg-foreground/[0.1]",
        ghost:
          "hover:bg-accent hover:text-accent-foreground dark:hover:bg-accent/50",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        xs: "h-6 gap-1 px-2 py-0 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 py-0 has-[>svg]:px-2.5",
        lg: "h-10 px-6 py-0 has-[>svg]:px-4",
        icon: "size-9 p-0",
        "icon-xs": "size-6 p-0 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 p-0",
        "icon-lg": "size-10 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
