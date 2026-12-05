/* eslint-disable @next/next/no-img-element */
const marks = [
  ["Hedera", "/logos/hedera.svg", "https://hedera.com"],
  ["ENS", "/logos/ens.svg", "https://ens.domains"],
  ["Chainlink", "/logos/chainlink.svg", "https://chain.link"],
  ["SaucerSwap", "/logos/saucerswap.jpg", "https://saucerswap.finance"],
  ["USDC", "/logos/usdc.svg", "https://www.circle.com/usdc"],
  ["Sepolia", "/logos/ethereum.svg", "https://ethereum.org"],
] as const;

export function Sponsors() {
  return (
    <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
      {marks.map(([name, src, href]) => (
        <li key={name}><a href={href} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-slate-700 transition hover:-translate-y-0.5"><img src={src} alt="" className="h-7 w-7 rounded-md object-contain" />{name}</a></li>
      ))}
    </ul>
  );
}
