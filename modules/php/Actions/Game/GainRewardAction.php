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
use Bga\Games\carlvonlinne\Objects\MapRules;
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

    /**
     * The options of a reward with a choice (one unit at a time), null = no choice. Static options from
     * Rewards::choices; P3 rewards depend on the player's state:
     *  - lecture_two: a pair of different tracks ("lecture_green+lecture_orange")
     *  - location_reward: "location:<key>" for each visited sample location (key: MapRules::inputKey)
     *  - buy_sample: "buy:<key>" for each visited location with a sample the player can pay and place
     *  - research_corner: "corner:<tileId>:<printed corner>" for each uncovered corner in the library
     * An empty list means nothing can be gained (the reward resolves without effect).
     */
    private function choices(): ?array
    {
        $type = $this->reward['type'];
        $game = Game::$instance;
        if ($type === 'lecture_two') {
            $tracks = Constants::TRACKS;
            return ["lecture_$tracks[0]+lecture_$tracks[1]", "lecture_$tracks[0]+lecture_$tracks[2]", "lecture_$tracks[1]+lecture_$tracks[2]"];
        }
        if ($type === 'location_reward' || $type === 'buy_sample') {
            $result = [];
            foreach ((array)$game->globals->get(Constants::ONE_TIME_REWARDS, []) as $location => $taken) {
                if (!MapRules::isSampleLocation((string)$location) || !MapRules::hasVisited((array)$taken, $this->playerId)) {
                    continue;
                }
                // input keys (MapRules::inputKey): location names have non-ASCII letters BGA rejects in action input
                $key = MapRules::inputKey((string)$location);
                if ($type === 'location_reward') {
                    $result[] = "location:$key";
                } elseif ($this->buyableSample((string)$location) !== null) {
                    $result[] = "buy:$key";
                }
            }
            return $result;
        }
        if ($type === 'research_corner') {
            return array_map(fn($c) => "corner:$c[0]:$c[1]", Library::uncoveredCorners($this->playerId));
        }
        return Rewards::choices($type);
    }

    /** The sample at a location, if the player can pay it and has a free library space. */
    private function buyableSample(string $location): ?object
    {
        $index = array_search($location, Constants::MAP_LOCATIONS, true);
        $sample = $index === false ? null : Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_MAP, (string)$index])->first();
        return $sample !== null && Library::freeSpaces($this->playerId)
            && Game::$instance->playerCounters[Constants::COUNTER_CONTAINERS]->get($this->playerId) >= (int)($sample->getData()['cost'] ?? 0)
            ? $sample : null;
    }

    public function isAutoResolve(): bool
    {
        $choices = $this->choices();
        return $choices === null || $choices === [];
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
        return ['reward' => $this->reward, 'options' => array_map(fn($o) => ['type' => $o, 'name' => Rewards::typeName($o), 'icon' => $this->optionIcon($o)], $choices)];
    }

    /** The reward shown as the option's icon (client): a corner's reward, a location's reward. */
    private function optionIcon(string $option): ?string
    {
        if (str_starts_with($option, 'corner:')) {
            [, $tileId, $corner] = explode(':', $option);
            $value = Library::samples($this->playerId)[(int)$tileId]['corners'][(int)$corner] ?? null;
            return $value === null ? null : Rewards::normalise($value)['type'];
        }
        if (str_starts_with($option, 'location:')) {
            $reward = ComponentData::mapLocations()[MapRules::fromInputKey(substr($option, 9))]['reward'] ?? null;
            return $reward === null ? null : Rewards::normalise($reward)['type'];
        }
        return null;
    }

    public function do(?object $input)
    {
        $choices = $this->choices();
        if ($choices === []) {
            Game::$instance->notify->all('gameLog', clienttranslate('${player_name} can\'t use ${reward_name}'), [
                'playerId' => $this->playerId, 'reward_name' => Rewards::typeName($this->reward['type']), 'i18n' => ['reward_name'],
            ]);
        } elseif ($choices !== null) {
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

        if (str_contains($type, '+')) {
            // lecture_two: one lecture on each of the two chosen tracks
            foreach (explode('+', $type) as $part) {
                $follow[] = new GainRewardAction($this->playerId, ['type' => $part, 'amount' => $amount]);
            }
        } elseif (str_starts_with($type, 'location:')) {
            $reward = ComponentData::mapLocations()[MapRules::fromInputKey(substr($type, 9))]['reward'] ?? null;
            if ($reward !== null) {
                $follow[] = new GainRewardAction($this->playerId, Rewards::normalise($reward));
            }
        } elseif (str_starts_with($type, 'buy:')) {
            $sample = $this->buyableSample(MapRules::fromInputKey(substr($type, 4)));
            if ($sample !== null) {
                Explore::takeSample($this->playerId, $sample, true);
            }
        } elseif (str_starts_with($type, 'corner:')) {
            [, $tileId, $corner] = explode(':', $type);
            $value = Library::samples($this->playerId)[(int)$tileId]['corners'][(int)$corner] ?? null;
            if ($value !== null) {
                $follow = array_map(fn($r) => new GainRewardAction($this->playerId, $r), Library::cover($this->playerId, [[(int)$tileId, (int)$corner, $value]]));
            }
        } elseif ($type === 'explore' || $type === 'research') {
            $follow = LensAction::basicActions($this->playerId, $type === 'explore' ? Constants::LENS_EXPLORE : Constants::LENS_RESEARCH, $amount);
        } elseif ($type === 'points') {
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
            // TODO P4-P6: a reward type of a later phase (sketch trigger, letter, voyage, plant, ...): logged, not
            // resolved yet. Add each new type to Rewards::typeName (translated) and resolve it above.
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
        if ($choices === null || $choices === []) {
            parent::zombie();
            return;
        }
        $input = new stdClass();
        $input->option = $choices[bga_rand(0, count($choices) - 1)];
        $this->do($input);
    }
}
