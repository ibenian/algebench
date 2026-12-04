/**
 * Structural diagrams, scoped to one function: a file's diagram may draw several functions (`two_sum` and
 * `subarray_sum` side by side), each part naming the one it draws (`function` on a shape or a group). Type along's
 * Visual Cue draws only the parts for the function being typed, and those that name none. The Code panel's
 * Structure tab draws them all.
 *
 * Works on the authored JSON, before it is normalized: what goes with a part left out (its links, pointers, ranges,
 * highlights and `given` entries) goes with it, so the scoped diagram is whole and sound.
 */
type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Whether any part of the diagram names the function it draws. */
export function scoped(raw: unknown): boolean {
    const any = (items: unknown): boolean => Array.isArray(items) && items.some(i => isObj(i) && (typeof i.function === 'string' || any(i.items)));
    return isObj(raw) && any(raw.items);
}

/** `raw` with only the parts for function `fn` and those that name none; `raw` itself when no part names one. */
export function scopeDiagram(raw: unknown, fn: string | null | undefined): unknown {
    if (!isObj(raw) || !scoped(raw)) return raw;
    const gone = new Set<string>();
    /** The ids of a part and of the shapes inside it, all left out with it. */
    const drop = (item: Raw) => {
        if (typeof item.id === 'string') gone.add(item.id);
        if (Array.isArray(item.items)) for (const k of item.items) if (isObj(k)) drop(k);
    };
    const keep = (items: unknown): unknown[] => !Array.isArray(items) ? [] : items.flatMap(i => {
        if (!isObj(i)) return [i];
        if (typeof i.function === 'string' && i.function !== fn) {drop(i); return [];}
        return [Array.isArray(i.items) && i.kind === 'group' ? {...i, items: keep(i.items)} : i];
    });
    const items = keep(raw.items);
    // An address names its shape first (`nums.0`): one in a part left out goes too.
    const lost = (a: unknown) => typeof a === 'string' && gone.has(a.split('.')[0]!);
    const ends = (v: unknown) => (Array.isArray(v) ? v : [v]).some(lost);
    const list = (k: string, test: (o: Raw) => boolean) => Array.isArray(raw[k]) ? {[k]: (raw[k] as unknown[]).filter(o => !isObj(o) || !test(o))} : {};
    const out: Raw = {
        ...raw, items,
        ...list('links', o => ends(o.from) || ends(o.to)),
        ...list('pointers', o => lost(o.to)),
        ...list('ranges', o => lost(o.from) || lost(o.to)),
        ...(Array.isArray(raw.highlights) ? {highlights: (raw.highlights as unknown[]).flatMap(o => {
            if (!isObj(o)) return [o];
            const t = (Array.isArray(o.targets) ? o.targets : [o.targets ?? o.target]).filter(x => !lost(x));
            return t.length ? [{...o, targets: t}] : [];
        })} : {}),
        ...(Array.isArray(raw.given) ? {given: (raw.given as unknown[]).filter(g => !lost(g))} : {}),
    };
    // A caption speaks of the whole: with parts left out it may not hold.
    delete out.caption;
    // So may the title (`dfs_order: …` over a file that also has all_paths): the function's own part titles the
    // scoped diagram, when it has one.
    const own = (list: unknown[]): string | undefined => {
        for (const i of list) {
            if (!isObj(i)) continue;
            if (i.function === fn && typeof i.title === 'string' && i.title) return i.title;
            const inner = Array.isArray(i.items) ? own(i.items) : undefined;
            if (inner) return inner;
        }
        return undefined;
    };
    const title = own(items);
    if (title) out.title = title;
    return out;
}
