import '/language.js';   // first, so every API request carries the AI's language
import { setupStepPlayer } from '/step-player.js';
import { setupFocusCamera } from '/focus-camera.js';
import { setupCodePanel } from '/code-panel.js';
import { setupNotebook } from '/notebook/view.js';
import { setupCodePractice } from '/code-practice.js';
import { setupPresenter } from '/presenter.js';
import { setupChatSettings } from '/chat-settings.js';
import { setupInvite } from '/invite-ui.js';
import { setupLiveVoice } from '/live-voice/button.js';
// ============================================================
// main.js — Application entry point (DOMContentLoaded).
// Wires all modules together and exposes globals for chat.js
// compatibility (chat.js references bare global names).
// ============================================================

import { state } from '/state.js';
import { initMathBox, animateCamera, setupRollDrag, setupProjectionToggle, setupTrackpadPan,
         applyCanvasClearColor, startCameraSettleWatch } from '/camera.js';
import { animateSlider } from '/sliders.js';
import { setupDragDrop, setupFilePicker, setupScenesDropdown, setupTitleBarKeys, setupVideoExportControls,
         loadBuiltinScenesList, loadInitialSceneFromQuery } from '/ui.js';
import { setupSettingsPanel, initLightControls, setupPanelResize, setupExplainToggle,
         setupDocSpeakButtons, setupCaptionDrag, setupSceneDescDrag, setupBoardOverlays, setupCamStatusPopup, setupAboutPopup,
         getAllElements, addInfoOverlay, removeAllInfoOverlays, updateInfoOverlays,
         setBuildSceneTreeFn } from '/overlay.js';
import { setupTensorCellPop } from '/tensor-slider-pop.js';
import { setupFollowAngleLockToggle } from '/follow-cam.js';
import { dataCameraToWorld, worldCameraToData } from '/coords.js';
import { navigateTo, setupSceneDock, loadScene, loadLesson, isLessonFormat,
         updateDockVisibility } from '/scene-loader.js';
import { buildSceneTree } from '/context-browser.js';
import { setupJsonViewer, setupContextStatusPopup } from '/json-browser.js';
import { renderMarkdown, renderKaTeX } from '/labels.js';
import { setupProofPanel, navigateProof, loadProof, getProofContext, refreshProofPanel } from '/proof.js';
import { captureViewState, applyViewState, setupViewSync, setupShareButton } from '/view-state-bridge.js';
import { planBootDone, setupPlanUi } from '/plan-ui.js';
import { setupSideSections } from '/side-sections.js';
import { setupPopstateListener } from '/nav-history.js';
import { setupObjectPicker } from '/object-picker.js';
import { installGlossaryTooltip } from '/glossary.js';
import { resolveVisual } from '/visual-resolver.js';
import { setupKnowledgeGraph } from '/graph-explorer/knowledge-app.js';
import { AI_ICON, USER_ICON } from '/icons.js';
import { applyTheme, initialTheme, wireThemeToggle } from '/theme.js';

// Expose the shared chat-avatar icons on window for src/chat.ts to read. Set at
// module-eval, well before any message renders; chat falls back to emoji if this
// is somehow absent. (chat was a classic script until phase 4e; it is a module
// now, but this stays a window handoff until #406 replaces the flat globals.)
window.algebenchIcons = { ai: AI_ICON, user: USER_ICON };

// Domain library registry — scripts under static/domains/<name>/index.js self-register here.
window.AlgeBenchDomains = window.AlgeBenchDomains || {
    _registry: {},
    register(name, functions) {
        this._registry[name] = functions;
        console.log(`[domains] registered: ${name} (${Object.keys(functions).join(', ')})`);
    },
};

// Wire the build-scene-tree function into overlay.js for use in updateStatusBar
setBuildSceneTreeFn(buildSceneTree);

document.addEventListener('DOMContentLoaded', async () => {
    applyTheme(initialTheme());
    wireThemeToggle(document.getElementById('btn-theme'),
                    { onChange: () => applyCanvasClearColor() });
    initMathBox();
    startCameraSettleWatch();
    setupObjectPicker();
    setupRollDrag(document.getElementById('mathbox-container'));
    setupTrackpadPan();
    setupDragDrop();
    setupFilePicker();
    setupScenesDropdown();
    setupTitleBarKeys();
    setupVideoExportControls();
    setupSettingsPanel();
    initLightControls();
    setupProjectionToggle();
    setupPanelResize();
    setupExplainToggle();
    setupFollowAngleLockToggle();
    setupDocSpeakButtons();
    setupProofPanel();
    setupSceneDock();
    setupCodePanel();
    setupNotebook();
    setupCodePractice();
    setupPresenter();
    setupChatSettings();
    setupInvite();
    setupLiveVoice();   // after the session strip, which it stands beside
    setupFocusCamera();   // before the player, whose toggle shows the remembered setting
    setupStepPlayer();
    setupCaptionDrag();
    setupSceneDescDrag();
    setupBoardOverlays();
    installGlossaryTooltip();
    setupTensorCellPop();
    setupJsonViewer();
    setupContextStatusPopup();
    setupCamStatusPopup();
    setupAboutPopup();
    setupKnowledgeGraph();
    // Deeplink sync must be live before the initial scene loads so the URL
    // reflects navigation, and applyViewState exists before ui.js calls it.
    setupViewSync();
    setupShareButton();
    setupSideSections();
    setupPopstateListener(applyViewState);
    // After the view sync, before the first load: the plan follows navchange events.
    // Its stored plans load alongside the scene (not delaying it), but booting
    // only ends once both are in, so the restored walk is checked against the
    // loaded view.
    const planReady = setupPlanUi();
    loadBuiltinScenesList();
    await loadInitialSceneFromQuery();
    await planReady;
    planBootDone();
});

// ============================================================
// Global exports for chat.js compatibility.
// chat.js accesses these as bare globals (not window.X), which
// works because ES module globals are not automatically exposed
// to the global scope. We assign them explicitly here.
// ============================================================

// Rendering helpers — chat.js uses these as bare globals
window.renderMarkdown = renderMarkdown;
window.renderKaTeX = renderKaTeX;

// Navigation
window.navigateTo = navigateTo;
window.animateCamera = animateCamera;
window.buildSceneTree = buildSceneTree;
window.addInfoOverlay = addInfoOverlay;
window.removeAllInfoOverlays = removeAllInfoOverlays;
window.updateInfoOverlays = updateInfoOverlays;
// Cast: chat's declared view of this global (globals.d.ts) is looser than
// overlay's implementation — it passes the open-bag AlgeBenchSceneSpec where
// overlay declares OverlayScene, and reads back AlgeBenchElementSpec rather
// than the schema's Element. Untyped JS papered the two views over; publishing
// under chat's contract keeps every reader compiling against what it expects.
window.getAllElements = getAllElements as unknown as typeof window.getAllElements;
window.loadLesson = loadLesson;
window.loadScene = loadScene;
window.isLessonFormat = isLessonFormat;
window.updateDockVisibility = updateDockVisibility;
window.resolveVisual = resolveVisual;
window.animateSlider = animateSlider;
// Cast, same reason as getAllElements above: coords.ts takes and returns the
// Vec3 tuple, while chat calls these globals with a plain number[].
window.dataCameraToWorld = dataCameraToWorld as unknown as typeof window.dataCameraToWorld;
window.worldCameraToData = worldCameraToData as unknown as typeof window.worldCameraToData;

// Deeplinking — single entry point reused by ui.js init, popstate, and the
// future AI "jump to view" tool.
window.captureViewState = captureViewState;
window.applyViewState = applyViewState;

// Proof system
window.navigateProof = navigateProof;
window.loadProof = loadProof;
window.getProofContext = getProofContext;
window.refreshProofPanel = refreshProofPanel;

// State proxies — chat.js reads lessonSpec, currentSpec, currentSceneIndex,
// currentStepIndex, sceneSliders, and CAMERA_VIEWS as bare globals.
// We expose them as getters so chat.js always sees the current value.
Object.defineProperties(window, {
    lessonSpec: {
        get() { return state.lessonSpec; },
        set(v) { state.lessonSpec = v; },
        configurable: true,
    },
    currentSpec: {
        get() { return state.currentSpec; },
        set(v) { state.currentSpec = v; },
        configurable: true,
    },
    currentSceneIndex: {
        get() { return state.currentSceneIndex; },
        set(v) { state.currentSceneIndex = v; },
        configurable: true,
    },
    currentStepIndex: {
        get() { return state.currentStepIndex; },
        set(v) { state.currentStepIndex = v; },
        configurable: true,
    },
    sceneSliders: {
        get() { return state.sceneSliders; },
        set(v) { state.sceneSliders = v; },
        configurable: true,
    },
    CAMERA_VIEWS: {
        get() { return state.CAMERA_VIEWS; },
        set(v) { state.CAMERA_VIEWS = v; },
        configurable: true,
    },
    camera: {
        get() { return state.camera; },
        configurable: true,
    },
    controls: {
        get() { return state.controls; },
        configurable: true,
    },
    currentProjection: {
        get() { return state.currentProjection; },
        set(v) { state.currentProjection = v; },
        configurable: true,
    },
    elementRegistry: {
        get() { return state.elementRegistry; },
        configurable: true,
    },
    proofStepIndex: {
        get() { return state.proofStepIndex; },
        set(v) { state.proofStepIndex = v; },
        configurable: true,
    },
});
