import { Figtree, JetBrains_Mono } from "next/font/google";

export const ui = Figtree({ subsets: ["latin"], variable: "--f-ui", display: "swap" });
export const num = JetBrains_Mono({ subsets: ["latin"], variable: "--f-num", display: "swap" });
export const fontVars = `${ui.variable} ${num.variable}`;
