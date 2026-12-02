"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { formatUnits, parseUnits } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { board, DAY, dateOf, safeHref, span, status, STATUS_LABEL, useBounties, useMeta, usePosterStats, useSubmissions, ZERO, type Submission } from "@/lib/bounties";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { explain, useNow, useReadyWallet } from "@/lib/hooks";
import { Stat } from "./ui";

const input = "num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13px] outline-none focus:border-gold/60";

/** One bounty: the task, the poster's record, submitting work, and (for the poster or judge) awarding it. */
export function BountyView({ id }: { id: bigint }) {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const now = useNow();
  const { address } = useAccount();
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const count = useReadContract({ ...board, functionName: "bountyCount", query: { enabled: IS_LIVE } }).data as bigint | undefined;
  const exists = count != null && id < count;
  const { bounties, refetch } = useBounties(exists ? [id] : []);
  const b = bounties[0];
  const { subs, refetch: refetchSubs } = useSubmissions(id, b?.submissions ?? 0);
  const meta = useMeta(b ? [b.token] : []);
  const record = usePosterStats(b?.poster);
  const [link, setLink] = useState("");
  const [awardAmt, setAwardAmt] = useState<Record<string, string>>({});
  const [more, setMore] = useState("");
  const [extraDays, setExtraDays] = useState("7");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string } | null>(null);

  if (!IS_LIVE) return <div className="panel p-5 text-[15px]">Bounties open once the board is live.</div>;
  if (count != null && !exists) return <div className="panel p-5 text-[15px]">There&apos;s no bounty #{String(id)}.</div>;
  if (!b) return <div className="panel p-5 text-[15px] text-muted">Loading…</div>;

  const m = meta(b.token);
  const d = m?.decimals ?? 18;
  const sym = m?.symbol ?? "";
  const st = status(b, now);
  const me = address?.toLowerCase();
  const isPoster = me === b.poster.toLowerCase();
  const isJudge = b.judge !== ZERO && me === b.judge.toLowerCase();
  const canAward = (isPoster || isJudge) && !b.closed;
  const left = b.reward - b.paid;
  const mySub = subs.find((s) => s.hunter.toLowerCase() === me);
  const parse = (v: string) => {
    try {
      return v ? parseUnits(v, d) : 0n;
    } catch {
      return 0n;
    }
  };

  const run = async (label: string, write: () => Promise<`0x${string}`>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await write();
      setBusy(`${label}…`);
      await pc!.waitForTransactionReceipt({ hash });
      setMsg({ text: done, tx: hash });
      await Promise.all([refetch(), refetchSubs(), qc.invalidateQueries()]);
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  const submit = () => run("Submitting", () => writeContractAsync({ ...board, functionName: "submit", args: [b.id, link.trim()] }), mySub ? "Your link is updated." : "Submitted. The poster can now award you.");
  const award = (s: Submission) => {
    const a = parse(awardAmt[s.hunter] ?? "") || left;
    return run("Paying", () => writeContractAsync({ ...board, functionName: "award", args: [b.id, s.hunter, a] }), `Paid ${fmt(a, d)} ${sym} to ${short(s.hunter)}.`);
  };
  const addReward = async () => {
    const a = parse(more);
    if (a <= 0n) return;
    await run(
      "Adding",
      async () => {
        if (b.token !== ZERO) {
          const allowed = await pc!.readContract({ address: b.token, abi: erc20Abi, functionName: "allowance", args: [address!, board.address] });
          if (allowed < a) {
            setBusy(`Approve ${sym} in your wallet…`);
            const h = await writeContractAsync({ address: b.token, abi: erc20Abi, functionName: "approve", args: [board.address, a], chainId: ELYSIUM.id });
            await pc!.waitForTransactionReceipt({ hash: h });
            setBusy("Confirm in your wallet…");
          }
        }
        return writeContractAsync({ ...board, functionName: "addReward", args: [b.id, a], value: b.token === ZERO ? a : 0n });
      },
      `Added ${more} ${sym} to the reward.`,
    );
    setMore("");
  };
  const extend = () => {
    const dl = b.deadline + Math.round(Number(extraDays || 0) * DAY);
    return run("Extending", () => writeContractAsync({ ...board, functionName: "extend", args: [b.id, dl] }), `Submissions now close ${dateOf(dl)}.`);
  };
  const cancel = () => run("Taking down", () => writeContractAsync({ ...board, functionName: "cancel", args: [b.id] }), "Taken down; the reward is back in your wallet.");
  const reclaim = () => run("Closing", () => writeContractAsync({ ...board, functionName: "reclaim", args: [b.id] }), "Closed; what wasn't awarded is back in your wallet.");

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="label">Bounty #{String(b.id)}</span>
            <h1 className="mt-1 break-words text-[22px] font-semibold tracking-tight sm:text-[30px]">{b.title}</h1>
          </div>
          <span className={`chip ${st === "open" ? "border-gold/60 text-gold" : "text-muted"}`}>{st === "open" ? `${span(b.deadline - now)} left` : STATUS_LABEL[st]}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label={b.closed ? "Reward" : "Up for grabs"} accent="gold" value={fmt(b.closed ? b.reward : left, d)} sub={sym || " "} />
          <Stat label="Awarded" value={fmt(b.paid, d)} sub={sym || " "} />
          <Stat label="Submissions" value={String(b.submissions)} />
          <Stat label="Submissions close" accent="sea" value={dateOf(b.deadline).split(",")[0]} sub={dateOf(b.deadline).split(", ")[1]} />
        </div>
        {b.details && <p className="mt-4 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-soft">{b.details}</p>}
        <p className="num mt-4 text-[11.5px] leading-relaxed text-muted">
          Posted by{" "}
          <a href={explorerAddress(b.poster)} target="_blank" rel="noreferrer" className="hover:text-sea">
            {short(b.poster)}
          </a>
          {isPoster && <span className="text-gold"> (you)</span>}
          {record && (
            <>
              {" "}
              · their record: {record.posted} posted, {record.paidOut} paid out,{" "}
              <span className={record.takenBack ? "text-amber" : ""}>{record.takenBack} taken back after people submitted</span>
            </>
          )}
          {b.judge !== ZERO && <> · judge {short(b.judge)}{isJudge && <span className="text-gold"> (you)</span>}</>} · reward in {sym}{" "}
          <a href={explorerAddress(b.token)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
            {b.token === ZERO ? "native" : short(b.token)}
          </a>
          {b.refunded > 0n && <> · {fmt(b.refunded, d)} {sym} went back to the poster</>}
        </p>
      </div>

      {st === "open" && !isPoster && !isJudge && (
        <div className="panel p-4 sm:p-5">
          <span className="label">{mySub ? "Update your submission" : "Submit your work"}</span>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={mySub?.link ?? "https://… a link to your work"} maxLength={SITE.limits.link} className={input} />
            <button onClick={() => void submit()} disabled={!!busy || !link.trim()} className="btn btn-gold h-10 sm:w-48">
              {busy ?? (mySub ? "Update" : "Submit")}
            </button>
          </div>
          <p className="num mt-1.5 text-[11.5px] text-muted">Your link goes on-chain and is public. Submitting is free (only gas).</p>
        </div>
      )}

      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="label">Submissions</span>
          {subs.length > 0 && <span className="num text-[11px] text-dim">Links come from hunters: check where one goes before opening it.</span>}
        </div>
        {!subs.length ? (
          <p className="mt-2 text-[13px] text-muted">No submissions yet.</p>
        ) : (
          <div className="mt-2 divide-y divide-line border border-line">
            {subs.map((s) => {
              const href = safeHref(s.link);
              return (
                <div key={s.hunter} className="num grid gap-2 px-3.5 py-3 text-[12.5px] lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="truncate">
                      {href ? (
                        <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-sea hover:underline">
                          {s.link}
                        </a>
                      ) : (
                        <span className="text-soft">{s.link}</span>
                      )}
                    </div>
                    <div className="text-dim">
                      {short(s.hunter)}
                      {s.hunter.toLowerCase() === me && <span className="text-gold"> (you)</span>} · {dateOf(s.submittedAt)}
                      {s.updatedAt !== s.submittedAt && ` · updated ${dateOf(s.updatedAt)}`}
                      {s.awarded > 0n && (
                        <span className="text-gold">
                          {" "}
                          · awarded {fmt(s.awarded, d)} {sym}
                        </span>
                      )}
                    </div>
                  </div>
                  {canAward && (
                    <div className="flex items-center gap-2">
                      <input
                        value={awardAmt[s.hunter] ?? ""}
                        onChange={(e) => setAwardAmt({ ...awardAmt, [s.hunter]: e.target.value.replace(/[^0-9.]/g, "") })}
                        placeholder={`all ${formatUnits(left, d)}`}
                        inputMode="decimal"
                        className="num h-8 w-32 border border-line bg-panel-2 px-2 text-[12px] outline-none focus:border-gold/60"
                      />
                      <button onClick={() => void award(s)} disabled={!!busy || left === 0n} className="btn btn-gold h-8 px-3 text-[11px]">
                        Award
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isPoster && !b.closed && (
        <div className="panel space-y-4 p-4 sm:p-5">
          <span className="label">Manage your bounty</span>
          <div className="flex flex-wrap items-center gap-2">
            <input value={more} onChange={(e) => setMore(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={`add to the reward (${sym})`} inputMode="decimal" className="num h-9 w-48 border border-line bg-panel-2 px-2 text-[12px] outline-none focus:border-gold/60" />
            <button onClick={() => void addReward()} disabled={!!busy || parse(more) <= 0n} className="btn h-9">
              Add reward
            </button>
            <input value={extraDays} onChange={(e) => setExtraDays(e.target.value.replace(/[^0-9.]/g, ""))} aria-label="extra days" className="num ml-2 h-9 w-16 border border-line bg-panel-2 px-2 text-[12px] outline-none focus:border-gold/60" />
            <button onClick={() => void extend()} disabled={!!busy || !(Number(extraDays) > 0)} className="btn h-9">
              Extend by {extraDays || 0} days
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-[13px] text-soft">
            {b.submissions === 0 ? (
              <>
                <span>Nobody has submitted yet, so you can take the bounty down and get the whole reward back.</span>
                <button onClick={() => void cancel()} disabled={!!busy} className="btn btn-sea h-9">
                  Take down
                </button>
              </>
            ) : now >= b.deadline ? (
              <>
                <span>The deadline has passed. Award the work you approve; you can then take back what&apos;s left. Taking it back after people submitted shows on your record.</span>
                <button onClick={() => void reclaim()} disabled={!!busy} className="btn btn-sea h-9">
                  Take back {fmt(left, d)} {sym}
                </button>
              </>
            ) : (
              <span>People have submitted, so the reward stays in escrow. Award the work you approve; after the deadline you can take back what&apos;s left.</span>
            )}
          </div>
        </div>
      )}

      {(busy || msg) && (
        <p className="num text-[12.5px] text-soft">
          {busy ?? msg?.text}{" "}
          {!busy && msg?.tx && (
            <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
              tx ↗
            </a>
          )}
        </p>
      )}
    </div>
  );
}
