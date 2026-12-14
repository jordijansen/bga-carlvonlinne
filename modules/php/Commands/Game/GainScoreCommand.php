<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Commands\Game;

use Bga\GameFramework\NotificationMessage;
use Bga\Games\carlvonlinne\Commands\BaseCommand;
use Bga\Games\carlvonlinne\Game;

/** Changes a player's score, with undo. The score counter notifies the client itself. */
class GainScoreCommand extends BaseCommand
{
    public function __construct(public int $playerId, public int $amount)
    {
    }

    public function do()
    {
        Game::$instance->bga->playerScore->inc($this->playerId, $this->amount,
            new NotificationMessage(clienttranslate('${player_name} scores ${absInc} ${resource}'), ['playerId' => $this->playerId, 'resource' => 'points']));
    }

    public function undo()
    {
        // empty message: no log line, but the client's score counter is updated
        Game::$instance->bga->playerScore->inc($this->playerId, -$this->amount, new NotificationMessage());
    }
}
