# CLAUDE.md

This file gives Claude Code (claude.ai/code) guidance for working with code in this repository.

## Project

This is a Board Game Arena (BGA) Studio version of **Carl von Linne** (Pink Troubadour, 1-4 players, including a solo mode). Studio name `carlvonlinne`, CSS / DOM prefix `cvl-`, TypeScript type prefix `CarlVonLinne`. Source assets (rulebook, print PDFs): `/Users/jordijansen/work/bga/assets/Carl von Linne` (outside the repo). The PHP backend runs on BGA's servers under `Bga\GameFramework`. The frontend is TypeScript, bundled into one ES module that BGA loads.

- Scope: base game, advanced characters (Linné, Baret, Merian, Buffon), start tiles variant and solo mode (4 difficulty levels). Game flow (rounds, turns, lenses, income) since P2; the 5 basic actions are stubs until P3-P5.
- Rules summary: `misc/rulebook.md` (raw extraction: `misc/rulebook-raw.txt`, upgraded lens overview: `misc/lens-sheet-raw.txt`). The rulebook PDF itself is not copied into the repo: it lives in the assets folder. `misc/previews/` (rulebook page images, sprite contact sheets) is git-ignored; regenerate it locally (rulebook extraction from skill `bga-plan-from-rulebook` with the assets path as `src`; `misc/tools/render.py --preview`).
- **Special rulings: `misc/SpecialRulings.md`**. Every rule question the rulebook leaves open, with the answer and its source (Developer / Publisher / BGG). The code follows them; they win over `misc/rulebook.md`. Record each new ruling there (next `R<n>`), and reference it in code comments / tests where it matters (`// SpecialRulings R3`). Format: skill `bga-plan-from-rulebook`.
- `misc/` is not deployed (rules summaries, sprite indexes, build tools). `img/` is git-ignored (`/img/*` in `.gitignore`), but deployed to Studio like every other project file (see Deploy).

## Git and commits

- **Commit every finished unit of work yourself**: a plan step (or a verified part of it), a feature, a bug fix, a refactor, a docs / skills change. "Finished" = `npm run check` passes and the `bga-code-reviewer` has no blocking findings (for docs-only changes: proofread). Never end a session with finished work left uncommitted; if a step is half done, say so and leave it uncommitted, or commit a stable part that passes the checks.
- **One logical change per commit.** Don't mix unrelated changes (e.g. a feature and an unrelated fix, or game code and a bga-base port): stage by path (`git add <files>`), or `git add -p` for files with both. Check `git status` for new files that belong to the change (untracked files are easy to forget).
- **Generated files go with their source**: `modules/js/Game.js` and `carlvonlinne.css` are tracked; rebuild (`npm run build`) and commit them in the same commit as the `src/ts` / `src/scss` change.
- **Message**: a short imperative subject (≤ 72 chars, e.g. `Market: buy and discard actions`, `Fix undo of skipped actions`), a blank line, then a bullet list of what changed and why (decisions, new debug helpers). Reference the plan step (`P3`), rulings (`SpecialRulings R4`) and bug ids (`#261183`) where relevant.
- **Never commit** secrets or local state (`~/.bga-*`, `auth.json`, `.claude/settings.local.json`), `node_modules/`, `vendor/`, `img/` (git-ignored, deployed separately).
- **Push** only when the user asks or approves (`git push` always asks). Don't amend or rewrite commits that are already pushed; don't force-push.
- **bga-base ports** are committed separately in the bga-base repo (skill `bga-port-to-base`), never in the game's commit.

## Game repo or bga-base?

This game is built on **bga-base** (`/Users/jordijansen/work/bga/bga-base`, the shared framework every new BGA game starts from). Started from bga-base commit: `f22fba2 Process skills: rulebook to plan, assets, release checklist, bug reports`. Base merged up to `f127133 Commit rules: commit every finished unit of work, one logical change each` (remote `base`: `git fetch base && git merge base/main`; game-specific files such as `misc/SpecialRulings.md` and this file's Project / Rules decisions / Plan keep the game's side, and the merged base text needs its placeholders renamed).

- **For every change, ask whether it belongs in this game only or also in bga-base.** Candidates for the base are generic: engine fixes (Actions, Commands, the `PlayerPerformAction*` / `PerformActions*` states, `UndoGameState`, `ReflectionUtils`), helpers that any game could use, build / test tooling, `_Base.scss` styles, typings updates, BGA framework workarounds, and improvements to the skills or this file's generic sections. Game rules, components, texts and assets are never base material.
- **Never change bga-base without asking first.** When a change looks generic, finish it in the game, then ask the user (with `AskQuestion`): "Also add <change> to bga-base?", naming the files and why it's generic. Only port it after a yes; follow skill `bga-port-to-base`.
- Bug fixes in engine files are the most important to flag: the same bug is in the base and in every other game built on it.
- When working **in the bga-base repo itself**, this section doesn't apply: change the base directly.

## Rules decisions

Rule rulings (open / ambiguous rules) live in `misc/SpecialRulings.md`. This section only holds BGA implementation choices:

- `gameinfos.jsonc`: colours yellow / red / blue / purple = the exact colours of the wooden pieces (rulebook p.3: `eba30d`, `e62a28`, `23b5cc`, `6a2381`); not BGA palette colours, so `favorite_colors_support` is off. 90 minutes, tie breaker remaining coins.
- BGG: game `462012`, publisher `54356`.
- **Hand-edited images: never overwrite.** `img/cvl-player-board.jpg` is a dual-layered player board the user edited by hand (effects applied). Never write, regenerate, re-compress or delete it; when it needs a change, ask the user to make the edit. `misc/tools/sheets.json` `handEdited` lists such files and `render.py` refuses to write them. It is the player board sheet `cvl-player-board` (1089 x 681, same size and layout as Player board V23 A page 1, so the player board slots apply): `sheets.json` `external` makes `render.py` only read its size into `misc/sprites.json`. The old `cvl-player-board-a` / `-b` sheets are removed (`-c` is kept).
- **Language**: all components are treated as language independent (names, book titles, follower names, locations stay in the art, untranslated). Exception: the **English name on sample tiles** (basic, exotic, starting) is removed from the art and shown by the client as translatable text (`clienttranslate`), positioned with the `names[].box` (% of the tile) from `misc/sprites.json`. Latin names and location names stay in the art.
- Promos (Humboldt character, promo sample tiles) are out of scope for now.
- **Icon data per phase**: rewards / costs / routes / board layout are drawn as icons, not text, so they are transcribed only when a phase needs them (into `misc/component-data-manual.json`, merged over the generated `misc/component-data.json`). Each phase's scope lists the icon data it needs; ask the user for it at the start of the phase.
- Art: die lines are removed before rendering (`misc/tools/strip_cut.py` drops strokes in the `/Separation /CUT` spot colour; die-cut geometry is still read from the original PDFs).

## Plan

Approved by the user on 2025-12-10. Full scope (see Project): base game first (P0-P7), then advanced characters, start tiles and solo (P8). Each phase ends with the `bga-code-reviewer` and `bga-rules-reviewer` subagents.

### P0 Component data and art [x]
Done (icon data moved to the phases that need it, see Rules decisions; die lines removed from all punchboard art): art pipeline `misc/tools/render.py` (config `misc/tools/sheets.json`, die-cut detection `misc/tools/diecuts.py`) builds 30 WebP sheets in `img/` (4.6 MB, all counts match rulebook.md "Components") and the index `misc/sprites.json` (sprite size, grid, `backOf`, `copies`, sample `names`); `misc/previews/kinds-*.jpg` contact sheets for visual checks (git-ignored, `render.py --preview`). Text data `misc/tools/extract-data.py` → `misc/component-data.json` (sample names / Latin / realm, exotic location conditions, starting sample numbers, book ids + titles, voyage followers + starting flag, solo card locations). Not in the assets: flower tiles (48), Linné sample markers (9), wooden pieces (draw in CSS). Remaining: icon data (`todo` list in `misc/component-data.json`, by hand into `misc/component-data-manual.json`), visual check of the punchboard classification (basic lens rows, spares, `cvl-unknown-56`).
Scope: transcribe the component PDFs into `misc/*-data.json` (samples with cost / corners, exotic samples with conditions, books, voyages with routes, letters, sketches, upgraded lenses, ponds, garden reward tiles, turn order tiles, scoring tiles, setup cards, board graph: locations, paths + costs, rewards, garden layout + rows, track bonuses / multipliers); sprites in `img/` (skill bga-assets). Define the reward vocabulary (one type list for every reward icon).
Done when:
- [ ] every data file's counts match rulebook.md "Components"; any reward icon maps to one reward type
- [ ] sprite index in `misc/` covers every card / tile

### P1 Components and setup [~]
Done so far: `Objects/Tile` (table `tile`) and `Objects/Card` (table `card`) ItemManagers with all locations (`Constants`), static data in `Objects/ComponentData.php` (generated by `misc/tools/gen-php-data.py`; sample names `clienttranslate`), player / table counters (resources, taxonomy, lectures, knowledge max 2, round, rudder), `Objects/SetupRules` + `tests/SetupRulesTest.php`, full game + player setup in `Traits/SetupTrait.php` (steps numbered as in rulebook p.5-7), gamedatas (decks as counts, written letters private), client `UI/Table.ts` + `UI/Sprite.ts` with generated `SpriteData.ts` / `_Sprites.scss` (`misc/tools/gen-sprite-code.py`). Studio specs pass on a fresh table. Icon data is now **estimated** (to verify by the user): `misc/tools/estimate-icons.py` → `misc/icon-estimates.json` (turn order rewards, setup card blocks + flowers, starting sample spaces; previews `misc/previews/icons-*.jpg`), used by `gen-php-data.py` until `misc/component-data-manual.json` overrides it. Setup applies the setup card (dummy markers / flowers, `DUMMY_PLAYER_ID`) and the coin rewards of the first turn order tile; other turn order rewards and the starting sample space choice are P2 actions. Basic lens / character board / achievement-side sprite mapping still [VERIFY].
Icon data needed (into `misc/component-data-manual.json`): turn order tiles (reward per space, 5 tiles), setup cards (blocked location reward spaces + garden squares with light / dark side, 4 cards × 2 sides), starting sample placement spaces in the library, board slot positions (locations, sketch spaces, garden spaces + bed shapes, tracks, displays) and player board slot positions (instruments, crate, lens slots, library grid, notebook, taxonomy track) for rendering.
Scope: ItemManagers / counters (skill bga-add-game-items) for every component and resource; setup per player count incl. 2-3 player setup cards, starting book + sample, starting voyage, turn order placement + rewards; gamedatas; client rendering of board, player boards, displays (no interaction).
Done when:
- [ ] `tests/SetupRulesTest.php`: counts per player count match rulebook.md "Setup"
- [ ] a new Studio table shows the full setup for 1-4 players; reload keeps it; hidden decks not sent to the client

### P1b Table visuals [x]
Closed by the user ("done for now"); the two acceptance criteria below stay open and are picked up again in P9 polish.
Round 3 (styling, rulebook look): parchment background, Alegreya (OFL, bundled woff2 in `img/`) for the game area, status bar and buttons, rulebook title banners `.cvl-banner` / `.cvl-banner-light` (`misc/tools/extract-style.py` pulls background + banners from the rulebook); supplies (exotic samples, voyages, books) next to the 3rd board section, items 105 px so the 3 stacked rows match its height, wrapping side by side on narrow screens; toolbar above the board: round banner + All / Map / Garden / Universities view buttons (supplies visible in every view); player area = whiteblock with a header (name in the player colour on the banner, container / tool / coin counters with token art), character board starter side (S = punchboard front) flush with the player board, 720 px together; flower piles = bga-cards DiscardDeck (no shift) in the 3 tray compartments, counter bottom centre; no ship / marker supply (unlimited, a piece is created where it is placed); taxonomy marker on the character board track (slot group `cvl-character-boards.taxonomyTrack`, 6 spaces, 0 = top, clockwise); explorers grouped per location (`Table.explorerSlot`: Lund ring, sample tile, sketch slot `sketch<n>` [VERIFY id format in P3]). Measured on the images (not the PDFs): lens notches, flower compartments, turn order token in the microscope hole, Lund ring, taxonomy spaces, researcher globes (researcher 2x). Map location rings other than Lund not found: explorers on a sample location stand on its tile.
Done so far: slot estimates in `misc/slots.json` (groups with confidence high / medium / low; overlays `misc/previews/slots-board.jpg`, `slots-player-board.jpg`: green = high, orange = medium, red = low), generated into `src/ts/SlotData.ts`; `UI/Table.ts` places map samples, sketches, ponds, displays, scoring tiles, garden flowers, markers, turn order, lenses, library, researcher and notebook on them; groups without a position fall back to labelled rows. Not found in the geometry (placeholders): exotic display, lens display. Round 1 feedback done: exact player colours from the pieces (rulebook p.3); wooden pieces (speech, turn order, marker, score, ship, explorer, researcher) and flower tiles cut from rulebook p.3 into `cvl-piece-*` / `cvl-flowers` (render.py `build_rulebook_pieces`; turn order tokens only shown in red / blue there, yellow / purple recoloured; flowers: one colour only, owner shown as a ring [VERIFY]); sample tiles visible again (static data keys no longer override item fields: `mapLocation`, `code`). Wooden pieces: from `Linne - Wooden components 7.pdf` (vector art, transparent, no baked shadow; render.py `build_wooden_pieces`, config `sheets.json` `woodenPieces`): `cvl-piece-<speech|turn-order|marker|ship|explorer|researcher>` (one sprite per colour, gameinfos order), `cvl-piece-rudder` (3 arms, 120° per rudder step, random start: `SetupRules::RUDDER_SEGMENTS = 3`; slot `rudder`: the pivot (`origin`, circumcentre of the arm tips) sits on the detected cut-out centre and the tips reach the outer edge of the colour wedges; unrotated, the tips lie on the red / green / blue wedge borders at 31° / 151° / 271°), `cvl-piece-linne-marker` and `cvl-piece-baret-ship` (advanced game), `cvl-flowers` (per colour: fronts 1-3 blooms, cultivated backs 2-4 [VERIFY order of the backs]). Setup card dummy pieces / flowers use the unused player colour (rulebook p.7), not greyscale. A player colour code maps to the nearest of the 4 piece colours (`nearestColour` in `UI/Table.ts`), so tables with other colour codes (e.g. created before the colours changed) still get distinct colours. No score token sprite (score track cropped). Round 2 (assets): per-sheet options in `sheets.json` `punchboard.kindOptions` (keep / exclude, dedupe, keepAfterDedupe, backs all / one / none, rotate per kind rule); sprites are padded, never stretched; basic lenses 6 (one per type, owner = ring), upgraded lenses 25 (2 empty spares dropped), 1 coin design, garden reward tiles upright, ponds / resources / solo supply without backs, solo lenses + start tiles upright with one back, turn order tokens split per colour (printed as touching pairs), `cvl-unknown-56` removed; voyage cards split into `cvl-voyages` (typeArg 1-20) and `cvl-starting-voyages` (21-24); board cropped 92 px (score track gone, scores in the player panels) and split into `cvl-board-map` / `cvl-board-garden` / `cvl-board-rest` (slots converted to the section they are in by `gen-sprite-code.py`).
Scope: the table looks like the physical game: every component on its printed slot (board: map locations + one-time reward spaces, sketch spaces, garden spaces, ponds, tracks, displays, turn order, achievements; player board: instruments, crate, lens slots, library grid + globes, notebook, taxonomy track), wooden pieces drawn in CSS, layout for 1-4 players, zoom / mobile widths. Slot positions are estimated from the PDF geometry (`misc/tools/estimate-slots.py` → `misc/slots.json`) and corrected by the user from the numbered overlay previews (`misc/previews/slots-*.jpg`). Several feedback loops expected: the developer can't view images, the user's screenshots / notes drive each round.
Done when:
- [ ] user confirms every slot position on the overlay previews (`misc/slots.json` marked verified)
- [ ] user approves the table on Studio for 2 and 4 players, at 740 px width and on desktop

### P2 Turn structure, lenses, rewards engine [x]
Done: `PlayerTurnStart` queues per turn 3 stacks (`ChooseLensAction` newest, then `TurnStepAction` publish / achievements stubs, so they run after the action and all its follow-ups); `PlayerTurnNext` (end-of-turn refills `Game::endOfTurnRefills`: map samples, sketch spaces without explorer R1, exotic display, pond sketches; next player by `TURN_ORDER` / `TURN_INDEX`) → `Income` (30: sort lenses, `DiscardLensesAction` per player in turn order through the engine (re-entered via `INCOME_PENDING`), turn order from the tokens (not after round 5), discard the turn order tile, rudder +1, next round / `FinalScoring`). `ChooseLensAction` (lens + free instrument, wild lens 1 coin + copied action, crate lens never in the pool) → `LensAction` stub ×1/×2/×3 (TODO P3-P6) + instrument bonus (glasses `taxonomy` 3, magnifier `tool_or_container`, microscope `TurnOrderTokenAction` on the face-up top tile + its reward). Reward engine `GainRewardAction` (vocabulary in `Actions/Game/Rewards.php`: coin, container, tool, points, taxonomy → `GainLensAction` per lap, lens, lecture_<track> with track bonuses + exclusive last space R7, lecture_any, knowledge_<type|realm|any> with the 2-per-phylum cap → 2 points; choices one unit at a time). Commands `GainResourceCommand` (player counters), `MoveTilesCommand` (`tilesMoved` + deck counts), `SetTableDataCommand` (`tableData`). Client: `Table.refresh()` redraws from gamedatas after each notification, `Table.setSelection` / `onSelect` (pick lenses, instruments, turn order spaces, display lenses where they are). Pure rules `Objects/RoundRules` + `TrackRules` with `tests/RoundRulesTest.php` / `TrackRulesTest.php`; `debug_reward(type, amount)`. Icon data from the raster icons (`icons.py RasterLegend`): turn order tiles, university tracks (`ComponentData::universityTracks`, preview `misc/previews/icons-university-tracks.jpg`), verified by the user (2026-12-14) and stored in `misc/component-data-manual.json`. Rulings R7 (taken last track space), R8 (6 lens slots), R9 (instrument bonus before the lens action). The starting sample placement choice moved to P3 (R10: any space, any orientation, corner rewards touching the researcher; needs the corner data). The engine spec's free-action / hand-over test is dropped until P5's free actions.
Scope: 5 rounds × 3 turns, turn order from markers; choose lens + instrument (multiplier, instrument bonus, wild lens coin, crate lock); generic reward actions (resources, points, taxonomy + gain lens, lectures + track bonuses, knowledge with 2-per-phylum cap) reused by every later phase; publish / achievement step stubs; end-of-turn refills; income phase steps 1-3 and 5; `takeOneStep` updated.
Done when:
- [x] engine.spec.ts passes (undo / restart / confirm / zombie to the end)
- [x] lens sort / discard / crate rules covered by local tests

### P3 Explore and Research [~]
Done so far: icon data estimated from the art (`estimate-icons.py`, `icons.py RasterLegend` with the full legend label -> reward type map): sample corners + costs (39 / 45 high confidence), starting sample corners, sketch rewards and costs, map location rewards + one-time rewards, sketch location rewards, library globes, and a path graph (Delaunay estimate, low confidence); previews `misc/previews/icons-samples.jpg`, `icons-sketches.jpg`, `icons-map.jpg`; `ComponentData::sketches / mapLocations / sketchLocations / mapPaths / libraryGlobes` [VERIFY by the user]. Library (`Actions/Game/Library`, `Objects/LibraryRules`: 2x2 spaces, 3x3 globes, rotation in the tile `side`, `COVERED_CORNERS`), `PlaceSampleAction` (any space / orientation; the starting sample is the first step of the first turn, R10), `ExploreAction` + `OneTimeRewardAction` + `InvestigateAction` (`Objects/MapRules`), `ResearchAction`, fully researched samples above the board; `LensAction` queues Explore / Research xN; rewards `lecture_two`, `location_reward`, `buy_sample`, `research_corner`, `explore`, `research`. **Action input must be plain ASCII without commas** (BGA's JsonParam rejects it with no error text): library spaces / globes are sent as "c_r" (`LibraryRules::fromInput`), map locations as "loc<n>" (`MapRules::inputKey`). Tests `LibraryRulesTest`, `MapRulesTest`; `debug_fillLibrary()`. Code + rules reviewers run headless (no blocking findings, review fixes in); engine spec passes (undo / restart / confirm / zombie to the end).
Feedback round 1 (done): rulings R11-R14 (one-time reward without a tile; empty sketch location gives a random sketch; the player orders the research / placement rewards via `ResolveRewardsAction`; an explore from Lund must move); basic lens sprites mapped to their action (`BASIC_LENS_SPRITE`: punchboard rows are wild, research, explore, correspond, grow, sail); explorers on the printed location circles (slot group `mapLocationRings`, ring detection, preview `misc/previews/slots-map-rings.jpg`); globes recentred; sample placement on the tile (click a space, rotate buttons above it, Confirm); Explore / Research picked on the table only; every movable piece / tile slides to its new place (`Table.refresh` FLIP, pieces keyed by `data-anim-key`). Action properties rebuilt from the action log are stdClass objects: normalise them before use (`ResolveRewardsAction::rewardList`).
Feedback rounds 2-3 (done): explorers on the coloured location rings (8 rings paired by the user), sketch locations target their sketch space; container / tool icons were swapped in the header; board sketches undoable again; data verified by the user with corrections (`misc/component-data-manual.json`: samples, starting samples, sketches, location / sketch location rewards, globes); map paths re-estimated from the dotted lines between the rings (`estimate-icons.py dotted_paths`, Uppsala - Umeå excluded by the user); no move back to Lund (R15); an icon per knowledge type; the sample to place is pre-placed in the library (`Table.samplePlacement`); toolbar aligned with the board, explorers 29 px.
Map paths: filled in and verified by the user in `misc/map-paths.json` (21 routes; read first by gen-php-data.py). Open: sketch triggering (`sketch_trigger` reward) moved to P4 with the other sketch rewards.
Scope: starting sample placement as the first action (SpecialRulings R10), map movement + path costs, one-time location rewards, investigate sample / sketch location, library placement + orientation, researcher moves, globes, corners, fully researched samples, sketches triggering.
Done when:
- [ ] rulebook.md "Explore" and "Research" implemented; rules reviewer clean; library / corner logic in local tests; debug helper to fill a library

### P4 Correspond and Grow [ ]
Scope: write / send letters with columns; plant / cultivate, ponds, completed flower beds with rank points and ties.
Done when:
- [ ] rulebook.md "Correspond" and "Grow" implemented; flower bed ranking + tie split in local tests

### P5 Sail, free actions, publish [ ]
Scope: voyages, rudder dots, exotic samples, destinations; all free actions and display refreshes (bga-add-free-action); publishing books with knowledge / sketches / appendix, book-voyage pairing; income from pairs.
Done when:
- [ ] rulebook.md "Sail", "Free actions", "Publish step", "Income phase" implemented; rules reviewer clean

### P6 Upgraded lenses and achievements [ ]
Scope: the 25 upgraded lens effects; 4 achievements per game.
Done when:
- [ ] every lens has a test or debug helper; achievement checks in local tests

### P7 End of game and scoring [ ]
Done when:
- [ ] `tests/ScoringTest.php` with the rulebook examples (letter sets 4 + 2 = 6, samples 2/4/6, incomplete beds, university tracks, leftovers); tie breaker on coins; score sheet; stats per category

### P8 Solo mode / advanced characters / start tiles [ ]
Scope: advanced characters, start tiles variant, solo mode; solo opponent (Automa) is a separate phase per action group.

### P9 Polish and release [ ]  (skill bga-release-checklist)

## Build

```bash
npm run build        # build:ts (rollup) + build:scss (sass)
npm run build:ts     # src/ts/Game.ts -> modules/js/Game.js
npm run build:scss   # src/scss/Game.scss -> carlvonlinne.css
npm run watch:ts     # rollup watch mode
npm run watch:scss   # sass watch mode
```

- `modules/js/Game.js` and `carlvonlinne.css` are **generated files**. Never edit them by hand. Edit `src/ts` / `src/scss` and rebuild.

## Claude Code setup (`.claude/settings.json`)

- **Hooks** (`scripts/claude-hook.mjs`): editing `modules/js/Game.js` or `carlvonlinne.css` is blocked. After every edit the file is checked: `src/ts` → `build:ts` (TypeScript errors), `src/scss` → `build:scss`, PHP → `php -l` and, for `modules/php`, PHPStan on the whole PHP code (about 2 s, so broken callers of a changed method are caught too), `*.jsonc` → syntax. A failing check is reported back: fix it before continuing.
- **Permissions**: build, `npm run check` / `phpstan`, `composer install`, deploy (changed files), local tests, type-check, Studio specs / tables, read-only git and the BGA docs run without asking. `deploy --prune` and `git push` always ask. `~/.ssh` and the Studio session file can't be read.
- Personal overrides go into `.claude/settings.local.json` (not committed).

## Deploy (to BGA Studio)

```bash
npm run deploy                         # build, then upload the files changed since the last deploy
npm run deploy:watch                   # upload on every change (run watch:ts / watch:scss next to it)
node scripts/deploy.mjs --dry-run      # show what would be uploaded / deleted
node scripts/deploy.mjs --all          # upload everything again
node scripts/deploy.mjs --prune        # also delete remote files that don't exist locally
```

- `scripts/deploy.mjs` uses the system `sftp` (Studio has no rsync) with the SSH key `~/.ssh/boardgamearena`, to `<user>@1.studio.boardgamearena.com:2022`, folder = `package.json` `name`. Override with `~/.bga-studio.json` (`{"user", "host", "port", "key"}`) or `BGA_SFTP_USER` / `BGA_SFTP_HOST` / `BGA_SFTP_PORT` / `BGA_SFTP_KEY` / `BGA_GAME`.
- It keeps a sha1 manifest of what it uploaded in `~/.bga-deploy/<game>.json` (outside the project) and deletes remote files it uploaded before that no longer exist locally. Not uploaded: `node_modules`, `vendor`, `.git`, `.idea`, `.claude`, `misc`, `scripts`, `composer.json` / `composer.lock` / `phpstan.neon`, `_ide_helper.php` and `bga-framework.d.ts` (Studio manages those two, read-only).
- Deploy after every change that should be checked on Studio, before running the Studio specs.
- IntelliJ alternative: `.idea/deployment.xml` (committed) maps the project to `/carlvonlinne/` on the IDE-level SFTP server named **`bga`** (Settings → Build, Execution, Deployment → Deployment; set it up once per IDE with the key above) with automatic upload. Use either IntelliJ or the script; both upload the same files.
- The shell may have `NODE_ENV=production`: install with `npm install --include=dev`. PHP dev tools: `composer install` (PHPStan into `vendor/`, git-ignored).
- **`npm run check`** runs every local check: build, `tsc --noEmit`, PHPStan, PHP tests. Run it before deploying and before calling something done.
- **PHPStan** (`npm run phpstan`, config `phpstan.neon`): level 5 on `modules/php`, analysed as PHP 8.4 (BGA's version, so the 8.4 syntax in `Choose1Action` / `Choose2Action` is checked too, whatever the local PHP), with the BGA framework stubs from `_ide_helper.php`. It catches wrong method / property names, argument types, missing `use` imports and undefined variables before Studio does. Fix the code rather than ignoring errors; when a framework member is missing from the stubs (e.g. `bSelectGlobalsForUpdate`), add a narrow `ignoreErrors` entry with a comment.
- Local tests: `sh tests/run.sh` runs every `tests/*Test.php`. They cover rule logic that doesn't touch the database (pure `Objects/*Rules` classes, `Utils/*`); `tests/bootstrap.php` stubs the framework parts they need and provides `check($name, $actual, $expected)`. Add tests for new rule logic there. Managers, actions and gameplay can only be tested on BGA Studio. To check TS, use `npx tsc --noEmit` or run the build.
- **PHP language level is 8.4** (BGA's version), whatever the local PHP (8.4 or newer, e.g. Homebrew's `php`): PHPStan (`phpVersion: 80400`) rejects newer syntax such as 8.5's pipe operator `|>`, which a newer local `php -l` would accept; IntelliJ uses 8.4 (`.idea/php.xml`, committed); Composer resolves for 8.4 (`config.platform.php`). Don't use syntax or functions newer than 8.4. With a local PHP older than 8.4, `tests/run.sh` and the hook strip typed class constants (`const int X`) and skip `php -l` on 8.4 syntax (`new X()->method()`).
- Debug helpers live in `modules/php/Traits/DebugTrait.php` as `debug_*` methods, called from the BGA Studio chat or debug panel: `debug_finalScoring()`, `debug_playZombieMoves(moves)` (plays N zombie moves, or until the game ends; used by the engine spec). Add one for every situation that is hard to reach.
- Studio browser tests (Playwright, `tests/studio/`): `npm run studio:login` once (a visible browser: log in by hand, then Resume in the Playwright Inspector), then `npm run deploy` and **`npm run studio:run`**: creates and Express starts a fresh table (lobby defaults for options and player count), runs every spec on it and **always Express STOPs the table afterwards** (in-game menu top right → Express STOP), so no test tables stay open. Extra args go to Playwright (`npm run studio:run -- tests/studio/engine.spec.ts`). For manual work: `npm run studio:table` (create + start, saves the id), `npm run studio:test` (uses the saved table; `STUDIO_TABLE=<table id>` overrides it), `node scripts/studio-table.mjs info|start|stop <table>`; stop every table you create when done.
- **Studio specs are slow (about 15-45 s each): only write them for critical paths** (the engine spec covers undo / restart / reload / confirm / zombie / end of game; add a spec per game only for its critical turn flows and scoring). Rules go into local PHP tests. To reach a situation quickly, use debug helpers and Studio's debug buttons under the game: **Save 1-3 / Load 1-3** checkpoints (`saveCheckpoint` / `loadCheckpoint` in `studio.ts`) to set up once and return between tests, the express-switch links next to the player names (`&testuser=<id>`, `asActivePlayer`) to act as another player, "Play until the current player is active again".
- **Server errors**: `studio.ts` reads every action response; a PHP exception (`{"status":"0","exception","error","stack"}`) is reported as `[server] <action>: <exception>: <message>` with the game's own stack frames. `perform` / `performInput` / `debug` throw it (instead of an empty rejection), and `openTable`'s `errors` list includes it, so `expectNoGameErrors` fails on unexpected PHP errors too. Read that message first when a spec fails.
- `takeOneStep(game)` in `studio.ts` is the **only game-specific part of the engine spec**: one undoable choice in the current action. Add a branch for the game's first turn step(s) when replacing `ExampleAction`. `BGA_AUTH=<auth.json>` reuses the saved session of another game's project (same Studio account), so a new game needs no new login. Creating tables needs no confirmation (they are throwaway test tables), but reload the game information in the Studio control panel after changing `gameinfos` / options / stats (ask the user to do that). The session expires after a while: when specs land on the login page, log in again. The session, results and screenshots live in `~/.bga-carlvonlinne-playwright/` (outside the project, because every project file is synced to Studio); no password is stored. Type-check the specs with `npx tsc --noEmit --ignoreConfig --module es2022 --moduleResolution bundler --target es2022 --skipLibCheck --types node tests/studio/*.ts playwright.config.ts` (the root tsconfig only covers `src/ts`). How Studio works for the helpers (`tests/studio/studio.ts`):
  - `/1/carlvonlinne?table=<id>` redirects to `/tableview`, which shows the game in a frame: `window.gameui` lives in that frame, so the helpers work on the game Frame (`gameFrame`).
  - `&testuser=<player id>` opens the table as that test player; `asActivePlayer` switches to whoever is active.
  - Debug functions run as the debug panel does: `bga.actions.performAction('debug_<name>', args, {checkAction: false, lock: false})` (`debug(game, name, args)`).
  - New table: lobby `/lobby?game=<game id>` → Create, then "Express start" on `/table?table=<id>&nr=true` (the plain `/table?table=<id>` redirects to the new lobby, without that button). Express start only fills the seats set before it starts.
  - Ignored console errors (not from the game): "Uncaught null" (the browser's ResizeObserver loop warning, re-raised by Studio's `window.onerror` with a null error) and blocked sounds (`--autoplay-policy=no-user-gesture-required` is set in `playwright.config.ts`).
  - Express STOP: on the game frame `#ingame_menu_wheel` → `#ingame_menu_expresstop` (no confirmation dialog; the page goes to `/table?table=<id>`). Save / Load: the `a.bga-button` "Save 1" / "Load 1" links in the table view (Load reloads the game).
  - Specs skip without a table (`STUDIO_TABLE` or a saved `npm run studio:table`); specs that change the table say so in their header. `smoke.spec.ts` is read-only (loads as every player, a reload keeps the state and prompt). `layout.spec.ts` is read-only and measures what doesn't need a human eye: every bga-cards deck is drawn at its slot's size, its card fills it and the counter fits inside (it logs the measured sizes). `engine.spec.ts` changes the table and plays it to the end: Undo / Restart / reload / Confirm; the free actions panel, a free action + Undo, a hand-over to another player and back (`ChangeActivePlayerAction` / state 79); then zombie moves to the score sheet. When replacing the placeholder examples, keep the free-action / hand-over test working with the game's own free action, or drop that test if the game has none.

## Backend architecture (`modules/php`, namespace `Bga\Games\carlvonlinne`)

- **`Game.php`**: the main `Table` class, a singleton reachable everywhere as `Game::$instance`. It holds `commandManager`, `actionManager` and the component managers (ItemManagers / `PlayerCounter`s, created in the constructor). `getAllDatas()` builds the client gamedatas (`scores` is only set once the game has ended). Setup is in `Traits/SetupTrait.php`; scoring (`getScoreObject`, `updateLiveScoring`) and end checks (`isGameEnd`) are in `Traits/UtilsTrait.php`.
- **Scoring**: `getScoreObject()` returns per player one entry per scoring category plus `Total` and `Aux` (tiebreaker). The same keys are the lines of the client's `ScoreSheet`. `updateLiveScoring()` (called after every action and undo) sets the panel scores when the Live scoring option is on; `FinalScoring` sets the final scores and sends `finalScoring` for the score sheet.
- **`Constants.php`**: all constants live here: state IDs (`ST_*`), game option ids (`OPTION_*`), component types, locations (`LOCATION_*`), global keys. The FRAMEWORK section (states 79-89, engine globals, `RIVAL_ID`) is used by the action engine: don't change it. Values used only once are hardcoded instead.
- **States (`States/`)**: class-based `GameState`s. Generic action-engine states are `PerformActionsStart` (80, dispatches), `PerformActionsStartChangePlayer` (79, see `ChangeActivePlayerAction`), `PlayerPerformActionStart` (81, choose one of several actions), `PlayerPerformAction` (82, the pending action) and `PlayerPerformActionConfirm` (89). Game flow lives in `States/Game/`: setup → `PlayerTurnStart` (10, queues the turn's actions, sets `STATE_AFTER_PLAYER_ACTIONS`, goes to `PerformActionsStart`) → engine → Confirm → `PlayerTurnNext` (20, refills, next player) → after 3 turns each `Income` (30) → next round, after round 5 `FinalScoring` (90) → 99 (see P2 in the Plan). `TURN_PLAYER_ID` = whose turn it is (free actions only on the own turn; 0 in the income phase). Player actions are methods marked `#[PossibleAction]` (e.g. `actPerformAction(?object $input)`, which receives JSON input from the client).
- **Action stack (`Actions/`)**: each game step is an `Action` subclass. Actions are serialized through `ReflectionUtils` into the `action_log` table and grouped into per-player stacks (`ActionManager::startStack`/`getCurrentStackId`; `PRIORITY_STACK_ID` takes precedence). Key `Action` hooks:
  - `getActionDescription`/`getActionDescriptionArgs`, `getActionArgs` (sent to the client), `getPrivateActionArgs` (`_private` state args, e.g. a drawn card)
  - `isAutoResolve`, `canSkip`, `isDisabled`/`getDisabledReason`, `canBeUndone` (+ `confirmationWarning`), `allowsFreeActions`, `stateAfterAction`
  - `do($input)`, which must call `parent::do($input)` to complete the action and move on; `skip()`; `zombie()` (every required choice is random with `bga_rand`; optional steps are skipped)
  - A player choice should always issue at least one command (even one that changes nothing), so it can be undone. Random draws / rolls are not undoable (`canBeUndone() = false`, with a confirmation). `PlayerPerformActionConfirm` only skips the Confirm step when there is nothing to undo and no free action is usable.

  Game-specific actions go in `Actions/Game/`. Generic ones (`Choose1Action`, `Choose2Action`, `ChangeActivePlayerAction`, `DummyAction`) are in `Actions/`. You queue new actions with `GainActionsCommand`.
- **Another player acting mid-turn** (see `ExampleHandOverAction`): queue the other player's actions on **their** stacks and a `ChangeActivePlayerAction(turnPlayer, other)` on the turn player's stack; the other player's part ends with `ChangeActivePlayerAction(other, turnPlayer)` on a separate, older stack (the newest stack runs first; in one stack the switch-back would auto-resolve before the other player acts). Switching players is not undoable (the player confirms it); state 79 (`PerformActionsStartChangePlayer`) activates the new player.
- **Free actions** (`States/Traits/FreeActionsTrait`): "anytime" actions during the engine states. `getFreeActionArgs($playerId, $action)` returns their availability (merged into the state args); add `#[PossibleAction]` `act*` methods there that queue an action on a new stack; afterwards the turn continues where it was. The client shows them in `UndoGameState.initFreeActions`. Offer them only on the player's own turn (`TURN_PLAYER_ID`), and set "used" flags with a `SetGlobalVariableCommand` so Undo makes them available again (see the two examples).
- **Undo via commands (`Commands/`)**: every state mutation must go through `Game::$instance->commandManager->addCommand($playerId, new XCommand(...))`. A `BaseCommand` implements `do()` (mutate state and send a notification) and `undo()` (revert it, and notify too, so the client follows). Store the old values in public properties in the constructor, because commands are serialized into `command_log`. Undo points are `StoreUndoPointCommand` (one per step; `countUndoPoints` drives the Restart button). An action that can't be undone clears the player's command log. Commands for `Constants::RIVAL_ID` run directly and are not logged. Game-specific commands go in `Commands/Game/`.
- `Utils/ReflectionUtils.php` serializes and rehydrates Actions and Commands. That means constructor-promoted public properties must be JSON-serializable.
- **Rules objects (`Objects/`)**: keep pure rule logic (setup tables, scoring, placement rules) in database-free classes, so `tests/` can cover them.
- **Components**: prefer BGA's `ItemManager` (`$this->bga->itemManagerFactory->createItemManager(Item::class, locations: [...])`, call `initDb()` at the start of `setupNewGame`) with one item class per component type (static data and texts in the class, `jsonSerialize()` sends them to the client) and `PlayerCounter`s for resources.

## Frontend architecture (`src/ts`)

- `Game.ts` is the entry point. It registers client state handlers by state name (`this.bga.states.register('PlayerPerformAction', ...)`) and creates the managers and UI. `bgaFormatText` turns log args into icons / bold names (`card_name` in bold, translated).
- `libs.ts` loads BGA ESM libs (`bga-animations`, `bga-cards`, `bga-dice`, `bga-autofit`, `bga-jump-to`, `bga-zoom`, `bga-score-sheet`) with top-level `await importEsmLib`. Their typings are the root `*.d.ts` files. Shared game types (`CarlVonLinnePlayer`, `CarlVonLinneGamedatas`, `ScoreBreakdown`, `Action`) are in `src/ts/types.d.ts`.
- `Managers/`: `NotificationManager` (one `notif_<name>` async method per backend notification; the method name must match the notification name that PHP sends), `TooltipManager`. Add one bga-cards / bga-dice manager per component kind; never change the ids of bga-cards elements (bga-cards finds a card's sides by `<type>-<id>-front` / `-back`).
- `UI/`: `ScoreSheet` (bga-score-sheet at game end, one entry per `getScoreObject` category). Add the board, player areas, etc. here.
- `States/PlayerPerformAction.ts` sets up the UI according to `args.action.type`, which is the PHP short class name of the action. When you add a new PHP action that needs input, add a branch here. Input goes back through `bga.actions.performAction('actPerformAction', {input: JSON.stringify({...})})`. Register cleanup with `addExit`.
- `States/UndoGameState.ts` is the base of the engine states: Undo / Restart, and free actions. `addActionButton` keeps the order primary buttons → secondary → Skip (`jj-skip-button`) → free actions (`jj-free-action`) → undo (`jj-undo-button`). With 2 or more free actions they go into the `#jj-free-actions` panel under the status bar behind one "Free actions (n)" toggle (always collapsed at first).

## Conventions

- DOM ids and CSS classes use the `cvl-` prefix (generic engine elements use `jj-`). Images are `img/cvl-<component>.png` (transparent) or `.jpg`.
- Gameplay areas that need distinction use BGA's `whiteblock` class (10px padding, so inner content is 720px of the 740px game width).
- Keep comments and variables to a minimum; hardcode values unless a variable makes sense.
- PHP: always import classes with `use` at the top of the file and refer to them by their short name; never write full (`\Bga\Games\carlvonlinne\...`) or partly qualified class names inline. Avoid generic class / method names (BGA's security filter blocks some, e.g. a class `Hooks` with `reduce`).
- Tooltips share the `.cvl-tooltip` style in `_Base.scss`.
- Selection styling always uses the `selectable` / `selected` / `unselectable` mixins of `_Base.scss`; bga-cards stocks get them through the `.bga-cards_*` classes, custom selectable elements `@include` them. Game components `@include Base.hover-effect();`.
- Sprite sheets in SCSS use the `getBackgroundPosition($index, $cols, $rows)` mixin from `_Base.scss` (1-based index; it also sets `background-size`).
- Components are always shown in bga-cards / bga-dice stocks when possible (also in pickers), and chosen with the stock's `setSelectionMode` instead of buttons. **Pick things where they are**: a component already on the table is selected in its own stock, never as a copy in a separate picker; a picker panel is only for things not visible on the table.
- Components in logs: send the name as `card_name` (in `i18n`); `Game.bgaFormatText` translates it and shows it in bold.
- Translation: PHP texts with `clienttranslate()`, TS labels with `_()`.

## Config files (BGA-standard)

`gameinfos.jsonc` (metadata: name, publisher, BGG ids, players, colours, tie breaker description), `gameoptions.jsonc` (100 Live scoring; option ids mirrored in `Constants::OPTION_*`), `gamepreferences.jsonc` (102 Background, 103 Display quality, 104 Animation duration (read by `Game.getAnimationDuration`), 105 Confirmation dialogs (`Game.wrapInConfirm`), 107 Auto confirm), `stats.jsonc` (player `turns`; init every stat in `setupNewGame`), `dbmodel.sql` (`command_log` and `action_log` for the engine; ItemManager tables are created by `initDb()`, not here).

## Skills (`.claude/skills/`)

Step-by-step recipes with templates for the repeating patterns. Use them instead of improvising:

| Skill | When |
|---|---|
| `bga-init-project` | Starting a new game from this base: replace placeholders, metadata, rules summary, first build |
| `bga-add-game-items` | New components (ItemManager table + item classes), counters, custom tables, client bga-cards manager / stocks / sprites |
| `bga-add-state` | New game-flow state (GAME, turn through the engine, ACTIVE_PLAYER, MULTIPLE_ACTIVE_PLAYER, PRIVATE) + client handler |
| `bga-add-action` | New turn step (Action) with validation, zombie and its UI in `PlayerPerformAction.ts` |
| `bga-add-command` | New undoable state change (Command) with notification and client handler |
| `bga-add-free-action` | "Anytime" actions during the player's turn |
| `bga-add-option-stat` | Game options, user preferences, statistics |
| `bga-debug-and-test` | `debug_*` helpers, local PHP tests, Playwright Studio specs, the done checklist |
| `bga-port-to-base` | A change in a game looks generic: decide game vs. base, ask the user, port it to bga-base (or pull base updates into a game) |
| `bga-plan-from-rulebook` | After init (or for an expansion): rulebook PDF → `misc/rulebook-raw.txt` + page images → `misc/rulebook.md` → open questions to the user → rulings in `misc/SpecialRulings.md` → phased `## Plan` with acceptance criteria in this file |
| `bga-assets` | Game art: print files → sprite sheets in `img/` (≤ 4 MB each, ≤ 15 MB total), WebP / JPEG / palette PNG, `misc/sprites.json`, SCSS sprite positions |
| `bga-release-checklist` | Feature complete: BGA's pre-release checklist as `misc/studio-checklist.md`, reviewers, Dry run build, requesting ALPHA / BETA |
| `bga-bug-report` | A reported bug: triage, reproduce (debug helpers, checkpoints, server error), fix safely for running tables, regression test, bga-base check, reply draft |

## Review subagents (`.claude/agents/`)

Read-only reviewers that return findings; the main conversation fixes them (or asks the user).

| Agent | When |
|---|---|
| `bga-code-reviewer` | After implementing an action, command, state or feature, before calling it done: checks the diff against the engine rules (Commands for every change, undo, zombie, i18n, private data, notification handlers, conventions) and runs `npm run check`; flags bga-base candidates |
| `bga-rules-reviewer` | After a phase / action / scoring rule, and before a release: compares the code with `misc/rulebook.md` and `misc/SpecialRulings.md` and reports wrong, missing, unclear and untested rules |

Run `bga-code-reviewer` at the end of every feature (step 6 below). Record the user's answers to "unclear" rules as rulings in `misc/SpecialRulings.md`.

**Without a subagent tool** (an agent session that can't start Claude Code subagents): run the reviewers headless with the `claude` CLI (`~/.local/bin/claude`, verified with 2.1.121), read-only, from the project root. Each takes about 5-10 minutes; run them in the background, in parallel, and read the report file when done:

```bash
echo "Review the commits <from>..HEAD, excluding generated files." | claude -p --agent bga-code-reviewer --permission-mode default \
  --allowedTools "Read" "Grep" "Glob" "Bash(git *)" "Bash(npm run check*)" "Bash(sh tests/run.sh*)" "Bash(npx tsc *)" \
  --disallowedTools "Edit" "Write" > /tmp/cvl-code-review.md 2>&1
echo "Review plan step <Pn> (see CLAUDE.md)." | claude -p --agent bga-rules-reviewer --permission-mode default \
  --allowedTools "Read" "Grep" "Glob" "Bash(git *)" \
  --disallowedTools "Edit" "Write" > /tmp/cvl-rules-review.md 2>&1
```

Pass the prompt on **stdin**: `--allowedTools` / `--disallowedTools` take a variable number of values, so a prompt argument after them is read as a tool name ("Input must be provided either through stdin or as a prompt argument").

The report is the command's output (agent definitions in `.claude/agents/`); the main session fixes the findings. Self-reviewing against the checklists is only a fallback when the CLI isn't available: say so in the summary.

## Adding a new game mechanic (typical flow)

1. Add a Command in `Commands/Game/` with `do`/`undo` and a notification (store the old state in the constructor and notify in both directions, so undo updates the client too). Skill `bga-add-command`.
2. Add an Action in `Actions/Game/` that validates input in `do()`, issues the commands, then calls `parent::do($input)`. Pure rules go into an `Objects/*Rules` class with a test in `tests/`. Skill `bga-add-action`.
3. Handle the notification in `NotificationManager.ts`. If the action needs player input, add its UI in `States/PlayerPerformAction.ts`.
4. Add a zombie move, stats if relevant, and a `debug_*` helper if the situation is hard to reach. Skills `bga-add-option-stat`, `bga-debug-and-test`.
5. Run `npm run check` (build, type-check, PHPStan, PHP tests).
6. Review with the `bga-code-reviewer` subagent (and `bga-rules-reviewer` for rule-heavy changes); fix the blocking findings.
7. Commit it (see Git and commits), and mark the plan step in `## Plan`.
