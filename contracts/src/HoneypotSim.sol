// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IUniswapV2Router02, IERC20Minimal} from "./interfaces/IUniswapV2Router02.sol";

interface IERC20Approve {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @notice Read-only buy, approve, and sell probe. Called with eth_call and a code override.
/// Never deployed for the verdict path. Returns tokens bought, native received back, and whether the sell succeeded.
contract HoneypotSim {
    function probe(address router, address token, uint256 amountIn)
        external
        payable
        returns (uint256 bought, uint256 nativeBack, bool sold)
    {
        address wokb = IUniswapV2Router02(router).WETH();
        address[] memory buyPath = new address[](2);
        buyPath[0] = wokb;
        buyPath[1] = token;

        IUniswapV2Router02(router).swapExactETHForTokensSupportingFeeOnTransferTokens{value: amountIn}(
            0,
            buyPath,
            address(this),
            block.timestamp
        );
        bought = IERC20Approve(token).balanceOf(address(this));
        if (bought == 0) return (0, 0, false);

        IERC20Approve(token).approve(router, bought);

        address[] memory sellPath = new address[](2);
        sellPath[0] = token;
        sellPath[1] = wokb;

        uint256 beforeBal = address(this).balance;
        try this.sell(router, sellPath, bought) {
            nativeBack = address(this).balance - beforeBal;
            sold = nativeBack > 0;
        } catch {
            sold = false;
            nativeBack = 0;
        }
    }

    function sell(address router, address[] calldata path, uint256 amount) external {
        require(msg.sender == address(this), "self");
        ISellRouter(router).swapExactTokensForETHSupportingFeeOnTransferTokens(
            amount,
            0,
            path,
            address(this),
            block.timestamp
        );
    }

    receive() external payable {}
}

interface ISellRouter {
    function swapExactTokensForETHSupportingFeeOnTransferTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external;
}
