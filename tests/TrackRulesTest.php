<?php

// Taxonomy, lecture and knowledge rules against misc/rulebook.md "Taxonomy", "University lectures" (p.8-9) and p.12.

require __DIR__ . '/bootstrap.php';

use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\TrackRules;

// taxonomy (p.8): a new lens on landing on or passing the top space
check('3 steps from the top: no lens', TrackRules::lensesGained(0, 3), 0);
check('landing on the top: 1 lens', TrackRules::lensesGained(3, 3), 1);
check('passing the top: 1 lens', TrackRules::lensesGained(5, 3), 1);
check('a full lap plus: 2 lenses', TrackRules::lensesGained(5, 8), 2);

// lectures (p.9)
$green = ComponentData::universityTracks()['green'];
check('3 tracks', array_keys(ComponentData::universityTracks()), ['green', 'orange', 'purple']);
check('p.9 example: 3 green lectures reach the 2-coin bonus', TrackRules::bonusesReached($green['bonuses'], 0, 3), [['type' => 'coin', 'amount' => 2]]);
check('no bonus on the start space', TrackRules::bonusesReached($green['bonuses'], 3, 4), []);
check('advance', TrackRules::advanceLecture(2, 3, 16, false), 5);
check('stop at the end', TrackRules::advanceLecture(14, 5, 16, false), 16);
check('last space taken: stop one before', TrackRules::advanceLecture(14, 5, 16, true), 15);
check('already one before the taken end: no move', TrackRules::advanceLecture(15, 2, 16, true), 15);
// SpecialRulings R7: space 16 (4x) for the first player only; the others stop on 15 and keep 3x
check('R7: first player on space 16 scores 4x', TrackRules::multiplier($green['multipliers'], TrackRules::advanceLecture(12, 9, 16, false)), 4);
check('R7: others stop on 15 with 3x', TrackRules::multiplier($green['multipliers'], TrackRules::advanceLecture(12, 9, 16, true)), 3);
check('past the 1x space: 1x', TrackRules::multiplier(ComponentData::universityTracks()['orange']['multipliers'], 2), 1);
check('start space: no multiplier', TrackRules::multiplier($green['multipliers'], 0), 0);
check('last space: 4x', TrackRules::multiplier($green['multipliers'], 16), 4);

// knowledge (p.12): max 2 per phylum, extra → 2 points
check('first knowledge', TrackRules::gainKnowledge(0), [1, 0]);
check('second knowledge', TrackRules::gainKnowledge(1), [1, 0]);
check('third knowledge: 2 points', TrackRules::gainKnowledge(2), [0, 2]);

// review suggestions (P2)
check('two track bonuses in one move: 2 coins and a tool', TrackRules::bonusesReached($green['bonuses'], 0, 10),
    [['type' => 'coin', 'amount' => 2], ['type' => 'tool', 'amount' => 1]]);
check('all three bonuses from start to the end', count(TrackRules::bonusesReached($green['bonuses'], 0, 16)), 3);
check('taxonomy: two full laps from the top: 2 lenses', TrackRules::lensesGained(0, 12), 2);
check('taxonomy: landing exactly on the top after a lap: 2 lenses', TrackRules::lensesGained(1, 11), 2);
check('taxonomy: 15 steps from the top: 2 lenses', TrackRules::lensesGained(0, 15), 2);
