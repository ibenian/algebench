// node:test — the Knowledge Graph toolbar's Ask-AI prompts (✦ and ⋯).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPLAIN_SELECTED_ROUTE, KG_ASK_CONTEXT, KG_MODE_PROMPTS, KG_PROMPTS, SUMMARIZE_CURRENT_CONTEXT, SUMMARIZE_VISIBLE_GRAPH, kgAsk } from '/graph-explorer/kg-prompts.js';

test('the ⋯ menu: Summarize Visible Graph first (the ✦ default), then Summarize Current Context', () => {
    assert.deepEqual(KG_PROMPTS.map((p) => p.label), ['Summarize Visible Graph', 'Summarize Current Context']);
    assert.equal(KG_PROMPTS[0], SUMMARIZE_VISIBLE_GRAPH);
    assert.equal(KG_PROMPTS[1], SUMMARIZE_CURRENT_CONTEXT);
});

test('an ask shows a short question and sends the full request with where the graph state is', () => {
    for (const p of KG_PROMPTS) {
        const ask = kgAsk(p) as { text: string; display: string; context: string };
        assert.equal(ask.display, p.display);
        assert.ok(ask.text.startsWith(p.prompt));
        assert.ok(ask.text.includes(KG_ASK_CONTEXT));
        // ⌘-click: the learner writes the question; only the pointer to the graph state goes with it.
        assert.equal(ask.context, KG_ASK_CONTEXT);
        assert.ok(!ask.context.includes(p.prompt));
    }
});

test('the prompts point at the context, not a copy of the graph: no special routing words', () => {
    assert.match(SUMMARIZE_VISIBLE_GRAPH.prompt, /Knowledge Graph section of your context/);
    assert.match(SUMMARIZE_CURRENT_CONTEXT.prompt, /lesson, scene and step/);
});

test('Explain Selected Route: a separate prompt about the route; the summaries stay about the graph', () => {
    assert.equal(EXPLAIN_SELECTED_ROUTE.label, 'Explain Selected Route');
    assert.ok(!KG_PROMPTS.includes(EXPLAIN_SELECTED_ROUTE), 'offered only with a route, not in the fixed menu');
    assert.match(EXPLAIN_SELECTED_ROUTE.prompt, /hop by hop/);
    assert.match(EXPLAIN_SELECTED_ROUTE.prompt, /Stay on the route/);
    assert.doesNotMatch(SUMMARIZE_VISIBLE_GRAPH.prompt, /route/i);
    const ask = kgAsk(EXPLAIN_SELECTED_ROUTE) as { display: string; context: string };
    assert.equal(ask.display, 'Explain the route I picked');
    assert.equal(ask.context, KG_ASK_CONTEXT);
    assert.match(KG_ASK_CONTEXT, /route \(its stops, hops and the step I am on\)/);
});

test('Teach, Mentor and Quiz ask the tutor to start the mode on the graph; the menu never sets it', () => {
    assert.deepEqual(KG_MODE_PROMPTS.map((p) => p.label), ['Teach', 'Mentor', 'Quiz']);
    const modes = ['Teach Mode', 'Mentor Mode', 'Quiz Mode'];
    KG_MODE_PROMPTS.forEach((p, i) => {
        assert.ok(p.prompt.includes(modes[i]!), 'names the mode it asks for');
        assert.match(p.prompt, /route I picked if there is one, else the concept I selected, else the concepts visible/);
        assert.doesNotMatch(p.prompt, /set_learning_mode/, 'a request in words: the tutor decides and calls the tool');
        const ask = kgAsk(p) as { display: string; context: string };
        assert.equal(ask.display, p.display);
        assert.equal(ask.context, KG_ASK_CONTEXT, '⌘-click keeps the graph pointer with the learner\'s own words');
    });
    assert.ok(!KG_PROMPTS.some((p) => KG_MODE_PROMPTS.includes(p)), 'the summaries are unchanged');
});

test('a mode prompt names its subject: the route, else the selection, else the focus', async () => {
    const { kgSubject, kgModeAsk, MENTOR_THIS_GRAPH, TEACH_THIS_GRAPH, QUIZ_THIS_GRAPH } = await import('/graph-explorer/kg-prompts.js');
    const base = { focus: { id: 'f', label: 'Livelock' }, selected: null } as never;
    assert.equal(kgSubject(base), 'Livelock');
    assert.equal(kgSubject({ ...(base as object), selected: { id: 's', label: 'Trapping Rain Water' } } as never), 'Trapping Rain Water');
    assert.equal(kgSubject({ ...(base as object), selected: { kind: 'relation', sentence: 'A solves B' } } as never), 'Livelock', 'a relation is no subject');
    assert.equal(kgSubject({ ...(base as object), route: { stops: ['Deadlock', 'Backoff'], found: true, concepts: [], hops: [], at: null } } as never),
        'Deadlock → Backoff');
    assert.equal(kgSubject(null), null);
    const ask = kgModeAsk(MENTOR_THIS_GRAPH, 'Trapping Rain Water') as { text: string; display: string };
    assert.equal(ask.display, "Let's explore Trapping Rain Water together");
    assert.match(ask.text, /The subject: Trapping Rain Water\./);
    assert.equal((kgModeAsk(TEACH_THIS_GRAPH, 'BFS') as { display: string }).display, 'Teach me BFS');
    assert.equal((kgModeAsk(QUIZ_THIS_GRAPH, 'BFS') as { display: string }).display, 'Quiz me on BFS');
    assert.equal((kgModeAsk(MENTOR_THIS_GRAPH, null) as { display: string }).display, "Let's explore this graph together");
});
