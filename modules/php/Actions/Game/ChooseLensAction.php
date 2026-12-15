<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainResourceCommand;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\RoundRules;
use stdClass;

/**
 * Step 1 of a turn (p.8): place an available lens on an instrument without a lens. The instrument multiplies the
 * lens's action (1x / 2x / 3x) and gives its bonus (glasses: 3 taxonomy steps, magnifier: a tool or a container,
 * microscope: the turn order token). The wild lens costs 1 coin and copies one basic action (p.18).
 * Input: tileId (lens in the pool), instrument, wildAction (LENS_EXPLORE..LENS_SAIL, wild lens only).
 */
class ChooseLensAction extends Action
{
    const array BASIC_ACTIONS = [Constants::LENS_EXPLORE, Constants::LENS_RESEARCH, Constants::LENS_CORRESPOND, Constants::LENS_GROW, Constants::LENS_SAIL];

    private function lenses(): array
    {
        return array_values(Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_LENS_POOL, (string)$this->playerId])->getArrayCopy());
    }

    private function freeInstruments(): array
    {
        $used = array_map(fn($t) => (string)$t->position,
            Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_WORK_TABLE, (string)$this->playerId])->getArrayCopy());
        return RoundRules::freeInstruments($used);
    }

    private function canPayWild(): bool
    {
        return Game::$instance->playerCounters[Constants::COUNTER_COINS]->get($this->playerId) >= 1;
    }

    private function isWild(object $tile): bool
    {
        return $tile->type === Constants::TILE_BASIC_LENS && $tile->typeArg === Constants::LENS_WILD;
    }

    /** Lenses that can be placed now (the wild lens needs 1 coin). */
    private function usableLenses(): array
    {
        return array_values(array_filter($this->lenses(), fn($t) => !$this->isWild($t) || $this->canPayWild()));
    }

    public function getDisabledReason(): ?string
    {
        return $this->usableLenses() && $this->freeInstruments() ? null : clienttranslate('No lens or instrument available');
    }

    public function getActionDescription(): string
    {
        return clienttranslate('place a lens on an instrument');
    }

    public function getActionArgs()
    {
        return [
            'tileIds' => array_map(fn($t) => $t->id, $this->usableLenses()),
            'instruments' => $this->freeInstruments(),
            'wildActions' => array_map(fn($a) => ['lens' => $a, 'name' => Rewards::lensActionName($a)], self::BASIC_ACTIONS),
        ];
    }

    public function allowsFreeActions(): bool
    {
        return true;
    }

    public function do(?object $input)
    {
        $tile = current(array_filter($this->usableLenses(), fn($t) => $t->id === (int)($input->tileId ?? 0)));
        $instrument = (string)($input->instrument ?? '');
        if (!$tile || !in_array($instrument, $this->freeInstruments(), true)) {
            throw new VisibleSystemException('Invalid lens or instrument');
        }
        $game = Game::$instance;
        $times = RoundRules::MULTIPLIER[$instrument];
        $lensAction = $tile->type === Constants::TILE_BASIC_LENS ? $tile->typeArg : null;

        if ($this->isWild($tile)) {
            $lensAction = (int)($input->wildAction ?? 0);
            if (!in_array($lensAction, self::BASIC_ACTIONS, true)) {
                throw new VisibleSystemException('Invalid wild lens action');
            }
            $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, Constants::COUNTER_COINS, -1));
        }

        $game->commandManager->addCommand($this->playerId, new MoveTilesCommand($this->playerId,
            [[$tile->id, Constants::LOCATION_WORK_TABLE, (string)$this->playerId, $instrument]],
            clienttranslate('${player_name} places the ${lens} lens on the ${instrument_name} (${times}×)'),
            // ${lens}: the lens action (LENS_*) or 'lens' (upgraded), shown as its icon by the client
            ['lens' => $tile->type === Constants::TILE_BASIC_LENS ? $tile->typeArg : 'lens',
                'instrument_name' => Rewards::instrumentName($instrument), 'times' => $times, 'i18n' => ['instrument_name']]));

        // SpecialRulings R9: first the instrument bonus (with all its follow-ups, e.g. a new lens), then the lens action.
        // Separate stacks: the newest stack runs first, so the bonus goes on a newer stack than the lens action.
        $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
            [new LensAction($this->playerId, $lensAction, $tile->type === Constants::TILE_UPGRADED_LENS ? $tile->typeArg : null, $times)]));
        $bonus = match ($instrument) {
            Constants::INSTRUMENT_GLASSES => new GainRewardAction($this->playerId, ['type' => 'taxonomy', 'amount' => 3]),
            Constants::INSTRUMENT_MAGNIFIER => new GainRewardAction($this->playerId, ['type' => 'tool_or_container', 'amount' => 1]),
            default => $game->tiles->countItemsInLocation(Constants::LOCATION_TURN_ORDER_STACK) > 0 ? new TurnOrderTokenAction($this->playerId) : null,
        };
        if ($bonus) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [$bonus]));
        }

        parent::do($input);
    }

    public function zombie()
    {
        $args = $this->getActionArgs();
        $input = new stdClass();
        $input->tileId = $args['tileIds'][bga_rand(0, count($args['tileIds']) - 1)];
        $input->instrument = $args['instruments'][bga_rand(0, count($args['instruments']) - 1)];
        $input->wildAction = self::BASIC_ACTIONS[bga_rand(0, count(self::BASIC_ACTIONS) - 1)];
        $this->do($input);
    }
}
