/* eslint-disable */
/**
 * GENERATED FILE — DO NOT EDIT BY HAND.
 *
 * Source:    schemas/lesson.schema.json
 * Generator: scripts/generate_ts_types.mjs
 * Regenerate: npm run types:generate
 *
 * Edit the schema, then regenerate. CI fails if this file is out of date.
 */

/**
 * Schema for AlgeBench lesson and scene JSON files. Supports both single-scene format (with top-level 'elements') and multi-scene lesson format (with 'scenes' array).
 */
export type AlgeBenchLesson = LessonFormat | SingleSceneFormat;
/**
 * Optional built-in visual template name. Use habitats/rotating-drum for a Z-axis drum with hull_shell and strut_e_top. Scientific remains the default. Omit to load no visual package.
 */
export type VisualTemplate = 'habitats/rotating-drum';
/**
 * Axis ranges as [[xMin,xMax],[yMin,yMax],[zMin,zMax]]. Default: [[-5,5],[-5,5],[-5,5]].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Range3D = [[number, number], [number, number], [number, number]];
/**
 * Axis scale factors as [sx,sy,sz]. Default: [1,1,1]. Use to stretch/compress axes.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number = [number, number, number];
/**
 * Camera position in data space [x,y,z]. Default: [6,4,6].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number1 = [number, number, number];
/**
 * Camera look-at target in data space [x,y,z]. Default: [0,0,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number2 = [number, number, number];
/**
 * Camera up vector [x,y,z]. Default: [0,1,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number3 = [number, number, number];
/**
 * Camera position [x,y,z] for this view.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number4 = [number, number, number];
/**
 * Camera target [x,y,z] for this view.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number5 = [number, number, number];
/**
 * Camera up vector [x,y,z]. Default: [0,1,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number6 = [number, number, number];
/**
 * Offset [x,y,z] from the followed element's position.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number7 = [number, number, number];
/**
 * A 3D visual element. The 'type' field determines which renderer is used and which properties are valid.
 */
export type Element = {
  [k: string]: unknown;
} & {
  /**
   * Element type determining the renderer. Must be one of the supported types.
   */
  type:
    | 'skybox'
    | 'axis'
    | 'grid'
    | 'vector'
    | 'point'
    | 'line'
    | 'surface'
    | 'parametric_curve'
    | 'parametric_surface'
    | 'sphere'
    | 'ellipsoid'
    | 'vectors'
    | 'vector_field'
    | 'plane'
    | 'polygon'
    | 'cylinder'
    | 'text'
    | 'animated_vector'
    | 'animated_line'
    | 'animated_point'
    | 'animated_cylinder'
    | 'animated_polygon'
    | 'animated_curve'
    | 'tensor'
    | 'chart'
    | 'algorithm_structure'
    | 'step_marker'
    | 'array'
    | 'expression_label'
    | 'stack'
    | 'graph'
    | 'heap'
    | 'dict'
    | 'system_dag'
    | 'legend';
  /**
   * Unique element ID for referencing in remove directives, legend toggle, and element registry. Auto-generated from label if omitted.
   */
  id?: string;
  /**
   * LEGEND ONLY. Rows added to the scene's legend, for colors that say what state something is in (just taken, done) and so belong to no single element. Nothing is drawn in the 3D view. Give the colors the scene uses.
   *
   * @minItems 1
   * @maxItems 12
   */
  items?:
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ]
    | [
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        },
        {
          /**
           * What the color means, in a few words.
           */
          label: string;
          /**
           * Hex string '#rrggbb'.
           */
          color: string;
        }
      ];
  /**
   * Display label rendered near the element. Supports KaTeX via $...$. Example: "$\mathbf{v} = (1,0)$".
   */
  label?: string;
  /**
   * Optional author prompt that opts this object into the per-object 'Ask AI' button in the 3D view. When set, hovering the object shows a sparkle button; clicking it sends this prompt to the AI chat, with a camera-relative description of the object (viewport position, depth, occlusion, neighbors) attached as context.
   */
  prompt?: string;
  /**
   * Whether this object starts with its threading indicators shown (default false). Only objects guarded in the scene's thread trace offer threading at all: a sync object's `protects` names the object's id or a trace column its expressions read. Vars/Labels boxes get a Threading column, other objects a badge; the learner's toggle overrides this. Visualization only. See docs/thread-trace.md.
   */
  threading?: boolean;
  /**
   * Element color as hex string '#rrggbb' or RGB array [r,g,b] with values 0-1. Default varies by type.
   */
  color?: string | [number, number, number];
  /**
   * TENSOR ONLY. Color ramp applied to a tensor's values. A named map, or {stops:[{t,color}, …]} for a custom palette (same stop format as 'gradient.stops'). Default 'viridis'. Use a sequential map ('viridis', 'magma') for non-negative data; 'blueRed' is diverging and implies a sign, so it is only correct for signed data.
   */
  colorMap?:
    | ('viridis' | 'magma' | 'blueRed')
    | {
        /**
         * @minItems 1
         */
        stops: [
          {
            /**
             * Position along the ramp (0 = low, 1 = high).
             */
            t: number;
            /**
             * Color at this stop.
             */
            color: string | [number, number, number];
            [k: string]: unknown;
          },
          ...{
            /**
             * Position along the ramp (0 = low, 1 = high).
             */
            t: number;
            /**
             * Color at this stop.
             */
            color: string | [number, number, number];
            [k: string]: unknown;
          }[]
        ];
      };
  /**
   * TENSOR ONLY. Input range [lo,hi] that a tensor's 'valueExpr'/'values' are normalized over before 'colorMap' is applied. Values outside are clamped. Default [0,1].
   *
   * @minItems 2
   * @maxItems 2
   */
  colorDomain?: [number, number];
  /**
   * ARRAY: shape is [length]; values is a flat list of number, string, boolean or null; valueExpr reads each cell with idx bound on state changes, never every frame. TENSOR ONLY. Logical shape of the data, any rank. The current grid layout draws the LAST dimension horizontally and the one before it vertically, so [6] is a row of 6 cells and [6,6] is a 6x6 matrix; higher-rank shapes are accepted and only their trailing 2D slice is drawn until slice layouts exist. Example: [6,6].
   *
   * @minItems 1
   */
  shape?: [number, ...number[]];
  /**
   * TENSOR and CHART. On a tensor, per-axis metadata; axes[k] describes shape[k], and labels are positioned automatically against the rendered lattice — for a 2D tensor axes[0] labels the rows down the left and axes[1] labels the columns across the top. On a chart, axes[0] is the x axis and axes[1] the y axis: 'title', 'ticks' (how many round tick values to aim for, default 5), 'labelExpr' (formats one tick with 'value' bound) and 'color'. Use this instead of hand-placing `text` elements.
   */
  axes?: {
    /**
     * One label per entry along this axis. Example: ["the","cat","sat","on","the","mat"]. Extra labels are ignored; too few leaves the remainder unlabelled.
     */
    labels?: string[];
    /**
     * Math.js expression giving one label's text, evaluated every frame. On a TENSOR it runs per entry along this axis with that entry's index bound as 'row' (rows axis), 'col' (columns axis) and 'idx' (either). On a CHART it runs per tick with that tick's 'value' bound, which is how a chart formats its numbers. Wins over 'labels' when both are given. The result is stringified, so string-valued expressions are the point: concat('slot ', idx), or a domain function returning text. Use it when the labels depend on the same live data as the cells — a lattice whose rows are permuted by a slider needs labels that permute with them, and a static 'labels' array would silently assert the wrong thing.
     */
    labelExpr?: string;
    /**
     * Name of the axis itself, placed beyond its labels. Example: "key".
     */
    title?: string;
    /**
     * CHART ONLY. How many round tick values to aim for along this axis. Default 5. The actual count depends on the domain, since ticks land on multiples of 1, 2 or 5 times a power of ten.
     */
    ticks?: number;
    /**
     * Colour for this axis's labels and title. Default: a muted grey-blue.
     */
    color?: string | [number, number, number];
    /**
     * TENSOR ONLY, plane column labels. Height reserved above the cells, in cell-pitch units; labels are centered within this band and fitted to it. Default 0.9. Use 0.4 for compact counter rows.
     */
    labelBand?: number;
  }[];
  /**
   * ARRAY / STACK. Integer length from 0 to 1024, evaluated on state changes. Cells, indices and owned markers update when the length changes; valueExpr supplies each cell using idx.
   */
  lengthExpr?: string;
  /**
   * ARRAY: shape is [length]; values is a flat list of number, string, boolean or null; valueExpr reads each cell with idx bound on state changes, never every frame. TENSOR ONLY. Math.js expression giving one cell's value, evaluated per cell every frame with 'row', 'col' and 'idx' bound (0-based; row 0 renders at the top, as a matrix reads; 'idx' is the flat row-major index, and on a 1D tensor 'row' is 0). Mapped through 'colorMap' over 'colorDomain'. This is how a tensor acts as a VIEW over data held elsewhere in the scene — e.g. "dataTable('attn', row, concat('w', col))" — rather than embedding the data in the element. Use slider IDs and 't' for a live matrix. Takes precedence over 'values'. For a matrix that never changes, use 'values' instead — it costs nothing per frame.
   */
  valueExpr?: string;
  /**
   * TENSOR ONLY. The id of a tensor slider whose table this lattice shows and edits: the cells take the slider's current values (no 'values' or 'valueExpr' needed), and hovering a cell on the plane opens that cell's slider, so the lattice on screen is the editor. The two shapes must agree.
   */
  bind?: string;
  /**
   * ARRAY: shape is [length]; values is a flat list of number, string, boolean or null; valueExpr reads each cell with idx bound on state changes, never every frame. TENSOR ONLY. Literal values, either nested (e.g. [[1,2],[3,4]]) or flat row-major (e.g. [1,2,3,4]). Both are normalized to flat + 'shape' internally, so the two spellings are interchangeable and the same flat list can be viewed as [4] or [2,2]. The entry count must match 'shape' exactly — a mismatch is reported rather than padded. Literal values build once and cost NOTHING per frame; prefer this over 'valueExpr' for a fixed matrix. Ignored when 'valueExpr' is present.
   */
  values?: unknown[];
  /**
   * TENSOR ONLY. Math.js expression giving one cell's WIDTH as a fraction of 'cellSize' (0-1), evaluated per cell every frame with 'row', 'col', 'idx' and 'value' (that cell's own number, from 'valueExpr' or 'values') bound. The cell stays centred on its lattice slot, so shrinking it reads as a bar or a dot at the slot. Default 1 - gap. A non-numeric result keeps the default for that cell. Colour is still driven by the value through 'colorMap'; this adds a second channel, it does not replace the first. Example: "sqrt(value)".
   */
  widthExpr?: string;
  /**
   * TENSOR ONLY. Math.js expression giving one cell's HEIGHT as a fraction of 'cellSize' (0-1), same scope and default as 'widthExpr'. Width and height are independent, so "heightExpr": "value" alone turns a row of cells into a bar chart sitting on its lattice.
   */
  heightExpr?: string;
  /**
   * ARRAY / STACK (horizontal) / GRAPH. Where the array's own label sits. 'top' (default) centres it above the cells; 'left' places it just left of cell 0, right-aligned, so it names the row, stays put as the array grows, and lines up with the labels of rows stacked above or below. With axisLabels 'plane' it is drawn on the array's face. On a GRAPH with axisLabels 'plane', 'top' (set explicitly) draws the label as a title centred above the nodes; without it a graph's label is not drawn.
   */
  labelSide?: 'top' | 'left';
  /**
   * ARRAY / STACK / DICT / GRAPH with axisLabels 'plane'. Height of the array's own title, in world units (default 0.95). A smaller title sits beside smaller cells or a graph's node text without dwarfing them.
   */
  labelSize?: number;
  /**
   * ARRAY, GRAPH and TENSOR. On a graph, 'plane' paints each node's inside value on the node's face, sized to the node and scaled with the view, so it always fits (screen labels keep a fixed font size and can spill past small nodes). On an array, 'plane' attaches its label, cell text, indices, and empty-state glyph to the array's XY face; the default is 'screen' for compatibility. On a tensor, how 'axes' labels and titles are drawn. 'plane' (default): drawn on the lattice plane itself, in margin bands beside and above the cells, the same way 'textExpr' cell text is -- they tilt, scale and occlude with the lattice and never pile up with screen labels. 'screen': HTML labels that always face the camera, like every other label; use it for a lattice that is only ever read face-on and needs KaTeX in its labels. Plane mode is plain text (LaTeX is reduced to its plain reading: 'key $j$' becomes 'key j').
   */
  axisLabels?: 'screen' | 'plane';
  /**
   * TENSOR ONLY. Which edge of its slot a cell shrunk by 'widthExpr' / 'heightExpr' keeps. 'center' (default) grows and shrinks about the slot centre; 'bottom', 'top', 'left', 'right' pin that edge, and a pair such as 'bottom-left' pins both. A full-size cell sits in the same place whatever the anchor. "heightExpr": "value" with "anchor": "bottom" turns a row of cells into a bar chart standing on its lattice — the way to show a distribution of values.
   */
  anchor?: string;
  /**
   * TENSOR and CHART. On a tensor, the colour for 'textExpr' text: a hex string, an [r,g,b] array in 0-1, or 'auto' (the default): near-black on light cells, near-white on dark ones, decided per cell from its painted colour. On a chart, the ink for grid and zero lines; axes take their own 'color'.
   */
  textColor?: Color | 'auto';
  /**
   * CHART ONLY. The x range shown, [lo, hi], or 'auto' (the default) to fit the series' x values, widened to round tick values.
   */
  xDomain?: [number, number] | 'auto';
  /**
   * CHART ONLY. The y range shown, [lo, hi], or 'auto' (the default) to fit every series, line and band with a little padding, widened to round tick values. Fix it when a slider should be seen to change the data rather than the axis.
   */
  yDomain?: [number, number] | 'auto';
  /**
   * CHART ONLY. The data. Each series is a line (or points) with either literal 'y' values (static, no per-frame cost) or a 'yExpr' evaluated once per sample with 'i' (0-based sample index), 'n' (sample count) and 'x' (that sample's x) bound. x is 'i' unless 'x' or 'xExpr' is given. Example: {"yExpr": "tfDotSample(i, s3_gen_d)", "n": 64, "color": "#f06292"}.
   */
  series?: {
    id?: string;
    /**
     * Legend text; used as the chart's legend entry when it is the only series and the chart has no 'label'.
     */
    label?: string;
    color?: Color;
    /**
     * Sample count for an expression series. Default 64.
     */
    n?: number;
    /**
     * Math.js expression for a sample's x, with 'i' and 'n' bound. Default: i. Wins over 'x', which is the fallback while the expression is refused.
     */
    xExpr?: string;
    /**
     * Math.js expression for a sample's y, with 'i', 'n' and 'x' bound. Wins over 'y', which is the fallback while the expression is refused.
     */
    yExpr?: string;
    /**
     * Literal x values, one per sample.
     */
    x?: number[];
    /**
     * Literal y values. Static: built once, no per-frame cost.
     */
    y?: number[];
    /**
     * Draw the samples joined (default) or as dots.
     */
    kind?: 'line' | 'points';
    /**
     * Dot size in pixels for kind 'points' (before the Lines width setting scales it). Default: 3 x 'width'.
     */
    size?: number;
    /**
     * For kind 'points', text drawn beside each point. Evaluated per sample with 'i', 'n', and 'x' bound.
     */
    pointLabelExpr?: string;
    /**
     * Expression giving this series' legend text, re-evaluated as the lesson's state changes (no per-sample scope). It replaces 'label' whenever it yields text; keep 'label' as the text to show until then, and as long as the longest text expected, since the legend's room is measured from it. Example: "concat(dataTable('trace', frame, 'user'), ' so far')".
     */
    legendExpr?: string;
    /**
     * How far this series stands off the chart's plane, toward the viewer, in units of the chart's 'size'. Default 0. Give lines that run along each other different depths: seen at an angle they part, instead of one hiding the other.
     */
    depth?: number;
    /**
     * For kind 'points', the width a point's label may take, in units of the chart's 'size'. A longer label is shrunk to fit. Default 1.5, which suits short IDs; a label that is a phrase needs more.
     */
    pointLabelWidth?: number;
    /**
     * Line width. Default 2.5.
     */
    width?: number;
    opacity?: number;
  }[];
  /**
   * CHART ONLY. Horizontal reference lines across the plot, each at a literal 'y' or a 'yExpr' (no per-sample scope; slider IDs and domain functions as usual). A ±1 s.d. pair is two of these.
   */
  hlines?: {
    y?: number;
    yExpr?: string;
    color?: Color;
    width?: number;
    opacity?: number;
  }[];
  /**
   * CHART ONLY. Filled horizontal bands between a low and a high y, literal ('lo'/'hi') or expressions ('loExpr'/'hiExpr'). Drawn behind the series; a translucent band is the honest way to show a spread. loExpr/hiExpr run in the plain scene scope, not the per-sample i/n/x of a series.
   */
  bands?: {
    lo?: number;
    hi?: number;
    loExpr?: string;
    hiExpr?: string;
    color?: Color;
    /**
     * Default 0.18.
     */
    opacity?: number;
  }[];
  /**
   * CHART ONLY. Gantt bars: each set draws [start, end] spans as horizontal bars on lanes (y values), over the chart's x axis. Give literal 'start'/'end' arrays (static), or 'countExpr' plus per-bar 'startExpr'/'endExpr' with 'i' (bar index) and 'n' (bar count) bound, so the bars can follow lesson state. Example: {"label": "merged", "countExpr": "dataTable('trace', frame, 'm')", "startExpr": "arrayAt(dataTable('trace', frame, 'mStarts'), i)", "endExpr": "arrayAt(dataTable('trace', frame, 'mEnds'), i)", "lane": 0}.
   */
  intervals?: {
    id?: string;
    /**
     * Legend text for the set, drawn with a bar swatch.
     */
    label?: string;
    color?: Color;
    /**
     * Bar opacity. Default 0.85.
     */
    opacity?: number;
    /**
     * Bar height in lane (y) units. Default 0.6.
     */
    thickness?: number;
    /**
     * Literal bar starts, one per bar.
     */
    start?: number[];
    /**
     * Literal bar ends, one per bar.
     */
    end?: number[];
    /**
     * The lane (y value) of every bar, or one per bar. Default 0.
     */
    lane?: number | number[];
    /**
     * Expression for the number of bars (0-256). Required when spans come from expressions.
     */
    countExpr?: string;
    /**
     * Expression for bar i's start, with 'i' and 'n' bound. Wins over 'start'.
     */
    startExpr?: string;
    /**
     * Expression for bar i's end, with 'i' and 'n' bound. Wins over 'end'.
     */
    endExpr?: string;
    /**
     * Expression for bar i's lane, with 'i' and 'n' bound. Wins over 'lane'.
     */
    laneExpr?: string;
    /**
     * Expression, per bar with 'i' and 'n' bound; truthy draws the bar in the highlight gold.
     */
    highlightExpr?: string;
    /**
     * Expression giving the set's legend text, re-evaluated as the lesson's state changes (no per-bar scope). It replaces 'label' whenever it yields text; keep 'label' as the fallback, as long as the longest text expected.
     */
    legendExpr?: string;
    /**
     * Expression for text drawn inside bar i (centred, sized to fit; omitted when the bar is too small), with 'i' and 'n' bound. Example: "concat(arrayAt(starts, i), '–', arrayAt(ends, i))".
     */
    labelExpr?: string;
  }[];
  /**
   * CHART ONLY. Draw faint grid lines at the ticks. Default true.
   */
  grid?: boolean;
  /**
   * TENSOR ONLY. Data-space pitch between cell centers. Default 1.
   */
  cellSize?: number;
  /**
   * TENSOR ONLY. Gap between cells as a fraction of 'cellSize', so spacing survives a cellSize change. Default 0.08.
   */
  gap?: number;
  /**
   * Element opacity 0-1. Can be a math.js expression string for animated elements. Default varies by type.
   */
  opacity?: number | string;
  /**
   * Line/stroke width in pixels. Default varies by type (axis: 2, line: 3, parametric_curve: 3).
   */
  width?: number;
  /**
   * On point: point size in pixels (default 12). On chart: width and height of the plot area in data units, [w, h] (default [6, 3]); the paper with tick labels and titles extends about 1.1-1.6 units to the left and 0.7-1.1 below.
   */
  size?: number | [number, number];
  position?: Vec3;
  center?: Vec31;
  from?: Vec32;
  to?: Vec33;
  origin?: Vec34;
  /**
   * Array of points for lines, polygons, animated_line. Each point is [x,y,z] (numbers or expression strings).
   */
  points?: Vec3OrExpr[];
  /**
   * Array of vertex positions for polygon/animated_polygon. Each is [x,y,z] (numbers or expression strings).
   */
  vertices?: Vec3OrExpr[];
  /**
   * Range for parametric types [tMin,tMax] or axis range [-5,5]. Only this flat two-component form accepts math.js expression strings in place of numbers; the nested forms below are numeric-only. For vector_field: [[xMin,xMax],[yMin,yMax],[zMin,zMax]]. For grid: omit to inherit the scene range for the plane's two axes, or give one interval per axis in plane order as [[a,b],[c,d]] ('xz' means x then z) when the two axes span different extents.
   */
  range?: [number | string, number | string] | RangePlane | Range3D1;
  /**
   * Number of sample points for curves/surfaces. Default: 128 (parametric_curve), 200 (animated_curve).
   */
  samples?: number;
  /**
   * Number of grid divisions: one count for both axes, or [nx, ny] in plane order. A pair is needed when the two axes span different extents and the cells must still land on integer positions. Default: 10.
   */
  divisions?: number | [number, number];
  /**
   * Which axis this element represents (for 'axis' type) or cylinder axis direction.
   */
  axis?: 'x' | 'y' | 'z';
  /**
   * Grid plane. Default: 'xy'. Also usable on animated_curve: 'xy' (default) plots expr along y; 'xz' plots it along z (fillRegions unsupported in 'xz'). Any other value (e.g. 'yz') is not modelled for animated_curve and falls back to 'xy'. On tensor it is the plane the cell lattice is laid out in; all three values are supported.
   */
  plane?: 'xy' | 'xz' | 'yz';
  /**
   * Radius for sphere, cylinder, animated_point. Default: 1 (sphere/cylinder), 0.25 (animated_point).
   */
  radius?: number;
  /**
   * Math.js expression string for dynamic radius. Use slider IDs and 't'. Example: "Rp".
   */
  radiusExpr?: string;
  /**
   * Math.js expression for X component. Used by parametric types and surfaces. Example: "cos(t)". Use math.js syntax (sin, cos, pi) NOT JavaScript (Math.sin).
   */
  x?: string;
  /**
   * Math.js expression for Y component. Example: "sin(t)".
   */
  y?: string;
  /**
   * Math.js expression for Z component. Example: "0".
   */
  z?: string;
  /**
   * Expression(s) for animated elements. Array of 3 math.js strings [x,y,z] for animated_vector/point, or single string for animated_curve/surface. Example: ["k*2", "k*1", "0"].
   */
  expr?: [string, string, string] | string;
  /**
   * Math.js expression array [x,y,z] for dynamic start point of animated vectors/cylinders.
   *
   * @minItems 3
   * @maxItems 3
   */
  fromExpr?: [string, string, string];
  /**
   * Math.js boolean expression controlling visibility. Element is visible when expression evaluates to truthy. Example: "orbitImpactT(1) >= 0".
   */
  visibleExpr?: string;
  /**
   * Math.js expression for dynamic label text. Result is displayed as the element's label.
   */
  labelExpr?: string;
  labelOffset?: Vec3Number8;
  labelPosition?: Vec35;
  /**
   * U parameter range [min,max] for parametric surfaces. Default: [0, 2π].
   *
   * @minItems 2
   * @maxItems 2
   */
  uRange?: [number, number];
  /**
   * V parameter range [min,max] for parametric surfaces. Default: [0, 2π].
   *
   * @minItems 2
   * @maxItems 2
   */
  vRange?: [number, number];
  /**
   * Resolution in U direction for parametric surfaces. Default: 32.
   */
  uSamples?: number;
  /**
   * Resolution in V direction for parametric surfaces. Default: 32.
   */
  vSamples?: number;
  /**
   * Number of width segments for sphere/ellipsoid/cylinder geometry. Default: 32.
   */
  widthSegments?: number;
  /**
   * Number of height segments for sphere/ellipsoid geometry. Default: 20.
   */
  heightSegments?: number;
  /**
   * Number of radial segments for cylinder. Default: 32.
   */
  radialSegments?: number;
  /**
   * Whether cylinder caps are open. Default: false.
   */
  openEnded?: boolean;
  /**
   * Skybox style. 'solid' uses a single color, 'gradient' blends topColor to bottomColor.
   */
  style?: 'solid' | 'gradient';
  /**
   * Top color for gradient skybox. Example: "#080818".
   */
  topColor?: string;
  /**
   * Bottom color for gradient skybox. Example: "#030310".
   */
  bottomColor?: string;
  /**
   * Number of stars in the skybox. Default: 0 (no stars).
   */
  starCount?: number;
  /**
   * Star color as hex string. Default: '#e6efff'.
   */
  starColor?: string;
  /**
   * Minimum star size. Default: 0.5.
   */
  starMinSize?: number;
  /**
   * Maximum star size. Default: 2.0.
   */
  starMaxSize?: number;
  /**
   * Step between axis tick marks. Auto-calculated from range span if omitted.
   */
  tickStep?: number;
  shader?: Shader;
  /**
   * Text content for 'text' type elements. Example: "Direction changed!".
   */
  text?: string;
  /**
   * TENSOR ONLY. Math.js expression giving one cell's DEPTH -- how far it stands off the lattice plane along the plane normal, as a fraction of 'cellSize', same scope as 'widthExpr'. Positive rises above the plane, negative sinks below it, clamped to -3..3; 0 (the default, and any non-numeric result) is flat. A cell with depth is drawn as a solid box with shaded walls, so a large value reads as a bump and a negative one as a well; signed data such as pre-softmax scores reads as relief in both directions. Cell text rides on the box's lid. Example: "value * 2" on a softmax matrix is a relief map of the attention weights; "(value - 1/6) * 4" shows each weight above or below uniform.
   */
  depthExpr?: string;
  /**
   * On text: Math.js expression for dynamic text content. Evaluated each frame; the rounded integer result replaces '%d' in textFormat. Example: "lambda * 100". On tensor: the text drawn INSIDE each cell, evaluated per cell with 'row', 'col', 'idx' and 'value' bound (same scope as 'widthExpr'). Drawn on the cell's face as geometry -- the lattice plane, or the lid of a cell raised or sunk by 'depthExpr' -- so it tilts, moves and occludes with the cell rather than floating as a screen label, and each string is sized to fit its own cell's current width and height. Axis labels stay on the plane. Plain text only, no KaTeX; use toFixed(value, 2) or concat(...). An empty string draws nothing. The canvas is redrawn only when some text, size or colour changed.
   */
  textExpr?: string;
  /**
   * Format string for textExpr output. Use '%d' as placeholder for the evaluated integer. Supports KaTeX. Example: "$%d\\;\\text{nm}$". Default: "%d".
   */
  textFormat?: string;
  /**
   * Horizontal alignment of text labels. 'right' anchors the right edge at the position (text draws leftward). Default: 'center'.
   */
  align?: 'left' | 'center' | 'right';
  /**
   * Additional CSS class applied to text labels for custom styling. Example: "label-highlight".
   */
  cssClass?: string;
  trail?: Trail;
  panels?: VectorPanels;
  regular?: RegularPolygon;
  /**
   * Gradient fill for polygons. Interpolates vertex colors along an axis. Supports simple from/to or multi-stop gradients.
   */
  gradient?: {
    /**
     * Axis along which to interpolate colors. Default: 'y'.
     */
    direction?: 'x' | 'y' | 'z';
    /**
     * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
     */
    from?: string | [number, number, number];
    /**
     * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
     */
    to?: string | [number, number, number];
    /**
     * Array of color stops for multi-color gradients. Each stop has a position t (0-1) and a color.
     */
    stops?: {
      /**
       * Position along the gradient (0=start, 1=end).
       */
      t: number;
      /**
       * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
       */
      color: string | [number, number, number];
      [k: string]: unknown;
    }[];
    /**
     * Number of tessellation segments for smooth gradient rendering. Default: 64.
     */
    segments?: number;
  };
  /**
   * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
   */
  outlineColor?: string | [number, number, number];
  /**
   * Outline opacity for polygons. Can be an expression string. Default: min(1, opacity * 2).
   */
  outlineOpacity?: number | string;
  /**
   * Outline width for polygons. Can be an expression string. Default: 0 (no outline) or 1.5 for regular polygons.
   */
  outlineWidth?: number | string;
  /**
   * Filled regions for animated_curve. Define areas above/below/between curves.
   */
  fillRegions?: FillRegion[];
  /**
   * Whether to show the curve line for animated_curve. Default: true.
   */
  showCurve?: boolean;
  /**
   * Dynamic range [minExpr, maxExpr] for animated_curve parameter.
   *
   * @minItems 2
   * @maxItems 2
   */
  rangeExpr?: [string, string];
  /**
   * Alias for 'expr' (single string form). Math.js expression for surface z = f(x,y). Example: "x + y".
   */
  expression?: string;
  at?: Vec36;
  /**
   * Alias for 'points'. Array of [x,y,z] points for line elements.
   */
  data?: Vec3OrExpr[];
  /**
   * Alias for 'expr' on animated_point. Math.js expression array [x,y,z] for dynamic position. GRAPH: each node's position, evaluated per node with 'idx' and 'value' bound (on state changes), so the lesson describes the layout, e.g. a path into a loop.
   *
   * @minItems 3
   * @maxItems 3
   */
  positionExpr?: [string, string, string];
  /**
   * Alias for 'expr' on animated_vector/animated_cylinder. Math.js expression array [x,y,z] for dynamic endpoint.
   *
   * @minItems 3
   * @maxItems 3
   */
  toExpr?: [string, string, string];
  /**
   * Math.js expression array [x,y,z] for dynamic center position of sphere/ellipsoid.
   *
   * @minItems 3
   * @maxItems 3
   */
  centerExpr?: [string, string, string];
  /**
   * Math.js expression for vector field X component. Example: "y". Use math.js syntax.
   */
  fx?: string;
  /**
   * Math.js expression for vector field Y component. Example: "-x".
   */
  fy?: string;
  /**
   * Math.js expression for vector field Z component. Example: "0".
   */
  fz?: string;
  /**
   * Whether animated_vector keyframe animation loops. Default: true.
   */
  loop?: boolean;
  /**
   * Whether animated_vector renders an arrowhead. Default: true.
   */
  arrow?: boolean;
  /**
   * Scale factor for animated_vector arrowhead size. Default: 1.
   */
  arrowScale?: number;
  /**
   * Scale factor for animated_vector shaft thickness. Default: 1.
   */
  shaftScale?: number;
  /**
   * Scale factor for animated_vector length. Multiplies the displacement from 'from' to 'to' without changing the underlying expressions. Default: 1.
   */
  scale?: number;
  /**
   * Keyframe array for animated_vector. Each keyframe defines a target position over time.
   */
  keyframes?: unknown[];
  /**
   * Polygon extrusion thickness. Default: 0.02.
   */
  thickness?: number;
  /**
   * Vector field sample density per axis. Default: 3.
   */
  density?: number;
  normal?: Vec3Number9;
  point?: Vec3Number10;
  /**
   * Height for cylinder element when using center+axis specification. Default: 1.
   */
  height?: number;
  /**
   * Alias for 'text'. Text content for text elements.
   */
  value?: string;
  /**
   * Manual depth offset for polygon/animated_curve render ordering. Auto-assigned if omitted.
   */
  depthZ?: number;
  /**
   * Manual render order for polygon depth sorting. Auto-assigned if omitted.
   */
  renderOrder?: number;
  /**
   * On chart: right-hand axes. Each relabels the SAME plot rows through a transform of the primary y — nothing is plotted against one, so the two scales cannot disagree about where a datum sits. Stacked outward from the plot edge, each choosing round ticks in its own units. Use for a value and its z-score, or a temperature in two units. At most 3.
   *
   * @maxItems 3
   */
  rightAxes?:
    | []
    | [
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        }
      ]
    | [
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        },
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        }
      ]
    | [
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        },
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        },
        {
          /**
           * Transform of a primary-y value, with `value` bound — e.g. (value - adMeanV(contam)) / adStdV(contam). Assumed AFFINE: the axis is drawn from the primary domain's two endpoints, and a non-affine transform warns once and mislabels its interior ticks. Re-evaluated live, so a z-scale widens as the standard deviation it divides by does.
           */
          fromPrimaryExpr: string;
          /**
           * Rotated axis title, KaTeX. Reserves extra margin.
           */
          title?: string;
          /**
           * Target tick count (default 5).
           */
          ticks?: number;
          /**
           * Formats one tick, with `value` bound.
           */
          labelExpr?: string;
          color?: Color;
        }
      ];
  /**
   * Complete semantic snapshots only. No visual deltas or highlight instructions.
   *
   * @minItems 1
   */
  algorithmStates?: [AlgorithmSnapshot, ...AlgorithmSnapshot[]];
  /**
   * Scalar slider selecting a zero-based snapshot.
   */
  stateSlider?: string;
  /**
   * Array displayed as both slots and a complete binary tree.
   */
  arrayId?: string;
  /**
   * Generate full deterministic heap-insertion snapshots from editable inputs. Starting values must form a min-heap.
   */
  heapInsertion?: {
    arraySlider: string;
    keySlider: string;
  };
  /**
   * Slider controlling transition duration in seconds.
   */
  motionSlider?: string;
  /**
   * Slider controlling block depth in data units.
   */
  depthSlider?: string;
  /**
   * ARRAY / STACK. Logical cell type. Mixed preserves primitive types without numeric coercion. 'string' shows a string quoted, as code would print it; 'text' shows it as is, for a cell that displays a value the string describes (a list such as [1, 2]).
   */
  itemType?: 'number' | 'character' | 'string' | 'text' | 'boolean' | 'empty' | 'mixed';
  /**
   * ARRAY. Draw string cells in double quotes (the default, as for a data structure holding strings). Set false when the cells are labels or status text rather than string values.
   */
  stringQuotes?: boolean;
  /**
   * ARRAY. Whether camera focus mode (the target toggle in the step player) follows this array's change highlights. Set false for arrays whose cells change on almost every step without being the point — e.g. status lines — so focus zooms onto what matters. Set 'always' for an array the changes are read against (the input string above a table of results): the whole of it stays in view whatever the camera follows.
   */
  focus?: true | false | 'always';
  /**
   * ARRAY / TENSOR / SYSTEM_DAG. Light up what changed when the scene's state changes (a slider or playback step), and let camera focus mode follow it. ARRAY (default true): a soft, breathing light around cells whose value changed. TENSOR (default false): the same light around cells whose value or text changed — opt in, since many tensors change wholesale when a slider moves. SYSTEM_DAG (default false): camera focus mode follows the pipes lit by activeExpr.
   */
  highlightStateChanges?: boolean;
  /**
   * ARRAY / STACK / GRAPH. Show small index tags attached to cells (a graph: to nodes). Defaults to true for arrays and graphs and false for stacks.
   */
  showIndices?: boolean;
  /**
   * GRAPH: how a node looks. 'point': a disc of nodeSize, its value shown outside (below). 'rect': a nodeWidth x nodeHeight block with nodeCornerRadius rounding (half the smaller side makes a full circle), its value inside.
   */
  nodeShape?: 'point' | 'rect';
  /**
   * GRAPH: diameter of a 'point' node, in data units. HEAP: diameter of a tree node (default 0.9).
   */
  nodeSize?: number;
  /**
   * GRAPH: width of a 'rect' node, in data units.
   */
  nodeWidth?: number;
  /**
   * GRAPH: height of a 'rect' node, in data units.
   */
  nodeHeight?: number;
  /**
   * GRAPH: corner rounding of a 'rect' node; half the smaller side gives a circle.
   */
  nodeCornerRadius?: number;
  /**
   * GRAPH: actions run, in order, when the learner clicks a node (a drag that orbits the view is not a click); idx and value are the clicked node's. Use it to let the learner select by clicking, e.g. set a slider to the node's index.
   */
  onClick?: {
    /**
     * setSlider: set `slider` to `valueExpr`. goToStep: go to the current scene's step with id `step` (or `stepExpr`). goToScene: open the lesson's scene with id `scene` (or `sceneExpr`); an empty or unknown id does nothing.
     */
    action: 'setSlider' | 'goToStep' | 'goToScene';
    /**
     * setSlider: the slider id.
     */
    slider?: string;
    /**
     * setSlider: the value, with idx and value bound.
     */
    valueExpr?: string;
    /**
     * goToStep: a step id of the current scene.
     */
    step?: string;
    /**
     * goToStep: an expression giving the step id, with idx and value bound.
     */
    stepExpr?: string;
    /**
     * goToScene: a scene id of this lesson, or '<lesson>#<scene>' for a scene of another lesson (draft/graph-algorithms#dijkstra).
     */
    scene?: string;
    /**
     * goToScene: an expression giving the scene id (as for scene), with idx and value bound.
     */
    sceneExpr?: string;
  }[];
  /**
   * GRAPH: lay the nodes out as a tree (or forest) from each node's parent, instead of positionExpr. Re-laid as nodes appear, so a growing tree stays tidy. Edges are still connectTo (usually indexExpr = the same parent expression).
   */
  treeLayout?: {
    /**
     * tidy: any tree, leaves evenly spaced and each parent centred over its children. binary: left/right children matter (sideExpr); nodes left to right in inorder, as a binary search tree is drawn. complete: heap slots (parentExpr ignored), level d spread across width. radial: root at the centre, one ring per depth. indented: an outline, one row per node in preorder, indented by depth.
     */
    type: 'tidy' | 'binary' | 'complete' | 'radial' | 'indented';
    /**
     * Parent of node idx (idx and value bound); -1 (or any non-node) makes it a root. Several roots make a forest. Not needed for 'complete'.
     */
    parentExpr?: string;
    /**
     * binary: which side of its parent node idx hangs on, 0 left or 1 right (idx and value bound).
     */
    sideExpr?: string;
    /**
     * Root position (radial: the centre; indented: the first row). Default [0, 0, 0].
     *
     * @minItems 3
     * @maxItems 3
     */
    origin?: [number, number, number];
    /**
     * Distance between neighbouring leaves (tidy, binary) or one indent (indented).
     */
    spacing?: number;
    /**
     * Distance between depths (radial: between rings; indented: between rows).
     */
    levelGap?: number;
    /**
     * complete: the width each level spreads across.
     */
    width?: number;
    /**
     * tidy, binary: 'horizontal' grows the tree left to right (root on the left, one column per depth, leaves down the rows); spacing is then between rows and levelGap between columns.
     */
    orientation?: 'vertical' | 'horizontal';
  };
  /**
   * GRAPH: thickness of a node, in data units: 0.22 matches an array cell's depth; 0 draws flat discs and blocks.
   */
  nodeDepth?: number;
  /**
   * ARRAY / DICT. Corner radius of each cell, in data units: rounded-rectangle cells instead of boxes. A dict's entries default to 0.2.
   */
  cellCornerRadius?: number;
  /**
   * ARRAY / DICT. The code expression this array shows, when its id cannot be it, e.g. "adj[u]" (ids cannot hold brackets). Pointing at that expression in the Code panel lights the array's title, and pointing at the array lights the expression. Default: the id.
   */
  codeSymbol?: string;
  /**
   * ARRAY / DICT. Math.js expression giving each cell's key, evaluated per cell with 'idx' and 'value' bound; the key is shown where an array shows its index, printed as Python would ('a', 3, (1, 2) for a tuple). A 'dict' element is an array with keys: its cells are the entries in insertion order. Example: "arrayAt(dataTable('trace', frame, 'keys'), idx)".
   */
  keyExpr?: string;
  /**
   * HEAP: centre of the tree view's root, in data units. Defaults to 3.2 above origin (the array's slot 0). A heap is a wrapper: an array under its id (origin, cellSize and the array options) and a graph under '<id>-tree' (treeOrigin, treeWidth, levelGap, nodeSize).
   *
   * @minItems 3
   * @maxItems 3
   */
  treeOrigin?: [number, number, number];
  /**
   * HEAP: width the tree view's levels spread across; level d splits it into 2^d equal places.
   */
  treeWidth?: number;
  /**
   * HEAP: vertical distance between tree levels, in data units.
   */
  levelGap?: number;
  /**
   * HEAP: title above the tree view. The tree is addressable as '<id>-tree' (markers, label wires and links can point at its slots).
   */
  treeLabel?: string;
  /**
   * ARRAY / GRAPH: when a value moves to another cell or node between states (a swap, a heap's sift, a pop moving the last value to the front), glide it there over animationMs instead of redrawing it in place. Index tags, markers and links belong to the cell and stay. Not for wrapped arrays (arrayColumns). HEAP: always on.
   */
  animateMoves?: boolean;
  /**
   * ARRAY / GRAPH / HEAP (with animateMoves): identity of the value in each cell, with idx and value bound, so a value that moves is animated as a move. Optional: without it, values are matched between states (equal values may swap identities, which looks the same).
   */
  idExpr?: string;
  /**
   * HEAP: colour of the tree edge from slot idx to its parent, with idx and value bound; a non-empty colour also lights the edge (e.g. the pair a sift is comparing).
   */
  edgeColorExpr?: string;
  /**
   * HEAP: default colour of the tree edges.
   */
  edgeColor?: string;
  /**
   * ARRAY / GRAPH / HEAP (with animateMoves): how long a moved value takes to glide to its new cell, in ms; 0 jumps.
   */
  animationMs?: number;
  /**
   * GRAPH: a short tag on each node's top-right corner, part of the node (it moves with it), with 'idx' and 'value' bound: a number, or a string such as concat('r', arrayAt(rank, idx)). Empty or null shows none, so a node can have one and its neighbour not.
   */
  badgeExpr?: string;
  /**
   * GRAPH: where a node's value is written: inside the node, outside (below) it, or not at all. 'auto' is outside for points and inside for rects.
   */
  valueLabel?: 'auto' | 'inside' | 'outside' | 'none';
  /**
   * GRAPH: a node's content as a row of cells, like a small array: a list of values per node, with 'idx' (the node) and 'value' bound, e.g. a B-tree node's keys. The node is as wide as its cells (nodeCellWidth each), writes one value per cell, and has a port under each gap (cells + 1) where child links can start (fromPortExpr).
   */
  nodeCellsExpr?: string;
  /**
   * GRAPH: width of one cell in a cell-row node (nodeCellsExpr), in data units.
   */
  nodeCellWidth?: number;
  /**
   * GRAPH: per cell of a cell-row node, with 'node', 'idx' (the cell) and 'value' bound; a truthy result draws that cell in the highlight gold.
   */
  cellHighlightExpr?: string;
  /**
   * GRAPH: how much connections bow, as a fraction of their length (0 is straight). Edges bow away from the graph's centre, so a pair of opposite edges never overlap.
   */
  edgeBend?: number;
  /**
   * ARRAY / DICT. Horizontal sequence or vertical stack (bottom to top). Vertical cells retain the same dimensions and have a compact 0.1 data-unit gap. A dict with 'vertical' stacks its entries down a column instead (first on top), each key to the left of its cell, title above. A stack is upright by default; 'horizontal' lays it on its side, closed on the left and pushing to the right.
   */
  arrayLayout?: 'horizontal' | 'vertical';
  /**
   * ARRAY ONLY. Cell value font size in CSS pixels.
   */
  fontSize?: number;
  /**
   * ARRAY ONLY. Index tag font size in CSS pixels, multiplied by the display label scale.
   */
  indexFontSize?: number;
  /**
   * ARRAY / STACK: boolean expression per cell with idx and value. EXPRESSION_LABEL: truthy highlights the label's row in its box, e.g. when a running total reaches its target. Evaluated on state changes.
   */
  highlightExpr?: string;
  /**
   * ARRAY ONLY. Per-cell color expression with idx and value, evaluated on state changes. Returns a CSS color string; an empty or invalid result falls back to highlightExpr/color. Use it to encode a logical state (e.g. ready, unacked, committed) per record.
   */
  colorExpr?: string;
  /**
   * STEP_MARKER: variable name displayed in the index badge.
   */
  indexName?: string;
  /**
   * STEP_MARKER: expression yielding a nonnegative integer index.
   */
  indexExpr?: string;
  /**
   * STEP_MARKER: identity of the indexed data sequence (not a visual object reference). Equal indices in this group share a badge.
   */
  indexGroup?: string;
  codeRef?: CodeRef;
  /**
   * EXPRESSION_LABEL ONLY. Expression returning LaTeX, shown in a KaTeX tooltip while hovering the label's row, e.g. the formula that produced its value with the numbers substituted. Write LaTeX inside single-quoted strings with single backslashes ('\text{total}'): their contents are kept literally. Evaluated on state changes.
   */
  tooltipExpr?: string;
  /**
   * EXPRESSION_LABEL: show a soft curved screen-space wire while hovering this label's row. Target a stable object id (or unique display name), including another expression label's id to link two labels, or an exact data-space position expression. Expressions update on state changes. Set `pinned` to show the wire from the start, as if the reader had pinned it. Give a list to connect one row to several targets, e.g. both values a comparison reads; each gets its own wire. ARRAY / STACK (needs an id): link each cell to the cell of another array it names, e.g. a deque of indices to the values they index. Each target needs object and indexExpr, evaluated per cell with 'idx' and 'value' bound; it may return one index or a list of them (one link each), and an index that is not a valid cell draws no link. A target may be the array itself: links within one row arch over it (forward) or under it (backward). A list links the cells to several arrays, each in its own colour. One toggle pins all of an array's links; `pinned` on any target shows them from the start.
   */
  connectTo?: ConnectTarget | [ConnectTarget, ...ConnectTarget[]];
  /**
   * ARRAY / STACK: owned index markers. The owner supplies cell positions, grouping identity and lifecycle; each marker supplies its index expression.
   */
  markers?: ArrayMarker[];
  /**
   * STACK: color of the owned growing container.
   */
  containerColor?: string;
  /**
   * STACK: text shown inside the empty container.
   */
  emptyText?: string;
  /**
   * STACK: show an owned top slot index marker; hidden automatically when empty.
   */
  showTop?: boolean;
  /**
   * SYSTEM_DAG: reusable nested blocks. Child positions are parent-local unless space is world or placement references another block.
   */
  blocks?: SystemBlock[];
  /**
   * SYSTEM_DAG: directed pipe connections, independent of containment. Flow feedback is allowed; placement references must be acyclic.
   */
  connections?: SystemConnection[];
  /**
   * SYSTEM_DAG: default physical pipe radius in scene units.
   */
  pipeRadius?: number;
  /**
   * SYSTEM_DAG: default corner radius for every block, in scene units (a block's own `cornerRadius` overrides it). 0 or absent gives square corners.
   */
  cornerRadius?: number;
  /**
   * ARRAY ONLY. Wrap the one-dimensional sequence into rows with this many columns; rows run downward.
   */
  arrayColumns?: number;
  /**
   * ARRAY ONLY. With arrayColumns, fit all wrapped rows into this total height. Cells and their text shrink vertically together.
   */
  arrayHeight?: number;
  /**
   * ARRAY ONLY. With arrayColumns, each cell's height in data units (default: scaled with the row pitch). The rest of each row's pitch, from arrayHeight, is space between rows. Example: arrayHeight 2.6 over two rows with arrayCellHeight 0.68 keeps normal cells and opens a 0.62 gap.
   */
  arrayCellHeight?: number;
  /**
   * ARRAY ONLY. Nonzero direction vector for the cell sequence, normalized before use. [1,0,0] is X, [0,1,0] is Y, [0,0,1] is Z. Overrides arrayLayout; cannot be combined with arrayColumns.
   *
   * @minItems 3
   * @maxItems 3
   */
  direction?: [number, number, number];
  /**
   * ARRAY ONLY. Distance between cell centers along direction; defaults to cellSize. Does not resize cell geometry.
   */
  arraySpacing?: number;
  /**
   * ARRAY ONLY. Hover a cell to keep it opaque and fade camera-facing cells in the same array to 20% opacity, including their text and highlights. Useful for depth stacks. Restores on pointer leave or drag. Default false.
   */
  hoverReveal?: boolean;
  [k: string]: unknown;
};
/**
 * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
 */
export type Color = string | [number, number, number];
/**
 * Position in data space as [x,y,z]. Used by point, sphere, cylinder, text.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3 = [number | string, number | string, number | string];
/**
 * Center position [x,y,z]. Used by sphere, ellipsoid, cylinder. Alias for position.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec31 = [number | string, number | string, number | string];
/**
 * Start point [x,y,z] for vectors, lines, cylinders.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec32 = [number | string, number | string, number | string];
/**
 * End point [x,y,z] for vectors, lines, cylinders.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec33 = [number | string, number | string, number | string];
/**
 * Origin point [x,y,z] for vectors. Alias for 'from'. Default: [0,0,0]. On tensor it is the lattice's near corner: [horizontal, vertical, normal] in the chosen 'plane'.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec34 = [number | string, number | string, number | string];
/**
 * 3D point [x,y,z] where each component can be a number or math.js expression string.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3OrExpr = [number | string, number | string, number | string];
/**
 * Per-axis ranges for a plane as [[aMin,aMax],[bMin,bMax]], in plane order.
 *
 * @minItems 2
 * @maxItems 2
 */
export type RangePlane = [[number, number], [number, number]];
/**
 * 3D axis ranges as [[xMin,xMax],[yMin,yMax],[zMin,zMax]].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Range3D1 = [[number, number], [number, number], [number, number]];
/**
 * Offset [dx,dy,dz] for label positioning relative to the element. Default: [0,0.3,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number8 = [number, number, number];
/**
 * Explicit position [x,y,z] for the label instead of auto-computed.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec35 = [number | string, number | string, number | string];
/**
 * Alias for 'position'. Point/text position [x,y,z].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec36 = [number | string, number | string, number | string];
/**
 * Normal vector [x,y,z] for plane element. Default: [0,1,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number9 = [number, number, number];
/**
 * Point on the plane [x,y,z] for plane element positioning. Default: [0,0,0].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number10 = [number, number, number];
/**
 * One connectTo target: for an expression label, an object (optionally one array cell) or a data-space position; for an array or stack, a cell of another array (object + indexExpr); for a graph, also a node of the same graph (indexExpr alone). For an array or stack, objectExpr instead names the target object per cell (a list of references to dicts), and without indexExpr points at the whole object.
 */
export type ConnectTarget =
  | {
      object: string;
      /**
       * For an array target, select its zero-based cell index. The wire meets the projected cell edge and stays clear of its value.
       */
      indexExpr?: string;
      /**
       * Show the wire without hovering. The reader can still unpin it.
       */
      pinned?: boolean;
      /**
       * How a link leaves when it goes from the state: a random lamp-like flicker, a fade, or at once. Default: flicker for an array or graph, none for a stack.
       */
      exit?: 'flicker' | 'fade' | 'none';
      /**
       * With exit flicker or fade: how long it takes, in ms; 0 means at once. Default: 300 for a fade, a random 450 to 950 for a flicker.
       */
      exitMs?: number;
      /**
       * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
       */
      color?: string | [number, number, number];
      /**
       * ARRAY / STACK cell links only: draw an arrowhead at the target end, for links with a direction (a cell pointing at the index it names).
       */
      arrow?: boolean;
      /**
       * ARRAY / STACK / GRAPH links only: per-link colour, evaluated with 'idx' and 'value' (the source cell or node) and 'to' (the target index); an empty result keeps `color`.
       */
      colorExpr?: string;
      /**
       * GRAPH links: per-edge bow, as a fraction of its length (0 draws a straight line), with 'idx', 'value' and 'to' bound. Overrides the graph's edgeBend; a non-number keeps it.
       */
      bendExpr?: string;
      /**
       * GRAPH links: the port of the source node the edge starts from, with 'idx', 'value', 'to' and 'slot' (the target's place in the list indexExpr returned) bound. A cell-row node has a port under each gap, so a B-tree child i uses "slot"; the edge then runs from that gap down to the child's top.
       */
      fromPortExpr?: string;
      /**
       * GRAPH links: [x, y, z] per edge, with 'idx', 'value' and 'to' bound. When finite, the edge is an arc of the circle round that point through its source node (the short way round), so nodes placed on a circle form a round loop. NaN means a normal edge.
       *
       * @minItems 3
       * @maxItems 3
       */
      arcCenterExpr?: [string, string, string];
      /**
       * ARRAY / STACK / GRAPH links only: per-link boolean; a highlighted link is drawn thicker and lit.
       */
      highlightExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: per-link line width in pixels, with 'idx', 'value' and 'to' bound (default 1.4, 3 when highlighted). A non-number keeps the default. E.g. "keyIndex(used, [idx, to]) >= 0 ? 1 : 3" draws the edges still in force thick.
       */
      widthExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: a short label at the link's midpoint, about half the size of node text, with 'idx', 'value' and 'to' bound. An empty string draws nothing.
       */
      labelExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links as dashed lines, to set one kind of link apart from another drawn solid (a DFS tree's back edges beside its tree edges).
       */
      dashed?: boolean;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links dashed, with the dashes moving towards the target: a value being carried from one cell to another (the disc[v] that an update writes into low[u]). Slower when the reader prefers reduced motion.
       */
      flow?: boolean;
    }
  | {
      /**
       * Target object id for each cell, with 'idx' and 'value' bound. Cells naming the same object share its link group.
       */
      objectExpr: string;
      /**
       * Optional: the target cell, as for `object` targets. Omit it to point at the whole object.
       */
      indexExpr?: string;
      /**
       * Show the links without hovering. The reader can still unpin them.
       */
      pinned?: boolean;
      /**
       * How a link leaves when it goes from the state: a random lamp-like flicker, a fade, or at once. Default: flicker for an array or graph, none for a stack.
       */
      exit?: 'flicker' | 'fade' | 'none';
      /**
       * With exit flicker or fade: how long it takes, in ms; 0 means at once. Default: 300 for a fade, a random 450 to 950 for a flicker.
       */
      exitMs?: number;
      /**
       * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
       */
      color?: string | [number, number, number];
      /**
       * Draw an arrowhead at the target end.
       */
      arrow?: boolean;
      /**
       * Per-link colour, with 'idx', 'value' and 'to' bound; an empty result keeps `color`.
       */
      colorExpr?: string;
      /**
       * Per-link boolean; a highlighted link is drawn thicker and lit.
       */
      highlightExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: per-link line width in pixels, with 'idx', 'value' and 'to' bound (default 1.4, 3 when highlighted). A non-number keeps the default. E.g. "keyIndex(used, [idx, to]) >= 0 ? 1 : 3" draws the edges still in force thick.
       */
      widthExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: a short label at the link's midpoint, about half the size of node text, with 'idx', 'value' and 'to' bound. An empty string draws nothing.
       */
      labelExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links as dashed lines, to set one kind of link apart from another drawn solid (a DFS tree's back edges beside its tree edges).
       */
      dashed?: boolean;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links dashed, with the dashes moving towards the target: a value being carried from one cell to another (the disc[v] that an update writes into low[u]). Slower when the reader prefers reduced motion.
       */
      flow?: boolean;
    }
  | {
      /**
       * @minItems 3
       * @maxItems 3
       */
      positionExpr: [string, string, string];
      /**
       * Show the wire without hovering. The reader can still unpin it.
       */
      pinned?: boolean;
    }
  | {
      /**
       * Target node index for each node, with 'idx' and 'value' bound; may return a list of indices (one link each).
       */
      indexExpr: string;
      /**
       * Show the links from the start.
       */
      pinned?: boolean;
      /**
       * How a link leaves when it goes from the state: a random lamp-like flicker, a fade, or at once. Default: flicker for an array or graph, none for a stack.
       */
      exit?: 'flicker' | 'fade' | 'none';
      /**
       * With exit flicker or fade: how long it takes, in ms; 0 means at once. Default: 300 for a fade, a random 450 to 950 for a flicker.
       */
      exitMs?: number;
      color?: Color;
      /**
       * Draw an arrowhead at the target end.
       */
      arrow?: boolean;
      /**
       * Per-link colour with 'idx', 'value' and 'to' bound; an empty result keeps `color`.
       */
      colorExpr?: string;
      /**
       * GRAPH links: per-edge bow, as a fraction of its length (0 draws a straight line), with 'idx', 'value' and 'to' bound. Overrides the graph's edgeBend; a non-number keeps it.
       */
      bendExpr?: string;
      /**
       * GRAPH links: the port of the source node the edge starts from, with 'idx', 'value', 'to' and 'slot' (the target's place in the list indexExpr returned) bound. A cell-row node has a port under each gap, so a B-tree child i uses "slot"; the edge then runs from that gap down to the child's top.
       */
      fromPortExpr?: string;
      /**
       * GRAPH links: [x, y, z] per edge, with 'idx', 'value' and 'to' bound. When finite, the edge is an arc of the circle round that point through its source node (the short way round), so nodes placed on a circle form a round loop. NaN means a normal edge.
       *
       * @minItems 3
       * @maxItems 3
       */
      arcCenterExpr?: [string, string, string];
      /**
       * Per-link boolean; a highlighted link is drawn thicker and lit.
       */
      highlightExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: per-link line width in pixels, with 'idx', 'value' and 'to' bound (default 1.4, 3 when highlighted). A non-number keeps the default. E.g. "keyIndex(used, [idx, to]) >= 0 ? 1 : 3" draws the edges still in force thick.
       */
      widthExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: a short label at the link's midpoint, about half the size of node text, with 'idx', 'value' and 'to' bound. An empty string draws nothing.
       */
      labelExpr?: string;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links as dashed lines, to set one kind of link apart from another drawn solid (a DFS tree's back edges beside its tree edges).
       */
      dashed?: boolean;
      /**
       * ARRAY / STACK / GRAPH links: draw this entry's links dashed, with the dashes moving towards the target: a value being carried from one cell to another (the disc[v] that an update writes into low[u]). Slower when the reader prefers reduced motion.
       */
      flow?: boolean;
    };
/**
 * 3D vector as [x,y,z] numeric array.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number11 = [number, number, number];
/**
 * 3D axis ranges as [[xMin,xMax],[yMin,yMax],[zMin,zMax]].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Range3D2 = [[number, number], [number, number], [number, number]];
/**
 * One shape of a structure diagram, by kind.
 */
export type StructureShape =
  | StructureValue
  | StructureText
  | StructureBox
  | StructureGroup
  | StructureArray
  | StructureString
  | StructureSet
  | StructureStack
  | StructureQueue
  | StructureDeque
  | StructureMatrix
  | StructureTable
  | StructureMap
  | StructureList
  | StructureTree
  | StructureHeap
  | StructureTrie
  | StructureGraph
  | StructureSequence
  | StructureDecision;
/**
 * A semantic emphasis: accent (the focus), good (found, done), warn (being examined), bad (rejected, conflict), info, muted (discarded, out of range).
 */
export type StructureTone = 'accent' | 'good' | 'warn' | 'bad' | 'muted' | 'info';
/**
 * What a cell, node or field shows: a scalar (shown as text; null shows as ∅), {"tex": "..."} for a typeset expression, {"text": "..."}, or a whole shape nested in it.
 */
export type StructureContent =
  | (string | number | boolean | null)
  | {
      tex: string;
    }
  | {
      text: string | number | boolean | null;
    }
  | StructureShape;
/**
 * An element of an array-like shape: a bare value, an object naming it, or a whole shape nested in its cell. Name elements that move or change (id) so a later state can follow them; unnamed ones are named by position (arr.0).
 */
export type StructureItem =
  | (string | number | boolean | null)
  | {
      id?: string;
      value?: StructureContent;
      tex?: string;
      tone?: StructureTone;
      /**
       * A small caption over the cell.
       */
      label?: string;
      /**
       * List nodes only: compartments (key, val, next…) instead of one value.
       */
      fields?: StructureField[];
    }
  | StructureShape;
/**
 * A tree node: a bare value, or {value, children} (binary trees may use left/right; null keeps an empty side).
 */
export type StructureTreeNode =
  | (string | number | boolean | null)
  | {
      id?: string;
      value?: StructureContent;
      tone?: StructureTone;
      children?: (StructureTreeNode | null)[];
      left?: StructureTreeNode | null;
      right?: StructureTreeNode | null;
      /**
       * Trie: a word ends here (drawn with a double ring).
       */
      end?: boolean;
    };
/**
 * One step of a sequence diagram: a message {from, to, text, type}, a note {note, over} or a fragment {fragment, label, messages, else}.
 */
export type StructureSequenceStep =
  | {
      id?: string;
      from: string;
      /**
       * Its own lifeline for a message to itself.
       */
      to: string;
      /**
       * The label on the arrow: a call `name(args)`, a reply its value.
       */
      text?: string;
      /**
       * sync: a call (default); async: a signal; return: the reply; create: makes the receiver.
       */
      type?: 'sync' | 'async' | 'return' | 'create';
      tone?: StructureTone;
    }
  | {
      id?: string;
      /**
       * A comment, in a dog-eared box.
       */
      note: string;
      /**
       * The lifeline it sits over, or the two it spans.
       */
      over: string | [string] | [string, string];
      tone?: StructureTone;
    }
  | {
      id?: string;
      fragment: 'alt' | 'opt' | 'loop' | 'par' | 'break' | 'critical';
      /**
       * The guard, in brackets: [estimate ≥ limit], [for each key].
       */
      label?: string;
      messages: StructureSequenceStep[];
      /**
       * alt's other operands, each with its guard ([else]).
       */
      else?: {
        label?: string;
        messages?: StructureSequenceStep[];
      }[];
      tone?: StructureTone;
    };
/**
 * A question {question, branches} or a leaf {choose, time, space, why, best}.
 */
export type StructureDecisionNode =
  | {
      id?: string;
      /**
       * A short question about the input or the constraints, ending in ?
       */
      question: string;
      /**
       * @minItems 1
       * @maxItems 6
       */
      branches:
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ]
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ]
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ]
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ]
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ]
        | [
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            },
            {
              /**
               * The answer that takes this branch: yes, no, n ≤ 10⁴, sorted, …
               */
              label: string;
              then: StructureDecisionNode;
            }
          ];
      tone?: StructureTone;
    }
  | {
      id?: string;
      /**
       * The approach (algorithm, data structure) to use.
       */
      choose: string;
      /**
       * Its time complexity: O(n log n).
       */
      time?: string;
      /**
       * Its space complexity: O(1).
       */
      space?: string;
      /**
       * A few words on why it fits this branch.
       */
      why?: string;
      /**
       * The one to pick for the problem at hand.
       */
      best?: boolean;
      tone?: StructureTone;
    };
/**
 * 3D axis ranges as [[xMin,xMax],[yMin,yMax],[zMin,zMax]].
 *
 * @minItems 3
 * @maxItems 3
 */
export type Range3D3 = [[number, number], [number, number], [number, number]];
/**
 * 3D vector as [x,y,z] numeric array.
 *
 * @minItems 3
 * @maxItems 3
 */
export type Vec3Number12 = [number, number, number];

/**
 * Multi-scene lesson format with a 'scenes' array.
 */
export interface LessonFormat {
  /**
   * Lesson title displayed in the UI header. Example: "Eigenvalues & Eigenvectors".
   */
  title: string;
  /**
   * Built-in visual templates available to scenes with matching elements, e.g. ["habitats/rotating-drum"]. Omit or use an empty list for Scientific only.
   */
  'import-visual'?: VisualTemplate[];
  /**
   * Domain library names to import from static/domains/<name>/index.js. These register additional math functions available in expressions. Example: ["astrodynamics"].
   */
  import?: string[];
  glossary?: Glossary;
  /**
   * Automatic glossary matching for the whole lesson: a glossary key, term or alias at least this many characters long is linked at its first appearance in each paragraph (list items, table rows and headings each count as one), without an explicit marker (longest match wins; all-caps acronyms match their exact case only). Defaults to 2 when absent; set 0 to turn automatic matching off so only explicit {{glossary:KEY}} markers are linked.
   */
  glossaryMatchThreshold?: number;
  knowledgeGraph?: KnowledgeGraph;
  /**
   * When true, marks the lesson as containing native JavaScript expressions (IIFEs, loops) that require user trust approval before execution. Default: false.
   */
  unsafe?: boolean;
  /**
   * Human-readable explanation of why this lesson uses unsafe JS, shown in the trust dialog. Example: "This lesson uses scene-level reusable functions with IIFE loops."
   */
  unsafeExplanation?: string;
  data?: DataTable;
  /**
   * Root-level proof(s) visible across all scenes. Can be a single proof object or an array of proofs.
   */
  proof?: Proof | Proof[];
  /**
   * Array of scenes in the lesson. Each scene has its own 3D elements, steps, camera, and optional proof.
   *
   * @minItems 1
   */
  scenes: [Scene, ...Scene[]];
  /**
   * Display-only source files in the Code dock. Never executed.
   */
  codeFiles?: CodeFile[];
  /**
   * Directed, authored transformations from one implementation in codeFiles to another (recursive → memoized, BFS → greedy, …). Together they form a directed graph over implementations, not a sequence: any number may leave or reach the same code, and cycles are allowed. Offered from the code in hand by Type along's Derivations, and from Alternatives when the two sides are joined by one. See docs/code-derivations.md.
   */
  codeDerivations?: CodeDerivation[];
}
/**
 * Lesson-wide glossary. Layered over the glossaries of imported domains; a lesson entry wins on a shared key.
 */
export interface Glossary {
  [k: string]: GlossaryEntry;
}
/**
 * One glossary term. The key it is stored under is what an explicit {{glossary:KEY}} marker names.
 */
export interface GlossaryEntry {
  /**
   * Display name shown as the tooltip title. Defaults to the key. Example: "Gaussian RBF kernel".
   */
  term?: string;
  /**
   * Other spellings that resolve to this term, both for explicit markers and automatic matching. Example: ["radial basis function", "Gaussian kernel"].
   */
  aliases?: string[];
  /**
   * Definition shown in the tooltip. Markdown with KaTeX math via $inline$ and $$display$$, rendered like scene markdown.
   */
  markdown?: string;
  /**
   * Message sent to the AI chat by the tooltip's Ask AI button. Defaults to asking the AI to explain the term in the context of the lesson.
   */
  prompt?: string;
}
/**
 * Optional knowledge graph for the Knowledge Graph Explorer: the concepts this lesson teaches and typed, directed relations between them. Concepts are identified ONLY by their explicit id — two lessons using the same id describe the same concept and are merged in the global graph; labels and glossary aliases never merge anything. Lessons without this block are unaffected.
 */
export interface KnowledgeGraph {
  /**
   * Concept id of what this lesson is mainly about. The default focus whenever nothing more specific applies: a scene/step no concept refers to, a tie between concepts at one place, switching the graph to Local scope, or the global graph's starting point. Defaults to the first concept.
   */
  mainConcept?: string;
  /**
   * @deprecated
   * Deprecated alias of mainConcept, still accepted. Use mainConcept.
   */
  focus?: string;
  /**
   * Concepts this lesson teaches or relies on.
   */
  concepts?: KnowledgeConcept[];
  /**
   * Directed, typed relations. Both ends must be concept ids defined in this lesson or another lesson; relations never create concepts.
   */
  relations?: KnowledgeRelation[];
}
/**
 * One concept node.
 */
export interface KnowledgeConcept {
  /**
   * Stable, globally unique concept id, conventionally namespaced: "dsa.stack". Reuse the same id in every lesson that teaches the concept.
   */
  id: string;
  /**
   * Display name. Example: "Monotonic Deque".
   */
  label: string;
  /**
   * Concept kind, used for colour: problem, data-structure, technique, invariant, analysis (others are drawn neutrally).
   */
  category?: string;
  /**
   * Other names of the concept, shown in its details and found by the graph's search, such as the function that solves a problem ("erase_overlaps") or its LeetCode number.
   *
   * @maxItems 24
   */
  aliases?: string[];
  /**
   * Short markdown definition (KaTeX allowed). Overrides the linked glossary entry.
   */
  definition?: string;
  /**
   * Key of this lesson's glossary entry that defines the concept — an explicit link, never inferred from the label.
   */
  glossary?: string;
  /**
   * Where in this lesson the concept is taught; each becomes a navigation button.
   */
  refs?: KnowledgePlaceRef[];
}
/**
 * A place in the lesson: scene index and optional step index (0-based; step -1 or omitted = the scene's base view).
 */
export interface KnowledgePlaceRef {
  scene: number;
  step?: number;
  /**
   * Short label for the navigation button.
   */
  label?: string;
  /**
   * This place is mainly about this concept: the graph shows it there, ahead of the others that point at the same place. One per place.
   */
  main?: boolean;
}
/**
 * A directed relation read as "source <type> target".
 */
export interface KnowledgeRelation {
  /**
   * Concept id the relation starts from.
   */
  source: string;
  /**
   * Concept id the relation points to.
   */
  target: string;
  /**
   * Relation type. Known types: prerequisite-of, specializes, part-of, uses, maintains, solves, analyzed-by, measured-by, related-to. Use prerequisite-of only for genuine learning prerequisites.
   */
  type: string;
  /**
   * Why the relation holds (markdown).
   */
  description?: string;
}
/**
 * Lesson-level data tables shared across all scenes. Accessible via dataTable('tableName', rowIndex, 'column') in expressions, or a whole column as a list via dataTable('tableName', 'column').
 */
export interface DataTable {
  [k: string]:
    | {
        [k: string]: unknown;
      }[]
    | {
        [k: string]: unknown;
      };
}
/**
 * A step-by-step mathematical proof or derivation displayed in the proof panel.
 */
export interface Proof {
  /**
   * Unique proof ID for stable navigation state persistence across scene switches.
   */
  id?: string;
  /**
   * Proof title displayed in the panel header. Example: "Bayes' Theorem Derivation".
   */
  title: string;
  /**
   * Goal statement rendered with renderKaTeX. Use $...$ or $$...$$ delimiters for math — bare LaTeX renders as plain text. Example (display math): "$$P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$$". Example (prose): "Show that $P(A|B) = \\frac{P(B|A)P(A)}{P(B)}$".
   */
  goal?: string;
  /**
   * Proof technique shown as a colored badge. 'derivation' is hidden (no badge shown).
   */
  technique?:
    | 'direct'
    | 'contradiction'
    | 'contrapositive'
    | 'cases'
    | 'induction'
    | 'strongInduction'
    | 'wellOrdering'
    | 'construction'
    | 'nonConstructive'
    | 'counterexample'
    | 'exhaustion'
    | 'equivalence'
    | 'invariant'
    | 'probabilistic'
    | 'existence'
    | 'uniqueness'
    | 'derivation';
  /**
   * Tooltip text explaining why this technique was chosen. Shown on hover over the technique badge.
   */
  techniqueHint?: string;
  /**
   * Subject domain of the proof ("physics", "algebra", "calculus", "quantum", "statistics", …). Free-form, not enumerated. Read by the Function Analysis page as `mathDomain` context: it is the signal that decides whether e.g. negative time is exploration or nonsense, which the CAS's purely mathematical domain can never know. Set on standalone proofs under proofs/domains/.
   */
  domain?: string;
  /**
   * Scene step to navigate to when viewing the proof goal. Integer for step index, or 'sceneIdx:stepIdx' string. Enables bidirectional sync between proof and scene navigation.
   */
  sceneStep?: number | string;
  /**
   * System prompt for the AI when discussing this proof. Provides context about the proof for the chat tutor.
   */
  prompt?: string;
  /**
   * Array of proof steps rendered sequentially.
   *
   * @minItems 1
   */
  steps: [ProofStep, ...ProofStep[]];
}
/**
 * A single step in a mathematical proof.
 */
export interface ProofStep {
  /**
   * Optional stable proof-step ID for references, context, and future navigation/state features.
   */
  id?: string;
  /**
   * Step type displayed as a badge. Common values: 'step', 'definition', 'axiom', 'theorem', 'lemma', 'assumption', 'substitution', 'simplification', 'conclusion'. Default: 'step'.
   */
  type?: string;
  /**
   * Step label/title. Example: "Apply definition of conditional probability".
   */
  label: string;
  /**
   * LaTeX math expression rendered via KaTeX in display mode. Example: "P(A|B) = \\frac{P(A \\cap B)}{P(B)}". Can include highlight spans via \\htmlClass{hl-name}{content}.
   */
  math?: string;
  /**
   * Short justification text rendered below the math. Supports inline KaTeX. Example: "By the multiplication rule".
   */
  justification?: string;
  /**
   * Longer explanation rendered as markdown below the justification. For additional context.
   */
  explanation?: string;
  /**
   * System prompt hint for the AI when this proof step is active. Provides step-specific teaching guidance for the chat tutor.
   */
  prompt?: string;
  /**
   * Tags displayed as small badges on the step. Example: ["algebra", "key-insight"].
   */
  tags?: string[];
  /**
   * Named highlight regions in the math expression. Keys match \\htmlClass{hl-<name>}{...} spans in the math field.
   */
  highlights?: {
    [k: string]: ProofHighlight;
  };
  /**
   * Scene step to sync to when this proof step is active. Integer for step index in current scene, or 'sceneIdx:stepIdx' for cross-scene.
   */
  sceneStep?: number | string;
  /**
   * Optional semantic graph for this step. Contains either a successfully derived graph or an error record explaining why derivation failed.
   */
  semanticGraph?:
    | {
        /**
         * Semantic graph JSON (nodes + edges) used by the Mermaid renderer and the interactive info panel. See schemas/semantic-graph.schema.json. Produced by scripts/latex_to_graph.py.
         */
        graph: {
          [k: string]: unknown;
        };
      }
    | {
        /**
         * Diagnostic record attached by the server when auto-derivation failed. Surfaced in the Math dock view so the user can see why a graph is missing.
         */
        error: {
          /**
           * 'parse_failed' — parser returned no graph (unsupported construct). 'parse_crashed' — parser raised an exception.
           */
          reason: 'parse_failed' | 'parse_crashed';
          /**
           * Human-readable explanation of the failure.
           */
          message: string;
          /**
           * The original LaTeX source that failed to parse.
           */
          math?: string;
        };
      };
}
/**
 * Highlight configuration for a named region in proof math expressions.
 */
export interface ProofHighlight {
  /**
   * Highlight color. Default: 'cyan'.
   */
  color?:
    | 'cyan'
    | 'yellow'
    | 'green'
    | 'orange'
    | 'magenta'
    | 'red'
    | 'blue'
    | 'pink'
    | 'white'
    | 'gray'
    | 'gold'
    | 'silver'
    | 'purple'
    | 'teal'
    | 'lime';
  /**
   * Tooltip and annotation text for the highlight. Shown on hover and click.
   */
  label?: string;
}
/**
 * A single scene within a lesson, containing 3D elements and optional steps.
 */
export interface Scene {
  /**
   * Stable scene id for deeplinking (the `sc=` param). Resolution is id → slug(title) → index, so an explicit id keeps a share/AI-jump link valid even when the title changes. Kebab-case recommended.
   */
  id?: string;
  /**
   * Scene title displayed in the navigation dock. Example: "$P(A)$ — Prior".
   */
  title: string;
  /**
   * Short description of the scene shown below the title. Supports markdown.
   */
  description?: string;
  /**
   * Markdown content for the explanation/documentation panel. Supports KaTeX math via $inline$ and $$display$$ delimiters.
   */
  markdown?: string;
  /**
   * System prompt for the AI chat tutor in this scene. Tells the AI what/how to teach. Example: "You are a patient tutor helping a student understand Bayes' theorem..."
   */
  prompt?: string;
  /**
   * Live companion to 'prompt'. Expression evaluated each time the learner messages the AI; its string result is added to the tutor's context as authoritative live state (e.g. the current simulation snapshot). Unlike other *Expr fields it does not replace 'prompt': the static prompt carries teaching guidance, promptExpr carries what is true right now.
   */
  promptExpr?: string;
  range?: Range3D;
  scale?: Vec3Number;
  camera?: Camera;
  /**
   * Named camera presets rendered as clickable buttons. Example: Overview, Face On, Iso.
   */
  views?: View[];
  /**
   * Reusable scene-level functions callable from expressions. Registered in the math.js sandbox.
   */
  functions?: SceneFunction[];
  data?: DataTable1;
  visualBindings?: VisualBindings;
  starfield?: Starfield;
  /**
   * Base scene elements rendered when the scene loads (before any steps).
   */
  elements?: Element[];
  /**
   * Incremental steps that add/remove elements and sliders. Navigated with Next/Prev.
   */
  steps?: Step[];
  /**
   * Proof(s) associated with this scene. Displayed in the proof panel.
   */
  proof?: Proof | Proof[];
  /**
   * Auto-play duration in milliseconds for the base scene (before step 0). Default: 3000.
   */
  duration?: number;
  stepPlayback?: StepPlayback;
  /**
   * Regenerate named data tables from sandboxed expressions using current scene inputs. Saved data rows remain inspectable defaults.
   */
  tableBindings?: {
    table: string;
    rowsExpr: string;
  }[];
  codeRef?: CodeRef4;
}
/**
 * Initial camera position and target for this scene.
 */
export interface Camera {
  position?: Vec3Number1;
  target?: Vec3Number2;
  up?: Vec3Number3;
}
/**
 * Named camera preset shown as a clickable button.
 */
export interface View {
  /**
   * Button label. Example: "Overview", "Face On".
   */
  name: string;
  /**
   * Tooltip text describing this view.
   */
  description?: string;
  position?: Vec3Number4;
  /**
   * Dynamic camera position as expression triplet [xExpr,yExpr,zExpr]. Evaluated each frame in data space.
   *
   * @minItems 3
   * @maxItems 3
   */
  positionExpr?: [string, string, string];
  target?: Vec3Number5;
  /**
   * Dynamic camera target as expression triplet [xExpr,yExpr,zExpr]. Evaluated each frame in data space.
   *
   * @minItems 3
   * @maxItems 3
   */
  targetExpr?: [string, string, string];
  up?: Vec3Number6;
  /**
   * Element ID (or list of candidate IDs — the live one is tracked) to follow with the camera. The camera tracks the element's animated position.
   */
  follow?: string | [string, ...string[]];
  offset?: Vec3Number7;
  /**
   * Axis indices for angle-lock camera mode.
   */
  angleLockAxis?: number[];
  /**
   * Element IDs defining the angle-lock direction vector.
   */
  angleLockDirection?: string[];
  /**
   * Element IDs defining the angle-lock reference vector.
   */
  angleLockVector?: string[];
}
/**
 * Reusable function registered in the math.js sandbox. Can be called from any expression in the scene.
 */
export interface SceneFunction {
  /**
   * Function name usable in expressions. Example: "hx" allows calling hx() in expressions.
   */
  name: string;
  /**
   * Function argument names. Example: ["mode"] for a function that takes one argument.
   */
  args?: string[];
  /**
   * Function body as a math.js expression or IIFE JavaScript string. For complex logic, use an IIFE: "(()=>{...})()". Requires 'unsafe: true' at lesson level.
   */
  expr: string;
}
/**
 * Scene-level data tables. Override lesson-level tables with the same name.
 */
export interface DataTable1 {
  [k: string]:
    | {
        [k: string]: unknown;
      }[]
    | {
        [k: string]: unknown;
      };
}
/**
 * Override default visual element IDs for this scene.
 */
export interface VisualBindings {
  [k: string]: string;
}
/**
 * Background starfield configuration for space-themed scenes.
 */
export interface Starfield {
  /**
   * Whether starfield is visible. Default: true.
   */
  enabled?: boolean;
  /**
   * Number of star particles. Default: 900.
   */
  count?: number;
  /**
   * Inner radius of the star shell. Default: auto-calculated from scene range.
   */
  radiusMin?: number;
  /**
   * Outer radius of the star shell. Default: auto-calculated from scene range.
   */
  radiusMax?: number;
  /**
   * Star particle size. Default: 2.1.
   */
  size?: number;
  /**
   * Star opacity. Default: 0.9.
   */
  opacity?: number;
  /**
   * Twinkle intensity 0-1. Default: 0.25.
   */
  twinkle?: number;
  /**
   * Star color as hex string. Default: '#d9e6ff'.
   */
  color?: string;
}
/**
 * Material shader configuration for 3D objects (sphere, cylinder, polygon, parametric_surface).
 */
export interface Shader {
  /**
   * Three.js material type. 'basic': no lighting; 'phong': Phong shading (default); 'standard': PBR material.
   */
  type?: 'basic' | 'phong' | 'standard';
  /**
   * Phong shininess exponent. Higher = sharper specular. Default: 40.
   */
  shininess?: number;
  /**
   * Emissive (self-glow) color as hex string. Example: "#112344".
   */
  emissive?: string;
  /**
   * Specular highlight color as hex string. Example: "#99b5eb".
   */
  specular?: string;
  /**
   * Whether the material writes to the depth buffer. Set false for transparent overlapping objects.
   */
  depthWrite?: boolean;
  /**
   * Whether the material tests against the depth buffer.
   */
  depthTest?: boolean;
  /**
   * When true, this mesh keeps its own material opacity instead of being scaled by the global planeOpacity display control.
   */
  ignorePlaneOpacity?: boolean;
  /**
   * Use flat shading instead of smooth. Gives a faceted look.
   */
  flatShading?: boolean;
  /**
   * PBR roughness 0-1 (standard material only). Default: 0.85.
   */
  roughness?: number;
  /**
   * PBR metalness 0-1 (standard material only). Default: 0.08.
   */
  metalness?: number;
}
/**
 * Trail effect configuration for animated_vector. Shows a fading trail behind the moving tip.
 */
export interface Trail {
  /**
   * Trail color as hex string. Defaults to the element color.
   */
  color?: string;
  /**
   * Trail opacity. Default: 1.
   */
  opacity?: number;
  /**
   * Trail line width. Default: 1.
   */
  width?: number;
  /**
   * Maximum number of trail points stored. Default: 200.
   */
  length?: number;
}
/**
 * Optional attached rectangular panels for animated_vector, useful for stylized spacecraft solar arrays.
 */
export interface VectorPanels {
  /**
   * Panel color as hex string.
   */
  color?: string;
  /**
   * Panel opacity.
   */
  opacity?: number;
  /**
   * Panel length measured outward from the vector base.
   */
  length?: number;
  /**
   * Panel width measured along the vector direction.
   */
  width?: number;
  /**
   * Panel thickness.
   */
  thickness?: number;
  /**
   * Gap between the vector body and the first panel segment.
   */
  gap?: number;
  /**
   * Number of rectangular panel segments per side. Use 2 for four total panels.
   */
  segments?: number;
  /**
   * Optional render order override for the panel meshes.
   */
  renderOrder?: number;
}
/**
 * Regular polygon configuration. When present, generates vertices automatically instead of using explicit vertices array.
 */
export interface RegularPolygon {
  /**
   * Number of sides. Can be an expression string for animated polygons. Example: "N" (slider-driven).
   */
  n?: number | string;
  /**
   * Circumradius. Can be an expression string. Default: 1.
   */
  radius?: number | string;
  /**
   * Center position [x,y,z]. Components can be expression strings. Default: [0,0,0].
   *
   * @minItems 3
   * @maxItems 3
   */
  center?: [number | string, number | string, number | string];
  /**
   * Rotation angle in radians. Can be an expression string. Default: 0.
   */
  rotation?: number | string;
  /**
   * Plane in which the polygon is generated. Default: "xy".
   */
  plane?: 'xy' | 'xz' | 'yz';
}
/**
 * Filled region between curves for animated_curve elements.
 */
export interface FillRegion {
  /**
   * Optional ID for the fill region, used for referencing in remove directives.
   */
  id?: string;
  /**
   * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
   */
  color?: string | [number, number, number];
  /**
   * Fill opacity. Can be expression string. Default: 0.35.
   */
  opacity?: number | string;
  /**
   * Math.js expression for upper boundary curve.
   */
  above?: string;
  /**
   * Math.js expression for lower boundary curve.
   */
  below?: string;
  /**
   * Math.js expression for right boundary.
   */
  rightOf?: string;
  /**
   * Math.js expression for left boundary.
   */
  leftOf?: string;
  /**
   * Outline width for the fill region.
   */
  outlineWidth?: number | string;
  /**
   * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
   */
  outlineColor?: string | [number, number, number];
  /**
   * Outline opacity.
   */
  outlineOpacity?: number | string;
}
export interface AlgorithmSnapshot {
  entities: {
    [k: string]: {
      value: number;
    };
  };
  arrays: {
    [k: string]: string[];
  };
  variables: {
    [k: string]: {
      value: number;
      reference?: {
        array: string;
      };
    };
  };
  relations: {
    id: string;
    from: string;
    to: string;
    kind: string;
  }[];
  execution: {
    phase: string;
    operands: string[];
  };
}
/**
 * EXPRESSION_LABEL: the source line behind this value. Its row gets a </> button that opens the Code tab there. Use lineExpr to follow the line that last assigned the value.
 */
export interface CodeRef {
  /**
   * ID of a lesson codeFiles entry.
   */
  file?: string;
  /**
   * Expression returning a codeFiles ID. Overrides file when present.
   */
  fileExpr?: string;
  /**
   * One-based source line to open in the Code tab.
   */
  line?: number;
  /**
   * Expression returning a one-based source line. Overrides line when present.
   */
  lineExpr?: string;
  /**
   * SCENE / STEP codeRef. Expression returning the call-site lines of the calls still waiting to return, outermost first (e.g. [11, 8, 8] for backtrack(0) and two recursive calls). The Code tab keeps an arrow from each to callEntryLine until that call returns, deeper calls bowing further out. Needs callEntryLine.
   */
  callsExpr?: string;
  /**
   * SCENE / STEP codeRef. The line a call made from a callsExpr line lands on: the called function's first line.
   */
  callEntryLine?: number;
  /**
   * SCENE / STEP codeRef. Expression returning the values the calls just made returned, keyed by each call's source text without spaces (e.g. {"h(start)": 6}). The Code tab shows each beside its call on the line and when the call is pointed at; a call with no entry shows nothing.
   */
  returnsExpr?: string;
  /**
   * SCENE / STEP codeRef. Values for names in the code that the run's table does not record as columns, each an expression over the scene's data (e.g. {"n": "5", "indegree": "dataTable('kahn', frame, 'indeg')"}). The Code tab reads them, with the scene's one-row input table, when it watches an expression or marks a condition ✅ / ❌; they win over a recorded column of the same name (for a run that records `i` as something other than the code's i).
   */
  codeNames?: {
    [k: string]: string;
  };
}
export interface ArrayMarker {
  /**
   * Uses the same marker component as a standalone step_marker.
   */
  type?: 'step_marker';
  /**
   * STEP_MARKER: variable name displayed in the index badge.
   */
  indexName: string;
  /**
   * STEP_MARKER: expression yielding a nonnegative integer index.
   */
  indexExpr: string;
  /**
   * Optional: what the badge shows after 'indexName =' instead of the index, e.g. the value at that cell ("temps[stack[-1]] = 74"). The index still places the marker; a value marker gets its own row rather than merging names with markers on the same cell.
   */
  valueExpr?: string;
  /**
   * Color as hex string '#rrggbb' (or '#rrggbbaa' with alpha) or RGB array [r,g,b] with components 0-1.
   */
  color?: string | [number, number, number];
  /**
   * Math.js boolean expression controlling visibility. Element is visible when expression evaluates to truthy. Example: "orbitImpactT(1) >= 0".
   */
  visibleExpr?: string;
}
export interface SystemBlock {
  id: string;
  label: string;
  kind?: 'group' | 'service' | 'database' | 'broker' | 'processor' | 'worker' | 'gateway' | 'client' | 'store';
  /**
   * Width, height, and depth in scene data units.
   *
   * @minItems 3
   * @maxItems 3
   */
  size: [number, number, number];
  position?: Vec3Number11;
  space?: 'local' | 'world';
  placement?: SystemPlacement;
  color?: Color;
  opacity?: number;
  valueExpr?: string;
  text?: string;
  textExpr?: string;
  ports?: SystemPort[];
  blocks?: SystemBlock[];
  connections?: SystemConnection[];
  /**
   * Existing AlgeBench elements contained by this block, in block-local coordinates.
   */
  elements?: Element[];
  /**
   * Optional gap above this platform front surface for children with local positions. Child depth and local z offset are added; world and relative placement remain explicit.
   */
  childElevation?: number;
  codeRef?: CodeRef1;
  /**
   * Truthy expression that marks this block as focused (cyan rim and glow), independent of connection activity. Use it to show where a selected concept or component lives.
   */
  highlightExpr?: string;
  /**
   * Expression giving the block's color (a CSS color string), re-evaluated on state changes. Use it for a component's state: e.g. grey while a node is down, amber while it is cut off. Focus (highlightExpr or a Code tab selection) still wins. An empty or invalid result falls back to color.
   */
  colorExpr?: string;
  /**
   * Rounded corners for this block, in scene units: the face, its rim and glow follow the rounded outline. Clamped to half the shorter side. Overrides the diagram's `cornerRadius`; 0 gives square corners.
   */
  cornerRadius?: number;
  /**
   * Additional source locations represented by this block. Selecting any of these lines (or the codeRef line) in the Code tab focuses the block.
   */
  codeLinks?: CodeRef2[];
}
export interface SystemPlacement {
  relativeTo: string;
  side?: 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';
  gap?: number;
  offset?: Vec3Number11;
}
export interface SystemPort {
  id: string;
  side: 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';
  /**
   * Normalized position along a side; zero is its center.
   */
  offset?: number;
  color?: Color;
}
export interface SystemConnection {
  id: string;
  from: SystemEndpoint;
  to: SystemEndpoint;
  route?: 'orthogonal' | 'straight';
  via?: SystemWaypoint[];
  color?: Color;
  activeColor?: Color;
  /**
   * An active flow changes color without changing pipe radius.
   */
  activeExpr?: string;
  /**
   * Expression giving which way the flow pulse travels while the pipe is active: 'forward' (from -> to), 'backward', 'both' or 'none'. Re-evaluated on state changes; overrides `direction` for the animation only. Arrowheads follow `direction`, so pair it with direction 'none' for a link whose traffic changes direction. An invalid result keeps `direction`.
   */
  directionExpr?: string;
  /**
   * Expression giving the pipe's resting color (a CSS color string), re-evaluated on state changes; activeColor still wins while the flow is active. Use it for a link's state: e.g. red while a network partition cuts it, grey while an endpoint is down. An empty or invalid result falls back to color.
   */
  colorExpr?: string;
  /**
   * Pipe radius in scene data units, not a camera-scaled line width.
   */
  radius?: number;
  direction?: 'forward' | 'backward' | 'both' | 'none';
  label?: string;
}
export interface SystemEndpoint {
  block: string;
  port?: string;
  side?: 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';
  /**
   * Route into a containing block rather than away from its boundary.
   */
  inside?: boolean;
}
export interface SystemWaypoint {
  position: Vec3Number11;
  relativeTo?: string;
  space?: 'local' | 'world';
}
/**
 * Optional source location for this block.
 */
export interface CodeRef1 {
  /**
   * ID of a lesson codeFiles entry.
   */
  file?: string;
  /**
   * Expression returning a codeFiles ID. Overrides file when present.
   */
  fileExpr?: string;
  /**
   * One-based source line to open in the Code tab.
   */
  line?: number;
  /**
   * Expression returning a one-based source line. Overrides line when present.
   */
  lineExpr?: string;
  /**
   * SCENE / STEP codeRef. Expression returning the call-site lines of the calls still waiting to return, outermost first (e.g. [11, 8, 8] for backtrack(0) and two recursive calls). The Code tab keeps an arrow from each to callEntryLine until that call returns, deeper calls bowing further out. Needs callEntryLine.
   */
  callsExpr?: string;
  /**
   * SCENE / STEP codeRef. The line a call made from a callsExpr line lands on: the called function's first line.
   */
  callEntryLine?: number;
  /**
   * SCENE / STEP codeRef. Expression returning the values the calls just made returned, keyed by each call's source text without spaces (e.g. {"h(start)": 6}). The Code tab shows each beside its call on the line and when the call is pointed at; a call with no entry shows nothing.
   */
  returnsExpr?: string;
  /**
   * SCENE / STEP codeRef. Values for names in the code that the run's table does not record as columns, each an expression over the scene's data (e.g. {"n": "5", "indegree": "dataTable('kahn', frame, 'indeg')"}). The Code tab reads them, with the scene's one-row input table, when it watches an expression or marks a condition ✅ / ❌; they win over a recorded column of the same name (for a run that records `i` as something other than the code's i).
   */
  codeNames?: {
    [k: string]: string;
  };
}
export interface CodeRef2 {
  /**
   * ID of a lesson codeFiles entry.
   */
  file?: string;
  /**
   * Expression returning a codeFiles ID. Overrides file when present.
   */
  fileExpr?: string;
  /**
   * One-based source line to open in the Code tab.
   */
  line?: number;
  /**
   * Expression returning a one-based source line. Overrides line when present.
   */
  lineExpr?: string;
  /**
   * SCENE / STEP codeRef. Expression returning the call-site lines of the calls still waiting to return, outermost first (e.g. [11, 8, 8] for backtrack(0) and two recursive calls). The Code tab keeps an arrow from each to callEntryLine until that call returns, deeper calls bowing further out. Needs callEntryLine.
   */
  callsExpr?: string;
  /**
   * SCENE / STEP codeRef. The line a call made from a callsExpr line lands on: the called function's first line.
   */
  callEntryLine?: number;
  /**
   * SCENE / STEP codeRef. Expression returning the values the calls just made returned, keyed by each call's source text without spaces (e.g. {"h(start)": 6}). The Code tab shows each beside its call on the line and when the call is pointed at; a call with no entry shows nothing.
   */
  returnsExpr?: string;
  /**
   * SCENE / STEP codeRef. Values for names in the code that the run's table does not record as columns, each an expression over the scene's data (e.g. {"n": "5", "indegree": "dataTable('kahn', frame, 'indeg')"}). The Code tab reads them, with the scene's one-row input table, when it watches an expression or marks a condition ✅ / ❌; they win over a recorded column of the same name (for a run that records `i` as something other than the code's i).
   */
  codeNames?: {
    [k: string]: string;
  };
}
/**
 * An incremental step that adds/removes elements and configures sliders.
 */
export interface Step {
  /**
   * Stable step id for deeplinking (the `st=` param). Resolution is id → slug(title) → index, so an explicit id keeps a share/AI-jump link valid even when the title changes. Kebab-case recommended.
   */
  id?: string;
  /**
   * Step title shown in the dock and caption bar. Supports KaTeX. Example: "$P(A)$ — Prior".
   */
  title: string;
  /**
   * Step description shown in the caption overlay. Supports markdown and KaTeX.
   */
  description?: string;
  /**
   * Per-step system prompt override for the AI chat tutor.
   */
  prompt?: string;
  /**
   * Elements to add in this step. Each element must have a 'type' field.
   */
  add?: Element[];
  /**
   * Directives to hide elements or sliders from previous steps.
   */
  remove?: RemoveDirective[];
  /**
   * Slider definitions added in this step. Sliders create interactive parameters for expressions.
   */
  sliders?: Slider[];
  camera?: Camera1;
  /**
   * Info overlay panels displayed during this step.
   */
  info?: InfoOverlay[];
  range?: Range3D2;
  virtualTime?: VirtualTime;
  /**
   * Proof(s) introduced at this step.
   */
  proof?: Proof | Proof[];
  /**
   * Auto-play duration in milliseconds for this step. Default: 3000.
   */
  duration?: number;
  /**
   * Short caption text displayed in the step caption bar. Overrides auto-generated caption from title.
   */
  caption?: string;
  /**
   * Optional expression returning markdown for the step caption. Re-evaluated on navigation and slider changes. Falls back to description if evaluation fails.
   */
  descriptionExpr?: string;
  structure?: StructureDiagram;
  /**
   * More illustrations of the step, as many as it needs, each a structure diagram like `structure` with its own title and caption, and optionally a type (state, sequence, flow). Drawn on the Illustration tab after the standard ones (the structure and the recipe), in this order.
   */
  illustrations?: StructureDiagram1[];
  codeRef?: CodeRef3;
}
/**
 * Directive to hide elements or sliders. Use {id: '*'} to hide all elements, {type: 'slider'} to remove all sliders, or {id: 'some_id'} to hide a specific element.
 */
export interface RemoveDirective {
  /**
   * Element ID to hide, or '*' to hide all elements.
   */
  id?: string;
  /**
   * Remove by type. Use 'slider' to remove all sliders, 'info' to remove info overlays, or an element type name.
   */
  type?: string;
}
/**
 * Interactive slider that creates a named parameter usable in math.js expressions. `kind: "tensor"` makes one slider hold a whole matrix: `shape` gives its dimensions, `default` a nested table, and `min`/`max`/`step` apply to every cell. In expressions the id is then a matrix: `wq[row + 1, col + 1]`, `x * wq`, `size(wq)`.
 */
export interface Slider {
  /**
   * Slider ID used as variable name in expressions. Example: 'pA' creates a variable pA. Must be a valid math.js identifier.
   */
  id: string;
  /**
   * 'scalar' (default) is one number on one track. 'tensor' is a lattice of numbers edited cell by cell: the panel shows a grid the shape of 'shape', and hovering a cell opens that cell's slider.
   */
  kind?: 'scalar' | 'tensor';
  /**
   * TENSOR ONLY. Dimensions of the value, [rows, cols] or [n]. Required when kind is 'tensor'.
   *
   * @minItems 1
   * @maxItems 2
   */
  shape?: [number] | [number, number];
  /**
   * Display label for the slider. Supports KaTeX. Example: "$P(A)$". Defaults to the id.
   */
  label?: string;
  /**
   * Minimum slider value.
   */
  min: number;
  /**
   * Maximum slider value.
   */
  max: number;
  /**
   * Step increment for the slider. Default: 0.1.
   */
  step?: number;
  /**
   * Initial value. A number for a scalar slider (default: midpoint of min and max). For a tensor slider, a nested table matching 'shape' (e.g. [[0,0],[3,0]]) or a flat row-major list; cells outside [min, max] are clamped.
   */
  default?: number | unknown[];
  /**
   * Whether the slider auto-animates (shows play/pause button). Default: false.
   */
  animate?: boolean;
  /**
   * Animation mode. 'loop': repeats 0→1→0→1; 'once': plays 0→1 then stops; 'bounce': triangle wave 0→1→0. Default: 'loop'.
   */
  animateMode?: 'loop' | 'once' | 'bounce';
  /**
   * Whether animated slider starts playing automatically. Default: true.
   */
  autoplay?: boolean;
  /**
   * Animation cycle duration in milliseconds. Default: 3000.
   */
  duration?: number;
  /**
   * If true, previous slider state is snapshotted for undo on backward navigation.
   */
  reset?: boolean;
  /**
   * Expression to format the displayed slider value. Evaluated via the standard expression engine (math.js / JS fallback). Example: "dataTable('capsules', s5_capsule, 'name')" displays the capsule name instead of a numeric index.
   */
  valueExpr?: string;
  /**
   * SCALAR ONLY. Expression giving the minimum, re-evaluated whenever a slider moves. Narrows within the declared [min, max] envelope: a result outside it is clamped to it, and 'min' stays the fallback when the expression is absent or does not yield a finite number. Declare the widest range you want reachable.
   */
  minExpr?: string;
  /**
   * SCALAR ONLY. Expression giving the maximum, re-evaluated whenever a slider moves. Bounds a selector by the thing it indexes into — maxExpr: "tfHeads() - 1" keeps the slider from addressing a head the configuration does not have, so no element downstream has to guard against one. Narrows within the declared [min, max] envelope -- a result outside it is clamped, because the readout reserves its width from the declared pair and a wider live range would resize the track. 'max' stays the fallback when the expression is absent or non-finite. Declare the widest range you want reachable. A value the range excludes is remembered and restored when the range widens again.
   */
  maxExpr?: string;
}
/**
 * Camera override for this step. Animates to this position when navigating to the step.
 */
export interface Camera1 {
  position?: Vec3Number1;
  target?: Vec3Number2;
  up?: Vec3Number3;
}
/**
 * Info panel overlay displayed during a step.
 */
export interface InfoOverlay {
  /**
   * Unique overlay ID for removal. Example: "main_info".
   */
  id: string;
  /**
   * Markdown content with KaTeX support. Slider values can be interpolated with {{sliderId}}. Example: "### $P(A)$\n$P(A) = {{pA}}$".
   */
  content: string;
  /**
   * Screen position for the overlay. Default: 'top-left'.
   */
  position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center';
  /**
   * Alias for 'position'. Prefer 'position' in new scenes.
   */
  pos?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center';
  /**
   * If true, overlay persists across steps until explicitly removed. Default: false.
   */
  keep?: boolean;
  /**
   * Optional short title shown in the overlay/drawer header (KaTeX supported). Falls back to the first line of `content`, ellipsized. Example: "Bayes' rule".
   */
  title?: string;
  /**
   * Math.js expression, re-evaluated as sliders change: while falsy the overlay is hidden and takes no place. Lets a playback step reveal its overlays one at a time, e.g. "dataTable('proof', frame, 'stage') >= 4".
   */
  visibleExpr?: string;
}
/**
 * Virtual time expression that replaces the default wall-clock 't' variable.
 */
export interface VirtualTime {
  /**
   * Math.js expression producing the virtual time value. Use slider IDs. Example: "tau*T" where tau is a slider.
   */
  expr: string;
}
/**
 * The step's own illustration, for a step with no code file of its own or one whose picture differs from its file's: drawn first on the Code panel's Illustration tab while the step is shown, and previewed on its row in the scene tree.
 */
export interface StructureDiagram {
  /**
   * Names this illustration, unique across every lesson, whatever its place or content becomes (docs/visual-identity.md). Written by scripts/stamp_visual_ids.py or the lesson's builder, never by hand.
   */
  id?: string;
  /**
   * What kind of picture it is, in a word: state, sequence, flow, decision, comparison, timeline… Any name; shown as a tag beside the title. It does not change how the diagram is drawn.
   */
  type?: string;
  title?: string;
  caption?: string;
  /**
   * What the symbols in the figure stand for, a short key under the caption: ["n: the words in the list"], or {"n": "the words in the list"}.
   */
  legend?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | {
        [k: string]: string;
      };
  /**
   * How the top-level items are arranged (default column).
   */
  layout?: 'row' | 'column' | 'grid';
  gap?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end';
  columns?: number;
  /**
   * @minItems 1
   */
  items: [StructureShape, ...StructureShape[]];
  /**
   * Visual Cue: the elements shown from the start, before the learner's code reveals any (the inputs the problem gives). Everything else appears as the coach reveals it.
   */
  given?: string[];
  /**
   * Relationships drawn as routed arrows between any two addressed elements; from/to may list several (one-to-many).
   */
  links?: StructureLink[];
  /**
   * Named pointers (i, lo, mid, head) pointing at an element from a side.
   */
  pointers?: StructurePointer[];
  /**
   * A span of elements from one to another: a bracket under it (default), a dashed box around it, or a shade behind it.
   */
  ranges?: StructureRange[];
  /**
   * Emphasis on elements: fill (tint the element) or outline (a ring around it).
   */
  highlights?: StructureHighlight[];
}
/**
 * A named scalar: label = [value]. A variable, a target, a running total.
 */
export interface StructureValue {
  kind: 'value';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  value?: StructureContent;
  tex?: string;
}
/**
 * Free text or a typeset expression, unframed.
 */
export interface StructureText {
  kind: 'text';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  text?: string | number | boolean | null;
  tex?: string;
  size?: 'sm' | 'md' | 'lg';
}
/**
 * A block: a title, an optional second line, optional field compartments. shape: rect, round (default), pill, circle.
 */
export interface StructureBox {
  kind: 'box';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  title?: StructureContent;
  text?: string;
  shape?: 'rect' | 'round' | 'pill' | 'circle';
  fields?: StructureField[];
  dir?: 'row' | 'column';
}
/**
 * A compartment of a box or list node, addressed as owner.field (its id, else its name).
 */
export interface StructureField {
  id?: string;
  /**
   * Shown small above the value (once, as a legend, on a list).
   */
  name?: string;
  value?: StructureContent;
  tone?: StructureTone;
}
/**
 * Arranges shapes: a row, a column, or a grid (items placed by at: [col, row]). frame draws a dashed container with its title. Shapes in a group keep their own top-level addresses.
 */
export interface StructureGroup {
  kind: 'group';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items: StructureShape[];
  layout?: 'row' | 'column' | 'grid';
  gap?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end';
  frame?: boolean;
  title?: string;
  columns?: number;
}
/**
 * Cells in a row (dir: column to stack them), sized to the widest value; positions underneath.
 */
export interface StructureArray {
  kind: 'array';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
  /**
   * Show positions under the cells: true from 0, a number to start from it, false for none.
   */
  indices?: boolean | number;
  dir?: 'row' | 'column';
}
/**
 * A string as character cells: text, or items.
 */
export interface StructureString {
  kind: 'string';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  text?: string;
  items?: StructureItem[];
  /**
   * Show positions under the cells: true from 0, a number to start from it, false for none.
   */
  indices?: boolean | number;
}
/**
 * Unordered members as chips in an outline.
 */
export interface StructureSet {
  kind: 'set';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
}
/**
 * Items bottom first; drawn open at the top with 'top' at the last.
 */
export interface StructureStack {
  kind: 'stack';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
}
/**
 * Items front first, in a tube: out at the front, in at the back.
 */
export interface StructureQueue {
  kind: 'queue';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
}
/**
 * Like a queue, open both ways at both ends.
 */
export interface StructureDeque {
  kind: 'deque';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
}
/**
 * A grid of cells, addressed m.row.col (and m.row for a row).
 */
export interface StructureMatrix {
  kind: 'matrix';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  rows: StructureItem[][];
  rowLabels?: string[];
  colLabels?: string[];
  indices?: boolean;
}
/**
 * A database table: columns (with keys and partitions marked), rows, and "…" for rows or columns not drawn — only as much of the table as the point needs. Rows are t.row (their id, else position), cells t.row.column (the column's name).
 */
export interface StructureTable {
  kind: 'table';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  /**
   * The columns, left to right: a name, or {name, key}; "…" for columns not drawn.
   */
  columns?: (
    | string
    | {
        name: string;
        /**
         * The key it is: pk (primary key), fk (foreign key), unique, index, partition (partition key) or sort (sort/clustering key).
         */
        key?: 'pk' | 'fk' | 'unique' | 'index' | 'partition' | 'sort';
      }
  )[];
  /**
   * The rows: a list of cells in column order (none for a "…" column), or {id, cells, tone}; "…" for rows not drawn.
   */
  rows: (
    | ('…' | '...')
    | (string | number | boolean | null)[]
    | {
        id?: string;
        cells?: (string | number | boolean | null)[];
        tone?: StructureTone;
        more?: true;
      }
  )[];
  /**
   * The column whose values group the rows into partitions (default: a column keyed partition).
   */
  partitionBy?: string;
}
/**
 * A hash map / dictionary, drawn as a titled table (its label is the title): rows of key → value, addressed m.<key> (m.<key>.key, m.<key>.value). A value may be a nested shape.
 */
export interface StructureMap {
  kind: 'map';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  entries?: {
    id?: string;
    key: StructureContent;
    value?: StructureContent;
    tone?: StructureTone;
  }[];
  /**
   * column (default): rows of key → value; row: entries side by side, key over value.
   */
  dir?: 'row' | 'column';
  /**
   * The two column names (default key, value), or false for none.
   */
  header?: [string, string] | false;
}
/**
 * A linked list, nodes left to right; doubly adds prev arrows (and head/tail labels by default). null: false drops the ∅ terminator.
 */
export interface StructureList {
  kind: 'list';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
  doubly?: boolean;
  head?: boolean | string;
  tail?: boolean | string;
  null?: boolean;
}
/**
 * A rooted tree from its root node; binary keeps left and right apart (a search tree reads sorted).
 */
export interface StructureTree {
  kind: 'tree';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  root?: StructureTreeNode;
  binary?: boolean;
}
/**
 * A binary heap drawn as its tree from the array order (children of i at 2i+1, 2i+2); elements addressed by index.
 */
export interface StructureHeap {
  kind: 'heap';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  items?: StructureItem[];
}
/**
 * A trie from its words (nodes addressed by prefix: t.ca; the root t.root), or from an explicit root.
 */
export interface StructureTrie {
  kind: 'trie';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  words?: string[];
  root?: StructureTreeNode;
}
/**
 * Vertices and edges. layout: layered (default), circle, grid (vertices placed by at), row. Edges as {from, to, weight} or [from, to, weight].
 */
export interface StructureGraph {
  kind: 'graph';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  nodes: (
    | (string | number)
    | {
        id: string;
        label?: StructureContent;
        tone?: StructureTone;
        /**
         * @minItems 2
         * @maxItems 2
         */
        at?: [number, number];
      }
  )[];
  edges?: (
    | [string | number, string | number]
    | [string | number, string | number, string | number]
    | {
        from: string | number;
        to: string | number;
        weight?: string | number | boolean | null;
        label?: string;
        tone?: StructureTone;
        line?: 'solid' | 'dashed' | 'dotted';
        directed?: boolean;
      }
  )[];
  directed?: boolean;
  layout?: 'layered' | 'circle' | 'grid' | 'row';
  dir?: 'down' | 'right';
  /**
   * How vertices are drawn: circles (default, for values) or rounded boxes as wide as each name (modules, functions, tasks). Long names get boxes either way.
   */
  shape?: 'circle' | 'box';
}
/**
 * A UML sequence diagram: lifelines left to right, messages top to bottom in time order. Calls draw solid with a filled head, signals solid with an open head, replies and creations dashed; a call opens an activation bar on its receiver until the receiver's reply. Notes are comments over lifelines; fragments (alt, opt, loop, par, break, critical) frame the messages they hold.
 */
export interface StructureSequence {
  kind: 'sequence';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  /**
   * The lifelines, left to right in the order they first take part.
   *
   * @maxItems 16
   */
  participants:
    | []
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ]
    | [
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        },
        {
          id: string;
          /**
           * Shown in its head: an object as `name: Type`, an actor by its role.
           */
          name?: string;
          /**
           * object (a box, the default) or actor (a stick figure: a person or an outside system).
           */
          type?: 'object' | 'actor';
          tone?: StructureTone;
        }
      ];
  /**
   * In time order: messages, notes and fragments.
   */
  messages: StructureSequenceStep[];
  /**
   * Number the calls and signals (1:, 2:, …; replies are not numbered). Default true.
   */
  numbered?: boolean;
}
/**
 * A decision tree for choosing among approaches, drawn top down: questions in boxes, each branch labelled with the answer that takes it, leaves as cards naming the approach with its time and space complexity and why; the best leaf is marked.
 */
export interface StructureDecision {
  kind: 'decision';
  /**
   * The shape's address. Unique in the diagram; elements inside are addressed under it (cache.a.value).
   */
  id?: string;
  /**
   * A caption above the shape (a value's name, to its left).
   */
  label?: string;
  /**
   * Where the label goes: above (default) or to the left, level with the first row; left keeps the space above free for links.
   */
  labelAt?: 'top' | 'left';
  /**
   * A small note below the shape.
   */
  note?: string;
  /**
   * The function in the code this part of the diagram draws (two_sum). Type along's Visual Cue shows only the parts for the function being typed, with those that name no function; the Structure tab shows them all.
   */
  function?: string;
  tone?: StructureTone;
  /**
   * In a grid group: [column, row].
   *
   * @minItems 2
   * @maxItems 2
   */
  at?: [number, number];
  /**
   * In a grid group: [columns, rows] it spans.
   *
   * @minItems 2
   * @maxItems 2
   */
  span?: [number, number];
  root: StructureDecisionNode;
}
export interface StructureLink {
  /**
   * This connection's own id, so it can be referred to (and revealed in Visual Cue) apart from what it joins; default its kind and position (link-0, pointer-0, range-0). Must not name a shape or element.
   */
  id?: string;
  from: string | [string, ...string[]];
  to: string | [string, ...string[]];
  label?: string;
  tone?: StructureTone;
  line?: 'solid' | 'dashed' | 'dotted';
  arrow?: 'end' | 'start' | 'both' | 'none';
  route?: 'auto' | 'straight' | 'curved' | 'orthogonal';
  fromSide?: 'top' | 'bottom' | 'left' | 'right';
  toSide?: 'top' | 'bottom' | 'left' | 'right';
}
export interface StructurePointer {
  /**
   * This connection's own id, so it can be referred to (and revealed in Visual Cue) apart from what it joins; default its kind and position (link-0, pointer-0, range-0). Must not name a shape or element.
   */
  id?: string;
  /**
   * An address: a shape id, then its elements (cache.a.value, list.n2, m.1.2, arr.0).
   */
  to: string;
  label: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  tone?: StructureTone;
}
export interface StructureRange {
  /**
   * This connection's own id, so it can be referred to (and revealed in Visual Cue) apart from what it joins; default its kind and position (link-0, pointer-0, range-0). Must not name a shape or element.
   */
  id?: string;
  /**
   * An address: a shape id, then its elements (cache.a.value, list.n2, m.1.2, arr.0).
   */
  from: string;
  /**
   * An address: a shape id, then its elements (cache.a.value, list.n2, m.1.2, arr.0).
   */
  to?: string;
  label?: string;
  tone?: StructureTone;
  side?: 'top' | 'bottom' | 'left' | 'right';
  style?: 'bracket' | 'box' | 'shade';
}
export interface StructureHighlight {
  targets: string | [string, ...string[]];
  tone?: StructureTone;
  style?: 'fill' | 'outline';
}
/**
 * A declarative diagram of the data structures a piece of code works on (docs/structure-diagrams.md). Authors say what to draw and how it relates; the engine decides geometry, routing and styling.
 */
export interface StructureDiagram1 {
  /**
   * Names this illustration, unique across every lesson, whatever its place or content becomes (docs/visual-identity.md). Written by scripts/stamp_visual_ids.py or the lesson's builder, never by hand.
   */
  id?: string;
  /**
   * What kind of picture it is, in a word: state, sequence, flow, decision, comparison, timeline… Any name; shown as a tag beside the title. It does not change how the diagram is drawn.
   */
  type?: string;
  title?: string;
  caption?: string;
  /**
   * What the symbols in the figure stand for, a short key under the caption: ["n: the words in the list"], or {"n": "the words in the list"}.
   */
  legend?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | {
        [k: string]: string;
      };
  /**
   * How the top-level items are arranged (default column).
   */
  layout?: 'row' | 'column' | 'grid';
  gap?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end';
  columns?: number;
  /**
   * @minItems 1
   */
  items: [StructureShape, ...StructureShape[]];
  /**
   * Visual Cue: the elements shown from the start, before the learner's code reveals any (the inputs the problem gives). Everything else appears as the coach reveals it.
   */
  given?: string[];
  /**
   * Relationships drawn as routed arrows between any two addressed elements; from/to may list several (one-to-many).
   */
  links?: StructureLink[];
  /**
   * Named pointers (i, lo, mid, head) pointing at an element from a side.
   */
  pointers?: StructurePointer[];
  /**
   * A span of elements from one to another: a bracket under it (default), a dashed box around it, or a shade behind it.
   */
  ranges?: StructureRange[];
  /**
   * Emphasis on elements: fill (tint the element) or outline (a ring around it).
   */
  highlights?: StructureHighlight[];
}
/**
 * Overrides the scene codeRef while this step is shown, e.g. a step that plays its own data table: the Code panel follows this file and line instead.
 */
export interface CodeRef3 {
  /**
   * ID of a lesson codeFiles entry.
   */
  file?: string;
  /**
   * Expression returning a codeFiles ID. Overrides file when present.
   */
  fileExpr?: string;
  /**
   * One-based source line to open in the Code tab.
   */
  line?: number;
  /**
   * Expression returning a one-based source line. Overrides line when present.
   */
  lineExpr?: string;
  /**
   * SCENE / STEP codeRef. Expression returning the call-site lines of the calls still waiting to return, outermost first (e.g. [11, 8, 8] for backtrack(0) and two recursive calls). The Code tab keeps an arrow from each to callEntryLine until that call returns, deeper calls bowing further out. Needs callEntryLine.
   */
  callsExpr?: string;
  /**
   * SCENE / STEP codeRef. The line a call made from a callsExpr line lands on: the called function's first line.
   */
  callEntryLine?: number;
  /**
   * SCENE / STEP codeRef. Expression returning the values the calls just made returned, keyed by each call's source text without spaces (e.g. {"h(start)": 6}). The Code tab shows each beside its call on the line and when the call is pointed at; a call with no entry shows nothing.
   */
  returnsExpr?: string;
  /**
   * SCENE / STEP codeRef. Values for names in the code that the run's table does not record as columns, each an expression over the scene's data (e.g. {"n": "5", "indegree": "dataTable('kahn', frame, 'indeg')"}). The Code tab reads them, with the scene's one-row input table, when it watches an expression or marks a condition ✅ / ❌; they win over a recorded column of the same name (for a run that records `i` as something other than the code's i).
   */
  codeNames?: {
    [k: string]: string;
  };
}
/**
 * General discrete state player bound to an existing integer slider. No algorithm knowledge.
 */
export interface StepPlayback {
  slider: string;
  intervalMs?: number;
  /**
   * Show a playback speed selector (0.25× to 4× of intervalMs).
   */
  speedControl?: boolean;
}
/**
 * The code this scene executes: the file (or a per-state fileExpr) and the active line (or lineExpr). The Code panel follows that file when it changes and marks the line only there. Without it, an open file's activeLineExpr applies.
 */
export interface CodeRef4 {
  /**
   * ID of a lesson codeFiles entry.
   */
  file?: string;
  /**
   * Expression returning a codeFiles ID. Overrides file when present.
   */
  fileExpr?: string;
  /**
   * One-based source line to open in the Code tab.
   */
  line?: number;
  /**
   * Expression returning a one-based source line. Overrides line when present.
   */
  lineExpr?: string;
  /**
   * SCENE / STEP codeRef. Expression returning the call-site lines of the calls still waiting to return, outermost first (e.g. [11, 8, 8] for backtrack(0) and two recursive calls). The Code tab keeps an arrow from each to callEntryLine until that call returns, deeper calls bowing further out. Needs callEntryLine.
   */
  callsExpr?: string;
  /**
   * SCENE / STEP codeRef. The line a call made from a callsExpr line lands on: the called function's first line.
   */
  callEntryLine?: number;
  /**
   * SCENE / STEP codeRef. Expression returning the values the calls just made returned, keyed by each call's source text without spaces (e.g. {"h(start)": 6}). The Code tab shows each beside its call on the line and when the call is pointed at; a call with no entry shows nothing.
   */
  returnsExpr?: string;
  /**
   * SCENE / STEP codeRef. Values for names in the code that the run's table does not record as columns, each an expression over the scene's data (e.g. {"n": "5", "indegree": "dataTable('kahn', frame, 'indeg')"}). The Code tab reads them, with the scene's one-row input table, when it watches an expression or marks a condition ✅ / ❌; they win over a recorded column of the same name (for a run that records `i` as something other than the code's i).
   */
  codeNames?: {
    [k: string]: string;
  };
}
export interface CodeFile {
  id: string;
  /**
   * Id of one of the lesson's proofs: this file is its proof text, the proof told in plain words line by line, to read and type along (language `proof`, path `….proof`). Its sections carry the ids of the proof's steps (`proof-goal` for the goal), which links each line and its step both ways. A proof with no such file gets one generated on demand.
   */
  proof?: string;
  path: string;
  language?: string;
  source: string;
  /**
   * Expression returning a one-based active line or array of simultaneously active lines. Evaluated on lesson navigation and slider changes, not every frame. Zero or an empty array clears the markers.
   */
  activeLineExpr?: string;
  locations?: {
    line: number;
    scene: string;
    step: string;
    snapshot?: number;
    label?: string;
  }[];
  marks?: {
    line: number;
    startColumn: number;
    endColumn: number;
    color?: 'gold' | 'blue' | 'green' | 'pink';
  }[];
  /**
   * Lines whose text follows the lesson's sliders in one scene: the Code tab shows the expression's text in place of the authored line while that scene is open (the statement setting an isolation level, as the selected database writes it). One line each, so line numbers never move; the authored text shows elsewhere, and when the expression gives none.
   */
  lineTexts?: {
    line: number;
    /**
     * The scene id it applies to.
     */
    scene: string;
    /**
     * Expression returning the line's text.
     */
    textExpr: string;
  }[];
  /**
   * Buttons offered when a listed line is selected in the Code tab. Each sets lesson sliders; string values are expressions evaluated in the current scene scope (e.g. 'frame + 1'). Use for 'Crash at this line' style what-if controls.
   */
  lineActions?: {
    line: number;
    label: string;
    /**
     * Scene id this action applies to; omitted applies to every scene that has the sliders.
     */
    scene?: string;
    set: {
      [k: string]: number | string;
    };
  }[];
  /**
   * The code's teaching structure: consecutive line ranges, each a step of the idea with a short title. The Code tab can show them, switched by icons in its title bar: plain code, titles only, titles over blocks the size of the hidden code, or titles over the code, and the tutor elaborates on a section rather than on loose lines. Ranges are ordered and do not overlap; lines outside every section are left as they are.
   */
  sections?: {
    id: string;
    /**
     * What this part of the code does, in a few words ("Mark every node new").
     */
    title: string;
    /**
     * First line, one-based.
     */
    from: number;
    /**
     * Last line, inclusive.
     */
    to: number;
    /**
     * Guidance that stands without the code: what this part must achieve, for a learner who has not seen it yet.
     */
    hint?: string;
    /**
     * What the tutor is asked when the learner asks about this section; the section's code and the current state are sent with it.
     */
    prompt?: string;
  }[];
  /**
   * Groups of functions that solve the same problem in different ways, for Type along's Alternatives view: a learner on any member's code can set it beside another member, or beside their own code, and have the tutor compare the approaches. A group is declared once, in any file; its members may be in other files. The view is offered, with its count, only on code that is a member of a group.
   */
  alternatives?: {
    id: string;
    /**
     * The problem every member solves, in a few words ("Detect a cycle").
     */
    title: string;
    /**
     * What the tutor should bring out when comparing two members: the trade-offs that matter, what each handles that another doesn't.
     */
    prompt?: string;
    /**
     * @minItems 2
     */
    members: [
      {
        /**
         * The code file's id; omitted for the file declaring the group.
         */
        file?: string;
        /**
         * The top-level function's name, as its def writes it.
         */
        function: string;
        /**
         * The approach in a few words, shown in the pickers ("DFS with three states").
         */
        label: string;
        /**
         * One or two sentences on how it works and what it costs, for the tutor.
         */
        approach?: string;
        /**
         * When to choose it over the others.
         */
        when?: string;
      },
      {
        /**
         * The code file's id; omitted for the file declaring the group.
         */
        file?: string;
        /**
         * The top-level function's name, as its def writes it.
         */
        function: string;
        /**
         * The approach in a few words, shown in the pickers ("DFS with three states").
         */
        label: string;
        /**
         * One or two sentences on how it works and what it costs, for the tutor.
         */
        approach?: string;
        /**
         * When to choose it over the others.
         */
        when?: string;
      },
      ...{
        /**
         * The code file's id; omitted for the file declaring the group.
         */
        file?: string;
        /**
         * The top-level function's name, as its def writes it.
         */
        function: string;
        /**
         * The approach in a few words, shown in the pickers ("DFS with three states").
         */
        label: string;
        /**
         * One or two sentences on how it works and what it costs, for the tutor.
         */
        approach?: string;
        /**
         * When to choose it over the others.
         */
        when?: string;
      }[]
    ];
  }[];
  structure?: StructureDiagram2;
  /**
   * More illustrations of this file, as many as it needs, each a structure diagram like `structure` with its own title and caption, and optionally a type (state, sequence, flow). Drawn on the Illustration tab after the standard ones (the structure and the recipe) and the step's own `illustrations`, in this order.
   */
  illustrations?: StructureDiagram1[];
  recipe?: StructureDiagram3;
  /**
   * Hyper-comments the Code tab shows on hover, under a symbol's value as documentation. An entry with a name documents that variable, function, class or expression key (as the code writes it, without spaces) wherever it appears; with line/endLine too it documents it only on those lines, overriding the file-wide entry (a local name hiding an outer one). An entry without a name documents a region: lines line–endLine (a block), or columns col–endCol of that line (an expression); pointing at it shows a faint dotted underline and the text. The reader can turn them off in the Code tab's view settings.
   */
  annotations?: CodeAnnotation[];
}
/**
 * A declarative diagram of the data structures a piece of code works on (docs/structure-diagrams.md). Authors say what to draw and how it relates; the engine decides geometry, routing and styling.
 */
export interface StructureDiagram2 {
  /**
   * Names this illustration, unique across every lesson, whatever its place or content becomes (docs/visual-identity.md). Written by scripts/stamp_visual_ids.py or the lesson's builder, never by hand.
   */
  id?: string;
  /**
   * What kind of picture it is, in a word: state, sequence, flow, decision, comparison, timeline… Any name; shown as a tag beside the title. It does not change how the diagram is drawn.
   */
  type?: string;
  title?: string;
  caption?: string;
  /**
   * What the symbols in the figure stand for, a short key under the caption: ["n: the words in the list"], or {"n": "the words in the list"}.
   */
  legend?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | {
        [k: string]: string;
      };
  /**
   * How the top-level items are arranged (default column).
   */
  layout?: 'row' | 'column' | 'grid';
  gap?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end';
  columns?: number;
  /**
   * @minItems 1
   */
  items: [StructureShape, ...StructureShape[]];
  /**
   * Visual Cue: the elements shown from the start, before the learner's code reveals any (the inputs the problem gives). Everything else appears as the coach reveals it.
   */
  given?: string[];
  /**
   * Relationships drawn as routed arrows between any two addressed elements; from/to may list several (one-to-many).
   */
  links?: StructureLink[];
  /**
   * Named pointers (i, lo, mid, head) pointing at an element from a side.
   */
  pointers?: StructurePointer[];
  /**
   * A span of elements from one to another: a bracket under it (default), a dashed box around it, or a shade behind it.
   */
  ranges?: StructureRange[];
  /**
   * Emphasis on elements: fill (tint the element) or outline (a ring around it).
   */
  highlights?: StructureHighlight[];
}
/**
 * A declarative diagram of the data structures a piece of code works on (docs/structure-diagrams.md). Authors say what to draw and how it relates; the engine decides geometry, routing and styling.
 */
export interface StructureDiagram3 {
  /**
   * Names this illustration, unique across every lesson, whatever its place or content becomes (docs/visual-identity.md). Written by scripts/stamp_visual_ids.py or the lesson's builder, never by hand.
   */
  id?: string;
  /**
   * What kind of picture it is, in a word: state, sequence, flow, decision, comparison, timeline… Any name; shown as a tag beside the title. It does not change how the diagram is drawn.
   */
  type?: string;
  title?: string;
  caption?: string;
  /**
   * What the symbols in the figure stand for, a short key under the caption: ["n: the words in the list"], or {"n": "the words in the list"}.
   */
  legend?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | {
        [k: string]: string;
      };
  /**
   * How the top-level items are arranged (default column).
   */
  layout?: 'row' | 'column' | 'grid';
  gap?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'center' | 'end';
  columns?: number;
  /**
   * @minItems 1
   */
  items: [StructureShape, ...StructureShape[]];
  /**
   * Visual Cue: the elements shown from the start, before the learner's code reveals any (the inputs the problem gives). Everything else appears as the coach reveals it.
   */
  given?: string[];
  /**
   * Relationships drawn as routed arrows between any two addressed elements; from/to may list several (one-to-many).
   */
  links?: StructureLink[];
  /**
   * Named pointers (i, lo, mid, head) pointing at an element from a side.
   */
  pointers?: StructurePointer[];
  /**
   * A span of elements from one to another: a bracket under it (default), a dashed box around it, or a shade behind it.
   */
  ranges?: StructureRange[];
  /**
   * Emphasis on elements: fill (tint the element) or outline (a ring around it).
   */
  highlights?: StructureHighlight[];
}
export interface CodeAnnotation {
  /**
   * The documented name or expression key (h, heap, g[cell]). Omit to document a region.
   */
  name?: string;
  /**
   * First line, one-based: where a named entry applies, or the documented region. Alone, just this line.
   */
  line?: number;
  /**
   * Last line, inclusive; defaults to line.
   */
  endLine?: number;
  /**
   * Unnamed entries: first column (zero-based, in characters) of an expression on line.
   */
  col?: number;
  /**
   * Unnamed entries: the column just past the expression.
   */
  endCol?: number;
  /**
   * The explanation, in markdown with $math$. An entry needs a name, a line, or both.
   */
  text: string;
  /**
   * For a function's name: what each parameter is, by its name in the signature (markdown). A parameter left out shows the note under its own name, if there is one.
   */
  args?: {
    [k: string]: string;
  };
  /**
   * For a function's name: what it returns, or that it returns nothing and what it changes instead (markdown).
   */
  returns?: string;
  concepts?: CodeAnnotationConcepts;
  see?: CodeAnnotationSee;
}
/**
 * The Knowledge Graph concepts this explains (ids from a lesson's knowledgeGraph). Its hover note then has a Knowledge Graph button that opens the graph on main, with each related concept added and only the concepts linking them in between.
 */
export interface CodeAnnotationConcepts {
  /**
   * The concept the graph is focused on.
   */
  main: string;
  /**
   * Other concepts shown with it, each joined to the graph by a shortest chain of relationships.
   */
  related?: string[];
}
/**
 * Other code this note points to, in codeFiles: its hover note gets a button that opens that file in the Code tab, at 'line' when given. For a reference implementation kept beside the code being taught (the real script behind a pseudocode block), and the way back from it.
 */
export interface CodeAnnotationSee {
  /**
   * The code file's id.
   */
  file: string;
  /**
   * The line to show. Default 1.
   */
  line?: number;
  /**
   * What the button says after 'Open'. Default: the file's name.
   */
  label?: string;
}
/**
 * A directed, authored transformation from one implementation to another: pedagogical guidance for the tutor, not a patch to apply. See docs/code-derivations.md.
 */
export interface CodeDerivation {
  /**
   * Stable, unique among the lesson's derivations.
   */
  id: string;
  /**
   * What the transformation does, as a target to pick ("Introduce memoization").
   */
  title: string;
  from: CodeImplementationRef;
  to: CodeImplementationRef1;
  /**
   * What the transformation is for. Known: optimize, simplify, refactor, generalize, alternative, fix (each with its own label in the Derivations menu). Other kebab-case values are accepted and shown under their own name.
   */
  intent: string;
  /**
   * The transformation as a whole: what it buys and what it costs.
   */
  description?: string;
  /**
   * @minItems 1
   */
  steps: [CodeDerivationStep, ...CodeDerivationStep[]];
  /**
   * Knowledge Graph concept ids the transformation draws on. References only: a derivation is not a Knowledge Graph edge.
   */
  concepts?: string[];
  expert?: {
    /**
     * Guidance for the tutor on presenting this derivation as a whole.
     */
    prompt?: string;
  };
  visualization?: CodeDerivationVisualization;
}
/**
 * The implementation it starts from.
 */
export interface CodeImplementationRef {
  /**
   * The code file's id.
   */
  file: string;
  /**
   * The top-level function's name, as its def writes it. Omitted: the whole file is the implementation.
   */
  function?: string;
}
/**
 * The implementation it arrives at.
 */
export interface CodeImplementationRef1 {
  /**
   * The code file's id.
   */
  file: string;
  /**
   * The top-level function's name, as its def writes it. Omitted: the whole file is the implementation.
   */
  function?: string;
}
/**
 * One step from source to target, in order. An ordinary step describes a change; a step with a leap also carries the idea that makes the change possible.
 */
export interface CodeDerivationStep {
  /**
   * Unique within the derivation.
   */
  id: string;
  title: string;
  /**
   * What changes in the code at this step, and to what end.
   */
  description?: string;
  /**
   * Optional: the implementation as it stands after this step. Code it briefs the code assistant with it, so its edits follow the author's intermediate states; the assistant still plans and presents the edits itself, and always ends on the target's code.
   */
  code?: string;
  leap?: CodeDerivationLeap;
}
/**
 * A conceptual leap: the insight a learner needs to make this step, not just the edit. Its presence is what marks the step as a leap. The tutor must address every leap in a guided derivation, in its own words.
 */
export interface CodeDerivationLeap {
  /**
   * The idea itself, in one sentence ("Identical subproblems produce reusable results").
   */
  insight: string;
  /**
   * Why the insight holds, and why it licenses the change.
   */
  reasoning?: string;
  /**
   * How the tutor should bring the learner to it: what to show, what to ask. Guidance, not a script.
   */
  expertPrompt?: string;
  /**
   * What the learner can explain or do once they have it: how the tutor checks understanding before moving on.
   */
  verification?: string;
  visualization?: CodeDerivationVisualization;
}
/**
 * Presentation hints for the view. Optional and advisory: the tutor decides how to use the existing scene and code visuals.
 */
export interface CodeDerivationVisualization {
  /**
   * What to bring the learner's eye to, in words ("the repeated fib(2) calls in the tree").
   */
  focus?: string;
  /**
   * Id of a scene whose visualization illustrates this.
   */
  scene?: string;
  /**
   * Id of a step in that scene.
   */
  step?: string;
}
/**
 * Single-scene format with top-level 'elements' (no 'scenes' array).
 */
export interface SingleSceneFormat {
  /**
   * Scene title.
   */
  title: string;
  /**
   * Short description of the scene shown below the title.
   */
  description?: string;
  /**
   * Markdown content for the explanation panel (supports KaTeX via $...$ and $$...$$).
   */
  markdown?: string;
  /**
   * System prompt for the AI chat tutor in this scene.
   */
  prompt?: string;
  /**
   * Built-in visual templates available to scenes with matching elements, e.g. ["habitats/rotating-drum"]. Omit or use an empty list for Scientific only.
   */
  'import-visual'?: VisualTemplate[];
  /**
   * Domain library names to import.
   */
  import?: string[];
  glossary?: Glossary1;
  /**
   * Automatic glossary matching for the whole lesson: a glossary key, term or alias at least this many characters long is linked at its first appearance in each paragraph (list items, table rows and headings each count as one), without an explicit marker (longest match wins; all-caps acronyms match their exact case only). Defaults to 2 when absent; set 0 to turn automatic matching off so only explicit {{glossary:KEY}} markers are linked.
   */
  glossaryMatchThreshold?: number;
  /**
   * Marks scene as containing native JS.
   */
  unsafe?: boolean;
  /**
   * Explanation for unsafe JS trust dialog.
   */
  unsafeExplanation?: string;
  range?: Range3D3;
  scale?: Vec3Number12;
  camera?: Camera2;
  /**
   * Named camera presets shown as buttons.
   */
  views?: View[];
  /**
   * Reusable math functions available in expressions.
   */
  functions?: SceneFunction[];
  data?: DataTable2;
  visualBindings?: VisualBindings1;
  starfield?: Starfield1;
  /**
   * Base scene elements rendered on load.
   */
  elements: Element[];
  /**
   * Incremental steps that add/remove elements.
   */
  steps?: Step[];
  /**
   * Proof(s) associated with this scene.
   */
  proof?: Proof | Proof[];
}
/**
 * Glossary for this scene. Layered over the glossaries of imported domains; an entry here wins on a shared key.
 */
export interface Glossary1 {
  [k: string]: GlossaryEntry;
}
/**
 * Initial camera position and target.
 */
export interface Camera2 {
  position?: Vec3Number1;
  target?: Vec3Number2;
  up?: Vec3Number3;
}
/**
 * Data tables accessible via dataTable() in expressions: dataTable('t', row, 'col') for one value, dataTable('t', 'col') for a column as a list.
 */
export interface DataTable2 {
  [k: string]:
    | {
        [k: string]: unknown;
      }[]
    | {
        [k: string]: unknown;
      };
}
/**
 * Override default visual element IDs for this scene.
 */
export interface VisualBindings1 {
  [k: string]: string;
}
/**
 * Background starfield configuration.
 */
export interface Starfield1 {
  /**
   * Whether starfield is visible. Default: true.
   */
  enabled?: boolean;
  /**
   * Number of star particles. Default: 900.
   */
  count?: number;
  /**
   * Inner radius of the star shell. Default: auto-calculated from scene range.
   */
  radiusMin?: number;
  /**
   * Outer radius of the star shell. Default: auto-calculated from scene range.
   */
  radiusMax?: number;
  /**
   * Star particle size. Default: 2.1.
   */
  size?: number;
  /**
   * Star opacity. Default: 0.9.
   */
  opacity?: number;
  /**
   * Twinkle intensity 0-1. Default: 0.25.
   */
  twinkle?: number;
  /**
   * Star color as hex string. Default: '#d9e6ff'.
   */
  color?: string;
}
