import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from "next/font/google";

// Atkinson Hyperlegible was designed for low-vision readers; many users here are new readers.
export const bodyFont = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});

export const displayFont = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-display-face",
  display: "swap",
});
