# Checks

Every check a story cites. A check is one thing the game must do that a test can prove. Status: not started, partly, done.

| ID | Check | Status | Flow | Evidence | Verified |
| --- | --- | --- | --- | --- | --- |
| T1.1 | the bag holds 6 × 4 slots | done | flow-inventory-rules | tests/inventory.test.js › the bag holds 6 by 4 slots | pass 2026-12-20 @a6c25d3 by agent |
| T1.2 | a stack of one item holds up to 20; the rest starts a new stack | done | flow-inventory-rules | tests/inventory.test.js › stacks merge up to 20 | pass 2026-12-20 @a6c25d3 by agent |
| T1.3 | moving a stack onto the same item merges up to 20 and leaves the rest; onto anything else, the two swap | done | flow-inventory-rules | tests/inventory.test.js › moving a stack onto the same item merges and leaves the rest | pass 2026-12-20 @a6c25d3 by agent |
| T1.4 | a full bag refuses what doesn't fit, adds nothing by halves, and says how many didn't fit | done | flow-inventory-rules | tests/inventory.test.js › a full bag refuses and says how many did not fit | pass 2026-12-20 @a6c25d3 by agent |
| T1.5 | equipping puts what was worn back in the bag slot the new item came from | done | flow-inventory-rules | tests/inventory.test.js › equipping puts the worn item back in the same slot | pass 2026-12-20 @a6c25d3 by agent |
| T1.6 | a two-handed weapon takes off the off hand and puts it in the bag | done | flow-inventory-rules | tests/inventory.test.js › a two-handed weapon takes off the off hand | pass 2026-12-20 @a6c25d3 by agent |
| T1.7 | a two-handed weapon is refused when the off hand has no free bag slot to go to | done | flow-inventory-rules | tests/inventory.test.js › a two-handed weapon is refused when the off hand has nowhere to go | pass 2026-12-20 @a6c25d3 by agent |
| T1.8 | taking gear off into a full bag is refused, and the gear stays on | done | flow-inventory-rules | tests/inventory.test.js › unequipping into a full bag is refused | pass 2026-12-20 @a6c25d3 by agent |
| T1.9 | dropping is refused during a fight | done | flow-inventory-rules | tests/inventory.test.js › dropping is refused during combat | pass 2026-12-20 @a6c25d3 by agent |
| T1.10 | sort puts equipment first, then higher tiers, and merges stacks | done | flow-inventory-rules | tests/inventory.test.js › sort puts equipment first, then higher tiers, and merges stacks | pass 2026-12-20 @a6c25d3 by agent |
