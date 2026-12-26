import { state } from '/state.js';
import { checkCamera, type Check } from '/live-voice/check.js';

export function verifyView(key: string): Check {
    const tracking = (state.followCamState ?? state.cameraExprState) as { viewKey?: string } | null;
    if (tracking) return { ok: tracking.viewKey === key, asked: key, now: tracking.viewKey };
    const goal = state.CAMERA_VIEWS[key], pos = state.camera?.position, target = state.controls?.target;
    if (!goal || !pos || !target || state.cameraAnimating) return { ok: false, asked: key, note: 'The 3D camera has not settled or tracking did not start.' };
    const distance = Math.hypot(pos.x - target.x, pos.y - target.y, pos.z - target.z);
    const position = checkCamera(goal.position, [pos.x, pos.y, pos.z], distance);
    if (!position.ok) return position;
    return checkCamera(goal.target, [target.x, target.y, target.z], distance);
}

export function verifyLock(wanted: boolean, requireFollow: boolean): Check {
    const following = !!state.followCamState;
    return { ok: state.followCamAngleLock === wanted && (!requireFollow || following),
        asked: wanted, now: { enabled: state.followCamAngleLock, following } };
}

/** Capture the intended change before clicking. Only a matching readback counts as success. */
export function observeButton(el: HTMLElement, active?: boolean): () => Check {
    const equals = (asked: unknown, read: () => unknown) => () => {
        const now = read();
        return { ok: now === asked, asked, now };
    };
    const directional = (read: () => number, direction: number) => {
        const before = read();
        return () => {
            const now = read();
            return { ok: (now - before) * direction > 0, asked: direction > 0 ? 'increase' : 'decrease', now };
        };
    };
    if (el.id === 'follow-angle-lock-toggle') {
        const wanted = !state.followCamAngleLock;
        return () => verifyLock(wanted, false);
    }
    if (el.id === 'settings-toggle') return equals(!active, () => {
        const panel = document.getElementById('settings-panel');
        return panel ? !panel.classList.contains('hidden') : undefined;
    });
    if (el.id === 'nav-play') return equals(!el.classList.contains('playing'), () => !!state.autoPlayTimer);
    if (el.id === 'nav-share') {
        const copied = el.classList.contains('copied');
        return equals(true, () => !copied && el.classList.contains('copied'));
    }
    if (el.id === 'nav-next' || el.id === 'nav-prev') {
        const scene = state.currentSceneIndex, step = state.currentStepIndex;
        const direction = el.id === 'nav-next' ? 1 : -1;
        return () => ({ ok: ((state.currentSceneIndex - scene) || (state.currentStepIndex - step)) * direction > 0,
            now: { scene: state.currentSceneIndex + 1, step: state.currentStepIndex + 1 } });
    }
    if (el.dataset.proj) return equals(el.dataset.proj, () => {
        const cam = state.camera as { isOrthographicCamera?: boolean; isPerspectiveCamera?: boolean } | null;
        return cam?.isOrthographicCamera ? 'orthographic' : cam?.isPerspectiveCamera ? 'perspective' : undefined;
    });
    if (el.dataset.param && el.dataset.dir) {
        const param = el.dataset.param as keyof typeof state.displayParams;
        return directional(() => Number(state.displayParams[param]), el.dataset.dir === '+' ? 1 : -1);
    }
    if (el.classList.contains('slider-play-btn')) return equals(el.title === 'Play animation',
        () => state.sceneSliders[el.dataset.sliderId ?? '']?._loopPlaying ?? false);
    if (active !== undefined) return equals(String(!active), () => el.isConnected ?
        el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked') ?? el.getAttribute('aria-expanded') : null);
    const action = el.getAttribute('aria-label');
    if (action === 'Play execution' || action === 'Pause execution')
        return equals(action === 'Play execution' ? 'Pause execution' : 'Play execution', () => el.getAttribute('aria-label'));
    if (action === 'Next execution state' || action === 'Previous execution state')
        return directional(() => Number.parseInt(document.querySelector('#state-player output')?.textContent ?? ''), action.startsWith('Next') ? 1 : -1);
    return () => ({ ok: false, note: 'The action has no verifiable result. Do not report success.' });
}
