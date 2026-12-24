/** Use the same controls as the learner, including follow, expression and reset buttons. */
export function cameraButtons(root: ParentNode = document) {
    return Array.from(root.querySelectorAll<HTMLButtonElement>('#camera-buttons .cam-btn[data-view]'))
        .filter(b => !b.disabled && !b.hidden)
        .map(button => ({
            button, key: button.dataset.view ?? '',
            name: button.dataset.viewName || button.textContent?.trim() || button.dataset.view || '',
        }));
}

const normalize = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, ' ');

export function chooseCamera(request: string, root: ParentNode = document) {
    const views = cameraButtons(root);
    const match = views.find(v => v.name === request) ??
        views.find(v => normalize(v.name) === normalize(request) || normalize(v.key) === normalize(request));
    if (!match) throw new Error(`Unknown view. Choose one of: ${views.map(v => v.name).join(', ')}.`);
    const b = match.button;
    // The UI toggles tracking when clicked twice. A voice command selects it.
    if (!(b.classList.contains('cam-btn-follow') && b.classList.contains('active'))) b.click();
    return match;
}

/** The lock can be armed even before a follow camera is selected. */
export function angleLock(action?: unknown, root: ParentNode = document) {
    const button = root.querySelector<HTMLButtonElement>('#follow-angle-lock-toggle');
    if (!button || button.disabled || button.hidden) return undefined;
    const enabled = () => button.classList.contains('active');
    if (action !== undefined) {
        if (action !== 'on' && action !== 'off' && action !== 'toggle') throw new Error('Use angle_lock on, off or toggle.');
        const wanted = action === 'toggle' ? !enabled() : action === 'on';
        if (enabled() !== wanted) button.click();
        if (enabled() !== wanted) throw new Error('Angle Lock did not change.');
    }
    return { enabled: enabled(), following: button.classList.contains('cam-active') };
}
