// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {BountyFeeVault} from "../src/BountyFeeVault.sol";
import {BountyBoard} from "../src/BountyBoard.sol";

/**
 * Deploys Bounties on Elysium mainnet: the fee vault and the bounty board. The fee defaults to 0.02 HYPE per new
 * bounty.
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (BountyFeeVault vault, BountyBoard board) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new BountyFeeVault(owner, treasury);
        board = new BountyBoard(owner, payable(address(vault)), vm.envOr("POST_FEE", uint256(0.02 ether)));
        vm.stopBroadcast();
        console2.log("BountyFeeVault:", address(vault));
        console2.log("BountyBoard:   ", address(board));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
