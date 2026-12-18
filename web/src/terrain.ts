/** Orthographic block field. One column is one block. The Fuji relief is decorative. */
export type FieldState = {
  ranges: [number, number][];
  active?: number[];
  focus?: number;
  hits: number[];
  gap: number | null;
  preview: boolean;
  moving: boolean;
  hover: number | null;
  reduced: boolean;
  lightBackground?: boolean;
};
type Point = { x: number; z: number };
type Tile = Point & { altitude: number; window: number; index: number; seed: number };
const { cos, sin, min, max, exp, hypot } = Math;
const fraction = (n: number) => n - Math.floor(n);
const rand = (seed: number) => fraction(sin(seed * 127.1 + 311.7) * 43758.5453);
const mix = (a: number, b: number, q: number) => a + (b - a) * q;
const centers = Array.from({ length: 20 }, (_, i) => ({
  x: ((i % 5) - 2) * 11.6,
  z: (Math.floor(i / 5) - 1.5) * 11.6,
}));
const tiles: Tile[] = [];
for (let w = 0; w < 20; w++) {
  for (let k = 0; k < 100; k++) {
    const seed = 100 * w + k;
    const x = centers[w].x + (k % 10) - 4.5,
      z = centers[w].z + Math.floor(k / 10) - 4.5;
    const radius = hypot(x * 0.88, z + 2);
    const theta = Math.atan2(z + 2, x);
    const ridges = sin(theta * 8 + radius * 0.17) * 0.72 + sin(theta * 14) * 0.45;
    const mountain = 16 * exp(-Math.pow(max(0, (radius - 1.6) / 8.8), 1.46));
    const hills = (1.1 + sin(x * 0.35 + 0.5 * sin(z * 0.3)) * 0.75 + cos(z * 0.51) * 0.65) * 1.3;
    const altitude = max(
      0.5,
      mountain + min(1, radius / 3) * ridges * exp(-radius * 0.049) + hills + rand(seed) * 0.83,
    );
    tiles.push({ x, z, altitude, index: k, window: w, seed });
  }
}

const paints = Array.from({ length: 128 }, (_, i) => {
  const value = 24 + 231 * (i / 127);
  return [1, 0.64, 0.29].map((factor) => {
    const shade = Math.round(value * factor);
    return `rgb(${shade},${shade},${shade})`;
  });
});
const summit = ["#ff6869", "#e84142", "#a61d27"];
const highlight = ["#fff", "#ccc", "#888"];
const problem = ["#888", "#555", "#222"];

export function drawTerrain(
  canvas: HTMLCanvasElement,
  initial: FieldState,
  hover: (idx: number | null) => void,
) {
  const ctx = canvas.getContext("2d", { alpha: true })!;
  let state = initial;
  let w = 0,
    h = 0,
    ratio = 1,
    id = 0,
    prev = 0,
    live = true,
    dirty = true;
  let pitch = 0.405,
    yaw = 0.59,
    scale = 1,
    centerX = 0,
    centerZ = 0;
  let sx = 0,
    sz = 0,
    clock = 0;
  let pointer: { x: number; y: number } | null = null;
  let lastHover: number | null = null;
  const levels = centers.map(() => 1);
  const rotation = () => ({ c: cos(yaw), s: sin(yaw) });
  let sorted = [...tiles];
  function order() {
    const { c, s } = rotation();
    sorted = tiles.slice().sort((a, b) => (a.x - b.x) * s + (a.z - b.z) * c);
  }
  order();
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    ratio = min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    dirty = true;
    wake();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    live = e.isIntersecting;
    if (live) wake();
  });
  io.observe(canvas);
  function polygon(fill: string, ...p: number[]) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  function halo(x: number, y: number, r: number, rgb: string) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, rgb);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function tick(time: number) {
    id = 0;
    if (!live || !w || !h) return;
    const delta = min(64, time - prev);
    if (!dirty && delta < 32) {
      wake();
      return;
    }
    prev = time;
    const move = !state.reduced && state.moving;
    if (move) clock += delta / 1000;
    const lerp = state.reduced ? 1 : 1 - exp(-max(12, delta) / 170);
    const active = state.active,
      solo = active?.length === 1 ? active[0] : -1;
    const goal = centers[solo] || { x: 0, z: 0 };
    const zoom = solo < 0 ? 1 : state.hits.length || state.gap !== null ? 2.16 : 1.55;
    centerX = mix(centerX, goal.x, lerp);
    centerZ = mix(centerZ, goal.z, lerp);
    scale = mix(scale, zoom, lerp);
    const previousYaw = yaw;
    yaw = mix(yaw, 0.59 + sx, lerp * 0.8);
    pitch = mix(pitch, 0.405 + sz, lerp * 0.8);
    if (Math.abs(yaw - previousYaw) > 0.00001) order();
    let settling =
      Math.abs(scale - zoom) > 0.001 ||
      Math.abs(centerX - goal.x) + Math.abs(centerZ - goal.z) > 0.002 ||
      Math.abs(yaw - 0.59 - sx) > 0.0005 ||
      Math.abs(pitch - 0.405 - sz) > 0.0005;
    for (let i = 0; i < 20; i++) {
      const target = !active ? 1 : active.includes(i) ? 1 : 0.05;
      levels[i] = mix(levels[i], target, lerp);
      if (Math.abs(levels[i] - target) > 0.002) settling = true;
    }
    const { c, s } = rotation();
    // Let the welcome mountain fill the frame. Replays need extra room for labels.
    const u = (state.preview ? min(w / 73, h / 40) : min(w / 77, h / 38.4)) * scale;
    const ox = w * 0.5,
      oy = h * 0.565 + u * (scale - 1) * 1.6;
    const X = (x: number, z: number) => ox + ((x - centerX) * c - (z - centerZ) * s) * u;
    const Y = (x: number, z: number) => oy + ((x - centerX) * s + (z - centerZ) * c) * pitch * u;
    ctx.clearRect(0, 0, w, h);
    // Faint coordinate plane, extended past the perimeter of the search space.
    const ink = state.lightBackground ? "0,0,0" : "255,255,255";
    ctx.strokeStyle = `rgba(${ink},0.14)`;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    for (let i = -54; i <= 54; i += 3) {
      ctx.moveTo(X(i, -58), Y(i, -58));
      ctx.lineTo(X(i, 58), Y(i, 58));
      ctx.moveTo(X(-58, i), Y(-58, i));
      ctx.lineTo(X(58, i), Y(58, i));
    }
    ctx.stroke();
    halo(w * 0.53, h * 0.49, w * 0.36, `rgba(${ink},0.09)`);
    for (let i = 1; i <= 86; i++) {
      const px = rand(i * 3) * w,
        py = fraction(rand(i + 344) - 0.017 * clock) * h;
      const a = 0.42 + 0.37 * sin(i * 3.1 + clock * 1.7);
      ctx.fillStyle = `rgba(${ink},${a * 0.55})`;
      ctx.fillRect(px, py, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
    }
    const dx = u * c * 0.46,
      dz = u * s * 0.46,
      ax = dx * pitch,
      az = dz * pitch;
    const markers: { x: number; y: number; label: string; warning: boolean }[] = [];
    const sweep = ((clock * 0.15) % 1) * 100 - 50;
    let hovered: number | null = null;
    for (const tile of sorted) {
      const { x, z, window: i, index, altitude, seed } = tile;
      const range = state.ranges[i];
      if (!range || range[0] + index > range[1]) continue;
      const block = range[0] + index;
      const found = state.hits.includes(block);
      const lost = state.gap === i;
      const focus = state.focus === i;
      const over = state.hover === i;
      const a = levels[i];
      const px = X(x, z);
      if (px < -u || px > w + u) continue;
      const py = Y(x, z);
      const ripple = !state.reduced
        ? (state.preview ? 0.45 : 0.22) * sin(x * 0.32 + z * 0.14 + clock * 1.3)
        : 0;
      const wave = !state.reduced ? max(0, 1 - Math.abs(x - z * 0.4 - sweep) / 4) : 0;
      const alt =
        (altitude + ripple + wave * (state.preview ? 1.15 : 0.5)) * a +
        (0.25 + rand(seed) * 0.25) +
        (over ? 0.72 : 0);
      const top = py - alt * u;
      if (top > h + u || py < 0) continue;
      const light =
        (0.235 + altitude * 0.042 + rand(seed) * 0.15 + 0.055 * sin(z / 4) + wave * 0.32) * a +
        (over ? 0.35 : 0) +
        (focus ? 0.22 : 0);
      const tone = state.preview && altitude >= 16
        ? summit
        : found
          ? highlight
          : lost
            ? problem
            : paints[min(127, max(0, Math.floor(light * 127)))];
      // The three visible faces of each column have different lighting.
      const lx = px - dx - dz,
        ly = top + ax - az;
      const rx = px + dx + dz,
        ry = top - ax + az;
      const bx = px + dx - dz,
        by = top + ax + az;
      polygon(tone[1], lx, ly, bx, by, bx, py + ax + az, lx, py + ax - az);
      polygon(tone[2], bx, by, rx, ry, rx, py - ax + az, bx, py + ax + az);
      polygon(tone[0], px - dx + dz, top - ax - az, rx, ry, bx, by, lx, ly);
      if (
        pointer &&
        pointer.x >= lx &&
        pointer.x <= rx &&
        pointer.y >= top - ax - az &&
        pointer.y <= py + ax + az
      )
        hovered = i;
      if (found || (lost && index === 44))
        markers.push({ x: px, y: top, label: lost ? "RPC ×" : "#" + block, warning: lost });
    }
    if (hovered !== lastHover) {
      lastHover = hovered;
      hover(hovered);
    }
    if (state.preview)
      markers.push({ x: X(0.5, -2), y: Y(0.5, -2) - u * 17, label: "", warning: false });
    if (!state.preview && state.focus !== undefined && !markers.length) {
      const q = centers[state.focus];
      markers.push({
        x: X(q.x, q.z),
        y: Y(q.x, q.z) - u * 5,
        label: "#" + state.ranges[state.focus][1],
        warning: false,
      });
    }
    for (const [j, mark] of markers.entries()) {
      const x = max(48, min(w - 48, mark.x)),
        y = max(24, min(h - 25, mark.y));
      const tone = mark.warning || state.lightBackground ? problem : highlight;
      const rgb = ink;
      const color = "rgb(" + rgb + ")";
      const r = state.preview ? max(u * 0.96, 6) : max(6, u * 0.63);
      const high = max(
        18,
        y - (state.preview ? 2.2 * r : 4.7 * r) - (move ? sin(clock * 2) * 2 : 0),
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, high);
      ctx.stroke();
      if (!state.lightBackground) halo(x, high, r * 4.8, "rgba(" + rgb + ",0.47)");
      for (let k = 0; k < 2; k++) {
        const progress = fraction(clock * 0.56 + k * 0.5);
        ctx.strokeStyle = "rgba(" + rgb + "," + 0.8 * (1 - progress) + ")";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, r * (1 + progress * 5), r * (0.45 + progress * 2.15), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      polygon(tone[1], x - r, high, x, high + r * 0.5, x, high + r * 1.55, x - r, high + r);
      polygon(tone[2], x, high + r * 0.5, x + r, high, x + r, high + r, x, high + r * 1.55);
      polygon(tone[0], x - r, high, x, high - r * 0.5, x + r, high, x, high + r * 0.5);
      if (mark.label) {
        ctx.font = "bold 12px JetBrains, monospace";
        const len = ctx.measureText(mark.label).width + 18;
        const ty = max(15, high - 30 - (j % 2) * 12);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x - len / 2, ty - 12, len, 24, 6);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = state.lightBackground ? "#fff" : "#111";
        ctx.fillText(mark.label, x, ty + 0.5);
      }
    }
    dirty = false;
    if (move || settling) wake();
  }
  function wake() {
    if (!id && live) id = requestAnimationFrame(tick);
  }
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    if (!state.reduced) {
      sx = (pointer.x / w - 0.5) * 0.16;
      sz = (pointer.y / h - 0.5) * 0.07;
    }
    dirty = true;
    wake();
  }
  function clear() {
    pointer = null;
    sx = 0;
    sz = 0;
    lastHover = null;
    hover(null);
    dirty = true;
    wake();
  }
  canvas.addEventListener("pointermove", point);
  canvas.addEventListener("pointerleave", clear);
  resize();
  return {
    set(next: FieldState) {
      state = next;
      dirty = true;
      wake();
    },
    stop() {
      cancelAnimationFrame(id);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", point);
      canvas.removeEventListener("pointerleave", clear);
    },
  };
}
