import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Bounties does",
      body: (
        <p>
          Bounties is a task board on Elysium (chain {ELYSIUM.id}) where the reward is held in escrow. A poster describes a task and deposits HYPE or a token; hunters submit links to their
          work; the poster awards the reward to the work they approve.
        </p>
      ),
    },
    {
      id: "post",
      title: "Posting a bounty",
      body: (
        <Bullets
          items={[
            <>Write the task and what counts as done. Choose the reward (HYPE or any token) and how long submissions stay open.</>,
            <>Optionally name a judge: a wallet that can award as well as you, for example someone both sides trust.</>,
            <>You can add to the reward or extend the deadline while the bounty is open.</>,
          ]}
        />
      ),
    },
    {
      id: "hunt",
      title: "Submitting work",
      body: (
        <Bullets
          items={[
            <>Open a bounty and submit a link to your work before the deadline. Submitting again replaces your link. Submissions are public and time-stamped on-chain.</>,
            <>Check the poster&apos;s record on the bounty page before you start: bounties posted, bounties that paid out, and bounties taken back after people submitted.</>,
          ]}
        />
      ),
    },
    {
      id: "award",
      title: "Awarding and closing",
      body: (
        <Bullets
          items={[
            <>The poster or judge awards any amount to any submission, before or after the deadline, until the reward runs out. Each award goes straight to the hunter.</>,
            <>A bounty can be taken down early (reward returned) only while nobody has submitted.</>,
            <>After the deadline, the poster can take back what wasn&apos;t awarded. If anyone had submitted, that counts on the poster&apos;s public record.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: <p>Posting a bounty costs a flat fee in HYPE; submitting and awarding are free. Fees go to the fee vault, which sends them only to the treasury. ${t} is the Bounties token on Montra.</p>,
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Bounty board", SITE.addresses.board],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          Read bounties with <span className="num">bountyCount()</span>, <span className="num">getBounty(id)</span>, <span className="num">getSubmissions(id, start, limit)</span>,{" "}
          <span className="num">bountiesBy(poster)</span> and <span className="num">posterStats(poster)</span>. Events: <span className="num">BountyPosted</span>,{" "}
          <span className="num">Submitted</span>, <span className="num">Awarded</span>, <span className="num">Closed</span>. Address 0 stands for HYPE.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Post a task with the reward in escrow; hunters submit their work; you award what you approve.</p>}
      sections={sections}
    />
  );
}
