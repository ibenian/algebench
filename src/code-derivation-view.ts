/**
 * The Derivations section in Type along: its menu (the intents of the derivations that leave the code in hand or
 * arrive at it; under one, the authored targets it can go to and the starting codes it can be reached from), and the derivation opened from it — what it does, its steps in order, the leaps marked. A leap's insight
 * stays folded until the learner asks for it, so they get the chance to see it first. Guiding is the chat tutor's
 * (Guide me, Ask): this panel only shows the structure and keeps the open derivation and step in the shared store
 * (code-derivations.ts), which the chat context carries. The caller places `root`.
 */
import { activeDerivation, groupByIntent, intentInfo, leapCount, setActiveDerivation } from '/code-derivations.js';
import type { CodeDerivation } from '/code-derivations.js';
import { makeAiAskButton } from '/labels.js';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);e.className = cls;if (text !== undefined) e.textContent = text;return e;
}
function button(cls: string, text: string, title: string, onClick: (e: MouseEvent) => void) {
    const b = el('button', cls, text);b.type = 'button';b.title = title;b.addEventListener('click', onClick);return b;
}

/** The app's Ask AI button, shown when its text is hovered: click asks the tutor, ⌘-click puts the question in the chat to edit first. */
function askButton(title: string, prompt: () => string): HTMLButtonElement {
    const b = makeAiAskButton('ai-ask-btn cp-deriv-ai', `${title}. ⌘-click to edit the question first`, prompt);
    b.addEventListener('click', e => e.stopPropagation());
    return b;
}

export interface DerivationViewHooks {
    /** The two ends, by name, for "fib → fib_memo". */
    names(d: CodeDerivation): [string, string];
    /** The two ends in full, each with its file, for the list of choices: "fib (recursion.py)". */
    ends(d: CodeDerivation): [string, string];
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
    // The steps done, kept whole when the summary beside it is cut short.
    const progress = el('span', 'cp-deriv-progress');
    const fold = hooks.section.foldButton();fold.addEventListener('click', e => { e.stopPropagation();setFolded(!folded); });
    const shut = button('side-head-btn cp-deriv-close', '✕', 'Close', e => { e.stopPropagation();close();hooks.closed?.(); });
    head.append(back, headTitle, summary, progress, fold, shut);
    head.addEventListener('click', e => { if (!(e.target as HTMLElement).closest('button')) setFolded(!folded); });
    const body = el('div', 'cp-deriv-body');
    root.append(head, body);
    let offered: CodeDerivation[] = [], arriving: CodeDerivation[] = [], fromName = '', goBack: (() => void) | undefined;

    /** What the body shows now, named on the header beside the section's title. */
    let shownTitle = '';
    function show(title: string, content: HTMLElement, backTo?: () => void) {
        shownTitle = title;summary.textContent = title;summary.title = title;progress.textContent = '';goBack = backTo;back.hidden = !backTo;
        body.replaceChildren(content);body.scrollTop = 0;root.hidden = false;paintFold();
    }

    /** The intents with a derivation leaving the code in hand, or arriving at it. */
    function showIntents() {
        setActiveDerivation(null);
        const list = el('div', 'cp-deriv-intents');
        for (const g of groupByIntent([...offered, ...arriving])) {
            const b = button('cp-deriv-intent', '', g.blurb || g.label, () => showEnds(g.intent));
            b.append(el('span', 'cp-deriv-icon', g.icon), el('span', 'cp-deriv-intent-label', g.label), el('span', 'cp-deriv-count', String(g.derivations.length)));
            list.append(b);
        }
        show(fromName, list);
    }

    /** Under one intent: where the code in hand can go (its targets), and where it can be reached from (its sources).
     *  With a single intent there is no list of intents to go back to. */
    function showEnds(intent: string, single = false) {
        const info = intentInfo(intent), menu = el('div', 'cp-deriv-menu');
        // One heading per direction; under it each choice is what it is, then the route in full, both ends with
        // their file.
        const group = (label: string, ds: CodeDerivation[], cls: string) => {
            if (!ds.length) return;
            menu.append(el('div', 'cp-deriv-group-label', label));
            const list = el('div', 'cp-deriv-targets cp-deriv-choices');
            for (const d of ds) {
                const leaps = leapCount(d), [from, to] = hooks.ends(d);
                const b = button(`cp-deriv-target cp-deriv-choice${cls}`, '', d.description ?? d.title, () => open(d, () => showEnds(intent, single)));
                const route = el('span', 'cp-deriv-choice-route');
                route.append(el('code', 'cp-deriv-target-to', `${from} → ${to}`));
                if (leaps) route.append(el('span', 'cp-deriv-leaps', `✦ ${leaps} leap${leaps === 1 ? '' : 's'}`));
                b.append(el('span', 'cp-deriv-target-title', d.title), route);
                const wrap = el('div', 'cp-deriv-choice-wrap');
                wrap.append(b, askButton('Ask AI what this derivation is about', () =>
                    `What is the derivation “${d.title}” (${from} → ${to}) about? Say in a few sentences what changes and why it is worth doing, without walking through its steps yet.${d.description ? ` Its description: “${d.description}”` : ''}`));
                list.append(wrap);
            }
            menu.append(list);
        };
        group(`From ${fromName}`, offered.filter(d => d.intent === intent), '');
        group(`To ${fromName}`, arriving.filter(d => d.intent === intent), ' cp-deriv-source');
        show(`${info.icon} ${info.label} · ${fromName}`, menu, single ? undefined : showIntents);
    }

    /** One derivation: what it does, its steps, the leaps marked; `back` returns to where it was picked from. */
    function open(d: CodeDerivation, back?: () => void) {
        setActiveDerivation({id: d.id, step: null});
        const info = intentInfo(d.intent), [from, to] = hooks.names(d);
        const card = el('div', 'cp-deriv-card');
        const route = el('div', 'cp-deriv-route');
        route.append(el('span', `cp-deriv-chip cp-deriv-intent-${d.intent}`, `${info.icon} ${info.label}`), el('code', '', from), el('span', 'cp-deriv-arrow', '→'), el('code', '', to));
        card.append(route);
        if (d.description) {
            const desc = el('div', 'cp-deriv-desc', d.description);
            desc.append(askButton('Ask AI about this description', () => `About the derivation “${d.title}” (${from} → ${to}): explain this in more detail, with a small example: “${d.description}”`));
            card.append(desc);
        }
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
            if (s.description) {
                const desc = el('div', 'cp-deriv-step-desc', s.description);
                desc.append(askButton('Ask AI about this step', () => { select(s.id);return hooks.stepPrompt(d, s.id); }));
                li.append(desc);
            }
            if (s.leap) {
                const insight = el('div', 'cp-deriv-insight');
                const reveal = button('cp-deriv-reveal', 'Reveal the insight', 'Try to say what makes this step possible first', () => {
                    insight.replaceChildren(el('span', 'cp-deriv-insight-key', 'Insight: '), document.createTextNode(s.leap!.insight),
                        askButton('Ask AI why this insight holds', () => `In the derivation “${d.title}” (${from} → ${to}), step “${s.title}” rests on this insight: “${s.leap!.insight}” Why does it hold, and how would I have found it myself? Show it on a small example.`));
                });
                insight.append(reveal);li.append(insight);
            }
            steps.append(li);
        });
        card.append(steps);
        // The header says what is being done (it is all that shows while the section is folded): the intent, the
        // route, and what the derivation is.
        show(`${info.icon} ${info.label} · ${from} → ${to} · ${d.title}`, card, back);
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

    function close() { root.hidden = true;body.replaceChildren();summary.textContent = '';progress.textContent = '';setActiveDerivation(null); }

    return {
        root,
        /** The menu over what leaves the code in hand (named `from`), and what arrives at it from other code. */
        showMenu(list: CodeDerivation[], from: string, incoming: CodeDerivation[] = []) { offered = list;arriving = incoming;fromName = from;
            // One intent only: skip its one-row list and show its derivations at once.
            const groups = groupByIntent([...list, ...incoming]);
            const [only] = groups;if (groups.length === 1 && only) showEnds(only.intent, true);else showIntents();
        },
        open,
        close,
        isOpen: () => !root.hidden,
        /** Let me code: the first `done` steps reached (✓), the next one current. */
        setProgress(done: number) {
            const items = [...root.querySelectorAll<HTMLElement>('.cp-deriv-step')];
            items.forEach((li, k) => { li.classList.toggle('done', k < done);li.classList.toggle('current', k === done); });
            // On the header too, which is all that shows while the section is folded.
            progress.textContent = items.length ? `${done}/${items.length}${done ? ' ✓' : ''}` : '';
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
