"use client";

import Link from "next/link";
import { amount as fmt, short } from "@/lib/format";
import { span, status, STATUS_LABEL, type Bounty, type Meta } from "@/lib/bounties";

/** One bounty as a line: the reward, the task, submissions and time left. */
export function BountyRow({ b, meta, now, me }: { b: Bounty; meta: (t: string) => Meta | undefined; now: number; me?: string }) {
  const m = meta(b.token);
  const st = status(b, now);
  const left = b.reward - b.paid;
  const mine = me?.toLowerCase() === b.poster.toLowerCase();
  return (
    <Link href={`/bounty/${b.id}`} className="num grid gap-x-4 gap-y-1 px-3.5 py-3 text-[12.5px] hover:bg-panel-2 sm:grid-cols-[150px_1fr_auto]">
      <span>
        <b className="text-[15px] text-gold">{fmt(st === "open" || st === "judging" ? left : b.reward, m?.decimals ?? 18)}</b> <span className="text-sea">{m?.symbol ?? "…"}</span>
      </span>
      <span className="min-w-0">
        <span className="block truncate font-sans text-[14px] text-text">{b.title}</span>
        <span className="text-dim">
          #{String(b.id)} · by {mine ? <span className="text-gold">you</span> : short(b.poster)} · {b.submissions} submission{b.submissions === 1 ? "" : "s"}
        </span>
      </span>
      <span className={st === "open" ? "text-gold" : "text-muted"}>{st === "open" ? `${span(b.deadline - now)} left` : STATUS_LABEL[st]}</span>
    </Link>
  );
}
