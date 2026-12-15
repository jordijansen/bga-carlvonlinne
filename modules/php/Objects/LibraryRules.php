<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Objects;

/**
 * Pure library rules (rulebook.md "Explore" library placement, "Research"). Covered by tests/LibraryRulesTest.php.
 *
 * Geometry: 2 x 2 sample spaces "c,r" (c, r = 0-1) and 3 x 3 researcher globes "x,y" (x, y = 0-2) on their corners.
 * Space "c,r" has its corners on the globes (c,r) top-left, (c+1,r) top-right, (c+1,r+1) bottom-right, (c,r+1)
 * bottom-left. Corner positions: 0 = top-left, 1 = top-right, 2 = bottom-right, 3 = bottom-left; the printed corners
 * of a sample use the same order. A sample turned `rotation` quarter turns clockwise shows printed corner
 * (position - rotation) mod 4 at position `position`.
 */
class LibraryRules
{
    const array SPACES = ['0,0', '1,0', '0,1', '1,1'];
    const int MAX_SAMPLES = 4;

    /**
     * A library space / globe from client input: the client sends "c_r" (BGA rejects a comma in the JSON action input:
     * "input is not a valid JSON"); stored as "c,r".
     */
    public static function fromInput(mixed $value): string
    {
        return str_replace('_', ',', (string)$value);
    }

    /** The printed corner index shown at a corner position of a sample turned `rotation` quarter turns clockwise. */
    public static function printedCorner(int $position, int $rotation): int
    {
        return (($position - $rotation) % 4 + 4) % 4;
    }

    /**
     * The sample corners that touch a researcher globe: [space => corner position], for the spaces that exist.
     * @return array<string, int>
     */
    public static function cornersAt(string $globe): array
    {
        [$x, $y] = array_map('intval', explode(',', $globe));
        $result = [];
        foreach ([[$x - 1, $y - 1, 2], [$x, $y - 1, 3], [$x - 1, $y, 1], [$x, $y, 0]] as [$c, $r, $position]) {
            if ($c >= 0 && $c <= 1 && $r >= 0 && $r <= 1) {
                $result["$c,$r"] = $position;
            }
        }
        return $result;
    }

    /** Globes the researcher can move to: one space, orthogonally (SpecialRulings R4). @return string[] */
    public static function researcherMoves(string $globe): array
    {
        [$x, $y] = array_map('intval', explode(',', $globe));
        $result = [];
        foreach ([[0, -1], [1, 0], [0, 1], [-1, 0]] as [$dx, $dy]) {
            if ($x + $dx >= 0 && $x + $dx <= 2 && $y + $dy >= 0 && $y + $dy <= 2) {
                $result[] = ($x + $dx) . ',' . ($y + $dy);
            }
        }
        return $result;
    }

    /**
     * Rewards a researcher on `globe` collects from the library: per touching sample corner with a printed value
     * (knowledge or reward) not covered yet: [tileId, printed corner, value].
     * @param array<int, array{space: string, rotation: int, corners: array}> $samples tile id => placement + printed corners
     * @param array<int|string, int[]> $covered tile id => covered printed corners
     * @return array<int, array{0: int, 1: int, 2: mixed}>
     */
    public static function uncoveredCornersAt(string $globe, array $samples, array $covered): array
    {
        $result = [];
        foreach (self::cornersAt($globe) as $space => $position) {
            foreach ($samples as $tileId => $sample) {
                if ($sample['space'] !== $space) {
                    continue;
                }
                $printed = self::printedCorner($position, $sample['rotation']);
                $value = $sample['corners'][$printed] ?? null;
                if ($value !== null && !in_array($printed, array_map('intval', (array)($covered[$tileId] ?? [])), true)) {
                    $result[] = [(int)$tileId, $printed, $value];
                }
            }
        }
        return $result;
    }

    /** Fully researched: every printed corner with knowledge or a reward is covered (p.13). */
    public static function isFullyResearched(array $corners, array $covered): bool
    {
        foreach ($corners as $i => $value) {
            if ($value !== null && !in_array((int)$i, array_map('intval', $covered), true)) {
                return false;
            }
        }
        return true;
    }

    /** Empty library spaces. @param string[] $taken @return string[] */
    public static function freeSpaces(array $taken): array
    {
        return array_values(array_diff(self::SPACES, $taken));
    }

    /** A corner value as a reward: knowledge corners are the knowledge type ("knowledge_anatomy"), others {type, amount}. */
    public static function cornerReward(mixed $value): array
    {
        return is_string($value) ? ['type' => $value, 'amount' => 1] : ['type' => (string)$value['type'], 'amount' => (int)($value['amount'] ?? 1)];
    }
}
