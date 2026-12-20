import { rotatingDrum, promenade } from "/visuals/packages/habitats/index.js";
import { orbitalSky } from "/visuals/packages/space/index.js";
import type { Template } from "/visuals/core/registry.js";

// Connect AlgeBench lesson roles to a procedural model without exposing the
// lesson, browser or viewer to the asset library.
export function drumTemplate(): Template {
  let asset: ReturnType<typeof rotatingDrum> | undefined;
  return {
    mount({ declares, mesh, position, trajectory, unit }, surfaces) {
      if (!declares("hull_shell") || !declares("strut_e_top")) return;
      const model = (asset ??= rotatingDrum(surfaces));
      const preview = trajectory("person_walk");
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
          const strut = mesh("strut_e_top");
          if (!strut || !mesh("hull_shell")) return false;
          const { x, y } = strut.position;
          radius = Math.round((Math.hypot(x, y) / unit) * 1e6) / 1e6;
          spin = Math.atan2(y, x);
          return radius >= 20 && radius <= 1000;
        },
        update(interior) {
          const observer =
            position("person_walk") ??
            position("gravity_vec") ??
            position("person_stat") ??
            preview();
          const [ox = 0, oy = 0, height = 12.5] = observer ?? [];
          angle = Math.atan2(oy, ox);
          z = height;
          model.update(radius, spin, angle, z, interior);
        },
        bounds: () =>
          new THREE.Sphere(new THREE.Vector3(), Math.hypot(radius + 11, 26)),
        flight: {
          name: "Habitat",
          home: {
            name: "Follow walker",
            distance: -5,
            path: (distance) => promenade(radius, angle, z, distance),
          },
          others: [
            {
              name: "Fixed deck",
              path: (distance) =>
                promenade(radius, spin + Math.PI, 12.5, distance),
            },
            {
              name: "High angle",
              distance: -5,
              pitch: -0.62,
              path: (distance) => promenade(radius, angle, z, distance, 4.5),
            },
          ],
        },
        dispose: () => model.root.removeFromParent(),
      };
    },
    dispose: () => asset?.dispose(),
  };
}
