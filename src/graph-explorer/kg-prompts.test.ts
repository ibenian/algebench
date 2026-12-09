// node:test — the Knowledge Graph toolbar's Ask-AI prompts (✦ and ⋯).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KG_ASK_CONTEXT, KG_PROMPTS, SUMMARIZE_CURRENT_CONTEXT, SUMMARIZE_VISIBLE_GRAPH, kgAsk } from '/graph-explorer/kg-prompts.js';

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

test('with a route picked, every prompt is about the route', () => {
    for (const p of KG_PROMPTS) {
        const ask = kgAsk(p, true) as { text: string; display: string; context: string };
        assert.equal(ask.display, p.route.display);
        assert.ok(ask.text.startsWith(p.route.prompt));
        assert.match(ask.text, /route I picked/);
        assert.equal(ask.context, KG_ASK_CONTEXT);
        assert.notEqual(ask.display, (kgAsk(p) as { display: string }).display, 'distinct from the no-route question');
    }
    assert.match(SUMMARIZE_VISIBLE_GRAPH.route.prompt, /hop by hop/);
    assert.match(SUMMARIZE_VISIBLE_GRAPH.route.prompt, /Stay on the route/);
    assert.match(KG_ASK_CONTEXT, /route \(its stops, hops and the step I am on\)/);
});
