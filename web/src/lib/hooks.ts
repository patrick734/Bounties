"use client";

import { useEffect, useState } from "react";
import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError, type TransactionReceipt } from "viem";
import { useAccount, useConnect, useSwitchChain } from "wagmi";
import { ELYSIUM } from "@/config/site";

/** A clock that ticks every second, for countdowns. */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Connected, and on Elysium: connects or switches (adding the network to the wallet if needed) first. */
export function useReadyWallet() {
  const { address, isConnected, chainId } = useAccount();
  const { connectAsync, connectors } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const onElysium = chainId === ELYSIUM.id;
  const ensure = async () => {
    if (!isConnected) {
      const c = connectors[0];
      if (!c) throw new Error("No browser wallet found. Install MetaMask, Rabby or OKX Wallet.");
      await connectAsync({ connector: c, chainId: ELYSIUM.id });
    }
    if (chainId !== ELYSIUM.id) await switchChainAsync({ chainId: ELYSIUM.id });
  };
  return { address, isConnected, onElysium, ensure };
}

const FRIENDLY: Record<string, string> = {
  WrongValue: "The HYPE sent didn't match. Refresh and try again.",
  BadBounty: "Check the bounty: a reward above zero, submissions open for 1 hour to 1 year, and a judge other than you.",
  BadText: "Check the text: a title up to 120 bytes, details up to 2,000, a link up to 300.",
  NotPoster: "Only the wallet that posted the bounty can do that.",
  NotAllowed: "Only the poster or the judge can award, and they can't submit to their own bounty.",
  NotOpen: "This bounty is closed.",
  PastDeadline: "Submissions for this bounty have closed.",
  BeforeDeadline: "You can take the reward back only after the deadline.",
  HasSubmissions: "People have submitted, so the bounty can't be taken down; award the work or wait for the deadline.",
  NoSubmission: "That wallet hasn't submitted to this bounty.",
  BadAmount: "That's more than is left of the reward.",
  ShortTransfer: "That token takes a fee on transfer, which the board doesn't support.",
  TransferFailed: "The payment couldn't be delivered to that wallet. Nothing was changed.",
};

/** Turns wallet and contract errors into a sentence a holder can act on. */
export function explain(e: unknown): string {
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError)) return "You cancelled it in your wallet.";
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName;
    if (name && FRIENDLY[name]) return FRIENDLY[name];
    if (/insufficient funds/i.test(e.message)) return "Not enough HYPE in your wallet for gas.";
    return e.shortMessage || e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}

/**
 * Waits for a transaction and throws if it reverted. (Waiting alone resolves for a reverted transaction too, which
 * would let the site report success for something that didn't happen.)
 */
export async function confirmed(pc: { waitForTransactionReceipt: (a: { hash: `0x${string}` }) => Promise<TransactionReceipt> }, hash: `0x${string}`) {
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error("The transaction failed on-chain, so nothing changed. Refresh and check the details, then try again.");
  return r;
}
