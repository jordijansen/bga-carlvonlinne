<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Commands\Game;

use Bga\Games\carlvonlinne\Commands\BaseCommand;
use Bga\Games\carlvonlinne\Game;

/**
 * Moves tiles (lenses, samples, sketches, ...), with undo. A move is [tile id, location, locationArg, position, side?];
 * side (optional) is the tile's side / orientation (sample rotation 0-3, flower side), unchanged when null.
 * Notifies `tilesMoved` with the moved tiles (their new location) and the deck counts; the client updates its table.
 */
class MoveTilesCommand extends BaseCommand
{
    /** The moves that revert this command (the tiles' previous locations and sides). */
    public array $previous = [];

    public function __construct(public int $playerId, public array $moves, public string $message = '', public array $args = [])
    {
        foreach ($moves as $move) {
            $tile = Game::$instance->tiles->getItemById((int)$move[0]);
            $this->previous[] = [$tile->id, $tile->location, $tile->locationArg, $tile->position, $tile->side];
        }
    }

    public function do()
    {
        self::apply($this->playerId, $this->moves, $this->message, $this->args);
    }

    public function undo()
    {
        self::apply($this->playerId, array_reverse($this->previous), '', []);
    }

    /** Moves tiles and notifies everyone; also used directly for steps that can't be undone (refills, income phase). */
    public static function apply(int $playerId, array $moves, string $message = '', array $args = []): void
    {
        $game = Game::$instance;
        $ids = [];
        foreach ($moves as $move) {
            [$id, $location, $locationArg, $position, $side] = array_pad(array_values((array)$move), 5, null);
            $game->tiles->moveItem((int)$id, self::location($location, $locationArg, $position));
            if ($side !== null) {
                $tile = $game->tiles->getItemById((int)$id);
                $tile->side = (int)$side;
                $game->tiles->updateItem($tile, ['side']);
            }
            $ids[] = (int)$id;
        }
        $game->notify->all('tilesMoved', $message, [
            ...$args,
            'playerId' => $playerId,
            'tiles' => array_values($game->tiles->getItemsByIds($ids)->getArrayCopy()),
            'decks' => $game->getDeckCounts(),
        ]);
    }

    /** ItemManager location parts, without the trailing empty ones. */
    public static function location(string $location, ?string $locationArg, ?string $position): array
    {
        $parts = [$location, $locationArg, $position];
        while (count($parts) > 1 && end($parts) === null) {
            array_pop($parts);
        }
        return $parts;
    }
}
