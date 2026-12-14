<?php

namespace Bga\Games\carlvonlinne\Traits;

use Bga\Games\carlvonlinne\Actions\Game\GainRewardAction;
use Bga\Games\carlvonlinne\Constants;

/**
 * Debug helpers, called from the BGA Studio chat or debug panel (and by the Studio specs). Only `debug_*` methods are
 * callable.
 */
trait DebugTrait
{
    function debug_finalScoring()
    {
        $this->gamestate->jumpToState(Constants::ST_FINAL_SCORING);
    }

    /**
     * Queues a reward for the active player (vocabulary: Actions/Game/Rewards), e.g. debug_reward('lecture_green', 3),
     * debug_reward('taxonomy', 6), debug_reward('knowledge_any', 3). Use during a turn (action engine states).
     */
    function debug_reward(string $type, int $amount = 1)
    {
        $playerId = (int)$this->getActivePlayerId();
        $this->actionManager->addActions($this->actionManager->startStack($playerId), $playerId, [new GainRewardAction($playerId, ['type' => $type, 'amount' => $amount])]);
        $this->gamestate->jumpToState(Constants::ST_PERFORM_ACTIONS_START);
    }

    /** Plays $moves zombie moves (every state's zombie()), or until the game ends. Used by the zombie spec. */
    function debug_playZombieMoves(int $moves = 1)
    {
        $this->bga->debug->playUntil(fn(int $count) => $count >= $moves || $this->gamestate->getCurrentMainStateId() === 99);
    }
}
