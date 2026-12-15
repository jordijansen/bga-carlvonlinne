<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainResourceCommand;
use Bga\Games\carlvonlinne\Commands\Game\SetTableDataCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\MapRules;
use stdClass;

/**
 * One explore (p.10): an optional move to an adjacent location (pay the path's cost first), then on the first stop at
 * a sample location the one-time reward (OneTimeRewardAction), then one investigation (InvestigateAction).
 * Input: node (the input key of an adjacent node, MapRules::inputKey; actionArgs.moves) or "" to stay.
 */
class ExploreAction extends Action
{
    public function explorer(): string
    {
        return (string)(Game::$instance->globals->get(Constants::PIECES, [])[(string)$this->playerId]['explorer'] ?? Constants::MAP_START);
    }

    private function moves(): array
    {
        return MapRules::affordableMoves($this->explorer(), ComponentData::mapPaths(),
            Game::$instance->playerCounters[Constants::COUNTER_COINS]->get($this->playerId));
    }

    /** SpecialRulings R14: an explore from Lund must move (unless no move is affordable). */
    private function canStay(): bool
    {
        return $this->explorer() !== Constants::MAP_START || !$this->moves();
    }

    public function getActionDescription(): string
    {
        return clienttranslate('${lens}: move your explorer (optional), then investigate');
    }

    public function getActionDescriptionArgs(): array
    {
        // ${lens}: shown as the action icon by the client (Game.bgaFormatText)
        return ['lens' => 'explore'];
    }

    public function getActionArgs()
    {
        $moves = [];
        foreach ($this->moves() as $node => $cost) {
            $moves[] = ['node' => $node, 'key' => MapRules::inputKey($node), 'cost' => $cost];
        }
        return ['explorer' => $this->explorer(), 'moves' => $moves, 'canStay' => $this->canStay()];
    }

    public function do(?object $input)
    {
        $game = Game::$instance;
        $node = MapRules::fromInputKey((string)($input->node ?? ''));
        $moves = $this->moves();
        if (($node !== '' && !array_key_exists($node, $moves)) || ($node === '' && !$this->canStay())) {
            throw new VisibleSystemException('Invalid move');
        }
        $at = $this->explorer();
        if ($node !== '') {
            if ($moves[$node] > 0) {
                $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, Constants::COUNTER_COINS, -$moves[$node]));
            }
            $pieces = (array)$game->globals->get(Constants::PIECES, []);
            $pieces[(string)$this->playerId]['explorer'] = $node;
            $game->commandManager->addCommand($this->playerId, new SetTableDataCommand(Constants::PIECES, 'pieces', $pieces,
                clienttranslate('${player_name} moves their explorer to ${location_name}'),
                ['playerId' => $this->playerId, 'location_name' => self::nodeName($node), 'i18n' => ['location_name']]));
            $at = $node;
        } else {
            // movement is optional: a player choice, so a command for undo (no change)
            $game->commandManager->addCommand($this->playerId, new SetTableDataCommand(Constants::PIECES, 'pieces', $game->globals->get(Constants::PIECES, []),
                clienttranslate('${player_name} stays at ${location_name}'),
                ['playerId' => $this->playerId, 'location_name' => self::nodeName($at), 'i18n' => ['location_name']]));
        }

        // the newest stack runs first: the investigation goes on an older stack than the one-time reward
        if ($at !== Constants::MAP_START) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [new InvestigateAction($this->playerId, $at)]));
        }
        $taken = (array)($game->globals->get(Constants::ONE_TIME_REWARDS, [])[$at] ?? []);
        if (MapRules::isSampleLocation($at) && !MapRules::hasVisited($taken, $this->playerId) && MapRules::freeOneTimeSpaces($taken)) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [new OneTimeRewardAction($this->playerId, $at)]));
        }
        parent::do($input);
    }

    /** Log name of a map node (sketch locations have no printed name). */
    public static function nodeName(string $node): string
    {
        return MapRules::sketchSpace($node) !== null ? clienttranslate('a sketch location') : $node;
    }

    public function zombie()
    {
        $options = [...($this->canStay() ? [''] : []), ...array_map(fn($n) => MapRules::inputKey((string)$n), array_keys($this->moves()))];
        $input = new stdClass();
        $input->node = $options[bga_rand(0, count($options) - 1)];
        $this->do($input);
    }
}
