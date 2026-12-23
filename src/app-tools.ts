/**
 * The tools that move the view, run in the browser: the chat's replies call them (chat.ts), and so does the live voice
 * (live-voice/app.ts). Scenes and steps in the arguments are the agent's: scenes from 1, steps from 1 with 0 the base.
 */
import { findCamButton } from '/cam-buttons.js';

export function navigateToPlace(args: AlgeBenchChatToolArgs): void {
    // Agent uses 1-based scenes, 1-based steps (0=root)
    const agentScene = Math.round(Number(args.scene) || 1);
    const agentStep = args.step !== undefined ? Math.round(Number(args.step)) : 0;
    // Internal uses 0-based scenes, -1=root for steps
    const internalScene = agentScene - 1;
    const internalStep = agentStep - 1;
    const totalScenes = (typeof lessonSpec !== 'undefined' && lessonSpec && lessonSpec.scenes) ? lessonSpec.scenes.length : 0;
    const beforeScene = currentSceneIndex;
    const beforeStep = currentStepIndex;
    console.log('%c📍 navigate_to: %cagent: scene=' + agentScene + ' step=' + agentStep +
        ' → internal: scene=' + internalScene + ' step=' + internalStep +
        ' | before: scene=' + (beforeScene + 1) + ' step=' + (beforeStep + 1) +
        ' | totalScenes=' + totalScenes,
        'color: #ff8844; font-weight: bold', 'color: #ccc');
    if (internalScene < 0 || internalScene >= totalScenes) {
        console.error('📍 navigate_to REJECTED: scene ' + agentScene + ' out of bounds (1-' + totalScenes + ')');
    } else if (typeof navigateTo === 'function') {
        navigateTo(internalScene, internalStep);
        // Surface the scene the agent moved to: if the user is on the
        // full-screen Math view, switch back to Scenes (unless split).
        if (typeof window.algebenchEnsureSceneVisible === 'function') window.algebenchEnsureSceneVisible();
        console.log('%c📍 navigate_to result: %cnow at scene ' + (currentSceneIndex + 1) + ' step ' + (currentStepIndex + 1) +
            (currentSceneIndex === beforeScene && currentStepIndex === beforeStep ? ' ⚠️ NO CHANGE' : ''),
            'color: #ff8844; font-weight: bold', 'color: #ccc');
    }
}

export function moveCamera(args: AlgeBenchChatToolArgs): void {
    const viewName = args.view;
    // If a named view is specified, use it directly
    if (viewName && typeof CAMERA_VIEWS !== 'undefined') {
        const key = viewName.toLowerCase().replace(/\s+/g, '-');
        if (CAMERA_VIEWS[key]) {
            animateCamera(key, 800);
        } else {
            // Follow-cam and expr-camera views aren't in CAMERA_VIEWS;
            // activate them by clicking the matching camera button.
            const btn = findCamButton(key);
            if (btn) btn.click();
        }
    } else if (args.position || args.target) {
        const tgt = (args.target as number[] | undefined) || [0, 0, 0];
        let pos = args.position as number[] | undefined;
        const zoom = args.zoom;
        if (!pos && typeof camera !== 'undefined' && typeof controls !== 'undefined'
            && typeof worldCameraToData === 'function') {
            // Target-only: keep current camera offset, re-aim at new target
            const curPosData = worldCameraToData([camera!.position.x, camera!.position.y, camera!.position.z]);
            const curTgtData = worldCameraToData([controls!.target.x, controls!.target.y, controls!.target.z]);
            pos = [
                tgt[0]! + (curPosData[0]! - curTgtData[0]!),
                tgt[1]! + (curPosData[1]! - curTgtData[1]!),
                tgt[2]! + (curPosData[2]! - curTgtData[2]!),
            ];
        } else if (!pos) {
            pos = [tgt[0]!, tgt[1]! + 50, tgt[2]! + 50]; // fallback offset
        }
        if (pos) {
            // Direction vector from target to requested position
            const dx = pos[0]! - tgt[0]!, dy = pos[1]! - tgt[1]!, dz = pos[2]! - tgt[2]!;
            const dirLen = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
            if (zoom != null && zoom > 0) {
                // Explicit zoom: scale the requested distance
                const s = 1 / zoom;
                pos = [tgt[0]! + dx * s, tgt[1]! + dy * s, tgt[2]! + dz * s];
            }
        }
        if (typeof CAMERA_VIEWS !== 'undefined' && typeof animateCamera === 'function') {
            // Convert data-space coords to world-space (same as view buttons)
            const wPos = (typeof dataCameraToWorld === 'function') ? dataCameraToWorld(pos!) : pos!;
            const wTgt = (typeof dataCameraToWorld === 'function') ? dataCameraToWorld(tgt) : tgt;
            // Preserve the current up vector so orientation isn't flipped
            const sceneUp = (typeof camera !== 'undefined' && camera)
                ? [camera.up.x, camera.up.y, camera.up.z]
                : [0, 1, 0];
            CAMERA_VIEWS['__agent'] = { position: wPos, target: wTgt, up: sceneUp };
            animateCamera('__agent', 800);
        }
    }
}

export async function moveSliders(args: AlgeBenchChatToolArgs): Promise<void> {
    const values = args.values || {};
    const promises = Object.entries(values).map(([id, target]) =>
        typeof animateSlider === 'function'
            ? animateSlider(id, parseFloat(String(target)), 800)
            : Promise.resolve(false)
    );
    await Promise.all(promises);
}
