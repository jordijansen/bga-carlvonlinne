<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\Games\carlvonlinne\Actions\Action;

/**
 * Turn steps 2 and 3 (p.8): the publish step (optional, 1 book, p.20) and the achievements step (p.21), after the
 * action. Queued on older stacks than the action, so they run once the action and all its follow-ups are done.
 * TODO P5: publish step (choose a book or skip); P6: achievement checks. Until then they resolve without effect.
 */
class TurnStepAction extends Action
{
    const string PUBLISH = 'publish';
    const string ACHIEVEMENTS = 'achievements';

    public function __construct(int $playerId, public string $step)
    {
        parent::__construct($playerId);
    }

    public function isAutoResolve(): bool
    {
        return true;
    }

    public function getActionDescription(): string
    {
        return $this->step === self::PUBLISH ? clienttranslate('publish a book') : clienttranslate('check achievements');
    }

    public function do(?object $input)
    {
        parent::do($input);
    }
}
