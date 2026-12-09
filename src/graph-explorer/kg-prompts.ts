// ============================================================
// kg-prompts.ts — the Knowledge Graph toolbar's Ask-AI prompts (✦ and ⋯).
// The tutor already gets the graph view in its context (runtime.knowledgeGraph:
// scope, visible concepts and relations, selection, route; agent-context.ts),
// and the lesson, scene and step with it, so a prompt only says what to do
// with it. Pure — no DOM — so it is unit-tested in Node.
// ============================================================

import type { AiAsk } from '/labels.js';
import type { KnowledgeGraphContext } from '/graph-explorer/agent-context.js';

export interface KgPrompt {
    /** The menu's label. */
    label: string;
    /** The learner's question as the chat shows it. */
    display: string;
    /** The full request the tutor gets. */
    prompt: string;
    /** The learner's question naming what it is about (kgModeAsk), when the graph has a subject. */
    displayOn?: (subject: string) => string;
}

export const SUMMARIZE_VISIBLE_GRAPH: KgPrompt = {
    label: 'Summarize Visible Graph',
    display: 'Summarize the visible graph',
    prompt: 'Explain the Knowledge Graph view I am looking at (the Knowledge Graph section of your context): what the '
        + 'visible concepts are, how the relationships between them connect them, and the overall picture they form '
        + 'together. Start from the focus or the selection. Keep it short and concrete.',
};

export const SUMMARIZE_CURRENT_CONTEXT: KgPrompt = {
    label: 'Summarize Current Context',
    display: 'Summarize my current context',
    prompt: 'Summarize where I am: the lesson, scene and step on screen, and how the concepts in my Knowledge Graph '
        + 'view (its scope, focus and selection, when there are any) connect to it: what this part of the lesson '
        + 'teaches, and which of the visible concepts it builds on or leads to. Keep it short.',
};

/** Offered in the ⋯ menu only while the learner has a route picked (its stops connected). */
export const EXPLAIN_SELECTED_ROUTE: KgPrompt = {
    label: 'Explain Selected Route',
    display: 'Explain the route I picked',
    prompt: 'Explain the route I picked in the Knowledge Graph (the Route in the Knowledge Graph section of your '
        + 'context): follow it hop by hop from its first stop to its last, saying what each relationship along it '
        + 'means and why it leads to the next concept, then what the route as a whole shows: how its first stop '
        + 'leads to its last. Mention the step I am on now. Stay on the route; the rest of the visible graph only '
        + 'where it explains a hop. Keep it short and concrete.',
};

/**
 * Teach, Mentor and Quiz: ask the tutor to start that Learning Mode on what the learner is looking at in the graph. The
 * tutor decides the scope (the route picked, else the selected concept, else the visible graph) and sets the mode with
 * set_learning_mode; the menu itself never sets it.
 */
const ON_THIS_GRAPH = 'Use my Knowledge Graph as the scope: the route I picked if there is one, else the concept I selected, '
    + 'else the concepts visible in my view (all in the Knowledge Graph section of your context).';
export const TEACH_THIS_GRAPH: KgPrompt = {
    label: 'Teach',
    display: 'Teach me from this graph',
    displayOn: (s) => `Teach me ${s}`,
    prompt: `Teach me, in Teach Mode. ${ON_THIS_GRAPH}`,
};
export const MENTOR_THIS_GRAPH: KgPrompt = {
    label: 'Mentor',
    display: "Let's explore this graph together",
    displayOn: (s) => `Let's explore ${s} together`,
    prompt: `Mentor me, in Mentor Mode: let's explore it together. ${ON_THIS_GRAPH}`,
};
export const QUIZ_THIS_GRAPH: KgPrompt = {
    label: 'Quiz',
    display: 'Quiz me on this graph',
    displayOn: (s) => `Quiz me on ${s}`,
    prompt: `Quiz me, in Quiz Mode. ${ON_THIS_GRAPH}`,
};
export const KG_MODE_PROMPTS: KgPrompt[] = [TEACH_THIS_GRAPH, MENTOR_THIS_GRAPH, QUIZ_THIS_GRAPH];

/** The ⋯ menu, in order. The ✦ sends the first. */
export const KG_PROMPTS: KgPrompt[] = [SUMMARIZE_VISIBLE_GRAPH, SUMMARIZE_CURRENT_CONTEXT];

/** What goes with a question the learner writes themselves (⌘-click on ✦): where to find what they are looking at. */
export const KG_ASK_CONTEXT = 'This question is about the Knowledge Graph view on my screen: its scope, the visible '
    + 'concepts and relationships, and any selection or route (its stops, hops and the step I am on) are in the '
    + 'Knowledge Graph section of your context.';

/** A prompt as an Ask-AI message: the short question in the chat, the full request to the tutor. */
export function kgAsk(p: KgPrompt): AiAsk {
    return { text: `${p.prompt}\n\n${KG_ASK_CONTEXT}`, display: p.display, context: KG_ASK_CONTEXT };
}

/**
 * What the learner is looking at in the graph, as the mode prompts name it: the route picked ("A → B"), else the concept
 * selected, else the focus; null with none (then the prompt says "this graph").
 */
export function kgSubject(kg: KnowledgeGraphContext | null | undefined): string | null {
    if (!kg) return null;
    if (kg.route?.found && kg.route.stops.length > 1) return kg.route.stops.join(' → ');
    const sel = kg.selected;
    if (sel && 'label' in sel && sel.label) return sel.label;
    return kg.focus?.label || null;
}

/** A Teach / Mentor / Quiz request naming its subject, so the chat shows what it is about and the tutor scopes it. */
export function kgModeAsk(p: KgPrompt, subject: string | null): AiAsk {
    if (!subject || !p.displayOn) return kgAsk(p);
    const prompt = `${p.prompt} The subject: ${subject}.`;
    return { text: `${prompt}\n\n${KG_ASK_CONTEXT}`, display: p.displayOn(subject), context: KG_ASK_CONTEXT };
}
