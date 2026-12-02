"use client";

import { type Address } from "viem";
import { useReadContract, useReadContracts } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { bountyBoardAbi, erc20Abi } from "./abis";

export const ZERO = "0x0000000000000000000000000000000000000000" as Address;
export const DAY = 86_400;
export const board = { address: SITE.addresses.board as Address, abi: bountyBoardAbi, chainId: ELYSIUM.id } as const;

export type Bounty = {
  id: bigint;
  poster: Address;
  createdAt: number;
  deadline: number;
  closed: boolean;
  token: Address;
  judge: Address;
  reward: bigint;
  paid: bigint;
  refunded: bigint;
  submissions: number;
  title: string;
  details: string;
};
export type Submission = { hunter: Address; submittedAt: number; updatedAt: number; awarded: bigint; link: string };
export type Meta = { symbol: string; name: string; decimals: number };
export type Status = "open" | "judging" | "paid" | "closed" | "cancelled";

/** Reads bounties by id. */
export function useBounties(ids: readonly bigint[]) {
  const q = useReadContracts({
    allowFailure: false,
    contracts: ids.map((id) => ({ ...board, functionName: "getBounty" as const, args: [id] as const })),
    query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 15_000 },
  });
  const bounties: Bounty[] = (q.data ?? []).map((r, i) => {
    const b = r as Record<string, unknown>;
    return { ...(b as unknown as Bounty), id: ids[i], createdAt: Number(b.createdAt), deadline: Number(b.deadline), submissions: Number(b.submissions) };
  });
  return { bounties, refetch: q.refetch, isLoading: q.isLoading && ids.length > 0 };
}

/** All submissions to a bounty (in pages of 100). */
export function useSubmissions(id: bigint, count: number) {
  const pages = Math.ceil(count / 100);
  const q = useReadContracts({
    allowFailure: false,
    contracts: Array.from({ length: pages }, (_, p) => ({ ...board, functionName: "getSubmissions" as const, args: [id, BigInt(p * 100), 100n] as const })),
    query: { enabled: IS_LIVE && count > 0, refetchInterval: 15_000 },
  });
  const subs: Submission[] = ((q.data ?? []) as unknown[][]).flat().map((r) => {
    const s = r as Record<string, unknown>;
    return { ...(s as unknown as Submission), submittedAt: Number(s.submittedAt), updatedAt: Number(s.updatedAt) };
  });
  return { subs, refetch: q.refetch };
}

/** A poster's record: bounties posted, ones that paid out, ones taken back after people submitted. */
export function usePosterStats(poster?: Address) {
  const d = useReadContract({ ...board, functionName: "posterStats", args: [poster!], query: { enabled: IS_LIVE && !!poster } }).data as
    | readonly [number, number, number]
    | undefined;
  return d ? { posted: Number(d[0]), paidOut: Number(d[1]), takenBack: Number(d[2]) } : undefined;
}

/** Symbol, name and decimals of each asset (HYPE for address 0). */
export function useMeta(tokens: readonly Address[]) {
  const list = [...new Set(tokens.map((t) => t.toLowerCase()))].filter((t) => t !== ZERO) as Address[];
  const q = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((address) => (["symbol", "name", "decimals"] as const).map((functionName) => ({ address, abi: erc20Abi, functionName, chainId: ELYSIUM.id }))),
    query: { enabled: list.length > 0, staleTime: 300_000 },
  });
  const meta: Record<string, Meta> = { [ZERO]: { symbol: "HYPE", name: "HYPE", decimals: 18 } };
  list.forEach((t, i) => {
    const r = q.data?.slice(i * 3, i * 3 + 3);
    if (!r) return;
    meta[t] = { symbol: (r[0]?.result as string) ?? "?", name: (r[1]?.result as string) ?? "", decimals: Number(r[2]?.result ?? 18) };
  });
  return (t: string): Meta | undefined => meta[t.toLowerCase()];
}

export function status(b: Bounty, now: number): Status {
  if (b.closed) return b.paid === b.reward ? "paid" : b.submissions === 0 && b.paid === 0n ? "cancelled" : "closed";
  return now < b.deadline ? "open" : "judging";
}

export const STATUS_LABEL: Record<Status, string> = {
  open: "taking submissions",
  judging: "deadline passed",
  paid: "paid out",
  closed: "closed",
  cancelled: "taken down",
};

export const lastIds = (count: bigint | undefined, n: number) => {
  const c = Number(count ?? 0n);
  return Array.from({ length: Math.min(c, n) }, (_, i) => BigInt(c - 1 - i));
};

/** "3d 4h", "5h 12m", "40s" */
export function span(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / DAY);
  const h = Math.floor((s % DAY) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d >= 1) return h ? `${d}d ${h}h` : `${d}d`;
  if (h >= 1) return m ? `${h}h ${m}m` : `${h}h`;
  if (m >= 1) return `${m}m`;
  return `${s}s`;
}

export const dateOf = (t: number) => new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Only http(s) links are shown as links; anything else is shown as plain text. */
export const safeHref = (link: string) => (/^https?:\/\/[^\s]+$/i.test(link.trim()) ? link.trim() : null);
