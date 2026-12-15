<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\Actions\Game;

use Bga\GameFramework\VisibleSystemException;
use Bga\Games\carlvonlinne\Actions\Action;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\LibraryRules;
use stdClass;

/**
 * Place a new sample (starting sample, SpecialRulings R10; a bought sample, p.11) in the library: any empty space, any
 * orientation (rotation 0-3, quarter turns clockwise), fixed afterwards. Corner rewards touching the researcher are
 * gained and marked. Input: space ("c_r", see LibraryRules::fromInput), rotation (0-3).
 */
class PlaceSampleAction extends Action
{
    public function __construct(int $playerId, public int $tileId)
    {
        parent::__construct($playerId);
    }

    public function getActionDescription(): string
    {
        return clienttranslate('place the sample in your library (any space, any orientation)');
    }

    public function getActionArgs()
    {
        return ['tileId' => $this->tileId, 'spaces' => Library::freeSpaces($this->playerId), 'researcher' => Library::researcher($this->playerId)];
    }

    public function getDisabledReason(): ?string
    {
        return Library::freeSpaces($this->playerId) ? null : clienttranslate('Your library is full');
    }

    public function do(?object $input)
    {
        $space = LibraryRules::fromInput($input->space ?? '');
        $rotation = (int)($input->rotation ?? -1);
        if (!in_array($space, Library::freeSpaces($this->playerId), true) || $rotation < 0 || $rotation > 3) {
            throw new VisibleSystemException('Invalid library space or orientation');
        }
        Game::$instance->commandManager->addCommand($this->playerId, new MoveTilesCommand($this->playerId,
            [[$this->tileId, Constants::LOCATION_LIBRARY, (string)$this->playerId, $space, $rotation]],
            clienttranslate('${player_name} places a sample in their library'), []));
        ResolveRewardsAction::queue($this->playerId, Library::researchCorners($this->playerId));
        parent::do($input);
    }

    public function zombie()
    {
        $spaces = Library::freeSpaces($this->playerId);
        $input = new stdClass();
        $input->space = $spaces[bga_rand(0, count($spaces) - 1)];
        $input->rotation = bga_rand(0, 3);
        $this->do($input);
    }
}
