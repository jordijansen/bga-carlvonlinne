<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

/** Pure taxonomy / lecture / knowledge rules (rulebook.md "Taxonomy", "University lectures", p.12 knowledge). Covered by tests/TrackRulesTest.php. */
class TrackRules
{
    /** Taxonomy track spaces (misc/slots.json cvl-character-boards taxonomyTrack). [VERIFY] */
    const int TAXONOMY_SPACES = 6;
    const int MAX_KNOWLEDGE = 2;
    const int KNOWLEDGE_OVERFLOW_POINTS = 2;

    /** New lenses for moving $steps from $from: one each time the marker lands on or passes the top space (p.8). */
    public static function lensesGained(int $from, int $steps): int
    {
        return intdiv($from + $steps, self::TAXONOMY_SPACES) - intdiv($from, self::TAXONOMY_SPACES);
    }

    /**
     * Speech token after $steps lectures. The last space is exclusive: once another player is on it, nobody else may
     * enter it (p.9), so the token stops one space before. Steps beyond the end are lost.
     */
    public static function advanceLecture(int $from, int $steps, int $lastSpace, bool $lastTakenByOther): int
    {
        $max = $lastTakenByOther ? $lastSpace - 1 : $lastSpace;
        return max($from, min($from + $steps, $max));
    }

    /**
     * Track bonuses reached when moving from $from to $to: every bonus space entered on the way ("reaches a bonus
     * space", p.9). @param array<int|string, array> $bonuses space => reward @return array[] rewards
     */
    public static function bonusesReached(array $bonuses, int $from, int $to): array
    {
        $result = [];
        for ($space = $from + 1; $space <= $to; $space++) {
            if (isset($bonuses[$space]) || isset($bonuses[(string)$space])) {
                $result[] = $bonuses[$space] ?? $bonuses[(string)$space];
            }
        }
        return $result;
    }

    /** Multiplier reached on a track (end-game scoring, SpecialRulings R2): the highest multiplier space passed. */
    public static function multiplier(array $multipliers, int $position): int
    {
        $result = 0;
        foreach ($multipliers as $space => $multiplier) {
            if ($position >= (int)$space) {
                $result = max($result, (int)$multiplier);
            }
        }
        return $result;
    }

    /** Gaining 1 knowledge of a phylum: max 2 markers, an extra one gives 2 points instead (p.12). @return array{0: int, 1: int} [markers to add, points] */
    public static function gainKnowledge(int $current): array
    {
        return $current < self::MAX_KNOWLEDGE ? [1, 0] : [0, self::KNOWLEDGE_OVERFLOW_POINTS];
    }
}
