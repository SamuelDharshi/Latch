"use client";
import { useState } from "react";
export function AgentTabs({ feed, desk }: { feed: React.ReactNode; desk: React.ReactNode }) {
  const [tab, setTab] = useState<"feed" | "desk">("feed");
  return (
    <>
      <div className="flex gap-1 text-sm" role="tablist">
        {([["feed", "Decisions"], ["desk", "Risk desk"]] as const).map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-lg px-3 py-1.5 font-medium ${tab === k ? "bg-ink text-white" : "text-slate-600"}`}>{t}</button>)}
      </div>
      {tab === "feed" ? feed : desk}
    </>
  );
}
