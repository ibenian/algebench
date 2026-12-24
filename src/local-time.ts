/** The learner's wall clock, independent of the simulation and server clocks. */
export function localTime(now = new Date()): string {
    const offset = -now.getTimezoneOffset();
    const pad = (n: number) => String(n).padStart(2, '0');
    const local = new Date(now.getTime() + offset * 60000).toISOString().slice(0, 19);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return local + (offset < 0 ? '-' : '+') + pad(Math.floor(Math.abs(offset) / 60)) + ':' +
        pad(Math.abs(offset) % 60) + (zone ? ' [' + zone + ']' : '');
}
