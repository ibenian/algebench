/**
 * A chat read at its bottom stays there: whatever makes its newest message grow, or the chat itself smaller (suggestions
 * under it, a pane resized), the end of that message stays in view. Scrolled up to read back, it stays put.
 */
export function stayAtBottom(box: HTMLElement): void {
    let pinned = true, top = box.scrollTop;
    box.addEventListener('scroll', () => {
        // Left only by going up: the chat getting smaller also leaves its end out of view, but that is what this is for.
        if (box.scrollTop + box.clientHeight >= box.scrollHeight - 24) pinned = true;
        else if (box.scrollTop < top) pinned = false;
        top = box.scrollTop;
    }, {passive: true});
    const keep = () => { if (pinned && box.clientHeight) box.scrollTop = box.scrollHeight; };
    new ResizeObserver(keep).observe(box);
    // Something opened further up in the chat is not the newest message growing.
    new MutationObserver(changes => { if (changes.some(c => c.target === box || box.lastElementChild?.contains(c.target))) keep(); })
        .observe(box, {childList: true, subtree: true, characterData: true});
}
