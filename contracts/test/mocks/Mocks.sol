// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract MockERC20 {
    string public name = "Mock";
    string public symbol = "MOCK";
    uint8 public decimals = 18;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
        totalSupply += amount;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

/// @dev Pays 1000 mock tokens per 1 ether in, and returns the ether on sells at the same rate.
contract MockRouter {
    address public immutable WETH;
    MockERC20 public immutable token;
    bool public sellReverts;

    constructor(address wokb, MockERC20 token_) {
        WETH = wokb;
        token = token_;
    }

    function setSellReverts(bool value) external {
        sellReverts = value;
    }

    function getAmountsOut(uint256 amountIn, address[] calldata) external pure returns (uint256[] memory amounts) {
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = amountIn * 1000;
    }

    function swapExactETHForTokensSupportingFeeOnTransferTokens(
        uint256 amountOutMin,
        address[] calldata,
        address to,
        uint256
    ) external payable {
        uint256 out = msg.value * 1000;
        require(out >= amountOutMin, "slippage");
        token.mint(to, out);
    }

    function swapExactTokensForETHSupportingFeeOnTransferTokens(
        uint256 amountIn,
        uint256,
        address[] calldata,
        address to,
        uint256
    ) external {
        if (sellReverts) revert("honeypot");
        token.transferFrom(msg.sender, address(this), amountIn);
        uint256 nativeOut = amountIn / 1000;
        (bool ok,) = to.call{value: nativeOut}("");
        require(ok, "pay");
    }

    receive() external payable {}
}

/// @dev Local stand-in for the ML-DSA precompile. Accepts a signature whose first byte is 0x42.
/// Real vectors are checked on a mainnet fork, not by this mock.
contract MockMlDsa {
    fallback() external {
        bytes calldata input = msg.data;
        bool valid = false;
        if (input.length >= 1952 + 3309) {
            valid = uint8(input[1952]) == 0x42;
        }
        assembly {
            mstore(0, valid)
            return(0, 32)
        }
    }
}

/// @dev Accepts only one exact precompile input. Used to prove the harness forwards real vector bytes.
contract ExactMlDsa {
    bytes32 public immutable expected;

    constructor(bytes32 expected_) {
        expected = expected_;
    }

    fallback() external {
        bool valid = keccak256(msg.data) == expected;
        assembly {
            mstore(0, valid)
            return(0, 32)
        }
    }
}
