// Shared UI icons + glyphs, used by /prove, /renderproof, and the main app
// (and, via the /renderproof embeds, the blog showcase pages).
//
// The SVG icons are static, author-controlled markup (no user data) — safe to
// assign via innerHTML. 14×14, drawn with currentColor (stroked, or filled for
// the avatar glyphs) so they inherit the element's text color in either theme.
// The theme glyphs are plain Unicode text (matching the blog toggles). Sourcing
// them here keeps every surface identical rather than copying strings per page.

/** Theme-toggle glyphs — plain text Unicode, matching the blog's ☾/☀ toggles.
 *  Shared by the /prove + theme.js toggle and the semantic-graph mode toggle.
 *  (No U+FE0E variation selector — the blog renders these bare and looks right.) */
export const MOON_GLYPH = "☾";   // ☾ shown in dark mode
export const SUN_GLYPH = "☀";    // ☀ shown in light mode

/** { } View proof JSON. */
export const BRACES_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1"/>' +
  '<path d="M16 3h1a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2 2 2 0 0 0-2 2v5a2 2 0 0 1-2 2h-1"/></svg>';

/** < > Get embed script. */
export const CODE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 6l-6 6 6 6"/><path d="M16 6l6 6-6 6"/></svg>';

/** ⛶ Open full screen (the embedded proof's pop-out control). */
export const FULLSCREEN_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';

/** Expand a docked pane to fill the window (Knowledge Graph fullscreen, Type along focus): corners with arrows out. */
export const WINDOW_FULLSCREEN_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path d="M9 9l-5-5M15 9l5-5M9 15l-5 5M15 15l5 5"/></svg>';

/** Out of a pane filling the window (Type along's focus mode), the reverse of WINDOW_FULLSCREEN_ICON: arrows in to corners. */
export const WINDOW_EXIT_FULLSCREEN_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/><path d="M9 9L4 4M15 9l5-5M9 15l-5 5M15 15l5 5"/></svg>';

/** A compact window over the page (a pane popped out): a window with a smaller one inside. */
export const WINDOW_POPUP_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><rect x="11" y="11" width="8" height="8" rx="1"/></svg>';

/** Close a window. */
export const WINDOW_CLOSE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** Back into the lesson panel (dock a pane again): a panel with its lower section. */
export const WINDOW_DOCK_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
  '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/></svg>';

/** AI — a bot/assistant head, for marking AI (chat) messages. Stroke outline in
 *  the same 14×14 style as the toolbar icons; eyes + antenna tip are filled dots. */
export const AI_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="4.5" y="7" width="15" height="12" rx="3"/><path d="M12 3v4"/>' +
  '<circle cx="12" cy="3" r="1.1" fill="currentColor" stroke="none"/>' +
  '<circle cx="9.5" cy="13" r="1.2" fill="currentColor" stroke="none"/>' +
  '<circle cx="14.5" cy="13" r="1.2" fill="currentColor" stroke="none"/></svg>';

/** Function Analysis — x/y axes with a curve settling onto a dashed
 *  asymptote: "study this function's behavior", deliberately distinct from
 *  the chart button's plain plotted line. Used for the semantic-graph
 *  node's button, the Math-tree artifact rows, and the analysis page.
 *  The D3 node button mirrors this shape with SVG primitives (see
 *  d3-semantic-graph.js _appendFaBtn) since it draws inside an <svg>. */
export const FUNCTION_ANALYSIS_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 3v17h17"/>' +
  '<path d="M4 17.5h17" stroke-dasharray="2 2.5" opacity="0.75"/>' +
  '<path d="M7.5 5.5c0 7.5 3.5 11 12.5 11.7" stroke-width="1.9"/></svg>';

/** Trash — for discarding a generated artifact (e.g. a Function Analysis
 *  page). Same 24×24 stroke style as the toolbar set. */
export const TRASH_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 7h16M10 4h4M9 7v12M15 7v12M6 7l1 13h10l1-13"/></svg>';

/** User — a filled person silhouette, for marking the user's (chat) messages. */
export const USER_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">' +
  '<circle cx="12" cy="8" r="4"/>' +
  '<path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>';

// ── 3D-view chrome + player controls (main app viewport) ────────────────────
// Sized to their buttons (17–18px) rather than the 14px toolbar set. The two
// view-chrome icons keep their original 1.8-weight stroke so they look unchanged.

/** Angle-lock toggle for the follow camera (a looping arrow). */
export const ANGLE_LOCK_ICON =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M14.22 5.89A6.5 6.5 0 1 1 9.78 5.89"/><path d="M6.98 5.89 9.78 5.89 8.56 8.41"/></svg>';

/** Share this exact view (an eye) — copies a camera-anchored deep link. */
export const SHARE_VIEW_ICON =
  '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M2 12C5 6.5 19 6.5 22 12C19 17.5 5 17.5 2 12Z"/><circle cx="12" cy="12" r="3.6"/>' +
  '<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg>';

/** Dock into the left panel — a frame whose left column is filled. */
export const DOCK_LEFT_ICON =
  '<svg viewBox="0 0 16 14" width="14" height="12" fill="none" stroke="currentColor" ' +
  'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="1" y="1" width="14" height="12" rx="1.5"/>' +
  '<rect x="1" y="1" width="5" height="12" rx="1.5" fill="currentColor" stroke="none"/></svg>';

/** Dock along the bottom edge — a frame whose bottom strip is filled. */
export const DOCK_BOTTOM_ICON =
  '<svg viewBox="0 0 16 14" width="14" height="12" fill="none" stroke="currentColor" ' +
  'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="1" y="1" width="14" height="12" rx="1.5"/>' +
  '<rect x="1" y="8.5" width="14" height="4.5" rx="1.5" fill="currentColor" stroke="none"/></svg>';

/** Undock back to a floating panel — a small window lifted off a frame. */
export const UNDOCK_ICON =
  '<svg viewBox="0 0 16 14" width="14" height="12" fill="none" stroke="currentColor" ' +
  'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="1" y="1" width="14" height="12" rx="1.5"/>' +
  '<rect x="6" y="5" width="7" height="5.5" rx="1" fill="currentColor" stroke="none"/></svg>';

/** ⚙ Display settings (a cog). */
export const GEAR_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="12" r="3.2"/>' +
  '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

/** ‹ Previous (chevron-left) — one step back. */
export const PREV_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M14.5 5l-7 7 7 7"/></svg>';

/** › Next (chevron-right) — one step forward. */
export const NEXT_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M9.5 5l7 7-7 7"/></svg>';

/** ▶ Play (a filled triangle). */
export const PLAY_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
  '<path d="M7 5l12 7-12 7z"/></svg>';

/** 🔊 Speaker with sound waves (filled): the state player's Narrate toggle, an animation card's voice. */
export const SPEAKER_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
  '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';

/** ⏸ Pause (two filled bars). */
export const PAUSE_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
  '<rect x="6.5" y="5" width="3.5" height="14" rx="1"/><rect x="14" y="5" width="3.5" height="14" rx="1"/></svg>';

/** |‹ First (skip to start) — a bar + a left triangle. */
export const FIRST_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M18 6l-8 6 8 6z" stroke="none"/><path d="M7 6v12" fill="none"/></svg>';

/** ›| Last (skip to end) — a right triangle + a bar. */
export const LAST_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M6 6l8 6-8 6z" stroke="none"/><path d="M17 6v12" fill="none"/></svg>';

/** Learning plan: a route with waypoints. */
export const PLAN_ICON =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/>' +
  '<path d="M8 19h6.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H16"/></svg>';

/** The Knowledge Graph: a concept and the concepts it links to (glossary and code-note buttons). */
export const KG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">'
    + '<circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="6" r="2"/><circle cx="19.5" cy="6" r="2"/><circle cx="12" cy="20.5" r="2"/>'
    + '<path d="M6.3 7l3.6 3.2M17.7 7l-3.6 3.2M12 15v3.5"/></svg>';

/** Go to a function's definition: an arrow turning into a line (a call tooltip's button). */
/** A proof told in lines of plain text. */
export const PROOF_TEXT_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 11h11M4 16h13"/><rect x="17" y="17" width="4" height="4" fill="currentColor" stroke="none"/></svg>';
export const GOTO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<path d="M5 4v9a3 3 0 0 0 3 3h11"/><path d="M15 12l4 4-4 4"/></svg>';

/** Invite a participant into the presentation: a person with a plus. */
export const INVITE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/></svg>';

/** Copy to the clipboard, and the ✓ shown for a moment after. */
export const COPY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';
export const COPIED_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/** A push pin: keep this on screen (and saved). */
export const PIN_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 17v5"/><path d="M9 10.76V6h-.5a1.5 1.5 0 0 1 0-3h7a1.5 1.5 0 0 1 0 3H15v4.76a2 2 0 0 0 1.11 1.79l1.78.9A2 2 0 0 1 19 15.24V17H5v-1.76a2 2 0 0 1 1.11-1.79l1.78-.9A2 2 0 0 0 9 10.76z"/></svg>';

/** ⋯ More: what was kept before. */
export const MORE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">' +
  '<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';

/** A short checklist: a code file's Algorithm Recipe (its steps as a cheat sheet). */
export const RECIPE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="2.5" y="2" width="12" height="4" rx="1"/><path d="M8.5 6v3.5"/>' +
  '<rect x="2.5" y="9.5" width="12" height="4" rx="1"/><path d="M8.5 13.5V17"/>' +
  '<rect x="2.5" y="17" width="12" height="4" rx="1"/>' +
  '<path d="M14.5 19H20v-7.5h-5.5"/><path d="M16.5 9.5l-2 2 2 2"/></svg>';

/** Boxes joined by an arrow: a code file's Illustration (its structure diagram). */
export const ILLUSTRATION_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="8.5" y="2.5" width="7" height="5.5" rx="1"/><rect x="2.5" y="16" width="7" height="5.5" rx="1"/>' +
  '<rect x="14.5" y="16" width="7" height="5.5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/></svg>';

/** Reading aloud: the notebook's speakers, the Learning Plan's AI guide and the tour's narration. */
export const SPEAKER_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/></svg>';

/** A voice that is heard, and one muted. */
export const VOICE_ICON = '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3zm3.74 2.04a4.5 4.5 0 010 9.32l-.55-.96a3.5 3.5 0 000-7.4l.55-.96z"/></svg>';
export const VOICE_OFF_ICON = '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M8 1.3L4.63 4H2.5A1.5 1.5 0 001 5.5v5A1.5 1.5 0 002.5 12h2.13L8 14.7V1.3z"/><path d="M10.5 5.5l4 5m0-5l-4 5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>';
