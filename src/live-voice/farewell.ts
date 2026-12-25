/** Only the automatic stop gets a spoken sign-off. */
export const SILENCE_END = 'It ended by itself after two minutes of silence.';

/** The model's goodbye begins only after the tool call that ends the session. */
const BEGIN_MS = 2_000;
/** Its last word still sounds for a moment after it is written down. */
const LAST_WORD_MS = 1_000;
const LONGEST_MS = 8_000;

/** Whether to hang up now, the goodbye said or none coming. Google does not say when the model stops speaking: its
 * words tell. `asked`: when it called the tool; `wordAt`: its last word. */
export function goodbyeOver(asked: number, wordAt: number, now: number): boolean {
    if (now - asked >= LONGEST_MS) return true;
    return wordAt > asked ? now - wordAt >= LAST_WORD_MS : now - asked >= BEGIN_MS;
}

const phrases = new Map<string, [string, string]>([
    ['Turkish', ['tr-TR', 'Görüşürüz!']], ['Türkçe', ['tr-TR', 'Görüşürüz!']],
    ['English (UK)', ['en-GB', 'See you soon!']], ['Spanish', ['es', '¡Hasta pronto!']],
    ['Chinese (Simplified)', ['zh-CN', '再见！']], ['Hindi', ['hi', 'फिर मिलेंगे।']],
    ['Arabic', ['ar', 'إلى اللقاء!']], ['French', ['fr', 'À bientôt !']],
    ['Bengali', ['bn', 'আবার দেখা হবে।']], ['Portuguese', ['pt', 'Até logo!']],
    ['Russian', ['ru', 'До встречи!']], ['Urdu', ['ur', 'پھر ملیں گے۔']],
    ['Indonesian', ['id', 'Sampai jumpa!']], ['German', ['de', 'Bis bald!']],
    ['Japanese', ['ja', 'またね！']], ['Korean', ['ko', '또 만나요!']],
    ['Vietnamese', ['vi', 'Hẹn gặp lại!']], ['Italian', ['it', 'A presto!']],
    ['Persian', ['fa', 'خداحافظ!']], ['Polish', ['pl', 'Do zobaczenia!']],
    ['Dutch', ['nl', 'Tot ziens!']], ['Swedish', ['sv', 'Vi ses!']],
    ['Norwegian', ['nb', 'Vi sees!']], ['Finnish', ['fi', 'Nähdään!']],
    ['Hungarian', ['hu', 'Viszlát!']], ['Hebrew', ['he', 'להתראות!']],
]);

export function farewell(reason: string, language: string): [string, string] | null {
    if (reason !== SILENCE_END) return null;
    return phrases.get(language) ?? ['en-US', 'See you soon!'];
}

/** The mic and billed session are already closed. Never delay a stop for speech. */
export function signOff(reason: string, language: string, chime: () => void): void {
    const words = farewell(reason, language);
    if (!words) return chime();
    try {
        const synth = window.speechSynthesis;
        if (!synth || synth.speaking || synth.pending) return chime();
        const utterance = new SpeechSynthesisUtterance(words[1]);
        utterance.lang = words[0];
        utterance.onend = utterance.onerror = chime;
        synth.speak(utterance);
    } catch { chime(); }
}
