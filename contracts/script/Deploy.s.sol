// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {VetoFactory} from "../src/VetoFactory.sol";
import {PqHarness} from "../src/PqHarness.sol";

/// @notice Deploys VetoFactory and PqHarness. Reads the deployer from the broadcast key
/// supplied by scripts/deploy.sh (DEPLOYER_PRIVATE_KEY). Does not print the key.
contract Deploy is Script {
    address constant ROUTER = 0x182a927119D56008d921126764bF884221b10f59;
    address constant WOKB = 0xe538905cf8410324e03A5A23C1c177a474D59b2b;

    function run() external {
        address feeRecipient = vm.envOr("FEE_RECIPIENT", msg.sender);
        address verdictSigner = vm.envOr("VERDICT_SIGNER_ADDRESS", address(0));
        uint16 feeBps = uint16(vm.envOr("FEE_BPS", uint256(30)));

        vm.startBroadcast();
        VetoFactory factory = new VetoFactory(msg.sender, feeRecipient, feeBps, ROUTER, WOKB, verdictSigner);
        PqHarness harness = new PqHarness();
        vm.stopBroadcast();

        console2.log("factory", address(factory));
        console2.log("harness", address(harness));
        console2.log("chainId", block.chainid);
        console2.log("deployBlock", block.number);
    }
}
