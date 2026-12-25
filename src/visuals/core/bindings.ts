import { state } from "/state.js";
import { dataToWorld } from "/coords.js";
import { compileExpr, evalExpr } from "/expr.js";
import type { SceneSpec } from "/scene-loader.js";

export interface VisualBindings {
  state: typeof import("/state.js").state;
  unit: number;
  declares(role: string): boolean;
  mesh(id: string): import("three").Object3D | undefined;
  position(id: string): number[] | undefined;
  // Optionally preview the authored trajectory before its step is shown.
  trajectory(id: string): () => number[] | undefined;
}

/** Resolve current objects on demand because steps can remove or replace them. */
export function visualBindings(
  spec: SceneSpec | null | undefined,
  lookupMesh: VisualBindings["mesh"],
): VisualBindings {
  const resolve = (role: string) => spec?.visualBindings?.[role] ?? role;
  const elements = [
    ...(spec?.elements ?? []),
    ...(spec?.steps?.flatMap((step) => step.add ?? []) ?? []),
  ];
  return {
    state,
    declares(role) {
      const id = resolve(role);
      return elements.some((el) => el.id === id);
    },
    unit: dataToWorld([1, 0, 0])[0],
    mesh(role) {
      const id = resolve(role);
      const mesh = lookupMesh(id);
      return mesh?.visible && !state.elementRegistry[id]?.hidden
        ? mesh
        : undefined;
    },
    position(role) {
      const id = resolve(role);
      const item = state.elementRegistry[id];
      if (item && !item.hidden)
        return (
          state.animatedElementPos[id]?.from ??
          state.animatedElementPos[id]?.pos
        );
    },
    trajectory(role) {
      const id = resolve(role);
      const element = elements.find((el) => el.id === id);
      const expr = element?.expr;
      if (!Array.isArray(expr) || expr.length !== 3) return () => undefined;
      const compiled = expr.map((value) => compileExpr(String(value)));
      return () => {
        try {
          const time = (state.visualTime - state.sceneStartTime) / 1000;
          const point = compiled.map((fn) => Number(evalExpr(fn, time)));
          return point.every(Number.isFinite) ? point : undefined;
        } catch {
          return undefined;
        }
      };
    },
  };
}
