/**
 * Reward / action icons (sheet cvl-icons, built by misc/tools/render.py ICONS from the rulebook's icon legend p.36).
 * The order must match render.py ICONS.
 */
const ICONS = [
    'coin', 'container', 'tool', 'points', 'taxonomy', 'lens',
    'lecture_green', 'lecture_orange', 'lecture_purple', 'lecture_any',
    'knowledge_any', 'turn_order',
    'explore', 'research', 'correspond', 'grow', 'sail', 'wild',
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
    };
    return titles[name] ?? name;
}

/** Icon name for a reward type / counter / lens action, or null. Specific knowledge types use the knowledge icon. */
export function iconName(key: string | number): string | null {
    const k = `${key}`;
    const name = ALIASES[k] ?? (k.startsWith('knowledge_') ? 'knowledge_any' : k);
    return ICONS.includes(name) ? name : null;
}

/** Inline icon HTML (for logs, titles and buttons); falls back to the plain key. */
export function iconHtml(key: string | number): string {
    const name = iconName(key);
    if (name === null) {
        return `${key}`;
    }
    // literal strings, so translation extraction finds them
    const knowledgeNames: Record<string, string> = {
        anatomy: _('anatomy'), behavior: _('behavior'), environment: _('environment'),
        structure: _('structure'), growth: _('growth'), soil: _('soil'),
        morphology: _('morphology'), development: _('development'), nutrition: _('nutrition'),
        vertebrate: _('vertebrate'), plant: _('plant'), invertebrate: _('invertebrate'),
    };
    const type = `${key}`.startsWith('knowledge_') ? `${key}`.substring(10) : null;
    const knowledge = type && knowledgeNames[type] ? ` (${knowledgeNames[type]})` : '';
    return `<span class="cvl-sprite cvl-icon" data-sheet="cvl-icons" data-index="${ICONS.indexOf(name)}" title="${iconTitle(name)}"></span>${knowledge}`;
}
