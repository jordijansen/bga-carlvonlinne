<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\MapRules;
use stdClass;

/**
 * The investigation of an explore (p.11):
 *  - sample location: gain the reward beside the location's name OR pay the sample's containers to take it into the
 *    library (max 4 samples). Input: choice "reward" | "sample".
 *  - sketch location: gain the sketch (none there: a random one, SpecialRulings R12) and the location reward. No choice.
 */
class InvestigateAction extends Action
{
    public function __construct(int $playerId, public string $node)
    {
        parent::__construct($playerId);
    }

    private function sample(): ?object
    {
        $index = array_search($this->node, Constants::MAP_LOCATIONS, true);
        return $index === false ? null : Game::$instance->tiles->getItemsInLocation([Constants::LOCATION_MAP, (string)$index])->first();
    }

    /** The sample can be taken: it lies there, the player can pay its containers and has a free library space. */
    private function canTakeSample(): bool
    {
        $sample = $this->sample();
        return $sample !== null && Library::freeSpaces($this->playerId)
            && Game::$instance->playerCounters[Constants::COUNTER_CONTAINERS]->get($this->playerId) >= (int)($sample->getData()['cost'] ?? 0);
    }

    /** Why the sample can't be taken (shown on the disabled button), or null. */
    private function sampleBlocked(): ?string
    {
        $sample = $this->sample();
        if ($sample === null) {
            return clienttranslate('No sample at this location');
        }
        if (!Library::freeSpaces($this->playerId)) {
            return clienttranslate('Your library is full (4 samples)');
        }
        if (Game::$instance->playerCounters[Constants::COUNTER_CONTAINERS]->get($this->playerId) < (int)($sample->getData()['cost'] ?? 0)) {
            return clienttranslate('Not enough containers');
        }
        return null;
    }

    /** Only a sample location with a sample tile offers a choice (also when the sample can't be taken: the reason shows). */
    public function isAutoResolve(): bool
    {
        return MapRules::sketchSpace($this->node) !== null || $this->sample() === null;
    }

    /** R12: an empty sketch location draws a random sketch: not undoable. */
    public function canBeUndone(): bool
    {
        // Action::do asks again after the investigation, when the board sketch is already taken: use the answer
        // from before any change
        return $this->undoable ?? $this->drawsRandomSketch() === false;
    }

    /** Decided before do() changes anything (see canBeUndone). */
    public ?bool $undoable = null;

    /** R12: an empty sketch location with sketches left in the supply draws a random one. */
    private function drawsRandomSketch(): bool
    {
        $space = MapRules::sketchSpace($this->node);
        $tiles = Game::$instance->tiles;
        return $space !== null && $tiles->countItemsInLocation([Constants::LOCATION_SKETCH_SPACE, (string)$space]) === 0
            && $tiles->countItemsInLocation(Constants::LOCATION_SKETCH_DECK) > 0;
    }

    public function confirmationWarning()
    {
        return clienttranslate('A random sketch is drawn: you can\'t undo this.');
    }

    public function getActionDescription(): string
    {
        return clienttranslate('investigate ${location_name}: the location reward or the sample');
    }

    public function getActionDescriptionArgs(): array
    {
        return ['location_name' => ExploreAction::nodeName($this->node), 'i18n' => ['location_name']];
    }

    public function getActionArgs()
    {
        $sample = $this->sample();
        return [
            'node' => $this->node,
            'reward' => ComponentData::mapLocations()[$this->node]['reward'] ?? null,
            'sampleTileId' => $sample?->id,
            'cost' => (int)($sample?->getData()['cost'] ?? 0),
            'canTakeSample' => $this->canTakeSample(),
            'sampleBlocked' => $this->sampleBlocked(),
        ];
    }

    public function do(?object $input)
    {
        $this->undoable = !$this->drawsRandomSketch();
        $sketchSpace = MapRules::sketchSpace($this->node);
        if ($sketchSpace !== null) {
            $this->investigateSketch($sketchSpace);
        } else {
            $choice = $this->isAutoResolve() ? 'reward' : (string)($input->choice ?? '');
            if ($choice === 'sample') {
                if (!$this->canTakeSample()) {
                    throw new VisibleSystemException('The sample can not be taken');
                }
                Explore::takeSample($this->playerId, $this->sample(), true);
            } elseif ($choice === 'reward') {
                $this->gain(ComponentData::mapLocations()[$this->node]['reward'] ?? null);
            } else {
                throw new VisibleSystemException('Invalid investigation');
            }
        }
        parent::do($input);
    }

    /** Sketch location: the sketch (if any) above the player board, and the location reward. */
    private function investigateSketch(int $space): void
    {
        $game = Game::$instance;
        $sketch = $game->tiles->getItemsInLocation([Constants::LOCATION_SKETCH_SPACE, (string)$space])->first();
        if ($sketch) {
            Explore::gainSketch($this->playerId, $sketch->id);
        } else {
            // SpecialRulings R12: no sketch there, a random one from the supply. A direct move (no command) is only
            // allowed because this action can't be undone (canBeUndone() = false): don't copy into undoable actions
            $drawn = $game->tiles->pickItem(Constants::LOCATION_SKETCH_DECK, [Constants::LOCATION_SKETCHES, (string)$this->playerId]);
            if ($drawn) {
                MoveTilesCommand::apply($this->playerId, [[$drawn->id, Constants::LOCATION_SKETCHES, (string)$this->playerId, null]],
                    clienttranslate('${player_name} gains a random sketch'));
            }
        }
        $this->gain(ComponentData::sketchLocations()[(string)$space] ?? null);
    }

    private function gain(mixed $reward): void
    {
        if ($reward !== null) {
            Game::$instance->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
                [new GainRewardAction($this->playerId, Rewards::normalise($reward))]));
        }
    }

    public function zombie()
    {
        $input = new stdClass();
        $input->choice = $this->canTakeSample() && bga_rand(0, 1) === 1 ? 'sample' : 'reward';
        $this->do($input);
    }
}
