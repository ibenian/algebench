import { detailRadius, shadowSize } from "/visuals/core/shadows.js";
import {
  cameraChoices,
  fitDistance,
  enclosingBounds,
  type FlightSet,
} from "/visuals/core/flight.js";
import { variantCache } from "/visuals/core/cache.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { activateVisual, visualRegistry } from "/visuals/core/registry.js";
import type { VisualBindings } from "/visuals/core/bindings.js";
import type { VisualObject } from "/visuals/core/viewer.js";
const testViewer = () => ({ mount: () => undefined, dispose: () => {} });
test("visuals dispose on navigation and never mount a stale import or unsupported scene", async () => {
  const events: string[] = [];
  const bindings = () => ({}) as VisualBindings;
  const activate = visualRegistry(
    new Map([
      [
        "fixture",
        async () => ({
          mount: () => {
            events.push("mounted");
            return {
              dispose: () => {
                events.push("disposed");
              },
            } as VisualObject;
          },
        }),
      ],
    ]),
    testViewer,
  );
  await activate(["fixture"], bindings);
  const pending = activate(["fixture"], bindings);
  await activate(undefined, () => {
    throw Error("unexpected binding");
  });
  await pending;
  assert.deepEqual(events, ["mounted", "disposed"]);
});

test("the production registry skips omitted, malformed and unregistered references", async () => {
  let calls = 0;
  for (const value of [
    undefined,
    null,
    1,
    {},
    "habitats/rotating-drum",
    [["habitats/rotating-drum"]],
    ["rotating-space-habitats"],
    ["../habitats/rotating-drum"],
    ["constructor"],
    ["https://example.org/module.js"],
  ]) {
    await activateVisual(value, () => {
      calls++;
      return {} as VisualBindings;
    });
  }
  assert.equal(calls, 0);
});

test("lesson references share each scene's bindings and unwind once in reverse order", async () => {
  const events: string[] = [];
  const library = new Map(
    ["one", "two"].map((name) => [
      name,
      async () => ({
        mount(scene: VisualBindings) {
          const event = name + scene.unit;
          events.push(event);
          return {
            dispose: () => {
              events.push("-" + event);
            },
          } as VisualObject;
        },
      }),
    ]),
  );
  const batches: number[] = [];
  let sessions = 0;
  const activate = visualRegistry(library, () => {
    sessions++;
    return {
      mount(_scene, objects) {
        batches.push(objects.length);
        return () => batches.push(0);
      },
      dispose() {
        sessions--;
      },
    };
  });
  const imports = ["one", "two", "one"];
  let calls = 0;
  const bindings = () => ({ unit: ++calls }) as VisualBindings;
  await activate(imports, bindings);
  await activate(imports, bindings);
  assert.equal(sessions, 1);
  await activate([], bindings);
  assert.equal(sessions, 0);
  assert.deepEqual(batches, [2, 0, 2, 0]);
  assert.deepEqual(events, [
    "one1",
    "two1",
    "-two1",
    "-one1",
    "one2",
    "two2",
    "-two2",
    "-one2",
  ]);
  assert.equal(calls, 2);
});

test("overlapping scene loads share a pending template and release it on lesson change", async () => {
  let loads = 0,
    mounts = 0,
    disposed = 0;
  const activate = visualRegistry(
    new Map([
      [
        "fixture",
        async () => {
          loads++;
          return {
            mount() {
              mounts++;
              return undefined;
            },
            dispose() {
              disposed++;
            },
          };
        },
      ],
    ]),
  );
  const names = ["fixture"];
  const scene = () => ({}) as VisualBindings;
  await Promise.all([activate(names, scene), activate(names, scene)]);
  await activate(names, scene);
  assert.deepEqual([loads, mounts, disposed], [1, 2, 0]);
  await activate(undefined, scene);
  assert.equal(disposed, 1);
});

test("radius variants are reused and evicted in least recently used order", () => {
  const freed: number[] = [];
  const cache = variantCache(
    2,
    (radius: number) => ({ radius }),
    (model) => freed.push(model.radius),
  );
  const first = cache.get(100);
  cache.get(20);
  assert.equal(cache.get(100), first);
  cache.get(1000);
  assert.deepEqual(freed, [20]);
  cache.dispose();
  assert.deepEqual(freed, [20, 100, 1000]);
});

test("flight cameras belong to visible objects and require no lesson views", () => {
  const path = () => {
    throw Error("listing cameras must not sample paths");
  };
  const ship = {
    flight: {
      name: "Ship",
      home: { name: "Bridge", path },
      others: [{ name: "Deck", path }],
    },
  };
  const station = { flight: { name: "Station", home: { name: "Deck", path } } };
  const scenery: { flight?: FlightSet } = {};
  assert.deepEqual(cameraChoices([scenery]), []);
  assert.deepEqual(
    cameraChoices([ship, scenery]).map((c) => c.label),
    ["Bridge", "Deck"],
  );
  const both = cameraChoices([ship, station, scenery]);
  assert.deepEqual(
    both.map((c) => c.label),
    ["Ship · Bridge", "Ship · Deck", "Station · Deck"],
  );
  assert.equal(both[2]?.owner, station);
  assert.equal(both[0]?.camera, ship.flight.home);
});

test("Fit respects the narrower field of view and model scale", () => {
  const wide = fitDistance(10, 90, 2);
  assert.ok(Math.abs(wide - 11 * Math.SQRT2) < 1e-9);
  assert.ok(fitDistance(10, 90, 0.5) > wide);
  assert.equal(fitDistance(20, 90, 2), wide * 2);
});

test("a single template mounts multiple objects and releases each on navigation", async () => {
  const disposed: string[] = [];
  const objects = ["outer", "middle", "inner"].map(
    (name) => ({ dispose: () => { disposed.push(name); } } as VisualObject),
  );
  const mounted: VisualObject[] = [];
  const activate = visualRegistry(
    new Map([["rings", async () => ({ mount: () => objects })]]),
    () => ({
      mount: (_scene, instances) => {
        mounted.push(...instances);
        return () => { disposed.push("viewer"); };
      },
      dispose: () => {},
    }),
  );
  const bindings = () => ({}) as VisualBindings;
  await activate(["rings"], bindings);
  assert.deepEqual(mounted, objects);
  await activate(undefined, bindings);
  assert.deepEqual(disposed, ["viewer", "inner", "middle", "outer"]);
});

test("the full shadow map encloses concentric rings and an offset loading dock", () => {
  const unit = 1 / 1100;
  const center = { x: 0, y: 0, z: 0 };
  const rings = [1000, 1000 / 3, 1000 / 6].map((radius) => ({
    center,
    radius: radius * unit,
  }));
  const dock = { center: { x: 0, y: 0, z: -35 * unit }, radius: 165 * unit };
  for (const objects of [
    rings,
    [dock, ...rings],
    [...rings.slice().reverse(), dock],
  ]) {
    assert.deepEqual(enclosingBounds(objects), {
      ...center,
      radius: 1000 * unit,
    });
  }
  assert.deepEqual(
    enclosingBounds([
      { center, radius: 2 },
      { center: { ...center, x: 6 }, radius: 2 },
    ]),
    { ...center, x: 3, radius: 5 },
  );
});

test("orbit shadows resolve rail widths and stabilize across small zoom changes", () => {
  const radius = (distance: number) => detailRadius(1011, 1, distance, 1, 1.3, false);
  assert.ok(0.45 / (2 * radius(2200) / shadowSize) > 2);
  assert.ok(0.45 / (2 * radius(130) / shadowSize) > 2.5);
  assert.equal(radius(130), radius(132));
  assert.ok(radius(60) < radius(130));
  assert.equal(radius(10), 32);
  assert.equal(detailRadius(20, 1, 80, 1, 1, false), 20);
  assert.equal(detailRadius(1.011, 0.001, 0.06, 1, 1.3, false), 0.064);
  assert.equal(detailRadius(1011, 1, 2000, 1/60, 1/50, true), 64);
});
