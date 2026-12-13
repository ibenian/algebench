// A short pick list under a control in the title bar: the scenes of the lesson under the › before the scene title,
// the steps of the scene under the one before the step title. One open at a time; a click outside, Esc or a pick
// closes it. ↑/↓ move, Enter picks. Typing a number colours the digits it matches in the rows' numbers and moves to
// the row it names; Enter then goes there (Backspace takes a digit back).

export interface PickItem { html: string; title?: string; current?: boolean }

let open: {el: HTMLElement; anchor: HTMLElement; close: () => void} | null = null;

export function isPickOpenFor(anchor: HTMLElement): boolean { return open?.anchor === anchor; }

export function closePick(): void { open?.close(); }

/** What `typed` ("1", "14") matches among `count` numbered rows: the rows whose number starts with it, and the row
 *  it names exactly (-1 for none); null when it is no number or matches no row, so the digit that made it is refused. */
export function typedMatch(typed: string, count: number): {rows: number[]; exact: number} | null {
    if (!/^[1-9]\d*$/.test(typed)) return null;
    const rows: number[] = [];
    for (let i = 0; i < count; i++) if (String(i + 1).startsWith(typed)) rows.push(i);
    if (!rows.length) return null;
    const n = Number(typed);
    return {rows, exact: n <= count ? n - 1 : -1};
}

export function openPick(anchor: HTMLElement, label: string, items: PickItem[], onPick: (i: number) => void): void {
    closePick();
    if (!items.length || !anchor.getClientRects().length) return;   // nothing to pick, or its › isn't on screen
    const el = document.createElement('div');el.className = 'title-pick';el.setAttribute('role', 'listbox');el.setAttribute('aria-label', label);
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
    let typed = '', exact = -1;
    /** Colour the typed digits in every number they start, and move to the row they name. */
    const showTyped = (next: string) => {
        const got = next ? typedMatch(next, rows.length) : {rows: [], exact: -1};
        if (!got) return false;
        typed = next;exact = got.exact;
        rows.forEach((b, i) => {
            const num = b.querySelector<HTMLElement>('.title-pick-num')!, text = String(i + 1), hit = got.rows.includes(i);
            num.innerHTML = hit ? `<mark>${text.slice(0, typed.length)}</mark>${text.slice(typed.length)}` : text;
            b.classList.toggle('typed', i === exact);
            b.classList.toggle('typed-miss', !!typed && !hit);
        });
        if (exact >= 0) {rows[exact]!.focus();rows[exact]!.scrollIntoView({block: 'nearest'});}
        return true;
    };
    const onKey = (e: KeyboardEvent) => {
        const at = rows.indexOf(document.activeElement as HTMLButtonElement);
        if (/^\d$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            showTyped(typed + e.key);   // a digit that makes no row's number is left out
            return;
        }
        if (e.key === 'Backspace' && typed) {e.preventDefault();showTyped(typed.slice(0, -1));return;}
        if (e.key === 'Enter' && exact >= 0) {e.preventDefault();pick(exact);return;}
        if (e.key === 'Escape') {e.preventDefault();close();anchor.focus();}
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            rows[Math.max(0, Math.min(rows.length - 1, (at < 0 ? rows.indexOf(cur) : at) + (e.key === 'ArrowDown' ? 1 : -1)))]!.focus();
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
