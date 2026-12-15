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
use Bga\GameFramework\Components\Counters\PlayerCounter;
use Bga\GameFramework\Components\Counters\TableCounter;
use Bga\GameFramework\Components\ItemManager\ItemLocation;
use Bga\GameFramework\Components\ItemManager\ItemManager;
use Bga\Games\carlvonlinne\Objects\Card;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\RoundRules;
use Bga\Games\carlvonlinne\Objects\Tile;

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

    /** @var ItemManager<Tile> */
    public ItemManager $tiles;
    /** @var ItemManager<Card> */
    public ItemManager $cards;

    /** @var array<string, PlayerCounter> keyed by Constants::COUNTER_* (lecture / knowledge per track / type) */
    public array $playerCounters = [];
    public TableCounter $round;
    public TableCounter $rudder;

    public function __construct()
    {
        parent::__construct();

        // EXPERIMENTAL to avoid deadlocks.  This locks the global table early in the game constructor.
        $this->bSelectGlobalsForUpdate = true;

        self::$instance = $this;

        $deck = fn(string $name, ?string $reshuffleFrom = null) => new ItemLocation($name, randomPick: true, autoReshuffleFrom: $reshuffleFrom);
        $this->tiles = $this->bga->itemManagerFactory->createItemManager(Tile::class, locations: [
            $deck(Constants::LOCATION_SAMPLE_DECK),
            $deck(Constants::LOCATION_SKETCH_DECK),
            $deck(Constants::LOCATION_EXOTIC_DECK),
            $deck(Constants::LOCATION_LENS_SUPPLY),
            ...array_map(fn($l) => new ItemLocation($l), [
                Constants::LOCATION_TURN_ORDER_STACK, // shuffled once at setup, then taken from the top (not random)
                Constants::LOCATION_BOX, Constants::LOCATION_MAP, Constants::LOCATION_SKETCH_SPACE, Constants::LOCATION_POND_SKETCH,
                Constants::LOCATION_POND, Constants::LOCATION_EXOTIC_DISPLAY, Constants::LOCATION_LENS_DISPLAY,
                Constants::LOCATION_UNIVERSITY, Constants::LOCATION_ACHIEVEMENT, Constants::LOCATION_GARDEN_REWARD,
                Constants::LOCATION_GARDEN, Constants::LOCATION_LIBRARY, Constants::LOCATION_LENS_POOL,
                Constants::LOCATION_WORK_TABLE, Constants::LOCATION_FLOWER_SUPPLY, Constants::LOCATION_DISCARDED_LENSES,
                Constants::LOCATION_NEW_SAMPLE, Constants::LOCATION_RESEARCHED, Constants::LOCATION_SKETCHES,
            ]),
        ]);
        $this->cards = $this->bga->itemManagerFactory->createItemManager(Card::class, locations: [
            $deck(Constants::LOCATION_VOYAGE_DECK),
            $deck(Constants::LOCATION_LETTER_DECK),
            $deck(Constants::LOCATION_BOOK_DECK),
            ...array_map(fn($l) => new ItemLocation($l), [
                Constants::LOCATION_BOX, Constants::LOCATION_VOYAGE_DISPLAY, Constants::LOCATION_LETTER_DISPLAY,
                Constants::LOCATION_BOOK_DISPLAY, Constants::LOCATION_UNWRITTEN_BOOKS, Constants::LOCATION_VOYAGES,
                Constants::LOCATION_HAND,
            ]),
        ]);

        $counters = $this->bga->counterFactory;
        foreach ([Constants::COUNTER_CONTAINERS, Constants::COUNTER_TOOLS, Constants::COUNTER_COINS, Constants::COUNTER_TAXONOMY] as $name) {
            $this->playerCounters[$name] = $counters->createPlayerCounter($name);
        }
        foreach (Constants::TRACKS as $track) {
            $this->playerCounters[Constants::COUNTER_LECTURE_ . $track] = $counters->createPlayerCounter(Constants::COUNTER_LECTURE_ . $track);
        }
        foreach (Constants::KNOWLEDGE as $knowledge) {
            // max 2 per phylum (rulebook p.12); extra knowledge gives 2 points instead
            $this->playerCounters[Constants::COUNTER_KNOWLEDGE_ . $knowledge] = $counters->createPlayerCounter(Constants::COUNTER_KNOWLEDGE_ . $knowledge, 0, 2);
        }
        $this->round = $counters->createTableCounter(Constants::COUNTER_ROUND, 0, 5);
        $this->rudder = $counters->createTableCounter(Constants::COUNTER_RUDDER, 0, null);

        $this->commandManager = new CommandManager();
        $this->actionManager = new ActionManager();

        $this->notify->addDecorator(fn(string $message, array $args) => $this->decoratePlayerNameNotifArg($message, $args));
    }

    public function getGameProgression()
    {
        $players = max(1, count((array)$this->globals->get(Constants::TURN_ORDER, [1])));
        $turns = RoundRules::turnsInRound($players);
        $done = (max(1, $this->round->get()) - 1) * $turns + (int)$this->globals->get(Constants::TURN_INDEX, 0);
        return (int)floor(100 * $done / (RoundRules::ROUNDS * $turns));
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

        // public tiles and cards (everything outside decks, the box and hands)
        $tileLocations = [
            Constants::LOCATION_MAP, Constants::LOCATION_SKETCH_SPACE, Constants::LOCATION_POND_SKETCH, Constants::LOCATION_POND,
            Constants::LOCATION_EXOTIC_DISPLAY, Constants::LOCATION_LENS_DISPLAY, Constants::LOCATION_UNIVERSITY,
            Constants::LOCATION_ACHIEVEMENT, Constants::LOCATION_GARDEN_REWARD, Constants::LOCATION_GARDEN,
            Constants::LOCATION_LIBRARY, Constants::LOCATION_LENS_POOL, Constants::LOCATION_WORK_TABLE, Constants::LOCATION_FLOWER_SUPPLY,
            Constants::LOCATION_DISCARDED_LENSES, Constants::LOCATION_NEW_SAMPLE, Constants::LOCATION_RESEARCHED,
            Constants::LOCATION_SKETCHES,
        ];
        $result['tiles'] = [];
        foreach ($tileLocations as $location) {
            array_push($result['tiles'], ...array_values($this->tiles->getItemsInLocation($location)->getArrayCopy()));
        }
        $cardLocations = [
            Constants::LOCATION_VOYAGE_DISPLAY, Constants::LOCATION_LETTER_DISPLAY, Constants::LOCATION_BOOK_DISPLAY,
            Constants::LOCATION_UNWRITTEN_BOOKS, Constants::LOCATION_VOYAGES,
        ];
        $result['cards'] = [];
        foreach ($cardLocations as $location) {
            array_push($result['cards'], ...array_values($this->cards->getItemsInLocation($location)->getArrayCopy()));
        }
        // written letters are private (p.14: kept in hand); others only see the count
        array_push($result['cards'], ...array_values($this->cards->getItemsInLocation([Constants::LOCATION_HAND, (string)$currentPlayerId])->getArrayCopy()));

        $result['decks'] = $this->getDeckCounts();
        $topTurnOrder = $this->tiles->getItemOnTop(Constants::LOCATION_TURN_ORDER_STACK);
        // the top turn order tile lies face up: the microscope's turn order tokens go on it
        $result['turnOrderTile'] = $topTurnOrder;
        $result['turnOrderRewards'] = $topTurnOrder ? (ComponentData::turnOrderTiles()[$topTurnOrder->typeArg] ?? []) : [];
        $result['universityTracks'] = ComponentData::universityTracks();

        foreach ($this->playerCounters as $counter) {
            $counter->fillResult($result);
        }
        foreach ($result['players'] as $playerId => &$player) {
            $player['handCount'] = $this->cards->countItemsInLocation([Constants::LOCATION_HAND, (string)$playerId]);
        }
        unset($player);

        $result['round'] = $this->round->get();
        $result['rudder'] = $this->rudder->get();
        $result['turnOrder'] = $this->globals->get(Constants::TURN_ORDER, []);
        $result['nextTurnOrder'] = $this->globals->get(Constants::NEXT_TURN_ORDER, []);
        $result['setupCard'] = $this->globals->get(Constants::SETUP_CARD, null);
        $result['turnOrderSpaces'] = $this->globals->get(Constants::TURN_ORDER_SPACES, []);
        $result['oneTimeRewards'] = $this->globals->get(Constants::ONE_TIME_REWARDS, []);
        $result['pieces'] = $this->globals->get(Constants::PIECES, []);
        $result['coveredCorners'] = $this->globals->get(Constants::COVERED_CORNERS, []);

        return $result;
    }
}
