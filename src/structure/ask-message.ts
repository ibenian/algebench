/**
 * Structural diagrams, asking about them: what the Ask-AI button on a hovered element sends (ask.ts draws the
 * button), and where a drawn diagram is on screen, for the chat's context (CTX). Pure here: no DOM.
 *
 * Only what the learner can see goes into a question: the element's own visible text, never a hidden part's
 * (Visual Cue keeps what isn't revealed yet from the tutor's question too).
 */
import type {Diagram, Normalized, Shape} from './model.js';

/** A question about one element: the short question shown in the chat, and the details sent behind it. */
export interface StructureAsk { text: string; display: string; context: string }

/** Where a diagram is drawn, for the question and for the chat's context. */
export interface StructurePlace {
    where: string; path: string; title?: string;
    /** Drawn by an animation (an illustration, not the code's own diagram): what its step is saying now. */
    animation?: {say: string; brief?: string};
    /** The file's Algorithm Recipe (its steps as a cheat sheet), not its illustration: named so in the question. */
    recipe?: boolean;
}

/** What the drawing is called in a question: an animation, an Algorithm Recipe, or a structure diagram. */
const noun = (place: StructurePlace) => place.animation ? 'animation' : place.recipe ? 'recipe' : 'structure diagram';
/** The drawing named in full for the tutor: which one, of which file, and where it is shown. */
const whereOf = (place: StructurePlace, title: unknown) => place.animation
    ? `the animation${title ? ` "${title}"` : ''} (${place.where})`
    : `the ${place.recipe ? 'Algorithm Recipe' : 'structure diagram'}${title ? ` "${title}"` : ''} of \`${place.path}\` (${place.where})`;

/** The element a drawn part belongs to, as an address or a connection id ('' for the diagram's own chrome). */
export const elementOf = (own: string): string => own.split('|')[0]!.split('#')[0]!;

/** Every top-level shape (groups opened up) by id. */
function shapes(d: Diagram): Map<string, Shape> {
    const out = new Map<string, Shape>();
    const walk = (s: Shape) => {if (s.id) out.set(s.id, s); if (s.kind === 'group') s.items.forEach(walk);};
    d.root.items.forEach(walk);
    return out;
}

/** The kind of thing an address names, in words. */
export function describe(n: Normalized, address: string): {name: string; what: string} | null {
    const d = n.diagram;
    if (!d) return null;
    const link = d.links.find(l => l.id === address);
    if (link) return {name: link.label ? `the link "${link.label}"` : `the link ${address}`,
        what: `a link from ${link.from.map(x => `\`${x}\``).join(', ')} to ${link.to.map(x => `\`${x}\``).join(', ')}${link.label ? `, labeled "${link.label}"` : ''}`};
    const pointer = d.pointers.find(p => p.id === address);
    if (pointer) return {name: `the pointer "${pointer.label}"`, what: `a pointer "${pointer.label}" at \`${pointer.to}\``};
    const range = d.ranges.find(r => r.id === address);
    if (range) return {name: range.label ? `the range "${range.label}"` : `the range ${address}`,
        what: `a range from \`${range.from}\` to \`${range.to}\`${range.label ? `, labeled "${range.label}"` : ''}`};
    if (!n.addresses.has(address)) return null;
    const top = address.split('.')[0]!, shape = shapes(d).get(top);
    const kind = shape?.kind === 'map' ? 'hash map' : shape?.kind ?? 'shape';
    const label = shape?.label ?? (shape?.kind === 'group' ? shape.title : undefined);
    if (address === top) return {name: `${label ?? top} (${kind})`, what: `the ${kind} \`${top}\`${label ? ` "${label}"` : ''}`};
    return {name: `\`${address}\` in ${label ?? top}`, what: `the element \`${address}\` of the ${kind} \`${top}\`${label ? ` "${label}"` : ''}`};
}

/**
 * The question about a hovered element: `display` is the learner's short question in the chat, `context` what goes
 * with it to the tutor (the diagram, the file, the element and the text it shows). Null for the diagram's chrome.
 */
export function structureAsk(n: Normalized, own: string, shows: readonly string[], place: StructurePlace): StructureAsk | null {
    const address = elementOf(own);
    const about = address ? describe(n, address) : null;
    if (!about) return null;
    const title = place.title ?? n.diagram?.title;
    const seen = [...new Set(shows.map(s => s.trim()).filter(Boolean))].slice(0, 24);
    const anim = place.animation;
    // An animation's elements are addressed by ids it made up to follow them as they move (`nums.v3`): named by what
    // they show instead.
    const top = address.split('.')[0]!;
    if (anim && address !== top && n.addresses.has(address) && seen.length) {
        const of = about.what.replace(/^the element `[^`]*` of /, '');
        about.what = `the element showing "${seen[0]!.slice(0, 60)}" of ${of}`;
        about.name = `"${seen[0]!.slice(0, 30)}" in ${about.name.replace(/^`[^`]*` in /, '')}`;
    }
    const context = (anim ? [
        `In the animation${title ? ` "${title}"` : ''} (${place.where}; an illustration on a small example, not the learner's code running), the learner points at ${about.what}.`,
        ...(anim.say ? [`Its step says: ${anim.say.slice(0, 300)}`] : []),
        ...(seen.length ? [`It shows: ${seen.join(' · ')}`] : []),
        ...(anim.brief ? ['', 'The whole animation, for you (the learner sees it on the card):', anim.brief, ''] : []),
        'Explain what it is and what is happening to it at this point of the animation, briefly, in terms of what is visible.',
    ] : [
        `In ${whereOf(place, title)}, the learner points at ${about.what}.`,
        ...(seen.length ? [`It shows: ${seen.join(' · ')}`] : []),
        'Explain what it stands for in the code and the part it plays in the algorithm, briefly, in terms of what is visible.',
        PRESENT_ON_DIAGRAM,
    ]).join('\n');
    const display = `What is ${about.name} in this ${noun(place)}?`;
    return {display, context, text: `${display}\n\n${context}`};
}

/** The question about a diagram's caption: what it says, asked about in terms of what the diagram draws. */
export function structureCaptionAsk(n: Normalized, caption: string, place: StructurePlace): StructureAsk | null {
    const said = caption.trim().slice(0, 400);
    if (!said) return null;
    const title = place.title ?? n.diagram?.title;
    const where = whereOf(place, title);
    const display = 'What does this caption mean?';
    const context = [`Under ${where}, the caption says: "${said}"`,
        'Explain what it means, briefly, pointing at the parts of the diagram it is about, in terms of what is visible.'].join('\n');
    return {display, context, text: `${display}\n\n${context}`};
}

/** Asked from the diagram itself: a walk-through, if the presenter is on, is about the diagram (present_walkthrough
 *  `structure` "only"), the view and the code coming in only where they help. */
const PRESENT_ON_DIAGRAM = 'If you answer with a walk-through, present it on the structure diagram itself (`structure`: "only").';

/** The diagram JSON a summary question carries, at most this long. */
const SUMMARY_DIAGRAM_CHARS = 12_000;

/**
 * The question about the whole diagram (the button on its title row): a summary of what it draws, from what shows
 * (`shows`: the visible text of every drawn part; Visual Cue's hidden parts are not in it) and its caption.
 */
export function structureSummaryAsk(n: Normalized, shows: readonly string[], caption: string, place: StructurePlace,
                                    opts: {whole?: boolean} = {}): StructureAsk | null {
    if (!n.diagram) return null;
    // All of it shows (no Visual Cue part hidden): the diagram itself goes behind the question, so the tutor talks about
    // exactly what is drawn (its shapes, values, arrows, pointers and ranges), not only the words seen on it.
    const json = opts.whole ? JSON.stringify(n.diagram).slice(0, SUMMARY_DIAGRAM_CHARS) : '';
    const title = place.title ?? n.diagram.title;
    const seen = [...new Set(shows.map(s => s.trim()).filter(Boolean))].slice(0, 80);
    const said = caption.trim().slice(0, 400);
    const where = whereOf(place, title);
    // Its title in the question the chat shows (and keeps): which one it was, among several.
    const named = title ? ` "${String(title).slice(0, 80)}"` : '';
    const display = `Summarize this ${noun(place)}${named}`;
    const context = [`The learner asks about ${where} as a whole.`,
        ...(seen.length ? [`It shows: ${seen.join(' · ')}`] : []),
        ...(said ? [`Its caption says: "${said}"`] : []),
        ...(json ? ['The diagram as drawn (its JSON: shapes with their values, links, pointers, ranges, highlights):', '```json', json, '```'] : []),
        'Summarize it as a whole, briefly: what it draws, how the parts relate (the arrows, pointers and ranges), and the idea of the algorithm it captures, in terms of what is visible.',
        ...(place.animation ? [] : [PRESENT_ON_DIAGRAM]),
    ].join('\n');
    return {display, context, text: `${display}\n\n${context}`};
}

/** One drawn diagram, as the chat's context sees it. */
export interface StructureSurface extends StructurePlace {
    /** On screen now: the chat is told the diagram itself only then. */
    visible: boolean;
    diagram: unknown;
    /** Others drawn with it, from the same step or file: sent as diagrams of their own. */
    more?: unknown[];
    /** Visual Cue: what is revealed so far and how much shows (`full` shows all). */
    revealed?: string[];
    mode?: string;
}

const surfaces = new Map<string, () => StructureSurface | null>();
/** A place that draws diagrams says, when asked, what it has and whether it is on screen. */
export function registerStructureSurface(name: string, get: () => StructureSurface | null): void { surfaces.set(name, get); }

/** The diagram the learner is looking at (else one drawn where they could open it), with where it is: what the chat
 *  keeps in the notebook. */
export function shownDiagram(): StructureSurface | null {
    let other: StructureSurface | null = null;
    for (const get of surfaces.values()) {
        let s: StructureSurface | null = null;
        try {s = get();} catch {s = null;}
        if (!s?.diagram) continue;
        if (s.visible) return s;
        other ??= s;
    }
    return other;
}

/** What the chat's context carries (`runtime.structure`): diagrams on screen in full; others only by where they are. */
export function structureContext(): {visible: StructureSurface[]; available: StructurePlace[]} | null {
    const visible: StructureSurface[] = [], available: StructurePlace[] = [];
    for (const get of surfaces.values()) {
        let s: StructureSurface | null = null;
        try {s = get();} catch {s = null;}
        if (!s) continue;
        const {more, ...one} = s;
        if (s.visible) visible.push(one, ...(more ?? []).map(d => ({where: s.where, path: s.path, title: String((d as {title?: unknown})?.title ?? ''), visible: true, diagram: d})));
        else available.push({where: s.where, path: s.path, ...(s.title ? {title: s.title} : {})});
    }
    return visible.length || available.length ? {visible, available} : null;
}
