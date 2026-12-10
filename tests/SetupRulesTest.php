<?php

// Setup rules against misc/rulebook.md "Components" and "Setup" (p.2-7).

require __DIR__ . '/bootstrap.php';

use Bga\Games\carlvonlinne\Constants;
use Bga\Games\carlvonlinne\Objects\ComponentData;
use Bga\Games\carlvonlinne\Objects\SetupRules;

// component counts (p.2)
check('45 sample tiles', count(ComponentData::samples()), SetupRules::SAMPLES);
check('15 samples per realm', array_count_values(array_column(ComponentData::samples(), 'realm')), ['vertebrate' => 15, 'plant' => 15, 'invertebrate' => 15]);
check('18 exotic samples', count(ComponentData::exoticSamples()), SetupRules::EXOTIC_SAMPLES);
check('6 starting samples, 2 per realm', array_count_values(array_column(ComponentData::startingSamples(), 'realm')), ['vertebrate' => 2, 'plant' => 2, 'invertebrate' => 2]);
check('36 books', count(ComponentData::books()), 36);
check('6 starting books (Disputatio)', count(SetupRules::typeArgs(ComponentData::books(), true)), 6);
check('30 regular books', count(SetupRules::typeArgs(ComponentData::books(), false)), 30);
check('24 voyage cards', count(ComponentData::voyages()), 24);
check('4 starting voyage cards', count(SetupRules::typeArgs(ComponentData::voyages(), true)), 4);
check('40 letters, 10 per colour', array_count_values(array_column(ComponentData::letters(), 'colour')), ['red' => 10, 'green' => 10, 'purple' => 10, 'blue' => 10]);
check('every sample has a name', count(array_filter(ComponentData::samples(), fn($s) => $s['name'] !== '' && $s['latin'] !== '')), 45);

// player components (p.3, p.5)
check('12 flower tiles: 4 x 1, 4 x 2, 4 x 3 blooms', array_count_values(SetupRules::flowerTypeArgs()), [1 => 4, 2 => 4, 3 => 4]);
check('wild lens locked in the crate', SetupRules::basicLensLocation(Constants::LENS_WILD), [Constants::LOCATION_WORK_TABLE, Constants::INSTRUMENT_CRATE]);
check('explore lens available', SetupRules::basicLensLocation(Constants::LENS_EXPLORE), [Constants::LOCATION_LENS_POOL, null]);
check('starting resources: 1 container, 1 tool, 1 coin', SetupRules::startingResources(false),
    [Constants::COUNTER_CONTAINERS => 1, Constants::COUNTER_TOOLS => 1, Constants::COUNTER_COINS => 1]);
check('advanced game: 3 coins only', SetupRules::startingResources(true),
    [Constants::COUNTER_CONTAINERS => 0, Constants::COUNTER_TOOLS => 0, Constants::COUNTER_COINS => 3]);

// every starting book has its own starting sample (p.5 step 10)
$matches = array_map(fn($book) => SetupRules::startingSampleForBook($book), SetupRules::typeArgs(ComponentData::books(), true));
check('starting books map to the 6 different starting samples', count(array_unique(array_filter($matches))), 6);

// setup cards and turn order (p.7)
check('setup card with 2 players', SetupRules::usesSetupCard(2), true);
check('setup card with 3 players', SetupRules::usesSetupCard(3), true);
check('no setup card with 4 players', SetupRules::usesSetupCard(4), false);
check('no setup card solo', SetupRules::usesSetupCard(1), false);
check('4 players fill spaces 0-3', SetupRules::initialTurnOrderSpaces([11, 12, 13, 14]), [11 => 0, 12 => 1, 13 => 2, 14 => 3]);
check('2 players: last player rightmost', SetupRules::initialTurnOrderSpaces([11, 12]), [11 => 2, 12 => 3]);

// garden reward tiles: 2 per shape (p.6 step 11)
check('2 garden reward tiles per shape', array_count_values(SetupRules::GARDEN_REWARD_SHAPES),
    [Constants::SHAPE_T => 2, Constants::SHAPE_SQUARE => 2, Constants::SHAPE_L => 2]);
check('8 map sample locations', count(Constants::MAP_LOCATIONS), SetupRules::MAP_SAMPLE_LOCATIONS);
check('9 knowledge types', count(Constants::KNOWLEDGE), 9);
