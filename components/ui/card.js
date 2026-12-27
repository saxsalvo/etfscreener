import { cn } from "../../lib/ui-utils.js";

function Card({ className, ...props }) {
  return <div data-slot="card" className={cn(
    "ui:flex ui:flex-col ui:rounded-xl ui:border ui:border-[var(--border)] ui:bg-[var(--panel)] ui:shadow-sm",
    className,
  )} {...props} />;
}

export { Card };
