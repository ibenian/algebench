import { test } from "node:test";
import assert from "node:assert/strict";
import { visualRegistry, type VisualBindings } from "/visuals/registry.js";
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
  await activate("fixture", bindings);
  const pending = activate("fixture", bindings);
  await activate("other-lesson", () => {
    throw Error("unexpected binding");
  });
  await pending;
  assert.deepEqual(events, ["mounted", "disposed"]);
});
