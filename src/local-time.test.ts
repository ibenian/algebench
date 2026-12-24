import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localTime } from './local-time.js';

test('each clock snapshot includes its offset and round trips to the correct second', () => {
    for (const iso of ['2026-12-31T23:59:59Z', '2027-01-01T00:00:00Z', '2027-06-01T00:00:00Z']) {
        const now = new Date(iso);
        const stamp = localTime(now);
        assert.equal(Date.parse(stamp.split(' ')[0]!), now.getTime());
        assert.ok(stamp.endsWith('[' + Intl.DateTimeFormat().resolvedOptions().timeZone + ']'));
    }
});
