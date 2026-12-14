<?php

declare(strict_types=1);

namespace Bga\Games\carlvonlinne\States\Game;

use Bga\GameFramework\NotificationMessage;
use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\carlvonlinne\Actions\Game\DiscardLensesAction;
use Bga\Games\carlvonlinne\Commands\Game\MoveTilesCommand;
use Bga\Games\carlvonlinne\Commands\Game\SetTableDataCommand;
use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Game;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\RoundRules;
use Bga\Games\carlvonlinne\States\PerformActionsStart;

/**
 * Income phase (p.22-23): 1. sort lenses (players with too many lenses discard the excess, in turn order, through the
 * action engine: this state is re-entered after each), 2. turn order (not after round 5), 3. discard the current turn
 * order tile, 4. gain income (TODO P5: book + voyage pairs), 5. turn the rudder. Then the next round, or the end.
 */
class Income extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: Constants::ST_INCOME,
            type: StateType::GAME,
            updateGameProgression: true
        );
    }

    public function getArgs(): array
    {
        return [
            '_no_notify' => true
        ];
    }

    function onEnteringState() {
        $order = array_map('intval', (array)$this->globals->get(Constants::TURN_ORDER, []));
        $pending = $this->globals->get(Constants::INCOME_PENDING);
        if ($pending === null) {
            $this->notify->all('gameLog', clienttranslate('<b>Income phase of round ${round}</b>'), ['round' => $this->game->round->get()]);
            $this->sortLenses($order);
            $pending = $order;
        }

        // 1. discards, one player at a time
        while ($pending) {
            $playerId = (int)array_shift($pending);
            $this->globals->set(Constants::INCOME_PENDING, $pending);
            $inSlots = $this->game->tiles->countItemsInLocation([Constants::LOCATION_LENS_POOL, (string)$playerId]);
            if (RoundRules::excessLenses($inSlots) > 0) {
                $this->gamestate->changeActivePlayer($playerId);
                $this->globals->set(Constants::TURN_PLAYER_ID, 0); // no free actions in the income phase (p.19)
                $actions = Game::$instance->actionManager;
                $actions->addActions($actions->startStack($playerId), $playerId, [new DiscardLensesAction($playerId)]);
                $this->globals->set(Constants::STATE_AFTER_PLAYER_ACTIONS, Constants::ST_INCOME);
                return PerformActionsStart::class;
            }
        }
        $this->globals->set(Constants::INCOME_PENDING, null);

        $round = $this->game->round->get();
        // 2. turn order (skipped after the last round)
        if ($round < RoundRules::ROUNDS) {
            $tokens = (array)$this->globals->get(Constants::NEXT_TURN_ORDER, []);
            $next = RoundRules::nextTurnOrder($tokens, $order);
            SetTableDataCommand::apply(Constants::TURN_ORDER, 'turnOrder', $next);
            SetTableDataCommand::apply(Constants::TURN_ORDER_SPACES, 'turnOrderSpaces', RoundRules::markerSpaces($tokens, $next));
            SetTableDataCommand::apply(Constants::NEXT_TURN_ORDER, 'nextTurnOrder', []);
            $order = $next;
        }
        // 3. discard the current turn order tile (the last one after round 4)
        $tile = $this->game->tiles->getItemOnTop(Constants::LOCATION_TURN_ORDER_STACK);
        if ($tile) {
            MoveTilesCommand::apply(0, [[$tile->id, Constants::LOCATION_BOX, null, null]]);
            $top = $this->game->tiles->getItemOnTop(Constants::LOCATION_TURN_ORDER_STACK);
            $this->notify->all('tableData', '', ['key' => 'turnOrderTile', 'value' => $top]);
            $this->notify->all('tableData', '', ['key' => 'turnOrderRewards',
                'value' => $top ? (ComponentData::turnOrderTiles()[$top->typeArg] ?? []) : []]);
        }
        // 4. income from book + voyage pairs: TODO P5
        // 5. turn the rudder one segment clockwise
        $this->game->rudder->inc(1, new NotificationMessage(clienttranslate('The rudder turns')));

        if ($round >= RoundRules::ROUNDS) {
            return FinalScoring::class;
        }
        $this->game->round->inc(1, new NotificationMessage(clienttranslate('<b>Round ${value} begins</b>')));
        $this->globals->set(Constants::TURN_INDEX, 0);
        $this->gamestate->changeActivePlayer($order[0]);
        return PlayerTurnStart::class;
    }

    /** Step 1 (p.22): crate lens to the slots, microscope lens into the crate, glasses + magnifier lenses to the slots. */
    private function sortLenses(array $order): void
    {
        foreach ($order as $playerId) {
            $workTable = [];
            foreach ($this->game->tiles->getItemsInLocation([Constants::LOCATION_WORK_TABLE, (string)$playerId]) as $tile) {
                $workTable[$tile->id] = (string)$tile->position;
            }
            $moves = [];
            foreach (RoundRules::sortLenses($workTable) as $id => $position) {
                $moves[] = $position === null
                    ? [$id, Constants::LOCATION_LENS_POOL, (string)$playerId, null]
                    : [$id, Constants::LOCATION_WORK_TABLE, (string)$playerId, $position];
            }
            if ($moves) {
                MoveTilesCommand::apply($playerId, $moves, clienttranslate('${player_name} sorts their lenses'));
            }
        }
    }
}
