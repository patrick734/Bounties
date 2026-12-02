"use client";

import { useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { board, useBounties, useMeta } from "@/lib/bounties";
import { useNow } from "@/lib/hooks";
import { BountyRow } from "./bounty-row";
import { Section } from "./ui";

/** Bounties you posted, and bounties you submitted work to. */
export function Mine() {
  const { address } = useAccount();
  const now = useNow();
  const [tab, setTab] = useState<"posted" | "submitted">("posted");
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 15_000 };
  const posted = useReadContract({ ...board, functionName: "bountiesBy", args: [address!], query: q }).data as bigint[] | undefined;
  const submitted = useReadContract({ ...board, functionName: "bountiesSubmittedTo", args: [address!], query: q }).data as bigint[] | undefined;
  const ids = [...((tab === "posted" ? posted : submitted) ?? [])].reverse();
  const { bounties, isLoading } = useBounties(ids);
  const meta = useMeta(bounties.map((b) => b.token));
  const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;
  return (
    <Section
      id="mine"
      index="03"
      title="My bounties"
      right={
        <span className="flex gap-1.5">
          <button onClick={() => setTab("posted")} className={chip(tab === "posted")}>
            Posted{posted ? ` · ${posted.length}` : ""}
          </button>
          <button onClick={() => setTab("submitted")} className={chip(tab === "submitted")}>
            Submitted to{submitted ? ` · ${submitted.length}` : ""}
          </button>
        </span>
      }
    >
      {!IS_LIVE ? (
        <p className="text-sm text-muted">Your bounties show here once the board is live.</p>
      ) : !address ? (
        <p className="text-sm text-muted">Connect your wallet to see bounties you posted or worked on.</p>
      ) : isLoading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !bounties.length ? (
        <p className="text-sm text-muted">{tab === "posted" ? "You haven't posted a bounty yet." : "You haven't submitted to a bounty yet."}</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {bounties.map((b) => (
            <BountyRow key={String(b.id)} b={b} meta={meta} now={now} me={address} />
          ))}
        </div>
      )}
    </Section>
  );
}
