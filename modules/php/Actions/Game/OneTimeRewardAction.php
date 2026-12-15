<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\SetTableDataCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\MapRules;
use stdClass;

/**
 * First stop at a sample location (p.10): place a player marker on a free one-time reward space and gain its reward.
 * Once per location per player. Input: space (0-3, a free space from actionArgs.spaces).
 */
class OneTimeRewardAction extends Action
{
    public function __construct(int $playerId, public string $location)
    {
        parent::__construct($playerId);
    }

    private function taken(): array
    {
        return (array)(Game::$instance->globals->get(Constants::ONE_TIME_REWARDS, [])[$this->location] ?? []);
    }

    private function rewards(): array
    {
        return (array)(ComponentData::mapLocations()[$this->location]['oneTime'] ?? []);
    }

    public function getActionDescription(): string
    {
        return clienttranslate('choose a one-time reward at ${location_name}');
    }

    public function getActionDescriptionArgs(): array
    {
        return ['location_name' => $this->location];
    }

    public function getActionArgs()
    {
        $rewards = $this->rewards();
        return ['location' => $this->location,
            'spaces' => array_map(fn($s) => ['space' => $s, 'reward' => $rewards[$s] ?? null], MapRules::freeOneTimeSpaces($this->taken()))];
    }

    /** One free space only: no choice. */
    public function isAutoResolve(): bool
    {
        return count(MapRules::freeOneTimeSpaces($this->taken())) <= 1;
    }

    public function do(?object $input)
    {
        $free = MapRules::freeOneTimeSpaces($this->taken());
        $space = $this->isAutoResolve() ? ($free[0] ?? null) : (int)($input->space ?? -1);
        if ($space === null) {
            parent::do($input);
            return;
        }
        if (!in_array($space, $free, true)) {
            throw new VisibleSystemException('Invalid one-time reward space');
        }
        $game = Game::$instance;
        $all = (array)$game->globals->get(Constants::ONE_TIME_REWARDS, []);
        $all[$this->location][$space] = $this->playerId;
        $game->commandManager->addCommand($this->playerId, new SetTableDataCommand(Constants::ONE_TIME_REWARDS, 'oneTimeRewards', $all,
            clienttranslate('${player_name} visits ${location_name} for the first time'), ['playerId' => $this->playerId, 'location_name' => $this->location]));
        $reward = $this->rewards()[$space] ?? null;
        if ($reward !== null) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
                [new GainRewardAction($this->playerId, Rewards::normalise($reward))]));
        }
        parent::do($input);
    }

    public function zombie()
    {
        $free = MapRules::freeOneTimeSpaces($this->taken());
        $input = new stdClass();
        $input->space = $free[bga_rand(0, count($free) - 1)];
        $this->do($input);
    }
}
