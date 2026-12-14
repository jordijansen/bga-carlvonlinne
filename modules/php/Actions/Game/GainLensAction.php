<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use stdClass;

/**
 * Taxonomy (p.8): take an upgraded lens from the display into the unused lenses (usable from the next turn), then
 * refill the display from the face-down supply. The refill reveals a random lens: not undoable.
 * Input: tileId (a lens in the display).
 */
class GainLensAction extends Action
{
    private function display(): array
    {
        return array_values(Game::$instance->tiles->getItemsInLocation(Constants::LOCATION_LENS_DISPLAY)->getArrayCopy());
    }

    /** Display and supply empty: nothing to take, the action resolves without effect. */
    public function isAutoResolve(): bool
    {
        return !$this->display();
    }

    public function getActionDescription(): string
    {
        return clienttranslate('take an upgraded lens from the display');
    }

    public function getActionArgs()
    {
        return ['tileIds' => array_map(fn($t) => $t->id, $this->display())];
    }

    public function canBeUndone(): bool
    {
        return $this->isAutoResolve();
    }

    public function confirmationWarning()
    {
        return clienttranslate('A new lens is drawn to refill the display: you can\'t undo this.');
    }

    public function do(?object $input)
    {
        if ($this->isAutoResolve()) {
            parent::do($input);
            return;
        }
        $tile = current(array_filter($this->display(), fn($t) => $t->id === (int)($input->tileId ?? 0)));
        if (!$tile) {
            throw new VisibleSystemException('Invalid lens');
        }
        $slot = $tile->locationArg;
        Game::$instance->commandManager->addCommand($this->playerId, new MoveTilesCommand($this->playerId,
            [[$tile->id, Constants::LOCATION_LENS_POOL, (string)$this->playerId, null]],
            clienttranslate('${player_name} takes an upgraded lens'), ['playerId' => $this->playerId]));
        Game::$instance->refillSlot(Constants::LOCATION_LENS_SUPPLY, Constants::LOCATION_LENS_DISPLAY, (string)$slot);
        parent::do($input);
    }

    public function zombie()
    {
        $ids = $this->getActionArgs()['tileIds'];
        $input = new stdClass();
        $input->tileId = $ids[bga_rand(0, count($ids) - 1)];
        $this->do($input);
    }
}
