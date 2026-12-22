/** Generic discrete state playback. It writes a slider; views bind to its data. */
import { state } from '/state.js';
import { setSliderValue } from '/sliders.js';
import { updateStepCaption } from '/overlay.js';
import { createNarrator } from '/state-narrator.js';
import { DESCRIBE_PROBLEM, describeProblem, sceneHasCode } from '/describe-problem.js';
import { presenterOn, presentQuestion, stopNarrating } from '/presenter.js';
import { threadPlayback } from '/thread-playback.js';
import { offerPresentationChips } from '/presentation-chips.js';
import { focusCameraEnabled, setFocusCamera } from '/focus-camera.js';
import type { Scene, StepPlayback } from '/types/lesson.js';

/** The presenter's brief for narrating one state of a run. */
const NARRATE_PRESENTING='Narrate the execution state on screen now, in one or two short beats: point at what changes at '
    +'this state and say it with the values shown, and write on the scratchpad what makes it visible (a value in binary, '
    +'the arithmetic, the condition checked). Stay at this state; say only what is new here; no question.';

/** The player shows the slider's own value over its maximum ("0 / 36"), so the counter
 *  agrees with captions and views that read the slider (Tick 0 is "0 / 36", not "1 / 37"). */
export function playbackPosition(value: number, min: number, max: number) {
    const current=Math.max(min,Math.min(max,Math.round(value)));
    return {current,total:max-min+1,display:`${current} / ${max}`};
}

export function setupStepPlayer(): void {
    const wrapper=document.getElementById('mathbox-wrapper');
    if(!wrapper)return;
    const host=wrapper;
    const bar=document.createElement('div');bar.id='state-player';bar.hidden=true;
    bar.setAttribute('role','group');bar.setAttribute('aria-label','Execution state player');
    const previous=document.createElement('button'),play=document.createElement('button'),next=document.createElement('button');
    // Vector icons keep transport controls consistent across fonts and zoom levels.
    const icon=(path:string)=>`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" style="display:block;margin:auto"><path d="${path}"/></svg>`;
    const playIcon=icon('M7 4v16l13-8z');
    const pauseIcon=icon('M6 4h4v16H6z M14 4h4v16h-4z');
    previous.innerHTML=icon('M17 4v16L4 12z');next.innerHTML=playIcon;
    previous.setAttribute('aria-label','Previous execution state');next.setAttribute('aria-label','Next execution state');
    // Player buttons show a styled tip above them (data-tip), quicker and more visible than a native title.
    previous.dataset.tip='Previous state';next.dataset.tip='Next state';
    for(const button of [previous,play,next])button.type='button';
    const track=document.createElement('input');track.type='range';track.step='1';track.setAttribute('aria-label','Execution state');track.title='Drag to move through the states';
    const counter=document.createElement('output');counter.setAttribute('aria-label','Execution position');counter.title='Current state / last state';
    // Optional speed selector: multiplies the authored interval; the choice persists across scenes.
    const speed=document.createElement('select');speed.className='state-player-speed';speed.setAttribute('aria-label','Playback speed');speed.title='Playback speed';
    for(const factor of [0.25,0.5,1,2,4]){const option=document.createElement('option');option.value=String(factor);option.textContent=factor+'×';speed.append(option);}
    speed.value='1';speed.hidden=true;
    // Camera focus mode: the camera follows what each step changes (focus-camera.ts).
    const focus=document.createElement('button');focus.type='button';focus.className='state-player-focus';
    focus.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false" style="display:block;margin:auto"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`;
    const showFocus=()=>{const on=focusCameraEnabled();focus.setAttribute('aria-pressed',String(on));
        focus.setAttribute('aria-label',on?'Stop following changes with the camera':'Follow changes with the camera');
        focus.dataset.tip=on?'Following changes · click or move the view to stop':'Follow changes: zoom the camera to what each state changes';};
    focus.onclick=()=>setFocusCamera(!focusCameraEnabled());
    window.addEventListener('algebench:focuscamera',showFocus);showFocus();
    // Narration: the tutor explains each state in one short sentence as the learner moves (state-narrator.ts).
    const narrate=document.createElement('button');narrate.type='button';narrate.className='state-player-narrate';
    narrate.innerHTML=icon('M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z');
    const paintNarrate=()=>{
        narrate.setAttribute('aria-pressed',String(narrator.on));
        narrate.setAttribute('aria-label',narrator.on?'Stop narrating each state':'Narrate each state');
        narrate.dataset.tip=narrator.on?'Narrating each state · click to stop':'Narrate each state: the tutor explains it in one sentence as you move';
    };
    bar.append(previous,play,next,track,counter,speed,focus,narrate);host.append(bar);
    // A run of several threads: who steps at each frame, under the track, and who owns the frame shown.
    const threads=threadPlayback(track,counter);
    // Reserve the actual player height for legends, including responsive wrapping.
    // ResizeObserver runs on geometry changes, not on animation frames.
    const resizeObserver=new ResizeObserver(()=>{
        host.style.setProperty('--state-player-h',`${bar.offsetHeight}px`);
    });
    resizeObserver.observe(bar);
    let timer:ReturnType<typeof setTimeout>|null=null;
    let config:StepPlayback|undefined;
    const slider=()=>config?state.sceneSliders[config.slider]:undefined;
    const narrator=createNarrator(()=>{
        const s=slider();
        return s&&!bar.hidden?`${state.currentSceneIndex}/${state.currentStepIndex}:${playbackPosition(s.value,s.min,s.max).current}`:null;
    },()=>{
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        const step=scene?.steps?.[state.currentStepIndex];
        const s=slider();
        return `scene "${scene?.title??''}"${step?.title?`, step "${step.title}"`:''}${s?`, execution state ${playbackPosition(s.value,s.min,s.max).display}`:''}`;
    },()=>{
        // Narration turned on at a code scene's first state opens with the question: the problem is described there.
        // With the presenter on, it is a narrating walk-through like every state's: it stays at the state and does
        // not pause playback (a plain chat turn might answer with a walk-through of its own, which does).
        const s=slider(),first=opening;opening=false;
        if(first&&s&&s.value<=s.min&&sceneHasCode())
            return presenterOn()?()=>presentQuestion(DESCRIBE_PROBLEM.prompt,{narrating:true}).then(said=>{offerPresentationChips('',said??'');return true;}):describeProblem;
        // With the presenter on, each state is a short walk-through: pointed at, and written on the scratchpad. Each
        // one offers its Quick check (replacing the last state's).
        return presenterOn()?()=>presentQuestion(NARRATE_PRESENTING,{joinHistory:false,narrating:true}).then(said=>{offerPresentationChips('',said??'');return true;}):null;
    });
    // opening: the next narration is the first since narration was turned on.
    let opening=false;
    narrate.onclick=()=>{opening=!narrator.on;narrator.set(!narrator.on);paintNarrate();watchNarration();};
    // While narrating, the button shows what playback waits on: the tutor thinking (its reply not yet in and
    // spoken) or speaking (style.css). Checked every WAIT_MS while narration is on.
    let watching:ReturnType<typeof setInterval>|null=null;
    function watchNarration(){
        const paint=()=>{
            const mode=!narrator.on?'':window.algebenchTTSActive?.()?'speaking':narrator.busy?'thinking':'';
            if((narrate.dataset.ai??'')!==mode){if(mode)narrate.dataset.ai=mode;else delete narrate.dataset.ai;}
            if(!narrator.on&&watching!==null){clearInterval(watching);watching=null;}
        };
        if(narrator.on&&watching===null)watching=setInterval(paint,WAIT_MS);
        paint();
    }
    // Narration speaks for itself: the Chat tab's welcome stays quiet while it is on.
    window.algebenchNarrating=()=>narrator.on;
    paintNarrate();
    const interval=()=>(config?.intervalMs??900)/Number(speed.value||1);
    function pause(){if(timer!==null)clearTimeout(timer);timer=null;play.innerHTML=playIcon;play.setAttribute('aria-label','Play execution');play.dataset.tip='Play';}
    function render(){
        const scene=state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined;
        if(scene?.steps?.[state.currentStepIndex]?.descriptionExpr)updateStepCaption(scene,state.currentStepIndex,true);
        const s=slider();
        if(!s||s.kind==='tensor'||!Number.isInteger(s.min)||!Number.isInteger(s.max)){pause();bar.hidden=true;host.classList.remove('has-state-player');return;}
        bar.hidden=false;
        host.classList.add('has-state-player');
        const p=playbackPosition(s.value,s.min,s.max);
        track.min=String(s.min);track.max=String(s.max);track.value=String(p.current);
        track.setAttribute('aria-valuetext',`${p.current} of ${s.max}`);
        counter.textContent=p.display;
        threads.update(p.current,s.min,s.max,config?.slider);
        previous.disabled=p.current<=s.min;next.disabled=p.current>=s.max;
        play.disabled=p.total<=1;
        if(p.current>=s.max)pause();
        const at=`${state.currentSceneIndex}/${state.currentStepIndex}:${p.current}`;
        if(renderedAt&&at!==renderedAt)stopNarrating();
        renderedAt=at;
        narrator.stateChanged();
    }
    // A walk-through of the state on screen ends when the learner moves the run (playback waits for it instead).
    let renderedAt='';
    function move(value:number){if(config)setSliderValue(config.slider,value);render();}
    previous.onclick=()=>{pause();const s=slider();if(s)move(s.value-1);};
    next.onclick=()=>{pause();const s=slider();if(s)move(s.value+1);};
    track.oninput=()=>{pause();move(Number(track.value));};
    // While narrating, play waits for the tutor: after the usual interval, a state is held until its narration
    // has been answered and spoken (rechecked every WAIT_MS), and the next move follows as soon as it has.
    const narrationPending=()=>narrator.on&&(narrator.busy||!!window.algebenchTTSActive?.());
    const WAIT_MS=150;
    function advance(){
        timer=null;
        if(narrationPending()){timer=setTimeout(advance,WAIT_MS);return;}
        const current=slider();
        if(!current){pause();return;}
        move(current.value+1);
        if(play.getAttribute('aria-label')==='Pause execution'&&slider()&&slider()!.value<slider()!.max)timer=setTimeout(advance,interval());
    }
    function start(){
        play.innerHTML=pauseIcon;play.setAttribute('aria-label','Pause execution');play.dataset.tip='Pause';
        timer=setTimeout(advance,interval());
    }
    play.onclick=()=>{
        // Pause means now: the tutor stops speaking, and what it was fetching or presenting for this state is dropped.
        if(timer!==null){pause();narrator.hold();stopNarrating();return;}
        const s=slider();if(!s)return;
        if(s.value>=s.max)move(s.min);
        // Playing again narrates the state on screen afresh, then goes on as usual.
        narrator.resume();
        start();
    };
    speed.onchange=()=>{if(timer!==null){clearTimeout(timer);timer=null;start();}};
    // A navigation event that lands where we already are (a re-render, the tutor naming the current step) must not
    // stop playback; only a real scene or step change does.
    let shownAt='';
    function refresh(){
        const at=`${state.currentSceneIndex}/${state.currentStepIndex}`;
        if(at!==shownAt||timer===null)pause();
        // Narration belongs to the scene it was turned on in: a new scene starts quiet, not narrating on its own.
        if(shownAt&&at.split('/')[0]!==shownAt.split('/')[0]&&narrator.on){narrator.set(false);paintNarrate();watchNarration();}
        shownAt=at;
        config=(state.lessonSpec?.scenes?.[state.currentSceneIndex] as Scene|undefined)?.stepPlayback;
        speed.hidden=!config?.speedControl;
        render();
        // The bound parameter remains in state for expressions and deeplinks;
        // only its redundant ordinary slider row is hidden.
        document.querySelectorAll<HTMLInputElement>('.slider-range').forEach(input=>{
            const row=input.closest<HTMLElement>('.slider-row');if(row)row.hidden=input.dataset.sliderId===config?.slider;
        });
    }
    window.addEventListener('algebench:playbackpause',pause);
    // A conversation the reader now drives (interview, quiz): narration would answer each new state over it.
    window.addEventListener('algebench:narrationoff',()=>{if(narrator.on){narrator.set(false);paintNarrate();watchNarration();}});
    window.addEventListener('algebench:navchange',refresh);
    window.addEventListener('algebench:sliderchange',render);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
    pause();refresh();
}
