// ============================================================
// Finding a scene or a step by typing: with the pointer on the Scenes tab, a letter starts it. Scene titles, step titles
// and the function names on the steps' rows are searched; every scene with a hit opens and the letters found are
// coloured. ↑ ↓ go from hit to hit, Enter opens the one marked, Esc ends it and closes the scenes it had opened.
// ============================================================

/** Letter by letter as the search compares them (the same length as the text): no case, and `_` is a space. */
function fold(text: string): string {
    return text.replace(/[^]/g, c => c === '_' || /\s/.test(c) ? ' ' : c.toLowerCase().length === 1 ? c.toLowerCase() : c);
}

/** Where `query` starts in `text`; [] for an empty query. */
export function hitsIn(text: string, query: string): number[] {
    const t = fold(text), q = fold(query.trim()), out: number[] = [];
    if (q) for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + q.length)) out.push(at);
    return out;
}

/** The ranges of `el`'s text that match, across the elements a title is made of (glossary terms, formulas as drawn). */
function hitRanges(el: HTMLElement, query: string): Range[] {
    const nodes: {node: Text; from: number}[] = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = '';
    while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        if (node.parentElement?.closest('.katex-mathml')) continue;
        nodes.push({node, from: text.length});text += node.data;
    }
    const size = query.trim().length;
    const edge = (at: number, end: boolean) => nodes.filter(n => end ? n.from < at : n.from <= at).pop()!; // a hit lies in the text
    return hitsIn(text, query).map(at => {
        const range = document.createRange(), a = edge(at, false), b = edge(at + size, true);
        range.setStart(a.node, at - a.from);range.setEnd(b.node, at + size - b.from);
        return range;
    });
}

const HIGHLIGHT = 'scene-find';
let go: (scene: number, step: number) => void = () => {};
let input: HTMLInputElement | null = null, count: HTMLElement, tree: HTMLElement;
/** The rows found, in tree order, and the one marked. */
let found: HTMLElement[] = [], at = 0;
/** The scenes the search opened: closed again when they no longer match. */
const opened = new Set<HTMLElement>();

function mark(): void {
    tree.querySelectorAll('.tree-found').forEach(el => el.classList.remove('tree-found'));
    const row = found[at];
    count.textContent = input!.value.trim() ? found.length ? `${at + 1}/${found.length}` : 'none' : '';
    if (!row) return;
    row.classList.add('tree-found');
    const top = row.getBoundingClientRect().top - tree.getBoundingClientRect().top + tree.scrollTop;
    tree.scrollTo({top: Math.max(0, top - (tree.clientHeight - row.offsetHeight) / 2)});
}

function search(): void {
    const query = input!.value, ranges: Range[] = [];
    found = [];at = 0;
    for (const scene of tree.querySelectorAll<HTMLElement>('.tree-scene')) {
        const before = found.length;
        for (const row of scene.querySelectorAll<HTMLElement>('.tree-scene-header, .tree-step')) {
            const title = row.querySelector<HTMLElement>('.tree-scene-title, .tree-step-title'), fn = row.querySelector<HTMLElement>('.tree-step-fn');
            const inTitle = title ? hitRanges(title, query) : [], inName = fn ? hitRanges(fn, query) : [];
            // The pill itself too: the letters found may be in the part of the name that is cut.
            fn?.classList.toggle('hit', inName.length > 0);
            ranges.push(...inTitle, ...inName);
            if (inTitle.length || inName.length) found.push(row);
        }
        if (found.length > before) {
            if (!scene.classList.contains('expanded')) {scene.classList.add('expanded');opened.add(scene);}
        } else if (opened.delete(scene) && !scene.classList.contains('active')) scene.classList.remove('expanded');
    }
    if (typeof Highlight !== 'undefined') CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
    mark();
}

function end(): void {
    if (!input) return;
    input.value = '';
    search();
    input.blur();
}

function onKey(e: KeyboardEvent): void {
    const panel = input!.closest<HTMLElement>('.dock-tab-content')!; // static markup (index.html)
    const typing = e.target === input;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!typing) {
        const target = e.target as HTMLElement;
        if (!panel.matches(':hover') || !panel.offsetParent || target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
        if (e.key === 'Escape' && input!.value) {e.preventDefault();e.stopPropagation();end();return;}
        if (e.key.length !== 1 || e.key === ' ') return;
        // The letter goes into the field, focused before it is typed, and is not one of the app's shortcuts.
        input!.focus();
        e.stopPropagation();
        return;
    }
    const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, row = found[at];
    if (by) {
        if (found.length) {at = (at + by + found.length) % found.length;mark();}
    } else if (e.key === 'Enter') {
        if (!row) return;
        const scene = row.closest<HTMLElement>('.tree-scene')!; // every row is in one
        opened.delete(scene);
        end();
        go(Number(scene.dataset.sceneIdx), Number(row.dataset.stepIdx ?? -1));
    } else if (e.key === 'Escape') end();
    else return;
    e.preventDefault();e.stopPropagation();
}

/** The scene tree was built again: a search starts afresh. `navigate` goes to a step, or to a scene (step -1). */
export function resetSceneSearch(navigate: (scene: number, step: number) => void): void {
    go = navigate;
    if (!input) {
        const field = document.querySelector<HTMLInputElement>('#scene-find input');
        if (!field) return;
        input = field;
        count = document.querySelector<HTMLElement>('#scene-find-count')!; // beside it (index.html)
        tree = document.getElementById('scene-tree')!;
        input.addEventListener('input', search);
        document.addEventListener('keydown', onKey, true);
    }
    opened.clear();
    if (input.value) end();
}
