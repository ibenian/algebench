import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerToolCall, isToolCall, parseArgs } from '/live-voice/tool-calls.js';

const call = (over: object = {}) => ({ event_type: 'function_call', call_id: 'c1', name: 'add', arguments: { a: 2 }, ...over });
const tools = {
    add: (args: Record<string, unknown>) => ({ sum: Number(args.a) + 1 }),
    quiet: () => undefined,
    broken: async () => { throw new Error('no slider'); },
};

test('a call is answered with its id, name and result', async () => {
    assert.deepEqual(await answerToolCall(call(), tools),
        { event_type: 'function_result', call_id: 'c1', name: 'add', is_error: false, result: { sum: 3 } });
});

test('arguments may come as an object, as JSON or not at all', () => {
    assert.deepEqual(parseArgs({ a: 1 }), { a: 1 });
    assert.deepEqual(parseArgs('{"a":1}'), { a: 1 });
    assert.deepEqual(parseArgs(undefined), {});
    assert.deepEqual(parseArgs(''), {});
    for (const bad of ['{', '[1]', [1], 3]) assert.equal(parseArgs(bad), null);
});

test('every failure is still answered, as an error', async () => {
    for (const [event, message] of [
        [call({ name: 'nope' }), /no tool named nope/],
        [call({ name: 'toString' }), /no tool named toString/],
        [call({ arguments: '{' }), /not a JSON object/],
        [call({ name: 'broken' }), /no slider/],
    ] as const) {
        const answer = await answerToolCall(event, tools);
        assert.equal(answer?.is_error, true);
        assert.match((answer?.result as { error: string }).error, message);
    }
});

test('a tool that returns nothing says it worked', async () => {
    assert.deepEqual((await answerToolCall(call({ name: 'quiet' }), tools))?.result, { ok: true });
});

test('other events, and a call with no id, are not answered', async () => {
    assert.equal(await answerToolCall({ event_type: 'output.audio' }, tools), null);
    assert.equal(await answerToolCall(call({ call_id: undefined }), tools), null);
});

test('only incoming tool calls trigger the cue, regardless of tool name', () => {
    for (const name of ['get_status', 'search_lesson', 'look', 'zoom_picture', 'confirm_picture', 'navigate_to', 'set_sliders', 'set_3d_camera', 'presentation', 'type_along', 'game_film', 'make_illustration', 'animation', 'press_viewport_button', 'send_to_chat']) {
        assert.equal(isToolCall(call({ name })), true);
    }
    for (const event_type of ['function_result', 'output.audio.start', 'output.transcript.delta']) {
        assert.equal(isToolCall(call({ event_type })), false);
    }
    assert.equal(isToolCall({ event_type: 'function_call' }), false);
});

test('a failed readback reaches Live as an error with the actual result', async () => {
    const check = { ok: false, asked: 'top', now: 'side' };
    const reply = await answerToolCall(call(), {add: () => ({ check })});
    assert.equal(reply?.is_error, true);
    assert.deepEqual((reply?.result as { check: unknown }).check, check);
    const success = await answerToolCall(call(), {add: () => ({ check: { ok: true } })});
    assert.equal(success?.is_error, false);
});
