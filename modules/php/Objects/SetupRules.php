<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

use Bga\Games\carlvonlinne\Constants;

/** Pure setup rules (rulebook.md "Setup", p.5-7). No database access: covered by tests/SetupRulesTest.php. */
class SetupRules
{
    const int SAMPLES = 45;
    const int EXOTIC_SAMPLES = 18;
    const int STARTING_SAMPLES = 6;
    const int SKETCHES = 36;
    /** 27 printed, the last 2 are spares (rulebook p.2: 25 + 2 spare). [VERIFY] which 2 sprites are the spares. */
    const int UPGRADED_LENSES = 25;
    const int SCORING_TILES = 7;
    const int TURN_ORDER_TILES = 5;
    const int GARDEN_REWARD_TILES = 6;
    const int POND_TILES = 9;
    const int LETTERS = 40;
    const int FLOWERS_PER_BLOOMS = 4;   // 4 x 1, 4 x 2, 4 x 3 blooms per player
    const int BASIC_LENSES = 6;

    // display sizes
    const int MAP_SAMPLE_LOCATIONS = 8;
    const int SKETCH_SPACES = 4;
    const int GARDEN_ROWS = 3;
    const int EXOTIC_DISPLAY = 3;
    const int VOYAGE_DISPLAY = 3;
    const int LETTER_DISPLAY = 3;
    const int BOOK_DISPLAY = 3;
    const int LENS_DISPLAY = 4;
    const int UNIVERSITY_TRACKS = 3;
    const int ACHIEVEMENTS = 4;
    const int TURN_ORDER_SPACES = 4;

    /**
     * Garden reward tile typeArg => shape. Printed order: 4 portrait tiles, then 2 landscape tiles.
     * [VERIFY] against cvl-garden-reward-tiles (icon data, P1).
     */
    const array GARDEN_REWARD_SHAPES = [
        1 => Constants::SHAPE_T, 2 => Constants::SHAPE_T,
        3 => Constants::SHAPE_SQUARE, 4 => Constants::SHAPE_SQUARE,
        5 => Constants::SHAPE_L, 6 => Constants::SHAPE_L,
    ];

    /** One-time reward spaces per map location (left of the sample tile), 0 = top. Estimated from the board (misc/slots.json). */
    const int ONE_TIME_REWARD_SPACES = 4;

    /** Library spaces a starting sample may be placed on (p.5 step 11). [VERIFY] estimate: the left column. */
    const array STARTING_SAMPLE_SPACES = ['0,0', '0,1'];

    /**
     * Setup card arrows => blocked one-time reward spaces (p.7 I): "up" arrows block the top spaces, "down" arrows the bottom ones,
     * one marker per arrow. @param array<string, array{top: int, bottom: int}> $arrows
     * @return array<string, array<int, int>> location => {space => DUMMY_PLAYER_ID}
     */
    public static function blockedRewardSpaces(array $arrows): array
    {
        $result = [];
        foreach ($arrows as $location => $count) {
            for ($i = 0; $i < $count['top']; $i++) {
                $result[$location][$i] = Constants::DUMMY_PLAYER_ID;
            }
            for ($i = 0; $i < $count['bottom']; $i++) {
                $result[$location][self::ONE_TIME_REWARD_SPACES - 1 - $i] = Constants::DUMMY_PLAYER_ID;
            }
        }
        return $result;
    }

    /** Rudder wheel: 3 arms / sections (1-3 dots), 120 deg per segment, aligned with the 3 colour wedges; random start (p.6 step 4). */
    const int RUDDER_SEGMENTS = 3;

    /** Starting resources (p.5 step 15; advanced game p.24: 3 coins, no tools / containers). */
    public static function startingResources(bool $advanced): array
    {
        return $advanced
            ? [Constants::COUNTER_CONTAINERS => 0, Constants::COUNTER_TOOLS => 0, Constants::COUNTER_COINS => 3]
            : [Constants::COUNTER_CONTAINERS => 1, Constants::COUNTER_TOOLS => 1, Constants::COUNTER_COINS => 1];
    }

    /** 2- and 3-player games use a random setup card (p.7). */
    public static function usesSetupCard(int $playerCount): bool
    {
        return $playerCount === 2 || $playerCount === 3;
    }

    /**
     * Turn order space (0 = leftmost) per player at setup (p.7 step 22): the last player takes the rightmost
     * space, the second-to-last the space to its left, and so on.
     * @param int[] $playerIdsInTurnOrder first player first
     * @return array<int, int> player id => space
     */
    public static function initialTurnOrderSpaces(array $playerIdsInTurnOrder): array
    {
        $offset = self::TURN_ORDER_SPACES - count($playerIdsInTurnOrder);
        $spaces = [];
        foreach (array_values($playerIdsInTurnOrder) as $i => $playerId) {
            $spaces[$playerId] = $offset + $i;
        }
        return $spaces;
    }

    /** Basic lens setup (p.5 steps 7-8): the wild lens is locked in the crate, the other 5 are available. */
    public static function basicLensLocation(int $lens): array
    {
        return $lens === Constants::LENS_WILD
            ? [Constants::LOCATION_WORK_TABLE, Constants::INSTRUMENT_CRATE]
            : [Constants::LOCATION_LENS_POOL, null];
    }

    /** Flower tiles per player: typeArg = blooms on the light side (p.5 step 5). */
    public static function flowerTypeArgs(): array
    {
        $result = [];
        foreach ([1, 2, 3] as $blooms) {
            for ($i = 0; $i < self::FLOWERS_PER_BLOOMS; $i++) {
                $result[] = $blooms;
            }
        }
        return $result;
    }

    /** typeArgs of the starting (true) or regular (false) components of a kind, from ComponentData. */
    public static function typeArgs(array $data, bool $starting): array
    {
        return array_keys(array_filter($data, fn($d) => ($d['starting'] ?? false) === $starting));
    }

    /** Starting sample matching a starting book (number in the book's bottom-right corner, p.5 step 10). */
    public static function startingSampleForBook(int $bookTypeArg): ?int
    {
        $number = ComponentData::books()[$bookTypeArg]['startingNumber'] ?? null;
        foreach (ComponentData::startingSamples() as $typeArg => $sample) {
            if ($number !== null && $sample['number'] === $number) {
                return $typeArg;
            }
        }
        return null;
    }
}
