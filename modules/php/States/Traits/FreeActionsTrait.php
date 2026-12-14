<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\States\Traits;

use Bga\Games\carlvonlinne\Actions\Action;

/**
 * Part of the Action Framework
 *
 * Free actions ("anytime" actions) the active player can use during the action engine states (PlayerPerformActionStart,
 * PlayerPerformAction, PlayerPerformActionConfirm). Add the game's free actions here:
 *  - add their availability to getFreeActionArgs() (merged into the state args, read by the client's UndoGameState)
 *  - add #[PossibleAction] act* methods that queue an Action on a new stack (GainActionsCommand with stack null)
 * While a free action is usable, the Confirm step is not skipped automatically.
 *
 * Carl von Linné's free actions (rulebook p.19: purchases, sell, recruit, brainstorm, display refreshes) follow in P5;
 * they are only usable on the player's own turn (TURN_PLAYER_ID), never in the income phase.
 */
trait FreeActionsTrait
{
    /** Extra state args describing the usable free actions. $action is the pending action in PlayerPerformAction (see Action::allowsFreeActions). */
    public function getFreeActionArgs(int $playerId, ?Action $action = null): array
    {
        // P5: offer them only when intval(globals TURN_PLAYER_ID) === $playerId
        return [];
    }

    public function hasFreeActions(int $playerId): bool
    {
        foreach ($this->getFreeActionArgs($playerId) as $value) {
            if (!empty($value)) {
                return true;
            }
        }
        return false;
    }
}
