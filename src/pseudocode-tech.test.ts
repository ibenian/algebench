import test from 'node:test';
import assert from 'node:assert/strict';
import { TECHNOLOGIES, techAnnotations } from './pseudocode-tech.ts';

/** Each annotation as [line, the text it covers, the start of its explanation]. */
const found = (source: string, own = []) => techAnnotations(source, own)
    .map(a => [a.line, source.split('\n')[a.line! - 1]!.slice(a.col!, a.endCol!), a.text] as const);

test('a tag and the command after it are annotated, each over its own columns', () => {
    const out = found('count ← [REDIS] ZCARD userRateLimitKey');
    assert.deepEqual(out.map(([line, text]) => [line, text]), [[1, '[REDIS]'], [1, 'ZCARD']]);
    assert.match(out[0]![2], /^\*\*Redis\.\*\* An in-memory key-value store/);
    assert.match(out[1]![2], /^`ZCARD` \(Redis\): Returns how many members/);
});

test('every listed technology has an explanation and commands', () => {
    assert.deepEqual(Object.keys(TECHNOLOGIES), ['REDIS', 'SQL', 'KAFKA', 'HTTP', 'FLINK', 'SPARK']);
    for (const [id, tech] of Object.entries(TECHNOLOGIES)) {
        assert.ok(tech.text.length > 60 && Object.keys(tech.commands).length >= 5, id);
        const [tag] = techAnnotations(`[${id}] do something`);
        assert.ok(tag!.text.startsWith(`**${tech.name}.**`), id);
    }
});

test('several commands on a line, the longest phrase first', () => {
    const texts = found('[SQL] SELECT balance FROM accounts WHERE id = 7 FOR UPDATE').map(([, text]) => text);
    // FOR UPDATE is one command, not UPDATE; FROM is not in the catalogue and is left alone.
    assert.deepEqual(texts.sort(), ['FOR UPDATE', 'SELECT', 'WHERE', '[SQL]'].sort());
    assert.deepEqual(found('[KAFKA] COMMIT OFFSET after the write').map(([, text]) => text), ['[KAFKA]', 'COMMIT OFFSET']);
});

test('status codes, headers and lower-case operators are commands too', () => {
    assert.deepEqual(found('Reply with [HTTP] 429 and a Retry-After header').map(([, text]) => text).sort(), ['429', 'Retry-After', '[HTTP]'].sort());
    assert.deepEqual(found('[FLINK] keyBy user, then window by 10 seconds').map(([, text]) => text).sort(), ['[FLINK]', 'keyBy', 'window'].sort());
    assert.ok(found('[SPARK] groupBy user and agg the counts').some(([, text, said]) => text === 'groupBy' && /shuffle|Groups rows/.test(said)));
});

test('an unknown command or technology still says whose it is', () => {
    const out = found('[REDIS] FROBNICATE the key\n[S3] PUT the file');
    assert.deepEqual(out.map(([line, text]) => [line, text]), [[1, '[REDIS]'], [1, 'FROBNICATE'], [2, '[S3]'], [2, 'PUT']]);
    assert.match(out[1]![2], /^`FROBNICATE`: a Redis command\./);
    assert.match(out[2]![2], /^\*\*S3\.\*\* The system that carries out/);
});

test('a command belongs to the tag before it, and stops at the next tag or a comment', () => {
    const texts = found('[REDIS] GET the key, else [SQL] SELECT it  // GET and SELECT again').map(([, text]) => text);
    assert.deepEqual(texts, ['[REDIS]', 'GET', '[SQL]', 'SELECT']);
    // Outside a tag's line nothing is a command, and an index or lower-case bracket is not a tag.
    assert.deepEqual(found('GET the item at items[0] and see [note]'), []);
    // Nothing inside a string or a comment is a tag.
    assert.deepEqual(found('Say "[REDIS] GET" to the reader  # [SQL] SELECT'), []);
});

test('a lesson\'s own named annotation replaces the catalogue\'s text', () => {
    const own = [{name: '[REDIS]', text: 'Our shared counter store.'}, {name: 'REDIS INCR', text: 'One atomic step.'}, {name: 'EXPIRE', line: 2, text: 'Here: when the window ends.'}] as never;
    const out = techAnnotations('[REDIS] INCR the counter\n[REDIS] EXPIRE the key\n[REDIS] EXPIRE again', own).map(a => [a.line, a.text]);
    assert.deepEqual(out[0], [1, 'Our shared counter store.']);
    assert.deepEqual(out[1], [1, 'One atomic step.']);
    assert.deepEqual(out[3], [2, 'Here: when the window ends.']);
    assert.match(out[5]![1] as string, /^`EXPIRE` \(Redis\): Gives a key a time to live/);   // line 3: not in the scoped entry's range
});
