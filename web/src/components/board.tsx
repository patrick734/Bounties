"use client";

import { useState } from "react";
import { useAccount, useReadContract } from "wagmi";
import { IS_LIVE, SITE } from "@/config/site";
import { board, lastIds, status, useBounties, useMeta } from "@/lib/bounties";
import { useNow } from "@/lib/hooks";
import { BountyRow } from "./bounty-row";
import { Section } from "./ui";

/** The latest bounties: open ones first, or everything. */
export function Board() {
  const { address } = useAccount();
  const now = useNow();
  const [all, setAll] = useState(false);
  const count = useReadContract({ ...board, functionName: "bountyCount", query: { enabled: IS_LIVE, refetchInterval: 15_000 } }).data as bigint | undefined;
  const { bounties, isLoading } = useBounties(lastIds(count, SITE.boardSize));
  const meta = useMeta(bounties.map((b) => b.token));
  const open = bounties.filter((b) => status(b, now) === "open");
  const shown = all ? bounties : open;
  const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;
  return (
    <Section
      id="board"
      index="02"
      title="Bounties"
      right={
        <span className="flex gap-1.5">
          <button onClick={() => setAll(false)} className={chip(!all)}>
            Open · {open.length}
          </button>
          <button onClick={() => setAll(true)} className={chip(all)}>
            All recent
          </button>
        </span>
      }
    >
      {!IS_LIVE ? (
        <p className="text-sm text-muted">Bounties show here once the board is live.</p>
      ) : isLoading || count == null ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !shown.length ? (
        <p className="text-sm text-muted">{all ? "No bounties yet. Post the first one above." : "No open bounties right now."}</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {shown.map((b) => (
            <BountyRow key={String(b.id)} b={b} meta={meta} now={now} me={address} />
          ))}
        </div>
      )}
    </Section>
  );
}
