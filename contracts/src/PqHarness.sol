// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MlDsa} from "./libraries/MlDsa.sol";

/// @notice Thin caller used by tests and the Day-1 go/no-go check.
/// Forwards pk || sig || message to the X Layer ML-DSA precompile with STATICCALL.
contract PqHarness {
    function verify(bytes calldata publicKey, bytes calldata signature, bytes32 message)
        external
        view
        returns (bool)
    {
        return MlDsa.verify(publicKey, signature, message);
    }

    function keyHash(bytes calldata publicKey) external pure returns (bytes32) {
        return MlDsa.hashKey(publicKey);
    }
}
