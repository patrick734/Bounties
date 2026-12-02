import { Board } from "@/components/board";
import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Mine } from "@/components/mine";
import { PostBounty } from "@/components/post-bounty";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Bounties on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Post the task. <span className="text-gold">The reward waits in escrow.</span>
          </h1>
          <p className="mt-4 max-w-[700px] text-[15px] leading-relaxed text-soft">
            Put up HYPE or any Elysium token for a logo, a thread, a bug fix or a translation. Hunters submit links to their work, you award the ones you approve, and every poster&apos;s
            record of paying out is public.
          </p>
        </div>
        <PostBounty />
        <Board />
        <Mine />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
