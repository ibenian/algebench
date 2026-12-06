/**
 * The standard threading indicator: a thread's relation to a sync object, drawn the way the Execution tab draws a
 * thread (its colour, a circle, its name, a pill) but saying a synchronization relation, not an execution state:
 * `acquired` (a filled circle, 🔒) or `waiting` (a hollow circle, ⛔ for a lock, ⏸ for a join or a condition).
 *
 * One implementation for every object that shows threading (Vars rows, labels, arrays, maps, lists, grids, graphs).
 * Indicators are kept per thread and sync object across frames, so a waiting thread that acquires its lock changes in
 * place (its circle fills), with a short transition rather than a redraw.
 */

import type { Access, Relation, ThreadTrace } from './thread-trace.js';

const keyOf = (r: Relation) => `${r.thread}|${r.sync}`;

function words(trace: ThreadTrace, r: Relation, holder?: string): string {
    const what = r.kind === 'thread' ? trace.name(r.sync) : r.sync;
    if (r.rel === 'acquired') {
        const how = r.mode === 'read' ? ' to read' : r.mode === 'write' ? ' to write' : r.mode === 'permit' ? ' (a permit)' : '';
        return `${trace.name(r.thread)} has acquired ${what}${how}`;
    }
    if (r.kind === 'thread') return `${trace.name(r.thread)} waits for ${what} to finish`;
    return `${trace.name(r.thread)} waits for ${what}${holder ? ` (held by ${trace.name(holder)})` : ''}`;
}

/** One indicator: circle, name, pill. */
export function threadIndicator(trace: ThreadTrace, r: Relation, holder?: string): HTMLElement {
    const el = document.createElement('span');el.className = 'thread-ind';
    const dot = document.createElement('span');dot.className = 'thread-ind-dot';
    const name = document.createElement('span');name.className = 'thread-ind-name';
    const pill = document.createElement('span');pill.className = 'thread-ind-pill';
    el.append(dot, name, pill);
    updateIndicator(el, trace, r, holder);
    return el;
}

function updateIndicator(el: HTMLElement, trace: ThreadTrace, r: Relation, holder?: string) {
    el.style.setProperty('--thread', trace.color(r.thread));
    el.dataset.rel = r.rel;el.dataset.kind = r.kind;
    el.querySelector('.thread-ind-name')!.textContent = trace.name(r.thread);
    const icon = r.rel === 'acquired' ? '🔒' : r.kind === 'mutex' || r.kind === 'rwlock' || r.kind === 'semaphore' ? '⛔' : '⏸';
    // The pill names what is acquired or waited for (a lock, a semaphore, a thread to finish), so an indicator read
    // alone (a badge over an object) says which sync object it is about.
    const what = r.kind === 'thread' ? trace.name(r.sync) : r.sync;
    el.querySelector('.thread-ind-pill')!.textContent = `${icon} ${r.rel} ${what}`;
    el.title = words(trace, r, holder);
    el.setAttribute('aria-label', el.title);
}

/**
 * Shows `rels` in `host`, reusing the indicators already there (keyed by thread and sync object), so a change of
 * relation animates instead of flashing. Returns whether any is shown.
 */
/** A guard no thread has acquired or waits for: its name, free (a hollow neutral circle), so the cell says so. */
function freeIndicator(el: HTMLElement | undefined, trace: ThreadTrace, sync: string, frame: number): HTMLElement {
    const o = trace.sync[frame]?.[sync];
    const name = o?.label ?? sync;
    const out = el ?? threadIndicator(trace, { thread: '', sync, kind: o?.kind ?? 'mutex', rel: 'waiting' });
    out.style.removeProperty('--thread');
    out.dataset.rel = 'free';
    out.querySelector('.thread-ind-name')!.textContent = name;
    const permits = o?.kind === 'semaphore' && o.count != null ? ` ${o.count}/${o.size}` : '';
    out.querySelector('.thread-ind-pill')!.textContent = `🔓 free${permits}`;
    out.title = `${name} is free: no thread has acquired it or waits for it`;
    out.setAttribute('aria-label', out.title);
    return out;
}

/** A thread's latest access to an unguarded shared value: a write drawn full (✎), a read subtle (◦), an atomic update
 *  as one change (⟳); an access made before this frame is quieter than one made at it. */
const ACCESS_WORD = { read: ['◦', 'read', 'read'], write: ['✎', 'wrote', 'wrote'], update: ['⟳', 'updated', 'atomically updated'] } as const;
function accessIndicator(el: HTMLElement | undefined, trace: ThreadTrace, a: Access, frame: number): HTMLElement {
    const out = el ?? threadIndicator(trace, { thread: a.thread, sync: '', kind: 'access', rel: 'acquired' });
    out.style.setProperty('--thread', trace.color(a.thread));
    out.dataset.rel = 'access';out.dataset.access = a.kind;
    out.classList.toggle('past', a.frame < frame);
    out.querySelector('.thread-ind-name')!.textContent = trace.name(a.thread);
    const [icon, word, long] = ACCESS_WORD[a.kind];
    out.querySelector('.thread-ind-pill')!.textContent = `${icon} ${word}`;
    out.title = `${trace.name(a.thread)} ${long} it ${a.frame === frame ? 'at this frame' : `at frame ${a.frame}`}`;
    out.setAttribute('aria-label', out.title);
    return out;
}

/** Threads read and write the value with no lock: a warning, so the column says why nothing is acquired. */
function unguardedIndicator(el: HTMLElement | undefined): HTMLElement {
    const out = el ?? document.createElement('span');
    out.className = 'thread-ind thread-ind-unguarded';out.dataset.rel = 'unguarded';
    out.textContent = '⚠ no lock';
    out.title = 'Several threads read and write this value and no lock guards it: their steps can interleave (a race)';
    out.setAttribute('aria-label', out.title);
    return out;
}

export function showIndicators(host: HTMLElement, trace: ThreadTrace, rels: readonly Relation[], frame: number, guards: readonly string[] = [],
    accesses: readonly Access[] = [], guarded = true): boolean {
    const have = new Map<string, HTMLElement>();
    host.querySelectorAll<HTMLElement>(':scope > .thread-ind').forEach(el => have.set(el.dataset.key ?? '', el));
    const owner = (sync: string) => trace.sync[frame]?.[sync]?.owner ?? undefined;
    let prev: HTMLElement | null = null;
    for (const r of rels) {
        const key = keyOf(r);
        let el = have.get(key);
        if (el) {
            have.delete(key);
            const was = el.dataset.rel;
            updateIndicator(el, trace, r, owner(r.sync) ?? undefined);
            // Waiting → acquired (or back): flash once, so the change reads as a transition, not a redraw.
            if (was !== r.rel) { const it = el;it.classList.remove('changed');void it.offsetWidth;it.classList.add('changed');setTimeout(() => it.classList.remove('changed'), 700); }
        }
        else { el = threadIndicator(trace, r, owner(r.sync) ?? undefined);el.dataset.key = key; }
        // In order: acquired first, then waiting, each in the threads' order.
        if (prev ? prev.nextElementSibling !== el : host.firstElementChild !== el) prev ? prev.after(el) : host.prepend(el);
        prev = el;
    }
    // Each guard nothing relates to now: shown free, so an empty cell never looks like a missing one.
    for (const g of guards) {
        if (rels.some(r => r.sync === g)) continue;
        const key = `|${g}`;
        const el = freeIndicator(have.get(key), trace, g, frame);
        have.delete(key);el.dataset.key = key;
        if (prev ? prev.nextElementSibling !== el : host.firstElementChild !== el) prev ? prev.after(el) : host.prepend(el);
        prev = el;
    }
    // An unguarded shared value: each thread's latest access, and a warning while any of them is a plain read or write.
    const place = (key: string, el: HTMLElement) => {
        have.delete(key);el.dataset.key = key;
        if (prev ? prev.nextElementSibling !== el : host.firstElementChild !== el) prev ? prev.after(el) : host.prepend(el);
        prev = el;
    };
    if (!guarded && accesses.some(a => a.kind !== 'update')) place('|unguarded', unguardedIndicator(have.get('|unguarded')));
    for (const a of accesses) {
        const key = `${a.thread}|access`, old = have.get(key);
        const changed = !!old && (old.dataset.access !== a.kind || old.classList.contains('past') !== (a.frame < frame));
        const el = accessIndicator(old, trace, a, frame);
        if (changed && a.frame === frame) { el.classList.remove('changed');void el.offsetWidth;el.classList.add('changed');setTimeout(() => el.classList.remove('changed'), 700); }
        place(key, el);
    }
    have.forEach(el => el.remove());
    return rels.length > 0 || guards.length > 0 || accesses.length > 0;
}
