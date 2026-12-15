<?php

namespace Bga\Games\carlvonlinne\Traits;

use Bga\GameFramework\Components\ItemManager\ItemManager;
use Bga\Games\carlvonlinne\Actions\Game\Rewards;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\SetupRules;
use Bga\Games\carlvonlinne\States\Game\PlayerTurnStart;

trait SetupTrait
{

    /**
     * This method is called only once, when a new game is launched. In this method, you must setup the game
     *  according to the game rules, so that the game is ready to be played.
     */
    protected function setupNewGame($players, $options = [])
    {
        $this->tiles->initDb();
        $this->cards->initDb();

        // Set the colors of the players with HTML color code. The number of colors defined in gameinfos.jsonc
        // must correspond to the maximum number of players allowed for the game.
        $gameinfos = $this->getGameinfos();
        $default_colors = $gameinfos['player_colors'];

        $query_values = [];
        foreach ($players as $player_id => $player) {
            $query_values[] = vsprintf("(%s, '%s', '%s')", [
                $player_id,
                array_shift($default_colors),
                addslashes($player["player_name"]),
            ]);
        }

        static::DbQuery(
            sprintf(
                "INSERT INTO `player` (`player_id`, `player_color`, `player_name`) VALUES %s",
                implode(",", $query_values)
            )
        );

        // no reattributeColorsBasedOnPreferences: the game's colours are the pieces' exact colours, not BGA palette colours
        $this->reloadPlayersBasicInfos();

        $playerIds = $this->getPlayerIds();
        $this->setupComponents($playerIds);
        $this->setupPlayers($playerIds);
        $this->setupTurnOrderRewards();

        $this->playerStats->init(['turns'], 0);

        $this->globals->set(Constants::TURN_INDEX, 0);
        $this->gamestate->changeActivePlayer((int)$playerIds[0]);
        return PlayerTurnStart::class;
    }

    /** Game setup, rulebook p.6-7 (step numbers in the comments). */
    private function setupComponents(array $playerIds): void
    {
        $tiles = fn(string $type, array $typeArgs, string $location) => array_map(
            fn($typeArg) => ['location' => $location, 'type' => $type, 'typeArg' => $typeArg], $typeArgs);

        // 3. exotic samples: stack + display of 3
        $this->tiles->createItems($tiles(Constants::TILE_EXOTIC_SAMPLE, range(1, SetupRules::EXOTIC_SAMPLES), Constants::LOCATION_EXOTIC_DECK));
        $this->fillSlots($this->tiles, Constants::LOCATION_EXOTIC_DECK, Constants::LOCATION_EXOTIC_DISPLAY, SetupRules::EXOTIC_DISPLAY);

        // 4. rudder: random starting alignment
        $this->rudder->initDb(bga_rand(0, SetupRules::RUDDER_SEGMENTS - 1));

        // 5. voyage cards (starting ones are dealt in player setup)
        $voyages = ComponentData::voyages();
        $this->cards->createItems(array_map(fn($t) => ['location' => Constants::LOCATION_VOYAGE_DECK, 'type' => Constants::CARD_VOYAGE, 'typeArg' => $t],
            SetupRules::typeArgs($voyages, false)));
        $this->cards->createItems(array_map(fn($t) => ['location' => Constants::LOCATION_BOX, 'type' => Constants::CARD_VOYAGE, 'typeArg' => $t],
            SetupRules::typeArgs($voyages, true)));
        $this->fillSlots($this->cards, Constants::LOCATION_VOYAGE_DECK, Constants::LOCATION_VOYAGE_DISPLAY, SetupRules::VOYAGE_DISPLAY);

        // 6-7. sample tiles: one on each of the 8 map locations
        $this->tiles->createItems($tiles(Constants::TILE_SAMPLE, range(1, SetupRules::SAMPLES), Constants::LOCATION_SAMPLE_DECK));
        $this->fillSlots($this->tiles, Constants::LOCATION_SAMPLE_DECK, Constants::LOCATION_MAP, SetupRules::MAP_SAMPLE_LOCATIONS);

        // 8-9. sketches: one on each of the 4 map sketch spaces; 15. one under each pond
        $this->tiles->createItems($tiles(Constants::TILE_SKETCH, range(1, SetupRules::SKETCHES), Constants::LOCATION_SKETCH_DECK));
        $this->fillSlots($this->tiles, Constants::LOCATION_SKETCH_DECK, Constants::LOCATION_SKETCH_SPACE, SetupRules::SKETCH_SPACES);
        $this->fillSlots($this->tiles, Constants::LOCATION_SKETCH_DECK, Constants::LOCATION_POND_SKETCH, SetupRules::GARDEN_ROWS);

        // 11. one random garden reward tile per shape
        $byShape = [];
        foreach (SetupRules::GARDEN_REWARD_SHAPES as $typeArg => $shape) {
            $byShape[$shape][] = $typeArg;
        }
        foreach ($byShape as $shape => $typeArgs) {
            $chosen = $typeArgs[bga_rand(0, count($typeArgs) - 1)];
            foreach ($typeArgs as $typeArg) {
                $this->tiles->createItems([['location' => $typeArg === $chosen ? Constants::LOCATION_GARDEN_REWARD : Constants::LOCATION_BOX,
                    'locationArg' => $typeArg === $chosen ? $shape : null, 'type' => Constants::TILE_GARDEN_REWARD, 'typeArg' => $typeArg]]);
            }
        }

        // 12. turn order tiles: shuffled stack (the top one is used for setup and discarded, step 22)
        $this->tiles->createItems($tiles(Constants::TILE_TURN_ORDER, range(1, SetupRules::TURN_ORDER_TILES), Constants::LOCATION_TURN_ORDER_STACK));
        $this->tiles->shuffle(Constants::LOCATION_TURN_ORDER_STACK);

        // 13. 4 upgraded lenses in the display, the rest is the supply (the 2 spare lenses stay in the box)
        $this->tiles->createItems($tiles(Constants::TILE_UPGRADED_LENS, range(1, SetupRules::UPGRADED_LENSES), Constants::LOCATION_LENS_SUPPLY));
        $this->fillSlots($this->tiles, Constants::LOCATION_LENS_SUPPLY, Constants::LOCATION_LENS_DISPLAY, SetupRules::LENS_DISPLAY);

        // 14. a random pond tile on each of the 3 ponds, the rest back to the box
        $ponds = range(1, SetupRules::POND_TILES);
        shuffle($ponds);
        foreach ($ponds as $i => $typeArg) {
            $this->tiles->createItems([['location' => $i < SetupRules::GARDEN_ROWS ? Constants::LOCATION_POND : Constants::LOCATION_BOX,
                'locationArg' => $i < SetupRules::GARDEN_ROWS ? (string)$i : null, 'type' => Constants::TILE_POND, 'typeArg' => $typeArg]]);
        }

        // 17-18. 3 random scoring tiles on the university tracks (golden side), the other 4 on the achievement bar (red side)
        $scoring = range(1, SetupRules::SCORING_TILES);
        shuffle($scoring);
        foreach ($scoring as $i => $typeArg) {
            $onTrack = $i < SetupRules::UNIVERSITY_TRACKS;
            $this->tiles->createItems([['location' => $onTrack ? Constants::LOCATION_UNIVERSITY : Constants::LOCATION_ACHIEVEMENT,
                'locationArg' => (string)($onTrack ? $i : $i - SetupRules::UNIVERSITY_TRACKS), 'type' => Constants::TILE_SCORING, 'typeArg' => $typeArg]]);
        }

        // 19. letters: deck + display of 3
        $this->cards->createItems(array_map(fn($t) => ['location' => Constants::LOCATION_LETTER_DECK, 'type' => Constants::CARD_LETTER, 'typeArg' => $t],
            range(1, SetupRules::LETTERS)));
        $this->fillSlots($this->cards, Constants::LOCATION_LETTER_DECK, Constants::LOCATION_LETTER_DISPLAY, SetupRules::LETTER_DISPLAY);

        // 20. books: deck + display of 3 (starting books are dealt in player setup)
        $books = ComponentData::books();
        $this->cards->createItems(array_map(fn($t) => ['location' => Constants::LOCATION_BOOK_DECK, 'type' => Constants::CARD_BOOK, 'typeArg' => $t],
            SetupRules::typeArgs($books, false)));
        $this->cards->createItems(array_map(fn($t) => ['location' => Constants::LOCATION_BOX, 'type' => Constants::CARD_BOOK, 'typeArg' => $t],
            SetupRules::typeArgs($books, true)));
        $this->fillSlots($this->cards, Constants::LOCATION_BOOK_DECK, Constants::LOCATION_BOOK_DISPLAY, SetupRules::BOOK_DISPLAY);

        // starting sample tiles: all in the box, dealt with the starting books
        $this->tiles->createItems($tiles(Constants::TILE_STARTING_SAMPLE, range(1, SetupRules::STARTING_SAMPLES), Constants::LOCATION_BOX));

        $this->round->initDb(1);

        // 22. turn order: random first player (BGA's seat order); markers right-aligned on the top turn order tile
        $this->globals->set(Constants::TURN_ORDER, $playerIds);
        $this->globals->set(Constants::NEXT_TURN_ORDER, []);
        $this->globals->set(Constants::TURN_ORDER_SPACES, SetupRules::initialTurnOrderSpaces($playerIds));

        // 2-3 players: random setup card (side = player count): dummy markers block one-time rewards, dummy flowers in the garden
        $blocked = [];
        $card = null;
        if (SetupRules::usesSetupCard(count($playerIds))) {
            $card = bga_rand(1, 4);
            $setup = ComponentData::setupCards()[$card . '-' . count($playerIds)] ?? ['blocked' => [], 'flowers' => []];
            $blocked = SetupRules::blockedRewardSpaces($setup['blocked']);
            $flowers = SetupRules::flowerTypeArgs();
            shuffle($flowers);
            foreach ($setup['flowers'] as $i => $flower) {
                $this->tiles->createItems([['location' => Constants::LOCATION_GARDEN, 'locationArg' => (string)$flower['space'],
                    'type' => Constants::TILE_FLOWER, 'typeArg' => $flowers[$i], 'owner' => Constants::DUMMY_PLAYER_ID, 'side' => $flower['dark'] ? 1 : 0]]);
            }
        }
        $this->globals->set(Constants::SETUP_CARD, $card);
        $this->globals->set(Constants::ONE_TIME_REWARDS, $blocked);
    }

    /**
     * 22. After all players placed their turn order marker: gain the space's benefit, then discard the top tile.
     * The turn order rewards are all plain counters (coin, tool, container, 1 lecture, 1 taxonomy step: no track bonus
     * or new lens can be reached from the start), so they are applied directly, without the action engine.
     */
    private function setupTurnOrderRewards(): void
    {
        $top = $this->tiles->getItemOnTop(Constants::LOCATION_TURN_ORDER_STACK);
        if ($top === null) {
            return;
        }
        $rewards = ComponentData::turnOrderTiles()[$top->typeArg] ?? [];
        $gained = [];
        foreach ($this->globals->get(Constants::TURN_ORDER_SPACES, []) as $playerId => $space) {
            $reward = $rewards[$space] ?? null;
            $counter = $reward ? Rewards::counterFor((string)$reward['type']) : null;
            if ($counter !== null) {
                $this->playerCounters[$counter]->inc((int)$playerId, (int)$reward['amount'], null);
                $gained[] = ['playerId' => (int)$playerId, 'space' => (int)$space, 'counter' => $counter, 'amount' => (int)$reward['amount']];
            }
        }
        // logged at the start of the first turn (PlayerTurnStart): notifications sent during setup aren't shown
        $this->globals->set(Constants::SETUP_REWARDS, $gained);
        $this->tiles->moveItem($top, Constants::LOCATION_BOX);
    }

    /** Player setup, rulebook p.5 (step numbers in the comments). */
    private function setupPlayers(array $playerIds): void
    {
        $advanced = false; // TODO P8: advanced game option (p.24)
        $startingBooks = SetupRules::typeArgs(ComponentData::books(), true);
        $startingVoyages = SetupRules::typeArgs(ComponentData::voyages(), true);
        shuffle($startingBooks);
        shuffle($startingVoyages);

        foreach (array_merge([Constants::COUNTER_TAXONOMY], array_map(fn($t) => Constants::COUNTER_LECTURE_ . $t, Constants::TRACKS),
            array_map(fn($k) => Constants::COUNTER_KNOWLEDGE_ . $k, Constants::KNOWLEDGE)) as $name) {
            $this->playerCounters[$name]->initDb($playerIds, 0); // 4. taxonomy top space; 16. leftmost track spaces
        }
        // 15. starting resources (1 container, 1 tool, 1 coin)
        foreach (SetupRules::startingResources($advanced) as $name => $value) {
            $this->playerCounters[$name]->initDb($playerIds, $value);
        }

        $pieces = [];
        foreach ($playerIds as $i => $playerId) {
            $pid = (string)$playerId;
            // 5. flower tiles
            $this->tiles->createItems(array_map(fn($blooms) => ['location' => Constants::LOCATION_FLOWER_SUPPLY, 'locationArg' => $pid,
                'type' => Constants::TILE_FLOWER, 'typeArg' => $blooms, 'owner' => $playerId], SetupRules::flowerTypeArgs()));
            // 7-8. basic lenses: wild lens locked in the crate, the others available
            foreach (range(Constants::LENS_EXPLORE, Constants::LENS_WILD) as $lens) {
                [$location, $position] = SetupRules::basicLensLocation($lens);
                $this->tiles->createItems([['location' => $location, 'locationArg' => $pid, 'position' => $position,
                    'type' => Constants::TILE_BASIC_LENS, 'typeArg' => $lens, 'owner' => $playerId]]);
            }
            // 10-11. random starting book + matching starting sample in the library.
            // The player may choose one of the marked library spaces (estimate: left column, misc/icon-estimates.json);
            // TODO P3 (SpecialRulings R10): the player places it on any library space, in any orientation, as a first
            // action (corner rewards touching the researcher are gained; needs the corner data). Until then the first space.
            $book = $startingBooks[$i];
            $this->cards->moveItem($this->getComponent($this->cards, Constants::CARD_BOOK, $book), [Constants::LOCATION_UNWRITTEN_BOOKS, $pid]);
            $sample = SetupRules::startingSampleForBook($book);
            $this->tiles->moveItem($this->getComponent($this->tiles, Constants::TILE_STARTING_SAMPLE, $sample),
                [Constants::LOCATION_LIBRARY, $pid, SetupRules::STARTING_SAMPLE_SPACES[0]]);
            // 12-14. random starting voyage card, a ship on its harbour
            $voyage = $this->getComponent($this->cards, Constants::CARD_VOYAGE, $startingVoyages[$i]);
            $this->cards->moveItem($voyage, [Constants::LOCATION_VOYAGES, $pid]);
            // 9. researcher in the library centre; 10. explorer in Lund (game setup)
            $pieces[$pid] = ['explorer' => Constants::MAP_START, 'researcher' => '1,1', 'ships' => [(string)$voyage->id => 0]];
        }
        $this->globals->set(Constants::PIECES, $pieces);
    }

    /** Fill slots 0..n-1 of a display from a deck. */
    private function fillSlots(ItemManager $manager, string $deck, string $display, int $slots): void
    {
        for ($slot = 0; $slot < $slots; $slot++) {
            $manager->pickItem($deck, [$display, (string)$slot]);
        }
    }

    /** The single component with this type and typeArg. */
    private function getComponent(ItemManager $manager, string $type, ?int $typeArg): object
    {
        $item = $manager->getItemsByFieldNames(['type' => $type, 'typeArg' => $typeArg])->first();
        if ($item === null) {
            throw new \BgaSystemException("Missing $type $typeArg");
        }
        return $item;
    }
}
