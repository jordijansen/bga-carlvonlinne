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
use Bga\Games\carlvonlinne\Objects\LibraryRules;
use stdClass;

/**
 * One research (p.12): move the researcher one space orthogonally (SpecialRulings R4), gain the globe's reward
 * (every time), and research every touching uncovered sample corner (cover + reward; fully researched samples leave
 * the library, p.13). Input: globe ("x_y", adjacent; see LibraryRules::fromInput).
 */
class ResearchAction extends Action
{
    public function getActionDescription(): string
    {
        return clienttranslate('research: move your researcher one space');
    }

    public function getActionArgs()
    {
        $from = Library::researcher($this->playerId);
        $globes = ComponentData::libraryGlobes();
        return ['researcher' => $from,
            'globes' => array_map(fn($g) => ['globe' => $g, 'reward' => $globes[$g] ?? null], LibraryRules::researcherMoves($from))];
    }

    public function do(?object $input)
    {
        $globe = LibraryRules::fromInput($input->globe ?? '');
        if (!in_array($globe, LibraryRules::researcherMoves(Library::researcher($this->playerId)), true)) {
            throw new VisibleSystemException('Invalid researcher move');
        }
        $game = Game::$instance;
        $pieces = (array)$game->globals->get(Constants::PIECES, []);
        $pieces[(string)$this->playerId]['researcher'] = $globe;
        $game->commandManager->addCommand($this->playerId, new SetTableDataCommand(Constants::PIECES, 'pieces', $pieces,
            clienttranslate('${player_name} moves their researcher'), ['playerId' => $this->playerId]));
        // corners first on the newest stack, then the globe reward: "any order, resolve each separately" (p.12)
        $reward = ComponentData::libraryGlobes()[$globe] ?? null;
        if ($reward !== null) {
            $game->commandManager->addCommand($this->playerId, new GainActionsCommand($this->playerId, null,
                [new GainRewardAction($this->playerId, Rewards::normalise($reward))]));
        }
        Library::researchCorners($this->playerId);
        parent::do($input);
    }

    public function zombie()
    {
        $moves = LibraryRules::researcherMoves(Library::researcher($this->playerId));
        $input = new stdClass();
        $input->globe = $moves[bga_rand(0, count($moves) - 1)];
        $this->do($input);
    }
}
