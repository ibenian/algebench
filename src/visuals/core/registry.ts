import type { VisualBindings } from "/visuals/core/bindings.js";
import type { VisualTemplate } from "/types/lesson.js";

type Template = {
  dispose?: () => void;
  mount: (bindings: VisualBindings) => (() => void) | undefined;
};
type Library = ReadonlyMap<string, () => Promise<Template>>;

/** The declarations belong to the lesson. Only the bindings and mounts
 * live for one scene. Dynamic imports reuse the loaded package modules. */
export function visualRegistry(library: Library) {
  const disposers: (() => void)[] = [];
  let generation = 0;
  // Navigation passes the same root import list for every scene. Cache the
  // promise too, so rapid navigation cannot initialize the same assets twice.
  let currentImports: unknown;
  const loaded = new Map<string, Promise<Template>>();
  return async (names: unknown, bindings: () => VisualBindings) => {
    const token = ++generation;
    for (const dispose of disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch (error) {
        console.warn("Visual cleanup failed", error);
      }
    }
    if (names !== currentImports) {
      for (const entry of loaded.values()) {
        void entry
          .then(
            (template) => template.dispose?.(),
            () => {},
          )
          .catch((error) => console.warn("Visual disposal failed", error));
      }
      loaded.clear();
      currentImports = names;
    }
    if (!Array.isArray(names)) return;
    let scene: VisualBindings | undefined;
    for (const name of new Set(names)) {
      const load = typeof name === "string" && library.get(name);
      if (!load) continue;
      try {
        let pending = loaded.get(name);
        if (!pending) {
          pending = load();
          loaded.set(name, pending);
          void pending.catch(() => {
            if (loaded.get(name) === pending) loaded.delete(name);
          });
        }
        const template = await pending;
        if (token !== generation) return;
        scene ??= bindings();
        const dispose = template.mount(scene);
        if (dispose) disposers.push(dispose);
      } catch (error) {
        console.warn("Optional visual unavailable", name, error);
        if (token !== generation) return;
      }
    }
  };
}

// Keep the schema and the literal imports in sync. Never interpolate lesson data
// into an import specifier, even for unvalidated scenes received from chat.
const templates = {
  "habitats/rotating-drum": async () => {
    const { rotatingDrum } =
      await import("/visuals/packages/habitats/index.js");
    return rotatingDrum();
  },
} satisfies Record<VisualTemplate, () => Promise<Template>>;

export const activateVisual = visualRegistry(
  new Map(Object.entries(templates)),
);
