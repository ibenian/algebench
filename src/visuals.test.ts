import { variantCache } from "/visuals/core/cache.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { activateVisual, visualRegistry } from "/visuals/core/registry.js";
import type { VisualBindings } from "/visuals/core/bindings.js";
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
            return () => {
              events.push("disposed");
            };
          },
        }),
      ],
    ]),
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
          return () => {
            events.push("-" + event);
          };
        },
      }),
    ]),
  );
  const activate = visualRegistry(library);
  const imports = ["one", "two", "one"];
  let calls = 0;
  const bindings = () => ({ unit: ++calls }) as VisualBindings;
  await activate(imports, bindings);
  await activate(imports, bindings);
  await activate([], bindings);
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
