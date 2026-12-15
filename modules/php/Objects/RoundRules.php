<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

use Bga\Games\carlvonlinne\Constants;

/** Pure round / turn / lens rules (rulebook.md "Round structure", "Income phase"). Covered by tests/RoundRulesTest.php. */
class RoundRules
{
    const int ROUNDS = 5;
    const int TURNS_PER_ROUND = 3;
    /**
     * Available lens slots at the bottom of the work table (6 notches on the player board). p.22 example: with 2
     * upgraded lenses (8 lenses, 1 in the crate) the player discards exactly 1, so 6 slots.
     */
    const int LENS_SLOTS = 6;
    const array MULTIPLIER = [
        Constants::INSTRUMENT_GLASSES => 1,
        Constants::INSTRUMENT_MAGNIFIER => 2,
        Constants::INSTRUMENT_MICROSCOPE => 3,
    ];

    /** Turns in a round's action phase: every player takes 3 turns, one at a time (p.8). */
    public static function turnsInRound(int $players): int
    {
        return self::TURNS_PER_ROUND * $players;
    }

    /** The player of a turn: turn order left to right, repeated 3 times. @param int[] $turnOrder */
    public static function turnPlayer(array $turnOrder, int $turnIndex): int
    {
        $turnOrder = array_values($turnOrder);
        return (int)$turnOrder[$turnIndex % count($turnOrder)];
    }

    /** Instruments without a lens this round (each once per round, p.8). @param string[] $used positions on the work table */
    public static function freeInstruments(array $used): array
    {
        return array_values(array_filter(array_keys(self::MULTIPLIER), fn($i) => !in_array($i, $used, true)));
    }

    /** Open spaces of the next turn order tile. @param array<int|string, int> $taken space => player id */
    public static function openTurnOrderSpaces(array $taken): array
    {
        return array_values(array_filter(range(0, SetupRules::TURN_ORDER_SPACES - 1), fn($s) => !array_key_exists($s, $taken)
            && !array_key_exists((string)$s, $taken)));
    }

    /**
     * Income step 1 (p.22): the crate lens goes to the slots, the microscope lens into the crate, glasses and
     * magnifier lenses to the slots. @param array<int, string> $workTable lens id => position (instrument / crate)
     * @return array<int, ?string> lens id => new work table position, null = the slots (lens pool)
     */
    public static function sortLenses(array $workTable): array
    {
        $result = [];
        foreach ($workTable as $id => $position) {
            $result[$id] = $position === Constants::INSTRUMENT_MICROSCOPE ? Constants::INSTRUMENT_CRATE : null;
        }
        return $result;
    }

    /** Lenses to discard after sorting: the excess over the slots (p.22). The wild lens is never discarded. */
    public static function excessLenses(int $lensesInSlots): int
    {
        return max(0, $lensesInSlots - self::LENS_SLOTS);
    }

    /**
     * Income step 2 (p.22): next round's order = the turn order tokens on the tile, left to right. Players without a
     * token (none in practice: everyone uses the microscope once per round) keep their order after them.
     * @param array<int|string, int> $tokens space => player id @param int[] $previous
     * @return int[]
     */
    public static function nextTurnOrder(array $tokens, array $previous): array
    {
        ksort($tokens);
        $order = array_map('intval', array_values($tokens));
        foreach ($previous as $playerId) {
            if (!in_array((int)$playerId, $order, true)) {
                $order[] = (int)$playerId;
            }
        }
        return $order;
    }

    /** Markers above the tile after reordering: the token spaces (p.22 "match the turn order tokens' sequence"). */
    public static function markerSpaces(array $tokens, array $order): array
    {
        $spaces = [];
        foreach ($tokens as $space => $playerId) {
            $spaces[(int)$playerId] = (int)$space;
        }
        $next = SetupRules::TURN_ORDER_SPACES - count($order);
        foreach ($order as $playerId) {
            $spaces[$playerId] ??= $next++;
        }
        return $spaces;
    }

    /**
     * Lenses in the slots that may be discarded (p.22, p.18): every lens except the wild lens.
     * @param array<int, array{type: string, typeArg: int}> $lenses lens id => type / typeArg @return int[] lens ids
     */
    public static function discardableLenses(array $lenses): array
    {
        return array_keys(array_filter($lenses, fn($l) => !($l['type'] === Constants::TILE_BASIC_LENS && (int)$l['typeArg'] === Constants::LENS_WILD)));
    }

    /** Points and coins for discarded lenses (p.22: 2 points + 1 coin each). */
    public static function discardReward(int $lenses): array
    {
        return ['points' => 2 * $lenses, 'coins' => $lenses];
    }
}
