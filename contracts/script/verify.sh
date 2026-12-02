#!/usr/bin/env bash
# Verifies the Bounties contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <board>
# TREASURY and POST_FEE default to what the deploy script used (OWNER, 0.02 HYPE).
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <board>}
BOARD=${2:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/BountyFeeVault.sol:BountyFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$BOARD" src/BountyBoard.sol:BountyBoard "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint256)' "$OWNER" "$VAULT" "${POST_FEE:-20000000000000000}")"
