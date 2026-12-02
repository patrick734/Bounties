/**
 * Every setting for the Bounties site lives here. Until the board's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Bounties",
    ticker: "BNTY",
    tagline: "Post a HYPE or token reward for any task on Elysium. The reward sits in escrow and goes to the work the poster approves.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    board: "0x8A1be3D82e7FE7E167C50e6723940d05b3dDAF21" as `0x${string}` | "",
    feeVault: "0xf9755117AF0588bB17ebB8f7568E485e0D608FaE" as `0x${string}` | "",
    /** The $BNTY token, once launched on Montra. */
    token: "0xddec7cce6a52e85faa4d15c818716bdd719d4923" as `0x${string}` | "",
  },

  /** How many of the latest bounties the board reads. */
  boardSize: 60,
  /** Quick picks for how long a bounty takes submissions, in days. */
  durations: [3, 7, 14, 30],
  /** Limits the contract enforces (kept here for the form's counters). */
  limits: { title: 120, details: 2000, link: 300 },

  links: {
    /** The site's own address: share cards and links on X point here. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://bounties.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the board is set. */
export const IS_LIVE = Boolean(SITE.addresses.board);
