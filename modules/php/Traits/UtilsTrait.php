<?php

namespace Bga\Games\carlvonlinne\Traits;

use Bga\GameFramework\NotificationMessage;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Objects\SetupRules;

trait UtilsTrait
{

    /**
     * Called after every action and undo: with the Live scoring option, the player panel scores show the current
     * score breakdown total.
     */
    public function updateLiveScoring()
    {
        if ($this->tableOptions->get(Constants::OPTION_LIVE_SCORING) !== Constants::OPTION_LIVE_SCORING_ENABLED) {
            return;
        }
        foreach ($this->getScoreObject() as $playerId => $score) {
            $this->playerScore->set((int)$playerId, $score['Total'], new NotificationMessage());
            $this->playerScoreAux->set((int)$playerId, $score['Aux'], null);
        }
    }

    /**
     * Score breakdown per player, keyed by player id, in rulebook scoring order. Add one entry per scoring category
     * (also the lines of the client's score sheet). 'Aux' is the tiebreaker.
     *
     * @return array<int, array{Total: int, Aux: int}>
     */
    public function getScoreObject(): array
    {
        // points scored during the game (end-game categories follow in P7)
        $result = [];
        foreach ($this->getPlayerIds() as $playerId) {
            $result[(int)$playerId] = [
                'Total' => $this->bga->playerScore->get((int)$playerId),
                'Aux' => 0,
            ];
        }
        return $result;
    }

    public function isSolo(): bool
    {
        return $this->getPlayersNumber() === 1;
    }

    /** Deck location => number of items (sent with every tile move, gamedatas.decks). */
    public function getDeckCounts(): array
    {
        $result = [];
        foreach ([Constants::LOCATION_SAMPLE_DECK, Constants::LOCATION_SKETCH_DECK, Constants::LOCATION_EXOTIC_DECK,
                     Constants::LOCATION_LENS_SUPPLY, Constants::LOCATION_TURN_ORDER_STACK] as $deck) {
            $result[$deck] = $this->tiles->countItemsInLocation($deck);
        }
        foreach ([Constants::LOCATION_VOYAGE_DECK, Constants::LOCATION_LETTER_DECK, Constants::LOCATION_BOOK_DECK] as $deck) {
            $result[$deck] = $this->cards->countItemsInLocation($deck);
        }
        return $result;
    }

    /** Draws a random tile from a deck onto an empty display slot (not undoable: reveals hidden information). */
    public function refillSlot(string $deck, string $display, string $slot): void
    {
        if ($this->tiles->countItemsInLocation([$display, $slot]) > 0) {
            return;
        }
        $tile = $this->tiles->pickItem($deck, [$display, $slot]);
        if ($tile) {
            $this->notify->all('tilesMoved', '', ['playerId' => 0, 'tiles' => [$this->tiles->getItemById($tile->id)], 'decks' => $this->getDeckCounts()]);
        }
    }

    /**
     * End of a turn: refill the empty sample locations (p.10), sketch locations without an explorer (SpecialRulings R1),
     * the exotic sample display (p.17) and the pond sketches (p.16). Letters (p.14) follow in P4 with the card displays.
     */
    public function endOfTurnRefills(int $playerId): void
    {
        foreach (array_keys(Constants::MAP_LOCATIONS) as $i) {
            $this->refillSlot(Constants::LOCATION_SAMPLE_DECK, Constants::LOCATION_MAP, (string)$i);
        }
        $explorers = array_map(fn($p) => (string)($p['explorer'] ?? ''), (array)$this->globals->get(Constants::PIECES, []));
        for ($i = 0; $i < SetupRules::SKETCH_SPACES; $i++) {
            if (!array_intersect(["sketch$i", "sketch-$i"], $explorers)) {
                $this->refillSlot(Constants::LOCATION_SKETCH_DECK, Constants::LOCATION_SKETCH_SPACE, (string)$i);
            }
        }
        for ($i = 0; $i < SetupRules::EXOTIC_DISPLAY; $i++) {
            $this->refillSlot(Constants::LOCATION_EXOTIC_DECK, Constants::LOCATION_EXOTIC_DISPLAY, (string)$i);
        }
        for ($i = 0; $i < SetupRules::GARDEN_ROWS; $i++) {
            $this->refillSlot(Constants::LOCATION_SKETCH_DECK, Constants::LOCATION_POND_SKETCH, (string)$i);
        }
    }

    //////////////////////////////////////////////////////////////////////////////
    //////////// Notify Decorator functions
    ////////////
    public function decoratePlayerNameNotifArg(string $message, array $args): array {
        // if the notif message contains ${player_name} but it isn't set in the args, add it on args from $args['playerId']
        if (isset($args['playerId']) && !isset($args['player_name']) && str_contains($message, '${player_name}')) {
            if ($args['playerId'] == Constants::RIVAL_ID) {
                $args['player_name'] = 'Rival';
            } else {
                $args['player_name'] = $this->getPlayerNameById($args['playerId']);
            }
        }
        return $args;
    }

    // UTILS
    function getPlayerIds() {
        return array_keys($this->getCollectionFromDB("SELECT player_id FROM player ORDER BY player_no;"));
    }

}
