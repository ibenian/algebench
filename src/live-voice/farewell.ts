/** Only the two automatic stops get a spoken sign-off. */
export const SILENCE_END = 'It ended by itself after two minutes of silence.';
export const TIME_END = 'The time limit was reached.';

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
    if (reason !== SILENCE_END && reason !== TIME_END) return null;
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
