// Algorithm Recipes (docs/structure-diagrams.md): a code file's procedure as a short, ordered cheat sheet (the file's
// `recipe`, a structure diagram drawn first on the Illustration tab). A recipe says what to do, not what happens on an
// example: no inputs, no values, no trace. Steps run top to bottom; a framed group (↻) repeats; a branch splits in two;
// a file with several functions has one framed part per function.

type Json = Record<string, unknown>;

/** A step: what to do, and the formula worth remembering. `key` marks the step the code turns on; `trap` the usual
 *  mistake (a pitfall's wrong line, or what not to do). */
export interface Do { do: string; how?: string; key?: boolean; trap?: boolean }
/** Steps repeated while the condition holds. */
export interface Loop { loop: string; steps: Step[] }
/** A test, then one of two steps. */
export interface Branch { test: string; yes: Do; no: Do }
/** One function, its steps framed under its name: a file's functions, or a helper drawn where the flow calls it. */
export interface Part { fn: string; steps: Step[] }
export type Step = Do | Loop | Branch | Part;

/** Draws a recipe: steps down a column joined by arrows (or a column of parts, one per function), each ending on its
 *  return, with the mnemonic as the caption. */
/** The flow runs down: out of a step's bottom, into the next one's top (a branch's two arrows excepted). */
const DOWN = { fromSide: 'bottom', toSide: 'top' };

export function recipe(title: string, steps: Step[], mnemonic: string): Json {
    let n = 0;
    const links: Json[] = [];
    const box = (s: Do): Json => ({ kind: 'box', id: `s${n++}`, title: s.do, ...(s.how ? { text: s.how } : {}), shape: 'rect',
        ...(s.trap ? { tone: 'bad' } : s.key ? { tone: 'accent' } : /^Return\b/.test(s.do) ? { tone: 'good' } : {}) });
    // Each drawn step gives the shape ids an arrow enters it by and leaves it from.
    const draw = (s: Step): { item: Json; enter: string[]; leave: string[] } => {
        if ('loop' in s || 'fn' in s) {
            // Arrows go into and out of the frame itself, not the boxes inside it: straight down through its top and bottom
            // edges, clear of its title.
            const id = `${'loop' in s ? 'loop' : 'part'}${n++}`, inner = chain(s.steps);
            // A branch with a step after it: its two arrows merge into that step, and need room to turn in.
            const merges = s.steps.some((t, i) => 'test' in t && i < s.steps.length - 1);
            return { item: { kind: 'group', id, layout: 'column', gap: merges ? 'md' : 'sm', align: 'center', frame: true,
                title: 'loop' in s ? `↻ ${s.loop}` : s.fn, items: inner.items }, enter: [id], leave: [id] };
        }
        if ('test' in s) {
            const id = `s${n++}`, yes = box(s.yes), no = box(s.no);
            // Out to either side, down onto each: the router's own way, as the two sit just under the test.
            links.push({ from: id, to: yes.id, label: 'yes' }, { from: id, to: no.id, label: 'no' });
            return { item: { kind: 'group', id: `branch${n++}`, layout: 'column', gap: 'sm', align: 'center', items: [
                { kind: 'box', id, title: s.test, shape: 'pill', tone: 'warn' },
                { kind: 'group', id: `split${n++}`, layout: 'row', gap: 'lg', items: [yes, no] }] },
                enter: [id], leave: [yes.id as string, no.id as string] };
        }
        const b = box(s);
        return { item: b, enter: [b.id as string], leave: [b.id as string] };
    };
    const chain = (list: Step[]) => {
        const drawn = list.map(draw);
        drawn.slice(1).forEach((d, k) => links.push({ from: drawn[k]!.leave, to: d.enter, ...DOWN }));
        return { items: drawn.map(d => d.item), enter: drawn[0]!.enter, leave: drawn.at(-1)!.leave };
    };
    // A file of several functions: its parts stand apart, unjoined; otherwise one flow.
    const items = steps.every(s => 'fn' in s) ? steps.map(s => draw(s).item) : chain(steps).items;
    return { title, layout: 'column', gap: 'md', align: 'center', items, links, caption: mnemonic };
}
