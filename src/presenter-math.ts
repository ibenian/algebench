/**
 * The math in a presenter note: setting $...$ by KaTeX as it is typed, and finding the formulas in text where the
 * model wrote LaTeX without the dollar signs. Pure, so it can be tested without a page.
 */
export const esc = (t: string) => t.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]!));
export type Katex = {renderToString(t: string, o: object): string};
/**
 * Plain text holding LaTeX commands the model wrote without $...$ ("temps[2]=75 \\ge temps[3]=71"): its formula runs
 * (words with a command, a digit, a bracket or an operator, and single letters) set as math, the words between as text.
 */
export function strayMath(plain: string, katex?: Katex): string {
    // A sign standing alone counts as math too, in whichever dash it was typed: a formula must not be cut at its
    // minus ("\\frac{10 − 1}{10}"). Inside a word a hyphen is just a hyphen ("rate-limit").
    const mathy = (w: string) => /\\[A-Za-z]|[\d=<>^_[\](){}+*|]/.test(w) || /^[A-Za-z]$/.test(w) || /^[-−–/÷×·]+$/.test(w);
    // Braces still open across a word: whatever comes before they close is inside the same formula.
    const depth = (t: string) => [...t].reduce((d, c, i) => c === '{' && t[i - 1] !== '\\' ? d + 1 : c === '}' && t[i - 1] !== '\\' ? d - 1 : d, 0);
    let out = '', run: string[] = [], open = 0;
    const flush = () => { if (run.length) out += mathHtml(run.join(' '), true, katex);run = [];open = 0; };
    for (const part of plain.split(/(\s+)/)) {
        if (!part) continue;
        if (!part.trim()) { if (!run.length) out += esc(part);continue; }
        if (mathy(part) || open > 0) { run.push(part);open = Math.max(0, open + depth(part));continue; }
        const after = run.length > 0;
        flush();out += (after ? ' ' : '') + esc(part);
    }
    flush();
    return out;
}
/**
 * Math set by KaTeX. Being typed (`open`), it is set as far as it goes: a command still being spelled is left out
 * and the braces still open are closed, so `\frac{1}{2` already reads as a fraction.
 */
export function mathHtml(body: string, open: boolean, katex?: Katex): string {
    if (!katex) return esc(body);
    // A quote escaped as in a string (`\text{\'a\'}`): a plain quote. To KaTeX \' is an accent, and one with no
    // letter to sit on fails the whole formula.
    body = body.replace(/\\(['"])/g, '$1');
    const tries = [body];
    if (open) {
        let cut = body;
        for (let k = 0; k < 3; k++) cut = cut.replace(/\\(begin|end)\{[A-Za-z*]*$/, '').replace(/\\[A-Za-z]*$/, '').replace(/[\\^_]$/, '');
        // Nothing settable yet (a command still being spelled): nothing shows, rather than its letters.
        if (!cut.trim()) return '';
        const depth = [...cut].reduce((d, c, i) => c === '{' && cut[i - 1] !== '\\' ? d + 1 : c === '}' && cut[i - 1] !== '\\' ? Math.max(0, d - 1) : d, 0);
        // Environments still open (a matrix being typed, row by row) are ended too.
        const open = [...cut.matchAll(/\\(begin|end)\{([A-Za-z*]+)\}/g)].reduce<string[]>((stack, m) => {
            if (m[1] === 'begin') stack.push(m[2]!);else stack.pop();
            return stack;
        }, []);
        tries.push(cut + '}'.repeat(depth) + open.reverse().map(env => `\\end{${env}}`).join(''));
    }
    for (const t of tries) if (t) try { return katex.renderToString(t, {throwOnError: true, displayMode: false}); } catch { /* next */ }
    return `<span class="ai-note-raw">${esc(body)}</span>`;
}
