<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\States\Game;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\carlvonlinne\Actions\Game\ChooseLensAction;
use Bga\Games\carlvonlinne\Actions\Game\TurnStepAction;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\States\PerformActionsStart;

/**
 * Starts the active player's turn (p.8): 1. action (choose a lens + instrument), 2. publish, 3. achievements. Each
 * step is on its own stack, the action newest (the newest stack runs first; follow-ups of the action are newer
 * still, so publish and achievements only come once the action is fully resolved).
 */
class PlayerTurnStart extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: Constants::ST_PLAYER_TURN_START,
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
        $this->notify->all('gameLog', clienttranslate('<b>${player_name} takes their turn</b>'), [
            'playerId' => $activePlayerId,
        ]);

        $this->game->giveExtraTime($activePlayerId);
        $this->globals->set(Constants::TURN_PLAYER_ID, $activePlayerId);

        $actions = Game::$instance->actionManager;
        $actions->addActions($actions->startStack($activePlayerId), $activePlayerId, [new TurnStepAction($activePlayerId, TurnStepAction::ACHIEVEMENTS)]);
        $actions->addActions($actions->startStack($activePlayerId), $activePlayerId, [new TurnStepAction($activePlayerId, TurnStepAction::PUBLISH)]);
        $actions->addActions($actions->startStack($activePlayerId), $activePlayerId, [new ChooseLensAction($activePlayerId)]);

        $this->globals->set(Constants::STATE_AFTER_PLAYER_ACTIONS, Constants::ST_PLAYER_TURN_NEXT);

        return PerformActionsStart::class;
    }
}
