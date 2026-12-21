// The Illustration tab's diagram presets: each a short label and description for the menu, and a request for the
// diagram expert that fits in its topic, sent with what the learner asked when they said anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ILLUSTRATION_PROMPTS, ILLUSTRATION_KINDS, illustrationPresetTopic, illustrationTopic, sceneDigest } from './illustration-prompts.ts';

test('the presets are the kinds of diagram asked for, each labelled once', () => {
    assert.deepEqual(ILLUSTRATION_PROMPTS.map(p => p.label), ['Sequence diagram', 'Activity diagram', 'Collaboration diagram',
        'Entity relationship diagram', 'Class diagram', 'State machine diagram', 'Use case diagram', 'Component diagram',
        'System diagram', 'Dependency diagram', 'Approach decision tree', 'Optimization paths', 'Compare alternatives', 'What if', 'Bottleneck analysis', 'Recognizing similar problems', 'Generate mnemonic', 'Cheat sheet', 'Flow diagram']);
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

test('with no preset the learner\'s ask goes as said, and every kind goes along for the expert to choose from', () => {
    assert.match(illustrationTopic('a.sql', 'durum makinesi olarak'), /^durum makinesi olarak \(/);
    const open = illustrationTopic('a.sql', '');
    assert.ok(open.includes('a.sql') && !ILLUSTRATION_PROMPTS.some(p => open.toLowerCase().includes(p.label.toLowerCase())));
    assert.deepEqual(ILLUSTRATION_KINDS.map(k => k.name), ILLUSTRATION_PROMPTS.map(p => p.label));
    // What the server takes: at most 30 kinds, a name of 80 characters, 2000 for how it is drawn.
    assert.ok(ILLUSTRATION_KINDS.length <= 30 && ILLUSTRATION_KINDS.every(k => k.name.length <= 80 && k.how.length <= 2000));
});

test('a cheat sheet sums up the whole scene: its text and every step go with it, within the room given', () => {
    const sheet = ILLUSTRATION_PROMPTS.find(p => p.label === 'Cheat sheet')!;
    assert.ok(sheet.wholeScene);
    assert.match(illustrationPresetTopic(sheet, 'a.sql', ''), /sums up the scene/);
    assert.doesNotMatch(illustrationPresetTopic(ILLUSTRATION_PROMPTS[0]!, 'a.sql', ''), /sums up the scene/);
    const d = sceneDigest({markdown: '# Anomalies\n\nWhat goes   wrong', steps: [{title: 'Dirty write', description: 'T2 overwrites'}, {title: 'Dirty read'}]});
    assert.equal(d, "The scene's text:\n# Anomalies What goes wrong\n\nIts steps:\n1. Dirty write: T2 overwrites\n2. Dirty read");
    const big = sceneDigest({markdown: 'x'.repeat(20_000), steps: Array.from({length: 40}, (_, i) => ({title: `s${i}`, description: 'y'.repeat(500)}))});
    assert.ok(big.length <= 7000 && big.includes('Its steps:\n1. s0'));
    assert.equal(sceneDigest(undefined), '');
});
