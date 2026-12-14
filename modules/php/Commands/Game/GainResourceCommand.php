<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Commands\Game;

use Bga\GameFramework\NotificationMessage;
use Bga\Games\carlvonlinne\Commands\BaseCommand;
use Bga\Games\carlvonlinne\Game;

/**
 * Changes a player counter (Constants::COUNTER_*: containers, tools, coins, taxonomy, lecture_<track>,
 * knowledge_<type>), with undo. The counter notifies the client itself (setPlayerCounter).
 */
class GainResourceCommand extends BaseCommand
{
    public function __construct(public int $playerId, public string $counter, public int $amount)
    {
    }

    public function do()
    {
        // ${resource} = the counter name, shown as its icon by the client (Game.bgaFormatText)
        $message = $this->amount >= 0
            ? clienttranslate('${player_name} gains ${absInc} ${resource}')
            : clienttranslate('${player_name} pays ${absInc} ${resource}');
        Game::$instance->playerCounters[$this->counter]->inc($this->playerId, $this->amount, new NotificationMessage($message, [
            'playerId' => $this->playerId,
            'resource' => $this->counter,
        ]));
    }

    public function undo()
    {
        Game::$instance->playerCounters[$this->counter]->inc($this->playerId, -$this->amount, new NotificationMessage());
    }
}
