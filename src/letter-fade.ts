/**
 * An AI's words written as they are said: each letter fades in, in the accent colour, and cools to the text's own, one after another. The text is laid out whole from the
 * start, in its final form, so no line moves as it comes. The fade is CSS (`.fade-letter`, static/style.css): nothing
 * moves, so it stays with reduced motion. Code, a formula or a picture in the text comes as one piece.
 */

/** How long one letter takes to fade in, the same as in `.fade-letter`. */
export const LETTER_FADE_MS = 800;

/** How long the rest of a text takes, all of it at once, when another one begins. */
const RUSH_MS = 300;
/** The texts being written now, and those whose rest came at once. */
const coming = new Set<HTMLElement>();
const rushed = new WeakSet<HTMLElement>();
export const isRushed = (root: HTMLElement): boolean => rushed.has(root);

const WHOLE = 'code, .katex, svg, img, .cp-verdict';
/** What is there to press, not to read: in place from the start. */
const CONTROLS = 'button, form, textarea, input, select, .cp-help, .cp-film-offer, .cp-quiz-controls';

/** When each piece of a text appears, in ms: the words in order, `perWord` apart, a word's letters spread over its time. */
export function letterTimes(text: string, firstWord: number, perWord: number): {text: string; at: number | null}[] {
    let word = firstWord;
    return text.split(/(\s+)/).filter(Boolean).flatMap<{text: string; at: number | null}>(part => {
        if (!part.trim()) return [{text: part, at: null}];
        const letters = [...part], start = word++ * perWord;
        return letters.map((l, i) => ({text: l, at: Math.round(start + i / letters.length * perWord)}));
    });
}

/** Set the letters of `root` to fade in from now on; the first piece of each word, to follow them by. */
export function fadeLetters(root: HTMLElement, perWord: number): HTMLElement[] {
    // One text is written at a time: whatever is still coming elsewhere is there at once.
    for (const other of [...coming]) if (other !== root && !other.contains(root) && !root.contains(other)) rushLetters(other);
    coming.add(root);rushed.delete(root);
    const words: HTMLElement[] = [];
    const piece = (node: HTMLElement, at: number) => { node.classList.add('fade-letter');node.style.animationDelay = `${at}ms`;return node; };
    const walk = (parent: Element) => {
        for (const node of [...parent.childNodes]) {
            if (node instanceof Element) {
                if (node.matches(CONTROLS)) continue;
                if (!node.matches(WHOLE)) walk(node);
                else words.push(piece(node as HTMLElement, words.length * perWord));
            } else if (node instanceof Text && node.data.trim()) {
                const out = document.createDocumentFragment();
                for (const {text, at} of letterTimes(node.data, words.length, perWord)) {
                    if (at === null) { out.append(text);continue; }
                    const letter = piece(document.createElement('span'), at);letter.textContent = text;out.append(letter);
                    if (at === words.length * perWord) words.push(letter);
                }
                node.replaceWith(out);
            }
        }
    };
    walk(root);
    return words;
}

/** All that is still to come of `root` fades in now, in one go. */
export function rushLetters(root: HTMLElement): void {
    coming.delete(root);
    if (rushed.has(root)) return;
    const letters = [...root.querySelectorAll<HTMLElement>('.fade-letter')];
    if (!letters.length) return;
    rushed.add(root);
    // All the letters' clocks began together, so the first one's tells how far the writing is.
    const now = Number(letters[0]!.getAnimations()[0]?.currentTime ?? 0);
    root.classList.remove('letters-held');root.classList.add('letters-rushed');
    for (const l of letters) if (parseFloat(l.style.animationDelay) > now) { l.style.animationDelay = `${now}ms`;l.style.animationDuration = `${RUSH_MS}ms`; }
    window.setTimeout(() => { if (rushed.has(root)) settleLetters(root); }, RUSH_MS + 20);
}

/** The text of `root` as it was before its letters were set apart; those still to come are there at once. */
export function settleLetters(root: HTMLElement): void {
    coming.delete(root);rushed.delete(root);root.classList.remove('letters-rushed');
    const parents = new Set<Node>();
    for (const letter of root.querySelectorAll<HTMLElement>('.fade-letter')) {
        if (letter.matches(WHOLE)) { letter.classList.remove('fade-letter');letter.style.animationDelay = letter.style.animationDuration = '';continue; }
        if (letter.parentNode) parents.add(letter.parentNode);
        letter.replaceWith(letter.textContent ?? '');
    }
    for (const p of parents) p.normalize();
}

/** Keep `dot` right after the last letter of `root` that has started to appear, from now until the returned function is called. */
export function dotAtFrontier(root: HTMLElement, dot: HTMLElement): () => void {
    const letters = [...root.querySelectorAll<HTMLElement>('.fade-letter')].map(node => ({node, at: parseFloat(node.style.animationDelay) || 0}));
    const start = performance.now();
    let k = -1, frame = 0;
    const go = () => {
        const before = k;
        while (letters[k + 1] && letters[k + 1]!.at <= performance.now() - start) k++;
        if (k !== before) {
            // Its place is worked out, not inserted among the letters: there it could break a word over two lines.
            const box = root.getBoundingClientRect(), at = [...letters[k]!.node.getClientRects()].at(-1);
            if (at) {
                // Right after the last letter, within its paragraph: after the paragraph it would bring its margin back, or a line of its own.
                if (!root.classList.contains('letters-on')) { root.classList.add('letters-on');letters.at(-1)!.node.after(dot); }
                // Measured on screen, set in the page's own pixels: a zoomed text size makes them differ.
                const zoom = box.width / root.offsetWidth || 1;
                Object.assign(dot.style, {left: `${(at.right - box.left) / zoom - root.clientLeft}px`, top: `${(at.top - box.top) / zoom - root.clientTop}px`, lineHeight: `${at.height / zoom}px`});
            }
        }
        if (k < letters.length - 1) frame = requestAnimationFrame(go);
    };
    go();
    return () => { cancelAnimationFrame(frame);root.classList.remove('letters-on');dot.removeAttribute('style'); };
}
