import { visualProgress } from '/live-voice/type-along.js';
import { stepsBrief, stepsCanDraw } from '/live-voice/code-steps.js';
import { filmBrief } from '/live-voice/film.js';
import type { PictureTarget } from '/live-voice/picture.js';

type Focus = Exclude<PictureTarget, 'notebook'>;
let last: Focus | undefined;
let change = 0;

export function chooseFocus(full: boolean, code: boolean, graph: boolean, split: boolean, touched?: Focus): Focus {
    if (full) return 'typealong';
    if (touched === 'viewport' && (!graph || split)) return 'viewport';
    if (code) return 'code';
    return graph ? 'graph' : 'viewport';
}

function visible(selector: string) {
    const el = document.querySelector<HTMLElement>(selector);
    return el?.checkVisibility({ checkVisibilityCSS: true }) ? el : null;
}

export function focusTarget(): Focus {
    if (typeof document === 'undefined') return 'viewport';
    if (visible('.code-practice.cp-focus') || (last === 'typealong' && visible('.code-practice.open'))) return 'typealong';
    return chooseFocus(false, !!visible('#scene-dock-panel.open #dock-tab-code.active'),
        !!visible('#graph-viewport'), !!document.getElementById('viewport')?.classList.contains('graph-docked'), last);
}

/** In split layouts, follow the last interaction, not a passive mouseover. */
export function trackFocus(): void {
    const touch = (event: Event) => {
        const el = event.target;
        if (!(el instanceof Element)) return;
        const area = el.closest('.code-practice') ? 'typealong'
            : el.closest('#dock-tab-code, [data-dock-tab="code"]') ? 'code'
            : el.closest('#graph-viewport, #dock-tab-graph, [data-dock-tab="graph"]') ? 'graph'
            : el.closest('#mathbox-wrapper, [data-dock-tab="scenes"]') ? 'viewport' : undefined;
        if (!area) return;
        if (event.type !== 'scroll' && event.type !== 'input') last = area;
        if (area !== 'viewport') change++;
    };
    for (const name of ['pointerdown', 'wheel', 'keydown', 'input', 'scroll']) {
        document.addEventListener(name, touch, { capture: true, passive: true });
    }
    for (const name of ['algebench:viewchange', 'algebench:codetabchange']) {
        window.addEventListener(name, () => { last = undefined; change++; });
    }
    window.addEventListener('algebench:selectionchange', () => { change++; });
}

/** The learner was taken back to the scene: that is what they are on now. */
export function focusScene(): void { last = 'viewport'; change++; }

export function focusKey(): string {
    const area = focusTarget();
    return area === 'viewport' ? area : area + ':' + change;
}

export function draftStatus(text: string, start: number, end: number) {
    const row = text.slice(0, start).split('\n');
    const lines = text.split('\n');
    const startOffset = Math.max(0, Math.min(start - 3000, text.length - 6000));
    const first = startOffset ? text.lastIndexOf('\n', startOffset - 1) + 1 : 0;
    const offset = start - first < 6000 ? first : startOffset;
    return { line: row.length, column: (row.at(-1)?.length ?? 0) + 1, lines: lines.length,
        selection: text.slice(start, end).slice(0, 400) || undefined,
        draft_from_line: text.slice(0, offset).split('\n').length, draft: text.slice(offset, offset + 6000), truncated: text.length > 6000 };
}

/** Read the visible exercise, never the underlying lesson's answer. */
export function focusStatus(ctx: AlgeBenchChatContext): Record<string, unknown> {
    const area = focusTarget();
    if (area === 'typealong') {
        const fullscreen = !!visible('.code-practice.cp-focus');
        const root = fullscreen ? '.code-practice.cp-focus' : '.code-practice.open';
        const text = (sel: string) => visible(root + ' ' + sel)?.innerText.trim() || undefined;
        const input = document.querySelector<HTMLTextAreaElement>(root + ' .cp-input');
        const readable = input && !input.closest('.cp-hunt-dark');
        const visibleDiagrams = visualProgress(ctx.runtime?.structure?.visible ?? []);
        const marked = (kind: string) => Array.from(document.querySelectorAll<HTMLElement>(root + ' .cp-mark.' + kind + ' .cp-n'),
            n => Number(n.textContent)).filter(Number.isFinite).slice(0, 50);
        const steps = stepsBrief(), film = filmBrief();
        return { focus: 'Type Along', fullscreen,
            your_hands: 'You can work in this editor with type_along. Explain with it, showing each thing as you tell it. ' + (stepsCanDraw()
                ? 'You can write notes and draw over the code without changing it: explain and give examples that way.'
                : 'Drawing over the code is off now (it needs focus mode, which you open with type_along, action open_focus, and Present on), so until then explain by selecting.') + ' Action main_screen leaves it for the lesson.', ...(steps ? { your_steps: steps } : {}), game_film: film ?? 'Not on now. Whether there is a recording of their typing here, and its review: game_film, action status.', task: text('.cp-target-choose > span'),
            progress: text('.cp-total'), summary: text('.cp-code-summary'),
            visual_cue: { visible: !!visible(root + ' .cp-visual'), diagrams: visibleDiagrams },
            ...(readable && !document.querySelector(root + '.cp-hunting') ? { partial_lines: marked('fuzzy'), unmatched_lines: marked('miss') } : {}),
            review: text('.cp-report')?.slice(-850), editor: readable ? draftStatus(input.value, input.selectionStart, input.selectionEnd) : 'hidden' };
    }
    if (area === 'code') {
        const code = ctx.runtime?.activeCode;
        return { focus: 'Code', read_only: 'The lesson\'s own code, to read and run: nobody can type in it, so nothing in it changes. The learner writes only in Type Along.', file: code?.path, section: code?.section?.title, running: code?.lines.slice(0, 6),
            selected_lines: Array.from(document.querySelectorAll<HTMLElement>('#dock-tab-code .code-line.selected'), e => e.dataset.line).slice(0, 30) };
    }
    if (area === 'graph') {
        const graph = ctx.runtime?.graphPanel;
        return { focus: 'Semantic graph', step: graph?.stepNumber, selected_node: graph?.selectedNode, zoom: graph?.zoom };
    }
    return { focus: 'Main viewport' };
}
