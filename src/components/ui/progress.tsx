import { cn } from "../../lib/utils";

export function Progress({
  value,
  className,
  indeterminate = false,
}: {
  /** 0..100 */
  value: number;
  className?: string;
  indeterminate?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(pct)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-slate-200", className)}
    >
      <div
        className={cn(
          "h-full rounded-full bg-brand-600 transition-[width] duration-200",
          indeterminate && "w-1/3 animate-pulse",
        )}
        style={indeterminate ? undefined : { width: `${pct}%` }}
      />
    </div>
  );
}
