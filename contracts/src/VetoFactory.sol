// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {VetoAccount} from "./VetoAccount.sol";

/// @title VetoFactory
/// @notice Deploys one VetoAccount per user and holds fee settings plus the verdict-signer set.
/// Verdict signers are ECDSA keys. They attest to a rug check. They are not the owner authority.
/// Owner authority is the ML-DSA-65 key stored on each account.
contract VetoFactory {
    address public immutable admin;
    address public feeRecipient;
    uint16 public feeBps;
    address public defaultRouter;
    address public wokb;

    uint256 public accountCount;
    mapping(address => bool) public isAccount;
    mapping(address => bool) public isVerdictSigner;
    address[] public accounts;

    event AccountCreated(
        address indexed account,
        address indexed creator,
        bytes32 ownerKeyHash,
        bytes32 backupKeyHash
    );
    event VerdictSignerSet(address indexed signer, bool allowed);
    event FeeSet(address indexed recipient, uint16 feeBps);

    error NotAdmin();
    error BadFee();
    error ZeroAddress();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(
        address admin_,
        address feeRecipient_,
        uint16 feeBps_,
        address defaultRouter_,
        address wokb_,
        address verdictSigner_
    ) {
        if (admin_ == address(0) || feeRecipient_ == address(0) || defaultRouter_ == address(0) || wokb_ == address(0)) {
            revert ZeroAddress();
        }
        if (feeBps_ > 100) revert BadFee(); // hard cap: 1%
        admin = admin_;
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
        defaultRouter = defaultRouter_;
        wokb = wokb_;
        if (verdictSigner_ != address(0)) {
            isVerdictSigner[verdictSigner_] = true;
            emit VerdictSignerSet(verdictSigner_, true);
        }
    }

    function setVerdictSigner(address signer, bool allowed) external onlyAdmin {
        if (signer == address(0)) revert ZeroAddress();
        isVerdictSigner[signer] = allowed;
        emit VerdictSignerSet(signer, allowed);
    }

    function setFee(address recipient, uint16 feeBps_) external onlyAdmin {
        if (recipient == address(0)) revert ZeroAddress();
        if (feeBps_ > 100) revert BadFee();
        feeRecipient = recipient;
        feeBps = feeBps_;
        emit FeeSet(recipient, feeBps_);
    }

    /// @notice Create a vault. Initial limits and allowlists are set here, before funds arrive.
    /// After creation, loosening those rules needs the PQ owner key and a 24h delay.
    function createAccount(
        bytes32 ownerKeyHash,
        bytes32 backupKeyHash,
        uint256 maxBuy,
        uint256 dailySpendCap,
        uint256 smallWithdrawCap,
        address[] calldata tokens,
        address sessionKey,
        uint64 sessionExpiry,
        bool sessionCanGuard
    ) external returns (address account) {
        bytes32 salt = keccak256(abi.encode(msg.sender, ownerKeyHash, accountCount));
        account = address(
            new VetoAccount{salt: salt}(
                address(this),
                ownerKeyHash,
                backupKeyHash,
                maxBuy,
                dailySpendCap,
                smallWithdrawCap,
                defaultRouter,
                tokens,
                sessionKey,
                sessionExpiry,
                sessionCanGuard
            )
        );
        isAccount[account] = true;
        accounts.push(account);
        accountCount += 1;
        emit AccountCreated(account, msg.sender, ownerKeyHash, backupKeyHash);
    }

    function predictAccount(
        address creator,
        bytes32 ownerKeyHash,
        uint256 index,
        bytes32 backupKeyHash,
        uint256 maxBuy,
        uint256 dailySpendCap,
        uint256 smallWithdrawCap,
        address[] calldata tokens,
        address sessionKey,
        uint64 sessionExpiry,
        bool sessionCanGuard
    ) external view returns (address) {
        bytes32 salt = keccak256(abi.encode(creator, ownerKeyHash, index));
        bytes memory bytecode = abi.encodePacked(
            type(VetoAccount).creationCode,
            abi.encode(
                address(this),
                ownerKeyHash,
                backupKeyHash,
                maxBuy,
                dailySpendCap,
                smallWithdrawCap,
                defaultRouter,
                tokens,
                sessionKey,
                sessionExpiry,
                sessionCanGuard
            )
        );
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), salt, keccak256(bytecode))))));
    }

    function accountAt(uint256 index) external view returns (address) {
        return accounts[index];
    }
}
