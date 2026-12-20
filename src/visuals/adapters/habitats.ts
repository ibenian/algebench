import { rotatingDrum, promenade } from "/visuals/packages/habitats/index.js";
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
  const assets = new Map<Ring, ReturnType<typeof rotatingDrum>>();
  return {
    mount({ declares, mesh, position, trajectory, unit }, surfaces) {
      if (!declares("hull_shell") || !declares("strut_e_top")) return;
      const levels: Ring[] = [];
      for (const level of ["middle", "inner"] as const) {
        const { prefix } = rings[level];
        if (declares(prefix + "hull_shell") && declares(prefix + "strut_e_top"))
          levels.push(level);
      }
      levels.unshift(levels.length ? "outer" : "single");
      return levels.map((level): VisualObject => {
        const { name, prefix, accent } = rings[level];
        const model =
          assets.get(level) ??
          rotatingDrum(surfaces, { sharedHub: !!prefix, accent });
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
              distance: -5,
              path: (distance) => promenade(radius, angle, z, distance),
            },
            others: prefix
              ? []
              : [
                  {
                    name: "Fixed deck",
                    path: (distance) =>
                      promenade(radius, spin + Math.PI, 12.5, distance),
                  },
                  {
                    name: "High angle",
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
    },
    dispose: () => {
      for (const asset of assets.values()) asset.dispose();
      assets.clear();
    },
  };
}
