// Game-specific player data from Game::getAllDatas (PlayerCounter::fillResult adds one field per counter)
interface CarlVonLinnePlayer extends Player {
    containers: number;
    tools: number;
    coins: number;
    taxonomy: number;
    lecture_green: number;
    lecture_orange: number;
    lecture_purple: number;
    /** Written (unsent) letters in hand. */
    handCount: number;
    [knowledge: `knowledge_${string}`]: number;
}

/** Objects/Tile: samples, sketches, lenses, flowers, board tiles. typeArg = sprite index + 1. */
interface Tile {
    id: number;
    location: string;
    locationArg: string | null;
    /** Library space "x,y" or instrument, inside a player area. */
    position: string | null;
    order: number;
    type: 'Sample' | 'ExoticSample' | 'StartingSample' | 'Sketch' | 'UpgradedLens' | 'BasicLens' | 'Scoring' | 'TurnOrder' | 'GardenReward' | 'Pond' | 'Flower';
    typeArg: number;
    owner: number | null;
    side: number;
    /** Samples only: translatable English name (shown over the art, see misc/sprites.json names), Latin name, realm. */
    name?: string;
    latin?: string;
    realm?: 'vertebrate' | 'plant' | 'invertebrate' | null;
}

/** Objects/Card: books, voyages, letters. */
interface Card {
    id: number;
    location: string;
    locationArg: string | null;
    order: number;
    type: 'Book' | 'Voyage' | 'Letter';
    typeArg: number;
    /** Books: language independent title. */
    title?: string;
    /** Voyages: language independent follower name. */
    follower?: string;
    colour?: string | null;
}

interface PlayerPieces {
    /** Map location name (Lund at the start). */
    explorer: string;
    /** Library space "x,y". */
    researcher: string;
    /** Voyage card id => route space. */
    ships: Record<string, number>;
}

interface CarlVonLinneGamedatas extends Gamedatas<CarlVonLinnePlayer> {
    /** Final scores, only set once the game has ended. */
    scores: Record<number, ScoreBreakdown> | null;
    /** Public tiles (decks / box excluded). */
    tiles: Tile[];
    /** Public cards and the current player's written letters. */
    cards: Card[];
    /** Deck location => number of items. */
    decks: Record<string, number>;
    round: number;
    rudder: number;
    /** Player ids in turn order this round. */
    turnOrder: number[];
    /** Turn order space => player id, for the next round. */
    nextTurnOrder: Record<string, number>;
    /** 2-3 players: setup card typeArg. */
    setupCard: number | null;
    /** Player id => marker space (0-3) above the current turn order tile. */
    turnOrderSpaces: Record<string, number>;
    /** Taken one-time reward spaces: location name => {space => player id}; 0 = setup card dummy marker. */
    oneTimeRewards: Record<string, Record<string, number>>;
    pieces: Record<string, PlayerPieces>;
    /** Researched sample corners: tile id => printed corner indexes covered by a marker. */
    coveredCorners: Record<string, number[]>;
    /** Face-up top turn order tile (microscope tokens go on it), null after round 4. */
    turnOrderTile: Tile | null;
    /** Reward per space of turnOrderTile (null = none). */
    turnOrderRewards: (Reward | null)[];
    /** ComponentData::universityTracks: per track the last space, bonuses and multipliers. */
    universityTracks: Record<string, { spaces: number, bonuses: Record<string, Reward>, multipliers: Record<string, number> }>;
}

/** A reward icon (Actions/Game/Rewards vocabulary). */
interface Reward {
    type: string;
    amount: number;
}

/** UtilsTrait::getScoreObject per player: one entry per scoring category, plus Total and Aux (tiebreaker). */
interface ScoreBreakdown {
    Total: number;
    Aux: number;
    [category: string]: number;
}

/** A serialized PHP Action (Action::jsonSerialize). */
interface Action {
    disabledReason: string;
    additionalActionDescription: string;
    playerId: number;
    actionArgs: any;
    /** The PHP short class name. */
    type: string;
    id: number;
    autoResolve: boolean,
    canBeUndone: boolean,
    canSkip: boolean,
    disabled: boolean,
    optional: boolean,
    description: string,
    descriptionArgs: any,
    confirmationWarning: string
}
