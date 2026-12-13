// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// A single low-cost check before deploying the ERC-721.
contract Probe {
    function network() external view returns (uint256) {
        return block.chainid;
    }
}
