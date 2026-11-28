import type { SVGProps } from "react";

/**
 * The site's ONE icon set: minimal line icons on a 24px grid, 1.5px stroke,
 * round caps and joins. Every icon on the site (cart, account, arrows,
 * socials, search) comes from here, so nothing mixes styles.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconMenu = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 4v7a3 3 0 0 0 6 0V4M8 4v16M19 20V4c-2.2 1.2-3.5 3.6-3.5 7H19" />
  </Svg>
);
export const IconCalendar = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Svg>
);
export const IconStamp = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.5 12.5c0-2-1.5-2.8-1.5-5a4 4 0 0 1 8 0c0 2.200-1.5 3-1.500 5" />
    <path d="M5 16.500a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V18H5zM5 21h14" />
  </Svg>
);
export const IconPin = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 21s7-6.100 7-11.500a7 7 0 0 0-14 0C5 14.900 12 21 12 21z" />
    <circle cx="12" cy="9.500" r="2.500" />
  </Svg>
);
export const IconHome = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 11.500 12 4l8 7.500V20h-5.500v-5h-5v5H4z" />
  </Svg>
);
export const IconBag = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5.500 8h13l1 12h-15z" />
    <path d="M9 8V6.500a3 3 0 0 1 6 0V8" />
  </Svg>
);
export const IconUser = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8.500" r="3.800" />
    <path d="M4.500 20c1-3.600 4-5.300 7.500-5.300s6.500 1.700 7.500 5.300" />
  </Svg>
);
export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
);
export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const IconChevronLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14.500 5.500 8 12l6.500 6.500" />
  </Svg>
);
export const IconChevronRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9.500 5.500 16 12l-6.500 6.500" />
  </Svg>
);
export const IconArrowUpRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 17 17 7M8.500 7H17v8.500" />
  </Svg>
);
export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12.500 4.500 4.500L19 7.500" />
  </Svg>
);
export const IconPhone = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6.500 3.500h3l1.500 4-2 1.500a11 11 0 0 0 6 6l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2C10.500 18.800 5.200 13.500 4.500 5.700a2 2 0 0 1 2-2.200z" />
  </Svg>
);
export const IconClock = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.500" />
    <path d="M12 7.500V12l3 2" />
  </Svg>
);
export const IconInstagram = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3.500" y="3.500" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17" cy="7" r="0.600" fill="currentColor" />
  </Svg>
);
export const IconArrowRight = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4.5 12h15M13.5 6l6 6-6 6" />
  </Svg>
);
export const IconArrowUp = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 19.5v-15M6 10.5l6-6 6 6" />
  </Svg>
);
export const IconSearch = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Svg>
);
export const IconPointer = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5.5 4l13 7-6 1.5-3 5.8z" />
  </Svg>
);
export const IconCup = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 8h11v5a5.500 5.500 0 0 1-11 0z" />
    <path d="M16 9.500h1.500a2.500 2.500 0 0 1 0 5H15.700M5 20h11" />
  </Svg>
);
/** a plate seen from above, with a fork beside it (the kitchen) */
export const IconPlate = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="13.5" cy="12" r="7" />
    <circle cx="13.5" cy="12" r="4" />
    <path d="M3 4.5v4.5a1.500 1.500 0 0 0 3 0V4.5M4.500 4.5V20" />
  </Svg>
);
/** a wine glass (the bar) */
export const IconGlass = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7.5 3.5h9l-.4 4.300a4.100 4.100 0 0 1-8.200 0z" />
    <path d="M12 12v8M8.500 20.500h7" />
  </Svg>
);
