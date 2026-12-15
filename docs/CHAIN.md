# The Hall of Echoes

The original Hall and its relay use only KUB Testnet 25925 and tKUB. DigDuet is separate. Its optional wallet transaction uses KUB Mainnet 96 and real gas.

## Mainnet challenge

Open [a new round](https://lets-dig.palmzamak2547.workers.dev/?song=mainnet&lang=en) or [the same puzzle on two devices](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&lang=en). Strike four times. Choose Play melody and repeat the sequence. Return to camp and dive. A correct answer extends the first scan once. The highest bonus wins if you play twice before diving. Daily scores stay independent.

1. The separate GET route in `server/chain/mainnet.ts` checks [KUB Mainnet](https://docs.kubchain.com/about-kub/connect-to-kub) chain ID 96. It reads 16 blocks behind the head. For the reference, inspect [block 37888936](https://kubscan.com/block/37888936).
2. After checking the Solana genesis hash, the server reads the [Clock sysvar](https://explorer.solana.com/address/SysvarC1ock11111111111111111111111111111111) with [getAccountInfo](https://solana.com/docs/rpc/http/getaccountinfo) at finalized commitment. It checks the sysvar owner and matches the slot in the account to the RPC context. That slot selects the [block](https://solana.com/docs/rpc/http/getblock) for a new melody and bounds replays such as [slot 481659466](https://explorer.solana.com/block/481659466). Both block hashes feed one call on KUB. This public Solana account is read-only. The game performs no cross-chain settlement or on-chain verification of Solana consensus.
3. Read Transfer events from [Bridged Tether USD](https://kubscan.com/token/0x21CdC3706B8C7B1836Df0E533Dd884069521350B) over 5,000 KUB blocks ending at the chosen block. Ignore mint, burn and zero amounts. Pick the highest block, then highest log index. The reference uses [this public event](https://kubscan.com/tx/0xef9329a3093df2215a72248d3dacf5108eae43e5a2228eb938da090e2ad29448) at index 1 for 72.150229 USDT. The player never pays. One bonus tile comes from the melody. A positive transfer adds one tile through 25 USDT, two through 50, or three above 50. The reference grants **four extra tiles** and no extra charges.
4. `mainInput` in `src/chain/main-song.ts` appends tagged Solana and USDT data to the KUB block hash bytes. KUB executes SHA-256 through `eth_call` at precompile 0x02. Both server and browser check the digest with Web Crypto. The first four bytes `2d 41 2d c7` select **D4 G4 C4 E4** or **2 4 1 3** using the gem rule below. The browser verifies the arithmetic and relies on the server for RPC provenance.

Use `npm run kub:mainnet` to repeat the direct reads, check the USDT receipt and compare the recording. Add `-- --public` to compare the hosted route too. Run `npm run test:song` for offline tests. A fresh round may omit unavailable USDT data. Shared rounds require the exact requested inputs. A new round can repeat within the 15 second cache. A QR contains public coordinates only.

The edge caches a recent finalized slot for 60 seconds and that exact slot for 24 hours. If the Solana RPCs fail, a new round can use the independently checked reference slot 481659466. Only that specific slot has a bundled copy. The game labels reused inputs as cached or saved. KUB still needs to compute the digest and supply the required events for a bonus. If KUB fails or another requested slot is unavailable, the whole round becomes a labelled practice example with no new bonus.

The Worker reads [PublicNode](https://solana.publicnode.com/) first. If the transport is unavailable, it restarts at the [Solana RPC](https://solana.com/docs/references/clusters) within the same four seconds. Invalid genesis and block data fail closed. No player identifier is included in the reads.

## DigDuet

[Play the confirmed duet](https://lets-dig.palmzamak2547.workers.dev/?song=k37894262-s481659466-u&duet=0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18&lang=en) and compare the [receipt](https://kubscan.com/tx/0xf0451bbc7dbbdd8881fe3f0ff7e30215351d4f533cf8153c127bc4c86c0c8b18) to [project.json](../public/project.json). The KUB Wallet smart account wraps this call. The Engraved event was emitted by `0x730d07B1757Fa74D30CBaAeb1A2DE11Ed5BA23c0` in block 37894303. The source block for the music is 37894262. Its notes are 1 3 1 2 and its bonus is two tiles. Verify both networks, the receipt, runtime and state with `npm run verify:project -- --live`. This read needs no signing key.

The older practice example below uses a different block and melody.

[Play the four notes](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&lang=th). No wallet request appears on entry. Match them to extend your first Ping on the next dive. Open **Melody card** to save a picture or share the puzzle. Friends can play for free and earn their own bonus. Only verified receipts add a duet to the link. To save a melody on KUB, choose **Check gas before saving on KUB**. Review the account, contract and gas fee before approving a zero-value call. Cancelling keeps your bonus. Daily and recorded rounds have no save option.

On a computer with Chrome, run `node --import tsx scripts/chain/card-check.ts` to play the public guest challenge and save `work/verification/melody.png`. Scan the picture on a second phone. Both devices should show block 37888936 and the same four notes. This check never connects a wallet.

The contract [DigDuet](../contracts/DigDuet.sol) stores the first miner and participant count for each digest, with one engraving per address. Each event publishes the miner, digest, height, slot, USDT input flag and four notes. The contract checks the notes against the supplied digest. The browser checks the public inputs. Treat this as a collectible arrangement. It does not certify a score or transfer tokens.

A confirmed receipt enables a QR invitation. A friend who repeats the melody gets an extra harmony without signing. Wait for a second block before sharing. Reopen the same song on the original device to check a pending transaction. A missing response is never permission to sign twice.

For a reproducible check after installing dependencies, replace the example argument with an actual engraving transaction hash. The contract address in the code is an expected target. Always verify the runtime and event before claiming deployment.

```sh
node --import tsx scripts/chain/duet-compile.ts
npm run test:chain
node --import tsx scripts/chain/duet-proof.ts GAME_TRANSACTION_HASH k37888936-s481659466-u
```

Open the [team round](https://lets-dig.palmzamak2547.workers.dev/?song=k37888936-s481659466-u&team=1&lang=en) in the wallet browser if available. Tap the anvil four times, play the melody and tap **2 4 1 3**. Choose **Connect KUB Wallet**. When the app announces `com.kubwallet` over EIP-6963, the prompts stay in the same browser. A team link never signs anything on its own.

The first player creates the contract through the deterministic deployment proxy. A separate approval saves the melody. Check the final wallet fee and cancel above 0.05 KUB per step. Use **Copy contract** and **Copy game tx** after the game verifies the event. The gas estimate and wallet balance are refreshed for each review. A fresh lookup checks the target before signing.

For external browsers, set `VITE_WALLETCONNECT_PROJECT_ID` to the public Reown project ID before building. Allow the exact game origin in Reown. Localhost pairing alone cannot prove that the public domain is authorized. Test the live phone link up to the app prompt without signing. In this mode, return to the same tab after each approval. The nine second timeout applies only to opening the relay. It never retries a signature.

If the browser closes, reopen the same round on the same device. The game can recover a recent engraving from the last 500 blocks for the connected address. Check wallet history before clearing an interrupted request. Never count the proxy address, a funding transfer or a deployment receipt as an engraving. The two supported deployment paths are alternatives. Once either is live, use it and do not deploy again.

The verifier rejects the wrong chain, bytecode, song, reverted receipts, a deployment hash and missing state. The wallet connector uses injected EIP-6963 or EIP-1193 providers. The [CUVETSMO project](https://github.com/cuvetsmo/cuvetsmo-web3) informed the guest-first connection flow. Its Base Sepolia accounts and Privy configuration remain separate. Use the wallet's own browser on phones without an injected provider.

## Testnet

## Block melody

Open [the latest challenge](https://lets-dig.palmzamak2547.workers.dev/?song=live) or [the reference round](https://lets-dig.palmzamak2547.workers.dev/?song=37393428) in a fresh tab. Strike the anvil four times. In an existing game, return to camp and open the Hall. A link never cancels an active dive. A phone can scan the desktop QR to play the same height. The link carries only the block number.

With no deployed Hall, the first tab turns a block into a memory game. With a deployed Hall, an ordinary visit opens the records. An explicit song link still opens the challenge. **Picks & records** returns to the contract view. Before enabling a Hall on an older Worker, promote a client containing this switch and verify both links. The fixture in `tests/edge.test.ts` checks this path with a simulated contract response and a cached page.

1. [The server](../server/chain/rpc.ts) checks chain 25925 and the current height. For a replay it requests the chosen block, rejecting future heights. It reads the block hash with `eth_getBlockByNumber`, then uses `eth_call` to pass those 32 bytes to the SHA-256 precompile at address 2. This is a read. No transaction, minted asset, score or fee is involved.
2. [The client and server](../src/chain/song.ts) each check the digest with Web Crypto. This checks consistency, not independent consensus. Use the block link to compare the hash on KUBScan. A reorganization can change a recent height. A matching hash always plays the same phrase.
3. Take the first four digest bytes in order. Each byte indexes the available keys modulo their count, omitting the previous note. For [block 37393428](https://testnet.kubscan.com/block/37393428) the bytes are `82 7a db e4` in hex. With C4 D4 E4 G4, the answer is E4 G4 C4 D4, keys **3 4 1 2**. Run `npm run kub:check` to compare the live hash, digest and notes against this recording.
4. [The audio clock](../src/audio/index.ts) plays the tuned ElevenLabs samples `ore0`, `ore4`, `ore1` and `ore2` from the [manifest](../public/audio/manifest.json). [The Hall](../src/ui/block.ts) lights the matching gems, even with audio muted. No ElevenLabs request runs during a round.

If the node cannot be reached, the game labels the reference recording and keeps it separate from the live height. A failed digest cannot count as a live song. `npm run test:song` covers the recorded phrase, wrong network, malformed data, offline behavior and read-only boundary. The following instructions concern the separate engraving contract.

On 14 December 2026 in Bangkok the generated relayer listed in the private operator report held 0 tKUB. This run made no public deployment, source verification, etch, discovery, landing or transfer. Public gas spent was zero. The offline build keeps gameplay available and shows the chain status. Every successful transaction in the automated tests belongs to a disposable local Anvil chain.

## Check the network without a transaction

Run `npm run kub:check`. It checks the network and reads a specific block. With no deployment it asks the KUB node to run each constructor through `eth_call` and reports the returned code size. With an existing deployment it checks the Hall minter against the configured address. A successful read does not create an NFT. Gas and balance output is an estimate and a snapshot. Recheck both before deploying.

On the website, enter the Hall or press Refresh to see a block link when etching is paused and no Hall data exists. The read-only path checks chain ID 25925 before requesting the block number. This block is separate from the receipt of a specific pick. A missing or invalid response leaves the queue untouched.

## Bring the Hall online

1. Use Node 24 and run `npm ci --include=dev` in the repository root. Keep the local server's `.env` private. On the original laptop that file already holds the generated key. For a new installation, supply a funded **testnet-only** key as `KUB_DEPLOYER_PRIVATE_KEY`. Keep it out of client variables. The same address deploys and relays.
2. Confirm that the intended address has tKUB. Leave `LETSDIG_OFFLINE` unset or set it to `0`. Set `KUB_DAILY_TKUB_CAP` to a positive decimal allowance covering the estimated fees within your budget. Run `npm run deploy`. This first runs the local contract suite. A small probe checks chain ID, Paris bytecode and a legacy transaction before the Hall goes up. The CLI prints local gas samples priced at the node’s current quote, submits exact compiler input to KUBScan, writes the deployment to `contracts/deployment.json` and prints direct explorer links.
3. Run `npm run verify:chain` for the on-chain part of `npm run verify:live`. It mints a hidden test hammer made from all twelve ores to the relayer. The check reads back the receipt, ownership, two names, DNA, decoded fields, SVG and World First state. A fixed test vector per deployment makes repeats idempotent. The combined command also exercises audio.
4. Run `npm run stage` with the same server environment and working directory. Keep the same browser profile, host and port to retain the guest identity. The server reads the public deployment file at runtime. Use [Story mode](http://127.0.0.1:4317/?stage=0) to confirm a safe unassisted dive, its marker and personal best, a forge discovery and a public etch. Open the receipt in KUBScan and scan the displayed QR. The public Hall starts empty, even after the hidden smoke test.

If KUBScan is still indexing, rerun `npm run deploy` without flags. It rechecks the existing addresses without another mint or deployment. A failed verification exits nonzero. The script saves the standard JSON input under `work/chain/<address>.json` for diagnosis. For a **new**, empty Hall run `npm run deploy -- --fresh`. This spends deployment gas and installs a new address. The previous contract and its tokens stay on-chain. Pending requests already bound to the previous deployment cannot cross to the new one.

## What the player authorizes

Each browser profile generates an unfunded guest identity in origin-scoped storage. A guest signs one EIP-191 message binding operation, network, deployment and guest. Players need no extension or tKUB. Clearing site data can permanently disconnect the guest from its NFTs and queued work. Keep this identity for testnet use only.

- **World Firsts** in unassisted Story play register a forge independently of an etch. A single 60-bit key packs twelve five-bit quantities. An original recipe gets eight trailing zeroes. Grade, form, seed, name and rule version cannot create another first. The first transaction included on the canonical chain wins. A queued offline forge can lose the race. The winning guest, representative DNA and block remain in the Hall. A hidden mint, Stage forge or assisted run never claims a first through the game.
- **Dive sites** use one signed request for a real Story ending. The contract accepts a nonzero 16-byte ID scoped to the guest, x from −5 to 5, y from 0 to 215 and deepest floor 1 to 36 at least as deep as the ending row. Both lost and safe dives leave a marker. Only deeper safe endings update the personal best. The board displays 32 leaders and keeps earlier arrivals ahead on ties. Every guest retains their best. The old `record` operation still accepts queued unassisted bests.
- **Last Light** is allocated atomically with that marker. At floor 32 or deeper, the request can include the number of rare units banked. One Hall allocates at most 144 per UTC day across all guests. The contract takes the day from the transaction block timestamp. A late retry can settle on a different day. Partial and zero allocations preserve the marker and any new record. Replaying the same ending returns its original allocation without spending today's supply.
- **Game inventory** holds requested ore outside spendable stock until the current guest and deployment have a confirmed, revalidated allocation. A shortfall becomes Sleep Quartz, preserving flawless quantity. A rejected claim grants no Last Light. The game applies each pending ID once. An installation without a Hall uses a separate local practice balance. Linking a deployment replaces that balance. A network outage leaves a linked claim pending.
- **Etch** mints the ERC-721 to the guest. The packed DNA is unique. Rerolling the name picks one of 32 generated spellings before submission. A retry with another counter returns the original token. No hidden test pick appears in public listings.
- **Move to my wallet** is an explicit, irreversible testnet release. From a confirmed pick's birth screen, type a personal KUB Testnet wallet address, review it and confirm ownership. Lowercase and valid EIP-55 spellings are accepted. The zero address, current guest and Hall are refused. The game cannot prove control of the destination, so check the address on the review screen. The guest signs the specific chain, Hall, token ID, DNA and destination. The contract verifies that signature, original recipient and current ownership, then performs a safe ERC-721 transfer. One release is allowed for the token's lifetime, even after an ordinary transfer back. The recipient retains standard ERC-721 control. A definite receiver refusal permits a fresh human decision. An uncertain submission retries only the same authorization.

## Recovery and trust

The same-origin Node relay checks signatures, field bounds and deterministic bilingual names. It rate-limits by peer, guest and process. It rejects arbitrary names, private test flags and out-of-schema fields. It trusts the game for skill, run history and ore counts. A modified client could misreport those facts. The on-chain limits enforce allocation, uniqueness and ownership. They do not provide anti-cheat or prove the recipient's identity.

The browser persists the queue, last page and receipts. If storage is denied or full, the pick screen warns that the queue lives only in the current tab. Keep the tab open and free space without clearing this site's data. A successful retry saves the pending jobs and removes the warning. The client retries on reconnect and every 18 seconds, prioritizing explicit etches and releases. The server journals signed bytes **before** broadcast. A restart checks previous chain state and can recover a missing response from its recorded block without a log scan. The server can rebroadcast the same bytes after an interruption. A transfer found in storage without an approval is never signed automatically.

A public confirmation requires a successful receipt in the canonical block plus one successor. Anvil mines on demand and uses a single block. The client rechecks recent block hashes and verifies restored receipts in batches of eight against the transaction, winning guest or owner, and contract state. This covers non-record landings, prior discoveries and releases. Pending reads remain visibly cached. A changed canonical hash requeues the same operation. Deep reorganizations can change a winning discovery or ore allocation. The local save cannot roll back ore already delivered or spent, so one successor is a practical demo threshold with residual reorganization risk.

## Deployment and operation

| Setting or file | Role |
| --- | --- |
| `KUB_DEPLOYER_PRIVATE_KEY` | Server and deployment process only. 32-byte hex, optional 0x prefix. |
| `KUB_DAILY_TKUB_CAP` | Shared daily testnet gas allowance, in decimal tKUB with up to 18 fractional digits. Missing, zero and invalid settings disable new spending. |
| `LETSDIG_OFFLINE=1` | Disables all public chain traffic. The isolated local test harness still works. |
| `contracts/deployment.json` | Public addresses, receipts, compiler fingerprints, source status and minimum reserve. Generated by deployment. |
| `.local/kub/` | Private persistent volume with the signer journal, original balance, pending signed transaction and successful transaction hashes. Keep it outside the static root. |
| `src/chain/index.ts`, `src/chain/guest.ts` | Browser gateway and replaceable guest signing implementation. |
| `server/chain/` | Network guard, same-origin routes, journal, rate limits, receipts and paginated reads. |
| `tests/chain/harness.ts` | Starts a private, ephemeral loopback node for the automated Chrome lap. No production route enables this. |

Use one Node writer for this account, including on a cloud VM. Persist its private volume and deployment file between releases. Keep static assets and `/api/` on the same origin. An ordinary LAN deployment needs an explicit server option. No public RPC URL or chain ID is accepted from a client. The signer checks the node again immediately before signing and broadcasting. Any other network fails closed.

The ledger protects at least half the original balance, rounded up to the next wei. It checks the worst-case charge at the node's current gas price using an estimated gas limit plus 15% and 5,000 gas. Preserve the journal during an outage. A second process using the same folder sees a busy lock and retries. An offline or unfunded signer leaves the game playable. A deployed Hall remains readable without a signer while the RPC is reachable.

The probe, deployment, verification etch and player relay also share a daily gas cap. The journal reserves the full maximum fee before broadcasting. A confirmed or reverted transaction replaces its reservation with the actual fee. An unresolved transaction keeps its hold across midnight. A replaced nonce with no verifiable receipt consumes the full reservation. Usage resets at midnight in Bangkok, separate from the UTC supply reset. A damaged journal or a missing journal for the installed signer pauses new writes. Keep the signer, deployment file and private volume together and see the [operations guide](OPERATIONS.md) for recovery.

At the sample price of 30 gwei below, the probe, deployment and hidden etch total 0.13528578 tKUB before any player writes. A daily allowance of `0.20` tKUB is one example for that setup. Recheck the current quote, gas limits, remaining allowance and half-balance floor before funding or signing.

## Data and reproducibility

`contracts/HallOfEchoes.sol` uses OpenZeppelin ERC-721 5.4.0. Solidity 0.8.28 compiles for Paris with 200 optimizer runs. The current ABI takes `uint104` for both DNA versions. An older deployment without the new trail, allocation and release views needs a new contract. The original guest identity, offline jobs created before first deployment and v1 sigils stay valid in the game.

| Rules | Canonical key after 0x | Tool forms | Ore positions in ascending ID order |
| --- | --- | --- | --- |
| v1 | 16 lowercase hex digits | Pick | 0 to 3 |
| v2 | 26 lowercase hex digits | Pick, drill, hammer | 0 to 11 |

From high to low each value contains 4 bits for version, 4 for form, 4 for grade, 5 per ore and 32 for the seed. Ore weights sum to 16. A v1 key retains its original width. The v2 renderer mixes the high 40 bits into the original 64-bit waveform generator, so the first ores, grade and form all affect the 21 bars. The contract returns UTF-8 JSON with an embedded SVG. The browser independently draws identical waveform bytes from the same DNA. `src/core/dna.ts` owns gameplay stats.

`page(offset,size)` reads newest public picks with current owners and deepest dives. `trail(offset,size)` reads newest World Firsts and ending markers. Both views cap requests at 32 rows per collection. The client takes eight at a time and pins each page sequence to one block. The `supply()` call follows the latest head while browsing, so a historical page still displays the available allocation. No explorer index, transaction log scan or remote metadata server is required.

`npm run test:chain` uses isolated Anvil nodes running Paris. It covers every v1 grade and alloy combination (4,845) and every v2 one- or two-ore mixture across grades and forms (15,030). Local transactions check on-chain JSON and waveform parity for every dominant ore, all forms and a twelve-ore recipe. Other tests cover mixed-version offline queues, the 36th floor, signatures, invalid encodings, wrong-network refusal, transfers, hidden tests, pagination, rankings, lost acknowledgements, reorgs, duplicate submissions, gas reserves and fresh deployment. The Tier B suite also exercises a 14-receipt restore, grant correction, cross-guest partial and exhausted supply, the UTC boundary, competing discoveries after reorganization, receiver refusal and release replay after an ordinary transfer back. Explorer request construction and confirmation parsing are tested offline. Actual public source verification still needs testnet funds.

| Paris estimates in `scripts/chain/estimate.ts` | Gas used | Cost if 30 gwei, tKUB |
| --- | ---: | ---: |
| Probe | 78,931 | 0.00236793 |
| Hall deployment | 4,180,738 | 0.12542214 |
| Hidden twelve-ore etch | 249,857 | 0.00749571 |
| First public v2 etch after smoke | 278,360 | 0.00835080 |
| World First | 114,371 | 0.00343113 |
| Safe best with Last Light | 184,147 | 0.00552441 |
| Signed wallet release | 111,109 | 0.00333327 |
| **Sample total** | **5,197,513** | **0.15592539** |

Separate dive variants cost 80,823 gas for a subsequent ordinary marker, 81,981 for a lost ending with a partial allocation and 89,787 for a legacy personal best. The Paris build uses 19,437 bytes of creation code and 18,873 bytes at runtime.

Gas varies by calldata, name length, storage and leaderboard position. The right column applies the observed public gas price to local samples. These figures are estimates only.

- [Network reference](https://docs.kubchain.com/about-kub/connect-to-kub)
- [KUB Testnet RPC](https://rpc-testnet.bitkubchain.io)
- [KUBScan compiler options](https://testnet.kubscan.com/api/v2/smart-contracts/verification/config)
- [Blockscout standard-input route](https://github.com/blockscout/blockscout/blob/master/apps/block_scout_web/lib/block_scout_web/routers/smart_contracts_api_v2_router.ex)
- [Blockscout upload format](https://github.com/blockscout/blockscout/blob/master/apps/explorer/lib/explorer/smart_contract/solidity/publish_helper.ex)
