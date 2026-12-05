"use client";
import { useEffect } from "react";
/** Fallback face, added after first paint so it never blocks rendering. */
export function Pretendard() {
  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";
    document.head.appendChild(l);
  }, []);
  return null;
}
