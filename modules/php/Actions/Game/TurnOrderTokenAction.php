<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\SetTableDataCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\RoundRules;
use stdClass;

/**
 * Microscope bonus (p.9): place the turn order token on an open space of the next turn order tile (the top of the
 * stack) and gain that space's reward. Sets next round's order. Input: space (0-3).
 */
class TurnOrderTokenAction extends Action
{
    private function taken(): array
    {
        return (array)Game::$instance->globals->get(Constants::NEXT_TURN_ORDER, []);
    }

    private function rewards(): array
    {
        $tile = Game::$instance->tiles->getItemOnTop(Constants::LOCATION_TURN_ORDER_STACK);
        return $tile ? (ComponentData::turnOrderTiles()[$tile->typeArg] ?? []) : [];
    }

    public function getActionDescription(): string
    {
        return clienttranslate('place your turn order token on the turn order tile');
    }

    public function getActionArgs()
    {
        $rewards = $this->rewards();
        return ['spaces' => array_map(fn($s) => ['space' => $s, 'reward' => $rewards[$s] ?? null], RoundRules::openTurnOrderSpaces($this->taken()))];
    }

    public function getDisabledReason(): ?string
    {
        return RoundRules::openTurnOrderSpaces($this->taken()) ? null : clienttranslate('No open space');
    }

    public function do(?object $input)
    {
        $space = (int)($input->space ?? -1);
        if (!in_array($space, RoundRules::openTurnOrderSpaces($this->taken()), true)) {
            throw new VisibleSystemException('Invalid turn order space');
        }
        $game = Game::$instance;
        $taken = $this->taken();
        $taken[$space] = $this->playerId;
        $game->commandManager->addCommand($this->playerId, new SetTableDataCommand(Constants::NEXT_TURN_ORDER, 'nextTurnOrder', $taken));
        $game->notify->all('gameLog', clienttranslate('${player_name} places their turn order token on space ${space_number}'), [
            'playerId' => $this->playerId, 'space_number' => $space + 1,
        ]);
        $reward = $this->rewards()[$space] ?? null;
        if ($reward) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [new GainRewardAction($this->playerId, (array)$reward)]));
        }
        parent::do($input);
    }

    public function zombie()
    {
        $spaces = RoundRules::openTurnOrderSpaces($this->taken());
        $input = new stdClass();
        $input->space = $spaces[bga_rand(0, count($spaces) - 1)];
        $this->do($input);
    }
}
