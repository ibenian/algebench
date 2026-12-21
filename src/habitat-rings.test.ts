import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as mathjs from "mathjs";
import type { LessonFormat } from "/types/lesson.js";

(globalThis as unknown as { math: typeof mathjs }).math = mathjs;
const { compileExpr, evalExpr, setActiveSceneFunctions } =
  await import("/expr.js");

test("concentric floors, struts and walkers follow the lesson spin and 1 g lock", () => {
  const lesson: LessonFormat = JSON.parse(
    readFileSync(
      new URL("../scenes/rotating-habitat.json", import.meta.url),
      "utf8",
    ),
  );
  const scene = lesson.scenes.find((s) => s.id === "three-gravity-rings");
  assert.ok(scene?.steps);
  for (const id of [
    "central_hub",
    "hub_port",
    "hub_aft",
    "spin_axis",
    "axis_origin",
  ]) {
    assert.ok(
      scene.elements?.some((el) => el.id === id),
      id + " must be present before any step",
    );
  }
  const terminal = scene.steps[4];
  const depot = scene.steps[3];
  assert.equal(depot?.id, "freight-depot");
  const defaults = Object.fromEntries(
    (scene.steps[0]?.sliders ?? []).map((s) => [s.id, s.default]),
  );
  assert.deepEqual(defaults, { R: 1000, rpm: 0.9, v_walk: 0, lockG: 0 });
  setActiveSceneFunctions(scene);
  const close = (value: number, expected: number) =>
    assert.ok(Math.abs(value - expected) < 1e-8, `${value} ≠ ${expected}`);
  for (const [R, rpm, v_walk, lockG] of [
    [1000, 0.9, 0, 0],
    [300, 0.1, -4, 0],
    [1000, 0.9, 4, 1],
    [575, 2, -2, 1],
  ] as const) {
    const t = 13;
    const evaluate = (
      expr: string,
      railDest = 4,
      dockSize = 4,
      railOrigin = 0,
    ) =>
      Number(
        evalExpr(compileExpr(expr), t, {
          useVirtualTime: false,
          extraScope: {
            R,
            rpm,
            v_walk,
            lockG,
            freightLevel: 1,
            railDest,
            dockSize,
            railOrigin,
            tripPreview: 0,
          },
        }),
      );
    const omega = lockG ? Math.sqrt(9.81 / R) : (Math.PI * rpm) / 30;
    close(evaluate("ringOmega()"), omega);
    assert.equal(terminal?.id, "outer-cargo-depot");
    const bay = (id: string) => terminal?.add?.find((el) => el.id === id);
    const transfer = evaluate(String(bay("terminal_floor")?.radiusExpr));
    close(transfer, R / 6 - 1);
    assert.ok(transfer - 4.5 > R / 6 - 6);
    const strutExpr = bay("terminal_strut")?.expr;
    assert.ok(Array.isArray(strutExpr));
    close(evaluate(String(strutExpr[0])), transfer * Math.cos(omega * t));
    close(evaluate(String(strutExpr[1])), transfer * Math.sin(omega * t));
    for (const [id, direction] of [
      ["receiving_flow", 1],
      ["dispatch_flow", -1],
    ] as const) {
      const vector = bay(id);
      assert.ok(Array.isArray(vector?.expr) && Array.isArray(vector.fromExpr));
      close(
        evaluate(String(vector.expr[2])) - evaluate(String(vector.fromExpr[2])),
        25 * direction,
      );
      for (let size = 1; size <= 4; size++) {
        const xy = vector.expr
          .slice(0, 2)
          .map((v) => evaluate(String(v), 4, size));
        close(
          Math.hypot(...xy),
          evaluate(direction === 1 ? "entryRadius()" : "exitRadius()"),
        );
      }
    }
    const floor = evaluate(
      String(depot?.add?.find((el) => el.id === "depot_floor")?.radiusExpr),
    );
    const shell = evaluate(
      String(
        depot?.add?.find((el) => el.id === "depot_hull_shell")?.radiusExpr,
      ),
    );
    const levels = evaluate("bayCount()");
    const gap = 6 + (18 * (R - 300)) / 700;
    assert.equal(levels, Math.floor((R / 6 - 25 - gap) / 9));
    const dock = evaluate("dockRadius()");
    close(dock - shell, gap / 2);
    close(R / 6 - 6 - dock, gap / 2);
    assert.ok(dock - 2 > shell && dock + 2 < transfer - 4.5);
    for (let size = 1; size <= 4; size++) {
      const bore = evaluate(`dockBore(${size})`);
      close(bore, (gap * size) / 12);
      assert.ok(evaluate("entryRadius()") - bore * 0.575 > shell);
      assert.ok(evaluate("exitRadius()") + bore * 0.575 < R / 6 - 6);
    }
    assert.ok(evaluate("entryRadius()") < evaluate("exitRadius()"));
    close(evaluate("carrierNose(15)"), -28);
    close(evaluate("carrierNose(96)"), -118);
    for (const [destination, stop] of [
      [1, floor],
      [2, R / 6],
      [3, R / 3],
      [4, R],
    ] as const) {
      close(evaluate("railCar(15)", destination), 10);
      close(evaluate("railCar(34)", destination), (10 + stop) / 2);
      close(evaluate("railCar(55)", destination), stop);
      close(evaluate("railCar(92)", destination), 10);
    }
    close(evaluate("railCar(15)", 3, 4, 2), R / 6);
    close(evaluate("railCar(55)", 3, 4, 2), R / 3);
    close(evaluate("railCar(92)", 3, 4, 2), R / 6);
    const receiving = bay("receiving_walker")?.expr;
    const dispatch = bay("dispatch_walker")?.expr;
    assert.ok(Array.isArray(receiving) && Array.isArray(dispatch));
    for (const i of [0, 1])
      close(evaluate(String(receiving[i])), -evaluate(String(dispatch[i])));
    close(
      Math.hypot(
        evaluate(String(receiving[0])),
        evaluate(String(receiving[1])),
      ),
      transfer,
    );
    assert.ok(Math.abs(evaluate("patrol(t)")) <= Math.PI / 3);
    const worker = depot?.add?.find((el) => el.id === "depot_walker")?.expr;
    assert.ok(Array.isArray(worker));
    close(
      evaluate(String(worker[0])),
      floor * Math.cos(t * (omega + v_walk / floor)),
    );
    close(evaluate("bayRadius(0)"), 13 + 6);
    close(shell, R / 6 - 6 - gap);
    close(floor, evaluate("bayRadius(1)"));
    assert.ok(floor - 19 >= 9 - 1e-8);
    for (let i = 1; i <= levels; i++) {
      const r = evaluate(`bayRadius(${i})`);
      close(r, 19 + ((shell - 19) * i) / levels);
      close(evaluate(`98.1*loadG(bayRadius(${i}),0)`), 10 * omega ** 2 * r);
    }
    for (const [id, radius] of [
      ["depot_inner", 19],
      ["depot_first", floor],
      ["depot_strut_e_top", shell],
    ] as const) {
      const strut = depot?.add?.find((el) => el.id === id)?.expr;
      assert.ok(Array.isArray(strut));
      close(evaluate(String(strut[0])), radius * Math.cos(omega * t));
      close(evaluate(String(strut[1])), radius * Math.sin(omega * t));
    }
    for (const [index, prefix, scale] of [
      [0, "", 1],
      [1, "middle_", 3],
      [2, "inner_", 6],
    ] as const) {
      const find = (id: string) =>
        scene.steps?.[index]?.add?.find((el) => el.id === prefix + id);
      const radius = R / scale;
      close(evaluate(String(find("floor")?.radiusExpr)), radius);
      close(evaluate(String(find("hull_shell")?.radiusExpr)), radius + 10);
      close(
        evaluate(`loadG(${radius},0)`),
        lockG ? 1 / scale : (omega ** 2 * radius) / 9.81,
      );
      close(
        evaluate(`loadG(${radius},v_walk)`),
        (omega * radius + v_walk) ** 2 / radius / 9.81,
      );
      for (const id of ["strut_e_top", "person_walk"]) {
        const expr = find(id)?.expr;
        assert.ok(Array.isArray(expr));
        const angle =
          omega * t +
          (id === "person_walk"
            ? (index * 2 * Math.PI) / 3 + (t * v_walk) / radius
            : 0);
        close(evaluate(String(expr[0])), radius * Math.cos(angle));
        close(evaluate(String(expr[1])), radius * Math.sin(angle));
      }
    }
  }
});
