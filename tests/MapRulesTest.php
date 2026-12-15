<?php

// Map movement against misc/rulebook.md "Explore" (p.10-11).

require __DIR__ . '/bootstrap.php';

use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\MapRules;

$paths = [['between' => ['Lund', 'Borlänge'], 'cost' => 0], ['between' => ['Borlänge', 'Åre'], 'cost' => 2], ['between' => ['sketch3', 'Borlänge'], 'cost' => 0]];
check('neighbours both directions', MapRules::neighbours('Borlänge', $paths), ['Lund' => 0, 'Åre' => 2, 'sketch3' => 0]);
check('pay the path cost first: 1 coin is not enough for 2; never back to Lund (R15)', MapRules::affordableMoves('Borlänge', $paths, 1), ['sketch3' => 0]);
check('sample location', MapRules::isSampleLocation('Åre'), true);
check('Lund is not a sample location', MapRules::isSampleLocation('Lund'), false);
check('sketch space index', MapRules::sketchSpace('sketch3'), 3);
check('not a sketch location', MapRules::sketchSpace('Umeå'), null);
check('free one-time spaces', MapRules::freeOneTimeSpaces([0 => 0, '2' => 5]), [1, 3]);
check('visited: own marker', MapRules::hasVisited([1 => 5, 2 => 7], 7), true);
check('not visited', MapRules::hasVisited([1 => 5], 7), false);

// data: every node of the path graph exists, Lund connects to the map, every location is reachable
$data = ComponentData::mapPaths();
$nodes = [];
foreach ($data as $p) {
    $nodes = array_merge($nodes, $p['between']);
}
$reach = ['Lund'];
for ($i = 0; $i < 20; $i++) {
    foreach ($reach as $n) {
        $reach = array_values(array_unique(array_merge($reach, array_keys(MapRules::neighbours($n, $data)))));
    }
}
check('every sample location reachable from Lund', count(array_intersect(ComponentData::mapLocations() ? array_keys(ComponentData::mapLocations()) : [], $reach)), 8);
check('every sketch location reachable from Lund', count(array_intersect(['sketch0', 'sketch1', 'sketch2', 'sketch3'], $reach)), 4);

// rules review (P3)
check('p.10 example: the first move from Lund needs no coins', count(MapRules::affordableMoves('Lund', ComponentData::mapPaths(), 0)) > 0, true);
check('two-digit sketch index', MapRules::sketchSpace('sketch12'), 12);
check('input key: ASCII for a non-ASCII name', MapRules::inputKey('Borlänge'), 'loc0');
check('input key round trip', MapRules::fromInputKey(MapRules::inputKey('Umeå')), 'Umeå');
check('input key: sketch / Lund unchanged', [MapRules::inputKey('sketch2'), MapRules::fromInputKey('Lund')], ['sketch2', 'Lund']);

// SpecialRulings R14: an explore from Lund must move; R11: the one-time reward needs no sample tile
check('R14: no staying in Lund', MapRules::canStay('Lund', 2), false);
check('R14: elsewhere staying is fine', MapRules::canStay('Umeå', 2), true);
check('R14: no affordable move from Lund: stay (dead end guard)', MapRules::canStay('Lund', 0), true);
check('R14: every path out of Lund is free', array_values(array_unique(MapRules::neighbours('Lund', ComponentData::mapPaths()))), [0]);
check('R11: first visit, location without tile: one-time reward still due',
    [MapRules::isSampleLocation('Åre'), MapRules::hasVisited([], 7), count(MapRules::freeOneTimeSpaces([])) > 0], [true, false, true]);
check('R15: no move back to Lund', array_key_exists('Lund', MapRules::affordableMoves('Borlänge', $paths, 5)), false);
check('user: Uppsala and Umeå are not adjacent', array_key_exists('Umeå', MapRules::neighbours('Uppsala', ComponentData::mapPaths())), false);
check('R15 from Lund itself: Lund is never a destination', array_key_exists('Lund', MapRules::affordableMoves('Lund', ComponentData::mapPaths(), 9)), false);
$costly = array_filter(ComponentData::mapPaths(), fn($p) => $p['cost'] >= 2);
$path = array_values($costly)[0];
check('a path costing more than the coins is not offered', array_key_exists($path['between'][1], MapRules::affordableMoves($path['between'][0], ComponentData::mapPaths(), $path['cost'] - 1)), false);
