import { setSliderValue } from '/sliders.js';
import { state } from '/state.js';
import { compileExpr, evalExpr } from '/expr.js';
import type { CompiledExpr } from '/expr.js';
import { makeAiAskButton, makeSilentAiAskButton, sendAiPrompt, renderMarkdown, stripHtmlMacros } from '/labels.js';
import { annotationFor, annotatedExpressions, annotatedBlockAt, functionNote } from '/code-annotations.js';
import type { CodeAnnotation } from '/code-annotations.js';
import { techAnnotations } from '/pseudocode-tech.js';
import { navigateTo, addTransientElements } from '/scene-loader.js';
import { dividedBlocks, fileTree, markedSegments, relatedLocations, activeCodeLines, lineActionsFor, resolveCodeRef, sourceNow, pseudoPair, isPseudoPath, withPairedVisuals } from '/code-panel-model.js';
import { setCodeFocus } from '/code-focus.js';
import { mergeRanges, inRanges, toggleRanges, rangesLabel, rangesText, type LineRange } from '/code-line-ranges.js';
import { execTree, nodeLines, nodePath, treeSize } from '/exec-tree.js';
import { drawExecTree, execTreeModeButtons } from '/exec-tree-view.js';
import { isThreadTrace, localFrame, threadLine, threadDetail, stateWord, runningAt, isParallel, type ThreadTrace } from '/thread-trace.js';
import { threadTimeline, type ThreadTimeline } from '/thread-timeline.js';
import { threadTraceOf } from '/thread-context.js';
import { moreIllustrations, stepIllustration, stepIllustrations, type Diagram } from '/step-visuals.js';
import { discloseStructure, renderStructure as drawDiagram } from '/structure/view.js';
import type { Rendered as DrawnDiagram } from '/structure/view.js';
import { enableStructureAsk } from '/structure/ask.js';
import { ADD_DIAGRAM_EVENT, pinnedIllustrationsButton, requestDiagram } from '/structure/diagram-card.js';
import { illustrationIdOf, illustrationStore, illustrationWhere, PINNED_ILLUSTRATIONS_EVENT } from '/structure/illustration-store.js';
import { registerStructureSurface } from '/structure/ask-message.js';
import { animationSuggestions, requestAnimationSuggestions, suggestionsKey, traceText } from '/structure/animation-suggestions.js';
import { animationPlaceNow, bringBackAnimation, dockAnimation, dockedAnimation, openAnimationOverlay, pinnedAnimationsButton, placeInView, registerAnimationDock, replayAnimation, requestAnimation } from '/structure/animation-present.js';
import type { NodeHover } from '/exec-tree-view.js';
/** The most lines of a node's code its tooltip shows. */
const NODE_SNIPPET_LINES=10;
import { analyzeCode, codeLanguage, lineReferences, setSymbolHover, hoveredSymbols, hoveredCodeLine, codeLineKey, symbolValues, rowSymbolKeys, usesAt, useSentence, definitionAt } from '/code-symbols.js';
import { labelsForSymbol, labelsForCodeLine } from '/labels.js';
import { showCodeSymbolTooltip, hideCodeTooltip } from '/label-tooltip.js';
import { showJson } from '/json-browser.js';
import { KG_ICON, GOTO_ICON, WINDOW_FULLSCREEN_ICON, COPY_ICON, COPIED_ICON, BRACES_ICON, PIN_ICON } from '/icons.js';
import type { CodeTooltipAsk } from '/label-tooltip.js';
import type { CodeReference, CodeFunction, CodeCall, CodeUse, CodeUseKind, CodeUseNote } from '/code-symbols.js';
import type { CodeFile, FileTree } from '/code-panel-model.js';
import { contributeToNotebook, NOTEBOOK_ICON } from '/notebook/contribute.js';
import { highlightCode, lineTokens, paintTokens, wrapColumns } from '/code-highlight.js';
import { dockFullscreen } from '/dock-fullscreen.js';
import { CODE_PROMPTS, LINE_PROMPT, LINE_VALUES_PROMPT, codePromptMessage, codePromptQuestion, explainPrompt, execNodePrompt, repeatedCallsPrompt } from '/code-prompts.js';
/** The Code panel's font size: its default and the range A− and A+ move within (Type along's editor has the same). */
export const CODE_FONT=12,CODE_FONT_MIN=9,CODE_FONT_MAX=48;
export const clampCodeFont=(size:number):number=>Math.max(CODE_FONT_MIN,Math.min(CODE_FONT_MAX,Math.round(size)));
import type { CodePrompt } from '/code-prompts.js';
import { codeSections, sectionAt, sectionsOutline, sectionPrompt, STRUCTURE_MODES, sectionMap, mapRegion } from '/code-sections.js';
import type { CodeSection, StructureMode, SectionMap } from '/code-sections.js';
import { makeAiPromptsMenu } from '/ai-prompts-menu.js';
import { rememberVisual } from '/visual-identity.js';
import { ILLUSTRATION_PROMPTS, ILLUSTRATION_KINDS, ILLUSTRATION_PROMPT_KEY, illustrationPresetTopic, illustrationTopic, sceneDigest, type IllustrationPrompt } from '/illustration-prompts.js';
import { watchExpr, formatWatch, WatchError, conditionOf, truthOf, callReturns, returnText, isListNode, WATCH_SCOPE } from '/code-watch.js';
import { createWatchStore } from '/watch-store.js';
import { lessonId, formerLessonKeys } from '/lesson-id.js';
import { invokeExpert } from '/expert-client.js';
import { createGeneratedPseudocode, pseudocodeFileFor } from '/generated-pseudocode.js';
import { pseudocodeStore } from '/pseudocode-store.js';
import { isProofText, proofIdOf, proofNotes, proofSource, sectionOfLine, stepOfSection, stepSections, GOAL_SECTION } from '/proof-text.js';
import { _isProofInContext, collectAllProofs, openProofStep } from '/proof.js';
import type { Proof } from '/proof.js';
import type { Watch } from '/watch-store.js';
import { lineJump, jumpArrowPath, waitingCalls, callArrowPath, JUMP_HOLD_MS, lineTransitions, movesAt } from '/code-jump.js';
import type { LessonFormat, Scene, Element as LessonElement } from '/types/lesson.js';
import { showLocateLink, pointOf } from '/code-locate-link.js';
import type { Point } from '/code-locate-link.js';

/** Where the gutter's arrows meet the line numbers (px from the panel's left edge). */
const GUTTER_X=37;
/** Section tones, in turn, and the structure modes' icons (code-sections.ts). */
/** The Hide code eye, here and on Type along's button; struck through (style.css) while the code is hidden. */
export const HIDE_CODE_ICON='<svg class="code-hide-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="code-hide-slash" d="M4 4l16 16"/></svg>';

/** Code fullscreen (dock-fullscreen.ts): the code panel covers the scene panel and the 3D view, up to the right panel. */
/** The code is fullscreen: the view is hidden, so walk-throughs point at the code alone (presentCodeSetting). */
let codeIsFullscreen=false;
function codeFullscreen(button: HTMLButtonElement) {
    // The view's frame player (step-player.ts) is hidden with the view: while fullscreen, the player itself moves
    // into a status line at the foot of the code panel, and back on exit (one control, one state).
    const footer=document.createElement('div');footer.className='code-fs-status';footer.hidden=true;
    // The selected line's actions (Line n · Go to step · + Watch) join it on the same line, on the left.
    const homes=new Map<HTMLElement,{parent:Node;next:Node|null}>();
    // No run to step through here (the player is hidden): say how to get one, in the player's place.
    const noRun=document.createElement('span');noRun.className='code-fs-norun';
    noRun.textContent='To step through, first ↗ Go to step';
    noRun.title='There is no execution context here yet: nothing of this code runs at this step, so there is nothing to step through. '
        +'Go to a step that runs it (select a line, then ↗ Go to step) to load its trace; the frame slider then appears here.';
    let playerWatch:MutationObserver|null=null;
    const paintNoRun=()=>{const player=document.getElementById('state-player');noRun.hidden=!!player&&!player.hidden;};
    const borrowPlayer=()=>{
        const code=document.getElementById('dock-tab-code');
        if(!code)return;
        const moved=[code.querySelector<HTMLElement>('.code-selection-actions'),document.getElementById('state-player')].filter((el):el is HTMLElement=>!!el);
        for(const el of moved)homes.set(el,{parent:el.parentNode!,next:el.nextSibling});
        code.append(footer);footer.append(...moved,noRun);footer.hidden=false;
        const player=document.getElementById('state-player');
        if(player){playerWatch=new MutationObserver(paintNoRun);playerWatch.observe(player,{attributes:true,attributeFilter:['hidden']});}
        paintNoRun();
    };
    const returnPlayer=()=>{
        for(const [el,home] of homes)if(el.parentNode===footer)home.parent.insertBefore(el,home.next&&home.next.parentNode===home.parent?home.next:null);
        homes.clear();footer.hidden=true;footer.remove();
        playerWatch?.disconnect();playerWatch=null;noRun.remove();
    };
    return dockFullscreen(button,{
        tab:'code',bodyClass:'code-fullscreen',
        title:'Fullscreen code: cover the scene panel and the view, keeping the chat',ariaLabel:'Fullscreen code',
        onEnter:()=>{codeIsFullscreen=true;borrowPlayer();},
        onExit:()=>{codeIsFullscreen=false;returnPlayer();},
        // A menu or dialog open in the panel takes its own Esc first; Type along's focus mode is over the code: Esc
        // leaves it first, and fullscreen on the next one.
        keepOnEscape:()=>!!document.querySelector('.code-view-menu:not([hidden]), .preset-more.open')||document.body.classList.contains('cp-focus-mode'),
    });
}

/** A button that puts text() on the clipboard, its icon a ✓ for a moment after. */
function copyButton(className:string,label:string,text:()=>string):HTMLButtonElement {
    const button=document.createElement('button');button.type='button';button.className=`code-copy-btn ${className}`;
    button.title=label;button.setAttribute('aria-label',label);button.innerHTML=COPY_ICON;
    let reset:ReturnType<typeof setTimeout>|undefined;
    button.addEventListener('click',e=>{
        e.stopPropagation();
        void navigator.clipboard.writeText(text()).then(()=>{
            button.innerHTML=COPIED_ICON;button.classList.add('copied');button.title='Copied';
            clearTimeout(reset);reset=setTimeout(()=>{button.innerHTML=COPY_ICON;button.classList.remove('copied');button.title=label;},1200);
        },()=>{button.title='Copy failed: the browser blocked the clipboard';});
    });
    return button;
}
const SECTION_TONES=['#e3b04f','#4fb39a','#6ea8e0','#d36ba6'];
const MODE_INFO:Record<StructureMode,{title:string;icon:string}>={
    plain:{title:'Code only',icon:'<path d="M3 4h9M5 7.5h8M5 11h6M3 14.5h7"/>'},
    outline:{title:'Sections only',icon:'<path d="M3 4h2M7 4h8M3 9h2M7 9h8M3 14h2M7 14h8"/>'},
    blocks:{title:'Sections over hidden code',icon:'<path d="M3 3.5h12"/><rect x="5" y="6" width="9" height="2" rx="1"/><rect x="5" y="10" width="6" height="2" rx="1"/><rect x="5" y="14" width="8" height="2" rx="1"/>'},
    code:{title:'Sections over code',icon:'<path d="M3 3.5h12M6 8l-2 2.5L6 13M12 8l2 2.5-2 2.5M9.8 7.5 8.2 13.5"/>'},
};

/**
 * What the type-along practice (code-practice.ts) reads of the panel: the open file, the block running now (the
 * whole file when nothing runs, `running` false), the lines a reader can see on screen, and a way to hide the code while typing.
 */
/** A top-level block of the code (a function, or code outside any), named by its `def` when it has one. */
export interface CodeBlock { name: string; from: number; to: number; /** False for a function the step's run never enters: it can be typed, not jumped to. */ run?: boolean }
/** What Type along has revealed of a file's diagram (Visual Cue), for the Structure tab while the code is hidden. */
let structureRevealed: (path: string, recipe: boolean) => string[] | 'all' | null = () => null;
/** What Type along has revealed of a file's structure diagram, or (`recipe`) of its Algorithm Recipe. */
export function setStructureReveal(fn: (path: string, recipe: boolean) => string[] | 'all' | null): void { structureRevealed = fn; }

export interface CodeView { file: CodeFile; from: number; to: number; running: boolean;
    /** Paired pseudocode whose code runs where it has no section of its own: nothing to type now (the block in hand stays). */
    held?: boolean; blocks(): CodeBlock[]; jumpTo(block: CodeBlock): void; tone(sectionId: string): string | undefined; shown(): Set<number>; hidden(): boolean; setHidden(on: boolean): void }
let view: CodeView | null = null;
export const codeView = (): CodeView | null => view;
/** The panel's files: the lesson's, and the pseudocode generated for them. */
let panelFiles: () => readonly CodeFile[] = () => [], writePseudocode: (codes: CodeFile[]) => Promise<void> = async () => {};
let readPseudocodeState: (code: CodeFile) => PseudocodeState = () => ({busy: false}), keptPseudocode: () => Promise<void> = async () => {};
let pseudocodeSwap: (code: CodeFile, was: CodeFile, now: CodeFile) => Promise<void> = async () => {};
/** A code file's pseudocode: being written now, or why the last try failed. */
export interface PseudocodeState { busy: boolean; error?: string }
export const pseudocodeState = (code: CodeFile): PseudocodeState => readPseudocodeState(code);
/** Settled once the pseudocode kept with this lesson is back among its files: before that, one may only seem to be missing. */
export const pseudocodeRestored = (): Promise<void> => keptPseudocode();
/** Told before a regenerated pseudocode takes the old one's place, so what was typed against it can follow. */
export function onPseudocodeSwap(fn: typeof pseudocodeSwap): void { pseudocodeSwap = fn; }
/** Said on the window whenever a generation starts, ends or fails, and when kept pseudocode comes back. */
export const PSEUDOCODE_EVENT = 'algebench:pseudocode';
const pseudocodeChanged = () => { window.dispatchEvent(new CustomEvent(PSEUDOCODE_EVENT)); };
export const codePanelFiles = (): readonly CodeFile[] => panelFiles();
/** Pseudocode for each of these code files that has none, written in one request, as Generate Pseudocode does for one.
 *  A file it couldn't be written for is left without. */
export const ensurePseudocode = (codes: CodeFile[]): Promise<void> => writePseudocode(codes);
const PRESENT_CODE: [PresentCodeSetting, string][] = [['auto', 'Auto (the AI decides)'], ['with', 'Code + view'], ['only', 'Only code'], ['off', 'Off (no code pointing)']];

/** What the presenter (presenter.ts) may point at in the code: the file executing now, its lines, and which run. */
export interface PresenterCode { path: string; lines: string[]; running: number[] }
let presenterCode: () => PresenterCode | null = () => null;
let revealLines: (path: string, from: number, to: number) => Promise<boolean> = async () => false;
let shownPath: () => string = () => '';
/** Stands for the open file's path where illustrations are shown with no file open (presenter.ts ties its marks to a path). */
export const NO_FILE = '(no file)';
/** How walk-throughs use the code, as the reader set it (⚙ → Code in walk-throughs): the agent decides ('auto'), or always one way. */
export type PresentCodeSetting = 'auto' | 'with' | 'only' | 'off';
let presentCode: () => PresentCodeSetting = () => 'auto';
/** The reader's setting, except while the code is fullscreen: the view is hidden then, so only the code is pointed at. */
export const presentCodeSetting = (): PresentCodeSetting => codeIsFullscreen ? 'only' : presentCode();
export const codeForPresenter = (): PresenterCode | null => presenterCode();
let animationMark: (lines: {path: string; from: number; to: number} | null) => void = () => {};
/** Mark the lines an animation's step does (an animation following this code), or take the mark away. */
export const markAnimationLines = (lines: {path: string; from: number; to: number} | null): void => animationMark(lines);
/** What the presenter may point at in the Structure tab: the open file's drawn diagram, and the pane it is in. */
export interface PresenterStructure { path: string; rendered: DrawnDiagram; host: HTMLElement }
/** One of the lesson's illustrations as drawn on the Illustration tab, with what ends its Ask AI. */
type LessonIllustration = PresenterIllustration & {unask: () => void};
let structureHooks: { get(): PresenterStructure | null; illustrations(): PresenterIllustration[]; reveal(): boolean; fullscreen(): boolean; shown(): string } | null = null;
/** A generated illustration on the Illustration tab (made now, or a kept one brought back): its id, title and drawing. */
export interface PresenterIllustration { id: string; title: string; rendered: DrawnDiagram; host: HTMLElement }
/** The generated illustrations on the open file's Illustration tab, in order (the lesson's own is `structureForPresenter`). */
export const illustrationsForPresenter = (): PresenterIllustration[] => structureHooks?.illustrations() ?? [];
/** The file whose structure diagram is on screen now (the Code panel open on its Structure tab); '' when none is. */
export const shownStructurePath = (): string => structureHooks?.shown() ?? '';
/** The open file's structure diagram, as drawn (drawn now if its tab hasn't been opened yet); null without one. */
export const structureForPresenter = (): PresenterStructure | null => structureHooks?.get() ?? null;
/** The Structure tab brought into view (the side panel opened on the Code tab, on Structure): true if it changed. */
export const revealStructure = (): boolean => structureHooks?.reveal() ?? false;
/** The Structure tab fullscreen (the Code panel fullscreen on it): the view is hidden, walk-throughs keep to the diagram. */
export const structureFullscreen = (): boolean => codeIsFullscreen && (structureHooks?.fullscreen() ?? false);
/** The file the Code panel shows now, when it is on screen (the dock open on its tab); '' when it isn't. */
export const shownCodePath = (): string => shownPath();
/**
 * Bring lines `from`..`to` of the presenter's file into view before it points at them: the dock opened on the Code
 * tab, the file open, a hidden section holding them shown, and the lines scrolled into the middle when not all in
 * view. Resolves once they have settled there; false when there is no code to show.
 */
export const revealCodeLines = (path: string, from: number, to: number): Promise<boolean> => revealLines(path, from, to);

/** Show a file's Algorithm Recipe or Illustration (step-preview.ts): set up by setupCodePanel. */
let focusHook: ((kind: 'recipe' | 'structure' | 'step', path: string, at?: {scene: number; step: number}) => void) | null = null;
/**
 * Open the Illustration tab and bring the file's recipe (`recipe`) or illustration (`structure`) into view, briefly
 * marked. For a step just navigated to, `path` is its file: it waits (a few frames) for the panel to open it. `step` is
 * the illustration the step carries itself: it waits for the step `at`.
 */
export function focusIllustration(kind: 'recipe' | 'structure' | 'step', path: string, at?: {scene: number; step: number}): void { focusHook?.(kind, path, at); }

/** The illustrations the tutor put on the tab (visual-tools.ts), set up by setupCodePanel. */
let shownVisualsHook: ((list: Diagram[], focus?: Diagram) => void) | null = null;
let shownVisuals: Diagram[] = [];
/** What the tutor has on the Illustration tab now, in order. */
export const illustrationsShown = (): readonly Diagram[] => shownVisuals;
/**
 * Put illustrations on the Illustration tab, after what it shows for the file and the step; they need no code file.
 * They replace those put there before; an empty list takes them off. `focus`: the one to open the tab at.
 */
export function showIllustrations(list: Diagram[], focus?: Diagram): void { shownVisuals = list;shownVisualsHook?.(list, focus); }

/** The Code tab's views, set up by setupCodePanel: open one (the deeplink's ?code=), and say which is shown. */
let codeViewHooks: { show(view: string): boolean; current(): string } | null = null;

/**
 * Open the side dock on its Code tab, on `view` (files, tree, structure or animation; another or none: the one it
 * is on). For deeplinks (?code=, view-state.ts) and debugging: the panel and its tab straight from the URL.
 */
export function openCodePanel(view?: string): void {
    const panel = document.getElementById('scene-dock-panel');
    if (panel && !panel.classList.contains('open')) document.getElementById('scene-dock-toggle')?.click();
    const tab = document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="code"]');
    if (tab && !tab.classList.contains('active')) tab.click();
    if (view) codeViewHooks?.show(view);
}

/** The Code tab's view when the side dock is open on it, else null: what a captured deeplink keeps (?code=). */
export function codePanelView(): string | null {
    const panel = document.getElementById('scene-dock-panel');
    const tab = document.querySelector<HTMLElement>('.dock-tab[data-dock-tab="code"]');
    if (!panel?.classList.contains('open') || !tab?.classList.contains('active')) return null;
    return codeViewHooks?.current() ?? 'files';
}

export function setupCodePanel(): void {
    const host=document.getElementById('dock-tab-code');
    if(!host)return;
    const tree=document.createElement('div');tree.className='code-file-tree';tree.setAttribute('aria-label','Code files');
    // Over the code: the files, or the run's execution tree (exec-tree.ts), switched by the bar above them.
    const top=document.createElement('div');top.className='code-top-pane';
    const topSwitch=document.createElement('div');topSwitch.className='code-top-switch';topSwitch.setAttribute('role','tablist');
    const execPane=document.createElement('div');execPane.className='code-exec-tree';execPane.setAttribute('aria-label','Execution tree');
    /** The run's threads, when its trace has two or more (docs/thread-trace.md): read once per table. */
    let threadsOf:{rows:unknown;trace:ThreadTrace}|null=null;
    /**
     * The thread view, built once per trace and kept while the reader moves through it (so each tree keeps its pan
     * and the timeline its scroll): a header with the threads' count and the Grow / Whole buttons, a panel per thread
     * (its colour, state and why, and its own execution tree), and the timeline docked under them.
     */
    let threadPane:{trace:ThreadTrace;head:HTMLElement;panels:Map<string,{panel:HTMLElement;state:HTMLElement;detail:HTMLElement;tree:HTMLElement}>;timeline:ThreadTimeline}|null=null;
    // The open file's structure diagram, as the lesson authored it (structure/, docs/structure-diagrams.md).
    const structPane=document.createElement('div');structPane.className='code-structure';structPane.setAttribute('aria-label','Illustration');
    const TOP_KEY='algebench-code-top-view';
    // The animation cards docked here (structure/animation-present.ts), stacked as the Illustration tab's are, newest last.
    const animPane=document.createElement('div');animPane.className='code-animation';animPane.setAttribute('aria-label','Animation');
    type TopView='files'|'tree'|'structure'|'animation';
    let topView:TopView='files';
    try{const saved=localStorage.getItem(TOP_KEY);if(saved==='tree'||saved==='structure'||saved==='animation')topView=saved;}catch{/* storage off: files */}
    const TOP_TABS:Record<TopView,[string,string]>={
        files:['Files','The lesson\'s code files'],
        tree:['Execution tree','The run as a tree: each call under its caller, each loop with its iterations, growing with the code'],
        // Shown as Illustration (the friendlier word); the same tab the code and the AI call Structure.
        structure:['Illustration','Illustrations of this code: the data structures it works on and how they relate (also called Structure). ✦ Illustrate makes a new one'],
        animation:['Animation','Animations: those docked here, newest last, and those pinned for this step (⋯)'],
    };
    const topTabs=(['files','tree','structure','animation'] as const).map(view=>{
        const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.dataset.view=view;
        [b.textContent,b.title]=TOP_TABS[view];
        b.addEventListener('click',()=>{topView=view;try{localStorage.setItem(TOP_KEY,view);}catch{/* not kept */}paintTop();});
        return b;
    });
    topSwitch.append(...topTabs);
    // The tab's tools (Illustration's, Animation's) on a line of their own under the tabs, so neither moves the other.
    const topTools=document.createElement('div');topTools.className='code-top-tools';
    top.append(topSwitch,topTools,tree,execPane,structPane,animPane);
    // The Animation tab's tools (🎬 Animate, and ⋯: the animations pinned for this step) on the tools line while it is open.
    const animTools=document.createElement('span');animTools.className='code-animation-tools';
    topTools.append(animTools);
    const animEmpty=document.createElement('div');animEmpty.className='code-structure-empty code-animation-empty';
    const ANIM_EMPTY='No animation docked. 🎬 Animate makes one of this code, or dock one from its card, or bring back one pinned for this step from ⋯.';
    animEmpty.textContent=ANIM_EMPTY;
    // Animate's placeholder in the Animation tab while the expert writes it: the chat's thinking dots and what is made.
    const animPending=document.createElement('div');animPending.className='code-animation-pending';
    const animPendingDots=document.createElement('div');animPendingDots.className='chat-loading';animPendingDots.innerHTML='<span></span><span></span><span></span>';
    const animPendingLabel=document.createElement('span');animPendingLabel.className='code-animation-pending-label';
    animPending.append(animPendingDots,animPendingLabel);
    function paintTop() {
        // The Animation tab: the docked card, or what to do without one; its ⋯ shown with it.
        // An ask open (✦ Illustrate, 🎬 Animate) stands in for its tab's tools; it goes when the tab changes.
        if(promptRow&&topView!=promptRow.view){promptRow.el.remove();promptRow=null;}
        animTools.hidden=topView!=='animation'||!!promptRow;
        // The tab's tools with a file open; those about the lesson's own diagram only when it has one.
        structTools.hidden=topView!=='structure'||!selected||!!promptRow;
        // Its line only while the tab has tools to show.
        topTools.hidden=animTools.hidden&&structTools.hidden&&!promptRow;
        for(const b of [animateBtn,animSuggest])b.hidden=!animatable();
        // While an animation is being made, its placeholder (the chat's thinking dots) shows in place of the empty note.
        if(dockedAnimation()||animPending.isConnected)animEmpty.remove();else if(!animEmpty.isConnected)animPane.append(animEmpty);
        for(const b of topTabs)b.setAttribute('aria-selected',String(b.dataset.view===topView));
        tree.hidden=topView!=='files';execPane.hidden=topView!=='tree';structPane.hidden=topView!=='structure';animPane.hidden=topView!=='animation';
        if(topView==='tree')renderExecTree();
        if(topView==='structure')renderStructurePane();
        announceView();
    }
    // The view the Code tab shows (codePanelView), told when it changes: a learning plan keeps it with the step. The
    // side dock opens, closes and changes tabs elsewhere, so their classes are watched.
    let announced=codePanelView();
    function announceView(){
        const now=codePanelView();
        if(now===announced)return;
        announced=now;window.dispatchEvent(new CustomEvent('algebench:codetabchange'));
    }
    for(const el of [document.getElementById('scene-dock-panel'),document.querySelector('.dock-tab[data-dock-tab="code"]')]){
        if(el)new MutationObserver(announceView).observe(el,{attributes:true,attributeFilter:['class']});
    }
    let recipeUnask:(()=>void)|null=null;
    // The recipe as drawn, for a walk-through to point at (presenter.ts): an illustration with the id `recipe`.
    let drawnRecipeIll:PresenterIllustration|null=null;
    // The illustration the step itself carries (step.structure), drawn first on the tab, whichever file is open: the id
    // `step` for a walk-through.
    const stepDiagram=():Diagram|null=>stepIllustration(state.lessonSpec as Parameters<typeof stepIllustration>[0],state.currentSceneIndex,state.currentStepIndex);
    /** All the step's own illustrations, its `structure` first. */
    const stepDiagrams=():Diagram[]=>stepIllustrations(state.lessonSpec as Parameters<typeof stepIllustrations>[0],state.currentSceneIndex,state.currentStepIndex);
    const stepName=()=>`step "${(state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined)?.steps?.[state.currentStepIndex]?.title??''}"`;
    /** The diagram an animation here is made from: the step's own illustration, else the open file's (with a file open: its code). */
    const animatable=():Diagram|null=>selected?stepDiagrams()[0]??(selected.structure as unknown as Diagram|undefined)??moreIllustrations(selected)[0]??null:null;
    let drawnStep='',drawnMore:unknown=null,drawnShown='';
    /** The tutor's, as drawn: last on the tab, each in its own box. */
    let shownIlls:LessonIllustration[]=[];
    // The lesson's illustrations drawn beside the file's own diagram and recipe: the step's, and the file's `illustrations`.
    let stepIlls:LessonIllustration[]=[],fileIlls:LessonIllustration[]=[];
    let drawnStructure:unknown=null,drawnRecipe:unknown=null,drawnDiagram:DrawnDiagram|null=null,drawnAdded='';
    // The generated illustrations as drawn now: for a walk-through to point at (presenter.ts) and for their asks.
    let drawnIllustrations:{id:string;title:string;diagram:Record<string,unknown>;rendered:DrawnDiagram;host:HTMLElement;unask:()=>void}[]=[];
    // Illustrations made now (✦ Illustrate, or added from the chat: diagram-card.ts) stream in under the lesson's own
    // diagram, for this session. 📌 keeps one (illustration-store.ts, per lesson and file), × only takes it off the tab,
    // and a kept one comes back from ⋯ or goes for good with Delete.
    const stream=new Map<string,Record<string,unknown>[]>();
    const streamKey=(path:string)=>`${lessonId()}|${path}`;
    const addedFor=(path:string|undefined):Record<string,unknown>[]=>path?(stream.get(streamKey(path))??[]):[];
    const writeAdded=(path:string,list:Record<string,unknown>[])=>{if(list.length)stream.set(streamKey(path),list);else stream.delete(streamKey(path));};
    // What earlier versions kept in this browser (localStorage) is kept now as pins.
    try{
        const OLD_KEY='algebench.addedDiagrams',old=JSON.parse(localStorage.getItem(OLD_KEY)??'{}') as Record<string,unknown[]>;
        for(const [key,list] of Object.entries(old??{})){
            const bar=key.indexOf('|'),lesson=key.slice(0,bar),path=key.slice(bar+1);
            for(const d of Array.isArray(list)?list:[])if(d&&typeof d==='object')void illustrationStore.save({id:illustrationIdOf(d),lesson,path,where:illustrationWhere({lesson,path}),
                title:String((d as {title?:unknown}).title??path),diagram:d as Record<string,unknown>,savedAt:Date.now()});
        }
        localStorage.removeItem(OLD_KEY);
    }catch{/* nothing kept before */}
    window.addEventListener(ADD_DIAGRAM_EVENT,e=>{
        const d=(e as CustomEvent<{path:string;diagram:Record<string,unknown>}>).detail;
        if(!d?.path||!d.diagram)return;
        const id=illustrationIdOf(d.diagram);
        // Brought back (or added again): shown once.
        if(!addedFor(d.path).some(x=>illustrationIdOf(x)===id))writeAdded(d.path,[...addedFor(d.path),d.diagram]);
        const file=files.find(f=>f.path===d.path);
        if(file&&selected!==file){open(file);refreshBinding(true);}
        openCodePanel('structure');drawnStructure=undefined;renderStructurePane();
        structPane.lastElementChild?.scrollIntoView({block:'nearest',behavior:'smooth'});
    });
    // Ask AI about a hovered element; and the chat's context: the diagram itself while this tab shows it, else only
    // that there is one for the open file.
    const STRUCTURE_PLACE='the Code panel\'s Illustration tab (the Structure tab)',STEP_PLACE=`${STRUCTURE_PLACE}, the step's own`;
    enableStructureAsk(structPane,()=>selected&&drawnDiagram?{rendered:drawnDiagram,place:{where:STRUCTURE_PLACE,path:selected.path}}:null);
    const SHOWN_PLACE=`${STRUCTURE_PLACE}, put there by the tutor`;
    // Before the tab's other content, the newest first: they are what the conversation is about, and the chat's context
    // takes only so much.
    registerStructureSurface('code-panel-shown',()=>{
        const [diagram,...more]=[...shownVisuals].reverse();
        if(!diagram)return null;
        const box=structPane.getBoundingClientRect();
        const visible=topView==='structure'&&!structPane.hidden&&box.width>0&&box.height>0&&structPane.checkVisibility?.()!==false;
        return {where:SHOWN_PLACE,path:'',title:String(diagram.title??''),visible,diagram,...(more.length?{more}:{})};
    });
    registerStructureSurface('code-panel',()=>{
        // The lesson's own diagram; without one, the first generated illustration on the tab (so the chat knows of it).
        const diagram=selected?.structure??(fileIlls.length?null:drawnIllustrations[0]?.diagram)??null;
        if(!selected||!diagram)return null;
        const box=structPane.getBoundingClientRect();
        const visible=topView==='structure'&&!structPane.hidden&&box.width>0&&box.height>0&&structPane.checkVisibility?.()!==false;
        // Hidden with the code: the tutor sees what the learner does, no more.
        const shown=veiled?structureRevealed(selected.path,false)??[]:'all';
        return {where:STRUCTURE_PLACE,path:selected.path,visible,diagram,...(shown!=='all'?{revealed:shown,mode:'partial'}:{})};
    });
    // The step's own illustration, in the chat's context too. Never veiled: it is the lesson's picture, not the code's solution.
    registerStructureSurface('code-panel-step',()=>{
        const [diagram,...more]=stepDiagrams();
        if(!diagram)return null;
        const box=structPane.getBoundingClientRect();
        const visible=topView==='structure'&&!structPane.hidden&&box.width>0&&box.height>0&&structPane.checkVisibility?.()!==false;
        return {where:STEP_PLACE,path:stepName(),title:String(diagram.title??''),visible,diagram,...(more.length?{more}:{})};
    });
    // The file's further illustrations, in the chat's context too; hidden with the code, as they may show the solution.
    registerStructureSurface('code-panel-more',()=>{
        const [diagram,...more]=moreIllustrations(selected);
        if(!selected||!diagram||veiled)return null;
        const box=structPane.getBoundingClientRect();
        const visible=topView==='structure'&&!structPane.hidden&&box.width>0&&box.height>0&&structPane.checkVisibility?.()!==false;
        return {where:STRUCTURE_PLACE,path:selected.path,title:String(diagram.title??''),visible,diagram,...(more.length?{more}:{})};
    });
    // The recipe drawn above the illustration, in the chat's context too: whole while the tab shows it.
    registerStructureSurface('code-panel-recipe',()=>{
        const recipe=selected?.recipe;
        if(!selected||!recipe)return null;
        const box=structPane.getBoundingClientRect();
        const visible=topView==='structure'&&!structPane.hidden&&box.width>0&&box.height>0&&structPane.checkVisibility?.()!==false;
        const shown=veiled?structureRevealed(selected.path,true)??[]:'all';
        return {where:`${STRUCTURE_PLACE}, drawn first, above the illustration`,path:selected.path,title:String(recipe.title??''),recipe:true,visible,diagram:recipe,...(shown!=='all'?{revealed:shown,mode:'partial'}:{})};
    });
    /** Hide code hides the solution's structure too, as Visual Cue's Partial mode draws it: what Type along has
     *  revealed (and the diagram's given inputs), the rest as wordless silhouettes; all of it once the code shows. */
    const veilNote=document.createElement('div');veilNote.className='code-structure-veil';
    veilNote.textContent='Hidden with the code: what you have revealed in Type along shows here, the rest as outlines.';
    function paintStructureVeil(){
        if(!selected||(!drawnDiagram&&!drawnRecipeIll&&!fileIlls.length))return;
        // The structure and its recipe alike: each as far as Type along has revealed it.
        const shown=veiled?structureRevealed(selected.path,false)??[]:'all',recipeShown=veiled?structureRevealed(selected.path,true)??[]:'all';
        if(drawnDiagram)discloseStructure(drawnDiagram,shown,shown!=='all',{animate:settings.animateReveals});
        if(drawnRecipeIll)discloseStructure(drawnRecipeIll.rendered,recipeShown,recipeShown!=='all',{animate:settings.animateReveals});
        // Type along reveals only the file's own diagram: its others stay outlines until the code shows.
        for(const ill of fileIlls)discloseStructure(ill.rendered,veiled?[]:'all',veiled,{animate:settings.animateReveals});
        if((fileIlls.length&&veiled)||(drawnDiagram&&shown!=='all')||(drawnRecipeIll&&recipeShown!=='all'))structPane.prepend(veilNote);else veilNote.remove();
    }
    window.addEventListener('algebench:structurereveal',()=>paintStructureVeil());
    // The animations pinned for this step (structure/animation-store.ts): listed under the Animation tab's ⋯; one
    // picked is brought back docked in this tab, in place of the one docked here.
    const pinnedList=pinnedAnimationsButton(animationPlaceNow,rec=>{
        const host=document.getElementById('viewport');if(!host)return;
        dockAnimation(bringBackAnimation(rec,host,placeInView(host)));
    });
    animTools.append(pinnedList.el);
    // Animate: an animation of this file's diagram made now (the structure_animation expert, from the diagram and the
    // code), docked in the Animation tab and played there.
    const structTools=document.createElement('span');structTools.className='code-animation-tools code-structure-tools';structTools.hidden=true;
    const animateBtn=document.createElement('button');animateBtn.type='button';animateBtn.className='code-animate-btn';
    const ANIMATE_TITLE='Animate this diagram: an animation of the code at work on it, made now and docked in the Animation tab';
    animateBtn.textContent='🎬 Animate';animateBtn.title=ANIMATE_TITLE;
    // ✦ Illustrate: a new illustration of this file made now (the structure_diagram expert, from the code and the lesson's
    // diagram), drawn under the others in this tab; the chat makes them on request too ("draw a diagram of …").
    const illustrateBtn=document.createElement('button');illustrateBtn.type='button';illustrateBtn.className='code-animate-btn code-illustrate-btn';
    const ILLUSTRATE_TITLE='Illustrate: a new cheat-sheet illustration, of what you ask for or of the code\'s key idea, as the kind of diagram that fits best (or the one you name), made now and added to this tab';
    illustrateBtn.textContent='✦ Illustrate';illustrateBtn.title=ILLUSTRATE_TITLE;
    let illustrating=false;
    // ✦ asks first, in place at the top of the tab: what it should show (optional; empty, the code's key idea).
    illustrateBtn.addEventListener('click',()=>{if(selected&&!illustrating)openPromptRow(illustrateBtn,'✦ Illustrate','What should it show? (optional: empty draws the key idea)',ask=>illustrate(ask));});
    // ⋯ beside ✦: a kind of diagram to draw (illustration-prompts.ts): a click draws it of the whole file, ⌘/Ctrl-click
    // first asks what it should show (the preset's own request goes with the learner's words, unseen).
    const illustratePresets=makeAiPromptsMenu({front:true,className:'code-illustrate-presets',buttonClassName:'code-prompts-btn code-illustrate-presets-btn',
        title:'Diagram presets: a sequence, class, state… diagram of this code',ariaLabel:'Diagram presets: draw a kind of diagram of this code',
        boundsSelector:'.tab-content, #dock-tab-code',
        items:ILLUSTRATION_PROMPTS.map(preset=>({label:preset.label,disabled:()=>!selected||illustrating,
            title:()=>`${preset.description}\n\nClick to draw · ⌘/Ctrl-click to say what it should show`,
            run:(e:MouseEvent)=>{
                if(!selected||illustrating)return;
                if(e.metaKey||e.ctrlKey)openPromptRow(illustrateBtn,`✦ ${preset.label}`,`${preset.label}: what should it show? (optional)`,ask=>illustrate(ask,preset));
                else illustrate('',preset);
            }}))});
    const illustrate=(ask:string,preset?:IllustrationPrompt)=>void (async()=>{
        const file=selected;
        if(!file||illustrating)return;
        illustrating=true;illustrateBtn.disabled=true;
        // The chat's thinking dots at the end of the tab while it is made, then the illustration in their place.
        const pending=document.createElement('div');pending.className='code-animation-pending code-illustrate-pending';
        const dots=document.createElement('div');dots.className='chat-loading';dots.innerHTML='<span></span><span></span><span></span>';
        const label=document.createElement('span');label.className='code-animation-pending-label';label.textContent=preset?`Drawing a ${preset.label.toLowerCase()} of ${file.path}…`:`Illustrating ${file.path}…`;
        pending.append(dots,label);structPane.append(pending);pending.scrollIntoView({block:'nearest',behavior:'smooth'});
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as {title?:string}|undefined;
        try{
            const topic=preset?illustrationPresetTopic(preset,file.path,ask):illustrationTopic(file.path,ask);
            const context=[`Lesson: ${state.lessonSpec?.title??''}`,`Scene: ${scene?.title??''}`,...(preset?.wholeScene?[sceneDigest(scene as Parameters<typeof sceneDigest>[0])]:[])].join('\n');
            const made=await requestDiagram({topic,context,code:{path:file.path,lines:file.source.split('\n')},structure:file.structure,...(preset?{}:{kinds:ILLUSTRATION_KINDS})});
            if('reason' in made){label.textContent=`No illustration came back: ${made.reason}. Click ✦ Illustrate to try again.`;dots.remove();return;}
            pending.remove();
            // The request it was drawn from goes with it (kept, pinned, in the notebook): its JSON view shows it.
            const diagram:typeof made.diagram={...made.diagram,[ILLUSTRATION_PROMPT_KEY]:`${topic}\n\n${context}`};
            rememberVisual('illustration',diagram);
            window.dispatchEvent(new CustomEvent(ADD_DIAGRAM_EVENT,{detail:{path:file.path,diagram}}));
        }finally{illustrating=false;illustrateBtn.disabled=false;}
    })();
    // ⋯: the illustrations kept for this file: one brought back onto the tab, or deleted for good.
    const pinnedIllustrations=pinnedIllustrationsButton(()=>selected?{lesson:lessonId(),path:selected.path}:null,
        rec=>window.dispatchEvent(new CustomEvent(ADD_DIAGRAM_EVENT,{detail:{path:rec.path,diagram:rec.diagram}})));
    // A− · size · A+: the illustrations' size, as the code's font tools set the code's (kept per browser).
    structTools.append(illustrationSizeTools(),illustrateBtn,illustratePresets,pinnedIllustrations.el);topTools.append(structTools);
    // 🎬 Animate is the Animation tab's: an animation of this file's diagram, made there.
    // ⋯ beside it: animations worth making of this file at this step (structure/animation-suggestions.ts), asked for
    // the first time it opens here and kept; a picked one is made as if its request had been typed into 🎬 Animate.
    const animSuggest=makeAiPromptsMenu({front:true,className:'code-illustrate-presets code-animate-suggestions',buttonClassName:'code-prompts-btn code-illustrate-presets-btn',
        title:'Animation suggestions: animations worth making of this code',ariaLabel:'Animation suggestions for this code',
        boundsSelector:'.tab-content, #dock-tab-code',items:[],
        loading:'Generating animation suggestions…',empty:'No animation suggestions came back. Open ⋯ again to retry.',
        load:async()=>{
            const file=selected,at=animationPlaceNow();
            const diagram=animatable();
            if(!file||!diagram||!at)return [];
            const {rows,file:traced}=currentTrace();
            const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as {title?:string;steps?:{title?:string}[]}|undefined;
            const caption=(diagram as {caption?:string}).caption;
            const key=suggestionsKey(at,file.path);
            const make=(already:{label:string}[])=>requestAnimationSuggestions({path:file.path,source:file.source,
                trace:traced?.path===file.path?traceText(rows):'',already:already.map(s=>s.label),
                context:[`Lesson: ${state.lessonSpec?.title??''}`,`Scene: ${scene?.title??''}`,`Step: ${scene?.steps?.[state.currentStepIndex]?.title??''}`,
                    caption?`The diagram's caption: ${caption}`:''].filter(Boolean).join('\n')});
            const got=await animationSuggestions.get(key,make);
            return [...got.map(sg=>({label:sg.label,disabled:()=>!animatable()||animating,title:()=>'Click to animate',run:()=>animate(sg.prompt,sg.label)})),
                // Last: new suggestions, different from these, added after them; the menu opens again while they are made.
                {label:'✦ Generate more',title:()=>'New animation suggestions, different from these',
                    run:()=>{void animationSuggestions.more(key,make).catch(()=>{/* the menu shows why */});animSuggest.querySelector('button')?.click();}}];
        }});
    // A− · size · A+ first, as on the Illustration tab.
    animTools.prepend(animationSizeTools(),animateBtn,animSuggest);
    let animating=false;
    /**
     * The Illustration tab's ask (for ✦ Illustrate and 🎬 Animate): an optional prompt in the tab bar, in place of the
     * tab's tool buttons until it is made (Enter or the button) or cancelled (Escape or ×).
     */
    let promptRow:{el:HTMLElement;by:HTMLButtonElement;view:TopView}|null=null;
    function openPromptRow(by:HTMLButtonElement,go:string,placeholder:string,run:(ask:string)=>void){
        promptRow?.el.remove();promptRow=null;
        const row=document.createElement('div');row.className='code-illustrate-ask';
        const input=document.createElement('input');input.type='text';input.className='code-illustrate-input';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);
        // Its icon only (✦, 🎬): the bar is narrow, the words are the input's.
        const goBtn=document.createElement('button');goBtn.type='button';goBtn.className='code-animate-btn';goBtn.textContent=go.split(' ')[0]!;goBtn.title=go;goBtn.setAttribute('aria-label',go);
        const cancel=document.createElement('button');cancel.type='button';cancel.className='code-copy-btn';cancel.textContent='×';cancel.title='Cancel';cancel.setAttribute('aria-label','Cancel');
        const close=()=>{row.remove();if(promptRow?.el===row)promptRow=null;paintTop();};
        goBtn.addEventListener('click',()=>{const ask=input.value.trim();close();run(ask);});
        cancel.addEventListener('click',close);
        input.addEventListener('keydown',e=>{
            if(e.key==='Enter'){e.preventDefault();goBtn.click();}
            if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
        });
        row.append(input,goBtn,cancel);
        promptRow={el:row,by,view:topView};
        topTools.append(row);paintTop();input.focus();
    }
    animateBtn.addEventListener('click',()=>{if(animatable()&&!animating)openPromptRow(animateBtn,'🎬 Animate','What should it animate? (optional: empty dry-runs the key operations)',ask=>animate(ask));});
    /** Animate `ask` (the learner's words, or a suggestion's request: `label` names the suggestion). */
    const animate=(ask:string,label?:string)=>void (async()=>{
        const file=selected,diagram=animatable(),host=document.getElementById('viewport');
        if(animating||!file||!diagram||!host)return;
        animating=true;animateBtn.disabled=true;animEmpty.textContent=ANIM_EMPTY;
        // Straight to the Animation tab, where the animation will dock: the placeholder at the end of it, under the
        // cards there (as the Illustration tab's), until it comes back and takes its place.
        animPendingLabel.textContent=label?`Generating animation: ${label}…`:`Generating animation of ${file.path.split('/').pop()}…`;
        animPane.append(animPending);
        topView='animation';try{localStorage.setItem(TOP_KEY,topView);}catch{/* not kept */}paintTop();
        animPending.scrollIntoView({block:'nearest',behavior:'smooth'});
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as {title?:string}|undefined;
        const caption=(diagram as {caption?:string}).caption;
        try{
            const got=await requestAnimation({
                topic:ask?`Animate this: ${ask} (for ${file.path}, on the data structures of its diagram where they fit)`
                    :`Animate how ${file.path} works on the data structures of its diagram: a short dry run of its key operations on a small example, the step that matters most first.`,
                context:[`Lesson: ${state.lessonSpec?.title??''}`,`Scene: ${scene?.title??''}`,caption?`The diagram's caption: ${caption}`:'',
                    `Code (${file.path}):\n${file.source.slice(0,3000)}`].filter(Boolean).join('\n'),
                // Its lines, numbered: each step names the line it does, and the code follows the animation.
                code:{path:file.path,lines:file.source.split('\n')},
                structure:diagram});
            animPending.remove();
            if(!got.plan){
                animateBtn.title=`No animation came back${got.reason?`: ${got.reason}`:''}. Click to try again.`;
                animEmpty.textContent=`No animation came back${got.reason?`: ${got.reason}`:''}. Try 🎬 Animate again.`;
                paintTop();return;
            }
            animateBtn.title=ANIMATE_TITLE;
            const o=openAnimationOverlay(host,got.plan,placeInView(host),{at:animationPlaceNow()});
            dockAnimation(o);   // and scrolled to
            void replayAnimation(o);
        }finally{animating=false;animateBtn.disabled=false;if(animPending.isConnected){animPending.remove();paintTop();}}
    })();
    structureHooks={
        get(){
            if(!selected?.structure)return null;
            if(drawnStructure!==selected.structure||!drawnDiagram)renderStructurePane();
            return drawnDiagram?{path:selected.path,rendered:drawnDiagram,host:structPane}:null;
        },
        illustrations(){
            if(!selected&&!stepDiagrams().length&&!shownVisuals.length)return [];
            renderStructurePane();
            // The recipe first (it is drawn first), so a walk-through of it points at it, not at the illustration.
            return [...shownIlls,...stepIlls,...(drawnRecipeIll?[drawnRecipeIll]:[]),...(veiled?[]:fileIlls),...drawnIllustrations.map(({id,title,rendered,host})=>({id,title,rendered,host}))];
        },
        reveal(){
            const panel=document.getElementById('scene-dock-panel'),tab=document.querySelector<HTMLElement>('.dock-tab[data-dock-tab="code"]');
            const changed=topView!=='structure'||!panel?.classList.contains('open')||!tab?.classList.contains('active');
            if(changed)openCodePanel('structure');
            return changed;
        },
        fullscreen:()=>topView==='structure',
        shown(){
            const panel=document.getElementById('scene-dock-panel'),tab=document.querySelector<HTMLElement>('.dock-tab[data-dock-tab="code"]');
            const on=topView==='structure'&&!structPane.hidden&&!!panel?.classList.contains('open')&&!!tab?.classList.contains('active');
            return on&&selected&&(selected.structure||drawnIllustrations.length||stepIlls.length||fileIlls.length||shownIlls.length)?selected.path:on&&shownIlls.length?NO_FILE:'';
        },
    };
    codeViewHooks={
        show(view){
            if(!(['files','tree','structure','animation'] as string[]).includes(view))return false;
            topView=view as TopView;paintTop();return true;
        },
        current:()=>topView,
    };
    registerAnimationDock({pane:animPane,
        // Docked, it is shown: the side panel's Code tab opened if another is, and this tab.
        show(){topView='animation';paintTop();const tab=document.querySelector<HTMLElement>('[data-dock-tab="code"]');if(tab&&!tab.classList.contains('active'))tab.click();},
        hide(){paintTop();}});
    focusHook=(kind,path,at)=>{
        let tries=0;
        const go=()=>{
            // The step's file not open yet (its scene still loading): try again next frame, for up to a second.
            if(path&&selected?.path!==path&&tries++<60){requestAnimationFrame(go);return;}
            if(at&&(state.currentSceneIndex!==at.scene||state.currentStepIndex!==at.step)&&tries++<60){requestAnimationFrame(go);return;}
            openCodePanel('structure');
            renderStructurePane();
            const target=structPane.querySelector<HTMLElement>(kind==='step'?':scope > .code-step-diagram, :scope > .code-step-more':kind==='recipe'?':scope > .code-recipe':':scope > .sv-figure, :scope > .code-more-diagram:not(.code-step-more)');
            if(!target)return;
            target.scrollIntoView({block:'start',behavior:'smooth'});
            target.tabIndex=-1;target.focus({preventScroll:true});
            target.classList.remove('ill-focus');void target.offsetWidth;target.classList.add('ill-focus');
            window.setTimeout(()=>target.classList.remove('ill-focus'),1600);
        };
        go();
    };
    /** The open file's diagram; redrawn only when the file (or its diagram) changes, so scrolling stays put. */
    function renderStructurePane() {
        const diagram=selected?.structure,recipe=selected?.recipe,added=addedFor(selected?.path),addedNow=JSON.stringify(added),own=stepDiagrams(),more=moreIllustrations(selected);
        const ownNow=`${state.currentSceneIndex}/${state.currentStepIndex}/${JSON.stringify(own)}`,moreNow=JSON.stringify(more),shownNow=shownVisuals.map(d=>d.id).join(' ');
        if(diagram===drawnStructure&&recipe===drawnRecipe&&ownNow===drawnStep&&moreNow===drawnMore&&addedNow===drawnAdded&&shownNow===drawnShown&&structPane.childElementCount)return;
        drawnStep=ownNow;drawnMore=moreNow;drawnStructure=diagram;drawnRecipe=recipe;drawnAdded=addedNow;drawnShown=shownNow;
        // The kept list follows the file shown.
        pinnedIllustrations.refresh();
        // The generated ones drawn before go (their hover Ask-AI with them).
        for(const ill of drawnIllustrations)ill.unask();
        drawnIllustrations=[];
        for(const ill of [...shownIlls,...stepIlls,...fileIlls])ill.unask();
        shownIlls=[];stepIlls=[];fileIlls=[];
        if(!diagram){
            drawnDiagram=null;
            if(!added.length&&!recipe&&!own.length&&!more.length&&!shownVisuals.length){
                const empty=document.createElement('div');empty.className='code-structure-empty';
                empty.textContent=selected?`No illustration for ${selected.path} yet. ✦ Illustrate makes one, or ask the chat ("draw a diagram of …").`
                    :files.length?'Open a code file to see its structure.':'This lesson has no code files, so nothing to illustrate yet.';
                structPane.replaceChildren(empty);return;
            }
            structPane.replaceChildren();
        }else{
            drawnDiagram=drawDiagram(structPane,diagram);
            paintStructureVeil();
            // The lesson's own: copy, JSON and notebook on its title row (it is not kept or taken off).
            illustrationTools(structPane,diagram as unknown as Record<string,unknown>,null,{standard:'structure'});
        }
        // The file's Algorithm Recipe first, over its illustration: the steps as a short cheat sheet to rebuild the code
        // from memory, drawn by the same renderer (a structure diagram in the file's `recipe`).
        // Its own tools and Ask AI (hover an element, ✦ the whole), as an illustration's.
        recipeUnask?.();recipeUnask=null;drawnRecipeIll=null;
        if(recipe){
            const box=document.createElement('section');box.className='code-recipe';
            structPane.prepend(box);
            const rendered=drawDiagram(box,recipe);
            illustrationTools(box,recipe as unknown as Record<string,unknown>,null,{standard:'recipe'});
            const title=`Algorithm Recipe: ${String(recipe.title??selected?.path??'')}`;
            drawnRecipeIll={id:'recipe',title,rendered,host:box};
            paintStructureVeil();
            recipeUnask=enableStructureAsk(box,()=>selected?{rendered,place:{where:`${STRUCTURE_PLACE}, drawn first, above the illustration`,path:selected.path,title:String(recipe.title??''),recipe:true}}:null);
        }
        // The step's own illustration over both: it is about where the learner is now.
        const first=stepDiagram()?1:0;
        stepIlls=[...drawLessonIllustrations(own.slice(0,first),'code-step-diagram','step',STEP_PLACE,stepName(),true),
            ...drawLessonIllustrations(own.slice(first),'code-more-diagram code-step-more','step-more',STEP_PLACE,stepName(),true)];
        structPane.prepend(...stepIlls.slice(0,first).map(ill=>ill.host));
        // The further ones (`illustrations`) after the standard ones, the structure and the recipe: the step's, then the
        // file's, over what was made here.
        structPane.append(...stepIlls.slice(first).map(ill=>ill.host));
        fileIlls=drawLessonIllustrations(more,'code-more-diagram','more',STRUCTURE_PLACE,selected?.path??'',false);
        structPane.append(...fileIlls.map(ill=>ill.host));
        if(fileIlls.length)paintStructureVeil();
        added.forEach((d,k)=>{
            const box=document.createElement('section');box.className='code-added-diagram';
            const id=illustrationIdOf(d);box.dataset.ill=id;
            const takeOff=()=>{if(!selected)return;writeAdded(selected.path,addedFor(selected.path).filter((_,i)=>i!==k));renderStructurePane();};
            structPane.append(box);
            const rendered=drawDiagram(box,d);
            illustrationTools(box,d,{id,takeOff});
            // Its own ✦ (the whole illustration) and hover asks, as the lesson's diagram has.
            const title=String(d.title??'');
            const unask=enableStructureAsk(box,()=>selected?{rendered,place:{where:STRUCTURE_PLACE,path:selected.path,...(title?{title}:{})}}:null);
            drawnIllustrations.push({id,title,diagram:d,rendered,host:box,unask});
        });
        // The tutor's last, the newest at the end, as they come in the conversation.
        shownIlls=drawShown();
        structPane.append(...shownIlls.map(ill=>ill.host));
        void paintIllustrationPins();
    }
    /** The tutor's illustrations, each with its tools and a × that takes it off the tab. */
    function drawShown():LessonIllustration[]{
        return shownVisuals.map(d=>{
            const box=document.createElement('section');box.className='code-shown-visual';box.dataset.visual=String(d.id??'');
            const rendered=drawDiagram(box,d),title=String(d.title??''),place={where:SHOWN_PLACE,path:'',...(title?{title}:{})};
            illustrationTools(box,d,null,{ofStep:true});
            const x=document.createElement('button');x.type='button';x.className='code-copy-btn';x.textContent='×';
            x.title='Take it off the tab';x.setAttribute('aria-label',x.title);
            x.addEventListener('click',()=>showIllustrations(shownVisuals.filter(o=>o!==d)));
            box.querySelector('.sv-title-tools')?.append(x);
            return {id:illustrationIdOf(d),title,rendered,host:box,unask:enableStructureAsk(box,()=>({rendered,place}))};
        });
    }
    shownVisualsHook=(list,focus)=>{
        if(topView==='structure')renderStructurePane();
        if(!focus)return;
        openCodePanel('structure');renderStructurePane();
        // Once the tab is laid out: it may only just have opened.
        window.setTimeout(()=>{
            const box=shownIlls[list.indexOf(focus)]?.host;
            if(box)structPane.scrollTo({top:structPane.scrollTop+box.getBoundingClientRect().top-structPane.getBoundingClientRect().top,behavior:'smooth'});
        },50);
    };
    /** The lesson's illustrations of one owner (the step, or the open file), each in its own box with its tools, its type as
     *  a tag and its Ask AI. Ids for a walk-through: `step`, `more`, `more-2`, …. The caller places the boxes. */
    function drawLessonIllustrations(list:Diagram[],cls:string,idBase:string,where:string,path:string,ofStep:boolean):LessonIllustration[]{
        return list.map((d,k)=>{
            const box=document.createElement('section');box.className=cls;
            const rendered=drawDiagram(box,d),title=String(d.title??''),place={where,path,...(title?{title}:{})};
            illustrationTools(box,d,null,{ofStep,standard:cls==='code-step-diagram'?'structure':''});
            return {id:k?`${idBase}-${k+1}`:idBase,title,rendered,host:box,unask:enableStructureAsk(box,()=>ofStep||!veiled?{rendered,place}:null)};
        });
    }
    /**
     * An illustration's own tools on its title row, right-aligned (as its ✦ Ask-AI is): copy as JSON, show as JSON (in
     * the app's JSON viewer), add to the notebook; then, for one made now (`own`), ⋯ (Pin / Unpin, and Delete once it
     * is kept) and × (off the tab; a kept one stays kept).
     */
    function illustrationTools(host:HTMLElement,d:Record<string,unknown>,own:{id:string;takeOff:()=>void}|null,{ofStep=false,standard=''}:{ofStep?:boolean;standard?:'structure'|'recipe'|''}={}){
        const figure=host.querySelector<HTMLElement>(':scope > .sv-figure');
        if(!figure)return;
        let row=figure.querySelector<HTMLElement>(':scope > .sv-title');
        if(!row){row=document.createElement('figcaption');row.className='sv-title';figure.prepend(row);}
        row.classList.add('sv-title-row');
        // What it is, as a tag: its own type, else which of the standard ones it is (structure, recipe).
        const type=typeof d.type==='string'&&d.type?d.type:standard;
        if(type){
            const tag=document.createElement('span');tag.className='sv-type-tag';tag.textContent=type.replace(/-/g,' ');row.append(tag);
        }
        const tools=document.createElement('span');tools.className='sv-title-tools';
        const json=()=>JSON.stringify(d,null,2);
        const copy=copyButton('code-added-copy','Copy this illustration as JSON',json);
        const asJson=document.createElement('button');asJson.type='button';asJson.className='code-copy-btn';asJson.innerHTML=BRACES_ICON;
        asJson.title='Show this illustration as JSON';asJson.setAttribute('aria-label',asJson.title);
        // One made here: the prompt it was drawn from comes first.
        asJson.addEventListener('click',()=>{
            const {[ILLUSTRATION_PROMPT_KEY]:prompt,...rest}=d;
            showJson(prompt?{[ILLUSTRATION_PROMPT_KEY]:prompt,...rest}:rest,typeof d.title==='string'&&d.title?`Illustration JSON: ${d.title}`:'Illustration JSON');
        });
        const keep=document.createElement('button');keep.type='button';keep.className='code-copy-btn';keep.innerHTML=NOTEBOOK_ICON;
        keep.title='Add this illustration to your notebook';keep.setAttribute('aria-label',keep.title);
        keep.addEventListener('click',()=>{
            const diagram=structuredClone(d);
            if(ofStep){contributeToNotebook({type:'diagram',title:String(diagram.title??stepName()),diagram});return;}
            if(!selected)return;
            contributeToNotebook({type:'diagram',title:String(diagram.title??selected.path),diagram,source:{code:{path:selected.path}}});
        });
        tools.append(copy,asJson,keep);
        if(own){
            // 📌 as an animation's: pin stores it for this file, unpin removes it from storage (pressed while kept, in sync
            // with the store wherever it changed). × only takes it off the tab.
            const pin=document.createElement('button');pin.type='button';pin.className='code-copy-btn code-ill-pin';pin.innerHTML=PIN_ICON;
            pin.addEventListener('click',()=>void (async()=>{
                if(!selected)return;
                if(pin.getAttribute('aria-pressed')==='true')await illustrationStore.delete(own.id).catch(()=>undefined);
                else await illustrationStore.save({id:own.id,lesson:lessonId(),path:selected.path,where:illustrationWhere({lesson:lessonId(),path:selected.path}),
                    title:String(d.title??selected.path),diagram:structuredClone(d),savedAt:Date.now()}).catch(()=>undefined);
                window.dispatchEvent(new CustomEvent(PINNED_ILLUSTRATIONS_EVENT));
            })());
            const remove=document.createElement('button');remove.type='button';remove.className='code-copy-btn';remove.textContent='×';
            remove.title='Take it off the tab (a pinned one stays kept: ⋯ in the tab bar brings it back)';remove.setAttribute('aria-label',remove.title);
            remove.addEventListener('click',own.takeOff);
            tools.append(pin,remove);
        }
        row.append(tools);
    }
    /** Every illustration's 📌 as the store has it now: pressed once kept, whoever kept or removed it. */
    async function paintIllustrationPins(){
        for(const box of structPane.querySelectorAll<HTMLElement>('.code-added-diagram[data-ill]')){
            const kept=!!(await illustrationStore.get(box.dataset.ill!).catch(()=>null));
            const pin=box.querySelector<HTMLButtonElement>('.code-ill-pin');
            if(!pin)continue;
            const t=kept?'Unpin: no longer kept for this file':'Pin: keep this illustration for this file (⋯ in the tab bar lists the kept ones)';
            pin.setAttribute('aria-pressed',String(kept));pin.title=t;pin.setAttribute('aria-label',t);
        }
    }
    window.addEventListener(PINNED_ILLUSTRATIONS_EVENT,()=>{void paintIllustrationPins();pinnedIllustrations.refresh();});
    const title=document.createElement('div');title.className='code-file-title';
    const titleText=document.createElement('span');titleText.className='code-file-path';
    const execution=document.createElement('div');execution.className='code-execution-status';execution.setAttribute('role','status');
    let lastExecution='',lastLines=new Set<number>(),lastPlace='',lastScopeKey='',lastViewKey='';
    // Without sections to hide behind their titles, hiding the code for practice blurs the running block.
    let veiled=false,modeBeforeHiding:StructureMode='plain';
    // Each section's tone as the panel paints it (in turn over the sections it shows), for Type along to match.
    let tones=new Map<string,string>();
    const body=document.createElement('div');body.className='code-source';body.setAttribute('aria-label','Source code');
    const actions=document.createElement('div');actions.className='code-selection-actions';actions.hidden=true;
    const selectionLabel=document.createElement('span');
    let lesson: AlgeBenchLessonSpec | null | undefined, files: CodeFile[]=[], selected: CodeFile | undefined;
    // The selection: one or more ranges of lines, sorted and apart; first and last span them all. anchor: where a
    // Shift-click extends from (the line last clicked on its own).
    let ranges:LineRange[]=[],anchor=0;
    const lastPickMods={add:false};   // a section title's click: ⌘/Ctrl held
    let first=0,last=0,excerpt='',active: CompiledExpr|null=null,followed: CodeFile | undefined;
    /** The file the learner picked from the tree: it stays on steps with no code of their own. */
    let picked: CodeFile | undefined;
    /** Pseudocode in place of its code (the toolbar's Pseudocode switch): kept as the steps move on, until switched
     *  back or a file is picked. cameFrom: the code it was opened from, the way back. */
    let pseudoOn=false,cameFrom: CodeFile | undefined;
    /** Paired pseudocode is hidden (the veil) while Type along is open, until Compare shows it. autoHid: hidden by that. */
    let autoHid=false;
    /** The file to show for one a step names: its pseudocode while the switch is on. */
    const shownFor=(file:CodeFile)=>pseudoOn&&!isPseudoPath(file.path)?pseudoPair(file,files)??file:file;
    /**
     * Paired pseudocode shown for the code the step runs: the code's running function, found as for the code itself,
     * carried over by section id (code-sections.ts sectionMap). scope: its pseudocode region, or null where the
     * running code has no paired section (nothing is put in its place: held); executing: the paired section of the
     * executing line. Null for code, for unpaired pseudocode, and for pseudocode with no section paired (read whole).
     */
    let mirror:{code:CodeFile;map:SectionMap;scope:{from:number;to:number}|null;executing:Set<string>;held:boolean}|null=null;
    const warnedMaps=new Set<string>();
    function mirrorOf(code:CodeFile,pseudo:CodeFile,line:number|null){
        const map=sectionMap(code,pseudo),key=`${code.path}|${pseudo.path}`;
        if(!warnedMaps.has(key)){warnedMaps.add(key);for(const w of map.warnings)console.warn(`[code ⇄ pseudocode] ${w}`);}
        if(!map.ids.size)return null;
        const codeScope=line?inlineScope(code.source,new Set([line])):null;
        const region=codeScope?mapRegion(map,codeScope,line!):null;
        return {code,map,scope:region?{from:region.from,to:region.to}:null,executing:new Set(region?.executing?[region.executing]:[]),held:!region};
    }
    /** The running function of the open file: the code's own, or for paired pseudocode its mapped region. */
    function scopeOf(lines:Set<number>){return mirror?mirror.scope:selected?inlineScope(selected.source,lines):null;}
    function follow(file:CodeFile){followed=file;const shown=shownFor(file);if(shown!==file)cameFrom=file;open(shown);}
    let references: CodeReference[]=[],codeCalls: CodeCall[]=[],codeUses: CodeUse[]=[];
    // The uses of a variable lit from its tooltip: each kind (Reads, Updates, Grows, Shrinks) switched on with its lines.
    let finding:{name:string;kinds:Map<CodeUseKind,number[]>;notes:CodeUseNote[]}|null=null;
    // The annotation of each annotated-expression span, and the rendered markdown of each entry's text.
    const docEntries=new WeakMap<HTMLElement,CodeAnnotation>(),docHtml=new Map<string,string>();
    // What the calls just made returned, by call key (codeRef.returnsExpr); empty when the run records none.
    let returns=new Map<string,unknown>();
    const settings=loadSettings();
    presentCode=()=>settings.presentCode;
    const compiled=new Map<string,CompiledExpr|null>();
    const targets=document.createElement('div');targets.className='code-step-targets';targets.hidden=true;
    // ✦ in the header, beside ⋯: explains the selection, or with none, the active code (the function running now).
    const ask=makeAiAskButton('ai-ask-btn','Ask AI about this code: the selection, or the running function',()=>{
        if(!selected)return null;
        const scope=first?{from:first,to:last}:scopeOf(lastLines)??{from:1,to:selected.source.split('\n').length};
        const text=first?excerpt:selected.source.split('\n').slice(scope.from-1,scope.to).join('\n');
        if(selected.proof){
            const title=proofs.get(selected.proof)?.proof.title??selected.path,at=first===last?`line ${first}`:`lines ${first}–${last}`;
            return {display:first?`Explain this part of the proof · ${at}`:'Explain this proof',
                text:first?`Explain ${at} of the proof text in the context (“${title}”): what is claimed there, why it holds, and what the proof needs it for.\nSelected text:\n${text}`
                    :`Explain the proof in the context (“${title}”), following its text from the claim to the conclusion.`};
        }
        // The scene, step, sliders and the running function are in the chat's context already: only what it lacks is sent.
        const ctx=contextScope();
        const display=codePromptQuestion({label:'Explain this code',prompt:''},{source:selected.source,first:scope.from,last:scope.to});
        if(!first&&ctx&&ctx.from===scope.from&&ctx.to===scope.to)
            return {display,text:`Explain the active code (the Active Code in the context: ${selected.path}, lines ${scope.from}–${scope.to}) in the context of the current lesson. This source is displayed, not executed.`};
        return {display,text:`Explain this ${first?'selected':'active'} code in the context of the current lesson. This source is displayed, not executed.\nFile: ${selected.path}\nLines: ${first&&ranges.length>1?rangesLabel(ranges).replace(/^Lines /,'')+' (the lines between are left out, marked …)':`${scope.from}–${scope.to}`}\n${first?'Selected':'Active'} text:\n${text}`};
    });
    const jump=document.createElement('button');jump.type='button';jump.textContent='↗ Go to step';
    const what=document.createElement('span');what.className='code-line-actions';
    // "+ Watch": the selected expression, evaluated at every frame and shown on its line (code-watch.ts).
    const watch=document.createElement('button');watch.type='button';watch.textContent='+ Watch';watch.className='code-watch-btn';
    const watchError=document.createElement('span');watchError.className='code-watch-error';watchError.setAttribute('role','alert');watchError.hidden=true;
    const modes=structureModes();
    // Hide code, as Type along's button: one switch, so the two always agree (setHidden tells Type along).
    const hideCode=document.createElement('button');hideCode.type='button';hideCode.className='code-hide-btn';
    hideCode.title='Hide code: practise the running block from memory (the same switch as Type along\'s Hide code)';
    hideCode.setAttribute('aria-label','Hide code');hideCode.setAttribute('aria-pressed','false');
    hideCode.innerHTML=HIDE_CODE_ICON;
    hideCode.addEventListener('click',()=>{if(selected){autoHid=false;setHidden(!veiled);}});
    // Type along in focus mode, from the read-only code: one click to type the running block (Type along's own focus
    // switch). Shown only while Type along has a block to practise here.
    const typeAlong=document.createElement('button');typeAlong.type='button';typeAlong.className='code-hide-btn code-typealong-btn';
    typeAlong.title='Type along: type this code from memory, in focus mode';typeAlong.setAttribute('aria-label',typeAlong.title);
    typeAlong.innerHTML=WINDOW_FULLSCREEN_ICON;typeAlong.hidden=true;
    typeAlong.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('algebench:practicefocus')));
    window.addEventListener('algebench:practiceavailable',e=>{typeAlong.hidden=!(e as CustomEvent<{available:boolean}>).detail.available;});
    // Code ⇄ its pseudocode, paired by name (bucket.py ↔ bucket.pseudo): shown only when the open file has a partner.
    const pseudoBtn=document.createElement('button');pseudoBtn.type='button';pseudoBtn.className='code-pseudo-btn';
    pseudoBtn.textContent='Pseudocode';pseudoBtn.hidden=true;pseudoBtn.setAttribute('aria-pressed','false');
    pseudoBtn.addEventListener('click',()=>{
        if(!selected)return;
        if(selected.proof){leaveProof(true);return;}
        // On the empty state: back to its code.
        if(emptyFor===selected){pseudoOn=false;open(selected);return;}
        const other=pseudoPair(selected,files,cameFrom);
        // Code with no pseudocode yet: the empty state, which generates one only when asked.
        if(!other){if(!isPseudoFile(selected)){pseudoOn=true;showPseudoEmpty(selected);}return;}
        pseudoOn=isPseudoPath(other.path);
        if(pseudoOn)cameFrom=selected;
        if(picked===selected)picked=other;   // a picked file stays picked, as its other side
        open(other);
    });
    // The proof's text in place of the code, as Pseudocode is: the proof the Proof panel is at, else the nearest one here.
    // Pressed again, back to what was shown before it.
    const proofBtn=document.createElement('button');proofBtn.type='button';proofBtn.className='code-pseudo-btn code-proof-btn';
    proofBtn.textContent='Proof';proofBtn.hidden=true;proofBtn.setAttribute('aria-pressed','false');
    proofBtn.addEventListener('click',()=>{
        if(selected?.proof){leaveProof();return;}
        const id=proofHere(),at=lesson;
        if(id)void restored.then(()=>{if(lesson===at&&proofHere()===id)showProofText(id,proofStep?.id===id?proofStep.section:GOAL_SECTION);});
    });
    // A proof text's way to its original in the Proof panel, at the step of the line picked (else of the step lit now).
    const proofLink=document.createElement('button');proofLink.type='button';proofLink.className='code-pseudo-btn code-proof-link';proofLink.textContent='↗';proofLink.hidden=true;
    proofLink.title='Show in the Proof panel, at the step of the line you picked';proofLink.setAttribute('aria-label',proofLink.title);
    proofLink.addEventListener('click',()=>{if(selected?.proof)toProof(selected.proof,first?sectionOfLine(selected,first):undefined);});
    // Generated pseudocode only (never an authored file): ↻ writes it again, asked how it should differ if the learner
    // likes; × removes it, back to Generate.
    const regenGen=document.createElement('button');regenGen.type='button';regenGen.className='code-copy-btn code-pseudo-regen-btn';regenGen.textContent='↻';
    regenGen.hidden=true;regenGen.title='Regenerate this pseudocode: the same algorithm, written again, with your own request if you like';
    regenGen.setAttribute('aria-label','Regenerate this pseudocode');regenGen.setAttribute('aria-expanded','false');
    const dropGen=document.createElement('button');dropGen.type='button';dropGen.className='code-copy-btn code-pseudo-discard';dropGen.textContent='×';
    dropGen.hidden=true;dropGen.title='Remove this generated pseudocode';dropGen.setAttribute('aria-label',dropGen.title);
    /** The code whose generated pseudocode is shown, or null when what is shown isn't generated pseudocode. */
    const generatedCode=()=>!selected||!generated.isGenerated(selected)?null:selected.proof?proofs.get(selected.proof)?.source??null:pseudoPair(selected,files,cameFrom)??null;
    dropGen.addEventListener('click',()=>{
        const code=generatedCode();
        if(!code||!selected||generating.has(genKey(code)))return;
        const id=selected.id;
        void generated.discard(code).catch(e=>console.warn('[code ⇄ pseudocode] could not remove the kept one:',e instanceof Error?e.message:e));
        generateErrors.delete(genKey(code));
        if(picked?.id===id)picked=code;
        files=files.filter(f=>f.id!==id);tree.replaceChildren();build(fileTree(files),tree);
        if(code.proof)picked=code;else pseudoOn=true;
        open(code);showPseudoEmpty(code);pseudocodeChanged();
    });
    // Regenerate's box, under the title: the request (may be empty), and how it is going. The pseudocode stays on screen
    // and in use until a new one has arrived; if none does, it says why and nothing has changed.
    const regenBox=document.createElement('form');regenBox.className='code-pseudo-regen';regenBox.hidden=true;
    const regenAsk=document.createElement('textarea');regenAsk.className='code-pseudo-regen-ask';regenAsk.rows=2;regenAsk.maxLength=1000;
    regenAsk.placeholder='What should be different? (optional) e.g. shorter, more comments, plainer names';regenAsk.setAttribute('aria-label','What should be different (optional)');
    const regenGo=document.createElement('button');regenGo.type='submit';regenGo.className='code-pseudo-generate';
    const regenClose=document.createElement('button');regenClose.type='button';regenClose.className='code-pseudo-generate code-pseudo-regen-close';regenClose.textContent='Close';
    const regenStatus=document.createElement('div');regenStatus.className='code-pseudo-empty-status';regenStatus.setAttribute('role','status');
    const regenRow=document.createElement('div');regenRow.className='code-pseudo-regen-row';regenRow.append(regenGo,regenClose,regenStatus);
    regenBox.append(regenAsk,regenRow);
    /** The code whose Regenerate box is open. */
    let regenFor='';
    const busyStatus=(into:HTMLElement,text:string)=>{const dots=document.createElement('div');dots.className='chat-loading';dots.innerHTML='<span></span><span></span><span></span>';into.replaceChildren(dots,text);};
    function paintRegen(){
        const code=generatedCode(),k=code?genKey(code):'',busy=!!k&&generating.has(k),error=k?regenErrors.get(k):undefined;
        regenGen.hidden=dropGen.hidden=!code;dropGen.disabled=busy;
        // Closed or not, a regeneration under way or one that failed shows.
        regenBox.hidden=!code||!(regenFor===k||busy||error);
        regenGen.setAttribute('aria-expanded',String(!regenBox.hidden));regenGen.classList.toggle('busy',busy);
        if(regenBox.hidden)return;
        regenAsk.disabled=regenGo.disabled=busy;regenGo.textContent=busy?'Regenerating…':error?'Try again':'Regenerate';regenClose.hidden=busy;
        regenStatus.classList.toggle('failed',!!error&&!busy);
        if(busy)busyStatus(regenStatus,'Writing it again. The one below stays until the new one is ready.');
        else regenStatus.textContent=error??`The ${code?.proof?'proof':'algorithm'} stays the same.`;
    }
    const closeRegen=()=>{const code=generatedCode();if(code)regenErrors.delete(genKey(code));regenFor='';regenAsk.value='';paintRegen();};
    regenGen.addEventListener('click',()=>{
        const code=generatedCode();
        if(!code)return;
        if(!regenBox.hidden&&!generating.has(genKey(code))){closeRegen();return;}
        regenFor=genKey(code);paintRegen();regenAsk.focus();
    });
    regenClose.addEventListener('click',closeRegen);
    regenBox.addEventListener('submit',e=>{e.preventDefault();const code=generatedCode();if(code)void regeneratePseudo(code,regenAsk.value.trim());});
    regenAsk.addEventListener('keydown',e=>{
        if(e.key==='Escape'){e.stopPropagation();closeRegen();}
        else if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();regenBox.requestSubmit();}
    });
    function paintPseudo(){
        paintRegen();
        pillsAt=here();
        const proof=proofHere(),told=!!selected?.proof,under=told?codeUnderProof():undefined;
        proofBtn.hidden=!proof;proofBtn.setAttribute('aria-pressed',String(told));proofLink.hidden=!told;
        if(proof){
            const {proof:its,source}=proofs.get(proof)!,name=its.title??proof;
            proofBtn.title=told?(under?`Back to ${under.path}`:'Close the proof text'):writtenOf(source,files)?`Proof: “${name}”, told in plain lines`:`Proof: “${name}” has no text yet; you can generate it`;
        }
        const other=selected?pseudoPair(selected,files,cameFrom):null,empty=!!selected&&emptyFor===selected,on=empty||(!!selected&&isPseudoPath(selected.path));
        // Any code file has it (its pseudocode, or the way to make one); pseudocode only when it has its code.
        pseudoBtn.hidden=!selected||(isPseudoFile(selected)&&!other);pseudoBtn.setAttribute('aria-pressed',String(on));
        pseudoBtn.title=empty?'Back to the code':on?`Back to the code (${other?.path})`:other?`Pseudocode: the same algorithm in plain steps (${other.path})`
            :'Pseudocode: none for this file yet; you can generate it';
        if(told){
            const code=under&&codeOf(under);
            pseudoBtn.hidden=!code;pseudoBtn.setAttribute('aria-pressed','false');
            if(code)pseudoBtn.title=pseudoPair(code,files)?`Pseudocode of ${code.path}`:`Pseudocode: none for ${code.path} yet; you can generate it`;
        }
        const what=selected?.proof?'proof text':'pseudocode';
        regenGen.title=`Regenerate this ${what}: the same ${selected?.proof?'proof':'algorithm'}, written again, with your own request if you like`;regenGen.setAttribute('aria-label',`Regenerate this ${what}`);
        dropGen.title=`Remove this generated ${what}`;dropGen.setAttribute('aria-label',dropGen.title);
    }
    /** Pseudocode by language or name: never offered pseudocode of its own. */
    const isPseudoFile=(file:CodeFile)=>isPseudoPath(file.path)||codeLanguage(file)==='pseudocode';
    /**
     * Pseudocode generated on demand (the pseudocode_generation expert): kept with the lesson, by file and source, as
     * soon as it is written (generated-pseudocode.ts). Added to the panel's files, it pairs with its code
     * by name like an authored one, so switching, sections, the modes and Type along work on it unchanged.
     */
    const generated=createGeneratedPseudocode(pseudocodeStore,lessonId);
    const generating=new Map<string,Promise<void>>(),generateErrors=new Map<string,string>(),regenErrors=new Map<string,string>();
    /** Generated files the browser would not store: they last as long as the page. */
    const unsaved=new Set<string>();
    let restored:Promise<void>=Promise.resolve();
    const genKey=(code:CodeFile)=>`${lessonId()}|${code.path}|${code.source.length}|${code.source}`;
    /**
     * The lesson's proofs, by id, each with the source its proof text is written from (proof-text.ts). A proof text is
     * a file of the panel like pseudocode, and comes about the same way, but its other side is the proof, not code.
     */
    let proofs=new Map<string,{proof:Proof;source:CodeFile}>();
    function readProofs(){
        proofs=new Map();
        for(const {proof} of collectAllProofs(state.lessonSpec as Parameters<typeof collectAllProofs>[0])){
            const id=proofIdOf(proof);
            if(id&&!proofs.has(id))proofs.set(id,{proof,source:proofSource(proof,stripHtmlMacros)});
        }
    }
    const proofSources=()=>[...proofs.values()].map(p=>p.source);
    /** What is written for a source, among `list`: a code file's pseudocode, a proof's text. */
    const writtenOf=(source:CodeFile,list:readonly CodeFile[])=>source.proof?list.find(f=>f.proof===source.proof)??null:pseudoPair(source,list);
    /** Where the lesson stands, and where it stood when a proof text was opened: it stays open until the learner moves on. */
    const here=()=>`${state.currentSceneIndex}:${state.currentStepIndex}`;
    let proofAt='',toProofNow=false;
    const holdsProof=()=>{
        if(!selected?.proof||selected!==picked)return false;
        if(state._proofSyncInProgress)proofAt=here();   // the proof itself moved the lesson, to the step's scene
        return toProofNow||proofAt===here();
    };
    /** The lesson's place the pills were painted for: another place may have another proof. */
    let pillsAt='';
    /** The proof the Proof pill stands for: the one whose text is shown, the one the Proof panel is at, else the nearest one in reach here. */
    function proofHere():string|undefined {
        if(selected?.proof)return selected.proof;
        const near=collectAllProofs(state.lessonSpec as Parameters<typeof collectAllProofs>[0])
            .filter(e=>_isProofInContext(e,state.currentSceneIndex,state.currentStepIndex)).map(e=>proofIdOf(e.proof)).filter(id=>proofs.has(id));
        return near.find(id=>id===proofStep?.id)??near[near.length-1];
    }
    /** What a proof text was opened over, where, and whether the learner had picked it: the way back. */
    let beside:{file:CodeFile;picked:boolean;at:string}|null=null;
    /** The file under the proof text: the one it was opened over, or, where the proof has moved the lesson since, this step's own. */
    function codeUnderProof():CodeFile|undefined {
        const file=beside?files.find(f=>f.id===beside!.file.id):undefined;
        return beside?.at===here()?file??followed:followed??file;
    }
    /** The code of a file: itself, or what a pseudocode is for. */
    const codeOf=(file:CodeFile)=>isPseudoFile(file)?pseudoPair(file,files)??undefined:file;
    /** From the proof text back to the code as it was left, or to its pseudocode (or the way to make one). */
    function leaveProof(pseudo=false){
        const under=codeUnderProof(),code=under&&codeOf(under);
        if(!under||(pseudo&&!code)){closeFile();return;}
        const to=pseudo?pseudoPair(code!,files)??code!:under;
        picked=beside?.picked&&beside.file.id===under.id?to:undefined;
        pseudoOn=pseudo||isPseudoPath(to.path);
        if(code&&code!==to)cameFrom=code;
        open(to);
        if(pseudo&&to===code)showPseudoEmpty(code);
    }
    /** The proof itself, at the step a section stands for. Showing it may move the lesson along; the text stays open. */
    function toProof(id:string,section?:string){
        const proof=proofs.get(id)?.proof;
        if(!proof)return;
        toProofNow=true;
        try{openProofStep(id,stepOfSection(proof,section));}finally{toProofNow=false;proofAt=here();}
    }
    /** The step the Proof panel is at, lit on the lines of its text. */
    let proofStep:{id:string;section:string}|null=null;
    function paintProofStep(){
        const section=selected?.proof&&proofStep?.id===selected.proof&&emptyFor!==selected?selected.sections?.find(s=>s.id===proofStep!.section):undefined;
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{const n=Number(row.dataset.line);row.classList.toggle('code-proof-step',!!section&&n>=section.from&&n<=section.to);});
    }
    /** A section of the open proof text, selected whole and brought into view: its middle in the middle, or a tall one from its top. */
    function pickSection(id:string){
        const section=selected?.proof&&emptyFor!==selected?selected.sections?.find(s=>s.id===id):undefined;
        if(!section)return;
        choose(section.from,section.to,selected!.source.split('\n').slice(section.from-1,section.to).join('\n'));
        const [a,b]=[section.from,section.to].map(n=>body.querySelector<HTMLElement>(`.code-line[data-line="${n}"]`));
        if(!a?.offsetHeight||!b)return;
        const top=a.getBoundingClientRect().top,span=b.getBoundingClientRect().bottom-top,box=body.getBoundingClientRect();
        body.scrollTo({top:body.scrollTop+top-box.top-Math.max(24,(box.height-span)/2),behavior:'smooth'});
    }
    window.addEventListener('algebench:stepchange',event=>{
        const {proof,stepIndex}=(event as CustomEvent<{proof?:Proof;stepIndex:number}>).detail;
        if(!proof)return;
        proofStep={id:proofIdOf(proof),section:stepIndex<0?GOAL_SECTION:stepSections(proof)[stepIndex]??''};
        paintProofStep();
        // Gone to in the Proof panel: its lines are selected. Not when the proof only follows the scene, nor when a line of the text led there.
        if(selected?.proof===proofStep.id&&!toProofNow&&!state._proofSyncInProgress)pickSection(proofStep.section);
    });
    // Asked for in the Proof panel: the proof's text, at a step's lines; where there is none yet, the way to make one.
    /** The proof's text open at a section, selected; where there is none yet, its empty state. True when there is a text. */
    function showProofText(id:string,section:string,from?:Point):boolean {
        const source=proofs.get(id)?.source;
        if(!source)return false;
        const panel=document.getElementById('scene-dock-panel');
        if(panel&&!panel.classList.contains('open'))document.getElementById('scene-dock-toggle')?.click();
        const text=writtenOf(source,files);
        if(!selected?.proof)beside=selected?{file:selected,picked:selected===picked,at:here()}:null;
        proofAt=here();picked=text??source;pseudoOn=false;
        if(text){
            window.dispatchEvent(new CustomEvent('algebench:opencode',{detail:{fileId:text.id,line:text.sections?.find(s=>s.id===section)?.from??1,select:false,from}}));
            pickSection(section);
            return true;
        }
        document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="code"]')?.click();
        open(source);showPseudoEmpty(source);
        return false;
    }
    window.addEventListener('algebench:prooftext',event=>{
        const {proof:id,section,from}=(event as CustomEvent<{proof:string;section:string;from?:Point}>).detail;
        refresh();
        const at=lesson;
        void restored.then(()=>{if(lesson===at)showProofText(id,section,from);});
    });
    // ✦ in the Proof panel: the proof is explained on its text. With the presenter on, a missing text is written first,
    // then the question is asked; it is asked all the same when that fails. In a plain text answer nothing is pointed at.
    // The switch itself says it (presenter.ts presenterOn, which can't be imported here: it imports this module).
    const presenterIsOn=()=>document.getElementById('presenter-toggle-btn')?.getAttribute('aria-pressed')==='true';
    let asking=0;
    window.addEventListener('algebench:proofask',event=>{
        const detail=(event as CustomEvent<{proof:string;section:string;ask:string;handled:boolean}>).detail,{proof:id,section,ask}=detail;
        refresh();
        const source=proofs.get(id)?.source,mine=++asking;
        if(!source||settings.presentCode==='off')return;
        if(writtenOf(source,files)){showProofText(id,section);return;}
        if(!presenterIsOn())return;
        detail.handled=true;
        const at=lesson;
        void (async()=>{
            await restored;
            if(lesson!==at)return;
            if(!showProofText(id,section)){await generatePseudo([source]);if(selected?.proof===id)pickSection(section);}
            // Gone elsewhere meanwhile, or another question asked: this one is dropped.
            if(lesson===at&&asking===mine&&selected?.proof===id)sendAiPrompt(ask,new MouseEvent('click'));
        })();
    });
    /** The text of a proof the learner is looking at: what the tutor and its walk-throughs then speak of, not the code being run. */
    const proofTextNow=()=>selected?.proof&&emptyFor!==selected&&shownPath()?selected:null;
    const generatedFor=(own:readonly CodeFile[])=>[...own,...proofSources()].flatMap(f=>{const g=generated.get(f);return g&&!writtenOf(f,own)?[g]:[];});
    /** The pseudocode kept with the lesson comes back as it loads, each for its code's current source. */
    async function restoreGenerated(own:readonly CodeFile[]){
        const at=lesson;
        const found=(await Promise.all([...own.filter(f=>!isPseudoFile(f)),...proofSources()].filter(f=>!writtenOf(f,own)).map(f=>generated.restore(f).catch(()=>undefined))))
            .filter((f):f is CodeFile=>!!f);
        const fresh=found.filter(f=>!files.some(x=>x.id===f.id));
        if(lesson!==at||!fresh.length)return;
        files=withPairedVisuals([...files,...fresh]);tree.replaceChildren();build(fileTree(files),tree);
        // Its empty state is open: show it.
        const waiting=emptyFor&&selected===emptyFor?files.find(f=>f.id===generated.get(emptyFor!)?.id):undefined;
        if(waiting){if(waiting.proof)picked=waiting;else cameFrom=selected;open(waiting);}
        paintPseudo();pseudocodeChanged();
    }
    /** The code whose missing pseudocode the panel shows as an empty state (selected stays that code). */
    let emptyFor:CodeFile|undefined;
    function showPseudoEmpty(code:CodeFile){
        emptyFor=code;first=last=0;ranges=[];actions.hidden=targets.hidden=true;
        const stem=code.path.replace(/\.[^./]*$/,'');
        titleText.textContent=code.proof?`${code.path} · not generated`:`${stem}.pseudo · not generated`;
        const make=code.proof?'Generate Proof Text':'Generate Pseudocode';
        const box=document.createElement('div');box.className='code-pseudo-empty';
        const head=document.createElement('div');head.className='code-pseudo-empty-title';head.textContent=code.proof?`No proof text for “${proofs.get(code.proof)?.proof.title??code.proof}” yet`:`No pseudocode for ${code.path.split('/').pop()} yet`;
        const what=document.createElement('p');
        what.textContent=code.proof?'Generate it from this proof: the same argument in plain lines, step for step, with notes on hover. Each line leads to its step in the proof, and you can type it along. It is kept with this lesson in your browser, so you generate it once.'
            :`Generate it from this code: the algorithm in plain steps${code.sections?.length?', with the same sections':''}, and notes on hover. It is kept with this lesson in your browser, so you generate it once.`;
        const go=document.createElement('button');go.type='button';go.className='code-pseudo-generate';go.textContent=make;
        const status=document.createElement('div');status.className='code-pseudo-empty-status';status.setAttribute('role','status');
        const paint=()=>{
            const busy=generating.has(genKey(code)),error=generateErrors.get(genKey(code));
            go.disabled=busy;go.textContent=busy?'Generating…':error?'Try again':make;
            status.replaceChildren();
            if(busy)busyStatus(status,`Writing the ${code.proof?'proof text':'pseudocode'} and its notes, and checking its ${code.proof?'steps':'sections'}…`);
            else if(error)status.textContent=error;
        };
        go.addEventListener('click',()=>{void generatePseudo([code]);go.disabled=true;});
        // However it was asked for (here, or by Allow alternatives), how it is going shows here.
        const follow=()=>{if(emptyFor===code&&box.isConnected)paint();else window.removeEventListener(PSEUDOCODE_EVENT,follow);};
        box.append(head,what,go,status);body.replaceChildren(box);paint();window.addEventListener(PSEUDOCODE_EVENT,follow);
        paintPseudo();refreshBinding();
    }
    type Written={result?:{pseudocode:string;sections:CodeSection[];annotations?:CodeAnnotation[]};reason?:string};
    /** A code file as the expert is given it. */
    const programOf=(code:CodeFile)=>({source:code.source,language:(code as {language?:string}).language??'',path:code.path,
        sections:(code.sections??[]).map(({id,title,from,to,hint})=>({id,title,from,to,...(hint?{hint}:{})})),
        annotations:(code.annotations??[]).filter(a=>a.text&&(a.name||a.line)).map(({name,line,endLine,text,args,returns,concepts})=>({name,line,endLine,text,args,returns,concepts})),
        context:String((state.lessonSpec as {title?:unknown}|null)?.title??'')});
    /** What came back for a code file: its pseudocode from now on, kept with the lesson. */
    function keepWritten(code:CodeFile,{pseudocode,sections,annotations}:NonNullable<Written['result']>):CodeFile{
        const file=generated.add(code,{pseudocode,sections:sections??[],...(annotations?.length?{annotations}:{})});
        void generated.save(code).then(()=>unsaved.delete(file.id),e=>{
            console.warn(`[code ⇄ pseudocode] ${file.path} is not kept:`,e instanceof Error?e.message:e);
            unsaved.add(file.id);if(selected?.id===file.id)paintTitle(selected);
        });
        return file;
    }
    /** Generated files put among the panel's, each in the place of the one it replaces; one on screen is shown anew. */
    function placeWritten(made:readonly CodeFile[]){
        const ids=new Set(made.map(f=>f.id)),kept=files.filter(f=>!ids.has(f.id));
        files=[...kept,...withPairedVisuals([...kept,...made]).filter(f=>ids.has(f.id))];
        tree.replaceChildren();build(fileTree(files),tree);
        if(picked&&ids.has(picked.id))picked=files.find(f=>f.id===picked!.id);
        // Shown before, or still waited for: shown now.
        const code=emptyFor&&selected===emptyFor?emptyFor:undefined,at=code?generated.get(code)?.id:selected?.id,shown=at&&ids.has(at)?files.find(f=>f.id===at):undefined;
        if(shown){if(code&&!code.proof)cameFrom=code;if(code&&picked===code)picked=shown;lastViewKey='';open(shown);}   // the same lines of another text: whoever follows the view is told
        else tree.querySelectorAll<HTMLButtonElement>('[data-file]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.file===selected?.id)));
    }
    /** Pseudocode for each code file that has none, all in one request; one already on its way is waited for. */
    async function generatePseudo(codes:CodeFile[]){
        const at=lesson;
        await restored;   // kept from an earlier visit: not written again
        if(lesson!==at)return;
        const waiting=codes.flatMap(c=>generating.get(genKey(c))??[]);
        const todo=codes.filter((c,k)=>codes.indexOf(c)===k&&(!!c.proof||!isPseudoFile(c))&&!writtenOf(c,files)&&!generating.has(genKey(c)));
        const keys=new Map(todo.map(c=>[c,genKey(c)]));   // the lesson may have changed when they are done
        for(const k of keys.values())generateErrors.delete(k);
        const failed=(code:CodeFile,why:string)=>{generateErrors.set(keys.get(code)!,`Couldn't generate it: ${why}`);console.warn(`[code ⇄ pseudocode] ${code.path}: generation failed:`,why);};
        const run=!todo.length?Promise.resolve():(async()=>{
            await null;   // marked as under way first
            try{
                const programs=todo.map(programOf);
                const out=await invokeExpert('pseudocode_generation',programs.length===1?programs[0]!:{programs},{timeoutMs:240_000}) as Written&{results?:Written[]};
                if(lesson!==at)return;   // another lesson was opened meanwhile: its files are not these
                const made:CodeFile[]=[];
                todo.forEach((code,k)=>{
                    const one=programs.length===1?out:out.results?.[k];
                    if(!one?.result?.pseudocode){failed(code,one?.reason||out.reason||'No pseudocode came back.');return;}
                    made.push(keepWritten(code,one.result));
                });
                if(made.length)placeWritten(made);
            }catch(e){for(const code of todo)failed(code,e instanceof Error?e.message:String(e));}
            finally{for(const k of keys.values())generating.delete(k);paintPseudo();pseudocodeChanged();}   // shown while still marked as under way: painted again
        })();
        for(const k of keys.values())generating.set(k,run);
        if(todo.length)pseudocodeChanged();
        await Promise.all([...waiting,run]);
    }
    /** A generated pseudocode written again, as `instructions` ask (may be empty). Until a new one has arrived whole, and
     *  when none does, the old one is the file's pseudocode. */
    async function regeneratePseudo(code:CodeFile,instructions:string){
        const old=generated.get(code),k=genKey(code),at=lesson;
        if(!old||generating.has(k))return;
        regenErrors.delete(k);
        const run=(async()=>{
            await null;   // marked as under way first
            try{
                const out=await invokeExpert('pseudocode_generation',{...programOf(code),current:old.source,...(instructions?{instructions}:{})},{timeoutMs:240_000}) as Written;
                if(!out.result?.pseudocode)throw new Error(out.reason||'No pseudocode came back.');
                if(lesson!==at)return;
                const now=pseudocodeFileFor(code,out.result);
                await pseudocodeSwap(code,old,now).catch(e=>console.warn('[code ⇄ pseudocode] what was typed could not follow:',e));
                if(lesson!==at)return;
                placeWritten([keepWritten(code,out.result)]);
                if(regenFor===k){regenFor='';regenAsk.value='';}
            }catch(e){const why=e instanceof Error?e.message:String(e);regenErrors.set(k,`Couldn't regenerate it, so this one is kept: ${why}`);console.warn(`[code ⇄ pseudocode] ${code.path}: regeneration failed:`,why);}
            finally{generating.delete(k);paintPseudo();pseudocodeChanged();}
        })();
        generating.set(k,run);paintPseudo();pseudocodeChanged();
        await run;
    }
    panelFiles=()=>files;writePseudocode=generatePseudo;keptPseudocode=()=>restored;
    readPseudocodeState=code=>{const k=genKey(code),error=generateErrors.get(k);return {busy:generating.has(k),...(error?{error}:{})};};
    /** Paired pseudocode is hidden while Type along is open, so the learner writes it unseen; back on the code, the
     *  veil this put up comes down. Standalone pseudocode is left as it is. */
    function syncVeil(){
        const paired=!!selected&&(isProofText(selected)?files.includes(selected):isPseudoPath(selected.path)&&!!pseudoPair(selected,files));
        if(paired&&practising()&&!veiled){autoHid=true;setHidden(true);}
        else if(!paired&&autoHid){autoHid=false;if(veiled)setHidden(false);}
    }
    const copyFile=copyButton('code-copy-file','Copy the whole file',()=>selected?.source??'');
    // Kept in the notebook as a code cell: what is selected in the code (text dragged over, else the lines picked),
    // else the whole file; linked back to its lines here.
    const keepCode=document.createElement('button');keepCode.type='button';keepCode.className='code-copy-btn code-keep-btn';
    keepCode.innerHTML=NOTEBOOK_ICON;keepCode.title='Add to your notebook: the selected code, or the whole file';keepCode.setAttribute('aria-label',keepCode.title);
    keepCode.addEventListener('mousedown',e=>e.preventDefault());   // keep the text selection through the click
    keepCode.addEventListener('click',()=>{
        if(!selected)return;
        const lines=selected.source.split('\n'),language=(selected as {language?:string}).language??'python';
        const lineOf=(n:Node|null)=>Number((n instanceof Element?n:n?.parentElement)?.closest<HTMLElement>('.code-line')?.dataset.line??0);
        const sel=window.getSelection(),text=sel&&!sel.isCollapsed&&body.contains(sel.anchorNode)&&body.contains(sel.focusNode)?sel.toString().replace(/\n+$/,''):'';
        let code=selected.source.replace(/\n+$/,''),from=1,to=lines.length;
        if(text.trim()){
            const a=lineOf(sel!.anchorNode),b=lineOf(sel!.focusNode);
            // Within a line, the words selected; over several, the source's own lines (the DOM's copy spaces them out).
            if(a&&b){from=Math.min(a,b);to=Math.max(a,b);}
            code=a&&b&&a!==b?lines.slice(from-1,to).join('\n'):text;
        }else if(first){code=rangesText(selected.source,ranges);from=first;to=last;}
        contributeToNotebook({type:'code',path:selected.path,language,code,source:{code:{path:selected.path,from,to}}});
        keepCode.classList.add('copied');window.setTimeout(()=>keepCode.classList.remove('copied'),900);
    });
    // Fullscreen, on the top pane's tab row (Files, Execution tree, Illustration, Animation): the whole Code panel
    // covering the view, whichever tab is open.
    const topFull=document.createElement('button');topFull.type='button';topFull.className='code-full-btn code-top-full';
    codeFullscreen(topFull);
    topSwitch.append(topFull);
    // The path on the left, its controls in a column of their own that wraps within itself when the pane is narrow.
    const titleTools=document.createElement('div');titleTools.className='code-file-tools';
    // How the panel looks (font size, settings) is one group: when the bar wraps, they go together (fullscreen is on the tab row above).
    const viewTools=document.createElement('span');viewTools.className='code-view-tools';
    viewTools.append(fontTools(),viewSettingsMenu());
    // Second row, at the right: the file's pseudocode (switch, and for generated pseudocode Regenerate and ×), then the
    // view's font and settings.
    const pseudoTools=document.createElement('span');pseudoTools.className='code-pseudo-tools';pseudoTools.append(pseudoBtn,proofBtn,proofLink,regenGen,dropGen);
    const secondRow=document.createElement('div');secondRow.className='code-file-row2';secondRow.append(pseudoTools,viewTools);
    titleTools.append(modes,hideCode,typeAlong,copyFile,keepCode,ask,codePromptsMenu(),secondRow);
    title.append(titleText,titleTools);
    // The edge between the file list and the code resizes them, as Type along's top edge does: the code starts at
    // its usual height; a drag gives it more or less room (kept per browser), a double-click restores it.
    const split=document.createElement('div');split.className='code-tree-resize';split.setAttribute('role','separator');
    split.setAttribute('aria-orientation','horizontal');split.setAttribute('aria-label','Resize the code');split.title='Drag to resize the code · double-click to reset';
    // v2: the default became a quarter of the height; heights dragged before that are left behind.
    const TREE_KEY='algebench-code-tree-height-v2';
    function setTreeHeight(px:number|null) {
        if(px==null){top.style.removeProperty('flex');return;}
        // Restored while the Code tab is hidden, the host has no height yet: nothing to clamp against.
        const max=host!.clientHeight?Math.max(60,host!.clientHeight-160):Infinity;
        top.style.flex=`0 0 ${Math.round(Math.max(60,Math.min(max,px)))}px`;
    }
    try{const saved=Number(localStorage.getItem(TREE_KEY));if(saved>0)setTreeHeight(saved);}catch{/* storage off: the default height */}
    split.addEventListener('pointerdown',e=>{
        e.preventDefault();split.setPointerCapture(e.pointerId);split.classList.add('dragging');
        const startY=e.clientY,startH=top.offsetHeight;
        document.body.style.cursor='row-resize';document.body.style.userSelect='none';
        const move=(ev:PointerEvent)=>setTreeHeight(startH+ev.clientY-startY);
        const up=()=>{
            split.removeEventListener('pointermove',move);split.classList.remove('dragging');
            document.body.style.cursor='';document.body.style.userSelect='';
            try{localStorage.setItem(TREE_KEY,String(top.offsetHeight));}catch{/* not kept */}
        };
        split.addEventListener('pointermove',move);
        split.addEventListener('pointerup',up,{once:true});split.addEventListener('pointercancel',up,{once:true});
    });
    split.addEventListener('dblclick',()=>{setTreeHeight(null);try{localStorage.removeItem(TREE_KEY);}catch{/* not kept */}});
    // The selected lines, kept in the notebook as a code cell that links back here.
    const keepLines=document.createElement('button');keepLines.type='button';keepLines.className='code-copy-btn code-selection-notebook';
    keepLines.innerHTML=NOTEBOOK_ICON;keepLines.title='Add these lines to your notebook';keepLines.setAttribute('aria-label',keepLines.title);
    keepLines.addEventListener('click',()=>{
        if(!selected||!first)return;
        const source=rangesText(selected.source,ranges);
        contributeToNotebook({type:'code',path:selected.path,language:(selected as {language?:string}).language??'python',code:source,source:{code:{path:selected.path,from:first,to:last}}});
    });
    actions.append(selectionLabel,jump,watch,what,keepLines,watchError);host.append(top,split,title,regenBox,execution,body,actions,targets);
    paintTop();
    /**
     * "⋯" in the header: prompts about the active code (code-prompts.ts), so no selection is needed; those about a
     * line wait for one. They are sent silently: the request carries the selection, and the chat context the running code and state, so only the tutor's
     * reply shows in the chat.
     */
    function codePromptsMenu() {
        return makeAiPromptsMenu({className:'code-prompts',buttonClassName:'code-prompts-btn',
            title:'Ask AI to analyze this code',ariaLabel:'More AI prompts about this code',
            boundsSelector:'.tab-content, #dock-tab-code',silent:true,
            items:CODE_PROMPTS.map(prompt=>{
                const disabled=()=>!selected||(!!prompt.line&&!first);
                return {label:prompt.label,ask:()=>codeMessage(prompt),disabled,
                    title:()=>disabled()?'Select a line first':prompt.prompt+'\n\nClick to send · ⌘/Ctrl-click to edit'};
            })});
    }
    function codeMessage(prompt: CodePrompt) {
        if(!selected||(prompt.line&&!first))return null;
        // Answered for the active code only: the block running now, else the one holding the selection, else the file.
        const active=scopeOf(lastLines)??(first?inlineScope(selected.source,new Set([first])):null);
        return codeMessageFor(prompt,first,last,first?excerpt:'',active);
    }
    /** A prompt about lines from–to of the open file, with the state and the file's structure. */
    function codeMessageFor(prompt: CodePrompt,from:number,to:number,text:string,active?:{from:number;to:number}|null) {
        const file=selected!;
        const sections=codeSections(file),own=sectionAt(sections,from);
        const c={path:file.path,source:file.source,first:from,last:to,excerpt:text,waitingCalls:shownCalls,
            inContext:contextScope(),...(own?{section:sectionsOutline([own])}:{}),...(active?{active}:{})};
        // The chat shows a short question; the details behind it go to the tutor only.
        // Rewritten by the learner (⌘-click), only the context goes with their words: not this prompt's own ask.
        return {text:codePromptMessage(prompt,c),display:codePromptQuestion(prompt,c),context:codePromptMessage({...prompt,prompt:''},c).replace(/^\n+/,'')};
    }
    /** The lines of the open file the chat context carries as its Active Code (runtime.activeCode), or null. */
    function contextScope():{from:number;to:number}|null {
        const code=window.algebenchGetActiveCode?.();
        return code&&selected&&code.path===selected.path?{from:code.scope.from,to:code.scope.to}:null;
    }
    function renderLineActions() {
        what.replaceChildren();
        const scene=(state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined)?.id;
        if(!selected||!first)return;
        for(const action of ranges.flatMap(([a,b])=>lineActionsFor(selected!,a,b,scene,id=>Object.hasOwn(state.sceneSliders,id)))){
            const button=document.createElement('button');button.type='button';button.textContent=action.label;
            button.title='Sets '+Object.keys(action.set).join(', ')+' — the simulation replays deterministically with the new setting';
            button.onclick=()=>{
                window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
                // Evaluate every value against the current state before writing any of them.
                const values=Object.entries(action.set).map(([id,v])=>[id,typeof v==='string'?Number(evalExpr(compileExpr(v),0)):v] as const);
                for(const [id,value] of values)if(Number.isFinite(value))setSliderValue(id,value);
            };
            what.append(button);
        }
    }
    function resolve(location: NonNullable<CodeFile['locations']>[number]) {
        const scenes=state.lessonSpec?.scenes??[];
        const scene=scenes.findIndex(s=>s.id===location.scene);
        const step=scenes[scene]?.steps?.findIndex(s=>s.id===location.step)??-1;
        return scene>=0&&step>=0 ? {scene,step,snapshot:location.snapshot,label:location.label??scenes[scene]?.steps?.[step]?.title??location.step} : null;
    }
    const inSelection=(n:number)=>inRanges(ranges,n);
    function choose(start: number,end: number,text: string) {
        anchor=start;setRanges([[start,end]],text);
    }
    /** Select these ranges (merged); `text` is the exact text when the reader selected words within a line. */
    function setRanges(list:LineRange[],text?:string) {
        const merged=mergeRanges(list);
        if(!merged.length){unchoose();return;}
        ranges=merged;first=merged[0]![0];last=merged[merged.length-1]![1];
        excerpt=text!==undefined&&merged.length===1?text:rangesText(selected?.source??'',merged);
        selectionLabel.textContent=rangesLabel(merged);
        actions.hidden=false;targets.hidden=true;
        jump.disabled=!selected||!relatedLocations(selected,first,last).some(l=>resolve(l));
        jump.title=jump.disabled?'No linked lesson step for this selection':'Navigate only when you press this button';
        const expr=excerpt.trim();
        watch.disabled=first!==last||!expr||expr.includes('\n');
        watch.title=watch.disabled?'Select an expression on one line to watch it':`Watch ${expr}: its value at every frame, on line ${first}`;
        watchError.hidden=true;
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>row.classList.toggle('selected',inSelection(Number(row.dataset.line))));
        if(selected)setCodeFocus({fileId:selected.id,first,last});
        renderLineActions();
    }
    /** No selection: the actions bar hides, the lines lose their highlight, and the focus goes back to the running code. */
    function unchoose() {
        ranges=[];anchor=0;first=last=0;excerpt='';actions.hidden=targets.hidden=true;
        body.querySelectorAll<HTMLElement>('.code-line.selected').forEach(row=>row.classList.remove('selected'));
        setCodeFocus(null);renderLineActions();
        window.getSelection()?.removeAllRanges();
    }
    /** These lines added to the selection, or taken out when they are all in it already (⌘/Ctrl-click, ⌘/Ctrl-drag). */
    function toggleRange(a:number,b:number){setRanges(toggleRanges(ranges,a,b));}
    /**
     * A click on line n (its number, its code, or Enter on its number): on its own it selects the line, or clears
     * the selection when it is that line alone; ⌘/Ctrl adds the line to the selection or takes it out (row by row);
     * Shift selects from the anchor to it (to the ranges kept with ⌘/Ctrl held too).
     */
    function clickLine(n:number,mods:{shift:boolean;add:boolean}) {
        if(mods.shift&&anchor){
            const span:[number,number]=[Math.min(anchor,n),Math.max(anchor,n)];
            setRanges(mods.add?[...ranges,span]:[span]);return;
        }
        if(mods.add){anchor=n;toggleRange(n,n);return;}
        if(first===n&&last===n){unchoose();return;}
        choose(n,n,selected?.source.split('\n')[n-1]??'');
    }
    function go(choice: NonNullable<ReturnType<typeof resolve>>) {
        window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
        navigateTo(choice.scene,choice.step);
        const playback=(state.lessonSpec?.scenes?.[choice.scene] as Scene|undefined)?.stepPlayback;
        if(playback && choice.snapshot!==undefined){
            setSliderValue(playback.slider,choice.snapshot);
        }
    }
    jump.addEventListener('click',()=>{
        if(!selected)return;
        const choices=relatedLocations(selected,first,last).map(resolve).filter(v=>v!==null);
        if(choices.length===1){go(choices[0]!);return;} // length guard
        targets.replaceChildren();targets.hidden=false;
        for(const choice of choices){const button=document.createElement('button');button.type='button';button.textContent=choice.label;button.onclick=()=>{targets.hidden=true;go(choice);};targets.append(button);}
    });
    /** The trace table the step plays (named by its codeRef's line expression), and the columns it records. */
    function stepTable():{table:string;names:string[];fixed:Record<string,string>}|null {
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        const ref=scene?.steps?.[state.currentStepIndex]?.codeRef??scene?.codeRef;
        const table=/dataTable\('([^']+)'/.exec(ref?.lineExpr??'')?.[1];
        const data=scene?.data as Record<string,unknown>|undefined;
        const rows=table?data?.[table]:null;
        const row=Array.isArray(rows)?rows[0] as Record<string,unknown>|undefined:undefined;
        // The run's inputs (a one-row 'input' table) never change, so a run need not repeat them on every frame.
        const input=Array.isArray(data?.input)&&table!=='input'?data.input[0] as Record<string,unknown>|undefined:undefined;
        // And the code's names the lesson gives values for (codeRef.codeNames), a constant or another column: these
        // win over a column of the same name (the run may record `i` as something else than the code's i).
        const named=ref?.codeNames??{};
        const fixed={...Object.fromEntries(Object.keys(input??{}).map(k=>[k,`dataTable('input', 0, '${k}')`])),...named};
        return table&&row?{table,names:Object.keys(row).filter(k=>k!=='line'&&k!=='message'&&!Object.hasOwn(named,k)),fixed}:null;
    }
    /** A watch's value now, as a tag's text; throws a WatchError (or the evaluator's error) when it can't be had. */
    function watchText(expr:string):string {
        const at=stepTable();
        if(!at)throw new WatchError('This step has no recorded run to read values from.');
        // The error lists the recorded names the code itself uses, not the run's bookkeeping columns.
        const shown=[...at.names,...Object.keys(at.fixed)].filter(n=>selected&&new RegExp(`\\b${n}\\b`).test(selected.source));
        const value=evaluate(watchExpr(expr,at.table,at.names,shown,at.fixed));
        if(value===undefined||value===null||(typeof value==='number'&&!Number.isFinite(value)))throw new WatchError(`${expr} has no value at this frame.`);
        return `${expr} = ${formatWatch(value)}`;
    }
    /**
     * The watches also show as rows of the scene's labels, beside the lesson's own (tied to their line, as those
     * are). Rebuilt after each navigation and whenever the watches change: they read this step's recorded run.
     */
    let disposeWatchLabels:(()=>void)|null=null;
    // The lesson's watches, from IndexedDB (watch-store.ts); loaded when a lesson opens, written as they change.
    const watchStore=createWatchStore();
    // A watch names its lesson by id and its file by path (lesson-id.ts); the panel's lookups go by file id.
    let watches:Watch[]=[],watchLesson='';
    const pathOf=(id:string)=>files.find(f=>f.id===id)?.path??id;
    function loadWatches() {
        const key=lessonId();
        if(key===watchLesson)return;
        watchLesson=key;watches=[];
        void (async()=>{
            // Older watches move to this key once: ones kept in the view settings, and ones stored under a former
            // key of the lesson (its title, with the file's id).
            const legacy=settings.legacyWatches.splice(0);
            if(legacy.length){for(const w of legacy)await watchStore.add({...w,lesson:key,file:pathOf(w.file)});saveSettings();}
            for(const former of formerLessonKeys())for(const w of await watchStore.list(former)){
                await watchStore.add({...w,lesson:key,file:pathOf(w.file)});await watchStore.remove(w);
            }
            const loaded=await watchStore.list(key);
            if(watchLesson!==key)return;   // another lesson opened meanwhile
            watches=loaded;renderInline();syncWatchLabels();
        })();
    }
    function syncWatchLabels() {
        disposeWatchLabels?.();disposeWatchLabels=null;
        const at=stepTable();
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        const ref=scene?.steps?.[state.currentStepIndex]?.codeRef??scene?.codeRef;
        if(!at||!ref?.file)return;
        const quote=(t:string)=>t.replace(/\\/g,'\\\\').replace(/'/g,"\\'");
        // One row per expression, however many lines watch it.
        const seen=new Set<string>();
        const elements=watches.filter(w=>w.file===pathOf(ref.file!)&&!seen.has(w.expr)&&seen.add(w.expr)).flatMap((w,i)=>{
            let value:string;
            try{value=watchExpr(w.expr,at.table,at.names,at.names,at.fixed);}catch{return [];}
            // A linked list shows on its line only: a scene's label has no words for a node.
            if(nodeText(w.expr))return [];
            return [{id:`__watch_${i}`,type:'expression_label',position:[7.6,-3.7,0],textExpr:`concat('${quote(w.expr)} = ', ${value})`,
                codeRef:{file:ref.file,line:w.line}} as LessonElement];
        });
        if(elements.length)disposeWatchLabels=addTransientElements(elements);
    }
    watch.addEventListener('click',()=>{
        const expr=excerpt.trim();
        if(!selected||!expr)return;
        try{watchText(expr);}
        catch(e){watchError.textContent=e instanceof WatchError?e.message:`Can't evaluate ${expr}: ${(e as Error).message}`;watchError.hidden=false;return;}
        const file=selected.path;
        if(!watches.some(w=>w.file===file&&w.line===first&&w.expr===expr)){
            const w={lesson:watchLesson,file,line:first,expr};watches.push(w);void watchStore.add(w);
        }
        watchError.hidden=true;renderInline();syncWatchLabels();
    });
    /** The trace the codeRef of this step reads its line from: its table's rows, its calls column and its file. */
    function currentTrace() {
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        const ref=scene?.steps?.[state.currentStepIndex]?.codeRef??scene?.codeRef;
        const table=/^dataTable\('([^']+)', frame, 'line'\)$/.exec(ref?.lineExpr??'')?.[1];
        const callsColumn=/^dataTable\('[^']+', frame, '([^']+)'\)$/.exec(ref?.callsExpr??'')?.[1];
        const rows=table?(scene?.data as Record<string,Record<string,unknown>[]>|undefined)?.[table]:undefined;
        const file=files.find(f=>f.id===ref?.file);
        return {scene,table,callsColumn,rows:Array.isArray(rows)?rows:undefined,file};
    }
    function threadsNow():ThreadTrace|null {
        const {rows,callsColumn}=currentTrace();
        if(!rows||!isThreadTrace(rows))return null;
        if(threadsOf?.rows!==rows)threadsOf={rows,trace:threadTraceOf(rows,callsColumn)};
        return threadsOf.trace;
    }
    function frameNow(){let frame=0;try{frame=Number(evaluate('frame'));}catch{/* no frame slider: the start */}return Number.isFinite(frame)?frame:0;}
    /**
     * A call as the run made it: its arguments' names replaced by the values they had at that frame, read from `vars`
     * (a thread's own variables) first, then the row's columns.
     */
    function callLabel(call:string,row:Record<string,unknown>,vars?:Record<string,unknown>) {
        const open=call.indexOf('(');
        const args=call.slice(open+1,-1).replace(/(?<![\w.'"])([A-Za-z_][\w.]*)(?![\w(])/g,(name:string)=>{
            const v=vars&&name in vars?vars[name]:row[name];return typeof v==='number'||typeof v==='boolean'?String(v):typeof v==='string'?`'${v}'`:name;
        });
        // Arithmetic of known values is worked out: fib(4 - 1) reads fib(3).
        const worked=args.split(',').map(a=>{
            if(!/^[\d\s+\-*/%().]+$/.test(a)||!/[+\-*/%]/.test(a.trim().slice(1)))return a.trim();
            // Python's // is floor division.
            const expr=a.trim().replace(/^(.+?)\s*\/\/\s*(.+)$/,'floor(($1) / ($2))');
            try{return String(evalExpr(compileExpr(expr),0));}catch{return a.trim();}
        });
        return `${call.slice(0,open)}(${worked.join(', ')})`;
    }
    /**
     * The execution tree of this step's run up to the frame shown, read off the trace's line (and calls) column and
     * the code: nothing is recorded for it. A call is written with the values its arguments had where it was made.
     * A run of several threads draws a tree for each, side by side, and the threads' timeline under them.
     */
    /** Whether the tooltip now open is a hovered execution-tree node's. */
    let nodeHovered=false;
    function renderExecTree() {
        const {scene,table,callsColumn,rows,file}=currentTrace();
        if(!table||!rows||!file){threadPane=null;drawExecTree(execPane,()=>execTree('',[],-1),-1,0);return;}
        const frame=frameNow();
        // A node is where its call or loop began: clicking it plays the run to that frame.
        const slider=scene?.stepPlayback?.slider;
        const pick=slider?(at:number)=>{window.dispatchEvent(new CustomEvent('algebench:playbackpause'));setSliderValue(slider,at);}:undefined;
        const threads=threadsNow();
        if(threads){renderThreads(threads,file,rows,frame,pick);return;}
        threadPane=null;
        const frames=rows.map(r=>({line:Number(r.line),calls:callsColumn&&Array.isArray(r[callsColumn])?(r[callsColumn] as number[]):undefined}));
        const build=(upto:number)=>execTree(file.source,frames,Math.min(upto,frames.length-1),(call,at)=>callLabel(call,rows[at]??{}));
        const {ask,askRepeats,hover}=treeTools(file,build,frame,frames.length-1);
        drawExecTree(execPane,build,frames.length-1,frame,pick,ask,askRepeats,hover);
    }
    /** The Ask AI buttons and the hover of a drawn tree: `build(upto)` gives it, `at` is its frame now, `last` its last. */
    function treeTools(file:CodeFile,build:(upto:number)=>ReturnType<typeof execTree>,at:number,last:number) {
        // ✦ on a node: the tutor on that step of the run, given the lines it stands for and where it sits in the tree.
        const ask=(id:number)=>makeSilentAiAskButton('ai-ask-btn exec-tree-ask-btn','Ask AI about this step: how the code is structured here and what it costs',()=>{
            if(selected?.id!==file.id)return null;
            const now=build(at),whole=build(last),n=now.nodes[id]??whole.nodes[id]!;
            const {from,to}=nodeLines(file.source,n);
            const prompt=execNodePrompt({kind:n.kind,label:n.label,path:nodePath(now.nodes[id]?now:whole,id),iteration:n.iteration,
                iterations:n.iterations,totalIterations:whole.nodes[id]?.iterations??n.iterations,children:n.children.length,done:n.done,future:!now.nodes[id],
                run:treeSize(now),whole:treeSize(whole)});
            return codeMessageFor(prompt,from,to,file.source.split('\n').slice(from-1,to).join('\n'));
        });
        // ✦ on the repeated-calls alert: the tutor recommends how to compute each distinct call once.
        const askRepeats=(groups:{label:string;count:number;line:number}[],extra:number)=>
            makeSilentAiAskButton('ai-ask-btn exec-tree-ask-btn','Ask AI how to avoid the repeated work',()=>{
                if(selected?.id!==file.id)return null;
                const whole=build(last),node=whole.nodes.find(n=>n.line===groups[0]!.line&&n.kind==='call')!;
                const {from,to}=nodeLines(file.source,node);
                return codeMessageFor(repeatedCallsPrompt(groups,extra,treeSize(whole)),from,to,file.source.split('\n').slice(from-1,to).join('\n'));
            });
        // Hovering a node lights the lines it stands for in the Code panel and shows them, coloured, in its tooltip.
        const hover=(node:NodeHover|null,anchor:Element|null)=>{
            body.querySelectorAll('.code-line-node-hover').forEach(row=>row.classList.remove('code-line-node-hover'));
            // Only a tooltip this hover opened is closed: a redraw must not close one the code itself is showing.
            if(!node||!anchor){if(nodeHovered)showCodeSymbolTooltip(null,null);nodeHovered=false;return;}
            const n=build(at).nodes[node.id]??build(last).nodes[node.id];
            if(!n)return;
            nodeHovered=true;
            const {from,to}=nodeLines(file.source,n),shown=selected?.id===file.id,source=file.source.split('\n');
            if(shown)for(let line=from;line<=to;line++)body.querySelector(`.code-line[data-line="${line}"]`)?.classList.add('code-line-node-hover');
            const until=Math.min(to,from+NODE_SNIPPET_LINES-1);
            const indent=Math.min(...source.slice(from-1,until).filter(text=>text.trim()).map(text=>text.length-text.trimStart().length));
            const tip=document.createElement('div');
            const snippet=document.createElement('div');snippet.className='code-node-snippet';
            const lines=document.createElement('div');lines.style.marginLeft=`-${Number.isFinite(indent)?indent:0}ch`;
            for(let line=from;line<=until;line++){
                // The panel's own line, as it is coloured there; plain text when another file is open.
                const painted=shown?body.querySelector<HTMLElement>(`.code-line code[data-line="${line}"]`):null;
                const code=painted?painted.cloneNode(true) as HTMLElement:Object.assign(document.createElement('code'),{textContent:source[line-1]??''});
                code.removeAttribute('style');
                lines.append(code,'\n');
            }
            snippet.append(lines);
            const numbers=document.createElement('div');numbers.className='code-node-snippet-lines';
            numbers.textContent=`lines ${from}–${to}${to>until?` · ${to-until} more not shown`:''}`;
            const info=document.createElement('div');info.className='code-node-info';
            if(n.kind==='call'){const call=document.createElement('code');call.textContent=node.label;info.append(call,node.detail?`, ${node.detail}`:'');}
            else info.append(node.detail);
            tip.append(snippet,numbers,info);
            if(node.hint){const hint=document.createElement('div');hint.className='code-node-hint';hint.textContent=node.hint;tip.append(hint);}
            showCodeSymbolTooltip(anchor,null,tip.innerHTML);
        };
        return {ask,askRepeats,hover};
    }
    /** Draws the thread view (see threadPane). */
    function renderThreads(trace:ThreadTrace,file:CodeFile,rows:Record<string,unknown>[],frame:number,pick?:(frame:number)=>void) {
        if(threadPane?.trace!==trace||!execPane.contains(threadPane.head)){
            const head=document.createElement('div');head.className='exec-tree-summary exec-threads-head';
            const box=document.createElement('div');box.className='exec-threads';
            const panels=new Map<string,{panel:HTMLElement;state:HTMLElement;detail:HTMLElement;tree:HTMLElement}>();
            for(const id of trace.ids){
                const panel=document.createElement('section');panel.className='exec-thread';panel.style.setProperty('--thread',trace.color(id));
                panel.setAttribute('aria-label',`Thread ${trace.name(id)}`);
                const top=document.createElement('div');top.className='exec-thread-head';
                const dot=document.createElement('span');dot.className='thread-dot';
                const name=document.createElement('b');name.textContent=trace.name(id);
                const st=document.createElement('span');st.className='thread-state';
                const detail=document.createElement('span');detail.className='exec-thread-detail';
                top.append(dot,name,st,detail);
                const tree=document.createElement('div');tree.className='exec-thread-tree';
                panel.append(top,tree);box.append(panel);
                panels.set(id,{panel,state:st,detail,tree});
            }
            const timeline=threadTimeline(trace,pick);
            execPane.replaceChildren(head,box,timeline.element);
            threadPane={trace,head,panels,timeline};
        }
        const pane=threadPane!;
        const running=runningAt(trace,frame),now=trace.states[frame]??{};
        const count=(s:string)=>trace.ids.filter(id=>now[id]?.state===s).length;
        const parts=[`${trace.ids.length} threads`,`${running.length} running`,...(['blocked','waiting','runnable','done'] as const).filter(s=>count(s)).map(s=>`${count(s)} ${stateWord(s)}`)];
        const summary=document.createElement('span');summary.textContent=`${parts.join(' · ')} · ${isParallel(trace)?'parallel (several cores)':'concurrent (one core)'}`;
        pane.head.replaceChildren(summary,execTreeModeButtons(()=>renderExecTree()));
        const stepping=new Set((trace.steps[frame]??[]).map(s=>s.thread));
        for(const id of trace.ids){
            const p=pane.panels.get(id)!,info=now[id],own=trace.own.get(id)!;
            const st=info?.state??'new';
            p.panel.dataset.state=st;p.panel.classList.toggle('stepping',stepping.has(id));
            p.state.textContent=stateWord(st);p.state.dataset.state=st;
            p.detail.textContent=threadDetail(trace,id,frame);p.detail.title=p.detail.textContent;
            const local=localFrame(trace,id,frame),last=own.frames.length-1;
            const vars=(at:number)=>(rows[own.global[at]??0]?.threads as Record<string,{vars?:Record<string,unknown>}>|undefined)?.[id]?.vars;
            const build=(upto:number)=>execTree(file.source,own.frames,Math.min(upto,last),(call,at)=>callLabel(call,rows[own.global[at]??0]??{},vars(at)));
            const {ask,hover}=treeTools(file,build,local,last);
            drawExecTree(p.tree,build,last,local,pick,ask,undefined,hover,{modes:false,empty:`${trace.name(id)} has not run yet.`,toGlobal:l=>own.global[l]??0,still:!stepping.has(id)});
        }
        pane.timeline.update(frame);
    }
    /** Each thread's place in the code: a chip in its colour on its line (the running ones' lines lit in theirs). */
    function markThreads() {
        body.querySelectorAll('.code-thread-marks').forEach(el=>el.remove());
        body.querySelectorAll<HTMLElement>('.code-line.thread-running').forEach(row=>{row.classList.remove('thread-running');row.style.removeProperty('--thread');});
        const trace=threadsNow(),{file}=currentTrace();
        if(!trace||!selected||selected!==file)return;
        const frame=frameNow();
        for(const id of trace.ids){
            const at=threadLine(trace,id,frame);
            if(!at||(at.file&&at.file!==selected.id))continue;
            const row=body.querySelector<HTMLElement>(`.code-line[data-line="${at.line}"]`);
            if(!row)continue;
            const st=trace.states[frame]![id]!.state;
            let marks=row.querySelector<HTMLElement>(':scope > .code-thread-marks');
            if(!marks){marks=document.createElement('span');marks.className='code-thread-marks';row.append(marks);}
            const chip=document.createElement('span');chip.className='code-thread-mark';chip.dataset.state=st;chip.style.setProperty('--thread',trace.color(id));
            // A slot for the state icon on every chip, blank when there is none, so chips on different lines line up.
            const icon=document.createElement('span');icon.className='code-thread-mark-icon';icon.textContent=st==='running'?'▶':st==='blocked'?'⛔':st==='waiting'?'⏸':'';
            chip.append(icon,trace.name(id));
            chip.title=`${trace.name(id)}: ${stateWord(st)} ${threadDetail(trace,id,frame)}`;
            marks.append(chip);
            if(st==='running'){row.classList.add('thread-running');row.style.setProperty('--thread',trace.color(id));}
        }
    }
    function evaluate(expr: string) {
        if(!compiled.has(expr))try{compiled.set(expr,compileExpr(expr));}catch{compiled.set(expr,null);}
        const fn=compiled.get(expr);
        if(!fn)throw new Error('Invalid code expression.');
        // Watches call the helpers that give them Python's meaning (code-watch.ts); a lesson's own expressions don't.
        return evalExpr(fn,0,{extraScope:WATCH_SCOPE});
    }
    /** The file a codeRef names now: its own, or what its expression gives. */
    function refFile(ref:NonNullable<Scene['codeRef']>):string|undefined {
        if(!ref.fileExpr)return ref.file;
        try{const id=evaluate(ref.fileExpr);return typeof id==='string'?id:undefined;}catch{return undefined;}
    }
    /**
     * A scene's codeRef names the file and line executing now: the panel follows that file when it changes
     * (or on scene entry) and marks the line only there. Scenes without one use the open file's activeLineExpr.
     */
    // The source of a file with lines that follow the sliders (lineTexts), as the lesson has it.
    const authoredSource=new WeakMap<CodeFile,string>();
    /** Those lines worked out for where the lesson is now; true when the open file's text changed. */
    function refreshLineTexts():boolean {
        const scene=(state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined)?.id;
        let changed=false;
        for(const file of files){
            if(!file.lineTexts?.length)continue;
            const authored=authoredSource.get(file)??file.source;
            authoredSource.set(file,authored);
            const now=sourceNow(file,authored,scene,evaluate);
            if(now!==file.source){file.source=now;if(file===selected)changed=true;}
        }
        return changed;
    }
    function refreshBinding(entering=false) {
        if(pillsAt!==here())paintPseudo();
        // Drawn again where it was scrolled to (open() comes back here, with nothing left to change).
        if(refreshLineTexts()&&selected){const top=body.scrollTop;open(selected);body.scrollTop=top;}
        let lines=new Set<number>();
        // A step may override the scene's codeRef (a step playing its own data table).
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        if(state.currentSceneIndex!==boundScene){
            boundScene=state.currentSceneIndex;
            // Another scene's file, open on entering this one: closed; the step's own file, if it has one, opens below.
            if(selected&&ownedElsewhere(scene,selected))closeFile();
        }
        const ref=scene?.steps?.[state.currentStepIndex]?.codeRef??scene?.codeRef;
        let calls:number[]=[],entry:number|undefined;
        returns=new Map();mirror=null;
        if(ref){
            const target=resolveCodeRef(files,ref,evaluate);
            // A codeRef naming a file with no running line (line 0) still opens that file, unmarked: a step
            // about a file rather than a run through it.
            const named=target?null:files.find(f=>f.id===refFile(ref));
            if(named){
                if((entering||named!==followed)&&shownFor(named)!==selected&&!holdsProof()){follow(named);return;}
                followed=named;
            }
            if(target&&(entering||target.file!==followed)&&shownFor(target.file)!==selected&&!holdsProof()){follow(target.file);return;}
            if(!named)followed=target?.file;
            // Nothing runs at this state: the step's run is still read, for the blocks Type along can offer.
            if(!target&&named&&named===selected)runMoves(scene!,ref,named.id);
            if(target&&target.file===selected){
                lines=new Set([target.line]);
                runMoves(scene!,ref,selected.id);
                if(ref.returnsExpr)try{returns=callReturns(evaluate(ref.returnsExpr));}catch{/* nothing returned at this position */}
                if(ref.callsExpr&&ref.callEntryLine){entry=ref.callEntryLine;try{calls=waitingCalls(evaluate(ref.callsExpr),target.file.source.split('\n').length);}catch{/* no stack at this position */}}
            }
            // A file that marks its own lines: the step's, when its codeRef gives none, or one the learner picked (a
            // trace's algorithm beside the SQL the step follows).
            else if(selected&&(selected===named||selected===picked)&&active)try{lines=activeCodeLines(evalExpr(active,0));}catch{/* no lines at this position */}
            // Its pseudocode shown instead: the code's run, carried over by section id (no trace of its own).
            else if(selected&&isPseudoPath(selected.path)){
                const code=target?.file??named;
                if(code&&pseudoPair(code,files)===selected){
                    if(target)runMoves(scene!,ref,target.file.id);
                    mirror=mirrorOf(code,selected,target?.line??null);
                }
            }
        }
        // A step with no code of its own: the file an earlier step opened is not this step's, so it closes.
        // One the learner picked stays.
        else if(selected&&selected!==picked&&!active){closeFile();return;}
        else if(active)try{lines=activeCodeLines(evalExpr(active,0));}catch{ /* unavailable slider or data clears the active marker */ }
        // The empty state shows no code: nothing marked, nothing to type.
        if(emptyFor&&emptyFor===selected){execution.textContent='';lastLines=new Set();publishView(null);return;}
        const bound=!!ref||!!active;
        const signature=[...lines].join(', ');
        // Code outside the running function is paler; the structure follows execution into another function.
        const running=scopeOf(lines);
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            const line=Number(row.dataset.line),outside=!!running&&(line<running.from||line>running.to);
            row.classList.toggle('code-inactive',outside);
        });
        const scope=structureScope(lines),scopeKey=scope?`${scope.from}-${scope.to}`:'all';
        if(scopeKey!==lastScopeKey){lastScopeKey=scopeKey;renderStructure(lines);}
        execution.textContent=!bound||selected?.proof?'':mirror?(mirror.executing.size?`Active section: ${codeSections(selected!).filter(s=>mirror!.executing.has(s.id)).map(s=>s.title).join(', ')}`
            :mirror.scope?`Active lines: ${mirror.scope.from}–${mirror.scope.to}`:'No matching pseudocode at this position')
            :signature?'Active lines: '+signature:'No active lines at this position';
        let firstActive:HTMLElement|undefined;
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            const current=lines.has(Number(row.dataset.line));
            if(current&&!firstActive)firstActive=row;
            row.classList.toggle('execution-line',current);
            if(current)row.setAttribute('aria-current','step');else row.removeAttribute('aria-current');
        });
        if(signature!==lastExecution&&firstActive&&body.clientHeight>0){
            // A line hidden by the structure (titles only) is shown by its section's title: keep that in view.
            const hidden=!firstActive.getClientRects().length;
            const target=hidden?body.querySelector<HTMLElement>(`.code-section-head[data-section="${CSS.escape(firstActive.dataset.section??'')}"]`):firstActive;
            if(target&&target.getClientRects().length){
                // Scroll no further than it takes to bring it into view.
                const at=target.getBoundingClientRect(),viewport=body.getBoundingClientRect();
                if(at.top<viewport.top)body.scrollTop+=at.top-viewport.top;
                else if(at.bottom>viewport.bottom)body.scrollTop+=at.bottom-viewport.bottom;
            }
        }
        lastExecution=signature;
        // Only a move within one run is a jump: going to another step or scene starts afresh. The arrow is the run's
        // own step into this state (trace[state - 1] → trace[state]), whichever way or how far the reader moved.
        const place=`${state.currentSceneIndex}/${state.currentStepIndex}`;
        const changed=place===lastPlace&&lineJump(lastLines,lines)!==null;
        // The arrows are the trace's, on the traced file's lines: none on pseudocode shown for it (no trace of its own).
        drawArrows(changed&&!mirror?stepInto():null,calls,entry);
        lastLines=lines;lastPlace=place;
        markExecutingSection();
        markThreads();
        if(topView==='tree')renderExecTree();
        veil(running);
        publishView(running);
        scheduleInline();
    }
    /** Hidden for practice: the running block's lines are blurred, a section opened from its title too (its shape shows, not its code). */
    function veil(running:{from:number;to:number}|null) {
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            const line=Number(row.dataset.line),inside=!running||(line>=running.from&&line<=running.to);
            row.classList.toggle('code-veiled',veiled&&inside);
        });
    }
    /** Code outside the running function, blurred on request (the view setting) so the running one stands out. */
    function paintBlur() { body.classList.toggle('code-blur-inactive',settings.blurInactive); }
    function hidingCode() {
        return body.classList.contains('code-structure-blocks')||body.classList.contains('code-structure-outline');
    }
    /** The file lines a reader can see now: in the open Code tab, scrolled into view, not hidden by the structure or the veil. */
    function shownLines():Set<number> {
        const out=new Set<number>(),box=body.getBoundingClientRect();
        if(!box.height)return out;
        const hiding=hidingCode();
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            if(row.classList.contains('code-veiled'))return;
            if(hiding&&!row.classList.contains('code-section-revealed')&&!row.classList.contains('code-outside-structure'))return;
            const at=row.getBoundingClientRect();
            if(at.height&&at.bottom>box.top&&at.top<box.bottom)out.add(Number(row.dataset.line));
        });
        return out;
    }
    function setHidden(on:boolean) {
        if(selected&&codeSections(selected).length){
            if(on&&!hidingCode()){modeBeforeHiding=settings.structureMode;settings.structureMode='outline';}
            else if(!on&&hidingCode())settings.structureMode=modeBeforeHiding==='blocks'||modeBeforeHiding==='outline'?'plain':modeBeforeHiding;
            saveSettings();renderStructure();
        }
        veiled=on;
        paintStructureVeil();
        hideCode.setAttribute('aria-pressed',String(on));
        window.dispatchEvent(new CustomEvent('algebench:codehidden',{detail:{hidden:on}}));
        refreshBinding();
    }
    function publishView(running:{from:number;to:number}|null) {
        // A lesson without code files has no view: say so, or Type along keeps the last lesson's.
        if(!selected||emptyFor===selected){view=null;if(lastViewKey){lastViewKey='';window.dispatchEvent(new CustomEvent('algebench:codeview'));}return;}
        const file=selected,scope=running??{from:1,to:file.source.split('\n').length};
        const held=!!mirror?.held,pseudo=mirror;
        view={file,...scope,running:!!running,held,tone:id=>tones.get(id),shown:shownLines,hidden:()=>veiled,setHidden,
            blocks:pseudo?()=>mirrorBlocks(pseudo,file):()=>runBlocks(file),jumpTo:block=>jumpTo(codeBlocks.get(block)??block)};
        const key=`${file.id}:${scope.from}-${scope.to}:${!!running}:${held}`;
        if(key!==lastViewKey){lastViewKey=key;window.dispatchEvent(new CustomEvent('algebench:codeview'));}
    }
    /**
     * What Type along can practise in this step, in file order: the top-level blocks the step's run goes through,
     * and the file's other functions (a variant shown beside the traced one), marked as not run.
     */
    function runBlocks({id,source}:CodeFile):CodeBlock[] {
        // A file opened to read is not the one whose lines the run goes through.
        if(id!==runFile)return [];
        const out=new Map<number,CodeBlock>(),lines=source.split('\n'),parts=dividedBlocks(source);
        for(const line of new Set(runLines)){
            // Line 0 (or past the end) is a state that runs nothing.
            if(line<1||line>lines.length)continue;
            const scope=inlineScope(source,new Set([line]));
            if(!scope||out.has(scope.from))continue;
            const head=lines[scope.from-1]??'';
            // A pseudocode procedure is named by its heading: "Procedure Allow-Request(user):" or CLRS's "ALLOW-REQUEST(user)".
            const def=/^\s*(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)/.exec(head)
                ??/^(?:procedure|function|algorithm)\s+([A-Za-z_][\w-]*)/i.exec(head)??/^([A-Z][A-Z0-9]*(?:[-_][A-Z0-9]+)*)\(/.exec(head);
            out.set(scope.from,{name:parts.find(p=>p.from===scope.from)?.name??(def?def[1]!:`lines ${scope.from}–${scope.to}`),...scope,run:true});
        }
        if(out.size)for(const p of parts)if(!out.has(p.from))out.set(p.from,{...p,run:false});
        if(out.size)lines.forEach((text,i)=>{
            const def=/^(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w*)/.exec(text),scope=def&&inlineScope(source,new Set([i+1]));
            if(def&&scope&&!out.has(scope.from))out.set(scope.from,{name:def[1]!,...scope,run:false});
        });
        return [...out.values()].sort((a,b)=>a.from-b.from);
    }
    /** The code block a pseudocode block stands for: Type along's choice there moves the code's run. */
    const codeBlocks=new WeakMap<CodeBlock,CodeBlock>();
    /** Pseudocode's blocks: each of its code's run blocks, carried over by section id; one with no paired section is left out. */
    function mirrorBlocks(m:NonNullable<typeof mirror>,pseudo:CodeFile):CodeBlock[] {
        const out=new Map<number,CodeBlock>(),lines=pseudo.source.split('\n');
        for(const b of runBlocks(m.code)){
            const r=mapRegion(m.map,b);
            if(!r||out.has(r.from))continue;
            const head=/^\s*(?:procedure|function|algorithm)\s+([A-Za-z_][\w-]*)/i.exec(lines[r.from-1]??'');
            const block={name:head?head[1]!:b.name,from:r.from,to:r.to,run:b.run};
            codeBlocks.set(block,b);out.set(r.from,block);
        }
        return [...out.values()].sort((a,b)=>a.from-b.from);
    }
    /** Move the run to the first state where `block` runs (its block then becomes the running one). */
    function jumpTo(block:CodeBlock) {
        const at=runLines.findIndex(line=>line>=block.from&&line<=block.to);
        if(at<0||!runSlider)return;
        window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
        setSliderValue(runSlider.id,runSlider.min+at*runSlider.step);
    }
    /** The run's step into the current state: from the line at the previous state to the current one, or null. */
    function stepInto():{from:number;to:number}|null {
        const slider=runSlider?state.sceneSliders[runSlider.id]:undefined;
        const at=runSlider&&slider?Math.round((Number(slider.value)-runSlider.min)/runSlider.step):0;
        const from=runLines[at-1],to=runLines[at];
        return at>0&&from!==undefined&&to!==undefined&&from!==to?{from,to}:null;
    }
    /**
     * The gutter's arrows: each call still waiting to return keeps one from its call site to the entry line,
     * and a move of the executing line gets one that fades after a moment, with both line numbers lit.
     */
    /**
     * Every move between lines in the step's whole run, for the hover arrows: the slider the codeRef's line follows
     * is replayed over its range (with the slider overridden, not moved). Cached per scene, step and codeRef.
     */
    let moves:{from:number;to:number}[]=[],movesKey='',runFile='',runLines:number[]=[],runSlider:{id:string;min:number;step:number}|null=null;
    function runMoves(scene: Scene, ref: NonNullable<Scene['codeRef']>, fileId: string) {
        const key=`${state.currentSceneIndex}/${state.currentStepIndex}/${fileId}/${ref.lineExpr??ref.line}`;
        if(key===movesKey)return;
        movesKey=key;runFile=fileId;moves=[];runLines=[];runSlider=null;
        if(!ref.lineExpr)return;
        // The current step's own sliders first: a later step may reuse the id over a different range.
        const steps=scene.steps??[],own=steps[state.currentStepIndex];
        const sliders=[...(own?.sliders??[]),...steps.flatMap(step=>step.sliders??[])] as {id?:string;min?:number;max?:number;step?:number}[];
        const slider=sliders.find(s=>s.id&&new RegExp(`\\b${s.id}\\b`).test(ref.lineExpr!));
        if(!slider?.id||slider.min===undefined||slider.max===undefined)return;
        let fn:CompiledExpr;try{fn=compileExpr(ref.lineExpr);}catch{return;}
        const step=slider.step&&slider.step>0?slider.step:1,sequence:number[]=[];
        for(let v=slider.min,i=0;v<=slider.max&&i<5000;v+=step,i++){
            try{const line=evalExpr(fn,0,{overrideScope:{[slider.id]:v}});if(typeof line==='number')sequence.push(line);}catch{/* a position the expression cannot read */}
        }
        moves=lineTransitions(sequence);runLines=sequence;runSlider={id:slider.id,min:slider.min,step};
    }
    /**
     * Hovering the code shows the step that led to the current state: from the line at the previous state to the
     * current one, in the run's own order; hovering a line's number shows every move into it (teal) and out of it
     * (gold) across the run. Hovering a call's name
     * instead links it to its function: the def's name lights and an outgoing arrow runs to it; hovering a def's
     * name lights every call to it, with an incoming arrow from each.
     */
    /**
     * Where an arrow meets a line (px from the top of the code): the middle of its row, or, for a line hidden in a
     * collapsed section (titles only), the middle of that section's title. Null when neither is shown.
     */
    function lineY(line:number):number|null {
        const row=body.querySelector<HTMLElement>(`.code-line[data-line="${line}"]`);
        if(!row)return null;
        if(row.getClientRects().length)return row.offsetTop+row.offsetHeight/2;
        const head=row.dataset.section?body.querySelector<HTMLElement>(`.code-section-head[data-section="${CSS.escape(row.dataset.section)}"]`):null;
        return head?.getClientRects().length?head.offsetTop+head.offsetHeight/2:null;
    }
    function drawHover(target:HTMLElement|null) {
        body.querySelectorAll('.code-link-lit').forEach(n=>n.classList.remove('code-link-lit'));
        if(!arrows)return;
        arrows.querySelectorAll('.code-arrow-in, .code-arrow-out').forEach(p=>p.remove());
        const row=target?.closest<HTMLElement>('.code-line');
        if(!target||!row)return;
        const line=Number(row.dataset.line),call=target.closest<HTMLElement>('.code-call'),fn=target.closest<HTMLElement>('.code-fn');
        const rowY=lineY;
        let incoming:{from:number;to:number}[]=[],outgoing:{from:number;to:number}[]=[];
        if(call){
            const def=Number(call.dataset.def);
            call.classList.add('code-link-lit');body.querySelector(`.code-fn[data-def="${def}"]`)?.classList.add('code-link-lit');
            if(def!==line)outgoing=[{from:line,to:def}];
        } else if(fn){
            const def=Number(fn.dataset.def);fn.classList.add('code-link-lit');
            body.querySelectorAll<HTMLElement>(`.code-call[data-def="${def}"]`).forEach(c=>{
                c.classList.add('code-link-lit');
                const from=Number(c.closest<HTMLElement>('.code-line')!.dataset.line);
                if(from!==def&&!incoming.some(m=>m.from===from))incoming.push({from,to:def});
            });
        } else if(target.closest('.code-line-number')){
            // The run's moves are the traced file's lines: pseudocode shown for it has no trace of its own, so none.
            if(!mirror)({incoming,outgoing}=movesAt(moves,line));
        } else {
            // The step into the current state, in the run's own order: trace[state - 1] → trace[state].
            const step=mirror?null:stepInto();
            if(step)incoming=[step];
        }
        for(const [list,kind] of [[incoming,'in'],[outgoing,'out']] as const)for(const m of list){
            const y1=rowY(m.from),y2=rowY(m.to);if(y1===null||y2===null)continue;
            const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('class',`code-arrow-${kind}`);
            path.setAttribute('d',jumpArrowPath(GUTTER_X,y1,y2));path.setAttribute('marker-end',`url(#code-arrow-${kind})`);arrows.append(path);
        }
    }
    body.addEventListener('pointerover',event=>drawHover(event.target as HTMLElement));
    body.addEventListener('pointerleave',()=>drawHover(null));
    let arrows: SVGSVGElement|null=null,fade=0,shownCalls:number[]=[],shownEntry:number|undefined;
    // Rows have no position while the Code tab is hidden: lay the waiting calls' arrows out again once it shows.
    new ResizeObserver(()=>{if(body.clientHeight>0)drawArrows(null,shownCalls,shownEntry);}).observe(body);
    function drawArrows(jump:{from:number;to:number}|null, calls:number[], entry:number|undefined) {
        const called=calls.length>shownCalls.length;
        shownCalls=calls;shownEntry=entry;
        if(body.clientHeight===0)return;
        const rowY=lineY;
        if(!arrows||!arrows.isConnected){
            arrows=document.createElementNS('http://www.w3.org/2000/svg','svg');arrows.classList.add('code-arrows');arrows.setAttribute('aria-hidden','true');
            arrows.innerHTML='<defs><marker id="code-arrow-jump" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L6,3 L0,6 z"/></marker>'
                +['call','in','out'].map(k=>`<marker id="code-arrow-${k}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L6,3 L0,6 z"/></marker>`).join('')+'</defs>';
            body.prepend(arrows);
        }
        arrows.style.height=`${body.scrollHeight}px`;
        const x=GUTTER_X,svg='http://www.w3.org/2000/svg';
        arrows.querySelectorAll('.code-arrow-call').forEach(p=>p.remove());
        body.querySelectorAll('.code-line-number.calling').forEach(n=>n.classList.remove('calling'));
        const to=entry===undefined?null:rowY(entry);
        calls.forEach((line,depth)=>{
            const from=rowY(line);if(from===null||to===null)return;
            const path=document.createElementNS(svg,'path');path.setAttribute('class','code-arrow-call');path.setAttribute('d',callArrowPath(x,from,to,depth));path.setAttribute('marker-end','url(#code-arrow-call)');
            arrows!.append(path);
            body.querySelector(`.code-line[data-line="${line}"] .code-line-number`)?.classList.add('calling');
        });
        // A move that makes a call is drawn by that call's own arrow.
        if(!jump||called)return;
        // Two lines hidden in one section meet at its title: no move to draw.
        const y1=rowY(jump.from),y2=rowY(jump.to);if(y1===null||y2===null||y1===y2)return;
        arrows.querySelectorAll('.code-arrow-jump').forEach(p=>p.remove());
        body.querySelectorAll('.code-line-number.jump-lit').forEach(n=>n.classList.remove('jump-lit'));
        const path=document.createElementNS(svg,'path');path.setAttribute('class','code-arrow-jump');path.setAttribute('d',jumpArrowPath(x,y1,y2));path.setAttribute('marker-end','url(#code-arrow-jump)');path.setAttribute('pathLength','1');
        arrows.append(path);
        const numbers=[jump.from,jump.to].map(l=>body.querySelector(`.code-line[data-line="${l}"] .code-line-number`)).filter((n):n is Element=>!!n);
        numbers.forEach(n=>n.classList.add('jump-lit'));
        clearTimeout(fade);
        fade=window.setTimeout(()=>{path.classList.add('fading');numbers.forEach(n=>n.classList.remove('jump-lit'));setTimeout(()=>path.remove(),400);},JUMP_HOLD_MS);
    }
    /**
     * Structure: the file's sections (code-sections.ts) as titled bands. The icons in the title bar, shown for a
     * file that has sections, go from least structured to most: plain code, titles over the code, titles over
     * blocks the size of the hidden code, and titles only. A section's title selects its lines; its ✦ asks the tutor about it.
     */
    function structureModes() {
        const wrap=document.createElement('span');wrap.className='code-structure-modes';wrap.setAttribute('role','group');wrap.setAttribute('aria-label','Structure view');wrap.hidden=true;
        for(const mode of STRUCTURE_MODES){
            const button=document.createElement('button');button.type='button';button.dataset.mode=mode;button.title=MODE_INFO[mode].title;button.setAttribute('aria-label',MODE_INFO[mode].title);
            button.innerHTML=`<svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true">${MODE_INFO[mode].icon}</svg>`;
            // Lines move between modes: the arrows are redrawn to follow them.
            button.addEventListener('click',()=>{settings.structureMode=mode;saveSettings();renderStructure();refreshBinding();});
            wrap.append(button);
        }
        return wrap;
    }
    // Sections the reader opened in a hidden-code mode, by file and section; they stay open across modes and steps.
    const revealed=new Set<string>();
    // In "sections only" the running section opens by itself, so what runs is never hidden; these are the running
    // ones the reader closed anyway, until they stop running.
    const shut=new Set<string>();
    let running=new Set<string>();
    const practising=()=>!!document.querySelector('.code-practice.open');
    const revealKey=(section:CodeSection)=>`${selected?.id}:${section.id}`;
    const isOpen=(section:CodeSection)=>{
        const key=revealKey(section);
        // A section holding a found line (a variable's uses, from its tooltip) shows it too.
        // The running one opens by itself, except while Type along is open: its code would be shown, unasked, to the one typing it.
        return revealed.has(key)||(settings.structureMode==='outline'&&running.has(section.id)&&!shut.has(key)&&!practising())
            ||[...finding?.kinds.values()??[]].some(lines=>lines.some(line=>line>=section.from&&line<=section.to));
    };
    /** Show or hide one section's code in the hidden-code modes (its title's chevron says which). */
    function paintReveal(section:CodeSection) {
        const open=isOpen(section);
        for(let line=section.from;line<=section.to;line++)body.querySelector(`.code-line[data-line="${line}"]`)?.classList.toggle('code-section-revealed',open);
        const head=body.querySelector<HTMLElement>(`.code-section-head[data-section="${CSS.escape(section.id)}"]`);
        head?.classList.toggle('revealed',open);head?.setAttribute('aria-expanded',String(open));
    }
    function sectionText(section:CodeSection):string {
        return selected?.source.split('\n').slice(section.from-1,section.to).join('\n')??'';
    }
    /** The lines the structure covers: the running top-level function (with "running function only"), else all. */
    function structureScope(lines:Set<number>) {
        return settings.structureRunning&&selected?scopeOf(lines):null;
    }
    function renderStructure(lines=lastLines) {
        body.querySelectorAll('.code-section-head').forEach(n=>n.remove());
        const all=selected?codeSections(selected):[];
        const scope=structureScope(lines);
        // Kept to the structured function: a section running into it from outside (the first, taking the imports)
        // keeps its part inside, so the function's opening lines still have their title.
        const sections=scope?all.filter(s=>s.to>=scope.from&&s.from<=scope.to).map(s=>s.from<scope.from||s.to>scope.to?{...s,from:Math.max(s.from,scope.from),to:Math.min(s.to,scope.to)}:s):all;
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            row.classList.remove('code-in-section','code-section-first','code-section-last','code-section-revealed','code-section-away');row.style.removeProperty('--section-tone');delete row.dataset.section;
            // Outside the structured function, or in no section (no title could reveal it), the code stays plain.
            const line=Number(row.dataset.line);
            row.classList.toggle('code-outside-structure',(!!scope&&(line<scope.from||line>scope.to))||!sectionAt(sections,line));
        });
        const on=settings.structureMode!=='plain'&&sections.length>0;
        body.classList.toggle('code-structure',on);
        for(const mode of STRUCTURE_MODES)body.classList.toggle(`code-structure-${mode}`,on&&settings.structureMode===mode);
        modes.hidden=!all.length;
        modes.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===settings.structureMode)));
        tones=new Map(sections.map((section,k)=>[section.id,SECTION_TONES[k%SECTION_TONES.length]!]));
        if(!on)return;
        sections.forEach((section,k)=>{
            const tone=tones.get(section.id)!;
            for(let line=section.from;line<=section.to;line++){
                const row=body.querySelector<HTMLElement>(`.code-line[data-line="${line}"]`);
                if(!row)continue;
                row.classList.add('code-in-section');row.classList.toggle('code-section-first',line===section.from);row.classList.toggle('code-section-last',line===section.to);
                row.style.setProperty('--section-tone',tone);row.dataset.section=section.id;
            }
            const head=document.createElement('div');head.className='code-section-head';head.dataset.section=section.id;head.style.setProperty('--section-tone',tone);
            head.tabIndex=0;head.setAttribute('role','button');
            const count=section.to-section.from+1;
            const chevron=document.createElement('span');chevron.className='code-section-chevron';chevron.setAttribute('aria-hidden','true');chevron.textContent='▸';
            const name=document.createElement('span');name.className='code-section-title';name.textContent=section.title;
            const meta=document.createElement('span');meta.className='code-section-meta';meta.textContent=`${section.from===section.to?`line ${section.from}`:`lines ${section.from}–${section.to}`} · ${count} line${count===1?'':'s'}`;
            const ask=document.createElement('button');ask.type='button';ask.className='code-section-ask';ask.textContent='✦';
            ask.title=`Ask the tutor about "${section.title}"\n\nClick to send · ⌘/Ctrl-click to edit`;ask.setAttribute('aria-label',`Ask the tutor about ${section.title}`);
            ask.addEventListener('click',e=>{e.stopPropagation();sendAiPrompt(codeMessageFor(sectionPrompt(section),section.from,section.to,sectionText(section)),e,{silent:true});});
            head.append(chevron,name,meta,ask);
            if(section.hint){const hint=document.createElement('div');hint.className='code-section-hint';hint.textContent=section.hint;head.append(hint);}
            head.title=section.hint??section.title;
            // With the code hidden, the title shows or hides the section's code; with it shown, it selects the lines.
            const pick=()=>{
                if(settings.structureMode==='blocks'||settings.structureMode==='outline'){
                    const key=revealKey(section);
                    if(isOpen(section)){revealed.delete(key);if(running.has(section.id))shut.add(key);}
                    else{revealed.add(key);shut.delete(key);}
                    paintReveal(section);refreshBinding();
                }else if(lastPickMods.add)toggleRange(section.from,section.to);   // ⌘/Ctrl: one more region, or one fewer
                else if(ranges.length===1&&first===section.from&&last===section.to)unchoose();   // picked again: the selection clears
                else choose(section.from,section.to,sectionText(section));
            };
            head.addEventListener('click',e=>{lastPickMods.add=e.metaKey||e.ctrlKey;pick();lastPickMods.add=false;});
            head.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}});
            body.querySelector(`.code-line[data-line="${section.from}"]`)?.before(head);
        });
        markExecutingSection();
    }
    /** The section running now is lit, so the titles-only view still says where execution is, and opens there. */
    function markExecutingSection() {
        const sections=selected?codeSections(selected):[];
        running=mirror?new Set(mirror.executing):new Set([...lastLines].map(line=>sectionAt(sections,line)?.id).filter((id):id is string=>!!id));
        // A section the reader closed while it ran opens again the next time it runs.
        for(const key of [...shut])if(!running.has(key.slice(key.indexOf(':')+1)))shut.delete(key);
        body.querySelectorAll<HTMLElement>('.code-section-head').forEach(head=>head.classList.toggle('executing',running.has(head.dataset.section!)));
        // The other sections step back a little, so the one running stands out. With nothing running, none do.
        body.querySelectorAll<HTMLElement>('.code-section-head, .code-line[data-section]').forEach(el=>el.classList.toggle('code-section-away',running.size>0&&!running.has(el.dataset.section!)));
        if(settings.structureMode!=='plain')sections.forEach(paintReveal);
    }
    /** View settings ("⚙", top right): inline values on or off, and which variables show them. Kept per browser. */
    // legacyWatches: watches saved here before they moved to IndexedDB, read once to move them, never written back.
    type ViewSettings={inline:boolean;onHover:boolean;hidden:string[];structureMode:StructureMode;structureRunning:boolean;blurInactive:boolean;annotations:boolean;animateReveals:boolean;presentCode:PresentCodeSetting;
        /** The code's font size in px; absent means the default. */
        font?:number;
        legacyWatches:Omit<Watch,'lesson'>[]};
    function loadSettings():ViewSettings {
        try{
            const saved=JSON.parse(localStorage.getItem('algebench-code-view')??'null') as Partial<ViewSettings>|null;
            return {inline:saved?.inline??true,onHover:saved?.onHover??true,hidden:Array.isArray(saved?.hidden)?saved.hidden.filter(h=>typeof h==='string'):[],
                structureMode:STRUCTURE_MODES.includes(saved?.structureMode as StructureMode)?saved!.structureMode!:'plain',
                structureRunning:saved?.structureRunning??true,blurInactive:saved?.blurInactive??false,annotations:saved?.annotations??true,animateReveals:saved?.animateReveals??true,
                presentCode:PRESENT_CODE.some(([m])=>m===saved?.presentCode)?saved!.presentCode!:'auto',
                ...(Number.isFinite(saved?.font)?{font:clampCodeFont(saved!.font!)}:{}),
                legacyWatches:Array.isArray((saved as {watches?:unknown}|null)?.watches)?((saved as {watches:Omit<Watch,'lesson'>[]}).watches)
                    .filter(w=>w&&typeof w.expr==='string'&&typeof w.file==='string'&&Number.isInteger(w.line)):[]};
        }catch{return {inline:true,onHover:true,hidden:[],structureMode:'plain',structureRunning:true,blurInactive:false,annotations:true,animateReveals:true,presentCode:'auto',legacyWatches:[]};}
    }
    function saveSettings() {
        // Watches live in IndexedDB: the view settings stay small.
        const {legacyWatches:_moved,...kept}=settings;
        try{localStorage.setItem('algebench-code-view',JSON.stringify(kept));}catch{/* private mode: settings last the session */}
    }
    /**
     * The code's font size, as Type along's editor has: A− and A+ in the title bar, the size between them back to
     * the default. Kept with the panel's other view settings.
     */
    function fontTools() {
        const wrap=document.createElement('span');wrap.className='code-font';
        const button=(text:string,title:string)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);return b;};
        const down=button('A−','Smaller code'),size=button('','Back to the default size'),up=button('A+','Larger code');
        const now=()=>settings.font??CODE_FONT;
        const paint=()=>{
            host!.style.setProperty('--code-font',`${now()}px`);
            size.textContent=String(now());
            down.disabled=now()<=CODE_FONT_MIN;up.disabled=now()>=CODE_FONT_MAX;
        };
        const set=(next:number|undefined)=>{
            if(next===undefined)delete settings.font;else settings.font=clampCodeFont(next);
            paint();saveSettings();
            // What is laid out by the code's size is laid out again: the inline values and the section blocks. A line
            // shown in full over the page is put away; it comes back at the new size when pointed at.
            renderInline();lastScopeKey='';renderStructure();floatLine(null);
        };
        down.addEventListener('click',()=>set(now()-1));
        up.addEventListener('click',()=>set(now()+1));
        size.addEventListener('click',()=>set(undefined));
        wrap.append(down,size,up);
        paint();
        return wrap;
    }
    /**
     * The Illustration tab's size tools, as the code's font ones: smaller, back to the default, larger, in tenths of
     * the drawn size. Larger than its default, a diagram grows past the pane (which scrolls) instead of fitting it.
     */
    function illustrationSizeTools() {
        return zoomTools('algebench-illustration-zoom',structPane,'illustrations','--ill-zoom','ill-enlarged');
    }
    /** The Animation tab's, the same: its cards' drawing and caption, smaller or larger (a larger one scrolls in its card). */
    function animationSizeTools() {
        return zoomTools('algebench-animation-zoom',animPane,'animations','--anim-zoom','anim-enlarged');
    }
    /** A− · size · A+ over `pane`: `cssVar` the zoom (1 is the default), `enlarged` set while above it; kept per browser under `key`. */
    function zoomTools(key:string,pane:HTMLElement,noun:string,cssVar:string,enlarged:string) {
        const KEY=key,MIN=8,MAX=16,DEFAULT=10;
        let tenths=DEFAULT;
        try{const v=Number(localStorage.getItem(KEY));if(v>=MIN&&v<=MAX)tenths=v;}catch{/* the default */}
        const wrap=document.createElement('span');wrap.className='code-font';
        const button=(text:string,title:string)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);return b;};
        const down=button('A−',`Smaller ${noun}`),size=button('','Back to the default size'),up=button('A+',`Larger ${noun}`);
        const paint=()=>{
            pane.style.setProperty(cssVar,String(tenths/10));pane.classList.toggle(enlarged,tenths>DEFAULT);
            size.textContent=`${tenths*10}%`;down.disabled=tenths<=MIN;up.disabled=tenths>=MAX;
        };
        const set=(next:number)=>{tenths=Math.max(MIN,Math.min(MAX,next));try{if(tenths===DEFAULT)localStorage.removeItem(KEY);else localStorage.setItem(KEY,String(tenths));}catch{/* not kept */}paint();};
        down.addEventListener('click',()=>set(tenths-1));up.addEventListener('click',()=>set(tenths+1));size.addEventListener('click',()=>set(DEFAULT));
        wrap.append(down,size,up);paint();
        return wrap;
    }
    function viewSettingsMenu() {
        const wrap=document.createElement('span');wrap.className='code-view-settings';
        const toggle=document.createElement('button');toggle.type='button';toggle.className='code-view-settings-btn';toggle.textContent='⚙';
        toggle.title='Code view settings';toggle.setAttribute('aria-label','Code view settings');
        toggle.setAttribute('aria-haspopup','true');toggle.setAttribute('aria-expanded','false');
        const menu=document.createElement('div');menu.className='code-view-menu';menu.hidden=true;
        const close=()=>{menu.hidden=true;toggle.setAttribute('aria-expanded','false');document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);};
        const outside=(e:Event)=>{if(!wrap.contains(e.target as Node))close();};
        const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){close();toggle.focus();}};
        const check=(text:string,on:boolean,change:(on:boolean)=>void,disabled=false)=>{
            const label=document.createElement('label');label.className='code-view-option';
            const box=document.createElement('input');box.type='checkbox';box.checked=on;box.disabled=disabled;
            box.addEventListener('change',()=>{change(box.checked);saveSettings();renderInline();lastScopeKey='';renderStructure();fill();});
            const name=document.createElement('span');name.textContent=text;
            label.append(box,name);
            return label;
        };
        // Built on each open: the variables are the ones this file names that the scene shows a value for now.
        function fill() {
            menu.replaceChildren(check('Inline values',settings.inline,on=>{settings.inline=on;}),
                check('Only on the hovered line',settings.onHover,on=>{settings.onHover=on;},!settings.inline),
                check('Structure the running function only',settings.structureRunning,on=>{settings.structureRunning=on;},!selected||!codeSections(selected).length),
                check('Blur code outside the running function',settings.blurInactive,on=>{settings.blurInactive=on;paintBlur();}),
                check('Explanations on hover',settings.annotations,on=>{settings.annotations=on;},!annotationsOf(selected).length),
                // What Type along reveals on the Illustration tab (code hidden) pops in; Visual Cue always animates.
                check('Animate illustration reveals',settings.animateReveals,on=>{settings.animateReveals=on;}));
            // How the AI presenter's walk-throughs point at the code: its choice per question, or always one way.
            const presentHead=document.createElement('div');presentHead.className='code-view-heading';presentHead.textContent='Code presentation mode';
            const pick=document.createElement('select');pick.className='code-view-select';pick.setAttribute('aria-label','Code presentation mode');
            pick.title='How the AI presenter\'s walk-throughs point at the code';
            for(const [mode,text] of PRESENT_CODE){const o=document.createElement('option');o.value=mode;o.textContent=text;o.selected=(codeIsFullscreen?'only':settings.presentCode)===mode;pick.append(o);}
            // Fullscreen hides the view: walk-throughs point at the code alone until it ends (the setting is kept).
            if(codeIsFullscreen){pick.disabled=true;pick.title='Only code while the code is fullscreen: the view is hidden';}
            pick.addEventListener('change',()=>{settings.presentCode=pick.value as PresentCodeSetting;saveSettings();});
            const pickRow=document.createElement('label');pickRow.className='code-view-option';pickRow.append(pick);
            menu.append(presentHead,pickRow);
            const vars=availableVariables();
            const heading=document.createElement('div');heading.className='code-view-heading';
            heading.textContent=vars.length?'Variables':'No variables shown at this step';
            menu.append(heading);
            const toggleHidden=(key:string)=>(on:boolean)=>{settings.hidden=on?settings.hidden.filter(h=>h!==key):[...settings.hidden,key];};
            for(const key of vars)menu.append(check(key,!settings.hidden.includes(key),toggleHidden(key),!settings.inline));
            const exprs=availableExpressions();
            if(exprs.length){
                const sub=document.createElement('div');sub.className='code-view-heading';sub.textContent='Expressions';menu.append(sub);
                for(const name of exprs)menu.append(check(name,!settings.hidden.includes(EXPR+name),toggleHidden(EXPR+name),!settings.inline));
            }
            // The reader's watches in this file, each with a way to remove it.
            const mine=watches.filter(w=>w.file===selected?.path);
            if(mine.length){
                const sub=document.createElement('div');sub.className='code-view-heading';sub.textContent='Watches';menu.append(sub);
                for(const w of mine){
                    const row=document.createElement('div');row.className='code-view-option code-view-watch';
                    const name=document.createElement('span');name.textContent=`${w.expr}  · line ${w.line}`;
                    const remove=document.createElement('button');remove.type='button';remove.textContent='✕';remove.title=`Stop watching ${w.expr}`;remove.setAttribute('aria-label',remove.title);
                    remove.addEventListener('click',()=>{watches=watches.filter(x=>x!==w);void watchStore.remove(w);renderInline();syncWatchLabels();fill();});
                    row.append(name,remove);menu.append(row);
                }
            }
        }
        toggle.addEventListener('click',()=>{
            if(!menu.hidden){close();return;}
            fill();menu.hidden=false;toggle.setAttribute('aria-expanded','true');
            document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);
            menu.querySelector<HTMLInputElement>('input')?.focus();
        });
        wrap.append(toggle,menu);
        return wrap;
    }
    /** The names a run holds linked-list nodes in (or lists of them, or a heap's entries with one), by its rows. */
    const nodeNames=new WeakMap<object,Set<string>>();
    /**
     * A variable holding a linked list's node (or an attribute of one), from the recorded run: `node = 3 → 4 → 5`,
     * `node.next = 4 → 5`. Null for any other name, in a file the step does not run, and while the name holds none.
     */
    function nodeText(key:string):string|null {
        const {rows,file}=currentTrace(),at=stepTable();
        if(!rows||!at||!file||file.id!==selected?.id)return null;
        let names=nodeNames.get(rows);
        if(!names){
            const holds=(v:unknown):boolean=>isListNode(v)||(Array.isArray(v)&&v.some(holds));
            nodeNames.set(rows,names=new Set(rows.flatMap(r=>Object.keys(r).filter(k=>holds(r[k])))));
        }
        const root=key.split(/[[.]/)[0]!;
        if(!names.has(root))return null;
        try{
            const read=(expr:string)=>evaluate(watchExpr(expr,at.table,at.names,at.names,at.fixed));
            if((read(root)??null)===null)return null;
            return `${key} = ${formatWatch(read(key))}`;
        }catch{return null;}
    }
    /** What the scene says about a variable: its label rows (`v = 3`) and the objects holding it (`state = [1, 2]`); a linked list's node, its chain. */
    function valueTexts(key:string):string[] {
        const chain=nodeText(key);
        if(chain)return [chain];
        return [...labelsForSymbol(key).map(f=>f.text),...symbolValues(key).map(v=>`${key} = ${v}`)]
            .filter(t=>!t.trim().endsWith('—'));
    }
    /**
     * Expressions: label rows tied to a line by codeRef that are not a plain `name = value` row (`taken < n: …`,
     * `check: …`, `len(queue) = 0`). Their text changes every frame, so each is named by what precedes its value.
     */
    const EXPR='expr:';
    /** Unchecking a variable hides it and its elements and attributes (`state` hides `state[3]`). */
    const hiddenKey=(key:string)=>settings.hidden.includes(key)||settings.hidden.includes(key.split(/[[.]/)[0]!);
    const isExpression=(text:string)=>!rowSymbolKeys(text).length;
    const expressionName=(text:string)=>text.split(/: | = /)[0]!.trim();
    function lineExpressions(fileId:string,line:number):string[] {
        // `v: —` is a variable with no value yet, not an expression.
        return labelsForCodeLine(fileId,line).filter(t=>isExpression(t)&&!t.trim().endsWith('—'));
    }
    /** The expressions the scene shows for the lines in view, in line order. */
    function availableExpressions():string[] {
        if(!selected)return [];
        const scope=inlineScope(selected.source,lastLines),names:string[]=[];
        const count=selected.source.split('\n').length;
        for(let line=scope?.from??1;line<=(scope?.to??count);line++)
            for(const text of lineExpressions(selected.id,line))if(!names.includes(expressionName(text)))names.push(expressionName(text));
        return names;
    }
    /** The variables the open file names that the scene shows a value for, in order of first appearance. */
    function availableVariables():string[] {
        const keys:string[]=[];
        for(const ref of [...references].sort((a,b)=>a.line-b.line||a.col-b.col))if(!keys.includes(ref.key)&&valueTexts(ref.key).length)keys.push(ref.key);
        return keys;
    }
    /**
     * Inline values: right of each line, a tag for every value the scene shows for what the line names, then the
     * label rows tied to the line by codeRef (conditions and other expressions). A tag too long for its room is
     * cut with an ellipsis and floats out in full while pointed at.
     */
    let inlinePending=false;
    function scheduleInline() {
        // Labels and arrays take a new state on the next frame; read them after it.
        if(inlinePending)return;inlinePending=true;
        requestAnimationFrame(()=>requestAnimationFrame(()=>{inlinePending=false;renderInline();paintConditions();}));
    }
    /**
     * The lines whose names mean what the scene shows: the top-level block (def or class) holding the executing
     * line. Another function's `u` is a different variable. Null (every line) when nothing is executing.
     */
    function inlineScope(source:string,executing:Set<number>):{from:number;to:number}|null {
        const at=Math.min(...executing);
        if(!Number.isFinite(at))return null;
        // A script written in titled parts (SQL's sessions): its statements all start a line, so the part is the block.
        const part=dividedBlocks(source).find(b=>at>=b.from&&at<=b.to);
        if(part)return {from:part.from,to:part.to};
        const lines=source.split('\n'),top=(i:number)=>/^\S/.test(lines[i-1]??'');
        let from=at;while(from>1&&!top(from))from--;
        let to=at+1;while(to<=lines.length&&!top(to))to++;
        return {from,to:to-1};
    }
    // A pointed-at line that does not fit (its code or tags running past the code view's edge, or a tag cut short)
    // shows in full here, code and tags on one line fixed over the page: the code view scrolls, so it would clip it.
    const float=document.createElement('div');float.className='code-inline-float';float.hidden=true;document.body.append(float);
    let floated:HTMLElement|null=null;
    // The float covers its line, so it stays away while the reader drags out a selection there; once the button is
    // up it shows again (the selection is still there underneath, and the actions bar names it).
    let selecting=false;
    function floatLine(row:HTMLElement|null) {
        if(selecting)row=null;
        const code=row?.querySelector<HTMLElement>('code')??null;
        const holder=row?.querySelector<HTMLElement>('.code-inline-values')??null;
        const shown=!!holder&&getComputedStyle(holder).visibility!=='hidden';
        const tags=shown?[...holder!.querySelectorAll<HTMLElement>('.code-inline-value')]:[];
        const edge=body.getBoundingClientRect().right;
        const clipped=!!code&&(code.getBoundingClientRect().right>edge||tags.some(t=>t.scrollWidth>t.clientWidth||t.getBoundingClientRect().right>edge));
        // The structure's hidden-code views must not give the code away.
        const hiding=!!row&&(row.classList.contains('code-veiled')||hidingCode()&&!row.classList.contains('code-section-revealed')&&!row.classList.contains('code-outside-structure'));
        if(!clipped||hiding){float.hidden=true;floated=null;return;}
        if(floated===row&&!float.hidden)return;
        floated=row;
        const line=document.createElement('code');line.className='code-inline-float-code';
        line.append(...[...code!.childNodes].map(n=>n.cloneNode(true)));
        // The line's ✦ buttons, which the float covers, come along: each copy clicks its original.
        const ask=(cls:string)=>{
            const real=row!.querySelector<HTMLButtonElement>(`.${cls}`);if(!real)return [];
            const copy=real.cloneNode(true) as HTMLButtonElement;copy.disabled=real.disabled;
            copy.addEventListener('click',e=>{e.stopPropagation();real.dispatchEvent(new MouseEvent('click',{metaKey:e.metaKey,ctrlKey:e.ctrlKey}));floatLine(null);});
            return [copy];
        };
        // Laid out as the line is (code, ✅/❌, ✦, then the values and their ✦), so nothing moves as it comes up.
        const cond=row!.querySelector<HTMLElement>('.code-cond')?.cloneNode(true) as HTMLElement|undefined;
        const values=document.createElement('span');values.className='code-inline-values';
        values.append(...tags.map(t=>{const copy=document.createElement('span');copy.className=t.className;copy.textContent=t.textContent;return copy;}),...(tags.length?ask('code-values-ask'):[]));
        float.replaceChildren(line,...(cond?[cond]:[]),...ask('code-line-ask'),...(tags.length?[values]:[]));
        float.classList.toggle('executing',!!row?.classList.contains('execution-line'));
        // The float lives on the page, outside the panel, so the panel's font size is handed to it.
        float.style.setProperty('--code-font',host!.style.getPropertyValue('--code-font')||`${CODE_FONT}px`);
        float.hidden=false;
        const at=code!.getBoundingClientRect(),width=float.getBoundingClientRect().width;
        // Exactly over the line's code; moved left only as far as it takes to stay inside the window.
        float.style.left=`${Math.max(8,Math.min(at.left,window.innerWidth-8-width))}px`;
        float.style.top=`${at.top+at.height/2}px`;
    }
    /** The pointer is within the float's box: its code lets the pointer through, so the element under it says nothing. */
    const overFloat=(e:PointerEvent)=>{if(float.hidden)return false;const r=float.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;};
    body.addEventListener('pointerover',event=>{
        const row=(event.target as HTMLElement).closest<HTMLElement>('.code-line');
        // Over the code view's scrollbar (or its padding) there is no line, but the pointer may still be on the
        // float, passing through it on the way to its values: keep it up while the pointer is within it.
        if(!row&&overFloat(event))return;
        floatLine(row);
    });
    // Onto the float (its ✦ buttons) is not away from the line, nor is a scrollbar or panel edge the float covers.
    body.addEventListener('pointerleave',event=>{if(!float.contains(event.relatedTarget as Node)&&!overFloat(event))floatLine(null);});
    // Kept up past the code view's edge, the float goes once the pointer is neither on it nor back in the code view.
    document.addEventListener('pointermove',event=>{
        if(float.hidden)return;
        const at=event.target as Node;
        if(!body.contains(at)&&!float.contains(at)&&!overFloat(event))floatLine(null);
    });
    // The float's values and ✦ buttons take the pointer (its code lets it through to the line's), so it stays up
    // while the reader follows a long line past the code view's edge, and goes when they leave it for anywhere but
    // the code view. Pressing on its values gets it out of the way of a selection, as pressing on the line does.
    float.addEventListener('pointerleave',event=>{if(!body.contains(event.relatedTarget as Node)&&!overFloat(event))floatLine(null);});
    float.addEventListener('pointerdown',event=>{if(!(event.target as Element).closest('.ai-ask-btn')){selecting=true;floatLine(null);}});
    body.addEventListener('scroll',()=>floatLine(null));
    body.addEventListener('pointerdown',()=>{selecting=true;floatLine(null);});
    document.addEventListener('pointerup',()=>{selecting=false;});
    /**
     * The executing line's test, when it is an if, elif or while: ✅ or ❌ after its code, the condition evaluated on
     * the recorded run at this frame (code-watch.ts). A condition the run can't evaluate (a call, a name it doesn't
     * record) gets no mark.
     */
    function paintConditions() {
        body.querySelectorAll('.code-cond').forEach(n=>n.remove());
        const at=stepTable();
        if(!selected||!at)return;
        const lines=selected.source.split('\n');
        for(const line of lastLines){
            const condition=conditionOf(lines[line-1]??'');
            if(!condition)continue;
            let truth:boolean|null=null;
            try{truth=truthOf(evaluate(watchExpr(condition,at.table,at.names,at.names,at.fixed)));}catch{/* not evaluable on the run */}
            const code=body.querySelector<HTMLElement>(`.code-line[data-line="${line}"] code`);
            if(truth===null||!code)continue;
            const mark=document.createElement('span');mark.className=`code-cond ${truth?'code-cond-true':'code-cond-false'}`;
            mark.textContent=truth?'✅':'❌';mark.title=`${condition}: ${truth?'True':'False'}`;
            code.after(mark);
        }
    }
    function renderInline() {
        const hovered=floated;floatLine(null);
        body.querySelectorAll('.code-inline-values').forEach(n=>n.remove());
        // On hover: every line gets its tags, shown only while the line is pointed at (style.css).
        body.classList.toggle('code-inline-on-hover',settings.onHover);
        if(!settings.inline||!selected)return;
        const file=selected,scope=inlineScope(file.source,lastLines);
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            const line=Number(row.dataset.line),texts:string[]=[];
            if(scope&&(line<scope.from||line>scope.to))return;
            const add=(t:string)=>{if(!t.trim().endsWith('—')&&!texts.includes(t))texts.push(t);};
            for(const ref of lineReferences(references,line))if(!hiddenKey(ref.key))valueTexts(ref.key).forEach(add);
            // The calls on this line that just returned: `h(start) → 6`.
            for(const call of codeCalls)if(call.line===line&&call.key&&returns.has(call.key))add(returnText(call.key,returns.get(call.key)));
            labelsForCodeLine(file.id,line).filter(t=>isExpression(t)
                ?!settings.hidden.includes(EXPR+expressionName(t))
                :!rowSymbolKeys(t).some(hiddenKey)).forEach(add);
            // The reader's own watches on this line, after the lesson's; one with no value now says so.
            const watched=watches.filter(w=>w.file===file.path&&w.line===line).map(w=>{try{return watchText(w.expr);}catch{return `${w.expr}: —`;}})
                .filter(t=>!texts.includes(t));   // the lesson shows it already
            if(!texts.length&&!watched.length)return;
            const holder=document.createElement('span');holder.className='code-inline-values';
            for(const text of [...texts,...watched]){
                const tag=document.createElement('span');tag.className='code-inline-value';
                if(watched.includes(text)&&!texts.includes(text))tag.classList.add('code-inline-watch');
                const inner=document.createElement('span');inner.textContent=text;
                tag.append(inner);holder.append(tag);
            }
            // ✦ after the values: the line explained through them.
            const shown=[...texts,...watched],source=file.source.split('\n')[line-1]??'';
            holder.append(makeSilentAiAskButton('ai-ask-btn code-values-ask',`Explain line ${line} with these values`,()=>{
                choose(line,line,source);
                const prompt={...LINE_VALUES_PROMPT,prompt:`${LINE_VALUES_PROMPT.prompt}\n${shown.map(t=>`- ${t}`).join('\n')}`};
                return codeMessageFor(prompt,line,line,source,inlineScope(file.source,lastLines)??inlineScope(file.source,new Set([line])));
            }));
            row.append(holder);
        });
        // Values changed under the pointer: show the line's new ones.
        if(hovered?.isConnected&&hovered.matches(':hover'))floatLine(hovered);
    }
    /** The scene the binding last ran for: entering another one checks the open file still belongs (ownedElsewhere). */
    let boundScene=-1;
    /** The files a scene points at (its codeRef or its steps'). */
    const sceneFiles=(scene: Scene|undefined)=>new Set([scene?.codeRef?.file,...(scene?.steps??[]).map(st=>st.codeRef?.file)].filter((f):f is string=>!!f));
    /**
     * A file another scene's code is, not this one's, open on entering this scene: the panel leaves it rather than
     * show, say, an LFU cache beside Course Schedule. A file no scene points at (the lesson's own, opened by hand) stays.
     */
    function ownedElsewhere(scene: Scene|undefined, file: CodeFile): boolean {
        if(sceneFiles(scene).has(file.id))return false;
        const scenes=(state.lessonSpec?.scenes??[]) as Scene[];
        return scenes.some(other=>other!==scene&&sceneFiles(other).has(file.id));
    }
    /** No file open: the tree above to pick one. */
    function closeFile() {
        selected=followed=picked=undefined;references=[];codeCalls=[];codeUses=[];finding=null;lastScopeKey='';lastExecution='';lastLines=new Set();first=last=0;excerpt='';
        actions.hidden=targets.hidden=true;active=null;setCodeFocus(null);body.replaceChildren();structPane.replaceChildren();execution.textContent='';
        titleText.textContent='No code for this step · pick a file above';
        tree.querySelectorAll<HTMLButtonElement>('[data-file]').forEach(b=>b.setAttribute('aria-pressed','false'));
        paintTop();paintPseudo();
        // Type along follows the open file: none now.
        publishView(null);
        // The veil paired pseudocode put up goes with it.
        syncVeil();
    }
    function paintTitle(file: CodeFile) {titleText.textContent=`${file.path} · read only${unsaved.has(file.id)?' · not saved: this browser refused to store it, so it goes when you reload':''}`;}
    function open(file: CodeFile) {
        selected=file;mirror=null;emptyFor=undefined;references=[];codeCalls=[];codeUses=[];finding=null;lastScopeKey='';lastExecution='';lastLines=new Set();first=last=0;excerpt='';actions.hidden=targets.hidden=true;active=null;setCodeFocus(null);
        paintTitle(file);body.replaceChildren();
        if(topView==='structure')paintTop();
        if(file.activeLineExpr)try{active=compileExpr(file.activeLineExpr);}catch{/* invalid expressions leave source readable */}
        file.source.split('\n').forEach((text,i)=>{
            const row=document.createElement('div');row.className='code-line';row.dataset.line=String(i+1);
            const number=document.createElement('button');number.type='button';number.className='code-line-number';number.textContent=String(i+1);number.setAttribute('aria-label',`Select line ${i+1}`);
            // A mouse click is handled on mouseup (the body's handler, which also toggles); Enter or Space lands here.
            number.onclick=e=>{if(e.detail)return;clickLine(i+1,{shift:e.shiftKey,add:e.metaKey||e.ctrlKey});};
            const code=document.createElement('code');code.dataset.line=String(i+1);
            for(const segment of markedSegments(text,(file.marks??[]).filter(m=>m.line===i+1))){const span=document.createElement('span');span.textContent=segment.text;if(segment.color)span.className=`code-mark-${segment.color}`;code.append(span);}
            // The line's shape in characters, for the hidden-code blocks: where its text starts and how long it runs.
            code.style.setProperty('--indent',String(text.length-text.trimStart().length));code.style.setProperty('--len',String(text.trim().length));
            row.append(number,code);
            // ✦ after the code, before its values: selects the line and asks about it alone.
            if(text.trim())row.append(makeSilentAiAskButton('ai-ask-btn code-line-ask',`Ask AI about line ${i+1}`,()=>{
                choose(i+1,i+1,text);
                return codeMessageFor(LINE_PROMPT,i+1,i+1,text,scopeOf(lastLines)??inlineScope(file.source,new Set([i+1])));
            }));
            // A def or class line copies the whole definition.
            const definition=definitionAt(file.source,i+1);
            if(definition)row.append(copyButton('code-copy-def',`Copy ${definition.name} (lines ${definition.from}–${definition.to})`,
                ()=>file.source.split('\n').slice(definition.from-1,definition.to).join('\n')));
            body.append(row);
        });
        markAnnotatedExpressions(file);
        // Syntax colours arrive from the server; the file may have been switched meanwhile.
        void highlightCode(file).then(tokens=>{
            if(selected!==file||!tokens.length)return;
            body.querySelectorAll<HTMLElement>('.code-line code').forEach(code=>paintTokens(code,lineTokens(tokens,Number(code.dataset.line))));
        });
        tree.querySelectorAll<HTMLButtonElement>('[data-file]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.file===file.id)));
        paintPseudo();
        renderStructure();
        refreshBinding();
        syncVeil();
        paintProofStep();
        void analyzeCode(file).then(analysis=>{if(analysis&&selected===file){markSymbols(analysis.references);codeCalls=analysis.calls??[];codeUses=analysis.uses??[];markCalls(analysis.functions??[],codeCalls);scheduleInline();}});
    }
    /**
     * A file's annotations: its own, and for pseudocode the ones its technology tags and commands get from the shared
     * catalogue (`[REDIS] ZCARD …`, see pseudocode-tech.ts). They are ordinary column-range entries, so they hover
     * like any documented expression.
     */
    const withTech=new WeakMap<CodeFile,CodeAnnotation[]>();
    function annotationsOf(file:CodeFile|null|undefined):CodeAnnotation[] {
        if(!file)return [];
        const own=file.annotations??[];
        if(file.proof){
            const proof=proofs.get(file.proof)?.proof;
            let all=withTech.get(file);
            if(!all&&proof){all=[...own,...proofNotes(file,proof)];withTech.set(file,all);}
            return all??own;
        }
        if(codeLanguage(file)!=='pseudocode')return own;
        let all=withTech.get(file);
        if(!all){all=[...own,...techAnnotations(file.source,own)];withTech.set(file,all);}
        return all;
    }
    /** Wrap each annotated expression (a column range) in a span holding its annotation, for hover. */
    function markAnnotatedExpressions(file:CodeFile) {
        annotatedExpressions(annotationsOf(file)).forEach(entry=>{
            const code=body.querySelector<HTMLElement>(`.code-line[data-line="${entry.line}"] code`);
            if(code)wrapColumns(code,entry.col!,entry.endCol!,()=>{const span=document.createElement('span');span.className='code-doc';docEntries.set(span,entry);return span;});
        });
    }
    /** Wrap each variable reference in a span keyed by its expression; nested ones wrap inside their parents. */
    function markSymbols(found: CodeReference[]) {
        references=found;
        body.querySelectorAll<HTMLElement>('.code-line code').forEach(code=>{
            for(const ref of lineReferences(references,Number(code.dataset.line)))wrapRange(code,ref);
        });
        paintSymbolHover();
        scheduleInline();
    }
    /** Wrap each def's name and each call to it, so pointing at either links the two (see drawHover). */
    function markCalls(functions: CodeFunction[], calls: CodeCall[]) {
        const wrap=(f:CodeFunction,cls:string,def:number,key?:string)=>{
            const code=body.querySelector<HTMLElement>(`.code-line[data-line="${f.line}"] code`);
            if(code)wrapColumns(code,f.col,f.endCol,()=>{const span=document.createElement('span');span.className=cls;span.dataset.def=String(def);if(key)span.dataset.call=key;return span;});
        };
        for(const f of functions)wrap(f,'code-fn',f.line);
        for(const c of calls)wrap(c,'code-call',c.defLine,c.key);
    }
    /** One variable reference: a `code-sym` span over its columns (wrapColumns splits whatever spans are there). */
    function wrapRange(code: HTMLElement, ref: CodeReference) {
        wrapColumns(code,ref.col,ref.endCol,()=>{
            const span=document.createElement('span');span.className='code-sym';
            span.dataset.key=ref.key;span.dataset.root=ref.root;span.dataset.kind=ref.kind;
            return span;
        });
    }
    const plainTex=(t:string)=>'\\text{'+t.replace(/[\\{}$&#%_^~]/g,c=>c==='\\'?'\\backslash ':'\\'+c).replace(/ → /g,'}\\to\\text{')+'}';
    /** LaTeX for what the visible labels say about a symbol, one line each; null when nothing shows it. */
    function symbolTex(key:string,line?:number):string|null {
        const plain=plainTex;
        // The expressions this line computes from the symbol (`1 - color[u]` for `color[u]` or `u`) show with it.
        const word=new RegExp(`(^|[^\\w.])${key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?!\\w)`);
        const exprs=selected&&line?lineExpressions(selected.id,line).filter(t=>word.test(expressionName(t))):[];
        const chain=nodeText(key);
        const found=[...(chain?[plain(chain)]:labelsForSymbol(key).map(f=>f.tooltip||plain(f.text))),...exprs.map(plain)];
        if(!found.length)return null;
        // Two labels saying the same thing (a row and a marker) show once.
        return [...new Set(found)].join('\\\\');
    }
    /** The annotation for the first of names that has one at line; null with explanations off. */
    function docFor(names:(string|undefined)[],line:number):CodeAnnotation|null {
        if(!settings.annotations||!annotationsOf(selected).length)return null;
        return annotationFor(annotationsOf(selected),names.filter((n):n is string=>!!n),line);
    }
    function entryHtml(entry:CodeAnnotation|null):string|null {
        if(!entry)return null;
        let html=docHtml.get(entry.text);
        if(html===undefined)docHtml.set(entry.text,html=renderMarkdown(entry.text));
        return html;
    }
    /**
     * The function defined on `line` at a glance: its signature, what it does, its arguments, what it returns. Every
     * function has at least its signature. Pseudocode also draws on the code it is paired with.
     */
    function functionDoc(line:number):{html:string;entry:CodeAnnotation|null}|null {
        if(!settings.annotations||!selected)return null;
        const twin=isPseudoFile(selected)?pseudoPair(selected,files,cameFrom):null;
        const note=functionNote({source:selected.source,annotations:annotationsOf(selected)},line,twin);
        if(!note)return null;
        const box=document.createElement('div'),sig=document.createElement('code');
        sig.className='code-fn-sig';sig.textContent=note.signature;box.append(sig);
        if(note.entry){const what=document.createElement('div');what.innerHTML=entryHtml(note.entry)!;box.append(what);}
        const list=document.createElement('dl');list.className='code-fn-io';
        const row=(term:string,cls:string,text:string|null)=>{
            const dt=document.createElement('dt'),dd=document.createElement('dd');dt.className=cls;dt.textContent=term;
            if(text)dd.innerHTML=entryHtml({text})!;
            list.append(dt,dd);
        };
        const heading=(text:string)=>{const dt=document.createElement('dt');dt.className='code-fn-head';dt.textContent=text;list.append(dt);};
        if(note.args.some(a=>a.text)){heading(note.args.length===1?'Argument':'Arguments');for(const a of note.args)row(a.name,'code-fn-arg',a.text);}
        if(note.returns){heading('Returns');const dd=document.createElement('dd');dd.className='code-fn-returns';dd.innerHTML=entryHtml({text:note.returns})!;list.append(dd);}
        if(list.childElementCount)box.append(list);
        // The note on the def line itself belongs to the function: one tooltip, with that note's links and concepts.
        const {entry,heading:own}=note;
        if(own){const more=document.createElement('div');more.className='code-fn-more';more.innerHTML=entryHtml(own)!;box.append(more);}
        const see=own?.see??entry?.see,concepts=own?.concepts??entry?.concepts;
        const both=entry&&own?{...entry,text:`${entry.text}\n\n${own.text}`,...(see?{see}:{}),...(concepts?{concepts}:{})}:entry??own;
        return {html:box.innerHTML,entry:both};
    }
    /** Light (with a faint dotted underline) the documented block holding a line; null clears it. */
    function lightDocBlock(entry:CodeAnnotation|null) {
        body.querySelectorAll('.code-doc-lit').forEach(n=>n.classList.remove('code-doc-lit'));
        if(!entry)return;
        for(let line=entry.line!;line<=(entry.endLine??entry.line!);line++)body.querySelector(`.code-line[data-line="${line}"]`)?.classList.add('code-doc-lit');
    }
    /**
     * The tooltip's ✦: the tutor explains subject (on lines from–to) at once, building on its note. A call's tooltip
     * also gets a button that goes to the function it calls (goTo: its name and def line).
     */
    function askAbout(subject:string,from:number,to:number,note:CodeAnnotation|null,goTo:{name:string;line:number}|null=null):CodeTooltipAsk|null {
        if(!selected)return null;
        const file=selected,text=file.source.split('\n').slice(from-1,to).join('\n');
        const askButton=()=>makeSilentAiAskButton('ai-ask-btn code-doc-ask','Ask AI to explain this',()=>{
            hideCodeTooltip();
            choose(from,to,text);
            return codeMessageFor(explainPrompt(subject,note?.text??null),from,to,text,scopeOf(lastLines)??inlineScope(file.source,new Set([from])));
        });
        // Go to the function: its def line is scrolled into view, with a link drawn from the button to lead the eye.
        const goButton=goTo&&(()=>{
            const btn=document.createElement('button');btn.type='button';btn.className='code-doc-goto';
            btn.title=`Show where ${goTo.name} is defined (line ${goTo.line})`;
            btn.innerHTML=GOTO_ICON;
            const label=document.createElement('span');label.textContent='Go to ';
            const name=document.createElement('code');name.textContent=goTo.name;
            const where=document.createElement('i');where.textContent=`line ${goTo.line}`;
            btn.append(label,name,where);
            btn.addEventListener('click',event=>{
                event.stopPropagation();
                const at=pointOf(btn);
                hideCodeTooltip();
                window.dispatchEvent(new CustomEvent('algebench:opencode',{detail:{fileId:file.id,line:goTo.line,select:false,from:at}}));
            });
            return btn;
        });
        const goKey=goTo?`:goto:${goTo.line}`:'';
        // Other code the note points to (a reference implementation, or the way back from one): a button that opens it.
        const see=note?.see,seen=see?files.find(f=>f.id===see.file):undefined;
        const seeButton=see&&seen?(()=>{
            const btn=document.createElement('button');btn.type='button';btn.className='code-doc-goto code-doc-see';
            const line=see.line??1,name=see.label??seen.path.split('/').pop()!;
            btn.title=`Open ${seen.path}${see.line?` at line ${line}`:''}`;
            btn.innerHTML=GOTO_ICON;
            const label=document.createElement('span');label.textContent='Open ';
            const what=document.createElement('code');what.textContent=name;
            btn.append(label,what);
            btn.addEventListener('click',event=>{
                event.stopPropagation();
                const at=pointOf(btn);
                hideCodeTooltip();
                window.dispatchEvent(new CustomEvent('algebench:opencode',{detail:{fileId:seen.id,line,select:false,from:at}}));
            });
            return btn;
        }):null;
        // A note that names concepts: a row under it naming them, which opens the Knowledge Graph on the main
        // concept with the related ones and only the concepts linking them.
        const concepts=note?.concepts,kg=window.algebenchKnowledgeGraph;
        const related=concepts?.related??[];
        const conceptsButton=concepts&&kg?(()=>{
            const label=(id:string)=>kg.store.getNode(id)?.data.label??id;
            const btn=document.createElement('button');btn.type='button';btn.className='code-doc-concepts';
            btn.title='Show these concepts in the Knowledge Graph';
            btn.innerHTML=KG_ICON;
            const main=document.createElement('b');main.textContent=label(concepts.main);btn.append(main);
            for(const id of related){const s=document.createElement('span');s.textContent=label(id);btn.append(s);}
            btn.addEventListener('click',event=>{event.stopPropagation();hideCodeTooltip();void kg.openConcept(concepts.main,'popup',related);});
            return btn;
        }):null;
        // In a proof text: the step of the original proof these lines tell.
        const told=file.proof?proofs.get(file.proof)?.proof:undefined,section=told&&sectionOfLine(file,from),at=told?stepOfSection(told,section):null;
        const proofButton=told&&at!==null?(()=>{
            const btn=document.createElement('button');btn.type='button';btn.className='code-doc-goto code-doc-proof';
            btn.title='Open the original proof here';btn.innerHTML=GOTO_ICON;
            const label=document.createElement('span'),where=document.createElement('i');
            label.textContent=at<0?'Go to the proof\u2019s goal':`Go to step ${at+1} of the proof`;
            btn.append(label,where);
            btn.addEventListener('click',event=>{event.stopPropagation();hideCodeTooltip();toProof(file.proof!,section);});
            return btn;
        }):null;
        // A call's way to its function sits on top, then other code, then the proof, then the concepts.
        const buttons=[goButton,seeButton,proofButton,conceptsButton].filter((b):b is ()=>HTMLButtonElement=>!!b);
        const key=`${file.id}:${from}-${to}:${subject}${goKey}${seeButton?`:see:${see!.file}:${see!.line??1}`:''}${proofButton?`:proof:${section}`:''}${conceptsButton?`:kg:${concepts!.main}:${related.join(',')}`:''}`;
        if(!buttons.length)return {key,make:askButton};
        if(buttons.length===1)return {key,make:askButton,footer:buttons[0]!};
        return {key,make:askButton,footer:()=>{
            const rows=document.createElement('div');rows.className='code-doc-actions';rows.append(...buttons.map(make=>make()));
            return rows;
        }};
    }
    /**
     * Finding a variable's uses from its tooltip: Reads, Updates (any change, adding or removing included), Grows and
     * Shrinks are switches, each lighting its lines in its own colour; several may be on at once. Switching one on
     * scrolls its first line into view; Escape switches them all off, as does finding another variable's uses.
     */
    const FIND_COLORS:Record<CodeUseKind,string>={read:'#6ea8e0',update:'#e0b04a',grow:'#4fb39a',shrink:'#e0705a'};
    const USE_FINDS:[CodeUseKind,string,string][]=[['read','Reads','read'],['update','Updates','update (any change, adding or removing included)'],
        ['grow','Grows','grow (add to)'],['shrink','Shrinks','shrink (remove from)']];
    function paintFind() {
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>{
            const line=Number(row.dataset.line),kinds=USE_FINDS.map(([kind])=>kind).filter(kind=>!!finding?.kinds.get(kind)?.includes(line));
            for(const [kind] of USE_FINDS)row.classList.toggle(`code-find-${kind}`,kinds.includes(kind));
            row.classList.toggle('code-found',kinds.length>0);
            // The bars take the pointer: pointing at them says what the line does to the variable.
            row.querySelector(':scope > .code-find-bars')?.remove();
            if(kinds.length){const bars=document.createElement('span');bars.className='code-find-bars';bars.style.width=`${3*kinds.length+5}px`;row.prepend(bars);}
            // One 3px bar per kind the line has, side by side in the gutter (the first shadow is drawn on top).
            if(kinds.length){
                row.style.setProperty('--find-tint',FIND_COLORS[kinds[0]!]);
                row.style.setProperty('--find-bars',kinds.map((kind,k)=>`inset ${3*(k+1)}px 0 0 ${FIND_COLORS[kind]}`).join(', '));
            }else{row.style.removeProperty('--find-tint');row.style.removeProperty('--find-bars');}
        });
        // With the code hidden under section titles, the sections holding the found lines open.
        if(selected&&settings.structureMode!=='plain')codeSections(selected).forEach(paintReveal);
    }
    function toggleFind(name:string,kind:CodeUseKind,lines:number[],notes:CodeUseNote[]) {
        if(finding?.name!==name)finding={name,kinds:new Map(),notes};
        if(finding.kinds.has(kind))finding.kinds.delete(kind);else finding.kinds.set(kind,lines);
        if(!finding.kinds.size)finding=null;
        paintFind();
        const row=finding?.kinds.has(kind)?body.querySelector<HTMLElement>(`.code-line[data-line="${lines[0]}"]`):null;
        if(row){
            const at=row.getBoundingClientRect(),viewport=body.getBoundingClientRect();
            if(at.top<viewport.top||at.bottom>viewport.bottom)body.scrollTop+=at.top-viewport.top-Math.max(0,(viewport.height-at.height)/2);
        }
    }
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&finding){finding=null;paintFind();}});
    /** What a found line does to the variable, for the kinds switched on: one sentence per mention, after its kinds' dots. */
    function findBarsHtml(line:number):string|null {
        if(!finding)return null;
        const on=USE_FINDS.filter(([kind])=>finding!.kinds.get(kind)?.includes(line));
        const notes=finding.notes.filter(note=>note.line===line&&note.kinds.some(kind=>on.some(([k])=>k===kind)));
        if(!notes.length)return null;
        const esc=(t:string)=>t.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
        const rows=notes.map(note=>{
            const dots=on.filter(([kind])=>note.kinds.includes(kind)).map(([kind,label])=>`<span class="code-find-dot" style="--find:${FIND_COLORS[kind]}" title="${label}"></span>`).join('');
            return `<div class="code-find-note">${dots}${renderMarkdown(useSentence(finding!.name,note))}</div>`;
        });
        return `<div class="code-find-head">Line ${line} · ${on.map(([,label])=>label).join(', ')} <code>${esc(finding.name)}</code></div>${rows.join('')}`;
    }
    /** The tooltip's switches for the variable `name` as seen from `line`: one per kind of use, with its count. */
    function usesMenu(name:string,line:number):CodeTooltipAsk|null {
        const uses=usesAt(codeUses,name,line);
        if(!uses)return null;
        const on=(kind:CodeUseKind)=>finding?.name===name&&finding.kinds.has(kind);
        const counts=USE_FINDS.map(([kind])=>uses[kind].length).join(',');
        return {key:`uses:${name}:${uses.from}:${counts}:${USE_FINDS.filter(([kind])=>on(kind)).map(([kind])=>kind).join(',')}`,make:()=>{
            const menu=document.createElement('div');menu.className='code-uses';
            const caption=document.createElement('span');caption.className='code-uses-caption';caption.textContent='Find';menu.append(caption);
            for(const [kind,label,verb] of USE_FINDS){
                const lines=uses[kind],button=document.createElement('button');button.type='button';button.className=`code-uses-find code-uses-${kind}`;
                button.textContent=`${label} ${lines.length}`;button.disabled=!lines.length;
                button.title=lines.length?`Light the lines that ${verb} ${name}: ${lines.join(', ')}`:`Nothing here ${verb.split(' ')[0]}s ${name}`;
                button.setAttribute('aria-pressed',String(on(kind)));
                button.addEventListener('click',()=>{
                    toggleFind(name,kind,lines,uses.notes??[]);
                    menu.querySelectorAll<HTMLButtonElement>('.code-uses-find').forEach((b,k)=>b.setAttribute('aria-pressed',String(on(USE_FINDS[k]![0]))));
                });
                menu.append(button);
            }
            return menu;
        }};
    }
    /**
     * The tooltip for what the pointer is on, innermost first: a call (what it just returned), a def's name, a
     * variable or parameter (what the scene's labels say about it: a formula, else its value), each with its
     * explanation and a ✦ to have the tutor explain it; then a documented expression, then a documented block.
     */
    function showHoverTooltip(target:HTMLElement,span:HTMLElement|null,row:HTMLElement|null) {
        const line=row?Number(row.dataset.line):0;
        lightDocBlock(null);
        const bars=target.closest<HTMLElement>('.code-find-bars'),barsHtml=bars&&finding?findBarsHtml(line):null;
        if(bars&&barsHtml){showCodeSymbolTooltip(bars,symbolTex(finding!.name,line),barsHtml);return;}
        const call=target.closest<HTMLElement>('.code-call'),key=call?.dataset.call;
        if(call){
            const name=call.textContent??'';
            const tex=key&&returns.has(key)?`${plainTex(key)}\\to ${plainTex(formatWatch(returns.get(key)))}`:null;
            const def=Number(call.dataset.def),known=functionDoc(def),entry=docFor([key],line)??known?.entry??docFor([name],line);
            const goTo=def>=1&&def!==line?{name,line:def}:null;
            showCodeSymbolTooltip(call,tex,known?.html??entryHtml(entry),askAbout(`the call \`${key??name}\` (function \`${name}\`)`,line,line,entry,goTo),key??name);return;
        }
        // A def line is its function's all along: `def`, the brackets and the colon show it as the name does. A note on
        // more lines than this one still shows from there.
        const above=settings.annotations&&selected?annotatedBlockAt(annotationsOf(selected),line):null;
        const inDef=!span&&target.closest('.code-line code')&&!target.closest('.code-doc')&&(above?.endLine??line)===line;
        const fn=target.closest<HTMLElement>('.code-fn')??(inDef?row?.querySelector<HTMLElement>('.code-fn')??null:null);
        if(fn){
            const name=fn.textContent??'',known=functionDoc(line),entry=known?.entry??docFor([name],line);
            showCodeSymbolTooltip(fn,null,known?.html??entryHtml(entry),askAbout(`the function \`${name}\``,line,line,entry),name);return;
        }
        if(span){
            const name=span.dataset.key!,entry=docFor([name,span.dataset.root],line);
            showCodeSymbolTooltip(span,symbolTex(name,line||undefined),entryHtml(entry),askAbout(`\`${name}\``,line,line,entry),name,
                usesMenu(span.dataset.root??name,line));return;
        }
        const expr=settings.annotations?target.closest<HTMLElement>('.code-doc'):null,exprEntry=expr?docEntries.get(expr):undefined;
        if(expr&&exprEntry){
            expr.classList.add('code-doc-lit');
            showCodeSymbolTooltip(expr,null,entryHtml(exprEntry),askAbout(`the expression \`${expr.textContent??''}\``,line,line,exprEntry));return;
        }
        // A block shows when the pointer is on its code, not the gutter or the blank after it.
        const block=settings.annotations&&selected&&target.closest('.code-line code')?annotatedBlockAt(annotationsOf(selected),line):null;
        if(block){
            lightDocBlock(block);
            const to=block.endLine??block.line!,first=body.querySelector<HTMLElement>(`.code-line[data-line="${block.line}"] code`),
                last=body.querySelector<HTMLElement>(`.code-line[data-line="${to}"] code`);
            // Anchored to the whole block, so the explanation never covers the lines it explains.
            const region={getBoundingClientRect:()=>{const a=first!.getBoundingClientRect(),b=last!.getBoundingClientRect();return new DOMRect(a.left,a.top,a.width,b.bottom-a.top);}};
            if(first&&last){showCodeSymbolTooltip(region,null,entryHtml(block),askAbout(`lines ${block.line}–${to}`,block.line!,to,block));return;}
        }
        showCodeSymbolTooltip(null,null);
    }
    function paintSymbolHover() {
        const keys=hoveredSymbols(),line=hoveredCodeLine();
        body.querySelectorAll<HTMLElement>('.code-sym').forEach(span=>span.classList.toggle('code-sym-hover',keys.includes(span.dataset.key!)));
        body.querySelectorAll<HTMLElement>('.code-line').forEach(row=>row.classList.toggle('code-line-ref-hover',!!selected&&line===codeLineKey(selected.id,Number(row.dataset.line))));
    }
    // Pointing at a variable lights every occurrence of it here and every row in the view that names it;
    // pointing elsewhere on a line lights the rows whose codeRef is that line.
    body.addEventListener('pointerover',event=>{
        const target=event.target as HTMLElement;
        const span=target.closest<HTMLElement>('.code-sym');
        const row=target.closest<HTMLElement>('.code-line');
        if(span)setSymbolHover([span.dataset.key!]);
        else setSymbolHover([],row&&selected?codeLineKey(selected.id,Number(row.dataset.line)):null);
        showHoverTooltip(target,span,row);
    });
    body.addEventListener('pointerleave',()=>{showCodeSymbolTooltip(null,null);lightDocBlock(null);});
    body.addEventListener('pointerleave',()=>setSymbolHover([]));
    window.addEventListener('algebench:symbolhover',paintSymbolHover);
    // A value that changed lights its variable where it is executing, after this step's line is marked.
    window.addEventListener('algebench:symbolflash',event=>{
        const keys=(event as CustomEvent<{keys:string[]}>).detail.keys;
        requestAnimationFrame(()=>{
            body.querySelectorAll<HTMLElement>('.code-line.execution-line .code-sym').forEach(span=>{
                // An exact match, or an element of the changed variable (answer[j]); not a method call (stack.pop).
                if(!keys.includes(span.dataset.key!)&&!(keys.includes(span.dataset.root!)&&span.dataset.kind==='subscript'))return;
                // A timer, not an animation, ends the flash: the light holds a moment, then fades by transition.
                span.classList.add('code-sym-flash');
                clearTimeout(Number(span.dataset.flash));
                span.dataset.flash=String(setTimeout(()=>span.classList.remove('code-sym-flash'),900));
            });
        });
    });
    // Press on a line number and drag: the lines from there to the pointer are selected, as an editor's gutter does
    // (region by region with ⌘/Ctrl held: the dragged lines join the selection; with Shift, from the anchor). A press
    // that never leaves its line stays a click (the mouseup below).
    let gutterDrag:{from:number;moved:boolean;base:[number,number][];add:boolean;shift:boolean}|null=null,skipMouseup=false;
    const lineAt=(target:EventTarget|null)=>{const row=(target as HTMLElement|null)?.closest?.('.code-line') as HTMLElement|null;return row&&body.contains(row)?Number(row.dataset.line):NaN;};
    body.addEventListener('pointerdown',event=>{
        skipMouseup=false;
        if(event.button!==0||!(event.target as HTMLElement).closest('.code-line-number'))return;
        const from=lineAt(event.target);
        if(!Number.isFinite(from))return;
        const shift=event.shiftKey&&!!anchor;
        gutterDrag={from:shift?anchor:from,moved:false,base:ranges.map(r=>[...r] as [number,number]),add:event.metaKey||event.ctrlKey,shift};
    });
    body.addEventListener('pointermove',event=>{
        if(!gutterDrag||!selected)return;
        if(!(event.buttons&1)){gutterDrag=null;return;}
        const to=lineAt(document.elementFromPoint(event.clientX,event.clientY));
        if(!Number.isFinite(to)||(!gutterDrag.moved&&!gutterDrag.shift&&to===gutterDrag.from))return;
        gutterDrag.moved=true;
        window.getSelection()?.removeAllRanges();
        const span:[number,number]=[Math.min(gutterDrag.from,to),Math.max(gutterDrag.from,to)];
        if(!gutterDrag.shift)anchor=gutterDrag.from;
        setRanges(gutterDrag.add?[...gutterDrag.base,span]:[span]);
    });
    // A drag over the code would otherwise select its text as well, and a Shift-click would extend a text selection.
    body.addEventListener('selectstart',event=>{if(gutterDrag)event.preventDefault();});
    window.addEventListener('pointerup',()=>{if(gutterDrag?.moved)skipMouseup=true;gutterDrag=null;},true);
    body.addEventListener('mouseup',event=>{
        if(skipMouseup){skipMouseup=false;return;}   // a gutter drag chose its lines already
        const add=event.metaKey||event.ctrlKey;
        const row=(event.target as HTMLElement).closest<HTMLElement>('.code-line');
        // Shift: lines, from the anchor (whatever text the click would have stretched).
        if(event.shiftKey&&anchor&&row){window.getSelection()?.removeAllRanges();clickLine(Number(row.dataset.line),{shift:true,add});return;}
        const selection=window.getSelection();
        const nodeElement=(n:Node|null)=>n instanceof Element?n:n?.parentElement;
        const a=nodeElement(selection?.anchorNode??null)?.closest<HTMLElement>('.code-line');
        const b=nodeElement(selection?.focusNode??null)?.closest<HTMLElement>('.code-line');
        if(selection&&!selection.isCollapsed&&a&&b&&body.contains(a)&&body.contains(b)){
            const x=Number(a.dataset.line),y=Number(b.dataset.line),lo=Math.min(x,y),hi=Math.max(x,y);
            if(add){anchor=lo;setRanges([...ranges,[lo,hi]]);return;}   // ⌘/Ctrl: one more region
            choose(lo,hi,selection.toString());return;
        }
        if(!row)return;
        clickLine(Number(row.dataset.line),{shift:false,add});
    });
    // Escape with the code in focus clears the selection.
    body.addEventListener('keydown',event=>{if(event.key==='Escape'&&first){event.stopPropagation();unchoose();}});
    function build(node: FileTree,parent: HTMLElement) {
        for(const [name,folder] of [...node.folders].sort(([a],[b])=>a.localeCompare(b))){const details=document.createElement('details');details.open=true;const summary=document.createElement('summary');summary.textContent=name;details.append(summary);build(folder,details);parent.append(details);}
        for(const file of node.files){const button=document.createElement('button');button.type='button';button.textContent=file.path.split('/').pop()??file.path;button.dataset.file=file.id;button.title=generated.isGenerated(file)?`${file.path} · generated`:file.path;button.onclick=()=>{picked=file;pseudoOn=isPseudoPath(file.path)&&!!pseudoPair(file,files);cameFrom=undefined;open(file);};parent.append(button);}
    }
    function refresh() {
        if(lesson!==state.lessonSpec){
            lesson=state.lessonSpec;const own=(lesson as LessonFormat|null)?.codeFiles??[];readProofs();files=withPairedVisuals([...own,...generatedFor(own)]);emptyFor=undefined;restored=restoreGenerated(own);pseudoOn=false;cameFrom=undefined;tree.replaceChildren();body.replaceChildren();structPane.replaceChildren();actions.hidden=targets.hidden=true;
            selected=followed=picked=undefined;boundScene=-1;active=null;compiled.clear();setCodeFocus(null);build(fileTree(files),tree);
            // A lesson without code still repaints the open tab, so nothing of the lesson before stays on it.
            if(files[0])open(files[0]);else{titleText.textContent='This lesson has no code files.';paintTop();}
            loadWatches();
        }
        refreshBinding(true);
        // The step's own illustration follows the step, though the open file stays; so does what there is to animate.
        if(topView==='structure'||topView==='animation')paintTop();
        // Scene and step changes add or remove sliders, so the selected line's actions must be re-evaluated.
        renderLineActions();
        syncWatchLabels();
    }
    window.addEventListener('algebench:opencode', event => {
        // select: false only reveals the line. Caption links point at the line that is executing now, which
        // is already highlighted; selecting it too would leave a stale selection behind as playback moves on.
        // from: where on screen the line was asked for; a link is drawn from there to the line, to lead the eye to it.
        const target = (event as CustomEvent<{fileId: string; line: number; select?: boolean; from?: Point}>).detail;
        refresh();
        const file = files.find(file => file.id === target?.fileId);
        if (!file || !Number.isInteger(target.line) || target.line < 1 || target.line > file.source.split('\n').length) return;
        window.dispatchEvent(new CustomEvent('algebench:playbackpause'));
        const tab = document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="code"]'), shown = !!tab?.classList.contains('active') && !!body.offsetParent;
        tab?.click();
        open(file);
        if (target.select !== false) choose(target.line, target.line, file.source.split('\n')[target.line - 1]!); // bounds checked above
        const row = body.querySelector<HTMLElement>(`[data-line="${target.line}"]`);
        if (row) {
            const rect = row.getBoundingClientRect(), viewport = body.getBoundingClientRect();
            body.scrollTop += rect.top - viewport.top - Math.max(0, (viewport.height - rect.height) / 2);
            // Focus follows a selection; a revealed (unselected) line keeps no focus ring behind.
            if (target.select !== false) row.querySelector<HTMLButtonElement>('button')?.focus({preventScroll: true});
            // Once the panel has settled where it is (it may just have been switched to), the link to the line.
            const from = target.from;
            if (from) window.setTimeout(() => requestAnimationFrame(() => { if (row.isConnected) showLocateLink(from, row, body); }), shown ? 0 : 260);
        }
    });
    window.addEventListener('algebench:navchange',refresh);
    // A step's removed labels fade out before they hide: until then their values would still show inline.
    window.addEventListener('algebench:labelshidden',scheduleInline);
    window.addEventListener('algebench:practiceopen',()=>{
        if(selected&&settings.structureMode!=='plain')codeSections(selected).forEach(paintReveal);
        syncVeil();
    });
    window.addEventListener('algebench:sliderchange',()=>refreshBinding());
    // The tutor's view of the code: the file and lines executing now, their section, and the function holding them.
    // Worked out afresh from the scene's codeRef (or the open file's activeLineExpr), so it is right whether or not
    // the Code tab is showing.
    /** The file executing now and its executing lines, from the scene's codeRef, else the open file's activeLineExpr. */
    function executing():{file:CodeFile;lines:Set<number>}|null {
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        const ref=scene?.steps?.[state.currentStepIndex]?.codeRef??scene?.codeRef;
        let file:CodeFile|undefined,lines=new Set<number>();
        if(ref){const target=resolveCodeRef(files,ref,evaluate);if(target){file=target.file;lines=new Set([target.line]);}}
        else if(active&&selected){file=selected;try{lines=activeCodeLines(evalExpr(active,0));}catch{/* nothing executing */}}
        return file&&lines.size?{file,lines}:null;
    }
    // The file running now; with nothing running, the file open in the panel (an index scene, a file opened to read),
    // so a walk-through can still point at what the reader is looking at.
    presenterCode=()=>{
        const told=proofTextNow();
        if(told)return {path:told.path,lines:told.source.split('\n'),running:[]};
        const now=executing();
        // Its pseudocode on screen (mapped by section): the walk-through points at the pseudocode, which runs no line.
        if(now&&mirror&&selected&&now.file===mirror.code)return {path:selected.path,lines:selected.source.split('\n'),running:[]};
        if(now)return {path:now.file.path,lines:now.file.source.split('\n'),running:[...now.lines].sort((a,b)=>a-b)};
        return selected&&shownPath()?{path:selected.path,lines:selected.source.split('\n'),running:[]}:null;
    };
    shownPath=()=>selected&&body.offsetParent&&document.getElementById('scene-dock-panel')?.classList.contains('open')?selected.path:'';
    // The walk-through's file (the one executing when it was asked for: the run may move on, to a line of another
    // file, while it plays), opened again if the reader went to another.
    // An animation following this code: the lines its step does, marked until the next step (or its end).
    let marked:{path:string;from:number;to:number}|null=null;
    animationMark=lines=>{
        marked=lines;
        body.querySelectorAll('.code-anim-line').forEach(el=>el.classList.remove('code-anim-line'));
        if(!lines||selected?.path!==lines.path)return;
        for(let n=lines.from;n<=lines.to;n++)body.querySelector(`.code-line[data-line="${n}"]`)?.classList.add('code-anim-line');
    };
    // The code drawn again (scrolling the run, another mode): the mark is put back.
    new MutationObserver(()=>{if(marked&&!body.querySelector('.code-anim-line'))animationMark(marked);}).observe(body,{childList:true});
    revealLines=async(path,from,to)=>{
        const file=files.find(f=>f.path===path);
        const dock=document.getElementById('scene-dock'),panel=document.getElementById('scene-dock-panel');
        if(!file||!dock?.classList.contains('visible')||!panel)return false;
        const settle=(ms:number)=>new Promise<void>(res=>window.setTimeout(res,ms));
        let waited=false;
        if(!panel.classList.contains('open')){document.getElementById('scene-dock-toggle')?.click();waited=true;}
        const tab=document.querySelector<HTMLButtonElement>('.dock-tab[data-dock-tab="code"]');
        if(tab&&!tab.classList.contains('active')){tab.click();waited=true;}
        if(selected!==file){open(file);refreshBinding(true);waited=true;}
        // A section the lines are in, hidden behind its title, is shown (and stays shown, as if the reader opened it).
        for(const section of codeSections(file))if(section.from<=to&&section.to>=from&&!isOpen(section)){revealed.add(revealKey(section));paintReveal(section);waited=true;}
        if(waited)await settle(320);
        const rows=[from,to].map(line=>body.querySelector<HTMLElement>(`.code-line[data-line="${line}"]`));
        if(!rows[0]||!rows[1]||!rows[0].offsetHeight)return false;
        const top=rows[0].getBoundingClientRect().top,bottom=rows[1].getBoundingClientRect().bottom,box=body.getBoundingClientRect();
        if(top<box.top+8||bottom>box.bottom-8){
            // Not all in view: to the middle, or its first line near the top when it is taller than the panel.
            const span=bottom-top;
            body.scrollTo({top:body.scrollTop+top-box.top-Math.max(24,(box.height-span)/2),behavior:'smooth'});
            await settle(450);
        }
        return true;
    };
    window.algebenchGetActiveCode=()=>{
        const told=proofTextNow();
        if(told){
            const at=proofStep?.id===told.proof?codeSections(told).find(s=>s.id===proofStep!.section):undefined;
            return {path:told.path,lines:[],...(at?{section:{title:at.title,from:at.from,to:at.to}}:{}),
                scope:{from:1,to:told.source.split('\n').length,source:told.source},proofText:{title:proofs.get(told.proof!)?.proof.title??told.proof!}};
        }
        const now=executing();
        if(!now)return null;
        // Its pseudocode on screen, mapped by section: the active code is the pseudocode's region, with the section the
        // running code maps to; the traced line is named only as what it stands for (no ▶: the pseudocode has no trace).
        if(mirror?.scope&&selected&&now.file===mirror.code){
            const source=selected.source.split('\n'),{from,to}=mirror.scope,at=[...now.lines].sort((a,b)=>a-b)[0]!;
            const section=codeSections(selected).find(s=>mirror!.executing.has(s.id));
            return {path:selected.path,lines:[],
                ...(section?{section:{title:section.title,from:section.from,to:section.to,...(section.hint?{hint:section.hint}:{})}}:{}),
                scope:{from,to,source:source.slice(from-1,to).join('\n')},
                pseudocodeOf:{path:now.file.path,line:at,text:now.file.source.split('\n')[at-1]??''}};
        }
        const {file,lines}=now;
        const source=file.source.split('\n'),at=[...lines].sort((a,b)=>a-b);
        const section=sectionAt(codeSections(file),at[0]!);
        const scope=inlineScope(file.source,lines)??(section?{from:section.from,to:section.to}:{from:Math.max(1,at[0]!-8),to:Math.min(source.length,at[0]!+8)});
        return {path:file.path,lines:at.map(line=>({line,text:source[line-1]??''})),
            ...(section?{section:{title:section.title,from:section.from,to:section.to,...(section.hint?{hint:section.hint}:{})}}:{}),
            scope:{from:scope.from,to:scope.to,source:source.slice(scope.from-1,scope.to).join('\n')}};
    };
    paintBlur();
    refresh();
}
