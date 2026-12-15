<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

use Bga\Games\carlvonlinne\Constants;

/**
 * Pure map rules (rulebook.md "Explore"). Nodes: the 8 sample locations (Constants::MAP_LOCATIONS names), the 4
 * sketch locations ("sketch0".."sketch3") and Lund (start). Paths from ComponentData::mapPaths. Covered by
 * tests/MapRulesTest.php.
 */
class MapRules
{
    /** Adjacent nodes and the path cost (coins). @return array<string, int> node => cost */
    public static function neighbours(string $node, array $paths): array
    {
        $result = [];
        foreach ($paths as $path) {
            [$a, $b] = $path['between'];
            if ($a === $node) {
                $result[$b] = (int)$path['cost'];
            } elseif ($b === $node) {
                $result[$a] = (int)$path['cost'];
            }
        }
        return $result;
    }

    /**
     * Moves the player can pay for (paying the path's cost first, p.10): adjacent nodes only, never back to the start
     * (Lund, SpecialRulings R15). @return array<string, int> node => cost
     */
    public static function affordableMoves(string $node, array $paths, int $coins): array
    {
        return array_filter(self::neighbours($node, $paths), fn($cost, $to) => $cost <= $coins && $to !== Constants::MAP_START,
            ARRAY_FILTER_USE_BOTH);
    }

    /**
     * ASCII key of a map node for client input: BGA rejects action input with characters outside a safe set (a comma,
     * and the non-ASCII letters of "Borlänge" / "Umeå" / ...). Sample locations are "loc<index>" (MAP_LOCATIONS),
     * sketch locations and Lund keep their name.
     */
    public static function inputKey(string $node): string
    {
        $index = array_search($node, Constants::MAP_LOCATIONS, true);
        return $index === false ? $node : "loc$index";
    }

    public static function fromInputKey(string $key): string
    {
        return preg_match('/^loc(\d+)$/', $key, $m) ? (Constants::MAP_LOCATIONS[(int)$m[1]] ?? $key) : $key;
    }

    /**
     * SpecialRulings R14: an explore from Lund must move. Lund's paths are free (map data), so a move is always
     * possible there; the fallback (no affordable move) only guards against a dead end.
     */
    public static function canStay(string $node, int $affordableMoves): bool
    {
        return $node !== Constants::MAP_START || $affordableMoves === 0;
    }

    public static function isSampleLocation(string $node): bool
    {
        return in_array($node, Constants::MAP_LOCATIONS, true);
    }

    /** Sketch space index of a sketch location node, or null. */
    public static function sketchSpace(string $node): ?int
    {
        return preg_match('/^sketch-?(\d+)$/', $node, $m) ? (int)$m[1] : null;
    }

    /** Free one-time reward spaces at a location. @param array<int|string, int> $taken space => player id */
    public static function freeOneTimeSpaces(array $taken): array
    {
        return array_values(array_filter(range(0, SetupRules::ONE_TIME_REWARD_SPACES - 1),
            fn($s) => !array_key_exists($s, $taken) && !array_key_exists((string)$s, $taken)));
    }

    /** The player placed their marker on this location (once per location per player, p.10). */
    public static function hasVisited(array $taken, int $playerId): bool
    {
        return in_array($playerId, array_map('intval', $taken), true);
    }
}
