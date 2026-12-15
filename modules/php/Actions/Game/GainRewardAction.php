<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainResourceCommand;
use Bga\Games\carlvonlinne\Commands\Game\GainScoreCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\TrackRules;
use stdClass;

/**
 * Gain one reward {type, amount} (vocabulary: Rewards). Resolves on its own, except rewards with a choice
 * (Rewards::choices): the player picks one option for 1 unit; the rest is queued again. Follow-ups (new lenses
 * from taxonomy, track bonuses) are queued on a new stack, so they resolve right after.
 * Input (choices only): option (a reward type from actionArgs.options).
 */
class GainRewardAction extends Action
{
    public array $reward;

    public function __construct(int $playerId, array $reward)
    {
        parent::__construct($playerId);
        $this->reward = ['type' => (string)$reward['type'], 'amount' => (int)($reward['amount'] ?? 1)];
    }

    private function choices(): ?array
    {
        return Rewards::choices($this->reward['type']);
    }

    public function isAutoResolve(): bool
    {
        return $this->choices() === null;
    }

    public function getActionDescription(): string
    {
        return $this->choices() === null ? clienttranslate('gain ${amount} ${resource}') : clienttranslate('choose ${reward_name} (${amount})');
    }

    public function getActionDescriptionArgs(): array
    {
        // ${resource}: the reward type, shown as its icon by the client
        return ['amount' => $this->reward['amount'], 'resource' => $this->reward['type'],
            'reward_name' => Rewards::typeName($this->reward['type']), 'i18n' => ['reward_name']];
    }

    public function getActionArgs()
    {
        $choices = $this->choices() ?? [];
        return ['reward' => $this->reward, 'options' => array_map(fn($o) => ['type' => $o, 'name' => Rewards::typeName($o)], $choices)];
    }

    public function do(?object $input)
    {
        $choices = $this->choices();
        if ($choices !== null) {
            $option = (string)($input->option ?? '');
            if (!in_array($option, $choices, true)) {
                throw new VisibleSystemException('Invalid reward option');
            }
            $this->gain(['type' => $option, 'amount' => 1]);
            if ($this->reward['amount'] > 1) {
                Game::$instance->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
                    [new GainRewardAction($this->playerId, ['type' => $this->reward['type'], 'amount' => $this->reward['amount'] - 1])]));
            }
        } else {
            $this->gain($this->reward);
        }
        parent::do($input);
    }

    /** Applies a reward without a choice. */
    private function gain(array $reward): void
    {
        $game = Game::$instance;
        $type = $reward['type'];
        $amount = (int)$reward['amount'];
        $follow = [];

        if ($type === 'points') {
            $game->commandManager->addCommand($this->playerId, new GainScoreCommand($this->playerId, $amount));
        } elseif ($type === 'lens') {
            for ($i = 0; $i < $amount; $i++) {
                $follow[] = new GainLensAction($this->playerId);
            }
        } elseif ($type === 'taxonomy') {
            $from = $game->playerCounters[Constants::COUNTER_TAXONOMY]->get($this->playerId);
            $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, Constants::COUNTER_TAXONOMY, $amount));
            for ($i = 0; $i < TrackRules::lensesGained($from, $amount); $i++) {
                $follow[] = new GainLensAction($this->playerId);
            }
        } elseif (str_starts_with($type, 'lecture_') && Rewards::counterFor($type) !== null) {
            $follow = $this->lecture(substr($type, 8), $amount);
        } elseif (str_starts_with($type, 'knowledge_') && in_array(substr($type, 10), Constants::KNOWLEDGE, true)) {
            for ($i = 0; $i < $amount; $i++) {
                $current = $game->playerCounters[$type]->get($this->playerId);
                [$markers, $points] = TrackRules::gainKnowledge($current);
                if ($markers) {
                    $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, $type, $markers));
                } else {
                    $game->commandManager->addCommand($this->playerId, new GainScoreCommand($this->playerId, $points));
                }
            }
        } elseif (Rewards::counterFor($type) !== null) {
            $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, (string)Rewards::counterFor($type), $amount));
        } else {
            // TODO P3: a reward type of a later phase (sample, sketch, voyage, ...): logged, not resolved yet. Add each
            // new type to Rewards::typeName (translated) and resolve it above.
            $game->notify->all('gameLog', clienttranslate('${player_name}: reward ${reward_name} is not implemented yet'), [
                'playerId' => $this->playerId, 'reward_name' => Rewards::typeName($type), 'i18n' => ['reward_name'],
            ]);
        }

        if ($follow) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, $follow));
        }
    }

    /** Lectures on a track: move the speech token, collect the bonuses entered on the way (p.9). @return Action[] follow-ups */
    private function lecture(string $track, int $steps): array
    {
        $game = Game::$instance;
        $counter = Constants::COUNTER_LECTURE_ . $track;
        $data = ComponentData::universityTracks()[$track] ?? ['spaces' => 16, 'bonuses' => []];
        $last = (int)$data['spaces'];
        $from = $game->playerCounters[$counter]->get($this->playerId);
        $others = array_filter($game->playerCounters[$counter]->getAll(), fn($v, $id) => (int)$id !== $this->playerId && $v >= $last, ARRAY_FILTER_USE_BOTH);
        $to = TrackRules::advanceLecture($from, $steps, $last, count($others) > 0);
        if ($to === $from) {
            return [];
        }
        $game->commandManager->addCommand($this->playerId, new GainResourceCommand($this->playerId, $counter, $to - $from));
        return array_map(fn($bonus) => new GainRewardAction($this->playerId, (array)$bonus), TrackRules::bonusesReached((array)$data['bonuses'], $from, $to));
    }

    public function zombie()
    {
        $choices = $this->choices();
        if ($choices === null) {
            parent::zombie();
            return;
        }
        $input = new stdClass();
        $input->option = $choices[bga_rand(0, count($choices) - 1)];
        $this->do($input);
    }
}
