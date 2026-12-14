// The Illustration tab's diagram presets: each a short label and description for the menu, and a request for the
// diagram expert that fits in its topic, sent with what the learner asked when they said anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ILLUSTRATION_PROMPTS, illustrationPresetTopic } from './illustration-prompts.ts';

test('the presets are the kinds of diagram asked for, each labelled once', () => {
    assert.deepEqual(ILLUSTRATION_PROMPTS.map(p => p.label), ['Sequence diagram', 'Activity diagram', 'Collaboration diagram',
        'Entity relationship diagram', 'Class diagram', 'State machine diagram', 'Use case diagram', 'Component diagram',
        'System diagram', 'Dependency diagram', 'Approach decision tree', 'Optimization paths', 'Compare alternatives', 'What if', 'Bottleneck analysis', 'Recognizing similar problems', 'Generate mnemonic', 'Flow diagram']);
    for (const p of ILLUSTRATION_PROMPTS) {
        assert.ok(p.description && p.description.length < 90, p.label);
        assert.ok(p.prompt.length > 100 && p.prompt.length < 1500, p.label);
    }
});

test("a preset's topic is its request, focused by the learner's ask when there is one", () => {
    const seq = ILLUSTRATION_PROMPTS[0]!;
    const plain = illustrationPresetTopic(seq, 'interview/lru_cache.py', '');
    assert.ok(plain.startsWith(seq.prompt) && plain.includes('interview/lru_cache.py') && !plain.includes('Focus on'));
    assert.match(illustrationPresetTopic(seq, 'a.py', 'a cache miss'), /Focus on: a cache miss\./);
    for (const p of ILLUSTRATION_PROMPTS) assert.ok(illustrationPresetTopic(p, 'x'.repeat(200), 'y'.repeat(300)).length <= 2000, p.label);
});
