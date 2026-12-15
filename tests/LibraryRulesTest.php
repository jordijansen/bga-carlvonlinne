<?php

// Library placement and research against misc/rulebook.md "Explore" (library) and "Research" (p.11-13).

require __DIR__ . '/bootstrap.php';

use Bga\Games\carlvonlinne\Objects\LibraryRules;

// rotation: a quarter turn clockwise moves printed corner 0 (top-left) to position 1 (top-right)
check('unrotated: position = printed corner', LibraryRules::printedCorner(2, 0), 2);
check('quarter turn: top-right shows printed top-left', LibraryRules::printedCorner(1, 1), 0);
check('half turn: top-left shows printed bottom-right', LibraryRules::printedCorner(0, 2), 2);
check('three quarters: top-left shows printed top-right', LibraryRules::printedCorner(0, 3), 1);

// geometry: the centre globe touches one corner of each of the 4 spaces
check('centre globe touches all 4 spaces', LibraryRules::cornersAt('1,1'), ['0,0' => 2, '1,0' => 3, '0,1' => 1, '1,1' => 0]);
check('corner globe touches 1 space', LibraryRules::cornersAt('0,0'), ['0,0' => 0]);
check('edge globe touches 2 spaces', LibraryRules::cornersAt('1,0'), ['0,0' => 1, '1,0' => 0]);

// researcher moves one space orthogonally (SpecialRulings R4)
check('from the centre: 4 moves', LibraryRules::researcherMoves('1,1'), ['1,0', '2,1', '1,2', '0,1']);
check('from a corner: 2 moves', LibraryRules::researcherMoves('0,0'), ['1,0', '0,1']);

// p.11 example: a sample turned upside down so a bonus corner touches the researcher (centre start) is gained
$sample = ['space' => '0,0', 'rotation' => 2, 'corners' => [['type' => 'container', 'amount' => 1], null, 'knowledge_growth', null]];
check('upside down: the printed top-left (container) touches the centre', LibraryRules::uncoveredCornersAt('1,1', [7 => $sample], []),
    [[7, 0, ['type' => 'container', 'amount' => 1]]]);
check('covered corners are not gained again', LibraryRules::uncoveredCornersAt('1,1', [7 => $sample], [7 => [0]]), []);
check('empty corners give nothing', LibraryRules::uncoveredCornersAt('0,1', [7 => $sample], []), []);

// fully researched (p.13): every corner with knowledge or a reward covered
check('2 of 2 corners covered: fully researched', LibraryRules::isFullyResearched($sample['corners'], [0, 2]), true);
check('1 of 2: not yet', LibraryRules::isFullyResearched($sample['corners'], [2]), false);

// max 4 samples: the 4 spaces
check('free spaces', LibraryRules::freeSpaces(['0,0', '1,1']), ['1,0', '0,1']);
check('full library', LibraryRules::freeSpaces(LibraryRules::SPACES), []);
check('knowledge corner reward', LibraryRules::cornerReward('knowledge_soil'), ['type' => 'knowledge_soil', 'amount' => 1]);
check('client input without comma', LibraryRules::fromInput('1_0'), '1,0');
