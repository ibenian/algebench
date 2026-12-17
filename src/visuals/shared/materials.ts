// Per-lesson cache. Radius changes replace geometry and materials but keep
// their maps alive until the lesson is unloaded.
export function surfaceLibrary() {
  const textures = new Map<string, import("three").CanvasTexture>();
  function map(name: string, paint: (ctx: CanvasRenderingContext2D) => void) {
    const existing = textures.get(name);
    if (existing) return existing;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    paint(ctx);
    const texture = new THREE.CanvasTexture(canvas);
    textures.set(name, texture);
    return texture;
  }
  return {
    paintedMetal: () =>
      new THREE.MeshPhongMaterial({
        shininess: 36,
        specular: 0x877c72,
        side: THREE.DoubleSide,
        map: map("painted-metal", (ctx) => {
          ctx.fillStyle = "#eeeef1";
          ctx.fillRect(0, 0, 128, 128);
          ctx.strokeStyle = "#747882";
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, 126, 126);
          ctx.fillStyle = "#636873";
          for (const x of [6, 120])
            for (const y of [6, 120]) ctx.fillRect(x, y, 2, 2);
        }),
      }),
    warmGlass: () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.92,
        map: map("warm-glass", (ctx) => {
          const g = ctx.createLinearGradient(0, 0, 0, 128);
          g.addColorStop(0, "#735444");
          g.addColorStop(0.5, "#ffffef");
          g.addColorStop(1, "#ffaca1");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, 128, 128);
          ctx.fillStyle = "#373942";
          ctx.fillRect(62, 0, 4, 128);
        }),
      }),
    lightStrip: () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    dispose() {
      textures.forEach((t) => t.dispose());
      textures.clear();
    },
  };
}
