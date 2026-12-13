// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/// The Hall stores provenance. Rules governing gameplay and stats live off-chain.
contract HallOfEchoes is ERC721 {
    using Strings for uint256;

    struct Pick {
        uint104 dna;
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
        uint104 dna;
        uint48 atBlock;
        string en;
        string th;
    }

    struct First {
        address guest;
        uint104 dna;
        uint48 atBlock;
    }

    // One storage slot per marker, plus the replay index.
    struct Marker {
        address guest;
        uint48 atBlock;
        int8 x;
        uint8 y;
        uint8 floor;
        uint8 granted;
        bool lost;
        bool best;
    }

    struct Release {
        address to;
        uint48 atBlock;
    }

    address public immutable minter;
    mapping(uint104 => Birth) public birthOf;
    mapping(address => Dive) public bestDive;
    mapping(uint256 => Pick) private archive;
    uint256 private issued;
    uint256[] private listed;
    Dive[] private leaders;
    uint256 private constant BOARD = 32;
    mapping(uint64 => First) public firstOf;
    uint64[] private alloys;
    Marker[] private markers;
    mapping(address => mapping(bytes16 => uint256)) private markerIndex;
    mapping(uint256 => uint16) private distributed;
    mapping(uint256 => Release) private released;
    uint16 private constant DAILY_CAP = 144;

    error Unauthorized();
    error BadPick();
    error BadDive();
    error AlreadyEtched();
    error NotDeeper();
    error BadPageSize();
    error KnownAlloy();
    error KnownEnding();
    error BadRelease();

    constructor() ERC721("Let's Dig", "LDIG") {
        if (block.chainid != 25925) revert Unauthorized();
        minter = msg.sender;
    }

    modifier onlyMinter() {
        if (msg.sender != minter || block.chainid != 25925) revert Unauthorized();
        _;
    }

    /// A smoke-test pick is a real, owned NFT but never enters public pages.
    function etch(address guest, uint104 dna, string calldata en, string calldata th, bool test)
        external onlyMinter returns (uint256 id)
    {
        if (birthOf[dna].tokenId != 0) revert AlreadyEtched();
        _checkDNA(dna);
        _checkName(bytes(en));
        _checkName(bytes(th));
        id = ++issued;
        birthOf[dna] = Birth(guest, uint48(id), uint48(block.number));
        archive[id] = Pick(dna, en, th);
        if (!test) listed.push(id);
        _safeMint(guest, id);
    }

    /// Preserve the v1 bit pattern in the low 64 bits. The v2 header sits above twelve weights.
    function _slots(uint104 dna) private pure returns (uint256) {
        return dna <= type(uint64).max ? 4 : 12;
    }

    function _header(uint104 dna) private pure returns (uint256) {
        return dna >> (32 + _slots(dna) * 5);
    }

    function _ore(uint104 dna, uint256 id, uint256 slots) private pure returns (uint256) {
        return (dna >> (32 + (slots - 1 - id) * 5)) & 31;
    }

    function _checkDNA(uint104 dna) private pure {
        uint256 slots = _slots(dna);
        uint256 h = _header(dna);
        uint256 family = h >> 4; // First nibble is the rules version and the next is the tool form.
        if ((slots == 4 && family != 0x10) || (slots == 12 && (family < 0x20 || family > 0x22))) revert BadPick();
        if ((h & 15) == 0 || (h & 15) > 5) revert BadPick();
        uint256 total;
        for (uint256 i; i < slots; i++) total += _ore(dna, i, slots);
        if (total != 16) revert BadPick();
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
        if (guest == address(0) || floor > 36) revert BadDive();
        if (floor <= bestDive[guest].floor) revert NotDeeper();
        _record(guest, floor);
    }

    function _record(address guest, uint32 floor) private {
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

    /// Discoveries belong to proportions alone. v1 gets eight trailing zero weights.
    function discover(address guest, uint104 dna) external onlyMinter {
        if (guest == address(0)) revert BadPick();
        _checkDNA(dna);
        uint64 key = _slots(dna) == 4
            ? uint64((dna >> 32) & 0xfffff) << 40
            : uint64((dna >> 32) & 0xfffffffffffffff);
        if (firstOf[key].guest != address(0)) revert KnownAlloy();
        firstOf[key] = First(guest, dna, uint48(block.number));
        alloys.push(key);
    }

    /// One atomic ending. A depleted pool still records the position and any new safe best.
    function land(address guest, bytes16 id, int8 x, uint8 y, uint8 floor, bool lost, uint16 rare)
        external onlyMinter
    {
        if (guest == address(0) || id == bytes16(0) || x < -5 || x > 5 || y > 215 ||
            floor > 36 || floor <= y / 6 || (rare != 0 && floor < 32)) revert BadDive();
        if (markerIndex[guest][id] != 0) revert KnownEnding();
        uint256 day = block.timestamp / 1 days;
        uint16 left = DAILY_CAP - distributed[day];
        uint8 granted = uint8(rare < left ? rare : left);
        if (granted != 0) distributed[day] += granted;
        bool best = !lost && floor > bestDive[guest].floor;
        if (best) _record(guest, floor);
        markers.push(Marker(guest, uint48(block.number), x, y, floor, granted, lost, best));
        markerIndex[guest][id] = markers.length;
    }

    function markerOf(address guest, bytes16 id) external view returns (Marker memory marker) {
        uint256 index = markerIndex[guest][id];
        if (index != 0) return markers[index - 1];
    }

    function supply() external view returns (uint256 day, uint16 cap, uint16 remaining) {
        day = block.timestamp / 1 days;
        return (day, DAILY_CAP, DAILY_CAP - distributed[day]);
    }

    function releaseInfo(uint256 tokenId) public view returns (address guest, address holder, address to, uint48 atBlock) {
        Release storage r = released[tokenId];
        return (birthOf[archive[tokenId].dna].guest, _ownerOf(tokenId), r.to, r.atBlock);
    }

    /// The relayer pays, but can never choose a recipient. One release per token, even after a transfer back.
    function release(address guest, uint256 tokenId, address to, bytes calldata signature) external onlyMinter {
        if (guest == address(0) || to == address(0) || guest == to || to == address(this) ||
            released[tokenId].atBlock != 0 || _ownerOf(tokenId) != guest ||
            birthOf[archive[tokenId].dna].guest != guest) revert BadRelease();
        bytes memory message = bytes(string.concat(
            "Let's Dig|v1|25925|", Strings.toHexString(address(this)), "|", Strings.toHexString(guest),
            "|move|", tokenId.toString(), "|", uint256(archive[tokenId].dna).toString(), "|", Strings.toHexString(to)
        ));
        if (ECDSA.recover(MessageHashUtils.toEthSignedMessageHash(message), signature) != guest) revert Unauthorized();
        released[tokenId] = Release(to, uint48(block.number));
        _safeTransfer(guest, to, tokenId);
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

    function trail(uint256 offset, uint256 size) external view returns (
        uint256 totalFirsts, uint256 totalMarkers, First[] memory firsts, Marker[] memory endings
    ) {
        if (size == 0 || size > 32) revert BadPageSize();
        totalFirsts = alloys.length;
        totalMarkers = markers.length;
        firsts = new First[](_count(totalFirsts, offset, size));
        endings = new Marker[](_count(totalMarkers, offset, size));
        for (uint256 i; i < firsts.length; i++) firsts[i] = firstOf[alloys[totalFirsts - 1 - offset - i]];
        for (uint256 i; i < endings.length; i++) endings[i] = markers[totalMarkers - 1 - offset - i];
    }

    function _ink(uint104 dna) private pure returns (string memory) {
        string[12] memory tint = [
            "#50f6dc", "#ffca58", "#a9adff", "#ff78ac",
            "#ff9166", "#fff568", "#79ffac", "#ff5055",
            "#97bbff", "#d495ff", "#85ecff", "#fffbe6"
        ];
        uint256 slots = _slots(dna);
        uint256 top;
        for (uint256 i = 1; i < slots; i++) if (_ore(dna, i, slots) > _ore(dna, top, slots)) top = i;
        return tint[top];
    }

    function _sigil(uint104 dna) private pure returns (string memory) {
        // The upper forty bits are zero for the original v1 waveforms.
        uint64 x = uint64(uint256(dna) ^ (uint256(dna >> 64) * 0x9e3779b97f4a7c15));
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
        uint256 grade = _header(dna) & 15;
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

    function _attributes(uint104 dna) private pure returns (string memory) {
        uint256 slots = _slots(dna);
        uint256 h = _header(dna);
        string memory alloy;
        for (uint256 i; i < slots; i++) {
            alloy = string.concat(alloy, i == 0 ? "" : ",", _ore(dna, i, slots).toString());
        }
        return string.concat(
            '"version":', (h >> 8).toString(), ',"form":', ((h >> 4) & 15).toString(),
            ',"seed":', uint256(uint32(dna)).toString(), ',"grade":', (h & 15).toString(),
            ',"alloy":[', alloy, ']'
        );
    }

    function tokenURI(uint256 id) public view override returns (string memory) {
        _requireOwned(id);
        Pick storage p = archive[id];
        uint104 d = p.dna;
        string memory json = string.concat(
            '{"name":"', p.en, '","name_th":"', p.th, '","dna":"', uint256(d).toHexString(_slots(d) == 4 ? 8 : 13),
            '","description":"Forged at the Great Anvil. Listen before you dig.",', _attributes(d),
            ',"image":"data:image/svg+xml;base64,', Base64.encode(bytes(_sigil(d))), '"}'
        );
        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }
}
