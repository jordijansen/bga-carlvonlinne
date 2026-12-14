<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Game;

/**
 * The lens's action, $times times (instrument multiplier). Basic actions: lens = LENS_*; upgraded lenses: upgraded =
 * the lens typeArg (its action + reward / ability once, p.18).
 * TODO P3-P5: queue the basic action (Explore, Research, Correspond, Grow, Sail) $times times; P6: upgraded lens effects.
 * Until then it only logs the action.
 */
class LensAction extends Action
{
    public function __construct(int $playerId, public ?int $lens, public ?int $upgraded, public int $times)
    {
        parent::__construct($playerId);
    }

    public function isAutoResolve(): bool
    {
        return true;
    }

    public function getActionDescription(): string
    {
        return clienttranslate('${lens} ×${times}');
    }

    public function getActionDescriptionArgs(): array
    {
        // ${lens}: the lens action (LENS_*) or 'lens' (upgraded), shown as its icon by the client
        return ['lens' => $this->lens ?? 'lens', 'times' => $this->times];
    }

    public function do(?object $input)
    {
        Game::$instance->notify->all('gameLog', clienttranslate('${player_name} performs ${lens} ×${times} (not implemented yet)'), [
            'playerId' => $this->playerId,
            ...$this->getActionDescriptionArgs(),
        ]);
        parent::do($input);
    }
}
