import type { CSSProperties } from "react";

// The luuper mark: a glossy white sphere with a soft upper-left highlight and
// two black rounded oval eyes, no mouth. Only the eyes change between
// expressions; the sphere and material stay identical everywhere a luuper is
// shown (dashboard, creation flow, marketing).
export type LuuperExpression =
  // calm, neutral base state, eyes tilted slightly inward
  | "base"
  // narrower, closer together: repay / liquidation-guard luupers
  | "focused"
  // wider, farther apart: swap luupers
  | "alert"
  // upward tilted: yield-rotate luupers
  | "curious"
  // half-closed thin ellipses: a luuper with no active trigger, waiting
  | "idle";

interface Eye {
  /** horizontal gap of each eye's centre from the midline */
  gap: number;
  /** vertical centre of the eyes */
  cy: number;
  rx: number;
  ry: number;
  /** inward tilt in degrees; the left eye rotates +tilt, the right -tilt */
  tilt: number;
}

// The eyes sit just below the sphere's vertical centre (cy 50), tops angled
// inward, matching the base concept art. Keeping them near centre is what
// stops the face reading as upside-down.
const EYES: Record<LuuperExpression, Eye> = {
  base: { gap: 8, cy: 50, rx: 3.9, ry: 8.6, tilt: 14 },
  focused: { gap: 6.5, cy: 49, rx: 3.1, ry: 8.2, tilt: 20 },
  alert: { gap: 11, cy: 49, rx: 5.1, ry: 9.6, tilt: 6 },
  curious: { gap: 8.5, cy: 45, rx: 4, ry: 8, tilt: 15 },
  idle: { gap: 8, cy: 51, rx: 4.6, ry: 1.9, tilt: 9 },
};

export function Luuper({
  expression = "base",
  size = 32,
  className,
  style,
  title,
}: {
  expression?: LuuperExpression;
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}) {
  const eye = EYES[expression];
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      style={style}
      role={title ? "img" : "presentation"}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <radialGradient id="luuper-body" cx="36%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#f4f4f5" />
          <stop offset="100%" stopColor="#d6d6da" />
        </radialGradient>
        <radialGradient id="luuper-shine" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="50" cy="50" r="38" fill="url(#luuper-body)" />
      <ellipse cx="37" cy="33" rx="16" ry="11" fill="url(#luuper-shine)" />

      <g fill="#0a0a0a">
        <ellipse
          cx={50 - eye.gap}
          cy={eye.cy}
          rx={eye.rx}
          ry={eye.ry}
          transform={`rotate(${eye.tilt} ${50 - eye.gap} ${eye.cy})`}
        />
        <ellipse
          cx={50 + eye.gap}
          cy={eye.cy}
          rx={eye.rx}
          ry={eye.ry}
          transform={`rotate(${-eye.tilt} ${50 + eye.gap} ${eye.cy})`}
        />
      </g>
    </svg>
  );
}

// Which expression a deployed agent renders as, per the rebrand spec:
// repay / liquidation guard maps to focused, swap to alert, yield rotate to
// curious, and anything without an active trigger waiting to idle.
export function luuperExpressionFor(input: {
  status: "active" | "paused" | "revoked";
  actionType: string;
}): LuuperExpression {
  if (input.status !== "active") return "idle";
  switch (input.actionType) {
    case "repay":
      return "focused";
    case "swap":
      return "alert";
    case "rotate_yield":
      return "curious";
    default:
      return "base";
  }
}
