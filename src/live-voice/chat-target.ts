import { voiceRoster } from '/participants.js';

/** Address by visible name, just as a learner would type it into Chat. */
export function addressedMessage(value: unknown, prompt: string) {
    const prefix = /^([^,:\n]+)[,:]\s*/u.exec(prompt);
    const normalize = (v: string) => v.trim().toLowerCase();
    const key = normalize(typeof value === 'string' && value ? value : value === undefined || value === '' ? prefix?.[1] ?? '' : '');
    const matches = voiceRoster().filter(p => normalize(p.name) === key);
    // Some models fill in an optional argument with nothing.
    if (!matches.length && (value === undefined || value === '')) return null;
    const [target] = matches;
    if (!target || matches.length !== 1) {
        const here = voiceRoster().map(p => p.name + (p.muted ? ' (muted)' : '')).join(', ');
        throw new Error(`No message sent: clarify the recipient's name. In the session now: ${here}.`);
    }
    if (target.muted) throw new Error('That recipient is muted. No message sent.');
    const body = prefix && normalize(prefix[1] ?? '') === key ? prompt.slice(prefix[0].length) : prompt;
    if (!body.trim()) throw new Error('The message is empty.');
    return { name: target.name, text: target.name + ', ' + body.trim() };
}
