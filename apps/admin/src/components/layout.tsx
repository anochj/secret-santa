import { Gift, Snowflake } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The small cranberry gift tile used as the logo. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-7 place-items-center rounded-[8px] bg-brand text-white",
        className,
      )}
    >
      <Gift className="size-[17px]" aria-hidden="true" />
    </span>
  );
}

const flakes = [
  { right: "9%", top: 18, size: 22 },
  { right: "22%", top: 54, size: 16 },
  { right: "35%", top: 22, size: 14 },
  { right: "4%", top: 66, size: 15 },
  { right: "15%", top: 8, size: 12 },
];

/** The pine cover band: the dashboard's one festive surface (DESIGN.md). */
export function Cover() {
  return (
    <div
      className="relative h-[72px] overflow-hidden bg-cover sm:h-[104px]"
      aria-hidden="true"
    >
      {flakes.map((f) => (
        <Snowflake
          key={`${f.right}-${f.top}`}
          className="absolute text-cover-mark opacity-20"
          style={{ right: f.right, top: f.top, width: f.size, height: f.size }}
          strokeWidth={1.6}
        />
      ))}
    </div>
  );
}

/** Centered page column with the standard gutters and section rhythm. */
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
        "mx-auto flex w-full flex-col gap-8 px-4 pt-5 pb-10 sm:gap-9 sm:px-7 sm:pt-7",
        narrow ? "max-w-[720px]" : "max-w-[980px]",
      )}
    >
      {children}
    </div>
  );
}

/** A headed section: heading, optional count and hint, hairline, content. */
export function Section({
  title,
  count,
  hint,
  children,
  className,
}: {
  title: ReactNode;
  count?: number;
  hint?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-3.5", className)}>
      <div className="flex flex-col gap-1 border-b pb-2.5">
        <h2 className="flex items-baseline gap-2 text-lg leading-snug font-bold">
          {title}
          {count !== undefined && (
            <span className="text-[15px] font-semibold text-subtle tabular-nums">
              {count}
            </span>
          )}
        </h2>
        {hint && <Hint>{hint}</Hint>}
      </div>
      {children}
    </section>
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

/** The soft grey block that holds an "add" form under a list. */
export function Inset({
  children,
  className,
  ...props
}: React.ComponentProps<"form">) {
  return (
    <form
      className={cn("flex flex-col gap-3.5 rounded-lg bg-muted p-4", className)}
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

/** Hairline-separated rows, for exclusions, organizers and wishlists. */
export function List({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col divide-y", className)}>{children}</ul>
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
    <li className={cn("flex items-center gap-3 px-1 py-2.5", className)}>
      {children}
    </li>
  );
}
