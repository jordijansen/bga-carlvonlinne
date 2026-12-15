<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\Game\GainResourceCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainScoreCommand;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\RoundRules;
use stdClass;

/**
 * Income step 1 (p.22): more lenses than slots → discard the excess (never the wild lens; the crate lens isn't in
 * the slots). Each discarded lens: 2 points + 1 coin; it goes to the centre of the taxonomy track.
 * Input: tileIds (exactly the excess number of lenses from the slots).
 */
class DiscardLensesAction extends Action
{
    private function candidates(): array
    {
        $tiles = Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_LENS_POOL, (string)$this->playerId])->getArrayCopy();
        $lenses = [];
        foreach ($tiles as $tile) {
            $lenses[$tile->id] = ['type' => $tile->type, 'typeArg' => $tile->typeArg];
        }
        $ids = RoundRules::discardableLenses($lenses);
        return array_values(array_filter($tiles, fn($t) => in_array($t->id, $ids, true)));
    }

    private function count(): int
    {
        return RoundRules::excessLenses(Game::$instance->tiles->countItemsInLocation([Constants::LOCATION_LENS_POOL, (string)$this->playerId]));
    }

    public function getActionDescription(): string
    {
        return clienttranslate('discard ${count} lens(es)');
    }

    public function getActionDescriptionArgs(): array
    {
        return ['count' => $this->count()];
    }

    public function getActionArgs()
    {
        return ['tileIds' => array_map(fn($t) => $t->id, $this->candidates()), 'count' => $this->count()];
    }

    public function allowsFreeActions(): bool
    {
        return false;
    }

    public function do(?object $input)
    {
        $ids = array_map('intval', (array)($input->tileIds ?? []));
        $candidates = array_map(fn($t) => $t->id, $this->candidates());
        if (count(array_unique($ids)) !== $this->count() || array_diff($ids, $candidates)) {
            throw new VisibleSystemException('Invalid lenses to discard');
        }
        $game = Game::$instance;
        $game->commandManager->addCommand($this->playerId, new MoveTilesCommand($this->playerId,
            array_map(fn($id) => [$id, Constants::LOCATION_DISCARDED_LENSES, (string)$this->playerId, null], $ids),
            clienttranslate('${player_name} discards ${count} lens(es)'), ['count' => count($ids)]));
        $reward = RoundRules::discardReward(count($ids));
        $game->commandManager->addCommand($this->playerId, new GainScoreCommand($this->playerId, $reward['points']));
        $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, Constants::COUNTER_COINS, $reward['coins']));
        parent::do($input);
    }

    public function zombie()
    {
        // a random choice of the excess lenses, with BGA's seeded random (bga_rand)
        $ids = $this->getActionArgs()['tileIds'];
        $chosen = [];
        for ($i = 0; $i < $this->count(); $i++) {
            $chosen[] = array_splice($ids, bga_rand(0, count($ids) - 1), 1)[0];
        }
        $input = new stdClass();
        $input->tileIds = $chosen;
        $this->do($input);
    }
}
