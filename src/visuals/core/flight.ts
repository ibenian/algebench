import type { Vector3 } from "three";

// Distances and sampled frames are local to the model. Presets stay stable
// while their path functions read the current simulation on each frame.
export type FlightCamera = {
  name: string;
  path(distance: number): { point: Vector3; up: Vector3; forward: Vector3 };
  follow?: boolean;
  /** Near clipping distance in model metres for cameras clear of the surface. */
  near?: number;
  yaw?: number;
  pitch?: number;
  distance?: number;
};
export type FlightSet = {
  name: string;
  home: FlightCamera;
  others?: readonly FlightCamera[];
};

export function cameraChoices<T extends { flight?: FlightSet }>(
  visible: readonly T[],
) {
  const owners = visible.filter((o) => o.flight);
  return owners.flatMap((owner) => {
    const set = owner.flight;
    if (!set) return [];
    return [set.home, ...(set.others ?? [])].map((camera) => ({
      owner,
      camera,
      label: owners.length > 1 ? set.name + " · " + camera.name : camera.name,
    }));
  });
}

// Leave the lesson buttons mounted for URL state, follow cameras and step
// changes. Flight presets do not participate in lesson camera selection.
export function flightPanel<T extends { flight?: FlightSet }>(
  panel: HTMLElement,
  select: (owner: T, camera: FlightCamera) => void,
) {
  const group = document.createElement("div");
  group.className = "flight-cameras";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Flight cameras");
  let active: FlightCamera | undefined;
  let home: FlightCamera | undefined;
  function show(objects: readonly T[]) {
    const choices = cameraChoices(objects).sort(
      (a, b) => Number(!!b.camera.follow) - Number(!!a.camera.follow),
    );
    const first = choices[0];
    if (!first) return;
    const initial = choices.find((c) => c.camera === home) ?? first;
    home = initial.camera;
    const buttons = new Map<FlightCamera, HTMLButtonElement>();
    function choose(item: typeof initial) {
      active = item.camera;
      buttons.forEach((button, camera) =>
        button.setAttribute("aria-pressed", String(camera === active)),
      );
      select(item.owner, item.camera);
    }
    group.replaceChildren();
    for (const choice of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = choice.label;
      button.onclick = () => choose(choice);
      group.append(button);
      buttons.set(choice.camera, button);
    }
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset";
    reset.title = "Return to flight start";
    reset.onclick = () => choose(initial);
    group.append(reset);
    panel.append(group);
    const previous = choices.find((c) => c.camera === active);
    if (previous)
      buttons.forEach((button, camera) =>
        button.setAttribute("aria-pressed", String(camera === active)),
      );
    else choose(initial);
  }
  return {
    show,
    hide() {
      group.remove();
      active = home = undefined;
    },
  };
}

// Fit a bounding sphere against the narrower viewport dimension.
export function fitDistance(
  radius: number,
  verticalFov: number,
  aspect: number,
) {
  const halfAngle = Math.atan(
    Math.tan((verticalFov * Math.PI) / 360) * Math.min(1, aspect),
  );
  return (radius * 1.1) / Math.sin(halfAngle);
}
