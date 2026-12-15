<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainResourceCommand;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;

/** Shared explore steps (investigation, "buy a visited location's sample" reward): every change through commands. */
class Explore
{
    /** Pay the sample's containers (when `pay`), then place it in the library (PlaceSampleAction, right after). */
    public static function takeSample(int $playerId, object $sample, bool $pay): void
    {
        $game = Game::$instance;
        $cost = (int)($sample->getData()['cost'] ?? 0);
        if ($pay && $cost > 0) {
            $game->commandManager->addCommand($playerId, new GainResourceCommand($playerId, Constants::COUNTER_CONTAINERS, -$cost));
        }
        $game->commandManager->addCommand($playerId, new MoveTilesCommand($playerId,
            [[$sample->id, Constants::LOCATION_NEW_SAMPLE, (string)$playerId, null]],
            clienttranslate('${player_name} takes the sample ${card_name}'), ['card_name' => $sample->getData()['name'] ?? '', 'i18n' => ['card_name']]));
        $game->commandManager->addCommand($playerId, new GainActionsCommand($playerId, null, [new PlaceSampleAction($playerId, $sample->id)]));
    }

    /** A sketch above the player board (p.11); its reward only triggers with the "trigger a sketch" icon. */
    public static function gainSketch(int $playerId, int $sketchId): void
    {
        Game::$instance->commandManager->addCommand($playerId, new MoveTilesCommand($playerId,
            [[$sketchId, Constants::LOCATION_SKETCHES, (string)$playerId, null]],
            clienttranslate('${player_name} gains a sketch'), []));
    }
}
