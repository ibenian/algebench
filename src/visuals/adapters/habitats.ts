import { stackTemplate } from "/visuals/adapters/stack.js";
import {
  freightRail,
  rotatingDepot,
  rotatingTerminal,
  rotatingDrum,
  promenade,
} from "/visuals/packages/habitats/index.js";
import { orbitalSky } from "/visuals/packages/space/index.js";
import type { VisualObject } from "/visuals/core/viewer.js";
import type { Template } from "/visuals/core/registry.js";

const rings = {
  single: { name: "Habitat", prefix: "", accent: undefined },
  outer: { name: "Earth", prefix: "", accent: 0x55dfff },
  middle: { name: "Mars", prefix: "middle_", accent: 0xff805b },
  inner: { name: "Moon", prefix: "inner_", accent: 0xceb1ff },
};
type Ring = keyof typeof rings;

// Connect AlgeBench lesson roles to a procedural model without exposing the
// lesson, browser or viewer to the asset library.
export function drumTemplate(): Template {
  const stack = stackTemplate();
  const assets = new Map<Ring, ReturnType<typeof rotatingDrum>>();
  let railway: ReturnType<typeof freightRail> | undefined;
  let terminal: ReturnType<typeof rotatingTerminal> | undefined;
  let cargo: ReturnType<typeof rotatingDepot> | undefined;
  return {
    mount(bindings, surfaces) {
      const { declares, mesh, position, trajectory, unit } = bindings;
      if (declares("disk_a_rim")) return stack.mount(bindings, surfaces);
      if (!declares("hull_shell") || !declares("strut_e_top")) return;
      const levels: Ring[] = [];
      for (const level of ["middle", "inner"] as const) {
        const { prefix } = rings[level];
        if (declares(prefix + "hull_shell") && declares(prefix + "strut_e_top"))
          levels.push(level);
      }
      levels.unshift(levels.length ? "outer" : "single");
      const objects = levels.map((level): VisualObject => {
        const { name, prefix, accent } = rings[level];
        const model =
          assets.get(level) ??
          rotatingDrum(surfaces, {
            sharedHub: !!prefix,
            accent,
          });
        assets.set(level, model);
        const walker = prefix + "person_walk";
        const preview = trajectory(walker);
        let radius = 0,
          spin = 0,
          angle = 0,
          z = 0;
        return {
          root: model.root,
          sky: orbitalSky,
          xrayHint:
            "Rotating frame · apparent gravity outward\nInertial frame · centripetal acceleration inward",
          available() {
            const strut = mesh(prefix + "strut_e_top");
            if (!strut || !mesh(prefix + "hull_shell")) return false;
            const { x, y } = strut.position;
            radius = Math.round((Math.hypot(x, y) / unit) * 1e6) / 1e6;
            spin = Math.atan2(y, x);
            return radius >= 20 && radius <= 1000;
          },
          update(interior) {
            const observer =
              position(walker) ??
              position(prefix + "gravity_vec") ??
              position(prefix + "person_stat") ??
              preview();
            const [ox = 0, oy = 0, height = 12.5] = observer ?? [];
            angle = Math.atan2(oy, ox);
            z = height;
            model.update(
              radius,
              spin,
              angle,
              z,
              interior,
              level === "outer" && !!mesh("hub_port"),
            );
          },
          bounds: () =>
            new THREE.Sphere(new THREE.Vector3(), Math.hypot(radius + 11, 26)),
          flight: {
            name,
            home: {
              name: "Follow walker",
              interior: true,
              follow: true,
              distance: -5,
              path: (distance) => promenade(radius, angle, z, distance),
            },
            others: prefix
              ? []
              : [
                  {
                    name: "Fixed deck",
                    interior: true,
                    path: (distance) =>
                      promenade(radius, spin + Math.PI, 12.5, distance),
                  },
                  {
                    name: "High angle",
                    interior: true,
                    distance: -5,
                    pitch: -0.62,
                    path: (distance) =>
                      promenade(radius, angle, z, distance, 4.5),
                  },
                ],
          },
          dispose: () => model.root.removeFromParent(),
        };
      });
      const polar = (role: string) => {
        const [x = 0, y = 0] = position(role) ?? [];
        return { radius: Math.hypot(x, y), angle: Math.atan2(y, x) };
      };
      if (declares("depot_hull_shell")) {
        const model = (cargo ??= rotatingDepot(surfaces));
        let spin = 0,
          selected = 0,
          workerAngle = 0;
        const layout = { inner: 0, outer: 0, levels: 0 };
        const distance = (role: string) => {
          const p = mesh(role)?.position;
          return p ? Math.round((Math.hypot(p.x, p.y) / unit) * 1e6) / 1e6 : 0;
        };
        objects.push({
          root: model.root,
          available() {
            const strut = mesh("depot_strut_e_top");
            if (!strut || !mesh("depot_hull_shell")) return false;
            layout.inner = distance("depot_inner");
            layout.outer = distance("depot_strut_e_top");
            const pitch = distance("depot_first") - layout.inner;
            layout.levels = Math.round((layout.outer - layout.inner) / pitch);
            spin = Math.atan2(strut.position.y, strut.position.x);
            return (
              layout.inner >= 16 &&
              layout.outer <= 1000 &&
              pitch >= 8 &&
              layout.levels >= 1 &&
              layout.levels <= 32
            );
          },
          update() {
            const [x = 0, y = 0] =
              position("depot_marker") ?? position("depot_walker") ?? [];
            selected = Math.hypot(x, y) || layout.outer;
            workerAngle = polar("depot_walker").angle;
            model.update(layout, spin, selected, workerAngle);
          },
          bounds: () =>
            new THREE.Sphere(
              new THREE.Vector3(),
              Math.hypot(layout.outer + 1, 24),
            ),
          flight: {
            name: "Storage",
            home: {
              name: "Follow walker",
              interior: true,
              follow: true,
              distance: -5,
              path: (distance) =>
                promenade(selected, workerAngle, 12.5, distance),
            },
            others: [
              {
                name: "Cargo aisle",
                interior: true,
                path: (distance) =>
                  promenade(selected, spin, 12.5, distance, 2.2),
              },
            ],
          },
          dispose: () => model.root.removeFromParent(),
        });
      }
      if (declares("terminal_floor") && declares("terminal_strut")) {
        const model = (terminal ??= rotatingTerminal(surfaces));
        let radius = 0,
          spin = 0,
          workerAngle = 0,
          portAngle = 0,
          portRadius = 0,
          exitRadius = 0,
          outsideAngle = 0,
          walkRadius = 0;
        const approach = (outbound: boolean) => (d: number) => {
          const c = Math.cos(portAngle),
            s = Math.sin(portAngle);
          const r = outbound ? exitRadius : portRadius;
          return {
            point: new THREE.Vector3(c * r, s * r, Math.min(-23, -58 + d)),
            up: new THREE.Vector3(-c, -s, 0),
            forward: new THREE.Vector3(0, 0, 1),
          };
        };
        // The terminal root already carries the spin into the flight frame.
        const aisle = (start: number) => (distance: number) =>
          promenade(radius, start, -35, distance, 1.8);
        objects.push({
          root: model.root,
          available() {
            const p = mesh("terminal_strut")?.position;
            if (!p || !mesh("terminal_floor")) return false;
            radius = Math.round((Math.hypot(p.x, p.y) / unit) * 1e6) / 1e6;
            spin = Math.atan2(p.y, p.x);
            return radius >= 30 && radius <= 1000;
          },
          update() {
            workerAngle = polar("receiving_walker").angle - spin;
            const dock = polar("receiving_port");
            portAngle = dock.angle - spin;
            portRadius = dock.radius;
            exitRadius = polar("dispatch_port").radius;
            const outside = polar("yard_walker");
            outsideAngle = outside.angle - spin;
            walkRadius = outside.radius;
            const storage = mesh("depot_strut_e_top")?.position;
            if (storage)
              model.update(
                radius,
                spin,
                workerAngle,
                outsideAngle,
                walkRadius,
                (exitRadius - portRadius) / 6,
                Math.hypot(storage.x, storage.y) / unit,
              );
          },
          bounds: () =>
            new THREE.Sphere(
              new THREE.Vector3(0, 0, -35),
              Math.hypot(radius + 1, 11),
            ),
          flight: {
            name: "Cargo",
            home: {
              name: "Receiving walker",
              interior: true,
              follow: true,
              distance: -5,
              path: (d) => aisle(workerAngle)(d),
            },
            others: [
              {
                name: "Dispatch walker",
                interior: true,
                follow: true,
                distance: -5,
                path: (d) => aisle(workerAngle + Math.PI)(d),
              },
              {
                name: "Catwalk walker",
                follow: true,
                distance: -5,
                path: (d) => promenade(walkRadius, outsideAngle, -7, d),
              },
              { name: "Entry approach", path: approach(false) },
              { name: "Exit approach", path: approach(true) },
              { name: "Receiving", interior: true, path: aisle(Math.PI / 2) },
              { name: "Dispatch", interior: true, path: aisle(-Math.PI / 2) },
            ],
          },
          dispose: () => model.root.removeFromParent(),
        });
      }
      if (declares("rail_track_0")) {
        const model = (railway ??= freightRail(surfaces, unit));
        let car = 10,
          angle = 0,
          span = 0;
        const radiusOf = (id: string) => {
          const p = mesh(id)?.position;
          return p ? Math.round((Math.hypot(p.x, p.y) / unit) * 1e6) / 1e6 : 0;
        };
        let stops: number[] = [];
        objects.push({
          root: model.root,
          available() {
            if (!mesh("rail_track_0")) return false;
            const end = radiusOf("rail_stop_4");
            if (!end || end > 1000) return false;
            if (end !== span) {
              const inner = radiusOf("depot_inner"),
                outer = radiusOf("depot_strut_e_top");
              const pitch = radiusOf("depot_first") - inner;
              if (pitch < 8 || outer <= inner) return false;
              const count = Math.round((outer - inner) / pitch);
              if (count < 1 || count > 32) return false;
              stops = [
                radiusOf("rail_stop_0"),
                ...Array.from(
                  { length: count },
                  (_, i) => inner + ((outer - inner) * (i + 1)) / count,
                ),
                radiusOf("rail_stop_2"),
                radiusOf("rail_stop_3"),
                end,
              ];
              span = end;
            }
            return true;
          },
          update() {
            const shuttle = polar("rail_car_0");
            car = shuttle.radius;
            angle = shuttle.angle;
            model.update(
              angle,
              stops,
              car,
              position("carrier_nose")?.[2] ?? -118,
              polar("rail_destination").radius,
            );
          },
          bounds: () =>
            new THREE.Sphere(new THREE.Vector3(), Math.hypot(span + 5, 35)),
          flight: {
            name: "Rail",
            home: {
              name: "Ride shuttle",
              // The camera stays 10 m above the car. Preserve depth precision
              // for the thin hull panels visible across the full diameter.
              near: 5,
              path: (d) => {
                const c = Math.cos(angle),
                  s = Math.sin(angle);
                return {
                  point: new THREE.Vector3(
                    c * (car - 15 + d),
                    s * (car - 15 + d),
                    45,
                  ),
                  up: new THREE.Vector3(0, 0, 1),
                  forward: new THREE.Vector3(c, s, -0.5).normalize(),
                };
              },
            },
            others: [
              {
                name: "Center dock",
                // Even at full approach the depot face is nearly 7 m away.
                // Reserve depth precision for its rotating panel details.
                near: 3,
                path: (d) => ({
                  point: new THREE.Vector3(43, 0, Math.min(-30, -70 + d)),
                  up: new THREE.Vector3(0, 1, 0),
                  forward: new THREE.Vector3(-1, 0, 0.42).normalize(),
                }),
              },
            ],
          },
          dispose: () => model.root.removeFromParent(),
        });
      }
      return objects;
    },
    dispose: () => {
      stack.dispose?.();
      for (const asset of assets.values()) asset.dispose();
      assets.clear();
      railway?.dispose();
      railway = undefined;
      cargo?.dispose();
      cargo = undefined;
      terminal?.dispose();
      terminal = undefined;
    },
  };
}
