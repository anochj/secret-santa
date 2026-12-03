import type { ReactNode } from "react";
import type { CharacterName } from "@/characters";

/** Flat badge drawings of the cast, each on its own tinted circle. */
const art: Record<CharacterName, ReactNode> = {
  santa: (
    <>
      <circle cx="20" cy="20" r="20" fill="#FDECEC" />
      <circle cx="20" cy="23" r="9" fill="#F5CBA7" />
      <path
        d="M11 25c0 6 4 10 9 10s9-4 9-10c-3 2-6 2-9 2s-6 0-9-2z"
        fill="#fff"
        stroke="#E5E7EB"
        strokeWidth=".8"
      />
      <path d="M10 19c2-8 8-12 15-10l5 9z" fill="#DC2626" />
      <rect x="9" y="17.5" width="20" height="4" rx="2" fill="#fff" />
      <circle cx="31" cy="18" r="2.6" fill="#fff" />
      <circle cx="17" cy="23.5" r="1" fill="#111" />
      <circle cx="23" cy="23.5" r="1" fill="#111" />
      <circle cx="20" cy="26" r="1.4" fill="#E11D48" />
    </>
  ),
  elf: (
    <>
      <circle cx="20" cy="20" r="20" fill="#E8F5EC" />
      <path d="M8 22l4-3v6zM32 22l-4-3v6z" fill="#F5CBA7" />
      <circle cx="20" cy="24" r="8.5" fill="#F5CBA7" />
      <path d="M11 20L22 4l7 16z" fill="#16A34A" />
      <rect x="10" y="18.5" width="20" height="3.5" rx="1.75" fill="#DC2626" />
      <circle cx="22" cy="4" r="2" fill="#FACC15" />
      <circle cx="17" cy="24.5" r="1" fill="#111" />
      <circle cx="23" cy="24.5" r="1" fill="#111" />
      <path
        d="M17.5 28q2.5 2 5 0"
        stroke="#111"
        strokeWidth="1.1"
        fill="none"
        strokeLinecap="round"
      />
    </>
  ),
  reindeer: (
    <>
      <circle cx="20" cy="20" r="20" fill="#F3ECE4" />
      <path
        d="M13 14l-4-7M11 10H7M27 14l4-7M29 10h4"
        stroke="#7C4A1E"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <ellipse cx="11.5" cy="18" rx="3" ry="2" fill="#A16207" />
      <ellipse cx="28.5" cy="18" rx="3" ry="2" fill="#A16207" />
      <ellipse cx="20" cy="23" rx="8" ry="10" fill="#A16207" />
      <ellipse cx="20" cy="29" rx="5" ry="4" fill="#E7C9A0" />
      <circle cx="20" cy="27.5" r="2" fill="#3F2A14" />
      <circle cx="17" cy="21" r="1" fill="#111" />
      <circle cx="23" cy="21" r="1" fill="#111" />
    </>
  ),
  snowman: (
    <>
      <circle cx="20" cy="20" r="20" fill="#EAF2FB" />
      <circle cx="20" cy="24" r="9" fill="#fff" stroke="#CBD5E1" />
      <rect x="13" y="8" width="14" height="9" rx="1" fill="#111" />
      <rect x="10" y="16" width="20" height="2.5" rx="1.2" fill="#111" />
      <path d="M20 25l7 1.5-7 1z" fill="#F97316" />
      <circle cx="17" cy="22.5" r="1" fill="#111" />
      <circle cx="23" cy="22.5" r="1" fill="#111" />
      <path d="M12 31h16v3H12z" fill="#DC2626" />
    </>
  ),
  gingerbread: (
    <>
      <circle cx="20" cy="20" r="20" fill="#FBF0E6" />
      <circle cx="20" cy="21" r="10" fill="#B45309" />
      <path
        d="M15 25q5 4 10 0"
        stroke="#fff"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="16.5" cy="19" r="1.4" fill="#fff" />
      <circle cx="23.5" cy="19" r="1.4" fill="#fff" />
      <path
        d="M12 14q8-5 16 0"
        stroke="#fff"
        strokeWidth="1.4"
        fill="none"
        strokeDasharray="2 2"
      />
      <circle cx="13.5" cy="23" r="1.2" fill="#F472B6" />
      <circle cx="26.5" cy="23" r="1.2" fill="#F472B6" />
    </>
  ),
  penguin: (
    <>
      <circle cx="20" cy="20" r="20" fill="#EEF2FF" />
      <ellipse cx="20" cy="23" rx="10" ry="11" fill="#111827" />
      <ellipse cx="20" cy="25" rx="6.5" ry="7.5" fill="#fff" />
      <path d="M11 15q9-9 18 0z" fill="#2563EB" />
      <rect x="10.5" y="13.5" width="19" height="3" rx="1.5" fill="#fff" />
      <circle cx="17.5" cy="22" r="1" fill="#111" />
      <circle cx="22.5" cy="22" r="1" fill="#111" />
      <path d="M18.5 25h3l-1.5 2z" fill="#F59E0B" />
    </>
  ),
};

/** One of the Christmas characters, decorative (the name sits beside it). */
export function Character({
  name,
  size = 40,
  className,
}: {
  name: CharacterName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      {art[name]}
    </svg>
  );
}

/** A wrapped present, for the hero and empty states. */
export function Present({ size = 56 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ flex: "none" }}
    >
      <rect x="6" y="14" width="28" height="22" rx="2" fill="#DC2626" />
      <rect x="4" y="10" width="32" height="7" rx="2" fill="#B91C1C" />
      <rect x="18" y="10" width="4" height="26" fill="#FACC15" />
      <path
        d="M20 10c-3-6-10-6-9-1 1 3 6 2 9 1zM20 10c3-6 10-6 9-1-1 3-6 2-9 1z"
        fill="#FACC15"
      />
    </svg>
  );
}

/** The cast lined up on a snowbank, for heroes. */
export function CastLineup() {
  return (
    <div
      className="relative flex items-end justify-center pb-0"
      aria-hidden="true"
    >
      <Character
        name="reindeer"
        size={96}
        className="relative z-0 mb-2.5 -mr-3.5"
      />
      <Character name="santa" size={132} className="relative z-20" />
      <Character name="elf" size={104} className="relative z-10 mb-1.5 -ml-4" />
      <Character name="snowman" size={84} className="mb-3 -ml-2.5" />
      <span className="ml-1.5">
        <Present />
      </span>
      <span className="absolute -right-11 bottom-0 -left-11 h-[22px] rounded-t-[50%] bg-[#f4f4f4]" />
    </div>
  );
}
