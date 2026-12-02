# Bounties ($BNTY)

Task bounties on **Elysium mainnet** (chain 99901) with the reward held in escrow. A poster describes a task and
deposits HYPE or any token; hunters submit links to their work; the poster (or a judge they named) awards the reward
to the work they approve, in any split.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `BountyBoard`, `BountyFeeVault`, tests (incl. a fuzz test of the escrow), deploy and verify scripts |
| `web/` | Next.js site: post a bounty, the board, my bounties (posted / submitted to), a page per bounty with submissions and awarding, docs |
| `brand/` | Token image, X profile picture and banner |

## The contract

- **post(token, amount, deadline, judge, title, details)** takes the reward (HYPE as value, or a token via approval)
  plus a flat HYPE fee. Submissions stay open for 1 hour to 1 year. The title (up to 120 bytes) and details (up to
  2,000) are stored on-chain.
- **submit(id, link)** records a hunter's link (up to 300 bytes) with its time; submitting again replaces it. The poster
  and judge can't submit.
- **award(id, hunter, amount)**: the poster or judge pays any amount to any wallet that submitted, before or after the
  deadline, until the reward runs out (a fully paid bounty closes).
- **cancel(id)** returns the whole reward, but only while nobody has submitted. **reclaim(id)** returns what wasn't
  awarded, only after the deadline; if anyone had submitted, it counts in the poster's public `posterStats`
  (posted / paid out / taken back after people submitted), which the site shows on every bounty.
- **addReward** and **extend** let the poster raise the reward or move the deadline later.
- Fee-on-transfer tokens are refused. Address 0 means HYPE.
- **BountyFeeVault** collects the fee per new bounty (default 0.02 HYPE, capped at 1); anyone can send it to the
  treasury. The owner can change the fee within its cap and the vault's treasury, nothing else.

## Tests

```bash
cd contracts && npm install && forge test        # 10 tests incl. a fuzz test that the escrow pays out exactly what went in
cd ../web && npm install && npm run typecheck && npm run build
```

The site was also tested end to end on a local chain:
- a 10 HYPE bounty with two hunters (one updated their link), split 7 / 3;
- a token bounty taken down before anyone submitted;
- a bounty taken back after the deadline, showing up on the poster's record;
- a `javascript:` link, shown as plain text rather than a link.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `POST_FEE` (wei).
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <board>`.
3. **Fill in `web/src/config/site.ts`** (`board`, `feeVault`) and put the site on Vercel (root `web`).
4. **Before launching $BNTY**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $BNTY launches**: set `addresses.token`.
