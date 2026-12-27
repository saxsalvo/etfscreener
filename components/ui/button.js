import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
import { cn } from "../../lib/ui-utils.js";

const buttonVariants = cva(
  "ui:inline-flex ui:items-center ui:justify-center ui:rounded-md ui:border ui:font-medium ui:transition-colors ui:focus-visible:outline-2 ui:focus-visible:outline-offset-2 ui:focus-visible:outline-sky-400 ui:disabled:cursor-not-allowed ui:disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "ui:border-transparent ui:bg-sky-400 ui:text-slate-950 ui:hover:bg-sky-300",
        outline: "ui:border-[var(--border)] ui:bg-[var(--panel)] ui:text-[var(--text)] ui:hover:bg-[var(--panel-2)]",
      },
      size: {
        default: "ui:min-h-10 ui:px-4 ui:py-2",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({ className, variant, size, ...props }) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button };
