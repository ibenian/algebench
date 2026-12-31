// ============================================================
// mastery.ts — the Knowledge Graph's mastery colours: what the Concept
// Progress Index (src/notebook/progress.ts) says about each concept, as a few
// bands a colour can show. Switched on from the graph's toolbar; while off, a
// concept's colour is its category. The shape is its category either way.
//
// An overlay only: nothing here writes to the Knowledge Graph or the index.
// Pure apart from what it is given (the index's loader, the stored switch).
// ============================================================

import type { NodeOverlay } from '/graph-explorer/graph-type.js';
import { evidenceOf, reachOf, type ConceptProgress } from '/notebook/progress.js';

export type MasteryBand = 'high' | 'mid' | 'low' | 'met' | 'none';

/** Mastery from here on is "developing": one fully right answer (0.4) gets there. */
export const MID_FROM = 0.4;
/** Mastery from here on is "strong": three right answers in a row (0.78) get there, two (0.64) do not. */
export const HIGH_FROM = 0.7;

/** Best first, as the key lists them: [band, name, what it means]. */
export const MASTERY_BANDS: readonly [MasteryBand, string, string][] = [
    ['high', 'Strong', `Mastery ${HIGH_FROM * 100}% or more: about three right answers in a row`],
    ['mid', 'Developing', `Mastery ${MID_FROM * 100}–${HIGH_FROM * 100}%: some right answers`],
    ['low', 'Needs work', `Mastery under ${MID_FROM * 100}%: recent answers were wrong or incomplete`],
    ['met', 'Met, not tested', 'Came up, but nothing about it was scored yet'],
    ['none', 'Not met yet', 'No question or code about it yet'],
];

/** The band of a concept's record. Never tested is its own answer, not a low one. */
export function masteryBand(p: ConceptProgress | undefined): MasteryBand {
    if (!p) return 'none';
    if (p.mastery === null) return p.exposures > 0 ? 'met' : 'none';
    // Less than one answer's worth of evidence can't have come far: judged by how far it could have.
    if (p.mastery < MID_FROM && evidenceOf(p) < 1) return p.mastery / reachOf(evidenceOf(p)) >= MID_FROM - 1e-9 ? 'mid' : 'low';
    // Tolerant of rounding: 0.6·0 + 0.4·1 is the threshold itself.
    return p.mastery >= HIGH_FROM - 1e-9 ? 'high' : p.mastery >= MID_FROM - 1e-9 ? 'mid' : 'low';
}

const times = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

/** How long ago `at` was, in days: "today", "yesterday", "5 days ago". */
export function daysAgo(at: number, now: number): string {
    const day = (t: number) => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000); };
    const n = Math.max(0, day(now) - day(at));
    return n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
}

/** The details panel's lines about a concept (numbers and fixed words only, so no escaping is needed). */
export function masteryDetailsHtml(p: ConceptProgress | undefined, now: number): string {
    const band = masteryBand(p);
    const [, name, meaning] = MASTERY_BANDS.find(([b]) => b === band)!;   // ! — every band is listed
    const tested = !!p && p.mastery !== null;
    const pct = tested ? Math.round(p.mastery! * 100) : 0;                // ! — checked by `tested`
    const facts = !p || band === 'none' ? 'Answer a question about it, or type its code along.'
        : !tested ? `Came up ${times(p.exposures)}. Answer a question about it, or type its code along, to get a score.`
            : `Tested ${times(p.evaluated)}${p.lastEvaluatedAt ? `, last ${daysAgo(p.lastEvaluatedAt, now)}` : ''}. Recent answers count most.`;
    return `<div class="kg-mastery" title="${meaning}">`
        + `<div class="kg-mastery-head"><span class="kg-swatch kg-swatch-node ov-mastery-${band}"></span>`
        + `<span class="kg-mastery-title">Mastery</span><b>${name}</b>${tested ? `<span class="kg-mastery-pct">${pct}%</span>` : ''}</div>`
        + (tested ? `<div class="kg-mastery-bar" role="meter" aria-label="Mastery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">`
            + `<span class="ov-mastery-${band}" style="width:${pct}%"></span></div>` : '')
        + `<p class="kg-mastery-facts">${facts}</p></div>`;
}

export interface MasteryDeps {
    /** The whole index, by concept id. */
    load: () => Promise<Map<string, ConceptProgress>>;
    /** Calls back when records were written. */
    onSaved: (fn: () => void) => void;
    /** The learner's switch, kept between visits. */
    isOn: () => boolean;
    setOn: (on: boolean) => void;
    now?: () => number;
}

/** The overlay every knowledge explorer shares, so the docked and the all-lessons graph switch together. */
export function createMasteryOverlay(deps: MasteryDeps): NodeOverlay {
    let index = new Map<string, ConceptProgress>();
    let asked = false, latest = 0;
    const listeners = new Set<() => void>();
    const tell = () => { for (const f of [...listeners]) f(); };
    const refresh = async (): Promise<void> => {
        asked = true;
        const mine = ++latest;
        try {
            const got = await deps.load();
            if (mine !== latest) return;   // a newer read is under way
            index = got;
        } catch (e) { console.info('[knowledge-graph] mastery not read', e); }
        tell();
    };
    deps.onSaved(() => { if (asked) void refresh(); });   // nothing shown yet: read when first needed
    return {
        title: 'Mastery: colour each concept by how well you have answered questions about it',
        label: 'Show mastery',
        name: 'Mastery',
        isOn: () => {
            const on = deps.isOn();
            if (on && !asked) void refresh();   // left on from an earlier visit
            return on;
        },
        setOn(on) { deps.setOn(on); if (on) void refresh(); tell(); },
        classOf: (id) => `ov-mastery-${masteryBand(index.get(id))}`,
        key: () => MASTERY_BANDS.map(([band, name, meaning]) => [`ov-mastery-${band}`, name, meaning]),
        detailsHtml: (id) => {
            if (!asked) void refresh();   // tells when read, and the panel is drawn again
            return masteryDetailsHtml(index.get(id), (deps.now ?? Date.now)());
        },
        about: 'Scored from answers in the Notebook, in chat quizzes and in Type along, and from each part of the code you finish there. Kept in this browser.',
        subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    };
}
