/**
 * Alternatives: two solutions to the same problem side by side, picked from the lesson's alternatives group for the code
 * in hand (`codeFiles[].alternatives`, known at once, no search), the learner's own code among them. It draws in Compare's split view (code-compare.ts)
 * with its own kind, and has its own picker bar, its own wire shape and its own expert: comparing alternatives is not
 * checking the learner's code against the original, and the two are kept apart so each can grow on its own.
 */
import { createCompareView } from '/code-compare.js';
import type { CompareKind, CompareMatch, CompareResult, CompareStep } from '/code-compare.js';
import type { CanvasHand } from '/code-canvas.js';
import { isPseudoPath, pseudoPair } from '/code-panel-model.js';
import { mapRegion, sectionMap } from '/code-sections.js';
import type { CodeMark } from '/code-canvas-core.js';
import type { CodeFile } from '/types/lesson.js';

/** One piece of code that can go on either side: `name` is how the talk and the parts name it, `label` its approach. */
export interface AltSource { id: string; name: string; label: string; code: string; approach?: string; when?: string;
    /** On pseudocode: its program, what it is judged by while its pseudocode isn't written. */
    program?: string }
/** The lesson's group for the code in hand: the problem they all solve, what to bring out, this member and the rest. */
export interface AltGroup { title: string; prompt: string; here: AltSource; others: AltSource[] }

interface AltMatch { left_from: number; left_to: number; right_from: number; right_to: number; verdict: string; comment: string }
interface AltStep { say: string; point?: {side: string; line: number; text: string}; draw?: CodeMark[]; draw_left?: CodeMark[] }
/** What code_alternatives answers a comparison or a question with. */
export interface AltResult { summary: string; matches: AltMatch[]; steps: AltStep[]; takeaways: string[]; closing: string }

const DEF = /^(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)/;

/** The top-level functions of a source: each from its header to the last code line before the next top-level line. */
export function topLevelFunctions(source: string): {name: string; from: number; to: number}[] {
    const lines = source.split('\n'), out: {name: string; from: number; to: number}[] = [];
    let open: {name: string; from: number; to: number} | null = null;
    lines.forEach((text, k) => {
        if (!text.trim() || /^\s/.test(text) || /^[@#)\]}]/.test(text)) { if (open && text.trim()) open.to = k + 1;return; }
        if (open) out.push(open);
        const def = DEF.exec(text);
        open = def ? {name: def[1]!, from: k + 1, to: k + 1} : null;
    });
    if (open) out.push(open);
    return out;
}

/** One member of a group as Allow alternatives uses it: its file, its program (with its helpers), and its pseudocode when there is one. */
export interface AltReference { id: string; name: string; label: string; approach?: string; when?: string; file: CodeFile; program: string; pseudocode: string | null }

/** Every group with its members found in the lesson's code: a group is declared once, on any file. */
function resolvedGroups(files: readonly CodeFile[]) {
    const byId = new Map(files.map(f => [f.id, f]));
    return files.flatMap(declaring => (declaring.alternatives ?? []).map(group => ({group, members: group.members.flatMap(m => {
        const file = byId.get(m.file ?? declaring.id), fn = file && topLevelFunctions(file.source).find(f => f.name === m.function);
        return file && fn ? [{m, file, fn, id: `alt:${file.id}:${m.function}`}] : [];
    })})));
}
const linesOf = (file: CodeFile, at: {from: number; to: number}) => file.source.split('\n').slice(at.from - 1, at.to).join('\n').replace(/\s+$/, '');

/**
 * A function's lines in its file's pseudocode: by the sections both share, else under its own heading (`Function
 * Find-Order(…)` for `find_order`), else the whole of it (one function, or nothing to tell them apart by).
 */
export function pseudocodeRegion(code: CodeFile, pseudo: CodeFile, fn: {name: string; from: number; to: number}): {from: number; to: number} {
    const lines = pseudo.source.split('\n'), whole = {from: 1, to: lines.length};
    if (topLevelFunctions(code.source).length < 2) return whole;
    const region = mapRegion(sectionMap(code, pseudo), fn);
    if (region) return {from: region.from, to: region.to};
    const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const heads = lines.flatMap((text, k) => { const m = /^(?:procedure|function|algorithm)\s+([\w-]+)/i.exec(text);return m ? [{line: k + 1, name: plain(m[1]!)}] : []; });
    const at = heads.findIndex(h => h.name === plain(fn.name));
    return at < 0 ? whole : {from: heads[at]!.line, to: (heads[at + 1]?.line ?? lines.length + 1) - 1};
}

/**
 * Allow alternatives: the group of the PSEUDOCODE in hand, found through the code it is paired with, from whichever
 * member it is. `here` is that member; `others` the rest, each with its pseudocode, or null where none is written yet.
 */
export function pseudocodeAlternatives(files: readonly CodeFile[], at: {file: CodeFile; from: number; to: number}): {title: string; prompt: string; here: AltReference; others: AltReference[]} | null {
    const code = isPseudoPath(at.file.path) ? pseudoPair(at.file, files) : null;
    if (!code) return null;
    for (const {group, members} of resolvedGroups(files)) {
        const here = members.find(x => {
            if (x.file.id !== code.id) return false;
            const r = pseudocodeRegion(code, at.file, x.fn);
            return r.from <= at.to && r.to >= at.from;
        });
        if (!here || members.length < 2) continue;
        const reference = ({m, file, fn, id}: typeof here): AltReference => {
            const pseudo = pseudoPair(file, files);
            return {id, name: m.function, label: m.label, file, program: withHelpers(file, fn).code, pseudocode: pseudo ? linesOf(pseudo, pseudocodeRegion(file, pseudo, fn)) : null,
                ...(m.approach ? {approach: m.approach} : {}), ...(m.when ? {when: m.when} : {})};
        };
        return {title: group.title, prompt: group.prompt ?? '', here: reference(here), others: members.filter(x => x !== here).map(reference)};
    }
    return null;
}

/**
 * Allow alternatives on PSEUDOCODE: that group, unless what is typed holds more than one of its solutions (a file with
 * two of them, typed whole): no single other one could stand in for all of it.
 */
export function wholePseudocodeAlternatives(files: readonly CodeFile[], at: {file: CodeFile; from: number; to: number}): ReturnType<typeof pseudocodeAlternatives> {
    const group = pseudocodeAlternatives(files, at);
    if (!group) return null;
    const {file} = group.here, fns = topLevelFunctions(file.source);
    const another = group.others.some(o => {
        const fn = o.file.id === file.id && fns.find(f => f.name === o.name);
        if (!fn) return false;
        const r = pseudocodeRegion(file, at.file, fn);
        return r.from <= at.to && r.to >= at.from;
    });
    return another ? null : group;
}

/**
 * The parts of a code's pseudocode that can be typed (all of it, and each function's), in two texts of it: where each
 * was in `was` and is in `now`. What was typed of one belongs to the other once it is regenerated.
 */
export function pseudocodeParts(code: CodeFile, was: CodeFile, now: CodeFile): {was: {from: number; to: number}; now: {from: number; to: number}}[] {
    const whole = (f: CodeFile) => ({from: 1, to: f.source.split('\n').length}), parts = [{was: whole(was), now: whole(now)}];
    for (const fn of topLevelFunctions(code.source)) {
        const a = mapRegion(sectionMap(code, was), fn), b = mapRegion(sectionMap(code, now), fn);
        parts.push(a && b ? {was: {from: a.from, to: a.to}, now: {from: b.from, to: b.to}} : {was: pseudocodeRegion(code, was, fn), now: pseudocodeRegion(code, now, fn)});
    }
    return parts.filter((p, k) => parts.findIndex(q => q.was.from === p.was.from && q.was.to === p.was.to) === k);
}

/** That group as the side-by-side view takes it: the pseudocode is each member's code, empty while it is not written.
 *  `whole`: as Allow alternatives takes it. */
export function pseudocodeGroup(files: readonly CodeFile[], at: {file: CodeFile; from: number; to: number}, whole = false): AltGroup | null {
    const group = (whole ? wholePseudocodeAlternatives : pseudocodeAlternatives)(files, at);
    if (!group) return null;
    const source = ({id, name, label, approach, when, program, pseudocode}: AltReference): AltSource =>
        ({id, name, label, program, code: pseudocode ?? '', ...(approach ? {approach} : {}), ...(when ? {when} : {})});
    return {title: group.title, prompt: group.prompt, here: source(group.here), others: group.others.map(source)};
}

/**
 * The alternatives group the code in hand belongs to: a group (declared on any file) with a member whose function, in
 * `at`'s file, overlaps its lines. Members whose function can't be found are left out; null when nothing is left to compare.
 */
export function blockAlternatives(files: CodeFile[], at: {file: string; from: number; to: number}): AltGroup | null {
    for (const {group, members} of resolvedGroups(files)) {
        const here = members.find(x => x.file.id === at.file && x.fn.from <= at.to && x.fn.to >= at.from);
        if (!here || members.length < 2) continue;
        const source = ({m, file, fn, id}: typeof here): AltSource => ({id, name: m.function, label: m.label, code: linesOf(file, fn),
            ...(m.approach ? {approach: m.approach} : {}), ...(m.when ? {when: m.when} : {})});
        return {title: group.title, prompt: group.prompt ?? '', here: source(here), others: members.filter(x => x !== here).map(source)};
    }
    return null;
}

/**
 * A function with the top-level ones its file defines for it (a `Node` class, a helper it calls, and theirs), in the
 * file's order: what it takes to write that solution.
 */
function withHelpers(file: CodeFile, fn: {name: string; from: number; to: number}): {names: Set<string>; code: string} {
    const all = topLevelFunctions(file.source), names = new Set([fn.name]);
    for (const name of names) {   // grows while it is walked: a helper's own helpers follow
        const text = linesOf(file, all.find(f => f.name === name)!);
        for (const f of all) if (new RegExp(`\\b${f.name}\\b`).test(text)) names.add(f.name);
    }
    return {names, code: all.filter(f => names.has(f.name)).map(f => linesOf(file, f)).join('\n\n\n')};
}

/**
 * Allow alternatives on CODE: the group of the code in hand, each member with the helpers it needs. Only when what is
 * typed is one whole solution, its member's function and at most that function's helpers: a method, or a file with other
 * functions too, has no other solution that could stand in for all of it.
 */
export function codeAlternatives(files: CodeFile[], at: {file: string; from: number; to: number}): AltGroup | null {
    const group = blockAlternatives(files, at), file = files.find(f => f.id === at.file);
    if (!group || !file) return null;
    const typed = topLevelFunctions(file.source).filter(f => f.from <= at.to && f.to >= at.from);
    const mine = typed.find(f => f.name === group.here.name);
    if (!mine || mine.from < at.from || mine.to > at.to) return null;
    const needed = withHelpers(file, mine).names;
    if (typed.some(f => !needed.has(f.name))) return null;
    const whole = (s: AltSource): AltSource => {
        const own = files.find(f => s.id === `alt:${f.id}:${s.name}`)!;
        return {...s, code: withHelpers(own, topLevelFunctions(own.source).find(f => f.name === s.name)!).code};
    };
    return {...group, here: whole(group.here), others: group.others.map(whole)};
}

/** What the comparer is told of the two from the lesson: the problem, what to bring out, and each side's approach. */
export function alternativesFocus(group: AltGroup, left: AltSource, right: AltSource): string {
    const side = (where: string, s: AltSource) => [`${where}, ${s.name}: ${s.label}.`, s.approach, s.when ? `When to choose it: ${s.when}` : ''].filter(Boolean).join(' ');
    return [`The problem both solve: ${group.title}.`, group.prompt, side('Left', left), side('Right', right)].filter(Boolean).join('\n').slice(0, 2000);
}

const TONES: Record<string, string> = {same: 'exact', equivalent: 'equivalent', different: 'alternate', only_left: 'missing', only_right: 'extra'};

/** The expert's answer in the split view's terms: its left is the view's "original", its right the view's "yours". */
export function toView(r: AltResult): CompareResult {
    return {summary: r.summary, same_behaviour: false, debrief: r.takeaways ?? [], closing: r.closing, steps: (r.steps ?? []).map(viewStep),
        matches: (r.matches ?? []).map(m => ({original_from: m.left_from, original_to: m.left_to, yours_from: m.right_from, yours_to: m.right_to, verdict: m.verdict, comment: m.comment}))};
}
function viewStep(s: AltStep): CompareStep {
    return {say: s.say, draw: s.draw ?? [], draw_original: s.draw_left ?? [],
        ...(s.point ? {point: {side: s.point.side === 'left' ? 'original' : 'yours', line: s.point.line, text: s.point.text}} : {})};
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);e.className = cls;return e;
}

/**
 * The picker bar over the split view: the left side (what to compare against) and the right (by default the code in
 * hand), with a swap between them. A change of either side is a new comparison (`choose`). The caller places `root`.
 */
export function createAlternativesView(o: {charWidth: () => number; hand: CanvasHand; ask: (m: CompareMatch, ownWords: boolean) => void; choose: () => void; explain: (side: AltSource, other: AltSource) => void;
    /** The two sides were set or changed: for the caller's own action on the pair (an authored derivation between them). */
    picked?: (left: AltSource | null, right: AltSource | null) => void}) {
    const root = el('div', 'cp-alt');
    const bar = el('div', 'cp-alt-bar');
    const pick = (side: string) => { const s = el('select', 'cp-alt-pick');s.setAttribute('aria-label', `${side} side`);s.addEventListener('change', () => { paintAbout();o.choose(); });return s; };
    const leftPick = pick('Left'), rightPick = pick('Right');
    const swap = el('button', 'cp-alt-swap');swap.type = 'button';swap.textContent = '⇄';swap.title = 'Swap the sides';swap.setAttribute('aria-label', swap.title);
    swap.addEventListener('click', () => { const l = leftPick.value;leftPick.value = rightPick.value;rightPick.value = l;paintAbout();o.choose(); });
    const status = el('span', 'cp-alt-status');status.setAttribute('role', 'status');
    // The caller's action on the pair on screen (a derivation joining them), after the pickers.
    const action = el('span', 'cp-alt-action');
    bar.append(leftPick, swap, rightPick, action, status);
    // What the lesson says of each side, shown at once, before any comparison comes back: its approach and when to choose
    // it (`info`), and the problem both solve (`heading`). The caller places both, the heading on the panel's title bar,
    // whose click folds `info` away (`setInfoOpen`); folded or not is remembered.
    const info = el('div', 'cp-alt-info');
    const INFO_KEY = 'algebench-alt-info-open';
    let infoOpen = true;
    try { infoOpen = localStorage.getItem(INFO_KEY) !== '0'; } catch { /* storage off: open */ }
    info.hidden = !infoOpen;
    const title = el('span', 'cp-alt-heading');
    const about = el('div', 'cp-alt-about');
    info.append(about);
    const scroll = el('div', 'cp-compare cp-alt-view');
    root.append(bar, scroll);
    let sources: AltSource[] = [];
    const chosen = (s: HTMLSelectElement) => sources.find(x => x.id === s.value) ?? null;
    let names: [string, string] = ['left', 'right'];
    const kind: CompareKind = {
        titles: () => names,
        sides: () => names,
        label: verdict => ({same: 'same', equivalent: 'equivalent', different: 'different approach', only_left: `only in ${names[0]}`, only_right: `only in ${names[1]}`} as Record<string, string>)[verdict] ?? verdict,
        tone: verdict => TONES[verdict] ?? 'alternate',
        gap: m => m.verdict === 'only_left' ? `not in ${names[1]}` : null,
        askTitle: () => 'Explain this part',
    };
    const view = createCompareView({host: scroll, charWidth: o.charWidth, hand: o.hand, ask: o.ask, kind});
    function card(source: AltSource | null, other: AltSource | null) {
        const c = el('div', 'cp-alt-card');
        if (!source) return c;
        const head = el('div', 'cp-alt-card-head');
        const name = el('code', 'cp-alt-card-name');name.textContent = source.name;
        const label = el('span', 'cp-alt-card-label');label.textContent = source.label;
        head.append(name, label);c.append(head);
        if (source.id === 'scene') { const tag = el('span', 'cp-alt-card-tag');tag.textContent = 'this scene';head.append(tag); }
        // Ask about this approach: how it works, and when to choose it over the other side.
        if (other) {
            const ai = el('button', 'cp-alt-card-ask');ai.type = 'button';ai.textContent = '✦';
            ai.title = `Explain ${source.name}: how it works, and when to choose it over ${other.name}`;ai.setAttribute('aria-label', ai.title);
            ai.addEventListener('click', () => o.explain(source, other));
            head.append(ai);
        }
        if (source.approach) c.append(Object.assign(el('div', 'cp-alt-card-approach'), {textContent: source.approach}));
        if (source.when) {
            const when = el('div', 'cp-alt-card-when'), key = el('span', 'cp-alt-card-key');key.textContent = 'When: ';
            when.append(key, document.createTextNode(source.when));c.append(when);
        }
        return c;
    }
    function paintAbout() { const l = chosen(leftPick), r = chosen(rightPick);about.replaceChildren(card(l, r), card(r, l));o.picked?.(l, r); }
    return {
        root, info, heading: title, view, scroll, kind,
        infoOpen: () => infoOpen,
        setInfoOpen(on: boolean) {
            infoOpen = on;info.hidden = !on;
            try { localStorage.setItem(INFO_KEY, on ? '1' : '0'); } catch { /* not kept */ }
        },
        /** The sources to choose from, and which goes on each side. */
        setSources(heading: string, list: AltSource[], left: string, right: string) {
            sources = list;title.textContent = heading;
            for (const s of [leftPick, rightPick]) s.replaceChildren(...list.map(x => {
                const opt = el('option', '');opt.value = x.id;opt.textContent = `${x.id === 'scene' ? 'This scene: ' : ''}${x.name} — ${x.label}`;
                if (x.approach) opt.title = x.approach;
                return opt;
            }));
            leftPick.value = left;rightPick.value = right;
            paintAbout();
        },
        /** What is on each side now (null when the list is empty). */
        picked(): {left: AltSource; right: AltSource} | null {
            const left = chosen(leftPick), right = chosen(rightPick);
            return left && right ? {left, right} : null;
        },
        /** The sides as the comparison on screen names them, set as it is shown. */
        name(left: AltSource, right: AltSource) { names = [left.name, right.name]; },
        sideName: (side: string) => side === 'original' ? names[0] : names[1],
        setBusy(on: boolean) { leftPick.disabled = rightPick.disabled = swap.disabled = on; },
        /** The caller's action on the pair on screen, or none. */
        setAction(node: HTMLElement | null) { action.replaceChildren(...(node ? [node] : [])); },
        setStatus(text: string) { status.textContent = text; },
        clear() { view.clear();status.textContent = '';title.textContent = '';about.replaceChildren();action.replaceChildren(); },
    };
}
