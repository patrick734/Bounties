"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { isAddress, parseEventLogs, parseUnits, type Address } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { bountyBoardAbi, erc20Abi } from "@/lib/abis";
import { useAsset } from "@/lib/asset";
import { board, DAY, dateOf, ZERO } from "@/lib/bounties";
import { explorerTx } from "@/lib/chain";
import { amount as fmt } from "@/lib/format";
import { explain, useReadyWallet } from "@/lib/hooks";
import { AssetField } from "./asset-field";
import { Section } from "./ui";

const input = "num h-11 w-full border border-line bg-panel-2 px-3 text-[13px] outline-none focus:border-gold/60";
const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;
const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Post a bounty: the task, the reward (held in escrow), the deadline and an optional judge. */
export function PostBounty() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { address, ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const fee = useReadContract({ ...board, functionName: "fee", query: { enabled: IS_LIVE } }).data as bigint | undefined;
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [assetIn, setAssetIn] = useState("");
  const [amt, setAmt] = useState("");
  const [days, setDays] = useState("7");
  const [judge, setJudge] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string; id?: bigint } | null>(null);

  const asset = useAsset(assetIn);
  let reward: bigint | null = null;
  try {
    reward = asset.ready && amt ? parseUnits(amt, asset.decimals) : null;
  } catch {
    reward = null;
  }
  const secs = Math.round(Number(days || 0) * DAY);
  const problems: string[] = [];
  if (bytes(title) > SITE.limits.title) problems.push(`The title is over ${SITE.limits.title} bytes.`);
  if (bytes(details) > SITE.limits.details) problems.push(`The details are over ${SITE.limits.details} bytes.`);
  if (judge && !isAddress(judge)) problems.push("The judge isn't a wallet address.");
  if (judge && address && judge.toLowerCase() === address.toLowerCase()) problems.push("You're already able to award; leave the judge empty or name someone else.");
  if (!(secs >= 3600 && secs <= 365 * DAY)) problems.push("Submissions can stay open for 1 hour to 1 year.");
  if (asset.balance != null && reward && asset.balance < (asset.isHype ? reward + (fee ?? 0n) : reward)) problems.push(`More than you hold${asset.isHype ? " (with the fee)" : ""}.`);
  const ready = IS_LIVE && !!title.trim() && !!reward && reward > 0n && fee != null && problems.length === 0 && !busy;

  const post = async () => {
    if (!ready || !reward || fee == null) return;
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      if (!asset.isHype) {
        const allowed = await pc!.readContract({ address: asset.token, abi: erc20Abi, functionName: "allowance", args: [address!, board.address] });
        if (allowed < reward) {
          setBusy(`Approve ${asset.symbol} in your wallet…`);
          const h = await writeContractAsync({ address: asset.token, abi: erc20Abi, functionName: "approve", args: [board.address, reward], chainId: ELYSIUM.id });
          setBusy("Approving…");
          await pc!.waitForTransactionReceipt({ hash: h });
        }
      }
      setBusy("Post the bounty: confirm in wallet…");
      const deadline = Math.floor(Date.now() / 1000) + secs;
      const hash = await writeContractAsync({
        ...board,
        functionName: "post",
        args: [asset.token, reward, deadline, (isAddress(judge) ? judge : ZERO) as Address, title.trim(), details.trim()],
        value: asset.isHype ? reward + fee : fee,
      });
      setBusy("Posting…");
      const r = await pc!.waitForTransactionReceipt({ hash });
      const id = parseEventLogs({ abi: bountyBoardAbi, logs: r.logs, eventName: "BountyPosted" })[0]?.args.id;
      setMsg({ text: `Bounty #${id ?? "?"} is up with ${amt} ${asset.symbol} in escrow.`, tx: hash, id });
      setTitle("");
      setDetails("");
      setAmt("");
      await qc.invalidateQueries();
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section id="post" index="01" title="Post a bounty">
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <div>
            <div className="flex justify-between">
              <span className="label">Task</span>
              <span className="num text-[11px] text-dim">
                {bytes(title)}/{SITE.limits.title}
              </span>
            </div>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Design a logo for my token" className={`${input} mt-2 font-sans`} />
          </div>
          <div>
            <div className="flex justify-between">
              <span className="label">Details: what counts as done, how to submit</span>
              <span className="num text-[11px] text-dim">
                {bytes(details)}/{SITE.limits.details}
              </span>
            </div>
            <textarea
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={7}
              placeholder="Be specific: hunters decide whether to work on it from this."
              className="mt-2 w-full resize-y border border-line bg-panel-2 p-3 text-[13px] leading-relaxed outline-none focus:border-gold/60"
            />
          </div>
        </div>
        <div className="space-y-4">
          <AssetField label="Reward" value={assetIn} onChange={(v) => (setAssetIn(v), setMsg(null))} asset={asset} />
          <input value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={`reward in ${asset.symbol || "tokens"}`} inputMode="decimal" className={input} />
          <div>
            <span className="label">Submissions close in (days)</span>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {SITE.durations.map((d) => (
                <button key={d} onClick={() => setDays(String(d))} className={chip(days === String(d))}>
                  {d} days
                </button>
              ))}
              <input value={days} onChange={(e) => setDays(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="days" className="num h-6 w-20 border border-line bg-panel-2 px-2 text-[12px] outline-none focus:border-gold/60" />
            </div>
            {secs > 0 && <p className="num mt-1.5 text-[11.5px] text-muted">Closes {dateOf(Math.floor(Date.now() / 1000) + secs)}</p>}
          </div>
          <div>
            <span className="label">Judge (optional)</span>
            <input value={judge} onChange={(e) => setJudge(e.target.value.trim())} placeholder="a wallet that can award as well as you · 0x…" spellCheck={false} className={`${input} mt-2`} />
          </div>
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="num border border-line bg-panel-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
          Fee: {fee != null ? `${fmt(fee)} HYPE per bounty` : IS_LIVE ? "…" : "set at launch"} · awarding is free
          <br />
          The reward is held by the contract. You award it to the submissions you approve, in any split. You can take the bounty down only while nobody has submitted; after the deadline you can
          take back what you didn&apos;t award, and that shows on your public record.
          {problems.length > 0 && (
            <ul className="mt-1.5 text-amber">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
        <button onClick={() => void post()} disabled={!ready} className="btn btn-gold h-12 lg:w-60">
          {busy ?? (IS_LIVE ? "Post bounty" : "Opens at launch")}
        </button>
      </div>
      {msg && (
        <p className="num mt-3 text-[12.5px] text-soft">
          {msg.text}{" "}
          {msg.id != null && (
            <Link href={`/bounty/${msg.id}`} className="text-gold hover:underline">
              open it →
            </Link>
          )}{" "}
          {msg.tx && (
            <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
              tx ↗
            </a>
          )}
        </p>
      )}
    </Section>
  );
}
