/**
 * "Say hi to Deniz": the live model says it passes a mere greeting on, and never calls the tool (0 of 9 tries on
 * 2026-12-23, whatever its instruction said; a question to the same person went every time). So the page reads that one
 * request in the learner's words and sends it itself. Turkish and English; anything more than a greeting is the model's.
 */
const set = (words: string) => new Set(words.split(' '));
const HELLO: Readonly<Record<string, string>> = { selam: 'Selam!', selami: 'Selam!', selamimi: 'Selam!', selamlar: 'Selam!', selamlarimi: 'Selam!', selamla: 'Selam!',
    merhaba: 'Merhaba!', hi: 'Hi!', hello: 'Hello!', hey: 'Hey!', greet: 'Hello!' };
const TELL = set('soyle soyler soylesene soyleyin soylemeni ilet iletir iletsene iletmeni yaz yazar yazsana gonder gonderir gondersene yolla yollar ver verir de der selamla '
    + 'say tell send write pass give greet');
const FILLER = set('misin misiniz musun lutfen benden benim bizden bizim icin adima bir bi da ya hadi peki tamam evet simdi sonra tekrar istiyorum rica ediyorum e a ye ya te ta '
    + 'can could would you please to a the in on for me my from again now ok okay yes and i want');
/** "Çete" and the like are how speech recognition writes "chat'e". */
const CHAT = set('chat chate cet cete sohbet sohbete');
const EVERYONE: Readonly<Record<string, string>> = { herkese: 'Herkese selam!', hepsine: 'Herkese selam!', everyone: 'Hello, everyone!', everybody: 'Hello, everyone!' };

/** Small letters without accents: what was heard is written with and without them. */
export const plain = (text: string) => (text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');

/** Letters that one language's ear writes for another's: "Kritik" is Critic, "Prezenter" is Presenter. */
const sound = (word: string) => word.replace(/ /g, '').replace(/ph/g, 'f').replace(/ck|[cq]/g, 'k').replace(/z/g, 's').replace(/w/g, 'v').replace(/y/g, 'i').replace(/(.)\1/g, '$1');

function distance(a: string, b: string): number {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
        row = next;
    }
    return row[b.length]!;
}

/** The one name these words sound like, with or without the Turkish "to" at the end; none when two are as near. */
function heardAs(words: string, names: readonly string[]): string {
    const said = [words, words.replace(/ ?[yn]?[aei]$/, '')].map(sound);
    const near = names.map(name => {
        const n = sound(plain(name));
        return { name, off: n ? Math.min(...said.map(s => distance(s, n))) / n.length : 1 };
    }).sort((a, b) => a.off - b.off);
    return near[0] && near[0].off <= 0.25 && !(near[1] && near[1].off - near[0].off < 0.2) ? near[0].name : '';
}

/** The one these words name: '' for the chat, null when it is nobody clearly. `exact`: not merely like it. */
export function addressee(words: string, names: readonly string[], exact = false): string | null {
    if (!words) return null;
    const name = names.find(n => new RegExp(`^${plain(n)}(?: ?[yn]?[aei])?$`, 'u').test(words));
    if (name) return name;
    // Speech recognition also writes "chat'e" as CT, Çete, Çite or Çatıya.
    if (/^(?:ch?[aei]?ti?|sohbet)(?: ?[yn]?[aei])?$/.test(words)) return '';
    return (exact || words.split(' ').length > 3 ? null : heardAs(words, names) || null);
}

/** Whom to greet and how. `name` is empty when it is a greeting to pass on but it is unclear to whom; `chat` when it is
 *  for the chat or for everyone. Null when the words are anything else. */
export function greetingRequest(text: string, names: readonly string[]): { name: string; hello: string; chat?: true } | null {
    let rest = ` ${plain(text)} `;
    const found: string[] = [];
    for (const name of [...names].sort((a, b) => b.length - a.length)) {
        const p = plain(name);
        // With the Turkish "to" after it, joined or apart: Denize, Deniz'e, Ada'ya; or "greet": Ada'yi.
        const at = p ? new RegExp(` ${p}(?: ?[yn]?[aei])? `, 'u') : null;
        if (at?.test(rest)) { found.push(name); rest = rest.replace(at, ' '); }
    }
    const words = rest.trim().split(' ').filter(Boolean);
    const hello = words.map(w => Object.hasOwn(HELLO, w) ? HELLO[w]! : '').find(Boolean);
    if (!hello || !words.some(w => TELL.has(w))) return null;
    const other = words.filter(w => !Object.hasOwn(HELLO, w) && !TELL.has(w) && !FILLER.has(w) && !CHAT.has(w) && !Object.hasOwn(EVERYONE, w));
    if (found.length > 1) return other.length ? null : { name: '', hello };
    if (found.length) return other.length ? null : { name: found[0]!, hello };
    // A misheard name is a word or two; more than that is another request.
    if (other.length > 2) return null;
    if (other.length) return { name: heardAs(other.join(' '), names), hello };
    const all = words.find(w => Object.hasOwn(EVERYONE, w));
    if (all) return { name: '', hello: EVERYONE[all]!, chat: true };
    return words.some(w => CHAT.has(w)) ? { name: '', hello, chat: true } : { name: '', hello };
}

/** A message that is only a greeting. */
export const onlyHello = (text: unknown) => typeof text === 'string' && Object.hasOwn(HELLO, plain(text));
