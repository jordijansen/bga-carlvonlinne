/**
 * Reward / action icons (sheet cvl-icons, built by misc/tools/render.py ICONS from the rulebook's icon legend p.36).
 * The order must match render.py ICONS.
 */
const ICONS = [
    'coin', 'container', 'tool', 'points', 'taxonomy', 'lens',
    'lecture_green', 'lecture_orange', 'lecture_purple', 'lecture_any',
    'knowledge_any', 'turn_order',
    'explore', 'research', 'correspond', 'grow', 'sail', 'wild',
    'knowledge_anatomy', 'knowledge_behavior', 'knowledge_environment', 'knowledge_vertebrate',
    'knowledge_structure', 'knowledge_growth', 'knowledge_soil', 'knowledge_plant',
    'knowledge_morphology', 'knowledge_development', 'knowledge_nutrition', 'knowledge_invertebrate',
    'lecture_two', 'location_reward', 'buy_sample', 'research_corner',
    // lens_token: the legend's lens icon, for the upgraded lens rewards of P6 (unused until then)
    'sketch_trigger', 'letter_draw', 'letter_send', 'lens_token',
];

/** Player counter names (Constants::COUNTER_*) and lens actions (LENS_*) => icon name. */
const ALIASES: Record<string, string> = {
    coins: 'coin', containers: 'container', tools: 'tool',
    1: 'explore', 2: 'research', 3: 'correspond', 4: 'grow', 5: 'sail', 6: 'wild',
};

/** Tooltip text per icon (translated). */
function iconTitle(name: string): string {
    const titles: Record<string, string> = {
        coin: _('coin(s)'), container: _('container(s)'), tool: _('tool(s)'), points: _('point(s)'),
        taxonomy: _('taxonomy step(s)'), lens: _('upgraded lens'), lecture_green: _('green lecture(s)'),
        lecture_orange: _('orange lecture(s)'), lecture_purple: _('purple lecture(s)'), lecture_any: _('lecture(s) on any track'),
        knowledge_any: _('knowledge'), turn_order: _('turn order token'), explore: _('Explore'), research: _('Research'),
        correspond: _('Correspond'), grow: _('Grow'), sail: _('Sail'), wild: _('Wild'),
        knowledge_anatomy: _('anatomy knowledge'), knowledge_behavior: _('behavior knowledge'),
        knowledge_environment: _('environment knowledge'), knowledge_vertebrate: _('vertebrate knowledge (any)'),
        knowledge_structure: _('structure knowledge'), knowledge_growth: _('growth knowledge'),
        knowledge_soil: _('soil knowledge'), knowledge_plant: _('plant knowledge (any)'),
        knowledge_morphology: _('morphology knowledge'), knowledge_development: _('development knowledge'),
        knowledge_nutrition: _('nutrition knowledge'), knowledge_invertebrate: _('invertebrate knowledge (any)'),
        lecture_two: _('lectures on two different tracks'), location_reward: _('a visited location\'s reward'),
        buy_sample: _('a visited location\'s sample'), research_corner: _('research a sample corner'),
        sketch_trigger: _('trigger a sketch'), letter_draw: _('a letter from the deck'),
        letter_send: _('send a written letter'), lens_token: _('upgraded lens'),
    };
    return titles[name] ?? name;
}

/** Icon name for a reward type / counter / lens action, or null. Every knowledge type and realm has its own icon. */
export function iconName(key: string | number): string | null {
    const k = `${key}`;
    const name = ALIASES[k] ?? k;
    return ICONS.includes(name) ? name : null;
}

/** Inline icon HTML (for logs, titles and buttons); falls back to the plain key. */
export function iconHtml(key: string | number): string {
    const name = iconName(key);
    if (name === null) {
        return `${key}`;
    }
    return `<span class="cvl-sprite cvl-icon" data-sheet="cvl-icons" data-index="${ICONS.indexOf(name)}" title="${iconTitle(name)}"></span>`;
}
