<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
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
        return clienttranslate('${lens}: move your researcher one space');
    }

    public function getActionDescriptionArgs(): array
    {
        // ${lens}: shown as the action icon by the client (Game.bgaFormatText)
        return ['lens' => 'research'];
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
        // the globe reward and every corner reward, in the order the player chooses (p.12, SpecialRulings R13)
        $globeReward = ComponentData::libraryGlobes()[$globe] ?? null;
        $rewards = Library::researchCorners($this->playerId);
        if ($globeReward !== null) {
            array_unshift($rewards, Rewards::normalise($globeReward));
        }
        ResolveRewardsAction::queue($this->playerId, $rewards);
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
