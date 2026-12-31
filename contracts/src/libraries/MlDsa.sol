// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @notice ML-DSA-65 verification through the X Layer precompile.
/// Input is publicKey (1952) || signature (3309) || message, matching okx/xlayer-sdk.
/// A valid signature returns a 32-byte word equal to 1. Empty output or 0 is a failure.
library MlDsa {
    address internal constant PRECOMPILE = 0x786C617965720000000000000000000000000100;
    uint256 internal constant PK_LEN = 1952;
    uint256 internal constant SIG_LEN = 3309;

    function verify(bytes calldata publicKey, bytes calldata signature, bytes32 message)
        internal
        view
        returns (bool)
    {
        if (publicKey.length != PK_LEN || signature.length != SIG_LEN) return false;

        bytes memory input = bytes.concat(publicKey, signature, abi.encodePacked(message));
        (bool ok, bytes memory out) = PRECOMPILE.staticcall(input);
        if (!ok || out.length != 32) return false;

        uint256 word;
        assembly {
            word := mload(add(out, 32))
        }
        return word == 1;
    }

    function hashKey(bytes calldata publicKey) internal pure returns (bytes32) {
        return keccak256(publicKey);
    }
}
