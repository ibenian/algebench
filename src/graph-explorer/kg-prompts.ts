// ============================================================
// kg-prompts.ts — the Knowledge Graph toolbar's Ask-AI prompts (✦ and ⋯).
// The tutor already gets the graph view in its context (runtime.knowledgeGraph:
// scope, visible concepts and relations, selection, route; agent-context.ts),
// and the lesson, scene and step with it, so a prompt only says what to do
// with it. Pure — no DOM — so it is unit-tested in Node.
// ============================================================

import type { AiAsk } from '/labels.js';

export interface KgPrompt {
    /** The menu's label. */
    label: string;
    /** The learner's question as the chat shows it. */
    display: string;
    /** The full request the tutor gets. */
    prompt: string;
    /** Used instead while the learner has a route picked: the request is then about the route. */
    route: { display: string; prompt: string };
}

export const SUMMARIZE_VISIBLE_GRAPH: KgPrompt = {
    label: 'Summarize Visible Graph',
    display: 'Summarize the visible graph',
    prompt: 'Explain the Knowledge Graph view I am looking at (the Knowledge Graph section of your context): what the '
        + 'visible concepts are, how the relationships between them connect them, and the overall picture they form '
        + 'together. Start from the focus or the selection. Keep it short and concrete.',
    route: {
        display: 'Explain the route I picked',
        prompt: 'Explain the route I picked in the Knowledge Graph (the Route in the Knowledge Graph section of your '
            + 'context): follow it hop by hop from its first stop to its last, saying what each relationship along it '
            + 'means and why it leads to the next concept, then what the route as a whole shows: how its first stop '
            + 'leads to its last. Mention the step I am on now. Stay on the route; the rest of the visible graph only '
            + 'where it explains a hop. Keep it short and concrete.',
    },
};

export const SUMMARIZE_CURRENT_CONTEXT: KgPrompt = {
    label: 'Summarize Current Context',
    display: 'Summarize my current context',
    prompt: 'Summarize where I am: the lesson, scene and step on screen, and how the concepts in my Knowledge Graph '
        + 'view (its scope, focus and selection, when there are any) connect to it: what this part of the lesson '
        + 'teaches, and which of the visible concepts it builds on or leads to. Keep it short.',
    route: {
        display: 'How does my route relate to where I am?',
        prompt: 'Summarize where I am: the lesson, scene and step on screen, and how the route I picked in the '
            + 'Knowledge Graph (the Route in the Knowledge Graph section of your context) relates to it: which of its '
            + 'stops and hops this part of the lesson covers, which come before it and which after. Keep it short.',
    },
};

/** The ⋯ menu, in order. The ✦ sends the first. */
export const KG_PROMPTS: KgPrompt[] = [SUMMARIZE_VISIBLE_GRAPH, SUMMARIZE_CURRENT_CONTEXT];

/** What goes with a question the learner writes themselves (⌘-click on ✦): where to find what they are looking at. */
export const KG_ASK_CONTEXT = 'This question is about the Knowledge Graph view on my screen: its scope, the visible '
    + 'concepts and relationships, and any selection or route (its stops, hops and the step I am on) are in the '
    + 'Knowledge Graph section of your context.';

/**
 * A prompt as an Ask-AI message: the short question in the chat, the full request to the tutor. With a route picked
 * (`onRoute`), its route version: what the learner picked is what they are asking about.
 */
export function kgAsk(p: KgPrompt, onRoute = false): AiAsk {
    const { display, prompt } = onRoute ? p.route : p;
    return { text: `${prompt}\n\n${KG_ASK_CONTEXT}`, display, context: KG_ASK_CONTEXT };
}
