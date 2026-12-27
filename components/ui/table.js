import { cn } from "../../lib/ui-utils.js";

function Table({ className, ...props }) {
  return <table data-slot="table" className={cn("ui:w-full", className)} {...props} />;
}

export { Table };
