// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {MlDsa} from "./libraries/MlDsa.sol";
import {IUniswapV2Router02, IERC20Minimal} from "./interfaces/IUniswapV2Router02.sol";

interface IVetoFactory {
    function feeRecipient() external view returns (address);
    function feeBps() external view returns (uint16);
    function wokb() external view returns (address);
    function isVerdictSigner(address signer) external view returns (bool);
    function isAccount(address account) external view returns (bool);
}

/// @title VetoAccount
/// @notice Per-user vault. A session key may only buy inside the rules.
/// Loosening rules, large withdrawals, and recovery need an ML-DSA-65 owner signature.
/// Policy refusals emit Refused and return. They do not revert, so the refusal lands onchain.
contract VetoAccount {
    uint256 public constant TIMELOCK = 24 hours;
    uint256 public constant RECOVERY_DELAY = 24 hours;

    uint8 public constant STATUS_PASS = 0;
    uint8 public constant STATUS_CAUTION = 1;
    uint8 public constant STATUS_FAIL = 2;

    uint8 public constant REASON_FROZEN = 1;
    uint8 public constant REASON_SESSION = 2;
    uint8 public constant REASON_SESSION_EXPIRY = 3;
    uint8 public constant REASON_NONCE = 4;
    uint8 public constant REASON_BUY_EXPIRY = 5;
    uint8 public constant REASON_MAX_BUY = 6;
    uint8 public constant REASON_DAILY_CAP = 7;
    uint8 public constant REASON_TOKEN = 8;
    uint8 public constant REASON_ROUTER = 9;
    uint8 public constant REASON_VERDICT_MISSING = 10;
    uint8 public constant REASON_VERDICT_EXPIRY = 11;
    uint8 public constant REASON_VERDICT_SIG = 12;
    uint8 public constant REASON_VERDICT_FAIL = 13;
    uint8 public constant REASON_VERDICT_MISMATCH = 14;
    uint8 public constant REASON_BALANCE = 15;
    uint8 public constant REASON_SIG = 16;

    uint8 public constant ACTION_LOOSEN = 1;
    uint8 public constant ACTION_LARGE_WITHDRAW = 2;
    uint8 public constant ACTION_CANCEL = 3;
    uint8 public constant ACTION_SET_BACKUP = 4;
    uint8 public constant ACTION_RECOVER = 5;
    uint8 public constant ACTION_ADD_SESSION = 6;
    uint8 public constant ACTION_SMALL_WITHDRAW = 7;
    uint8 public constant ACTION_UNFREEZE = 8;

    uint8 public constant PENDING_NONE = 0;
    uint8 public constant PENDING_LOOSEN = 1;
    uint8 public constant PENDING_LARGE_WITHDRAW = 2;
    uint8 public constant PENDING_BACKUP = 3;
    uint8 public constant PENDING_RECOVER = 4;
    uint8 public constant PENDING_UNFREEZE = 5;

    bytes32 public constant OWNER_DOMAIN = keccak256("VETO_OWNER_V1");
    bytes32 public constant BUY_DOMAIN = keccak256("VETO_BUY_V1");
    bytes32 public constant VERDICT_DOMAIN = keccak256("VETO_VERDICT_V1");

    struct Session {
        uint64 expiry;
        uint64 nonce;
        bool canBuy;
        bool canGuard;
        bool active;
    }

    struct Verdict {
        uint256 chainId;
        address account;
        address token;
        uint8 status;
        uint64 expiry;
        bytes32 sourcesHash;
    }

    struct Pending {
        uint8 kind;
        uint64 executeAfter;
        bytes data;
    }

    IVetoFactory public immutable factory;
    bytes32 public ownerKeyHash;
    bytes32 public backupKeyHash;
    uint64 public ownerNonce;
    uint64 public backupNonce;

    bool public frozen;
    uint256 public maxBuy;
    uint256 public dailySpendCap;
    uint256 public smallWithdrawCap;
    address public router;

    uint256 public spendDay;
    uint256 public spentToday;
    uint256 public withdrawDay;
    uint256 public withdrawnToday;

    Pending public pending;

    mapping(address => bool) public tokenAllowed;
    mapping(address => bool) public routerAllowed;
    mapping(address => Session) public sessions;
    address[] public sessionList;
    address[] public tokenList;

    event Refused(
        address indexed account,
        address indexed sessionKey,
        address indexed token,
        uint256 amount,
        uint8 reason
    );
    event ProtectedBuy(
        address indexed account,
        address indexed sessionKey,
        address indexed token,
        uint256 amountIn,
        uint256 fee,
        uint256 amountOut,
        uint8 verdictStatus
    );
    event Tightened(uint256 maxBuy, uint256 dailySpendCap, uint256 smallWithdrawCap);
    event Frozen(address indexed by);
    event SessionSet(address indexed key, uint64 expiry, bool canBuy, bool canGuard, bool active);
    event PendingProposed(uint8 indexed kind, uint64 executeAfter);
    event PendingCancelled(uint8 indexed kind);
    event PendingExecuted(uint8 indexed kind);
    event SmallWithdraw(address indexed to, uint256 amount);
    event LargeWithdraw(address indexed to, uint256 amount);
    event OwnerRecovered(bytes32 newOwnerKeyHash);
    event TokenAllowlistSet(address indexed token, bool allowed);
    event RouterAllowlistSet(address indexed router, bool allowed);

    error BadKey();
    error BadLimits();
    error NotGuardian();
    error NotReady();
    error PendingExists();
    error NoPending();
    error BadOwnerSig();
    error Expired();
    error BadNonce();
    error ZeroAddress();

    constructor(
        address factory_,
        bytes32 ownerKeyHash_,
        bytes32 backupKeyHash_,
        uint256 maxBuy_,
        uint256 dailySpendCap_,
        uint256 smallWithdrawCap_,
        address router_,
        address[] memory tokens_,
        address sessionKey_,
        uint64 sessionExpiry_,
        bool sessionCanGuard_
    ) {
        if (factory_ == address(0) || ownerKeyHash_ == bytes32(0) || router_ == address(0)) revert BadKey();
        if (maxBuy_ == 0 || dailySpendCap_ < maxBuy_ || smallWithdrawCap_ == 0) revert BadLimits();
        factory = IVetoFactory(factory_);
        ownerKeyHash = ownerKeyHash_;
        backupKeyHash = backupKeyHash_;
        maxBuy = maxBuy_;
        dailySpendCap = dailySpendCap_;
        smallWithdrawCap = smallWithdrawCap_;
        router = router_;
        routerAllowed[router_] = true;
        emit RouterAllowlistSet(router_, true);
        for (uint256 i = 0; i < tokens_.length; i++) {
            _allowToken(tokens_[i], true);
        }
        if (sessionKey_ != address(0)) {
            _setSession(sessionKey_, sessionExpiry_, true, sessionCanGuard_, true);
        }
    }

    receive() external payable {}

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function ownerDigest(uint8 action, bytes32 paramsHash, uint256 nonce, uint64 expiry)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(OWNER_DOMAIN, block.chainid, address(this), action, paramsHash, nonce, expiry));
    }

    function buyDigest(
        address sessionKey,
        address token,
        uint256 amountIn,
        uint256 minOut,
        uint256 nonce,
        uint64 expiry,
        bytes32 verdictHash
    ) public view returns (bytes32) {
        return keccak256(
            abi.encode(
                BUY_DOMAIN,
                block.chainid,
                address(this),
                sessionKey,
                token,
                amountIn,
                minOut,
                nonce,
                expiry,
                verdictHash
            )
        );
    }

    function verdictDigest(Verdict calldata verdict) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                VERDICT_DOMAIN,
                verdict.chainId,
                verdict.account,
                verdict.token,
                verdict.status,
                verdict.expiry,
                verdict.sourcesHash
            )
        );
    }

    function hashVerdict(Verdict calldata verdict) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                verdict.chainId,
                verdict.account,
                verdict.token,
                verdict.status,
                verdict.expiry,
                verdict.sourcesHash
            )
        );
    }

    function sessionCount() external view returns (uint256) {
        return sessionList.length;
    }

    function tokenCount() external view returns (uint256) {
        return tokenList.length;
    }

    // ---------------------------------------------------------------------
    // Buys. Refusals return instead of reverting.
    // ---------------------------------------------------------------------

    /// @notice Session key submits its own buy and pays gas.
    function buy(
        address token,
        uint256 amountIn,
        uint256 minOut,
        uint64 expiry,
        Verdict calldata verdict,
        bytes calldata verdictSig
    ) external returns (bool allowed) {
        Session storage session = sessions[msg.sender];
        uint8 reason = _sessionReason(msg.sender, expiry, session.nonce, true);
        if (reason == 0) reason = _policyReason(token, amountIn, verdict, verdictSig);
        if (reason != 0) {
            emit Refused(address(this), msg.sender, token, amountIn, reason);
            return false;
        }
        session.nonce += 1;
        _swap(msg.sender, token, amountIn, minOut, verdict.status);
        return true;
    }

    /// @notice Relayer submits a buy signed by the session key. Used for gas sponsorship.
    function buyWithSig(
        address sessionKey,
        address token,
        uint256 amountIn,
        uint256 minOut,
        uint64 expiry,
        uint64 nonce,
        Verdict calldata verdict,
        bytes calldata verdictSig,
        bytes calldata sessionSig
    ) external returns (bool allowed) {
        uint8 reason = _sessionReason(sessionKey, expiry, nonce, false);
        if (reason == 0) {
            bytes32 digest = buyDigest(sessionKey, token, amountIn, minOut, nonce, expiry, hashVerdict(verdict));
            if (_recoverEth(digest, sessionSig) != sessionKey) reason = REASON_SIG;
        }
        if (reason == 0) reason = _policyReason(token, amountIn, verdict, verdictSig);
        if (reason != 0) {
            emit Refused(address(this), sessionKey, token, amountIn, reason);
            return false;
        }
        sessions[sessionKey].nonce += 1;
        _swap(sessionKey, token, amountIn, minOut, verdict.status);
        return true;
    }

    // ---------------------------------------------------------------------
    // Instant tighten, freeze, session revoke
    // ---------------------------------------------------------------------

    function tighten(uint256 newMaxBuy, uint256 newDailyCap, uint256 newSmallWithdrawCap) external {
        _requireGuardian();
        if (newMaxBuy == 0 || newMaxBuy > maxBuy) revert BadLimits();
        if (newDailyCap == 0 || newDailyCap > dailySpendCap || newDailyCap < newMaxBuy) revert BadLimits();
        if (newSmallWithdrawCap == 0 || newSmallWithdrawCap > smallWithdrawCap) revert BadLimits();
        maxBuy = newMaxBuy;
        dailySpendCap = newDailyCap;
        smallWithdrawCap = newSmallWithdrawCap;
        emit Tightened(newMaxBuy, newDailyCap, newSmallWithdrawCap);
    }

    function freeze() external {
        _requireGuardian();
        frozen = true;
        emit Frozen(msg.sender);
    }

    function removeToken(address token) external {
        _requireGuardian();
        _allowToken(token, false);
    }

    function revokeSession(address key) external {
        _requireGuardian();
        Session storage session = sessions[key];
        session.active = false;
        emit SessionSet(key, session.expiry, session.canBuy, session.canGuard, false);
    }

    // ---------------------------------------------------------------------
    // PQ owner actions
    // ---------------------------------------------------------------------

    function proposeLoosen(
        bytes calldata publicKey,
        bytes calldata signature,
        uint64 expiry,
        uint256 newMaxBuy,
        uint256 newDailyCap,
        uint256 newSmallWithdrawCap,
        address[] calldata tokensToAdd,
        address[] calldata routersToAdd
    ) external {
        if (pending.kind != PENDING_NONE) revert PendingExists();
        bytes memory params = abi.encode(newMaxBuy, newDailyCap, newSmallWithdrawCap, tokensToAdd, routersToAdd);
        _consumeOwner(publicKey, signature, ACTION_LOOSEN, keccak256(params), expiry);
        if (newMaxBuy == 0 || newDailyCap < newMaxBuy || newSmallWithdrawCap == 0) revert BadLimits();
        pending = Pending({kind: PENDING_LOOSEN, executeAfter: uint64(block.timestamp + TIMELOCK), data: params});
        emit PendingProposed(PENDING_LOOSEN, pending.executeAfter);
    }

    function proposeLargeWithdraw(
        bytes calldata publicKey,
        bytes calldata signature,
        uint64 expiry,
        address to,
        uint256 amount
    ) external {
        if (pending.kind != PENDING_NONE) revert PendingExists();
        if (to == address(0) || amount == 0) revert ZeroAddress();
        bytes memory params = abi.encode(to, amount);
        _consumeOwner(publicKey, signature, ACTION_LARGE_WITHDRAW, keccak256(params), expiry);
        pending = Pending({
            kind: PENDING_LARGE_WITHDRAW,
            executeAfter: uint64(block.timestamp + TIMELOCK),
            data: params
        });
        emit PendingProposed(PENDING_LARGE_WITHDRAW, pending.executeAfter);
    }

    function proposeBackup(
        bytes calldata publicKey,
        bytes calldata signature,
        uint64 expiry,
        bytes32 newBackupKeyHash
    ) external {
        if (pending.kind != PENDING_NONE) revert PendingExists();
        if (newBackupKeyHash == bytes32(0)) revert BadKey();
        bytes memory params = abi.encode(newBackupKeyHash);
        _consumeOwner(publicKey, signature, ACTION_SET_BACKUP, keccak256(params), expiry);
        pending = Pending({kind: PENDING_BACKUP, executeAfter: uint64(block.timestamp + TIMELOCK), data: params});
        emit PendingProposed(PENDING_BACKUP, pending.executeAfter);
    }

    function proposeUnfreeze(bytes calldata publicKey, bytes calldata signature, uint64 expiry) external {
        if (pending.kind != PENDING_NONE) revert PendingExists();
        _consumeOwner(publicKey, signature, ACTION_UNFREEZE, bytes32(0), expiry);
        pending = Pending({
            kind: PENDING_UNFREEZE,
            executeAfter: uint64(block.timestamp + TIMELOCK),
            data: ""
        });
        emit PendingProposed(PENDING_UNFREEZE, pending.executeAfter);
    }

    /// @notice Backup key starts recovery. The new owner key is installed only after the delay.
    function proposeRecover(
        bytes calldata backupPublicKey,
        bytes calldata signature,
        uint64 expiry,
        bytes32 newOwnerKeyHash
    ) external {
        if (pending.kind != PENDING_NONE) revert PendingExists();
        if (newOwnerKeyHash == bytes32(0)) revert BadKey();
        if (backupKeyHash == bytes32(0) || MlDsa.hashKey(backupPublicKey) != backupKeyHash) revert BadKey();
        bytes memory params = abi.encode(newOwnerKeyHash);
        bytes32 digest = ownerDigest(ACTION_RECOVER, keccak256(params), backupNonce, expiry);
        if (expiry < block.timestamp) revert Expired();
        if (!MlDsa.verify(backupPublicKey, signature, digest)) revert BadOwnerSig();
        backupNonce += 1;
        pending = Pending({
            kind: PENDING_RECOVER,
            executeAfter: uint64(block.timestamp + RECOVERY_DELAY),
            data: params
        });
        emit PendingProposed(PENDING_RECOVER, pending.executeAfter);
    }

    function cancelPending(bytes calldata publicKey, bytes calldata signature, uint64 expiry) external {
        if (pending.kind == PENDING_NONE) revert NoPending();
        _consumeOwner(publicKey, signature, ACTION_CANCEL, bytes32(uint256(pending.kind)), expiry);
        uint8 kind = pending.kind;
        delete pending;
        emit PendingCancelled(kind);
    }

    function executePending() external {
        if (pending.kind == PENDING_NONE) revert NoPending();
        if (block.timestamp < pending.executeAfter) revert NotReady();
        uint8 kind = pending.kind;
        bytes memory data = pending.data;
        delete pending;

        if (kind == PENDING_LOOSEN) {
            (
                uint256 newMaxBuy,
                uint256 newDailyCap,
                uint256 newSmallWithdrawCap,
                address[] memory tokensToAdd,
                address[] memory routersToAdd
            ) = abi.decode(data, (uint256, uint256, uint256, address[], address[]));
            maxBuy = newMaxBuy;
            dailySpendCap = newDailyCap;
            smallWithdrawCap = newSmallWithdrawCap;
            for (uint256 i = 0; i < tokensToAdd.length; i++) _allowToken(tokensToAdd[i], true);
            for (uint256 i = 0; i < routersToAdd.length; i++) {
                routerAllowed[routersToAdd[i]] = true;
                emit RouterAllowlistSet(routersToAdd[i], true);
            }
        } else if (kind == PENDING_LARGE_WITHDRAW) {
            (address to, uint256 amount) = abi.decode(data, (address, uint256));
            _send(to, amount);
            emit LargeWithdraw(to, amount);
        } else if (kind == PENDING_BACKUP) {
            backupKeyHash = abi.decode(data, (bytes32));
        } else if (kind == PENDING_RECOVER) {
            ownerKeyHash = abi.decode(data, (bytes32));
            ownerNonce += 1;
            emit OwnerRecovered(ownerKeyHash);
        } else if (kind == PENDING_UNFREEZE) {
            frozen = false;
        }
        emit PendingExecuted(kind);
    }

    function addSession(
        bytes calldata publicKey,
        bytes calldata signature,
        uint64 expiry,
        address key,
        uint64 sessionExpiry,
        bool canBuy,
        bool canGuard
    ) external {
        bytes memory params = abi.encode(key, sessionExpiry, canBuy, canGuard);
        _consumeOwner(publicKey, signature, ACTION_ADD_SESSION, keccak256(params), expiry);
        if (key == address(0) || sessionExpiry <= block.timestamp) revert BadLimits();
        _setSession(key, sessionExpiry, canBuy, canGuard, true);
    }

    function smallWithdraw(
        bytes calldata publicKey,
        bytes calldata signature,
        uint64 expiry,
        address to,
        uint256 amount
    ) external {
        bytes memory params = abi.encode(to, amount);
        _consumeOwner(publicKey, signature, ACTION_SMALL_WITHDRAW, keccak256(params), expiry);
        if (to == address(0) || amount == 0) revert ZeroAddress();
        _rollWithdrawDay();
        if (withdrawnToday + amount > smallWithdrawCap) revert BadLimits();
        withdrawnToday += amount;
        _send(to, amount);
        emit SmallWithdraw(to, amount);
    }

    // ---------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------

    function _sessionReason(address key, uint64 expiry, uint64 nonce, bool direct) internal view returns (uint8) {
        if (frozen) return REASON_FROZEN;
        Session storage session = sessions[key];
        if (!session.active || !session.canBuy) return REASON_SESSION;
        if (session.expiry < block.timestamp) return REASON_SESSION_EXPIRY;
        if (expiry < block.timestamp) return REASON_BUY_EXPIRY;
        if (direct) {
            if (session.nonce != nonce) return REASON_NONCE;
        } else if (session.nonce != nonce) {
            return REASON_NONCE;
        }
        return 0;
    }

    function _policyReason(
        address token,
        uint256 amountIn,
        Verdict calldata verdict,
        bytes calldata verdictSig
    ) internal view returns (uint8) {
        if (amountIn == 0 || amountIn > maxBuy) return REASON_MAX_BUY;
        uint256 spent = spendDay == block.timestamp / 1 days ? spentToday : 0;
        if (spent + amountIn > dailySpendCap) return REASON_DAILY_CAP;
        if (!tokenAllowed[token]) return REASON_TOKEN;
        if (!routerAllowed[router]) return REASON_ROUTER;
        if (verdict.expiry == 0 || verdictSig.length == 0) return REASON_VERDICT_MISSING;
        if (verdict.expiry < block.timestamp) return REASON_VERDICT_EXPIRY;
        if (verdict.chainId != block.chainid || verdict.token != token || verdict.account != address(this)) {
            return REASON_VERDICT_MISMATCH;
        }
        if (verdict.status == STATUS_FAIL) return REASON_VERDICT_FAIL;
        if (verdict.status != STATUS_PASS && verdict.status != STATUS_CAUTION) return REASON_VERDICT_FAIL;
        address signer = _recoverEth(verdictDigest(verdict), verdictSig);
        if (signer == address(0) || !factory.isVerdictSigner(signer)) return REASON_VERDICT_SIG;
        if (address(this).balance < amountIn) return REASON_BALANCE;
        return 0;
    }

    function _swap(address sessionKey, address token, uint256 amountIn, uint256 minOut, uint8 status) internal {
        _rollSpendDay();
        spentToday += amountIn;

        uint256 fee = (amountIn * factory.feeBps()) / 10_000;
        uint256 swapIn = amountIn - fee;
        if (fee > 0) _send(factory.feeRecipient(), fee);

        address[] memory path = new address[](2);
        path[0] = factory.wokb();
        path[1] = token;

        uint256 beforeBal = IERC20Minimal(token).balanceOf(address(this));
        IUniswapV2Router02(router).swapExactETHForTokensSupportingFeeOnTransferTokens{value: swapIn}(
            minOut,
            path,
            address(this),
            block.timestamp
        );
        uint256 bought = IERC20Minimal(token).balanceOf(address(this)) - beforeBal;
        emit ProtectedBuy(address(this), sessionKey, token, amountIn, fee, bought, status);
    }

    function _consumeOwner(
        bytes calldata publicKey,
        bytes calldata signature,
        uint8 action,
        bytes32 paramsHash,
        uint64 expiry
    ) internal {
        if (expiry < block.timestamp) revert Expired();
        if (MlDsa.hashKey(publicKey) != ownerKeyHash) revert BadKey();
        bytes32 digest = ownerDigest(action, paramsHash, ownerNonce, expiry);
        if (!MlDsa.verify(publicKey, signature, digest)) revert BadOwnerSig();
        ownerNonce += 1;
    }

    function _requireGuardian() internal view {
        Session storage session = sessions[msg.sender];
        if (!session.active || !session.canGuard || session.expiry < block.timestamp) revert NotGuardian();
    }

    function _setSession(address key, uint64 expiry, bool canBuy, bool canGuard, bool active) internal {
        Session storage session = sessions[key];
        if (!session.active && session.expiry == 0 && session.nonce == 0) sessionList.push(key);
        session.expiry = expiry;
        session.canBuy = canBuy;
        session.canGuard = canGuard;
        session.active = active;
        emit SessionSet(key, expiry, canBuy, canGuard, active);
    }

    function _allowToken(address token, bool allowed) internal {
        if (token == address(0)) revert ZeroAddress();
        if (allowed && !tokenAllowed[token]) tokenList.push(token);
        tokenAllowed[token] = allowed;
        emit TokenAllowlistSet(token, allowed);
    }

    function _rollSpendDay() internal {
        uint256 day = block.timestamp / 1 days;
        if (day != spendDay) {
            spendDay = day;
            spentToday = 0;
        }
    }

    function _rollWithdrawDay() internal {
        uint256 day = block.timestamp / 1 days;
        if (day != withdrawDay) {
            withdrawDay = day;
            withdrawnToday = 0;
        }
    }

    function _send(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        require(ok, "send");
    }

    function _recoverEth(bytes32 digest, bytes calldata signature) internal pure returns (address) {
        if (signature.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);
        // Reject high-s malleability.
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) return address(0);
        bytes32 ethHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest));
        return ecrecover(ethHash, v, r, s);
    }
}
