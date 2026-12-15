<?php

// Round, turn order and lens rules against misc/rulebook.md "Round structure", "Lenses", "Income phase" (p.8-9, 22).

require __DIR__ . '/bootstrap.php';

use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Objects\RoundRules;

// turns (p.8): 3 turns each, one at a time, in turn order
check('3 players: 9 turns per round', RoundRules::turnsInRound(3), 9);
check('turn 0: first player', RoundRules::turnPlayer([7, 8, 9], 0), 7);
check('turn 3: first player again (no two turns in a row)', RoundRules::turnPlayer([7, 8, 9], 3), 7);
check('turn 5: third player', RoundRules::turnPlayer([7, 8, 9], 5), 9);
check('solo: every turn the same player', RoundRules::turnPlayer([7], 2), 7);

// instruments (p.8): each once per round, the crate can't be used
check('all instruments free', RoundRules::freeInstruments([Constants::INSTRUMENT_CRATE]),
    [Constants::INSTRUMENT_GLASSES, Constants::INSTRUMENT_MAGNIFIER, Constants::INSTRUMENT_MICROSCOPE]);
check('glasses used: magnifier + microscope left', RoundRules::freeInstruments([Constants::INSTRUMENT_GLASSES, Constants::INSTRUMENT_CRATE]),
    [Constants::INSTRUMENT_MAGNIFIER, Constants::INSTRUMENT_MICROSCOPE]);
check('all used after 3 turns', RoundRules::freeInstruments([Constants::INSTRUMENT_GLASSES, Constants::INSTRUMENT_MAGNIFIER, Constants::INSTRUMENT_MICROSCOPE]), []);
check('multipliers 1x / 2x / 3x', array_values(RoundRules::MULTIPLIER), [1, 2, 3]);

// turn order token (p.9 example: yellow on 0, blue on 3 → red may take 1 or 2)
check('open turn order spaces', RoundRules::openTurnOrderSpaces([0 => 1, 3 => 2]), [1, 2]);
check('string keys from globals', RoundRules::openTurnOrderSpaces(['0' => 1]), [1, 2, 3]);
check('next order = tokens left to right (p.9: yellow, red, blue)', RoundRules::nextTurnOrder([3 => 22, 0 => 11, 1 => 33], [11, 22, 33]), [11, 33, 22]);
check('player without a token keeps their place after the others', RoundRules::nextTurnOrder([2 => 22], [11, 22]), [22, 11]);
check('markers follow the tokens', RoundRules::markerSpaces([0 => 11, 3 => 22], [11, 22]), [11 => 0, 22 => 3]);

// sort lenses (p.22): crate lens to the slots, microscope lens into the crate, glasses / magnifier to the slots
check('sort lenses', RoundRules::sortLenses([
    1 => Constants::INSTRUMENT_CRATE, 2 => Constants::INSTRUMENT_GLASSES, 3 => Constants::INSTRUMENT_MAGNIFIER, 4 => Constants::INSTRUMENT_MICROSCOPE,
]), [1 => null, 2 => null, 3 => null, 4 => Constants::INSTRUMENT_CRATE]);
check('first income: wild lens leaves the crate', RoundRules::sortLenses([10 => Constants::INSTRUMENT_CRATE]), [10 => null]);

// discards (p.22 example: 2 upgraded lenses → 8 lenses, 1 locked in the crate, 7 in the slots → discard 1)
check('6 basic lenses, 1 in the crate: no discard', RoundRules::excessLenses(5), 0);
check('6 lenses in the slots: no discard', RoundRules::excessLenses(6), 0);
check('p.22 example: discard 1', RoundRules::excessLenses(7), 1);
check('discard reward: 2 points + 1 coin each', RoundRules::discardReward(2), ['points' => 4, 'coins' => 2]);

// review suggestions (P2)
use Bga\Games\carlvonlinne\Actions\Game\Rewards;
use Bga\Games\carlvonlinne\Objects\ComponentData;

$basic = fn($lens) => ['type' => Constants::TILE_BASIC_LENS, 'typeArg' => $lens];
$pool = [1 => $basic(Constants::LENS_EXPLORE), 2 => $basic(Constants::LENS_WILD), 3 => $basic(Constants::LENS_GROW),
    4 => ['type' => Constants::TILE_UPGRADED_LENS, 'typeArg' => 6]];
check('the wild lens is never discardable (p.18)', RoundRules::discardableLenses($pool), [1, 3, 4]);
check('only the wild lens: nothing to discard', RoundRules::discardableLenses([9 => $basic(Constants::LENS_WILD)]), []);

// setup applies the turn order rewards directly (SetupTrait): every reward must be a plain counter, 1 step at most for
// taxonomy / lectures (no lens or track bonus can be reached from the start)
$plain = true;
foreach (ComponentData::turnOrderTiles() as $spaces) {
    foreach ($spaces as $reward) {
        if ($reward !== null && (Rewards::counterFor($reward['type']) === null
                || (in_array($reward['type'], ['taxonomy', 'lecture_green', 'lecture_orange', 'lecture_purple'], true) && $reward['amount'] > 1))) {
            $plain = false;
        }
    }
}
check('turn order rewards are plain counters (setup applies them directly)', $plain, true);
