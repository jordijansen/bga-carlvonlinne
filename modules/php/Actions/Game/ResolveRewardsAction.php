<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Game;
use stdClass;

/**
 * Several rewards gained at once, in the order the player chooses (SpecialRulings R13: research globe + corners,
 * corners touched when placing a sample). Each chosen reward, with everything it triggers, resolves before the next
 * is chosen. One reward left: resolves on its own. Input: index (into actionArgs.rewards).
 */
class ResolveRewardsAction extends Action
{
    /** @param array<int, array{type: string, amount: int}> $rewards */
    public function __construct(int $playerId, public array $rewards)
    {
        parent::__construct($playerId);
    }

    /** Queue the rewards: directly when there is one, else as a choice of order. */
    public static function queue(int $playerId, array $rewards): void
    {
        $rewards = array_values(array_map(fn($r) => Rewards::normalise($r), $rewards));
        if (!$rewards) {
            return;
        }
        $action = count($rewards) === 1 ? new GainRewardAction($playerId, $rewards[0]) : new ResolveRewardsAction($playerId, $rewards);
        Game::$instance->commandManager->addCommand($playerId, new GainActionsCommand($playerId, null, [$action]));
    }

    /** The rewards as arrays: rebuilt from the action log they are stdClass objects (ReflectionUtils). */
    private function rewardList(): array
    {
        return array_values(array_map(fn($r) => Rewards::normalise($r), $this->rewards));
    }

    public function getActionDescription(): string
    {
        return clienttranslate('choose which reward to take first');
    }

    public function getActionArgs()
    {
        return ['rewards' => $this->rewardList()];
    }

    public function do(?object $input)
    {
        $index = (int)($input->index ?? -1);
        $rewards = $this->rewardList();
        if (!isset($rewards[$index])) {
            throw new VisibleSystemException('Invalid reward');
        }
        $chosen = $rewards[$index];
        array_splice($rewards, $index, 1);
        // the rest on an older stack, the chosen reward on the newest: it (and its follow-ups) resolves first
        self::queue($this->playerId, $rewards);
        Game::$instance->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
            [new GainRewardAction($this->playerId, $chosen)]));
        parent::do($input);
    }

    public function zombie()
    {
        $input = new stdClass();
        $input->index = bga_rand(0, count($this->rewards) - 1);
        $this->do($input);
    }
}
