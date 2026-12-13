// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";

/// The Hall stores provenance. Rules governing gameplay and stats live off-chain.
contract HallOfEchoes is ERC721 {
    using Strings for uint256;

    struct Pick {
        uint64 dna;
        string en;
        string th;
    }

    struct Birth {
        address guest;
        uint48 tokenId;
        uint48 atBlock;
    }

    struct Dive {
        address guest;
        uint32 floor;
        uint64 atBlock;
    }

    struct Exhibit {
        uint256 tokenId;
        address holder;
        uint64 dna;
        uint48 atBlock;
        string en;
        string th;
    }

    address public immutable minter;
    mapping(uint64 => Birth) public birthOf;
    mapping(address => Dive) public bestDive;
    mapping(uint256 => Pick) private archive;
    uint256 private issued;
    uint256[] private listed;
    Dive[] private leaders;
    uint256 private constant BOARD = 32;

    error Unauthorized();
    error BadPick();
    error AlreadyEtched();
    error NotDeeper();
    error BadPageSize();

    constructor() ERC721("Let's Dig", "LDIG") {
        if (block.chainid != 25925) revert Unauthorized();
        minter = msg.sender;
    }

    modifier onlyMinter() {
        if (msg.sender != minter || block.chainid != 25925) revert Unauthorized();
        _;
    }

    /// A smoke-test pick is a real, owned NFT but never enters public pages.
    function etch(address guest, uint64 dna, string calldata en, string calldata th, bool test)
        external onlyMinter returns (uint256 id)
    {
        if (birthOf[dna].tokenId != 0) revert AlreadyEtched();
        // Version 1, form 0. Four five-bit weights in ore ID order.
        uint256 grade = (dna >> 52) & 15;
        if (dna >> 56 != 0x10 || grade == 0 || grade > 5) revert BadPick();
        if (_ore(dna, 0) + _ore(dna, 1) + _ore(dna, 2) + _ore(dna, 3) != 16) revert BadPick();
        _checkName(bytes(en));
        _checkName(bytes(th));
        id = ++issued;
        birthOf[dna] = Birth(guest, uint48(id), uint48(block.number));
        archive[id] = Pick(dna, en, th);
        if (!test) listed.push(id);
        _safeMint(guest, id);
    }

    function _checkName(bytes calldata value) private pure {
        if (value.length == 0 || value.length > 128) revert BadPick();
        for (uint256 i; i < value.length; i++) {
            uint8 c = uint8(value[i]);
            if (c < 32 || c == 34 || c == 92) revert BadPick();
        }
    }

    /// Every guest keeps a personal best. Ranking work is bounded at 32 entries.
    function record(address guest, uint32 floor) external onlyMinter {
        if (guest == address(0) || floor <= bestDive[guest].floor) revert NotDeeper();
        Dive memory next = Dive(guest, floor, uint64(block.number));
        bestDive[guest] = next;
        uint256 i;
        // A new best can only move this guest upward, never downward.
        while (i < leaders.length && leaders[i].floor >= floor) i++;
        if (i == BOARD) return;
        for (; i < leaders.length; i++) {
            Dive memory prior = leaders[i];
            leaders[i] = next;
            if (prior.guest == guest) return;
            next = prior;
        }
        if (leaders.length < BOARD) leaders.push(next);
    }

    /// Newest public picks and highest dives. Use one block tag when paging.
    function page(uint256 offset, uint256 size) external view returns (
        uint256 totalPicks, uint256 totalDives, Exhibit[] memory picks, Dive[] memory dives
    ) {
        if (size == 0 || size > 32) revert BadPageSize();
        totalPicks = listed.length;
        totalDives = leaders.length;
        picks = new Exhibit[](_count(totalPicks, offset, size));
        dives = new Dive[](_count(totalDives, offset, size));
        for (uint256 i; i < picks.length; i++) {
            uint256 id = listed[totalPicks - 1 - offset - i];
            Pick storage p = archive[id];
            picks[i] = Exhibit(id, ownerOf(id), p.dna, birthOf[p.dna].atBlock, p.en, p.th);
        }
        for (uint256 i; i < dives.length; i++) dives[i] = leaders[offset + i];
    }

    function _count(uint256 total, uint256 offset, uint256 size) private pure returns (uint256) {
        if (offset >= total) return 0;
        return total - offset < size ? total - offset : size;
    }

    function _ore(uint64 dna, uint256 id) private pure returns (uint256) {
        return (dna >> (47 - 5 * id)) & 31;
    }

    function _ink(uint64 dna) private pure returns (string memory) {
        uint256 top;
        for (uint256 i = 1; i < 4; i++) if (_ore(dna, i) > _ore(dna, top)) top = i;
        if (top == 0) return "#50f6dc";
        if (top == 1) return "#ffca58";
        if (top == 2) return "#a9adff";
        return "#ff78ac";
    }

    function _sigil(uint64 dna) private pure returns (string memory) {
        uint64 x = dna;
        string memory bars;
        for (uint256 i; i < 26; i++) {
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            if (i < 5) continue;
            uint256 h = 5 + (x % 46) * (i < 15 ? i - 3 : 27 - i) / 10;
            bars = string.concat(bars, "M", (38 + 9 * (i - 5)).toString(), " ", (128 - h).toString(), "v", (2 * h).toString());
        }
        string memory marks;
        uint256 grade = (dna >> 52) & 15;
        for (uint256 i; i < grade; i++) {
            marks = string.concat(marks, "M", (128 + 12 * i - 6 * (grade - 1)).toString(), " 207v1");
        }
        string memory ink = _ink(dna);
        return string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">',
            '<circle cx="128" cy="128" r="124" fill="#07131d" stroke="', ink, '" stroke-width="4"/>',
            '<circle cx="128" cy="128" r="110" stroke="', ink, '" stroke-opacity=".36" stroke-dasharray="2 6"/>',
            '<path d="M128 31l12 13-12 13-12-13zM82 44h22m48 0h22" stroke="#fff3cf" stroke-width="3"/>',
            '<path d="', bars, '" stroke="', ink, '" stroke-width="6" stroke-linecap="round"/>',
            '<path d="', marks, '" stroke="#fff3cf" stroke-width="6" stroke-linecap="round"/></svg>'
        );
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        Pick storage p = archive[id];
        uint64 d = p.dna;
        string memory meta = string.concat(
            '{"name":"', p.en, '","name_th":"', p.th, '","dna":"', uint256(d).toHexString(8),
            '","description":"Forged at the Great Anvil. Listen before you dig.",',
            '"version":1,"form":0,"seed":', uint256(uint32(d)).toString(), ',"grade":', uint256((d >> 52) & 15).toString()
        );
        string memory json = string.concat(meta,
            ',"alloy":[', _ore(d, 0).toString(), ',', _ore(d, 1).toString(), ',', _ore(d, 2).toString(), ',', _ore(d, 3).toString(),
            '],"image":"data:image/svg+xml;base64,', Base64.encode(bytes(_sigil(d))), '"}'
        );
        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }
}
