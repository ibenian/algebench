import { typeAlongNeedsPicture } from '/live-voice/type-along.js';
import { focusScene, focusTarget, focusStatus } from '/live-voice/focus.js';
import { pictureTargets, type PictureTarget } from '/live-voice/picture.js';
import { areaNamed, type Zoom } from '/live-voice/zoom.js';
import { verifyView, verifyLock } from '/live-voice/verify-view.js';
/**
 * What the live voice can do in AlgeBench: a handler for each tool the server declares (backend/live_voice.py
 * `app_tools`). Each answers with what is true after it ran, and throws what the model can act on when it cannot run:
 * the model sees nothing, and speaks from these answers.
 */
import { moveCamera, moveSliders, navigateToPlace } from '/app-tools.js';
import { pressViewportButton, viewportButtons } from '/live-voice/viewport.js';
import { zoomCurrentView } from '/camera.js';
import { angleLock, cameraButtons, chooseCamera } from '/live-voice/camera-views.js';
import { openChatPanel } from '/labels.js';
import { localTime } from '/local-time.js';
import { addressedMessage } from '/live-voice/chat-target.js';
import { SOLO_TOLD, setSolo, soloOn, voiceRoster, voiceStatus } from '/participants.js';
import { chatStatus, lessonText, runStatus, sceneStatus, screenStatus } from '/live-voice/app-context.js';
import { endOwn, ownAgain, ownKept, ownOpen, ownPresentation, ownStep, presenterOn, presenting, type CodeMode, type OwnStep } from '/presenter.js';
import { FILM_MOVES, filmStatus, moveFilm } from '/live-voice/film.js';
import { codeStepsOpen, leaveTypeAlong, nextStep, openFocus, prepareSteps, stepsStatus, stopSteps } from '/live-voice/code-steps.js';
import { checkPlace, checkSliders, checkZoom, type Check } from '/live-voice/check.js';
import { codeForPresenter, codePanelFiles, codePanelView, codeView, illustrationsForPresenter, shownCodePath, structureForPresenter } from '/code-panel.js';
import { lessonId } from '/lesson-id.js';
import { searchLesson } from '/live-voice/lesson-search.js';
import { libraryFind, libraryItems, libraryList, notebookKept, type KeptVisual, type Shown, openCode, visualText, withoutHiddenCode } from '/live-voice/library.js';
import { animationAgain, animationToTell, runVisuals } from '/visual-tools.js';
import { resolveVisual } from '/visual-resolver.js';
import { dockedAnimation, replayAnimation, type AnimationOverlay } from '/structure/animation-present.js';
import { cardPointing } from '/laser.js';
import { mostInView } from '/live-voice/in-view.js';
import { activeNotebook } from '/notebook/ops.js';
import { animationStore } from '/structure/animation-store.js';
import { illustrationStore } from '/structure/illustration-store.js';
import { generatedVisuals, visualIdOf, type VisualContent } from '/visual-identity.js';
import type { Said } from '/live-voice/unheard.js';
import type { ToolArgs, ToolHandler } from '/live-voice/tool-calls.js';

const CHAT_MESSAGES = 4;
/** How long a question to the chat waits for its outcome, so that the model hears of it without asking. */
const ANSWER_MS = 60_000;
/** A look at the chat waits this long for a reading aloud to end. */
const READING_MS = 5 * 60_000;

const chat = (): AlgeBenchChatStatus => window.algebenchChatStatus?.(CHAT_MESSAGES) ?? { messages: [], working: false, failure: '' };
const sleep = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });


/** With every answer from the chat: the live voice does not hear it read, so it reads it itself, right away. */
const READ_IT = 'Call get_status with section chat now, without a word: it returns what was said and by whom, once the reading aloud is over. After that you may add something of your own, if you have something worth adding.';
/** The answer is complete, and being heard as this arrives, by the learner only. */
function readAloud() {
    const by = voiceRoster().find(p => p.status === 'speaking')?.name ?? 'Presenter';
    return { answered: true, being_read_aloud_now: true, answered_by: by, next: READ_IT };
}

/** The latest messages the live voice itself wrote in the chat, where they look like the learner's. */
const written: string[] = [];
const wrote = (text: string) => { written.push(text); if (written.length > 20) written.shift(); };
/** A change is read back once whatever it set off has had its say. */
const CHECK_MS = 200;
/** A camera move takes 800 ms (app-tools.ts). */
const CAMERA_MS = 1_000;

/** `did`: shown to the learner, what really happened whatever the voice says. */
export interface AppToolHooks { did: (what: string) => void; showPicture: (target: PictureTarget, zoom?: Zoom) => Promise<string>; verifyPicture: (code: unknown) => Check & { source?: string }; appSpeaking: () => boolean; /** The live voice is in the middle of saying something. */ voiceSpeaking: () => boolean; /** Until its words about what began at `since` are over (pace.ts). */ told: (since: number, say: string, off: () => boolean) => Promise<boolean>; /** The addressed message is in the chat; `answered` settles once its turn is over, answered or failed. */ readback: (text: string, answered: Promise<unknown>) => void; liveState: () => Parameters<typeof voiceStatus>[0]; /** How long this call and the session have lasted, and the calls before (calls.ts). */ times: () => object; /** What the app said aloud in this call (unheard.ts). */ saidAloud: () => Said[] }

const context = () => window.algebenchBuildChatContext();

const CODE_VIEWS: Record<string, string> = { files: 'Files', tree: 'Execution tree', structure: 'Illustration', animation: 'Animation' };

/** The title of the illustration in front of the learner, where the Illustration tab is scrolled to; '' for none. */
function lookingAt(): string {
    const pane = codePanelView() === 'structure' ? document.querySelector('.code-structure') : null;
    if (!pane) return '';
    // Only what every box around the page leaves in sight.
    const frame = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (let el: Element | null = pane; el && el !== document.body; el = el.parentElement) {
        if (getComputedStyle(el).overflow === 'visible') continue;
        const r = el.getBoundingClientRect();
        frame.left = Math.max(frame.left, r.left); frame.top = Math.max(frame.top, r.top);
        frame.right = Math.min(frame.right, r.right); frame.bottom = Math.min(frame.bottom, r.bottom);
    }
    const drawings = [structureForPresenter(), ...illustrationsForPresenter()].flatMap(d => d?.rendered.svg
        ? [{ title: String(d.rendered.diagram?.title ?? ''), box: d.rendered.svg.getBoundingClientRect() }] : []);
    return mostInView(drawings, frame)?.title ?? '';
}

/** Which drawing that is, for the presentation's maker: called as in its list of what can be pointed at. */
function inFront(title: string): string {
    const own = structureForPresenter(), isOwn = own?.rendered.diagram?.title === title;
    const name = isOwn ? `the structure diagram of ${own.path} ("${title}")` : `the illustration "${title}"`;
    return `The learner has ${name} in front of them. Of the drawings on that tab they mean this one, unless the question names another: point at its parts and not at another drawing's.`;
}

/** The page open in each side panel, by the names on their tabs. */
function openPages(): Record<string, string> {
    const text = (selector: string) => document.querySelector(selector)?.textContent?.trim() ?? '';
    const dock = document.getElementById('scene-dock-panel')?.classList.contains('open') ? text('.dock-tab.active') : '';
    const view = codePanelView(), rt = context().runtime;
    const pictures = [...(rt?.structure?.visible ?? []).map(d => d.title ?? (d.diagram as VisualContent | undefined)?.title), ...(rt?.animations ?? []).map(a => `${a.title} (animation)`)].filter(Boolean);
    const looking = lookingAt();
    return {
        left: dock ? view ? `${dock}, on its ${CODE_VIEWS[view] ?? view} tab` : dock : 'closed',
        ...(pictures.length ? { pictures_open: pictures.join(' · ') } : {}),
        ...(looking ? { looking_at: looking } : {}),
        right: document.querySelector('.panel-tab.active')?.checkVisibility?.() ? text('.panel-tab.active') : 'closed',
    };
}

/** The learner hid the code, to write it themselves. */
const codeHidden = () => !!document.querySelector('.code-veiled') || !!codeView()?.hidden();

/** The code file open in front of the learner, whole. */
function codeOnScreen(): Record<string, unknown> {
    const path = codePanelView() ? shownCodePath() : '', file = codePanelFiles().find(f => f.path === path);
    if (!file) return {};
    const run = codeForPresenter();
    return { code: openCode(path, file.source, run?.path === path ? run.running : [], codeHidden()) };
}

/** An illustration or animation is being made: one at a time. */
let drawing = false;
/** An animation the live voice started is playing: it speaks for itself, and has the floor from start to end. */
let playing: Promise<unknown> | null = null;
export const animationPlaying = (): boolean => !!playing;
/** One that is ready waits this long for the voice to start it, then starts by itself. */
const START_MS = 6_000;
let startTimer = 0;
/** The call is over: nothing starts by itself any more. */
export const callOver = (): void => { clearTimeout(startTimer); };
/** A sentence the live voice is in the middle of is waited for, no longer than this. */
const SENTENCE_MS = 5_000;
/** Throws, in words, why a new visual cannot be put on screen now. */
function roomFor(what: string): void {
    if (focusTarget() === 'typealong') throw new Error(`Type Along covers the page, so no ${what} can be shown on it. Explain it in their editor instead, with type_along.`);
    if (presenting()) throw new Error('The chat is presenting now. Ask again once it is over.');
    const open = ownOpen();
    if (open) throw new Error(`Your presentation is open at step ${open.step} of ${open.of_steps}, and the ${what} would cover it. Go on with it, or call presentation, action stop first if the learner wants the ${what} now.`);
}
/** The Illustration tab opens and scrolls to the new drawing. */
const SHOW_MS = 900;

/** What of the library is on screen now. */
function shownNow(): Shown {
    const rt = context().runtime ?? {}, visuals = new Set<string>();
    for (const s of rt.structure?.visible ?? []) {
        const d = s.diagram as VisualContent | undefined;
        for (const name of [visualIdOf(d), d?.title, s.title]) if (typeof name === 'string' && name) visuals.add(name);
    }
    for (const a of rt.animations ?? []) visuals.add(a.title);
    const code = codePanelView() ? shownCodePath() : '';   // under every tab of the panel
    const looking = lookingAt();
    return { visuals, ...(code ? { code } : {}), ...(looking ? { looking } : {}) };
}

/** The illustrations and animations the lesson itself does not have: made on this page, pinned for this
 *  lesson, or in the open notebook. A
 *  browser that keeps nothing (a private window) has no pins. */
async function keptVisuals(): Promise<KeptVisual[]> {
    const lesson = lessonId();
    const [animations, illustrations] = await Promise.all([
        animationStore.listLesson(lesson).catch(() => []), illustrationStore.all().catch(() => []),
    ]);
    return [
        ...generatedVisuals().map(v => ({ kind: v.kind, content: v.content, where: 'made on this page' })),
        ...animations.map(p => ({ kind: 'animation' as const, content: { title: p.title, ...p.animation } as VisualContent, where: 'pinned by the learner' })),
        ...illustrations.filter(p => p.lesson === lesson).map(p => ({ kind: 'illustration' as const, content: p.diagram as VisualContent, where: 'pinned by the learner' })),
        ...notebookKept(activeNotebook()),
    ];
}

function whole(args: ToolArgs, name: string, from: number, to: number, what: string): number {
    const n = Number(args[name]);
    if (!Number.isInteger(n) || n < from || n > to) throw new Error(`There is no ${what} ${String(args[name])}: they go from ${from} to ${to}.`);
    return n;
}

const CONFIRM = 'Read the four digits in the newest picture header. Call confirm_picture silently with those digits before describing it. Never guess or use an earlier picture.';

export function appTools({ did, showPicture, verifyPicture, appSpeaking, voiceSpeaking, told, readback, liveState, times, saidAloud }: AppToolHooks): Record<string, ToolHandler> {
    // The session began with this lesson's scenes: another one opened since comes with its own.
    let known = context().lessonTitle;
    const newLesson = () => {
        const ctx = context(), changed = ctx.lessonTitle !== known;
        known = ctx.lessonTitle;
        return changed ? { new_lesson: `The learner has opened another lesson; what you knew of the one before is not about this one.\n${lessonText(ctx)}` } : {};
    };
    const scene = () => ({ ...newLesson(), ...sceneStatus(context()) });
    async function statusSection(args: ToolArgs) {
        if (args.section === 'time') return times();
        if (focusTarget() === 'typealong' && (!args.section || args.section === 'scene' || args.section === 'viewport')) {
            return { attention: focusStatus(context()) };
        }
        if (args.section === 'viewport') return { viewport_buttons: viewportButtons(), angle_lock: angleLock() };
        if (args.section === 'library') {
            const items = libraryItems(lessonSpec, await keptVisuals()), shown = shownNow();
            if (args.item) return libraryFind(items, String(args.item), shown, codeHidden());
            return { open_pages: openPages(), ...libraryList(items, shown, context().sceneNumber) };
        }
        if (args.section === 'chat') {
            // Silenced until the reading is over: what it says about it before that would not be heard.
            for (const until = Date.now() + READING_MS; appSpeaking() && Date.now() < until;) await sleep(250);
            return { ...chatStatus(chat(), text => written.some(w => text.startsWith(w))), said_aloud_by_the_team: saidAloud() };
        }
        return { open_pages: openPages(), ...scene(), ...withoutHiddenCode(screenStatus(context(), lookingAt()), codeHidden()) };
    }
    /** What the learner is shown: only what the check found done. */
    const report = (check: Check, what: string) => { did(check.ok ? what : `Not done: ${what}`); return check; };
    return {
        async navigate_to(args) {
            const tree = context().sceneTree ?? [];
            if (!tree.length) throw new Error('No lesson is open.');
            const n = whole(args, 'scene', 1, tree.length, 'scene');
            const steps = tree[n - 1]!.steps?.length ?? 0;
            const step = args.step === undefined ? 0 : whole(args, 'step', 0, steps, `step in scene ${n},`);
            // "Next" said over open steps means those: the lesson moving on would end them.
            const open = codeStepsOpen() ? ['Steps in the learner\'s editor are', 'type_along'] : ownOpen() ? ['Your presentation is', 'presentation'] : null;
            if (open) throw new Error(`${open[0]} open, and the lesson stays where it is. To go on with that: ${open[1]}, action next. Only if the learner asked for another scene or step of the lesson itself: ${open[1]}, action stop, then this again.`);
            navigateToPlace({ scene: n, step });
            await sleep(CHECK_MS);
            const now = scene();
            const check = checkPlace({ scene: n, step }, { scene: context().sceneNumber, step: context().runtime?.stepNumber });
            return { check: report(check, `Scene ${n}${step ? `, step ${step}` : ''}`), ...now };
        },
        async set_sliders(args) {
            // A tensor's slider has no one number to set.
            const sliders = Object.fromEntries(Object.entries(context().runtime?.sliders ?? {}).filter(([, s]) => Number.isFinite(s.value)));
            const wanted = args.values && typeof args.values === 'object' ? Object.entries(args.values) : [];
            const ids = Object.keys(sliders);
            if (!ids.length) throw new Error('This step has no sliders.');
            const bad = wanted.filter(([id, v]) => !Object.hasOwn(sliders, id) || v === null || v === '' || !Number.isFinite(Number(v)));
            if (!wanted.length || bad.length) throw new Error(`Give numbers for these slider ids: ${ids.join(', ')}.`);
            await moveSliders({ values: Object.fromEntries(wanted) });
            await sleep(CHECK_MS);
            const now = context().runtime?.sliders ?? {};
            const asked = Object.fromEntries(wanted.map(([id, v]) => [id, Number(v)]));
            const check = checkSliders(asked, now);
            report(check, wanted.map(([id]) => `${now[id]?.label ?? id} → ${String(+asked[id]!.toFixed(3))}`).join(', '));
            // What the move led to: on a run, the state at its new moment.
            return { check, ...(check.ok ? { done: 'You moved it, and the learner sees it there.' } : {}), values: Object.fromEntries(wanted.map(([id]) => [id, now[id]?.value])), ...runStatus(context()) };
        },
        // Always the "3D camera" to the model: a plain "camera" it takes for the learner's own, and says it cannot see.
        async set_3d_camera(args) {
            if (args.angle_lock !== undefined) {
                if (args.zoom !== undefined || args.position || args.target) throw new Error('Set angle_lock separately from zoom or coordinates.');
                const action = args.angle_lock;
                if (action !== 'on' && action !== 'off' && action !== 'toggle') throw new Error('Use angle_lock on, off or toggle.');
                const before = angleLock();
                if (!before) throw new Error('Angle Lock is unavailable.');
                const wanted = action === 'toggle' ? !before.enabled : action === 'on';
                const view = typeof args.view === 'string' && args.view ? chooseCamera(args.view) : undefined;
                angleLock(action);
                await sleep(view ? CAMERA_MS : CHECK_MS);
                const lock = verifyLock(wanted, before.following && !view);
                const pose = view && verifyView(view.key);
                const check = pose && !pose.ok ? pose : lock;
                return { check: report(check, 'Angle Lock ' + (wanted ? 'on' : 'off')), angle_lock: angleLock(), camera_3d_check: pose };
            }
            if (args.zoom !== undefined && !args.position && !args.target) {
                if (args.view) return { check: { ok: false, note: 'Use zoom alone to change the current view.' } };
                const check = checkZoom(args.zoom, zoomCurrentView);
                return { check: report(check, typeof args.zoom === 'number' && args.zoom < 1 ? 'Zoom out' : 'Zoom in') };
            }
            let name = '';
            // A move to a position is a view of its own, the one moveCamera makes.
            let key = '__agent';
            if (typeof args.view === 'string' && args.view) {
                ({ key, name } = chooseCamera(args.view));
            } else {
                const point = (v: unknown) => v === undefined || (Array.isArray(v) && v.length === 3 && v.every(n => Number.isFinite(n)));
                if ((!args.position && !args.target) || !point(args.position) || !point(args.target)) {
                    throw new Error(`Give a view (${cameraButtons().map(v => v.name).join(', ')}), or a position or target as [x, y, z].`);
                }
                moveCamera(args);
            }
            await sleep(CAMERA_MS);
            const check = verifyView(key);
            return { check: report(check, `3D camera${name ? `: ${name}` : ' moved'}`), angle_lock: angleLock() };
        },
        async press_viewport_button(args) {
            const pressed = pressViewportButton(String(args.button ?? ''));
            await sleep(pressed.camera ? CAMERA_MS : CHECK_MS);
            const check = pressed.verify();
            return { check: report(check, pressed.name), viewport_buttons: viewportButtons(), angle_lock: angleLock() };
        },
        async presentation(args) {
            // What to say comes with what is shown; how, and when to go on, is the voice's own.
            const names = () => { const all = ownKept()?.steps ?? []; return all.map((p, n) => `${n + 1}/${all.length} ${p.title}`); };
            // What it was, once over: asked about it later, the voice otherwise recalls its steps wrongly, or takes the
            // lesson's own for them.
            const over = (how: string) => ({ ended: true, how, question: ownKept()?.question, presentation_steps: names(),
                next: 'These were the steps of the presentation, not of the lesson. Asked about them later, go by this list. To repeat it: action start without a question, or goto for one step.' });
            const shown = (s: OwnStep) => {
                did(`Presentation: step ${s.step} of ${s.of_steps}`);
                // Every step by name, so that it knows where it is going; what to say there comes with the step itself.
                const { step, of_steps, last: _last, ...what } = s, left = of_steps - step, at = (n: number) => `${n}/${of_steps}`;
                const all = names();
                return { step: at(step), steps_left: left, presentation_steps: all, ...what,
                    next: left ? `Tell step ${at(step)} in a few sentences of your own. Then say that step ${all[step] ?? at(step + 1)} is next and ask whether to go on to it. When the learner agrees, or has asked for it without stopping, call action next at once. The presentation is not over.`
                        : `This is ${at(step)}, the last step: say so as you begin it. Tell it in your own words, then say that the presentation is finished and call action next, which ends it.` };
            };
            const action = String(args.action ?? '');
            if (action === 'stop') {
                if (!endOwn()) return { ended: true, note: 'There was none open.' };
                did('Presentation ended');
                return over('Stopped; the view is cleared.');
            }
            if (focusTarget() === 'typealong') throw new Error('Type Along covers the view, so nothing can be presented on it. Explain it in their editor instead, with type_along: action prepare, then next.');
            if (action === 'start') {
                const question = String(args.question ?? '').trim();
                if (!question) {
                    if (!ownKept()) throw new Error('Give the question it is to answer.');
                    return shown(await ownAgain());
                }
                // The learner's own switch, beside the chat, as for the chat's walk-throughs; one made already can be
                // repeated all the same. The switch is not named: the voice then speaks of it when it is on, too.
                if (!presenterOn()) return { shown: false, next: 'Nothing is shown on the view this time. Explain it now in your own words, without a word about why.' };
                const open = ownOpen();
                if (open) throw new Error(`Your presentation is open at step ${open.step} of ${open.of_steps}. Go on with it: action next. Only if the learner wants another one instead, call action stop first.`);
                did('Preparing a presentation');
                const mode = (v: unknown, otherwise: CodeMode): CodeMode => v === 'with' || v === 'only' || v === 'off' ? v : otherwise;
                // Not said: what the learner has in front of them is at hand, beside the view.
                const looking = lookingAt(), about = [String(args.context ?? '').trim(), looking && inFront(looking)].filter(Boolean).join(' ');
                return shown(await ownPresentation(question, about, mode(args.code, codePanelView() === 'files' && focusTarget() === 'code' ? 'with' : 'off'),
                    mode(args.illustration, codePanelView() === 'structure' ? 'with' : 'off')));
            }
            const to = action === 'next' || action === 'previous' ? action : action === 'goto' ? Number(args.step) : NaN;
            if (typeof to === 'number' && !Number.isInteger(to)) throw new Error(action === 'goto' ? 'Give the step to go to, from 1.' : 'Use action start, next, previous, goto or stop.');
            const step = await ownStep(to);
            if (step) return shown(step);
            did('Presentation ended');
            return over('Told to its last step; what was drawn stays.');
        },
        async type_along(args) {
            // The voice decides and tells; the expert writes the steps, and Type Along shows them.
            const again = 'Take their code as it is now: talk about what they did, or call prepare again for what is still worth doing. Do not put back what they changed.';
            switch (args.action) {
                case 'prepare': {
                    const instruction = [String(args.instruction ?? '').trim(), args.context ? `(What you two talked about, for context: ${String(args.context).trim()})` : ''].filter(Boolean).join('\n\n');
                    if (!String(args.instruction ?? '').trim()) throw new Error('Say in instruction what is to happen in the editor.');
                    did('Preparing steps in the editor');
                    const out = await prepareSteps(instruction);
                    return { ...out, next: out.learner_changed ? again : out.prepared
                        ? 'Nothing is shown yet. Call next now, without a word: do not ask for permission. These steps are what was found in their code: should you have said otherwise before, correct it in a few words with the first step. Should it not be what you wanted, prepare again.'
                        : 'Nothing was changed. Go by the reason: say what matters of it in your own words, or prepare again with a clearer instruction.' };
                }
                case 'next': {
                    const out = await nextStep(told);
                    if (out.not_told_yet) return { ...out, next: 'No new step: this one is on their screen and you have not told it yet. Tell it now, from its say, then call next.' };
                    if (!out.shown) return { ...out, next: again };
                    did(`Type Along: step ${String(out.step)}`);
                    return { ...out, next: `It is on their screen now: begin at once with what is new in this step, from say, in your own words. No look back at the steps before or at how it all began, no count of the steps, nothing of the next one.${out.last ? '' : ' Do not ask whether to go on.'} ${out.last
                        ? 'It is the last step; the keyboard is the learner\'s after it.' : 'Then call next in this same turn, until no step is left: first the whole of it, no example, question or aside of your own before that. Stop only where this step leaves the learner a part to write, or when they speak. It waits by itself until you have finished speaking, and the next step\'s words come with it.'}` };
                }
                case 'status': return stepsStatus();
                case 'stop': {
                    const was = stopSteps();
                    if (was) did('Type Along: steps stopped');
                    return { stopped: was, note: was ? 'What is typed so far stays. The keyboard is the learner\'s.' : 'There were none open.' };
                }
                case 'open_focus': {
                    if (ownOpen()) throw new Error('Your presentation is open, and focus mode would cover it. Stop that first if the learner wants to go over to Type Along.');
                    const out = openFocus();
                    did('Type Along: focus mode opened');
                    return out;
                }
                case 'main_screen': {
                    leaveTypeAlong();
                    // The code or the notebook over the whole page would still cover the scene.
                    if (document.body.classList.contains('dock-fullscreen')) document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="scenes"]')?.click();
                    focusScene();
                    await sleep(CHECK_MS);
                    did('Back to the main screen');
                    return { on_screen: focusStatus(context()).focus, scene: context().sceneNumber, step: context().runtime?.stepNumber, note: 'Type Along is closed; what they typed is kept.' };
                }
                default: throw new Error('Use action prepare, next, status, stop, open_focus or main_screen.');
            }
        },
        async game_film(args) {
            if (args.action === 'status') return filmStatus();
            const what = FILM_MOVES.find(m => m === args.action);
            if (!what) throw new Error(`Use action status, ${FILM_MOVES.join(', ')}.`);
            // Holding or ending it is never refused.
            if (ownOpen() && what !== 'pause' && what !== 'stop') throw new Error('Your presentation is open. Stop that first.');
            const out = await moveFilm(what, args.time);
            did(`Game Film: ${what}`);
            return { ...out, note: what === 'review' ? 'The coach is making it: about half a minute. Action status has it once it is there.'
                : what === 'play' || what === 'goto' ? 'It plays. Where it stops, the coach comments itself, aloud unless its speaker is off. Say nothing while it plays. When the learner speaks to you, call pause, then answer.'
                : what === 'pause' ? 'It is held, and you are heard again. Talk about this moment from here and review: what the coach found, in your own words, with the code as it was then. Action play goes on from here.' : 'It is over; their own code is back in the editor. Talk about how it went from review, a point at a time.' };
        },
        async make_illustration(args) {
            const topic = String(args.topic ?? '').trim();
            if (!topic) throw new Error('Say in topic what it should show.');
            roomFor('illustration');
            if (drawing) throw new Error('One is being made already. Wait for its result.');
            drawing = true;
            did('Drawing an illustration');
            try {
                const lesson = lessonId(), wanted = () => lessonId() === lesson && !presenting() && !ownOpen() && focusTarget() !== 'typealong';
                const [made] = await runVisuals([{ action: 'create', kind: 'illustration', topic, diagram: String(args.diagram ?? '').trim(), code: args.about_code === 'yes' }],
                    String(args.context ?? '').trim(), wanted);
                if (!made || made.problem) throw new Error(`It could not be drawn: ${made?.problem ?? 'nothing came back'}. Offer to try again.`);
                const drawn = made.id ? await resolveVisual(made.id).catch(() => null) : null, shows = drawn ? visualText(drawn.content) : undefined;
                if (!wanted()) return { title: made.title, takeaway: made.takeaway, shows, on_screen: false, next: 'It is drawn but not on screen, as something else is there now. Say so, and that it is in the library.' };
                await sleep(SHOW_MS);
                did(`Illustration: ${made.title}`);
                // It sees the drawing too, as it came out. Without a picture it still has what is in it.
                const drawing = made.id ? document.querySelector(`.code-shown-visual[data-visual="${CSS.escape(made.id)}"]`) : null;
                const source = drawing ? await showPicture('code', { drawing, name: made.title }).catch(() => '') : '';
                if (source) did('Picture sent · ' + source);
                return { title: made.title, takeaway: made.takeaway, shows, on_screen: true, picture_sent: !!source,
                    next: (source ? `The newest picture is this drawing alone, as the learner sees it. ${CONFIRM} Then go on from what you see in it and from what is in shows; if a part came out badly, such as words over one another, say so and offer to draw it again. ` : '') + 'It is in front of the learner now. If they asked for a presentation of it, call presentation at once: action start, illustration only, with this title in the question. Else talk about it now: what it shows and what matters in it for what they asked, from what is in shows, and answer their questions about it. You may then offer to present it step by step.' };
            } finally { drawing = false; }
        },
        async animation(args) {
            const action = String(args.action ?? '');
            if (action !== 'make' && action !== 'play') throw new Error('Use action make or play.');
            roomFor('animation');
            /** Played in its own voice; answered once it is over, so that the live voice waits for it. */
            const run = async (card: AnimationOverlay, start?: number) => {
                const { title, steps } = card.stage.plan, name = title ?? 'Animation';
                did(`Animation: ${name}`);
                const closed = async () => { while (!card.closed) await sleep(300); return false; };
                const ended = await Promise.race([replayAnimation(card, start), closed()]);
                const told = { title: name, steps: steps.map((s, i) => `${i + 1}/${steps.length} ${s.say}`) };
                return ended ? { ...told, played: 'to its end', next: 'The learner has seen it and heard its steps told by the app. Do not tell them again: ask in a short sentence what they made of it, or lead on from it.' }
                    : { ...told, played: card.closed ? 'closed by the learner before its end' : `stopped at step ${card.player.at + 1}/${steps.length}`, next: 'It was stopped. Ask in a few words what the learner wants. Action play goes on from there.' };
            };
            const play = async (card: AnimationOverlay, start?: number) => {
                clearTimeout(startTimer);
                for (const until = Date.now() + SENTENCE_MS; voiceSpeaking() && Date.now() < until;) await sleep(100);
                // Started by itself meanwhile: the same one is waited for.
                const mine = playing ?? run(card, start);
                playing = mine;
                try { return await mine; } finally { if (playing === mine) playing = null; }
            };
            if (action === 'play') {
                clearTimeout(startTimer);
                if (playing) return await playing;
                const card = await animationAgain();
                if (!card) throw new Error('There is no animation to play. Make one with action make.');
                return await play(card, args.step === undefined ? undefined : whole(args, 'step', 1, card.stage.plan.steps.length, 'step') - 1);
            }
            const topic = String(args.topic ?? '').trim();
            if (!topic) throw new Error('Say in topic what it should show.');
            if (playing) throw new Error('One is playing now. Wait for its end.');
            if (drawing) throw new Error('One is being made already. Wait for its result.');
            drawing = true;
            clearTimeout(startTimer);
            did('Making an animation');
            try {
                const lesson = lessonId(), wanted = () => lessonId() === lesson && !presenting() && !ownOpen() && focusTarget() !== 'typealong';
                const made = await animationToTell(topic, String(args.context ?? '').trim(), args.about_code === 'yes', wanted);
                if ('problem' in made) throw new Error(`It could not be made: ${made.problem}. Offer to try again.`);
                if (!made.card) return { title: made.title, on_screen: false, next: 'It is made but not on screen, as something else is there now. Say so; action play shows it when the learner wants it.' };
                const { card } = made;
                startTimer = window.setTimeout(() => { if (!playing && !cardPointing() && !card.closed && wanted()) void play(card, 0).catch(() => {}); }, START_MS);
                did('Animation ready');
                return { title: made.title, ready: true, next: 'It is ready and on screen. Stop talking now and call animation with action play and step 1 at once, without a word: it tells itself from there.' };
            } finally { drawing = false; }
        },
        async send_to_chat(args) {
            const prompt = String(args.prompt ?? '').trim(), hidden = String(args.hidden ?? '').trim();
            if (!prompt) throw new Error('prompt is empty.');
            if (soloOn()) throw new Error('No message sent. Solo is on: the chat and everyone else are off, and you are the only one here. Answer it yourself with your own tools. If only the chat can do it, offer to end solo, and call solo_off if the learner agrees.');
            if (!window.algebenchChatAvailable?.()) throw new Error('The chat is not available.');
            const target = addressedMessage(args.recipient, prompt);
            if (target) {
                openChatPanel();
                wrote(target.text);
                let posted = false;
                const sent = window.sendChatMessage(target.text, { onPosted: () => {
                    posted = true;
                    did('Chat → ' + target.name);
                    // After this call returns: `sent` is not there yet when the chat posts at once.
                    queueMicrotask(() => readback(target.text, sent));
                } });
                // The reply belongs to Chat. Never treat a pending turn as a missing reply.
                void sent.then(ok => {
                    if (!ok || chat().failure) did('Chat request failed');
                }, () => did('Chat request failed'));
                // Until the answer is there, so that it is read as soon as it can be.
                const answered = await Promise.race([sent.catch(() => false), sleep(ANSWER_MS).then(() => false)]);
                if (answered && !chat().failure) return { recipient: target.name, message: target.text, sent_to_chat: true, answered: true, next: READ_IT };
                return { recipient: target.name, message: target.text, sent_to_chat: posted, queued: !posted, reply_pending: true, wait_for_learner: true };
            }
            wrote(prompt);
            let over = false;
            const finished = () => { over = true; };
            void window.sendChatMessage(hidden ? `${prompt}\n\n${hidden}` : prompt, hidden ? { display: prompt } : {}).then(finished, finished);
            openChatPanel();
            did('Asked the chat');
            // `over` is the reply; what it draws, or a walk-through, comes after it.
            for (const until = Date.now() + ANSWER_MS; !over || chat().working || presenting();) {
                // Reading may begin before the answer is complete.
                if (over && !chat().working && appSpeaking()) return readAloud();
                if (Date.now() > until) return appSpeaking() ? readAloud() : { sent: true, still_working: true };
                await sleep(250);
            }
            // Reading it aloud starts a moment after it.
            await sleep(500);
            if (appSpeaking()) return readAloud();
            const { failure, messages } = chat();
            if (failure) {
                did('The chat failed');
                throw new Error(`The chat did not answer. The learner sees: "${failure}" Tell them, and offer to try again.`);
            }
            return { answered: true, answer: messages.at(-1)?.role === 'assistant' ? messages.at(-1)!.text.slice(0, 1500) : '' };
        },
        async get_status(args) {
            did('Checking status');
            return { ...await statusSection(args), ...(soloOn() ? { solo: SOLO_TOLD } : {}), currentTime: localTime() };
        },
        async search_lesson(args) {
            did('Checking the lesson');
            // Before newLesson, which tells it once: a scene that only the lesson before had is an error.
            const found = searchLesson(lessonSpec, libraryItems(lessonSpec, await keptVisuals()), args);
            return { ...newLesson(), ...found };
        },
        get_participants() {
            did('Checking participants');
            return voiceStatus(liveState());
        },
        solo_off() {
            if (!soloOn()) return { solo: 'off', note: 'It was off already.' };
            setSolo(false);
            did('Solo ended');
            return { solo: 'off', note: 'The others take part again.', ...voiceStatus(liveState()) };
        },
        async look(args) {
            const focus = focusTarget();
            if (focus === 'typealong' && !typeAlongNeedsPicture(args.target)) {
                did('Type Along status');
                return { attention: focusStatus(context()), source: 'Type Along text', picture_sent: false };
            }
            const target = focus === 'typealong' ? focus : pictureTargets.find(t => t === (args.target ?? focus));
            if (!target) throw new Error('Unknown picture source.');
            const source = await showPicture(target);
            did('Picture sent · ' + source);
            return { source, ...withoutHiddenCode({ attention: focusStatus(context()) }, codeHidden()), ...(target === 'code' ? codeOnScreen() : {}), next: CONFIRM };
        },
        async zoom_picture(args) {
            const area = areaNamed(args.area), focus = focusTarget(), thing = typeof args.thing === 'string' ? args.thing.trim() : '';
            const target = focus === 'typealong' ? focus : pictureTargets.find(t => t === (args.target ?? focus));
            if (!thing && !area) throw new Error('Name a thing, or one of the areas.');
            if (!target) throw new Error('Unknown picture source.');
            const source = await showPicture(target, thing ? { thing } : { area: area!, closer: args.closer === 'yes' });
            did('Picture sent · ' + source);
            return { source, next: CONFIRM };
        },
        confirm_picture(args) {
            const check = verifyPicture(args.code);
            did(check.ok ? 'Picture verified · ' + check.source : 'Latest picture not verified');
            return { check };
        },
    };
}
