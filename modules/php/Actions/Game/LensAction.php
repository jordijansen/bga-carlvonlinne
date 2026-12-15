<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\GainActionsCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;

/**
 * The lens's action, $times times (instrument multiplier). Basic actions: lens = LENS_*; upgraded lenses: upgraded =
 * the lens typeArg (its action + reward / ability once, p.18).
 * Explore and Research are queued $times times (P3); TODO P4-P5: Correspond, Grow, Sail; P6: upgraded lens effects.
 * Those are only logged until then.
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
        $actions = self::basicActions($this->playerId, $this->upgraded === null ? $this->lens : null, $this->times);
        if ($actions) {
            Game::$instance->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [$actions[0]]));
            // one stack per action: each one (with its follow-ups, e.g. the investigation) resolves before the next
            foreach (array_slice($actions, 1) as $action) {
                Game::$instance->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null, [$action]));
            }
        } else {
            Game::$instance->notify->all('gameLog', clienttranslate('${player_name} performs ${lens} ×${times} (not implemented yet)'), [
                'playerId' => $this->playerId,
                ...$this->getActionDescriptionArgs(),
            ]);
        }
        parent::do($input);
    }

    /** A basic action (LENS_*) $times times, or [] for one not implemented yet. @return Action[] */
    public static function basicActions(int $playerId, ?int $lens, int $times): array
    {
        $make = match ($lens) {
            Constants::LENS_EXPLORE => fn() => new ExploreAction($playerId),
            Constants::LENS_RESEARCH => fn() => new ResearchAction($playerId),
            default => null,
        };
        return $make === null ? [] : array_map(fn() => $make(), range(1, max(1, $times)));
    }
}
