# Resuming a dig

The game stores progress in the current browser profile on this site. Story, each UTC Daily mine and Stage have separate saves. A return to camp keeps the kit and the opening ritual. An interrupted Story or Daily action can resume at its saved point. Time underground and forge beats stay on the simulation clock while the game is closed.

## Carry progress to a new browser

1. Open settings in Story or Daily and copy the progress code. Keep a recent copy outside the browser, especially in an embedded browser that may clear storage.
2. On the new device, open the same mode. A Daily code requires the matching UTC map. Copy out any progress you want to keep in that slot first.
3. Paste the whole code and confirm replacement. Check the inventory and the current activity before closing the old page. Whitespace in a pasted code is harmless.

A code replaces the selected save in full. It never adds two inventories together. It carries the shaft, supplies, geodes, picks and interrupted action. The imported profile stays **assisted** through later visits. Its history earns no public records, automatic World Firsts or shared supply. Available Last Light in the copy is practice stock.

The guest identity, keys, addresses, pending claims, signed jobs, receipts and token ownership stay with the original browser. Finish any pending Last Light claim in the destination save before replacing it. Clearing site data can disconnect a guest permanently. A progress code cannot recover a wallet. See [KUB Testnet and guest identity](CHAIN.md).

## When something interrupts play

| Situation | What to do |
| --- | --- |
| The tab closes during a dive, ascent, forge or geode | Reopen the same site, browser profile and mine. Continue from the last complete checkpoint. |
| Another tab is playing | Keep one tab open for this mine. Close the others, then reload the page that reported a conflict. |
| Storage is blocked or full | Keep this page open and copy a progress code before leaving. Allow site storage or free space. Check the most recent save before importing. |
| The game repairs a save | Inventory and completed transactions can survive an unreadable action. Check the kit and start from the surface. |
| The profile itself is unreadable | A fresh profile starts in that slot. Restore a saved code if available. |
| A code fails to import | Copy the complete text again and check the mode and Daily date. The current save stays in place. |

Stage retains the rehearsal profile. Presenter jumps and the idle tour never create resumable runs or portable codes.

## Storage and verification

- The original `letsdig.story.v1`, `letsdig.daily.YYYY-MM-DD.v1` and `letsdig.stage.v1` keys remain valid. The old four-ore format is migrated by the core profile reader. Ordinary camp profiles keep their original JSON shape.
- One storage write includes the profile and any active action. Banking removes that action, and quenching stores the finished tool together with the paid ore cost. A checksum ties an interrupted action to its slot and inventory. Restoring it never replays the previous page’s event queue.
- The mine is regenerated from the original seed, cleared cells and seals. A checkpoint preserves the renewing shallow rows, current seal faces, sparse damage and sonar flashes. Enemy position, held ore, echoes in flight, ascent air, hit timers, forge score and geode contents are restored separately. Buttons, held keys, microphones and device settings stay on their own page.
- During play, changed actions schedule an idle save. Timed phases also sample every half-second of game time. Identical saves skip writes. Commit points and page lifecycle boundaries can flush synchronously. A forced process kill can lose changes since the most recent successful write.
- Web Locks select a writer per slot where available. Older WebViews use a per-visit writer stamp. Both paths compare the last complete value before overwriting it. The fallback has no cross-process transaction guarantee.
- The portable format starts with `LD1.`, then a CRC32 checksum and URL-safe Base64 of a compressed copy. CRC32 detects accidental damage. Anyone with the text can read the copied game data. The decoder bounds the expanded payload to 1 MiB and validates the profile, clock, coordinates and recipes before replacing anything.
- A new Hall arriving mid-fire waits for a committed Last Light recipe to finish. The old balance pays for the tool before any remaining ore moves to its own stash. A different Hall cannot claim that recipe as a discovery. Reconnecting checks missing landing IDs against the saved holds and commits the inventory once before retrying the batch.

Run `node --import tsx --test tests/resume*.test.ts tests/supply.test.ts` with Node 24. These checks use in-memory stores and local simulation. They require no signing key or network connection.
