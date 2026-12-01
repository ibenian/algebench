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

export interface DiagramAsk {
    /** What the diagram should explain. */
    topic: string;
    /** Where it is shown: the lesson, the step. */
    context?: string;
    /** The code it is about: its lines are sent numbered, and the card can add it to that file's Structure tab. */
    code?: {path: string; lines: string[]} | null;
    /** The lesson's diagram of that code, for consistent names and shapes. */
    structure?: unknown;
}
export interface MadeDiagram { diagram: Record<string, unknown>; takeaway: string; problems: string[] }

/** Adds a made diagram to a code file's Structure tab: `{path, diagram}`. */
export const ADD_DIAGRAM_EVENT = 'algebench:adddiagram';

/** Ask the expert for a diagram: the diagram, or why there is none. */
export async function requestDiagram(ask: DiagramAsk): Promise<MadeDiagram | {reason: string}> {
    const code = ask.code?.lines.length ? [ask.code.path, ...ask.code.lines.slice(0, 220).map((l, i) => `${i + 1}: ${l}`)].join('\n').slice(0, 15_000) : '';
    try {
        const out = await invokeExpert('structure_diagram', {
            topic: ask.topic.slice(0, 2000), context: (ask.context ?? '').slice(0, 8000), ...(code ? {code} : {}),
            ...(ask.structure && typeof ask.structure === 'object' ? {structure: ask.structure} : {}),
        }, {timeoutMs: 180_000}) as {result?: MadeDiagram; reason?: string};
        if (!out.result?.diagram) return {reason: out.reason ?? 'No diagram came back.'};
        if (out.result.problems?.length) console.info('[diagram] problems', out.result.problems);
        return out.result;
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
