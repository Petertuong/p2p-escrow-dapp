// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {P2PEscrow} from "../../src/P2PEscrow.sol";

/// @notice A malicious buyer that tries to call withdraw() again while it is
///         still receiving ETH from the first withdraw() (a reentrancy attack).
contract ReentrantBuyer {
    P2PEscrow public escrow;

    constructor(P2PEscrow _escrow) {
        escrow = _escrow;
    }

    function createAndCancel(address seller, address arbiter) external payable {
        uint256 id = escrow.createDeal{value: msg.value}(seller, arbiter, address(0), msg.value, 1 days, 1 days);
        escrow.cancel(id);
    }

    function attack() external {
        escrow.withdraw(address(0));
    }

    receive() external payable {
        escrow.withdraw(address(0)); // re-enter
    }
}
