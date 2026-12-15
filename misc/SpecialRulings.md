# Carl von Linné – Special Rulings

Rulings on questions the rulebook leaves open, ambiguous or contradictory. The code follows these. When one changes, update the code, its tests and this file together.

Source is one of:
- **Developer**: decided by the developer (Jordi).
- **Publisher**: confirmed by the publisher / designer (note who and where).
- **BGG**: from a BoardGameGeek thread (add the link).

A developer ruling can later be upgraded to Publisher / BGG; keep the old source in the notes.

| # | Topic | Rulebook |
|---|---|---|
| R1 | Sketch refill with an explorer on the location | p.11 |
| R2 | University track scoring | p.23 |
| R3 | Flower bed ties | p.16 |
| R4 | Researcher movement | p.12 |
| R5 | Achievement points | p.21 |
| R6 | Upgraded lens effects | p.18 |
| R7 | Final university track space taken | p.9 |
| R8 | Number of lens slots | p.22 |
| R9 | Instrument bonus before the lens action | p.8 |
| R10 | Starting sample placement | p.5 |

## R1 Sketch refill with an explorer on the location
- **Question**: p.11 says both "If there is any player's explorer (including yours), draw a random sketch tile from the supply" and "If there is an explorer token on the sketch location, do not refill the sketch there". Which applies at the end of the turn?
- **Answer**: At the end of the turn, a sketch location with any explorer (including your own) on it is not refilled. It gets a new sketch at the end of a turn when no explorer stands there.
- **Source**: Developer, 2025-12-10.

## R2 University track scoring
- **Question**: p.23: "Multiply your speech token's position by the number of times you completed the scoring tile's goal to the maximum of five". What is "position"?
- **Answer**: Per track: the highest multiplier your speech token has passed × min(number of times the scoring tile's goal is met, 5).
- **Source**: Developer, 2025-12-10.

## R3 Flower bed ties
- **Question**: p.16: on a tie in blooms in a completed (or, at game end, incomplete) flower bed, are the tied positions' points summed and split, or only one position's?
- **Answer**: "In case of a tie, divide that position's points evenly between each tied player, rounding down." The tied players split the points of the position they tie for; the sum of the following positions is not added.
- **Source**: Developer, 2025-12-10 (rulebook p.16 wording). [VERIFY] whether the next player takes the next position or skips the positions the tied players would have taken.

## R4 Researcher movement
- **Question**: p.12: "move your researcher token one space in any direction within your library". Does that include diagonals?
- **Answer**: Orthogonal only.
- **Source**: Developer, 2025-12-10.

## R5 Achievement points
- **Question**: p.21 shows the points per position as icons only, and gives 6 / 3 points for 2 players. What are they with 3-4 players?
- **Answer**: At most 3 players can claim each achievement, at any player count: 1st 6 points, 2nd 3 points, 3rd 1 point. With 2 players only 6 / 3 are used.
- **Source**: Developer, 2025-12-10.

## R6 Upgraded lens effects
- **Question**: The rulebook doesn't list the 25 upgraded lens effects ("see the overview guide").
- **Answer**: Use the overview sheet `Lens sheet 10.pdf` (assets folder), pages 2-3; text in `misc/lens-sheet-raw.txt`.
- **Source**: Developer, 2025-12-10.

## R7 Final university track space taken
- **Question**: p.9: once a player reaches the final space of a track, "no other player may enter that space afterward". What happens to the lectures of a player who would move onto or past it?
- **Answer**: The final space is space 16 (the space below the 4× multiplier). Only the first player to reach it may enter it, and scores the 4× multiplier. Every other player can't move beyond space 15; their extra lectures are lost. Track bonuses are gained when a token enters their space ("reaches a bonus space").
- **Source**: Developer, 2026-12-14; space 16 / 4× confirmed by the developer 2026-12-15. Code: `TrackRules::advanceLecture`, `bonusesReached`, `multiplier`.

## R8 Number of lens slots
- **Question**: p.22: excess lenses are discarded in the income phase, but the rulebook doesn't state the number of slots.
- **Answer**: 6 slots (the 6 notches on the player board). The p.22 example agrees: 2 upgraded lenses → 8 lenses, 1 locked in the crate, 7 in the slots → discard 1.
- **Source**: Developer, 2026-12-14. Code: `RoundRules::LENS_SLOTS`.

## R9 Instrument bonus before the lens action
- **Question**: p.8: when a lens is placed, the player gains the instrument's bonus and takes the lens's action. In which order?
- **Answer**: First the covered reward (the instrument bonus, with everything it triggers, e.g. a new lens from taxonomy), then the lens's action.
- **Source**: Developer, 2026-12-15. Code: `ChooseLensAction::do` (bonus on a newer stack than `LensAction`).

## R10 Starting sample placement
- **Question**: p.5 step 11: "Place your starting sample tile on one of the positions marked on the left side of the sample". Which spaces, which orientation, and are corner rewards gained?
- **Answer**: The player may place it on any library space, in any orientation. If a corner reward then touches their researcher, they mark it and gain the reward (as when taking a sample, p.10).
- **Source**: Developer, 2026-12-15. To implement in P3 (needs the sample corner data); until then setup uses the first space, unrotated.
