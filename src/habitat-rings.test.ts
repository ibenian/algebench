import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as mathjs from "mathjs";
import type { Element, LessonFormat } from "/types/lesson.js";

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

test("three unequal disks match gravity, cancel momentum and brake independently", () => {
  const lesson: LessonFormat = JSON.parse(
    readFileSync(
      new URL("../scenes/rotating-habitat.json", import.meta.url),
      "utf8",
    ),
  );
  const scene = lesson.scenes.find((s) => s.id === "multi-ring");
  assert.ok(scene?.steps);
  setActiveSceneFunctions(scene);
  const params = Object.fromEntries(
    scene.steps
      .slice(0, 3)
      .flatMap((s) => (s.sliders ?? []).map((x) => [x.id, x.default])),
  );
  const sample = (expr: string, t = 0, overrides = {}) =>
    Number(
      evalExpr(compileExpr(expr), t, {
        useVirtualTime: false,
        extraScope: { sealB: 0, sealC: 0, ...params, ...overrides },
      }),
    );
  const close = (x: number, y: number) =>
    assert.ok(Math.abs(x - y) < 1e-8, x + " ≠ " + y);
  const momentum = "spinH(1)+spinH(2)+spinH(3)";
  const energy = "spinE(1)+spinE(2)+spinE(3)";
  for (const R of [500, 750, 1000]) {
    close(sample(momentum, 0, { R }), 0);
    const q = 2 ** -0.4;
    const axial = R ** 2 + 2 * q * (R * q) ** 2;
    const transverse = axial / 2 + 2 * q * 200 ** 2;
    for (const bRate of [-1, 1]) {
      close(sample("hoopRatio()", 0, { R, bRate }), axial / transverse);
    }
    close(sample(energy, 0, { R }), 1 + 2 ** 0.2);
    for (const i of [2, 3]) {
      close(sample("rotorRadius(i)", 0, { i, R }), R * 2 ** -0.4);
      close(sample("standingG(i)-standingG(1)", 0, { i, R }), 0);
    }
  }
  for (const [i, role] of ["a", "b", "c"].entries()) {
    const rim: Element | undefined = scene.steps[i]?.add?.find(
      (e) => e.id === "disk_" + role + "_rim",
    );
    assert.ok(Array.isArray(rim?.expr));
    const x = sample(String(rim.expr[0]), 12);
    const y: number = sample(String(rim.expr[1]), 12);
    const z = sample(String(rim.expr[2]), 12);
    close(Math.hypot(x, y), sample("rotorRadius(i)", 12, { i: i + 1 }));
    close(z, [0, -200, 200][i] as number);
    assert.equal(Math.sign(y), i === 0 ? 1 : -1);
  }
  close(sample(momentum, 0, { rpm: 0 }), -1);
  const reverse = scene.steps[3]?.sliders?.find((s) => s.id === "bRate");
  assert.equal(reverse?.reset, true);
  assert.equal(reverse?.default, -1);
  close(sample(momentum, 0, { bRate: reverse?.default }), 1);
  assert.equal(
    scene.steps[4]?.sliders?.find((s) => s.id === "bRate")?.default,
    1,
  );
  close(sample("standingG(2)", 0, { bRate: 0.5 }), sample("standingG(1)") / 4);
  const service = scene.steps[5]?.sliders?.find((s) => s.id === "service");
  assert.equal(service?.default, 0);
  close(sample(momentum, 0, { service: service?.default }), 0.5);
  close(sample("standingG(3)", 0, { service: 0 }), 0);
  for (const [role, i, height] of [["b", 2, -168], ["c", 3, 232]] as const) {
    const car = scene.steps.flatMap(step => step.add ?? []).find(e => e.id === "disk_" + role + "_car");
    assert.ok(car && Array.isArray(car.expr));
    for (const time of [0, 24, 48, 96]) {
      const [x=0, y=0, z=0] = car.expr.map((expr: string) => sample(expr, time));
      const radius = sample("rotorRadius(i)", time, {i});
      close(Math.hypot(x, y), time === 48 ? radius : time === 24 ? (radius + 10)/2 : 10);
      close(z, height);
    }
  }
  close(sample("tripZ(t)", 0), -285);
  close(sample("tripZ(t)", 20), 32);
  close(sample("carRadius(t)", 20), 10);
  close(sample("carRadius(t)", 50), 1000);
  close(sample("carRadius(t)", 84), 10);
  close(sample("tripZ(t)", 50), 200);
  close(sample("tripZ(t)", 50, { sealC: 1 }), 32);
  close(sample("tripZ(t)", 50, { sealB: 1 }), -285);
  close(sample("tripZ(t)", 82), 32);
  close(sample("tripZ(t)", 96), -285);
  close(sample("tripZ(t)", 20, { sealB: 1 }), -285);
  close(sample("carRadius(t)", 50, { sealB: 1 }), 10);
  close(sample("carRadius(t)", 50, { sealC: 1 }), 1000);
});

test("spin phase is continuous across rate changes and isolated per channel and scene", () => {
  setActiveSceneFunctions(null);
  const fn = compileExpr("spinPhase(channel,rate,t)");
  const phase = (t: number, rate: number, channel = 1) =>
    Number(
      evalExpr(fn, t, {
        useVirtualTime: false,
        extraScope: { channel, rate },
      }),
    );
  const initial = phase(10, 3);
  assert.equal(initial, Math.PI);
  assert.equal(phase(10, -3), initial);
  assert.equal(phase(10, -3, 2), -initial);
  assert.equal(phase(20, 0), 0);
  assert.equal(phase(25, 0), 0);
  assert.equal(phase(10, 3), initial);
  setActiveSceneFunctions(null);
  assert.equal(phase(20, -3), -2 * initial);
});

test("tube bulkheads constrain travel on either side and reopen independently", async () => {
  const { passageLimit } = await import("/visuals/packages/habitats/spine.js");
  assert.equal(passageLimit(220, 0, [false, false]), 220);
  assert.equal(passageLimit(220, 0, [true, true]), 98);
  assert.equal(passageLimit(-220, 0, [true, true]), -98);
  assert.equal(passageLimit(-220, 120, [false, true]), 102);
  assert.equal(passageLimit(220, -120, [true, false]), -102);
  assert.equal(passageLimit(-220, 120, [true, false]), -98);
  assert.equal(passageLimit(500, 120, [true, false]), 258);
});

test("Retina buffers preserve disk detail at the same displayed size", async () => {
  const { detailPixelScale } = await import("/visuals/core/flight.js");
  for (const parallel of [false, true]) {
    const scale = (ratio: number) => detailPixelScale(1978 * ratio, ratio, 2, parallel, 0.001);
    assert.equal(scale(1), parallel ? 1.978 : 1978);
    assert.equal(scale(2), scale(1));
  }
});

test("disk detail follows projected size with hysteresis and axial clearance", async () => {
  const { useDistantDisk } = await import("/visuals/packages/habitats/distant-disk.js");
  // CSS-pixel perspective view, near the rim, then far above the end plate.
  assert.equal(useDistantDisk(1000, 998, 12, 1600, false, true), false);
  assert.equal(useDistantDisk(1000, 0, 2000, 1600, false, false), true);
  assert.equal(useDistantDisk(1000, 2011, 0, 1500, false, true), true);
  assert.equal(useDistantDisk(1000, 2011, 0, 1500, false, false), false);
  // In a parallel projection orbit distance has no effect on detail.
  assert.equal(useDistantDisk(1000, 3000, 0, 2, true, true), false);
  assert.equal(useDistantDisk(1000, 0, 0, 1, true, false), true);
});

test("habitat stability and drive gauges follow the three hoop model", () => {
  const lesson: LessonFormat = JSON.parse(
    readFileSync(new URL("../scenes/rotating-habitat.json", import.meta.url), "utf8"),
  );
  const check = (actual: number, expected: number) =>
    assert.ok(Math.abs(actual - expected) < 1e-8 * Math.max(1, Math.abs(expected)),
      actual + " ≠ " + expected);
  for (const id of ["rotational-stability", "energy-power"]) {
    const scene = lesson.scenes.find((item) => item.id === id);
    assert.ok(scene?.steps);
    setActiveSceneFunctions(scene);
    const params: Record<string, number> = {};
    const read = (expr: string, changes = {}) => Number(evalExpr(compileExpr(expr), 0,
      { useVirtualTime: false, extraScope: { ...params, ...changes } }));
    for (const step of scene.steps) {
      for (const slider of step.sliders ?? []) params[slider.id] = Number(slider.default);
      for (const panel of step.info ?? []) {
        for (const match of panel.content.matchAll(/\{\{(.*?)\}\}/g)) {
          assert.ok(Number.isFinite(read(String(match[1]))), match[0]);
        }
      }
      if (step.id === "single-ring") {
        assert.deepEqual(step.add?.filter(e => e.id?.endsWith("_rim")).map(e => e.id), ["disk_a_rim"]);
        check(read("rotorRate(1)"), 0.9);
        check(read("hoopI(1)"), 1e14);
        check(read("hoopI(1)", { R: 500 }), 2.5e13);
      }
      if (step.id === "locked-hoops") {
        assert.deepEqual(step.add?.filter(e => e.id?.endsWith("_rim")).map(e => e.id), ["disk_b_rim", "disk_c_rim"]);
        check(read("rotorRate(2)"), 0.9);
        check(read("axialI()/crossI()", { R: 500 }), 1.5881869185786055);
      }
    }
    const q = 2 ** -0.4, omega = 0.9 * Math.PI / 30;
    const I = 1e8 * 1000 ** 2;
    const mwh = 0.5 * I * omega ** 2 * (1 + 2 * q ** 2) / 3.6e9;
    check(read("netSpin()"), 0);
    check(read("storedGWh()*1000"), mwh);
    check(read("storedGWh()", { rpm: 0 }), 0);
    check(read("storedGWh()*1000", { rpm: 0.45 }), mwh / 4);
    check(read("storedGWh()*1000", { massKt: 200 }), 2 * mwh);
    if (id === "rotational-stability") {
      check(read("netSpin()", { bFactor: -1 }), I * omega / 1e12);
      check(read("turnTorque()", { bFactor: -1 }), I * omega * Math.PI / 18000 / 1e6);
      check(read("crossI()"), I * (0.5 + q ** 3) + 2 * q * 1e8 * 200 ** 2);
    } else {
      check(read("peakMW()"), 2 * mwh / 0.9 / 24);
      check(read("minHours()"), 2 * mwh / 0.9 / 50);
      check(read("returnMWh()", { regenPct: 100 }), mwh);
      check(read("returnMWh()", { regenPct: 0 }), 0);
    }
  }
});
