"""Generate modules/php/Objects/ComponentData.php from misc/component-data.json (+ misc/component-data-manual.json).

    misc/tools/.venv/bin/python misc/tools/gen-php-data.py

Static component data only (counts, names, ids). typeArg = sprite index + 1 in the matching
misc/sprites.json sheet. Sample names are the only translated texts (clienttranslate); every other
name is language independent (rules decision in CLAUDE.md) and is sent as is.
Never edit ComponentData.php by hand: change the JSON and re-run.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
data = json.loads((ROOT / 'misc/component-data.json').read_text())
manual_path = ROOT / 'misc/component-data-manual.json'
manual = json.loads(manual_path.read_text()) if manual_path.exists() else {}


def merge(kind, items):
    """Manual data: {"<kind>": {"<typeArg>": {field: value}}} merged over the generated entries."""
    for type_arg, fields in manual.get(kind, {}).items():
        items[int(type_arg) - 1].update(fields)
    return items


def php(v, indent=2):
    pad = '    ' * indent
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return repr(v)
    if isinstance(v, str):
        return "'" + v.replace('\\', '\\\\').replace("'", "\\'") + "'"
    if isinstance(v, list):
        if not v:
            return '[]'
        return '[' + ', '.join(php(x, indent + 1) for x in v) + ']'
    if isinstance(v, dict):
        if not v:
            return '[]'
        inner = ',\n'.join(f"{pad}    {php(k)} => {php(x, indent + 1)}" for k, x in v.items())
        return '[\n' + inner + f',\n{pad}]'
    raise TypeError(v)


def tr(name):
    return f"clienttranslate({php(name)})"


def key(k):
    """(output key, source key): data keys must not collide with item fields (id, location, ...), which jsonSerialize merges."""
    return k if isinstance(k, tuple) else (k, k)


def sample_block(const, items, extra):
    lines = [f'    /** typeArg => data ({len(items)}). name is translated (clienttranslate). */', f'    public static function {const}(): array', '    {', '        return [']
    for i, s in enumerate(items, 1):
        fields = [f"'name' => {tr(s['name'])}", f"'latin' => {php(s['latin'])}"] + [f"{php(o)} => {php(s.get(src))}" for o, src in map(key, extra)]
        lines.append(f"            {i} => [{', '.join(fields)}],")
    lines += ['        ];', '    }', '']
    return '\n'.join(lines)


def plain_block(const, items, fields, doc):
    lines = [f'    /** {doc} */', f'    public static function {const}(): array', '    {', '        return [']
    for i, s in enumerate(items, 1):
        lines.append(f"            {i} => [{', '.join(f'{php(o)} => {php(s.get(src))}' for o, src in map(key, fields))}],")
    lines += ['        ];', '    }', '']
    return '\n'.join(lines)


def setup_data():
    """Setup cards and turn order tiles: manual data wins, else the estimates (misc/icon-estimates.json, unverified)."""
    est_path = ROOT / 'misc/icon-estimates.json'
    est = json.loads(est_path.read_text()) if est_path.exists() else {}
    cards = manual.get('setupCards') or [
        {'card': c['card'], 'players': c['players'],
         'blocked': c['blocked'], 'flowers': [{'space': f['space'], 'dark': f['side'] == 'dark'} for f in c['flowers']]}
        for c in est.get('setupCards', [])]
    turn = manual.get('turnOrderTiles') or [
        {'typeArg': t['typeArg'], 'spaces': [s['reward'] for s in t['spaces']]} for t in est.get('turnOrderTiles', [])]
    tracks = manual.get('universityTracks') or [
        {'track': t['track'], 'spaces': t['spaces'], 'bonuses': {str(b['space']): b['reward'] for b in t['bonuses']},
         'multipliers': t['multipliers']} for t in est.get('universityTracks', [])]
    return cards, turn, tracks


setup_cards, turn_order_tiles, university_tracks = setup_data()


def with_estimates(kind, items, fields):
    """Icon fields estimated by estimate-icons.py (misc/icon-estimates.json) fill the null fields; manual data wins."""
    est_path = ROOT / 'misc/icon-estimates.json'
    est = {e['typeArg']: e for e in (json.loads(est_path.read_text()) if est_path.exists() else {}).get(kind, [])}
    for i, item in enumerate(items, 1):
        for f in fields:
            if item.get(f) is None and f in est.get(i, {}):
                item[f] = est[i][f]
    return items


def board_data():
    """Map locations, sketch locations, paths and library globes: manual data wins, else the estimates."""
    est_path = ROOT / 'misc/icon-estimates.json'
    est = json.loads(est_path.read_text()) if est_path.exists() else {}
    locations = manual.get('mapLocations') or est.get('mapLocations', [])
    sketch_locations = manual.get('sketchLocations') or est.get('sketchLocations', [])
    # misc/map-paths.json: the paths filled in by the user (wins); else manual data, else the estimates
    paths_path = ROOT / 'misc/map-paths.json'
    paths = (json.loads(paths_path.read_text())['paths'] if paths_path.exists() else None) or manual.get('mapPaths') or est.get('mapPaths', [])
    globes = manual.get('libraryGlobes') or est.get('libraryGlobes', [])
    return (
        {l['location']: {'reward': l['reward'], 'oneTime': l['oneTime']} for l in locations},
        {str(s['space']): s['reward'] for s in sketch_locations},
        [{'between': p['between'], 'cost': p['cost']} for p in paths],
        {g['globe']: g['reward'] for g in globes},
    )


map_locations, sketch_locations, map_paths, library_globes = board_data()
data['samples'] = with_estimates('samples', data['samples'], ['corners', 'cost'])
data['startingSamples'] = with_estimates('startingSamples', data['startingSamples'], ['corners'])
sketches = merge('sketches', with_estimates('sketches', [{} for _ in range(36)], ['reward', 'cost']))
samples = merge('samples', data['samples'])
exotic = merge('exoticSamples', data['exoticSamples'])
starting = merge('startingSamples', data['startingSamples'])
books = merge('books', data['books'])
voyages = merge('voyages', data['voyages'])
letters = merge('letters', data['letters'])

out = ['<?php', '', '// GENERATED by misc/tools/gen-php-data.py from misc/component-data.json. Do not edit.', '',
       'declare(strict_types=1);', '', 'namespace Bga\\Games\\carlvonlinne\\Objects;', '',
       'class ComponentData', '{',
       sample_block('samples', samples, ['realm', ('mapLocation', 'location'), 'cost', 'corners']),
       sample_block('exoticSamples', exotic, ['realm', ('mapLocation', 'location'), 'knowledge', 'condition']),
       sample_block('startingSamples', starting, ['realm', 'number', 'corners']),
       plain_block('books', books, [('code', 'id'), 'title', 'starting', 'startingNumber', 'colour', 'cost', 'reward', 'appendix'], f'typeArg => book data ({len(books)}); title language independent.'),
       plain_block('voyages', voyages, ['follower', 'starting', 'route', 'destination'], f'typeArg => voyage card data ({len(voyages)}); follower name language independent.'),
       plain_block('letters', letters, ['colour', 'reward'], f'typeArg => letter card data ({len(letters)}).'),
       plain_block('sketches', sketches, ['reward', 'cost'],
                   'typeArg => sketch reward (and the cost of a paid sketch). Verified (misc/component-data-manual.json).'),
       '    /** "<card>-<players>" => blocked one-time reward spaces {location: {top, bottom}} and flowers [{space, dark}]. [VERIFY] estimates. */',
       '    public static function setupCards(): array',
       '    {',
       '        return ' + php({f"{c['card']}-{c['players']}": {'blocked': c['blocked'], 'flowers': c['flowers']} for c in setup_cards}, 2) + ';',
       '    }',
       '',
       '    /** typeArg => reward per marker space (0 = leftmost), null = none. Verified (misc/component-data-manual.json). */',
       '    public static function turnOrderTiles(): array',
       '    {',
       '        return ' + php({t['typeArg']: t['spaces'] for t in turn_order_tiles}, 2) + ';',
       '    }',
       '',
       '    /** Map location name => {reward: investigate reward, oneTime: 4 one-time rewards (0 = top)}. Verified (misc/component-data-manual.json). */',
       '    public static function mapLocations(): array',
       '    {',
       '        return ' + php(map_locations, 2) + ';',
       '    }',
       '',
       '    /** Sketch space (0-3) => location reward (gained with the sketch). Verified (misc/component-data-manual.json). */',
       '    public static function sketchLocations(): array',
       '    {',
       '        return ' + php(sketch_locations, 2) + ';',
       '    }',
       '',
       '    /** Map paths [{between: [node, node], cost: coins}]; nodes: location names, sketch<n>, Lund. From misc/map-paths.json (filled in by the user). */',
       '    public static function mapPaths(): array',
       '    {',
       '        return ' + php(map_paths, 2) + ';',
       '    }',
       '',
       '    /** Library globe "x,y" (researcher position) => reward. Verified (misc/component-data-manual.json). */',
       '    public static function libraryGlobes(): array',
       '    {',
       '        return ' + php(library_globes, 2) + ';',
       '    }',
       '',
       '    /** track => {spaces: last space index (0 = start), bonuses: {space: reward}, multipliers: {space: multiplier from that space on}}. Verified (misc/component-data-manual.json). */',
       '    public static function universityTracks(): array',
       '    {',
       '        return ' + php({t['track']: {'spaces': t['spaces'], 'bonuses': t['bonuses'], 'multipliers': t['multipliers']}
                                for t in university_tracks}, 2) + ';',
       '    }',
       '}', '']
target = ROOT / 'modules/php/Objects/ComponentData.php'
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text('\n'.join(out))
print(f'{target.relative_to(ROOT)}: {len(samples)} samples, {len(exotic)} exotic, {len(starting)} starting, {len(books)} books, {len(voyages)} voyages, {len(letters)} letters')
