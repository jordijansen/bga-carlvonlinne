<?php

namespace Bga\Games\carlvonlinne\Commands;


use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;

class SetCurrentActionCommand extends BaseCommand
{
    private int $playerId;
    private int $actionId;

    /**
     * @param int $playerId
     */
    public function __construct(int $playerId, int $actionId)
    {
        $this->playerId = $playerId;
        $this->actionId = $actionId;
    }

    public function do()
    {
        Game::$instance->globals->set(Constants::CURRENT_ACTION_ID_ .$this->playerId, $this->actionId);
    }

    public function undo()
    {
        // NOTHING
    }
}