import subset from "@/lib/icons/solar-subset.json";

type IconData = { body: string; width?: number; height?: number };
const ICONS = subset.icons as Record<string, IconData>;

export type SolarIconName = `solar:${string}`;

type IconProps = {
  /** Full Solar name as a string literal, e.g. "solar:wallet-bold". Literals are
   *  what scripts/icons/build-solar-subset.mjs picks up - never build the name. */
  name: SolarIconName;
  className?: string;
  style?: React.CSSProperties;
  /** Accessible label. Omit for decorative icons (the default). */
  label?: string;
};

/**
 * Solar icon, rendered inline from the bundled subset (offline, no fetch, works
 * in server components). Sized by font-size (1em), coloured by currentColor -
 * the kit's `.ic` rules size it inside buttons, rows, chips and tabs.
 */
export function Icon({ name, className, style, label }: IconProps) {
  const data = ICONS[name.slice(6)];
  if (!data) {
    if (process.env.NODE_ENV !== "production") console.warn(`Icon "${name}" is not in the solar subset`);
    return null;
  }
  const w = data.width ?? subset.width;
  const h = data.height ?? subset.height;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${w} ${h}`}
      width="1em"
      height="1em"
      className={className ? `ic ${className}` : "ic"}
      style={style}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: data.body }}
    />
  );
}
