import { focusStatus, focusTarget } from '/live-voice/focus.js';
import { viewportButtons } from '/live-voice/viewport.js';
import { angleLock, cameraButtons } from '/live-voice/camera-views.js';
/**
 * What the live voice is told of the app: the lesson when a session opens, and one section at a time when it asks
 * (its `get_status` tool). Built from the chat's own context snapshot, cut down: a live session keeps all it reads for
 * its whole length, so everything here has a limit.
 */
const OUTLINE_MAX = 7_000;
const LESSON_MAX = 20_000;   // the server's limit for the whole (AppSessionRequest)
const STEP_MAX = 220;

const clip = (text: string, max: number) => text.length <= max ? text : `${text.slice(0, max - 1)}…`;

/** `value` itself when small enough, else the start of its JSON. */
function limited(value: unknown, max: number): unknown {
    if (value === undefined || value === null) return undefined;
    const json = JSON.stringify(value);
    return json.length <= max ? value : clip(json, max);
}

const known = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));

/** The lesson's scenes and steps by number. */
export function outline(ctx: AlgeBenchChatContext): string {
    const lines: string[] = [];
    for (const scene of ctx.sceneTree ?? []) {
        lines.push(`Scene ${scene.sceneNumber}: ${scene.title}`);
        for (const step of scene.steps ?? []) {
            lines.push(`  Step ${step.stepNumber}: ${step.title}`);
        }
    }
    return clip(lines.join('\n'), OUTLINE_MAX);
}

/** What a step's elements are called, the unnamed left out. */
const names = (elements: unknown): string[] => (Array.isArray(elements) ? elements as { label?: unknown; id?: unknown }[] : [])
    .map(e => e.label || e.id).filter((n): n is string => typeof n === 'string').slice(0, 10).map(n => clip(n, 40));

/** The run the scene plays, if it has one: where its trace slider (the player under the scene) stands, and the state of
 *  things at that moment. */
export function runStatus(ctx: AlgeBenchChatContext): Record<string, unknown> {
    const { playback, simulationState } = ctx.runtime ?? {};
    return known({
        trace: playback && { slider: playback.slider, at: playback.value, first: playback.min, last: playback.max },
        state: simulationState ? clip(simulationState, 3000) : undefined,
    });
}

/** Where the learner is and what is there. Step 0 is the scene before any step. */
export function sceneStatus(ctx: AlgeBenchChatContext): Record<string, unknown> {
    const rt = ctx.runtime ?? {}, scene = ctx.sceneTree?.find(s => s.sceneNumber === ctx.sceneNumber);
    const views = typeof document === 'undefined' ? undefined : cameraButtons();
    const steps = scene?.steps ?? [], step = rt.stepNumber ?? 0;
    const sliders = Object.entries(rt.sliders ?? {}).filter(([, s]) => Number.isFinite(s.value))
        .map(([id, s]) => ({ id, label: s.label ?? id, value: s.value, min: s.min, max: s.max }));
    return known({
        lesson: ctx.lessonTitle, scene: ctx.sceneNumber, of_scenes: ctx.totalScenes, scene_title: scene?.title,
        step, of_steps: steps.length, step_title: steps[step - 1]?.title,
        shows: clip(rt.currentCaption || steps[step - 1]?.description || '', 1200) || undefined,
        // Every step of the scene, told apart: what each is about and what it puts on screen.
        steps: steps.map((st, i) => known({
            step: st.stepNumber, title: st.title, ...(st.stepNumber === step ? { learner_is_here: true } : {}),
            about: clip(st.description, STEP_MAX), adds: names(ctx.currentScene?.steps?.[i]?.add),
        })),
        viewport_buttons: typeof document === 'undefined' ? undefined : viewportButtons(),
        sliders, '3d_camera_views': views?.map(v => v.name) ?? rt.cameraViews,
        angle_lock: typeof document === 'undefined' ? undefined : angleLock(),
        active_3d_camera: views?.find(v => v.button.classList.contains('active'))?.name,
        visible: rt.visibleElements?.slice(0, 30).map(e => clip(e.label, 60)),
        values_on_screen: rt.screenValues?.slice(0, 20).map(v => clip(v, 120)),
        ...runStatus(ctx),
        viewing: rt.userViewing,
    });
}

/** What else is on screen beside the scene: the document, the code, diagrams, animations, the notebook and the rest.
 *  Only what is there now. `looking`: the title of the diagram in front of the learner, told first. */
export function screenStatus(ctx: AlgeBenchChatContext, looking = ''): Record<string, unknown> {
    const rt = ctx.runtime ?? {}, code = rt.activeCode, markdown = ctx.currentScene?.markdown;
    const attention = focusStatus(ctx);
    if (attention.focus === 'Type Along') return { attention };
    const isIt = (d: { title?: string; diagram: unknown }) => !!looking && (d.title || (d.diagram as { title?: unknown } | null)?.title) === looking;
    return known({
        attention, document: typeof markdown === 'string' ? clip(markdown, 3000) : undefined,
        code: code && known({
            file: code.path, section: code.section?.title, running_now: code.lines.map(l => `${l.line}: ${clip(l.text, 200)}`),
            source: `from line ${code.scope.from}:\n${clip(code.scope.source, 2500)}`,
        }),
        diagrams: [...rt.structure?.visible ?? []].sort((a, b) => Number(isIt(b)) - Number(isIt(a))).slice(0, 3).map(d => limited(d, 2000)),
        // Not on screen: only where the learner can open them.
        other_diagrams: rt.structure?.available.slice(0, 5).map(d => limited(d, 200)),
        animations: rt.animations?.map(a => ({ title: a.title, now: clip(a.brief, 1200) })),
        proof: limited(rt.proof, 2000),
        code_derivation: limited(rt.codeDerivations, 1000),
        notebook: limited(rt.notebook, 1500),
        knowledge_graph: rt.knowledgeGraph?.open ? limited(rt.knowledgeGraph, 1500) : undefined,
        math_graph: rt.graphPanel?.open ? limited(rt.graphPanel, 1500) : undefined,
    });
}

/** The lesson as the session starts with it. */
export function lessonText(ctx: AlgeBenchChatContext): string {
    if (focusTarget() === 'typealong') return clip(JSON.stringify({ attention: focusStatus(ctx) }), LESSON_MAX);
    const { '3d_camera_views': views, active_3d_camera, angle_lock, viewport_buttons, ...scene } = sceneStatus(ctx);
    if (!ctx.lessonTitle && !ctx.sceneTree?.length && !views) return '';
    // Keep the current camera choices before a potentially very long outline.
    const { attention, ...screen } = screenStatus(ctx);
    const cameras = JSON.stringify({ attention, '3d_camera_views': views, active_3d_camera, angle_lock, viewport_buttons });
    return clip(`${ctx.lessonTitle ?? 'Untitled lesson'}\n${cameras}\n\n${outline(ctx)}\n\nNow, as the session starts:\n${JSON.stringify({ ...scene, ...screen })}`, LESSON_MAX);
}

/** The chat's last messages: the newest, what is usually asked about, at more length. `mine`: whether the live voice wrote it. */
export function chatStatus({ messages, working, failure }: AlgeBenchChatStatus, mine: (text: string) => boolean = () => false): Record<string, unknown> {
    return {
        still_working: working,
        ...(failure ? { last_request_failed: clip(failure, 500) } : {}),
        messages: messages.map((m, i) => ({ from: m.role !== 'user' ? 'Presenter (the tutor)' : mine(m.text) ? 'you, for the learner' : 'learner', text: clip(m.text, i === messages.length - 1 ? 3000 : 500) })),
    };
}
