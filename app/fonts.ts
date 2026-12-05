import { Bricolage_Grotesque, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import { GeistPixelSquare } from "geist/font/pixel";

export const hero = GeistPixelSquare;
export const title = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-title" });
export const sub = Space_Grotesk({ subsets: ["latin"], variable: "--f-sub" });
export const num = JetBrains_Mono({ subsets: ["latin"], variable: "--f-num" });
export const fontVars = `${hero.variable} ${title.variable} ${sub.variable} ${num.variable}`;
