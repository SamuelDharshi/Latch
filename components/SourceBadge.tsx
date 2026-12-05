export function SourceBadge({ source, evidenceHref }: { source: "pyth" | "attested" | "chainlink"; evidenceHref?: string }) {
  return source !== "attested" ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">{source === "chainlink" ? "Chainlink" : "Pyth"} oracle, settles on-chain</span>
  ) : (
    <a href={evidenceHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 hover:underline">Signed by our agent (trusted operator): evidence</a>
  );
}
