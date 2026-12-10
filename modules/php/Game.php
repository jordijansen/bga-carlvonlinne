<?php
/**
 *------
 * BGA framework: Gregory Isabelli & Emmanuel Colin & BoardGameArena
 * carlvonlinne implementation : © <Your name here> <Your email address here>
 *
 * This code has been produced on the BGA studio platform for use on http://boardgamearena.com.
 * See http://en.boardgamearena.com/#!doc/Studio for more information.
 * -----
 *
 * Game.php
 *
 * This is the main file for your game logic.
 *
 * In this PHP file, you are going to defines the rules of the game.
 */
declare(strict_types=1);

namespace Bga\Games\carlvonlinne;

use Bga\GameFramework\Table;

use Bga\Games\carlvonlinne\Actions\ActionManager;
use Bga\Games\carlvonlinne\Commands\CommandManager;
use Bga\Games\carlvonlinne\Traits\DebugTrait;
use Bga\Games\carlvonlinne\Traits\SetupTrait;
use Bga\Games\carlvonlinne\Traits\UtilsTrait;

class Game extends Table
{
    use SetupTrait;
    use UtilsTrait;
    use DebugTrait;

    public static ?Game $instance = null;

    public CommandManager $commandManager;
    public ActionManager $actionManager;

    public function __construct()
    {
        parent::__construct();

        // EXPERIMENTAL to avoid deadlocks.  This locks the global table early in the game constructor.
        $this->bSelectGlobalsForUpdate = true;

        self::$instance = $this;

        // Component managers (ItemManager / Deck) and PlayerCounters go here, e.g.
        // $this->cards = $this->bga->itemManagerFactory->createItemManager(Card::class, locations: [new ItemLocation(Constants::LOCATION_DECK)]);

        $this->commandManager = new CommandManager();
        $this->actionManager = new ActionManager();

        $this->notify->addDecorator(fn(string $message, array $args) => $this->decoratePlayerNameNotifArg($message, $args));
    }

    public function getGameProgression()
    {
        return 0;
    }

    public function upgradeTableDb($from_version)
    {

    }

    protected function getAllDatas(int $currentPlayerId): array
    {
        $result = [];

        $result["players"] = $this->getCollectionFromDb(
            "SELECT `player_id` AS `id`, `player_score` AS `score`, `player_name` AS `name`, `player_color` AS `color` FROM `player`"
        );

        $result['scores'] = $this->gamestate->getCurrentMainStateId() === 99 ? $this->getScoreObject() : null;

        return $result;
    }
}
