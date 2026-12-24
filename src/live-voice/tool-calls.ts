/**
 * Answering the live model's tool calls: a `function_call` event in, a `function_result` event out. Knows nothing of
 * the connection (live-client.ts) or of any app: the app gives a handler per tool.
 */

export type ToolArgs = Record<string, unknown>;
/** Runs a tool and returns what the model is told: small, and quick (Google advises under about 15 seconds). */
export type ToolHandler = (args: ToolArgs) => unknown | Promise<unknown>;

export interface LiveEvent { event_type?: string; [key: string]: unknown }
export type FunctionResult = { event_type: 'function_result'; call_id: string; name: string; is_error: boolean; result: unknown };

/** A call's arguments, sent as an object or as its JSON. Null when they are neither. */
export function parseArgs(raw: unknown): ToolArgs | null {
    let args = raw ?? {};
    if (typeof args === 'string') {
        try { args = args.trim() ? JSON.parse(args) : {}; } catch { return null; }
    }
    return args !== null && typeof args === 'object' && !Array.isArray(args) ? args as ToolArgs : null;
}

export function isToolCall(event: LiveEvent): event is LiveEvent & { call_id: string } {
    return event.event_type === 'function_call' && typeof event.call_id === 'string';
}

/** Run the tool a `function_call` names. Always an answer, errors included: a call left unanswered leaves the model
 *  waiting, or inventing a result. Null for an event with no call to answer. */
export async function answerToolCall(event: LiveEvent, handlers: Readonly<Record<string, ToolHandler>>): Promise<FunctionResult | null> {
    if (!isToolCall(event)) return null;
    const name = String(event.name ?? '');
    const answer = (result: unknown, is_error = false): FunctionResult =>
        ({ event_type: 'function_result', call_id: event.call_id, name, is_error, result });
    if (!Object.hasOwn(handlers, name)) return answer({ error: `There is no tool named ${name}.` }, true);
    const args = parseArgs(event.arguments);
    if (!args) return answer({ error: 'The arguments were not a JSON object.' }, true);
    try {
        const result = await handlers[name]!(args);
        const check = (result as { check?: { ok: boolean } } | undefined)?.check;
        if (check && !check.ok) return answer({ ...result as object, error: 'Result not verified. Do not claim success or repeat the action.' }, true);
        return answer(result ?? { ok: true });
    } catch (e) {
        return answer({ error: e instanceof Error ? e.message : String(e) }, true);
    }
}
