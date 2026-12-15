<?php

namespace Bga\Games\carlvonlinne;

class Constants
{
    /****************************
     * GAME
     ****************************/
    const int ST_PLAYER_TURN_START = 10;
    const int ST_PLAYER_TURN_NEXT = 20;
    const int ST_INCOME = 30;
    const int ST_FINAL_SCORING = 90;

    // GAME OPTIONS (see gameoptions.jsonc)
    const int OPTION_LIVE_SCORING = 100;
    const int OPTION_LIVE_SCORING_ENABLED = 1;

    // TILE TYPES (Objects/Tile, table `tile`; typeArg = sprite index + 1 in img/cvl-<sheet>.webp)
    const string TILE_SAMPLE = 'Sample';                 // 45, cvl-samples
    const string TILE_EXOTIC_SAMPLE = 'ExoticSample';    // 18, cvl-exotic-samples
    const string TILE_STARTING_SAMPLE = 'StartingSample';// 6, cvl-starting-samples
    const string TILE_SKETCH = 'Sketch';                 // 36, cvl-sketches
    const string TILE_UPGRADED_LENS = 'UpgradedLens';    // 25, cvl-upgraded-lenses
    const string TILE_BASIC_LENS = 'BasicLens';          // 6 per player, typeArg = LENS_*
    const string TILE_SCORING = 'Scoring';               // 7, cvl-scoring-tiles (golden side on a track, red side = achievement)
    const string TILE_TURN_ORDER = 'TurnOrder';          // 5, cvl-turn-order-tiles
    const string TILE_GARDEN_REWARD = 'GardenReward';    // 6 (2 per shape), cvl-garden-reward-tiles
    const string TILE_POND = 'Pond';                     // 9, cvl-pond-tiles
    const string TILE_FLOWER = 'Flower';                 // 12 per player, typeArg = blooms on the light side (1-3)

    // CARD TYPES (Objects/Card, table `card`)
    const string CARD_BOOK = 'Book';                     // 36 (30 + 6 starting), cvl-books
    const string CARD_VOYAGE = 'Voyage';                 // 24 (20 + 4 starting), cvl-voyages
    const string CARD_LETTER = 'Letter';                 // 40, cvl-letters

    // BASIC LENS ACTIONS (typeArg of TILE_BASIC_LENS)
    const int LENS_EXPLORE = 1;
    const int LENS_RESEARCH = 2;
    const int LENS_CORRESPOND = 3;
    const int LENS_GROW = 4;
    const int LENS_SAIL = 5;
    const int LENS_WILD = 6;

    // LOCATIONS (locationArg: player id or slot number as string; position: third location part)
    const string LOCATION_BOX = 'box';
    const string LOCATION_SAMPLE_DECK = 'sampleDeck';
    const string LOCATION_MAP = 'map';                   // locationArg = map location index (MAP_LOCATIONS)
    const string LOCATION_SKETCH_DECK = 'sketchDeck';
    const string LOCATION_SKETCH_SPACE = 'sketchSpace';  // locationArg = 0-3 (map sketch spaces)
    const string LOCATION_POND_SKETCH = 'pondSketch';    // locationArg = garden row 0-2
    const string LOCATION_POND = 'pond';                 // locationArg = garden row 0-2
    const string LOCATION_EXOTIC_DECK = 'exoticDeck';
    const string LOCATION_EXOTIC_DISPLAY = 'exoticDisplay'; // locationArg = 0-2
    const string LOCATION_LENS_SUPPLY = 'lensSupply';
    const string LOCATION_LENS_DISPLAY = 'lensDisplay';  // locationArg = 0-3
    const string LOCATION_UNIVERSITY = 'university';     // locationArg = track 0-2 (TRACKS)
    const string LOCATION_ACHIEVEMENT = 'achievement';   // locationArg = 0-3
    const string LOCATION_GARDEN_REWARD = 'gardenReward';// locationArg = shape (SHAPE_*)
    const string LOCATION_TURN_ORDER_STACK = 'turnOrderStack';
    const string LOCATION_VOYAGE_DECK = 'voyageDeck';
    const string LOCATION_VOYAGE_DISPLAY = 'voyageDisplay'; // locationArg = 0-2
    const string LOCATION_LETTER_DECK = 'letterDeck';
    const string LOCATION_LETTER_DISPLAY = 'letterDisplay'; // locationArg = 0-2
    const string LOCATION_BOOK_DECK = 'bookDeck';
    const string LOCATION_BOOK_DISPLAY = 'bookDisplay';  // locationArg = 0-2
    const string LOCATION_GARDEN = 'garden';             // locationArg = garden space index (owner = player)
    // per player (locationArg = player id)
    const string LOCATION_LIBRARY = 'library';           // position = library space "x,y"
    const string LOCATION_LENS_POOL = 'lensPool';        // available lenses
    const string LOCATION_WORK_TABLE = 'workTable';      // position = INSTRUMENT_*
    const string LOCATION_FLOWER_SUPPLY = 'flowerSupply';
    const string LOCATION_UNWRITTEN_BOOKS = 'unwrittenBooks';
    const string LOCATION_VOYAGES = 'voyages';
    const string LOCATION_HAND = 'hand';                 // written letters (private)
    const string LOCATION_DISCARDED_LENSES = 'discardedLenses'; // centre of the taxonomy track (income phase, p.22)
    const string LOCATION_NEW_SAMPLE = 'newSample';      // a sample to place in the library (starting sample, bought sample)
    const string LOCATION_RESEARCHED = 'researched';     // fully researched samples above the player board (p.13)
    const string LOCATION_SKETCHES = 'sketches';         // sketches above the player board (p.11)

    // WORK TABLE (position of a lens in LOCATION_WORK_TABLE)
    const string INSTRUMENT_GLASSES = 'glasses';         // 1x, +3 taxonomy
    const string INSTRUMENT_MAGNIFIER = 'magnifier';     // 2x, +1 tool or container
    const string INSTRUMENT_MICROSCOPE = 'microscope';   // 3x, turn order token
    const string INSTRUMENT_CRATE = 'crate';             // locked lens

    // BOARD
    /** Sample locations on the map, index = LOCATION_MAP locationArg. The explorers start in Lund (not a sample location). */
    const array MAP_LOCATIONS = ['Borlänge', 'Jokkmokk', 'Umeå', 'Tärnaby', 'Boden', 'Gällivare', 'Uppsala', 'Åre'];
    const string MAP_START = 'Lund';
    const array TRACKS = ['green', 'orange', 'purple'];
    const string SHAPE_T = 'T';
    const string SHAPE_SQUARE = 'square';
    const string SHAPE_L = 'L';
    const array KNOWLEDGE = [
        'anatomy', 'behavior', 'environment',     // vertebrates (red)
        'structure', 'growth', 'soil',            // plants (green)
        'morphology', 'development', 'nutrition', // invertebrates (blue)
    ];

    // PLAYER COUNTERS
    const string COUNTER_CONTAINERS = 'containers';
    const string COUNTER_TOOLS = 'tools';
    const string COUNTER_COINS = 'coins';
    const string COUNTER_TAXONOMY = 'taxonomy';         // steps taken on the taxonomy track (space = value % TrackRules::TAXONOMY_SPACES, 0 = top)
    const string COUNTER_LECTURE_ = 'lecture_';         // + track: speech token position (0 = leftmost)
    const string COUNTER_KNOWLEDGE_ = 'knowledge_';     // + knowledge type: 0-2 markers

    // TABLE COUNTERS
    const string COUNTER_ROUND = 'round';               // 1-5
    const string COUNTER_RUDDER = 'rudder';             // rudder rotation in segments of 120 deg (clockwise; position = value % 3)

    // GLOBALS
    /** Player ids in turn order for the current round (markers above the turn order tile, left to right). */
    const string TURN_ORDER = 'TURN_ORDER';
    /** Turn order space (0-3) => player id of the turn order tokens placed on the next tile this round (microscope). */
    const string NEXT_TURN_ORDER = 'NEXT_TURN_ORDER';
    /** 2-3 players: the setup card used (typeArg 1-4), null otherwise. */
    const string SETUP_CARD = 'SETUP_CARD';
    /** Player id => turn order space (0-3) of the markers above the current turn order tile. */
    const string TURN_ORDER_SPACES = 'TURN_ORDER_SPACES';
    /** Taken one-time reward spaces: map location name => {space: player id}. Setup card blocks use DUMMY_PLAYER_ID. */
    const string ONE_TIME_REWARDS = 'ONE_TIME_REWARDS';
    /** Owner of the setup card's markers / flowers (an unused colour, 2-3 players). */
    const int DUMMY_PLAYER_ID = 0;
    /** Wooden pieces per player: {playerId: {explorer: map location name, researcher: "x,y", ships: {voyageCardId: space}}}. */
    const string PIECES = 'PIECES';
    /** The player whose turn it is (other players can act during it, e.g. after a ChangeActivePlayerAction). */
    const string TURN_PLAYER_ID = 'TURN_PLAYER_ID';
    /** Turns taken in the current round's action phase (0 .. 3 x players); the player = TURN_ORDER[index % players]. */
    const string TURN_INDEX = 'TURN_INDEX';
    /** Researched sample corners: tile id => printed corner indexes covered by a player marker (p.12). */
    const string COVERED_CORNERS = 'COVERED_CORNERS';
    /** Turn order rewards gained at setup [{playerId, space, counter, amount}], logged once at the first turn start. */
    const string SETUP_REWARDS = 'SETUP_REWARDS';
    /** Income phase: player ids still to resolve the current step (lens discards), in turn order. */
    const string INCOME_PENDING = 'INCOME_PENDING';

    /****************************
     * FRAMEWORK
     ****************************/
    const int ST_PERFORM_ACTIONS_START_CHANGE_PLAYER = 79;
    const int ST_PERFORM_ACTIONS_START = 80;
    const int ST_PLAYER_PERFORM_ACTION_START = 81;
    const int ST_PLAYER_PERFORM_ACTION = 82;
    const int ST_PLAYER_PERFORM_ACTION_CONFIRM = 89;

    // SOLO
    const int RIVAL_ID = 1;

    // GLOBALS
    const string CURRENT_ACTION_ID_ = 'CURRENT_ACTION_ID_';
    const string PRIORITY_STACK_ID = 'PRIORITY_STACK';
    const string ACTION_STACK_IDS_ = 'ACTION_STACK_IDS_';
    const string STATE_AFTER_PLAYER_ACTIONS = 'STATE_AFTER_PLAYER_ACTIONS';
    const string PERFORM_ACTIONS_CHANGE_PLAYER_ID = 'PERFORM_ACTIONS_CHANGE_PLAYER_ID';
}
