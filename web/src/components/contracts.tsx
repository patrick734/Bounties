"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Bounty board (escrow)", a.board],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "A bounty's reward is held by the contract from the moment it's posted. Nobody else can move it, including the team.",
    "Only the poster, or a judge they named, can award it, and only to wallets that submitted. Payouts go straight to the hunter.",
    "Every submission is stored on-chain with its time. A poster can take a bounty down early only while nobody has submitted.",
    "After the deadline the poster can take back what wasn't awarded. Each poster's record (posted, paid out, taken back after people submitted) is public.",
    "Tokens that take a fee on transfer are refused, so hunters get exactly what's awarded.",
    "The team can change the flat fee per new bounty (capped at 1 HYPE) and nothing else. Submitting and awarding are free.",
  ];
  return (
    <Section id="contracts" index="04" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
