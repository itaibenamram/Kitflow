# Checks

Every check a story cites. A check is one thing the game must do that a test can prove. Status: not started, partly, done.

| ID | Check | Status | Flow | Evidence | Verified |
| --- | --- | --- | --- | --- | --- |
| G1.1 | the bag holds 6 × 4 slots | done | flow-inventory-rules | tests/inventory_test.gd › the bag holds 6 by 4 slots |  |
| G1.2 | a stack of one item holds up to 20; the rest starts a new stack | done | flow-inventory-rules | tests/inventory_test.gd › stacks merge up to 20 |  |
| G1.3 | moving a stack onto the same item merges up to 20 and leaves the rest; onto anything else, the two swap | done | flow-inventory-rules | tests/inventory_test.gd › moving a stack onto the same item merges and leaves the rest |  |
| G1.4 | a full bag refuses what doesn't fit, adds nothing by halves, and says how many didn't fit | done | flow-inventory-rules | tests/inventory_test.gd › a full bag refuses and says how many did not fit |  |
| G1.5 | equipping puts what was worn back in the bag slot the new item came from | done | flow-inventory-rules | tests/inventory_test.gd › equipping puts the worn item back in the same slot |  |
| G1.6 | a two-handed weapon takes off the off hand and puts it in the bag | done | flow-inventory-rules | tests/inventory_test.gd › a two handed weapon takes off the off hand |  |
| G1.7 | a two-handed weapon is refused when the off hand has no free bag slot to go to | done | flow-inventory-rules | tests/inventory_test.gd › a two handed weapon is refused when the off hand has nowhere to go |  |
| G1.8 | taking gear off into a full bag is refused, and the gear stays on | done | flow-inventory-rules | tests/inventory_test.gd › unequipping into a full bag is refused |  |
| G1.9 | dropping is refused during a fight | done | flow-inventory-rules | tests/inventory_test.gd › dropping is refused during combat |  |
| G1.10 | sort puts equipment first, then higher tiers, and merges stacks | done | flow-inventory-rules | tests/inventory_test.gd › sort puts equipment first then higher tiers and merges stacks |  |
