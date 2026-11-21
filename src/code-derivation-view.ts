/**
 * The Derivations section in Type along: its menu (intents that leave the code in hand, then the authored targets
 * under one), and the derivation opened from it — what it does, its steps in order, the leaps marked. A leap's insight
 * stays folded until the learner asks for it, so they get the chance to see it first. Guiding is the chat tutor's
 * (Guide me, Ask): this panel only shows the structure and keeps the open derivation and step in the shared store
 * (code-derivations.ts), which the chat context carries. The caller places `root`.
 */
import { activeDerivation, groupByIntent, intentInfo, leapCount, setActiveDerivation } from '/code-derivations.js';
import type { CodeDerivation, IntentGroup } from '/code-derivations.js';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);e.className = cls;if (text !== undefined) e.textContent = text;return e;
}
function button(cls: string, text: string, title: string, onClick: (e: MouseEvent) => void) {
    const b = el('button', cls, text);b.type = 'button';b.title = title;b.addEventListener('click', onClick);return b;
}

export interface DerivationViewHooks {
    /** The two ends, by name, for "fib → fib_memo". */
    names(d: CodeDerivation): [string, string];
    /** Ask the chat tutor (the event carries ⌘-click, to edit the question first). */
    ask(prompt: string, e: MouseEvent): void;
    guidePrompt(d: CodeDerivation): string;
    stepPrompt(d: CodeDerivation, stepId: string): string;
    /** The assistant codes it in Type along: the source in the editor, each step's change typed as it is explained. */
    codeIt?(d: CodeDerivation): void;
    /** The learner codes it in Type along: the same start, the keyboard theirs, help along the derivation's steps. */
    letMeCode?(d: CodeDerivation): void;
    /** Set the two ends side by side (Alternatives' split); absent when that can't be done here. */
    sideBySide?(d: CodeDerivation): void;
    /** Concept labels for the derivation's Knowledge Graph refs. */
    conceptLabel(id: string): string;
    /** The panel closed (by its ✕). */
    closed?(): void;
    /** Type along's own section header pieces, so this section looks and folds like Your code and Coach review. */
    section: {icon: string; foldButton(): HTMLButtonElement; paintFold(b: HTMLButtonElement, folded: boolean, title: string): void};
}

export function createDerivationView(hooks: DerivationViewHooks) {
    // A Type along section like Your code and Coach review: a header that folds it, and a body that scrolls.
    const root = el('div', 'cp-deriv');root.hidden = true;root.setAttribute('role', 'region');root.setAttribute('aria-label', 'Derivations');
    const head = el('div', 'side-section-head side-section-foldable cp-deriv-head');
    head.insertAdjacentHTML('beforeend', hooks.section.icon);
    const back = button('side-head-btn cp-deriv-back', '‹', 'Back', () => goBack?.());
    const headTitle = el('span', 'side-section-title', 'Derivations');
    const summary = el('span', 'cp-deriv-summary');
    const fold = hooks.section.foldButton();fold.addEventListener('click', e => { e.stopPropagation();setFolded(!folded); });
    const shut = button('side-head-btn cp-deriv-close', '✕', 'Close', e => { e.stopPropagation();close();hooks.closed?.(); });
    head.append(back, headTitle, summary, fold, shut);
    head.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) setFolded(!folded); });
    const body = el('div', 'cp-deriv-body');
    root.append(head, body);
    let offered: CodeDerivation[] = [], fromName = '', goBack: (() => void) | undefined;

    /** What the body shows now, named on the header beside the section's title. */
    let shownTitle = '';
    function show(title: string, content: HTMLElement, backTo?: () => void) {
        shownTitle = title;summary.textContent = title;goBack = backTo;back.hidden = !backTo;
        body.replaceChildren(content);body.scrollTop = 0;root.hidden = false;paintFold();
    }

    /** The intents with a derivation leaving the code in hand. */
    function showIntents() {
        setActiveDerivation(null);
        const groups = groupByIntent(offered);
        const list = el('div', 'cp-deriv-intents');
        for (const g of groups) {
            const b = button('cp-deriv-intent', '', g.blurb || g.label, () => showTargets(g));
            b.append(el('span', 'cp-deriv-icon', g.icon), el('span', 'cp-deriv-intent-label', g.label), el('span', 'cp-deriv-count', String(g.derivations.length)));
            list.append(b);
        }
        show(`from ${fromName}`, list);
    }

    /** The authored targets under one intent. */
    function showTargets(g: IntentGroup) {
        const list = el('div', 'cp-deriv-targets');
        for (const d of g.derivations) {
            const [, to] = hooks.names(d), leaps = leapCount(d);
            const b = button('cp-deriv-target', '', d.description ?? d.title, () => open(d, () => showTargets(g)));
            b.append(el('span', 'cp-deriv-target-title', d.title), el('code', 'cp-deriv-target-to', `→ ${to}`));
            if (leaps) b.append(el('span', 'cp-deriv-leaps', `✦ ${leaps} leap${leaps === 1 ? '' : 's'}`));
            list.append(b);
        }
        show(`${g.icon} ${g.label}`, list, showIntents);
    }

    /** One derivation: what it does, its steps, the leaps marked; `back` returns to where it was picked from. */
    function open(d: CodeDerivation, back?: () => void) {
        setActiveDerivation({id: d.id, step: null});
        const info = intentInfo(d.intent), [from, to] = hooks.names(d);
        const card = el('div', 'cp-deriv-card');
        const route = el('div', 'cp-deriv-route');
        route.append(el('span', `cp-deriv-chip cp-deriv-intent-${d.intent}`, `${info.icon} ${info.label}`), el('code', '', from), el('span', 'cp-deriv-arrow', '→'), el('code', '', to));
        card.append(route);
        if (d.description) card.append(el('div', 'cp-deriv-desc', d.description));
        if (d.concepts?.length) {
            const concepts = el('div', 'cp-deriv-concepts');
            for (const id of d.concepts) concepts.append(el('span', 'cp-deriv-concept', hooks.conceptLabel(id)));
            card.append(concepts);
        }
        const actions = el('div', 'cp-deriv-actions');
        actions.append(button('cp-deriv-guide', '✦ Explain', 'The tutor presents the derivation in the chat, step by step, leaps included. ⌘-click to edit the request first', e => hooks.ask(hooks.guidePrompt(d), e)));
        if (hooks.codeIt) actions.append(button('cp-deriv-code', '⌨ Code it', `Start from ${from} in Type along and watch it turned into ${to}, one step at a time`, () => hooks.codeIt!(d)));
        if (hooks.letMeCode) actions.append(button('cp-deriv-code cp-deriv-mine', '✎ Let me code', `Start from ${from} in Type along and turn it into ${to} yourself; Pair with me or Hint help step by step`, () => hooks.letMeCode!(d)));
        if (hooks.sideBySide) actions.append(button('cp-deriv-side', '⇋ Side by side', `Set ${from} and ${to} side by side and compare them`, () => hooks.sideBySide!(d)));
        card.append(actions);
        const steps = el('ol', 'cp-deriv-steps');
        d.steps.forEach(s => {
            const li = el('li', `cp-deriv-step${s.leap ? ' cp-deriv-is-leap' : ''}`);li.dataset.step = s.id;
            const row = el('div', 'cp-deriv-step-row');
            const pick = button('cp-deriv-step-title', s.title, 'Make this the step you are on', () => select(s.id));
            row.append(pick);
            if (s.leap) row.append(el('span', 'cp-deriv-leap-badge', '✦ Leap'));
            row.append(button('cp-deriv-step-ask', '?', `Ask the tutor about this step. ⌘-click to edit the question first`, e => { select(s.id);hooks.ask(hooks.stepPrompt(d, s.id), e); }));
            li.append(row);
            if (s.description) li.append(el('div', 'cp-deriv-step-desc', s.description));
            if (s.leap) {
                const insight = el('div', 'cp-deriv-insight');
                const reveal = button('cp-deriv-reveal', 'Reveal the insight', 'Try to say what makes this step possible first', () => {
                    insight.replaceChildren(el('span', 'cp-deriv-insight-key', 'Insight: '), document.createTextNode(s.leap!.insight));
                });
                insight.append(reveal);li.append(insight);
            }
            steps.append(li);
        });
        card.append(steps);
        show(d.title, card, back);
    }

    // Folded: only the header shows. Kept across what is shown (menu, targets, a derivation) until unfolded.
    let folded = false;
    function paintFold() {
        root.classList.toggle('cp-deriv-folded', folded);head.classList.toggle('side-section-folded', folded);body.hidden = folded;
        hooks.section.paintFold(fold, folded, folded ? 'Show Derivations' : 'Fold Derivations down to its header');
    }
    function setFolded(on: boolean) { folded = on;paintFold(); }

    function select(stepId: string) {
        const now = activeDerivation();
        if (now) setActiveDerivation({id: now.id, step: stepId});
        root.querySelectorAll<HTMLElement>('.cp-deriv-step').forEach(li => li.classList.toggle('current', li.dataset.step === stepId));
    }

    function close() { root.hidden = true;body.replaceChildren();summary.textContent = '';setActiveDerivation(null); }

    return {
        root,
        /** The menu over what leaves the code in hand (named `from`). */
        showMenu(list: CodeDerivation[], from: string) { offered = list;fromName = from;showIntents(); },
        open,
        close,
        isOpen: () => !root.hidden,
        /** Let me code: the first `done` steps reached (✓), the next one current. */
        setProgress(done: number) {
            const items = [...root.querySelectorAll<HTMLElement>('.cp-deriv-step')];
            items.forEach((li, k) => { li.classList.toggle('done', k < done);li.classList.toggle('current', k === done); });
            // On the header too, which is all that shows while the section is folded.
            summary.textContent = items.length ? `${shownTitle} · ${done}/${items.length}${done ? ' ✓' : ''}` : shownTitle;
            const next = items[done]?.dataset.step, now = activeDerivation();
            if (now && next && now.step !== next) setActiveDerivation({id: now.id, step: next});
        },
        /** Mark the step being worked on (Code it moves through them). */
        selectStep: (stepId: string) => select(stepId),
        /** Fold the section down to its header (true) or open it. */
        fold(on: boolean) { if (!root.hidden) setFolded(on); },
        /** Fold the panel down to its header, or back open. */
        toggleFold() { if (!root.hidden) setFolded(!folded); },
        /** The derivation on screen, if one is open (not the menu). */
        openId: () => (root.hidden ? null : activeDerivation()?.id ?? null),
    };
}
