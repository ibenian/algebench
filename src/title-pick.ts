// A short pick list under a control in the title bar: the scenes of the lesson under the › before the scene title,
// the steps of the scene under the one before the step title. One open at a time; a click outside, Esc or a pick
// closes it.
//
// Typing searches it: a number matches the rows whose number starts with it, words the rows whose title holds them;
// the matching digits and text are marked, the other rows dimmed. Enter opens the row a number names, the only match,
// or the row in focus; ↑/↓ move between the matches while there is a search, along the whole list otherwise.
// Backspace takes a character back; Esc clears the search, then closes.

export interface PickItem { html: string; title?: string; current?: boolean }

let open: {el: HTMLElement; anchor: HTMLElement; close: () => void} | null = null;

export function isPickOpenFor(anchor: HTMLElement): boolean { return open?.anchor === anchor; }

export function closePick(): void { open?.close(); }

/** What `query` matches among rows titled `texts` (numbered from 1): the rows whose number starts with it (when it is
 *  a number) or whose title holds it (case and accents aside), and the row a number names exactly (-1 for none). An
 *  empty query matches none; null when it matches no row, so the character that made it is refused. */
export function searchRows(query: string, texts: string[]): {rows: number[]; exact: number} | null {
    const q = fold(query.trim());
    if (!q) return {rows: [], exact: -1};
    const numeric = /^[1-9]\d*$/.test(q);
    const rows = texts.flatMap((t, i) => (numeric && String(i + 1).startsWith(q)) || fold(t).includes(q) ? [i] : []);
    if (!rows.length) return null;
    const n = numeric ? Number(q) : 0;
    return {rows, exact: n >= 1 && n <= texts.length ? n - 1 : -1};
}

/** `text` as HTML with each place it holds `query` marked (case and accents aside). */
export function markMatches(text: string, query: string): string {
    const q = fold(query.trim()), folded = fold(text);
    if (!q) return esc(text);
    let out = '', at = 0;
    for (let i = folded.indexOf(q); i >= 0; i = folded.indexOf(q, at)) {
        out += esc(text.slice(at, i)) + `<mark>${esc(text.slice(i, i + q.length))}</mark>`;
        at = i + q.length;
    }
    return out + esc(text.slice(at));
}

// Lower case with accents dropped, keeping every character in place (so a match's index is the same in `text`).
const fold = (s: string): string => [...s].map(c => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()[0] ?? c).join('');
const esc = (s: string): string => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]!);

export function openPick(anchor: HTMLElement, label: string, items: PickItem[], onPick: (i: number) => void): void {
    closePick();
    if (!items.length || !anchor.getClientRects().length) return;   // nothing to pick, or its › isn't on screen
    const el = document.createElement('div');el.className = 'title-pick';el.setAttribute('role', 'listbox');el.setAttribute('aria-label', label);
    const search = document.createElement('div');search.className = 'title-pick-search';search.textContent = 'Type to search, or a number';
    el.append(search);
    const texts = items.map(it => it.title ?? '');
    const rows = items.map((it, i) => {
        const b = document.createElement('button');b.type = 'button';b.className = 'title-pick-item';b.setAttribute('role', 'option');
        b.innerHTML = `<span class="title-pick-num">${i + 1}</span><span class="title-pick-text">${it.html}</span>`;
        if (it.title) b.title = it.title;
        if (it.current) {b.classList.add('current');b.setAttribute('aria-selected', 'true');}
        b.addEventListener('click', (e) => {e.stopPropagation();pick(i);});
        el.append(b);
        return b;
    });
    document.body.append(el);
    const r = anchor.getBoundingClientRect(), margin = 8;
    el.style.left = `${Math.max(margin, Math.min(r.left, window.innerWidth - el.offsetWidth - margin))}px`;
    el.style.top = `${r.bottom + 4}px`;
    el.style.maxHeight = `${Math.max(120, window.innerHeight - r.bottom - 4 - margin)}px`;
    anchor.setAttribute('aria-expanded', 'true');
    const cur = rows.find(b => b.classList.contains('current')) ?? rows[0]!;
    cur.scrollIntoView({block: 'center'});cur.focus();
    const onDown = (e: MouseEvent) => {if (!el.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();};
    const pick = (i: number) => {close();onPick(i);};
    const go = (i: number) => {rows[i]!.focus();rows[i]!.scrollIntoView({block: 'nearest'});};

    let query = '', found: number[] = [], exact = -1;
    /** Search for `next`: mark what matches, dim the rest, and move to the row it names or its first match. */
    const setQuery = (next: string): boolean => {
        const got = searchRows(next, texts);
        if (!got) return false;
        query = next;found = got.rows;exact = got.exact;
        const on = !!query.trim(), numeric = /^[1-9]\d*$/.test(query.trim());
        search.textContent = on ? query : 'Type to search, or a number';
        search.classList.toggle('on', on);
        rows.forEach((b, i) => {
            const hit = found.includes(i), num = String(i + 1), q = query.trim();
            b.querySelector<HTMLElement>('.title-pick-num')!.innerHTML =
                hit && numeric && num.startsWith(q) ? `<mark>${q}</mark>${num.slice(q.length)}` : num;
            b.querySelector<HTMLElement>('.title-pick-text')!.innerHTML = on && hit ? markMatches(texts[i]!, q) : items[i]!.html;
            b.classList.toggle('typed', i === exact || (found.length === 1 && i === found[0]));
            b.classList.toggle('typed-miss', on && !hit);
        });
        if (on) go(exact >= 0 ? exact : found[0]!);
        return true;
    };
    const onKey = (e: KeyboardEvent) => {
        // The list's keys are its own: the app's shortcuts (←/→ and letters step the lesson) must not see them.
        if (e.key !== 'Tab') e.stopPropagation();
        const at = rows.indexOf(document.activeElement as HTMLButtonElement);
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && (query || e.key !== ' ')) {
            e.preventDefault();
            setQuery(query + e.key);   // a character that leaves nothing matching is left out
            return;
        }
        if (e.key === 'Backspace' && query) {e.preventDefault();setQuery(query.slice(0, -1));return;}
        if (e.key === 'Enter') {
            const only = exact >= 0 ? exact : found.length === 1 ? found[0]! : -1;
            if (only >= 0) {e.preventDefault();pick(only);}
            return;   // else the row in focus takes it, as a button
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            if (query) setQuery('');else {close();anchor.focus();}
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            if (found.length) {   // between the matches, round the end
                const k = found.indexOf(at);
                go(found[k < 0 ? 0 : (k + step + found.length) % found.length]!);
            } else go(Math.max(0, Math.min(rows.length - 1, (at < 0 ? rows.indexOf(cur) : at) + step)));
        }
    };
    function close() {
        el.remove();anchor.setAttribute('aria-expanded', 'false');
        document.removeEventListener('mousedown', onDown, true);el.removeEventListener('keydown', onKey);window.removeEventListener('resize', close);
        if (open?.el === el) open = null;
    }
    document.addEventListener('mousedown', onDown, true);el.addEventListener('keydown', onKey);window.addEventListener('resize', close);
    open = {el, anchor, close};
}
