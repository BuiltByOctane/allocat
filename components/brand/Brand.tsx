import * as mark from "./svg-mark";
import * as wordmark from "./svg-wordmark";
import * as lockup from "./svg-lockup";

type BrandProps = {
  className?: string;
  /** Accessible name. Pass `""` when the logo sits next to visible "AlloCat" text. */
  title?: string;
  style?: React.CSSProperties;
};

function BrandSvg({ viewBox, inner, className, title = "AlloCat", style }: BrandProps & { viewBox: string; inner: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={viewBox}
      fill="currentColor"
      className={className}
      style={style}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      // Static, trusted markup generated from public/brand/*.svg.
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}

/** The curled cat mark. Colour follows `currentColor`. */
export function BrandMark(props: BrandProps) {
  return <BrandSvg viewBox={mark.VIEWBOX} inner={mark.INNER} {...props} />;
}

/** "allocat." wordmark with the tagline. */
export function BrandWordmark(props: BrandProps) {
  return <BrandSvg viewBox={wordmark.VIEWBOX} inner={wordmark.INNER} {...props} />;
}

/** Mark + wordmark + tagline, horizontal. */
export function BrandLockup(props: BrandProps) {
  return <BrandSvg viewBox={lockup.VIEWBOX} inner={lockup.INNER} {...props} />;
}
