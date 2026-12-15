<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Commands\Game\SetTableDataCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\LibraryRules;

/**
 * A player's library (p.11-13): samples on the 2 x 2 spaces (tile position = space, side = rotation), the researcher
 * on a globe (PIECES[player].researcher), covered corners in COVERED_CORNERS. Every change goes through commands.
 */
class Library
{
    /** tile id => [space, rotation, printed corners] of the samples in the player's library. */
    public static function samples(int $playerId): array
    {
        $result = [];
        foreach (Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_LIBRARY, (string)$playerId]) as $tile) {
            $result[$tile->id] = ['space' => (string)$tile->position, 'rotation' => $tile->side, 'corners' => $tile->getData()['corners'] ?? [null, null, null, null]];
        }
        return $result;
    }

    public static function researcher(int $playerId): string
    {
        return (string)(Game::$instance->globals->get(Constants::PIECES, [])[(string)$playerId]['researcher'] ?? '1,1');
    }

    public static function freeSpaces(int $playerId): array
    {
        return LibraryRules::freeSpaces(array_map(fn($s) => $s['space'], self::samples($playerId)));
    }

    /**
     * The researcher (on its globe) researches every touching uncovered corner: cover it (marker), queue its reward,
     * then remove the samples that became fully researched (p.12-13). Rewards resolve right after, one by one.
     */
    public static function researchCorners(int $playerId): void
    {
        $found = LibraryRules::uncoveredCornersAt(self::researcher($playerId), self::samples($playerId),
            (array)Game::$instance->globals->get(Constants::COVERED_CORNERS, []));
        self::cover($playerId, $found);
    }

    /** Every uncovered corner with knowledge or a reward in the library: [tileId, printed corner, value]. */
    public static function uncoveredCorners(int $playerId): array
    {
        $covered = (array)Game::$instance->globals->get(Constants::COVERED_CORNERS, []);
        $result = [];
        foreach (self::samples($playerId) as $tileId => $sample) {
            foreach ($sample['corners'] as $corner => $value) {
                if ($value !== null && !in_array((int)$corner, array_map('intval', (array)($covered[$tileId] ?? [])), true)) {
                    $result[] = [(int)$tileId, (int)$corner, $value];
                }
            }
        }
        return $result;
    }

    /**
     * Cover corners with markers and queue their rewards; fully researched samples leave the library.
     * @param array<int, array{0: int, 1: int, 2: mixed}> $found [tileId, printed corner, value]
     */
    public static function cover(int $playerId, array $found): void
    {
        $game = Game::$instance;
        $samples = self::samples($playerId);
        $covered = (array)$game->globals->get(Constants::COVERED_CORNERS, []);
        if (!$found) {
            return;
        }
        $rewards = [];
        foreach ($found as [$tileId, $corner, $value]) {
            $covered[$tileId] = array_values(array_unique([...array_map('intval', (array)($covered[$tileId] ?? [])), $corner]));
            $rewards[] = new GainRewardAction($playerId, LibraryRules::cornerReward($value));
        }
        $game->commandManager->addCommand($playerId, new SetTableDataCommand(Constants::COVERED_CORNERS, 'coveredCorners', $covered,
            clienttranslate('${player_name} researches ${count} sample corner(s)'), ['playerId' => $playerId, 'count' => count($found)]));

        // fully researched samples leave the library: above the player board, markers back (p.13)
        $done = array_values(array_filter(array_unique(array_column($found, 0)),
            fn($id) => LibraryRules::isFullyResearched($samples[$id]['corners'], (array)$covered[$id])));
        if ($done) {
            $game->commandManager->addCommand($playerId, new MoveTilesCommand($playerId,
                array_map(fn($id) => [$id, Constants::LOCATION_RESEARCHED, (string)$playerId, null], $done),
                clienttranslate('${player_name} fully researches ${count} sample(s)'), ['count' => count($done)]));
            foreach ($done as $id) {
                unset($covered[$id]);
            }
            $game->commandManager->addCommand($playerId, new SetTableDataCommand(Constants::COVERED_CORNERS, 'coveredCorners', $covered));
        }
        // rewards on a newer stack: they resolve right after this step (in corner order; any order is allowed, p.12)
        $game->commandManager->addCommand($playerId, new GainActionsCommand($playerId, null, array_reverse($rewards)));
    }
}
