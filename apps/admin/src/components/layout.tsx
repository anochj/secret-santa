import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Centered page column. */
export function Page({
  children,
  narrow = false,
}: {
  children: ReactNode;
  narrow?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-9 px-4 pt-6 pb-14 sm:px-10 sm:pt-8",
        narrow ? "max-w-[820px]" : "max-w-[1240px]",
      )}
    >
      {children}
    </div>
  );
}

const snow = [
  { left: "52%", top: 28, size: 6, o: 0.7 },
  { left: "64%", top: 70, size: 4, o: 0.5 },
  { left: "80%", top: 40, size: 5, o: 0.6 },
  { left: "90%", top: 110, size: 3, o: 0.5 },
  { left: "72%", top: 22, size: 3, o: 0.4 },
  { left: "58%", top: 150, size: 4, o: 0.4 },
  { left: "8%", top: 18, size: 3, o: 0.35 },
  { left: "34%", top: 12, size: 4, o: 0.3 },
];

/** The black night-sky card with falling snow and a moon. */
export function Hero({
  children,
  art,
  className,
}: {
  children: ReactNode;
  art?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "relative flex flex-wrap items-end gap-6 overflow-hidden rounded-3xl bg-hero px-6 pt-8 text-hero-foreground sm:px-11 sm:pt-10",
        !art && "pb-8 sm:pb-10",
        className,
      )}
    >
      {snow.map((s) => (
        <span
          key={`${s.left}-${s.top}`}
          aria-hidden="true"
          className="absolute rounded-full bg-white"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            opacity: s.o,
          }}
        />
      ))}
      <span
        aria-hidden="true"
        className="absolute top-8 right-8 size-12 rounded-full bg-[#F5F0DC] shadow-[0_0_40px_rgba(245,240,220,0.35)] sm:right-11 sm:size-16"
      />
      <div
        className={cn(
          "relative flex min-w-0 flex-[1_1_420px] flex-col gap-4",
          art && "pb-8 sm:pb-10",
        )}
      >
        {children}
      </div>
      {art && (
        <div className="relative flex flex-[1_1_420px] justify-center max-sm:hidden">
          {art}
        </div>
      )}
    </section>
  );
}

/** A section heading with an optional count and hint, then its content. */
export function Section({
  title,
  count,
  hint,
  action,
  children,
  className,
}: {
  title: ReactNode;
  count?: number;
  hint?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="flex items-baseline gap-2.5 text-[22px] leading-tight font-bold">
            {title}
            {count !== undefined && (
              <span className="text-sm font-medium text-subtle tabular-nums">
                {count}
              </span>
            )}
          </h2>
          {hint && <Hint>{hint}</Hint>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A bordered card; `strong` gives it the black outline used for "up next". */
export function Card({
  children,
  className,
  strong = false,
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl p-[18px]",
        strong ? "border-[1.5px] border-foreground" : "border",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Hint({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "max-w-[68ch] text-sm text-pretty text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** A small rounded label, e.g. "Calls" or "3 wishes". */
export function Chip({
  children,
  tone = "plain",
}: {
  children: ReactNode;
  tone?: "plain" | "wish" | "empty" | "done" | "next" | "warn" | "bad";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone === "plain" && "bg-secondary text-foreground",
        tone === "wish" && "bg-wish-tint text-wish",
        tone === "empty" && "border border-dashed border-input text-subtle",
        tone === "done" && "bg-success-tint font-semibold text-success",
        tone === "next" && "bg-foreground font-semibold text-background",
        tone === "warn" && "bg-warning-tint font-semibold text-warning",
        tone === "bad" && "bg-wish-tint font-semibold text-destructive",
      )}
    >
      {children}
    </span>
  );
}

/** The soft grey block that holds an "add" form. */
export function Inset({
  children,
  className,
  ...props
}: React.ComponentProps<"form">) {
  return (
    <form
      className={cn(
        "flex flex-col gap-3.5 rounded-2xl bg-muted p-[18px]",
        className,
      )}
      {...props}
    >
      {children}
    </form>
  );
}

/** A responsive grid of labelled fields: three columns, two, then one. */
export function Fields({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-x-4 gap-y-3.5 min-[460px]:grid-cols-2 md:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Hairline-separated rows inside a bordered box. */
export function List({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col divide-y rounded-2xl border", className)}>
      {children}
    </ul>
  );
}

export function ListRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn("flex items-center gap-3 px-4 py-3", className)}>
      {children}
    </li>
  );
}

/** Temporary: the old cover band, until the event and participant pages move to Hero. */
export function Cover() {
  return null;
}
