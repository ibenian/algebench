/**
 * An emoji picker, as chat apps have one: a button showing the emoji, opening a panel with a search box, category
 * tabs and a grid. Curated for what a participant can wear (faces, people and roles, animals and creatures, nature,
 * things of study and play, symbols), not the whole Unicode set: every emoji here says something about a persona.
 */

/** A category: its tab icon, its name, and its emoji, each with the words it is found by. */
interface Category { icon: string; name: string; emoji: [string, string][] }

const CATEGORIES: Category[] = [
    {icon: '😀', name: 'Faces', emoji: [
        ['😀', 'smile happy grin'], ['😄', 'laugh happy joy'], ['😊', 'blush friendly kind'], ['🙂', 'slight smile calm'],
        ['😎', 'cool sunglasses confident'], ['🤓', 'nerd geek glasses smart'], ['🧐', 'monocle inspect critic careful'],
        ['🤔', 'thinking ponder curious'], ['🤨', 'skeptical raised eyebrow doubt'], ['😏', 'smirk sly smug'],
        ['😇', 'angel halo innocent good'], ['😈', 'devil mischief advocate evil'], ['🤠', 'cowboy wild west'],
        ['🥸', 'disguise incognito spy'], ['😤', 'grumpy huff annoyed angry'], ['😠', 'angry mad cross'],
        ['😴', 'sleepy tired bored'], ['🥱', 'yawn bored tired'], ['🥳', 'party celebrate fun'], ['🤯', 'mind blown shocked wow'],
        ['😬', 'grimace awkward nervous'], ['🙃', 'upside down silly ironic'], ['🫠', 'melting overwhelmed'],
        ['🤫', 'shush quiet secret'], ['🤭', 'giggle oops shy'], ['😱', 'scream shocked fear'], ['🥺', 'pleading puppy eyes'],
        ['😌', 'relieved calm zen'], ['🤗', 'hug warm welcoming'], ['🫡', 'salute respect duty'], ['🤐', 'zipper mouth silent'],
        ['😶‍🌫️', 'foggy confused lost'], ['🤖', 'robot machine ai bot'], ['👽', 'alien outsider space'], ['👻', 'ghost spooky'],
        ['💀', 'skull dead dark'], ['🤡', 'clown joker funny'], ['👾', 'space invader game retro'],
    ]},
    {icon: '🧑‍🏫', name: 'People', emoji: [
        ['🧑‍🏫', 'teacher professor tutor'], ['🧑‍🎓', 'student graduate learner'], ['🧑‍🔬', 'scientist researcher lab'],
        ['🧑‍💻', 'coder programmer developer engineer'], ['🧑‍⚕️', 'doctor health medic'], ['🧑‍⚖️', 'judge law fair'],
        ['🧑‍🚀', 'astronaut space explorer'], ['🧑‍🍳', 'cook chef'], ['🧑‍🎨', 'artist painter creative'],
        ['🧑‍🔧', 'mechanic fixer handy'], ['🧑‍🏭', 'factory worker builder'], ['🧑‍💼', 'business manager office'],
        ['🧑‍🌾', 'farmer grower'], ['🧑‍✈️', 'pilot captain'], ['🧑‍🚒', 'firefighter rescue'], ['👷', 'construction builder engineer'],
        ['🕵️', 'detective investigator spy'], ['💂', 'guard soldier'], ['🥷', 'ninja stealth'], ['🧙', 'wizard mage wise'],
        ['🧝', 'elf fantasy'], ['🧛', 'vampire night'], ['🧞', 'genie wish magic'], ['🧜', 'merperson sea'],
        ['🧚', 'fairy magic'], ['🦸', 'hero superhero'], ['🦹', 'villain supervillain'], ['🧟', 'zombie'],
        ['👵', 'grandma grandmother old wise'], ['👴', 'grandpa grandfather old wise'], ['👶', 'baby beginner newbie'],
        ['🧒', 'child kid young'], ['🧑', 'person adult'], ['👩', 'woman'], ['👨', 'man'], ['🧔', 'beard man'],
        ['🤴', 'prince royal'], ['👸', 'princess royal'], ['🎅', 'santa'], ['🗣️', 'speaking talker voice'],
        ['🙋', 'raising hand question ask'], ['🤷', 'shrug unsure dunno'], ['🤦', 'facepalm'], ['💁', 'tipping hand info'],
        ['🙆', 'ok gesture'], ['🧏', 'deaf listen'], ['🧘', 'meditate calm zen yoga'], ['🏃', 'runner fast'],
    ]},
    {icon: '🦉', name: 'Animals', emoji: [
        ['🦉', 'owl wise night'], ['🦊', 'fox clever sly'], ['🐢', 'turtle slow steady'], ['🐱', 'cat curious'],
        ['🐶', 'dog loyal friend'], ['🐼', 'panda'], ['🐻', 'bear'], ['🐨', 'koala'], ['🦁', 'lion brave king'],
        ['🐯', 'tiger fierce'], ['🐺', 'wolf lone'], ['🦅', 'eagle sharp vision'], ['🐧', 'penguin'], ['🐸', 'frog'],
        ['🐙', 'octopus many arms'], ['🦑', 'squid'], ['🦄', 'unicorn magic rare'], ['🐉', 'dragon fierce'], ['🦖', 'dinosaur t-rex old'],
        ['🐝', 'bee busy worker'], ['🐜', 'ant worker small'], ['🦋', 'butterfly change'], ['🐌', 'snail slow'], ['🦔', 'hedgehog'],
        ['🐒', 'monkey playful'], ['🦜', 'parrot repeat talk'], ['🐬', 'dolphin smart'], ['🦈', 'shark'], ['🐘', 'elephant memory'],
        ['🦥', 'sloth lazy slow'], ['🐿️', 'squirrel'], ['🦦', 'otter'], ['🐇', 'rabbit fast'], ['🦝', 'raccoon'],
        ['🐍', 'snake python'], ['🦀', 'crab rust'], ['🐳', 'whale big'], ['🐞', 'ladybug bug'], ['🐛', 'bug caterpillar'],
    ]},
    {icon: '🌱', name: 'Nature', emoji: [
        ['🌱', 'sprout seedling grow beginner'], ['🌳', 'tree'], ['🌲', 'evergreen tree'], ['🌵', 'cactus prickly'],
        ['🍄', 'mushroom'], ['🌸', 'blossom flower'], ['🌻', 'sunflower'], ['🍀', 'clover luck'], ['🍁', 'maple leaf autumn'],
        ['🔥', 'fire hot energy'], ['💧', 'drop water'], ['⚡', 'lightning fast electric'], ['🌊', 'wave sea'],
        ['❄️', 'snow cold cool'], ['☀️', 'sun bright'], ['🌙', 'moon night'], ['⭐', 'star'], ['🌟', 'glowing star shine'],
        ['🌈', 'rainbow'], ['🪐', 'planet saturn space'], ['☄️', 'comet'], ['🌍', 'earth world globe'], ['🌋', 'volcano'],
        ['⛰️', 'mountain'], ['🏝️', 'island'], ['🌪️', 'tornado chaos'],
    ]},
    {icon: '💡', name: 'Things', emoji: [
        ['💡', 'idea bulb insight'], ['📚', 'books study library'], ['📖', 'book read'], ['📝', 'note memo write'],
        ['✏️', 'pencil write'], ['🖋️', 'pen write'], ['📐', 'triangle ruler geometry'], ['📏', 'ruler measure'],
        ['🧮', 'abacus count math'], ['🔬', 'microscope science'], ['🔭', 'telescope astronomy'], ['🧪', 'test tube experiment'],
        ['⚗️', 'alembic chemistry'], ['🧬', 'dna biology'], ['🧲', 'magnet physics'], ['⚙️', 'gear engine settings'],
        ['🔧', 'wrench fix'], ['🔨', 'hammer build'], ['🛠️', 'tools build'], ['🔍', 'magnifier search inspect'],
        ['🗝️', 'key old secret'], ['🔒', 'lock secure'], ['🧭', 'compass explore direction'], ['⏳', 'hourglass time'],
        ['⏱️', 'stopwatch time fast'], ['🎩', 'top hat magic gentleman'], ['👓', 'glasses read'], ['🎓', 'graduation cap academic'],
        ['🎤', 'microphone interview speaker'], ['🎧', 'headphones listen'], ['📣', 'megaphone loud announce'], ['🔔', 'bell'],
        ['🎲', 'dice chance random probability'], ['♟️', 'chess strategy'], ['🧩', 'puzzle problem'], ['🎯', 'target goal'],
        ['🏆', 'trophy winner'], ['🚀', 'rocket launch fast'], ['🛸', 'ufo'], ['💻', 'laptop computer code'], ['🖥️', 'desktop computer'],
        ['⌨️', 'keyboard type'], ['📊', 'bar chart data'], ['📈', 'chart up growth'], ['🗺️', 'map'], ['📜', 'scroll history'],
        ['🪄', 'magic wand'], ['🔮', 'crystal ball predict'], ['🎭', 'theater drama'], ['🎨', 'palette art'], ['🎸', 'guitar music'],
        ['☕', 'coffee'], ['🍵', 'tea'], ['🍕', 'pizza'], ['🍪', 'cookie'], ['🍎', 'apple teacher'],
    ]},
    {icon: '✨', name: 'Symbols', emoji: [
        ['✨', 'sparkles magic new'], ['💬', 'speech bubble chat'], ['💭', 'thought bubble think'], ['❓', 'question'],
        ['❗', 'exclamation'], ['⁉️', 'interrobang'], ['✅', 'check correct'], ['❌', 'cross wrong'], ['⚠️', 'warning caution'],
        ['🚩', 'red flag'], ['💯', 'hundred perfect'], ['♾️', 'infinity'], ['➕', 'plus add'], ['➗', 'divide'], ['✖️', 'multiply'],
        ['🔢', 'numbers'], ['🧠', 'brain smart mind'], ['👀', 'eyes look watch'], ['💪', 'strong muscle'], ['👍', 'thumbs up'],
        ['👎', 'thumbs down'], ['👏', 'clap applause'], ['🤝', 'handshake deal partner'], ['✌️', 'peace victory'], ['☝️', 'point up one'],
        ['❤️', 'heart love red'], ['🧡', 'orange heart'], ['💛', 'yellow heart'], ['💚', 'green heart'], ['💙', 'blue heart'],
        ['💜', 'purple heart'], ['🖤', 'black heart'], ['🎶', 'music notes'], ['🌀', 'cyclone spiral'], ['☯️', 'yin yang balance'],
    ]},
];

/** Every emoji whose words (or category) match `query`, in category order; all of them for an empty query. */
export function searchEmoji(query: string): string[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const out: string[] = [];
    for (const c of CATEGORIES) for (const [e, keys] of c.emoji) {
        const hay = `${keys} ${c.name.toLowerCase()}`;
        if (words.every(w => hay.split(' ').some(k => k.startsWith(w)))) out.push(e);
    }
    return out;
}

/** The categories' names and their emoji, for tests and listings. */
export const emojiCategories = (): {name: string; emoji: string[]}[] => CATEGORIES.map(c => ({name: c.name, emoji: c.emoji.map(([e]) => e)}));

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
};

/** A picker: a button showing `value` that opens the panel below it; picking an emoji calls `onPick` and closes it. */
export function emojiPicker(value: string, onPick: (emoji: string) => void): {el: HTMLElement; set: (emoji: string) => void; close: () => void} {
    const root = el('div', 'emoji-picker');
    const btn = el('button', 'emoji-picker-btn', value);btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');btn.setAttribute('aria-expanded', 'false');btn.title = 'Pick an emoji';
    const panel = el('div', 'emoji-panel');panel.hidden = true;panel.setAttribute('role', 'dialog');panel.setAttribute('aria-label', 'Emoji');
    const search = el('input', 'emoji-search');search.type = 'search';search.placeholder = 'Search emoji';search.maxLength = 32;search.autocomplete = 'off';
    const tabs = el('div', 'emoji-tabs');tabs.setAttribute('role', 'tablist');
    const grid = el('div', 'emoji-grid');
    panel.append(search, tabs, grid);
    root.append(btn, panel);

    let current = value;
    const set = (e: string) => { current = e;btn.textContent = e; };
    const cell = (e: string) => {
        const b = el('button', 'emoji-cell', e);b.type = 'button';
        b.classList.toggle('on', e === current);
        b.addEventListener('click', () => { set(e);onPick(e);close(); });
        return b;
    };
    /** The grid: every category under its heading, or the matches of a search. */
    const paint = () => {
        const q = search.value.trim();
        if (q) {
            const found = searchEmoji(q);
            grid.replaceChildren(...(found.length ? found.map(cell) : [el('div', 'emoji-none', 'No emoji found')]));
            return;
        }
        grid.replaceChildren(...CATEGORIES.flatMap(c => {
            const h = el('div', 'emoji-heading', c.name);h.dataset.category = c.name;
            return [h, ...c.emoji.map(([e]) => cell(e))];
        }));
    };
    for (const c of CATEGORIES) {
        const t = el('button', 'emoji-tab', c.icon);t.type = 'button';t.title = c.name;t.setAttribute('role', 'tab');
        t.addEventListener('click', () => {
            if (search.value) { search.value = '';paint(); }
            grid.querySelector<HTMLElement>(`[data-category="${c.name}"]`)?.scrollIntoView({block: 'start'});
        });
        tabs.append(t);
    }
    search.addEventListener('input', paint);
    search.addEventListener('keydown', e => {
        // Enter picks the first match; Escape closes the panel (not the popup around it).
        if (e.key === 'Enter') { e.preventDefault();grid.querySelector<HTMLButtonElement>('.emoji-cell')?.click(); }
        if (e.key === 'Escape') { e.stopPropagation();close();btn.focus(); }
    });
    /** Under the button, kept inside the window: shifted left at the right edge, above the button when there is no
     *  room below. Fixed to the window, so no container clips it. */
    const place = () => {
        const r = btn.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight, gap = 4, edge = 8;
        const left = Math.max(edge, Math.min(r.left, innerWidth - w - edge));
        const below = r.bottom + gap, above = r.top - gap - h;
        const top = below + h <= innerHeight - edge || above < edge ? Math.min(below, Math.max(edge, innerHeight - h - edge)) : above;
        panel.style.left = `${Math.round(left)}px`;panel.style.top = `${Math.round(top)}px`;
    };
    const open = () => { search.value = '';paint();panel.hidden = false;place();btn.setAttribute('aria-expanded', 'true');search.focus(); };
    window.addEventListener('resize', () => { if (!panel.hidden) place(); });
    function close() { panel.hidden = true;btn.setAttribute('aria-expanded', 'false'); }
    btn.addEventListener('click', () => { if (panel.hidden) open();else close(); });
    document.addEventListener('pointerdown', e => { if (!panel.hidden && !root.contains(e.target as Node)) close(); }, true);
    return {el: root, set, close};
}
