// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// One signature per wallet and melody on KUB. Clients reconstruct the digest
/// from the public replay coordinates before showing a matching duet.
/// The notes are public. This is a guestbook, not proof of skill or a bridge.
contract DigDuet {
    struct Duet {
        address firstMiner;
        uint96 miners;
    }

    mapping(bytes32 digest => Duet) public duets;
    mapping(address miner => mapping(bytes32 digest => bool)) private joined;

    event Engraved(
        address indexed miner, bytes32 indexed digest,
        uint64 height, uint64 slot, bool flow, uint16 notes
    );

    error WrongChain();
    error InvalidSong();
    error WrongNotes();
    error AlreadyEngraved();

    constructor() {
        if (block.chainid != 96) revert WrongChain();
    }

    function hasEngraved(address miner, bytes32 digest) external view returns (bool) {
        return miner != address(0) && (duets[digest].firstMiner == miner || joined[miner][digest]);
    }

    /// A slot of zero omits Solana. Flow includes the USDT event in the replay.
    function engrave(uint64 height, uint64 slot, bool flow, bytes32 digest, uint16 notes) external {
        if (block.chainid != 96) revert WrongChain();
        if (height < 10_000_000 || height > 99_999_999_999 || height >= block.number ||
            (slot != 0 && (slot < 10_000_000 || slot > 99_999_999_999)) || digest == bytes32(0)) {
            revert InvalidSong();
        }
        if (notes != phrase(digest)) revert WrongNotes();

        // The first miner and count fit in one slot. Only subsequent players
        // need a separate membership marker. A duet never takes custody of funds.
        Duet storage song = duets[digest];
        if (song.miners == 0) {
            duets[digest] = Duet(msg.sender, 1);
        } else {
            if (song.firstMiner == msg.sender || joined[msg.sender][digest]) revert AlreadyEngraved();
            joined[msg.sender][digest] = true;
            ++song.miners;
        }
        emit Engraved(msg.sender, digest, height, slot, flow, notes);
    }

    // Mirror src/chain/song.ts. The first byte picks one of four keys.
    // Each later byte picks one of the three keys besides the previous one.
    function phrase(bytes32 digest) private pure returns (uint16 notes) {
        unchecked {
            uint16 previous = 1 + uint8(digest[0]) % 4;
            notes = previous;
            for (uint256 i = 1; i < 4; ++i) {
                uint16 key = 1 + uint8(digest[i]) % 3;
                if (key >= previous) ++key;
                notes = notes * 10 + key; // At most 4444.
                previous = key;
            }
        }
    }
}
