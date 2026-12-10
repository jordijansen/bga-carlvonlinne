<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\States\Game;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;

/** Reached after the active player confirms their turn (STATE_AFTER_PLAYER_ACTIONS): end checks, then the next player. */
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

        if ($this->game->isGameEnd()) {
            return FinalScoring::class;
        }

        $this->game->activeNextPlayer();
        return PlayerTurnStart::class;
    }
}
