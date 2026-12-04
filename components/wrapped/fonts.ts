import { Archivo_Black, Fraunces, Instrument_Serif, Inter_Tight } from "next/font/google";

// Wrapped-only type system (spec "Type system"). Loaded by /wrapped alone, so
// the rest of the app never downloads these.
export const fraunces = Fraunces({ subsets: ["latin"], axes: ["opsz"], display: "swap", variable: "--wr-serif" });
export const archivo = Archivo_Black({ subsets: ["latin"], weight: "400", display: "swap", variable: "--wr-sans" });
export const instrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], display: "swap", variable: "--wr-script" });
export const interTight = Inter_Tight({ subsets: ["latin"], weight: ["500", "600", "700", "800"], display: "swap", variable: "--wr-ui" });

export const wrappedFontVars = [fraunces.variable, archivo.variable, instrument.variable, interTight.variable].join(" ");

/** Font-family values for CardArt in the DOM. */
export const domCardFonts = {
  serif: "var(--wr-serif)",
  sans: "var(--wr-sans)",
  script: "var(--wr-script)",
  ui: "var(--wr-ui)",
};
