import { Allura, Archivo_Black, Cormorant_Garamond, Fraunces, Instrument_Serif, Inter_Tight, Montserrat } from "next/font/google";

// Wrapped-only type system (spec "Type system"). Loaded by /wrapped alone, so
// the rest of the app never downloads these.
export const fraunces = Fraunces({ subsets: ["latin"], axes: ["opsz"], display: "swap", variable: "--wr-serif" });
export const archivo = Archivo_Black({ subsets: ["latin"], weight: "400", display: "swap", variable: "--wr-sans" });
export const instrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap", variable: "--wr-script" });
export const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "600", "700", "800"], display: "swap", variable: "--wr-ui" });

// Share-poster type (Allura script + Montserrat light sans + Cormorant serif).
export const allura = Allura({ subsets: ["latin"], weight: "400", display: "swap", variable: "--wr-poster-script" });
export const montserrat = Montserrat({ subsets: ["latin"], weight: ["300", "400"], display: "swap", variable: "--wr-poster-sans" });
export const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: "500", display: "swap", variable: "--wr-poster-serif" });

export const wrappedFontVars = [
  fraunces.variable, archivo.variable, instrument.variable, interTight.variable,
  allura.variable, montserrat.variable, cormorant.variable,
].join(" ");

/** Font-family values for the share poster (CardArt) in the DOM. */
export const domCardFonts = {
  script: "var(--wr-poster-script)",
  sans: "var(--wr-poster-sans)",
  serif: "var(--wr-poster-serif)",
};
