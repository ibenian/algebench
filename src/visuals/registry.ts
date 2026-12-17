// Lazy, allowlisted templates. A lesson can never supply a module URL.
export interface VisualBindings {
  state: typeof import("/state.js").state;
  unit: number;
  mesh(id: string): import("three").Object3D | undefined;
  position(id: string): number[] | undefined;
  // Optionally preview the authored trajectory before its step is shown.
  trajectory(id: string): () => number[] | undefined;
}
type Template = {
  mount: (bindings: VisualBindings) => (() => void) | undefined;
};
type Library = ReadonlyMap<string, () => Promise<Template>>;
export function visualRegistry(library: Library) {
  let dispose: (() => void) | undefined;
  let generation = 0;
  return async (id: string | undefined, bindings: () => VisualBindings) => {
    const token = ++generation;
    const previous = dispose;
    dispose = undefined;
    try {
      previous?.();
      const load = id && library.get(id);
      if (!load) return;
      const template = await load();
      if (token === generation) dispose = template.mount(bindings());
    } catch (error) {
      console.warn("Optional scene visual unavailable", error);
    }
  };
}
export const activateVisual = visualRegistry(
  new Map([["rotating-space-habitats", () => import("/visuals/habitat.js")]]),
);
