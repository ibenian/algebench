import {
  habitatDisk,
  rotatingDrum,
  catwalkRadius,
  serviceSpine,
  passageLimit,
  promenade,
} from "/visuals/packages/habitats/index.js";
import { orbitalSky } from "/visuals/packages/space/index.js";
import type { Template } from "/visuals/core/registry.js";
import type { VisualObject } from "/visuals/core/viewer.js";

const roles = [
  ["disk_a", "Center A", 0x55dfff],
  ["disk_b", "Side B", 0xffb85e],
  ["disk_c", "Side C", 0xcb9aff],
] as const;
const metres = (n: number) => Math.round(n * 1e6) / 1e6;

export function stackTemplate(): Template {
  const disks = new Map<string, ReturnType<typeof habitatDisk>>();
  const hoops = new Map<string, ReturnType<typeof rotatingDrum> & { originZ: number }>();
  let spine: ReturnType<typeof serviceSpine> | undefined;
  return {
    mount({ position, mesh, unit, declares, trajectory }, surfaces) {
      const objects: VisualObject[] = [];
      for (const [role, name, color] of roles) {
        if (!declares(role + "_rim")) continue;
        // A single hoop has no freight cylinder, radial train or cargo catwalk.
        const single = !declares(role + "_freight");
        const root = new THREE.Group();
        let radius = 0,
          spin = 0,
          observer = 0,
          freight = 0,
          car = 10;
        objects.push({
          root,
          sky: orbitalSky,
          available() {
            const p = position(role + "_rim"),
              storage = mesh(role + "_freight");
            if (!p) return false;
            const [x = 0, y = 0, z = 0] = p;
            radius = metres(Math.hypot(x, y));
            spin = Math.atan2(y, x);
            root.position.z = z;
            if (single) return !!mesh(role + "_floor_1") && radius >= 300 && radius <= 1000;
            if (!storage) return false;
            freight = metres(storage.scale.x / unit);
            return (
              radius >= 300 &&
              radius <= 1000 &&
              freight > 19 &&
              freight < radius / 6 - 6
            );
          },
          update(interior) {
            const z = root.position.z;
            const walker = position(role + "_walker");
            observer = walker
              ? Math.atan2(walker[1] ?? 0, walker[0] ?? 0)
              : spin;
            if (single) {
              let hoop = hoops.get(role);
              if (!hoop || hoop.originZ !== z) {
                hoop?.root.removeFromParent();
                hoop?.dispose();
                hoop = {
                  ...rotatingDrum(surfaces.atZ(z), { accent: color, stacked: true }),
                  originZ: z,
                };
                hoops.set(role, hoop);
              }
              if (hoop.root.parent !== root) root.add(hoop.root);
              hoop.update(radius, spin, observer, 12.5, interior);
              return;
            }
            let disk = disks.get(role);
            if (!disk || disk.originZ !== z) {
              disk?.dispose();
              disk = habitatDisk(surfaces, unit, z, color);
              disks.set(role, disk);
            }
            if (disk.root.parent !== root) root.add(disk.root);
            const shuttle = position(role + "_car");
            car = shuttle ? Math.hypot(shuttle[0] ?? 0, shuttle[1] ?? 0) : 10;
            disk.update(radius, spin, observer, freight, car, interior);
          },
          detail(x, y, z, pixelScale, parallel) {
            if (single) return hoops.get(role)?.detail(x, y, z - root.position.z);
            disks.get(role)?.detail(x, y, z, pixelScale, parallel);
          },
          bounds: () =>
            new THREE.Sphere(new THREE.Vector3(), Math.hypot(radius + 11, 46)),
          flight: {
            name,
            home: {
              name: "Walker",
              follow: true,
              interior: true,
              distance: -5,
              path: (d) => promenade(radius, observer, 12.5, d),
            },
            others: single ? [] : [
              {
                name: "Catwalk",
                distance: -5,
                interior: true,
                path: (d) => promenade(catwalkRadius(radius), spin, -7, d),
              },
              {
                name: "Rail",
                near: 2,
                path: (d) => {
                  const c = Math.cos(spin),
                    s = Math.sin(spin);
                  return {
                    point: new THREE.Vector3(
                      c * (car - 8 + d) - 11 * s,
                      s * (car - 8 + d) + 11 * c,
                      44,
                    ),
                    up: new THREE.Vector3(0, 0, 1),
                    forward: new THREE.Vector3(
                      8 * c + 11 * s,
                      8 * s - 11 * c,
                      -10,
                    ).normalize(),
                  };
                },
              },
            ],
          },
          dispose: () => root.removeFromParent(),
        });
      }
      const preview = trajectory("spine_carrier");
      const sealed = [false, false];
      const guide = (spine ??= serviceSpine(surfaces));
      objects.push({
        root: guide.root,
        available: () => !!position("disk_a_rim"),
        update(interior) {
          sealed[0] = (mesh("gate_b")?.scale.x ?? 0) > 2.5 * unit;
          sealed[1] = (mesh("gate_c")?.scale.x ?? 0) > 2.5 * unit;
          const car =
            position("spine_carrier") ?? (interior ? preview() : undefined);
          guide.update(car?.[2], sealed);
        },
        bounds: () => new THREE.Sphere(new THREE.Vector3(0, 0, -20), 281),
        flight: {
          name: "Spine",
          others: [
            {
              name: "Ride the tube",
              near: 0.06,
              interior: true,
              constrain: () => 0,
              path: () => guide.ride(),
              hint() {
                const z = guide.carZ();
                const section =
                  z < -100 ? "Side B" : z < 100 ? "Center A" : "Side C";
                const status = sealed[0]
                  ? "Seal B closed"
                  : section + " · z = " + Math.round(z) + " m";
                return status + " · Drag to look · Esc to exit";
              },
            },
            ...[
              { name: "Tube B", distance: -120 },
              { name: "Tube A", distance: 80 },
              { name: "Tube C", distance: 120 },
            ].map((view) => ({
              ...view,
              near: 0.1,
              interior: true,
              constrain: (d: number, prev: number) =>
                passageLimit(d, prev, sealed),
              path: (d: number) => ({
                point: new THREE.Vector3(3.4, 0, d),
                up: new THREE.Vector3(0, 1, 0),
                forward: new THREE.Vector3(0, 0, 1),
              }),
            })),
          ],
          home: {
            name: "End dock",
            near: 2,
            path: (d) => ({
              point: new THREE.Vector3(42, 0, Math.min(-315, -353 + d)),
              forward: new THREE.Vector3(-0.68, 0, 1).normalize(),
              up: new THREE.Vector3(0, 1, 0),
            }),
          },
        },
        dispose: () => guide.root.removeFromParent(),
      });
      return objects;
    },
    dispose() {
      for (const disk of disks.values()) disk.dispose();
      disks.clear();
      for (const hoop of hoops.values()) hoop.dispose();
      hoops.clear();
      spine?.dispose();
      spine = undefined;
    },
  };
}
