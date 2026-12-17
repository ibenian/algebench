/**
 * Structure diagrams made on request (the `structure_diagram` expert): one static, cheat-sheet illustration of an
 * idea, drawn into the chat as a card. The card keeps it where the learner wants it: added to the Structure tab of the
 * open code file (code-panel.ts listens for ADD_DIAGRAM_EVENT), or to the notebook as a diagram cell. Nothing it
 * shows touches the lesson's own diagram.
 */
import {invokeExpert} from '/expert-client.js';
import {renderStructure} from './view.js';
import {enableStructureAsk} from './ask.js';
import {contributeToNotebook, NOTEBOOK_ICON} from '/notebook/contribute.js';
import {MORE_ICON} from '/icons.js';
import {identify, visualKeeper, withoutIdentity} from '/visual-identity.js';
import {illustrationStore, PINNED_ILLUSTRATIONS_EVENT, type IllustrationPlace, type PinnedIllustration} from './illustration-store.js';

export interface DiagramAsk {
    /** What the diagram should explain. */
    topic: string;
    /** Where it is shown: the lesson, the step. */
    context?: string;
    /** The code it is about: its lines are sent numbered, and the card can add it to that file's Structure tab. */
    code?: {path: string; lines: string[]} | null;
    /** The lesson's diagram of that code, for consistent names and shapes. */
    structure?: unknown;
    /** Kinds of diagram the expert chooses from (each with how it is drawn), when the topic leaves the kind open. */
    kinds?: {name: string; how: string}[];
}
export interface MadeDiagram { diagram: Record<string, unknown> & {id: string}; takeaway: string; problems: string[]; /** The kind chosen, when it was given kinds to choose from. */ kind?: string }

/** Adds a made diagram to a code file's Structure tab: `{path, diagram}`. */
export const ADD_DIAGRAM_EVENT = 'algebench:adddiagram';

/** Ask the expert for a diagram: the diagram, or why there is none. */
export async function requestDiagram(ask: DiagramAsk): Promise<MadeDiagram | {reason: string}> {
    const code = ask.code?.lines.length ? [ask.code.path, ...ask.code.lines.slice(0, 220).map((l, i) => `${i + 1}: ${l}`)].join('\n').slice(0, 15_000) : '';
    const keep = visualKeeper();
    try {
        const out = await invokeExpert('structure_diagram', {
            topic: ask.topic.slice(0, 2000), context: (ask.context ?? '').slice(0, 8000), ...(code ? {code} : {}),
            ...(ask.structure && typeof ask.structure === 'object' ? {structure: withoutIdentity(ask.structure)} : {}), ...(ask.kinds?.length ? {kinds: ask.kinds} : {}),
        }, {timeoutMs: 180_000}) as {result?: MadeDiagram; reason?: string};
        if (!out.result?.diagram) return {reason: out.reason ?? 'No diagram came back.'};
        if (out.result.problems?.length) console.info('[diagram] problems', out.result.problems);
        const diagram = identify('illustration', out.result.diagram);
        keep?.('illustration', diagram);
        return {...out.result, diagram};
    } catch (e) {
        return {reason: (e as Error).message};
    }
}

const button = (cls: string, html: string, title: string, f: () => void) => {
    const b = document.createElement('button');b.type = 'button';b.className = cls;b.innerHTML = html;b.title = title;b.setAttribute('aria-label', title);
    b.addEventListener('click', f);
    return b;
};

/**
 * The card: the diagram drawn (each part askable on hover, as in the Structure tab), and what keeps it: ＋ Structure
 * (with a code file to add it to) and 📓 Notebook. Each says it is done once used.
 */
export function diagramCard(made: MadeDiagram, opts: {path?: string} = {}): HTMLElement {
    const card = document.createElement('div');card.className = 'sv-diagram-card';
    const host = document.createElement('div');host.className = 'sv-diagram-host';
    const rendered = renderStructure(host, made.diagram);
    const title = String(made.diagram.title ?? 'Diagram');
    enableStructureAsk(host, () => ({rendered, place: {where: 'a diagram card in the chat', path: opts.path ?? '', title}}));
    const actions = document.createElement('div');actions.className = 'sv-diagram-actions';
    const done = (b: HTMLButtonElement, text: string) => { b.disabled = true;b.textContent = text; };
    if (opts.path) {
        const toStructure = button('sv-diagram-btn', '＋ Illustration tab', `Add it to the Illustration tab of ${opts.path}`, () => {
            window.dispatchEvent(new CustomEvent(ADD_DIAGRAM_EVENT, {detail: {path: opts.path, diagram: structuredClone(made.diagram)}}));
            done(toStructure, '✓ In the Illustration tab');
        });
        actions.append(toStructure);
    }
    const toNotebook = button('sv-diagram-btn', `${NOTEBOOK_ICON} Notebook`, 'Add it to your notebook', () => {
        contributeToNotebook({type: 'diagram', title, diagram: structuredClone(made.diagram), ...(opts.path ? {source: {code: {path: opts.path}}} : {})});
        done(toNotebook, '✓ In the notebook');
    });
    actions.append(toNotebook);
    card.append(host, actions);
    return card;
}

/**
 * ⋯ on the Illustration tab: the illustrations kept (pinned) for the open file, newest first. One brought back goes
 * onto the tab (`open`); Delete removes it for good. Hidden while none is kept.
 */
export function pinnedIllustrationsButton(at: () => IllustrationPlace | null, open: (rec: PinnedIllustration) => void): {el: HTMLElement; refresh(): void} {
    const wrap = document.createElement('span');wrap.className = 'sv-pinned';wrap.hidden = true;
    const btn = button('sv-anim-btn sv-pinned-btn', MORE_ICON, 'Kept illustrations for this file', () => {});
    btn.setAttribute('aria-haspopup', 'menu');btn.setAttribute('aria-expanded', 'false');
    const count = document.createElement('span');count.className = 'sv-pinned-count';btn.append(count);
    const menu = document.createElement('div');menu.className = 'sv-pinned-menu';menu.setAttribute('role', 'menu');menu.hidden = true;
    wrap.append(btn, menu);
    let recs: PinnedIllustration[] = [], seq = 0;
    const show = (on: boolean) => { menu.hidden = !on;btn.setAttribute('aria-expanded', String(on)); };
    function paint() {
        wrap.hidden = !recs.length;count.textContent = recs.length ? String(recs.length) : '';
        if (!recs.length) show(false);
        menu.replaceChildren(...recs.map(r => {
            const row = document.createElement('div');row.className = 'sv-pinned-row';
            const item = document.createElement('button');item.type = 'button';item.className = 'sv-pinned-item';item.setAttribute('role', 'menuitem');
            const name = document.createElement('span');name.textContent = r.title;
            const when = document.createElement('small');when.textContent = new Date(r.savedAt).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'});
            item.append(name, when);item.title = 'Bring it back onto the tab';
            item.addEventListener('click', e => { e.stopPropagation();show(false);open(r); });
            const del = document.createElement('button');del.type = 'button';del.className = 'sv-pinned-del';del.textContent = '×';
            del.title = 'Remove it from the kept (pinned) illustrations';del.setAttribute('aria-label', del.title);
            del.addEventListener('click', e => {
                e.stopPropagation();
                void illustrationStore.delete(r.id).then(() => window.dispatchEvent(new CustomEvent(PINNED_ILLUSTRATIONS_EVENT)));
            });
            row.append(item, del);
            return row;
        }));
    }
    function refresh() {
        const where = at(), mine = ++seq;
        if (!where) { recs = [];paint();return; }
        void illustrationStore.list(where).then(r => { if (mine === seq) { recs = r;paint(); } }, () => { if (mine === seq) { recs = [];paint(); } });
    }
    btn.addEventListener('click', e => { e.stopPropagation();refresh();show(menu.hidden !== false); });
    document.addEventListener('click', e => { if (!wrap.contains(e.target as Node)) show(false); });
    for (const ev of [PINNED_ILLUSTRATIONS_EVENT, 'algebench:lessonload']) window.addEventListener(ev, refresh);
    // After the caller has set itself up (`at` may read what it declares later).
    queueMicrotask(refresh);
    return {el: wrap, refresh};
}
