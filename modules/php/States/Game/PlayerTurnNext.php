<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\States\Game;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\RoundRules;

/**
 * Reached after the active player confirms their turn: end-of-turn refills, then the next player in turn order, or
 * the income phase once every player took 3 turns (p.8).
 */
class PlayerTurnNext extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: Constants::ST_PLAYER_TURN_NEXT,
            type: StateType::GAME,
            updateGameProgression: true
        );
    }

    public function getArgs(): array
    {
        return [
            '_no_notify' => true
        ];
    }

    function onEnteringState(int $activePlayerId) {
        $this->playerStats->inc('turns', 1, $activePlayerId);
        $this->game->endOfTurnRefills($activePlayerId);

        $index = (int)$this->globals->get(Constants::TURN_INDEX, 0) + 1;
        $this->globals->set(Constants::TURN_INDEX, $index);
        $order = (array)$this->globals->get(Constants::TURN_ORDER, []);
        if ($index >= RoundRules::turnsInRound(count($order))) {
            return Income::class;
        }

        $this->gamestate->changeActivePlayer(RoundRules::turnPlayer($order, $index));
        return PlayerTurnStart::class;
    }
}
