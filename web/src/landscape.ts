// The print stays still. Draw in its original coordinates so the flock, mist
// and reflected light stay on the same features at every crop.
type Pen = CanvasRenderingContext2D;

function bird(ctx: Pen, t: number, x: number, y: number, size: number, phase: number) {
  const beat = t * 9 + phase;
  const glide = (1 + Math.cos(t * 1.8 + phase)) / 2;
  const lift = -5 + Math.sin(beat) * 15 * glide;
  ctx.save();
  ctx.translate(x, y + Math.sin(beat) * glide + 4 * Math.cos(t + phase));
  ctx.scale(size, size);
  ctx.rotate(-0.1 + 0.1 * Math.sin(t * 1.6 + phase));
  ctx.fillStyle = "#132b37";
  ctx.beginPath();
  // Far wing, body and forked tail, then the nearer, longer wing.
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(8, lift * 0.8 - 3, 21, lift * 0.65);
  ctx.lineTo(5, 1);
  ctx.lineTo(10, -1);
  ctx.lineTo(15, 1);
  ctx.quadraticCurveTo(9, 1, 6, 3);
  ctx.quadraticCurveTo(1, 6, -6, 4);
  ctx.lineTo(-16, 7);
  ctx.lineTo(-12, 3);
  ctx.lineTo(-18, 2);
  ctx.lineTo(-6, 1);
  ctx.quadraticCurveTo(-13, lift * 0.7 - 1, -24, lift);
  ctx.quadraticCurveTo(-10, lift - 2, 2, 0);
  ctx.fill();
  ctx.restore();
}

function flock(ctx: Pen, time: number) {
  // A feathered patch of sunlit haze covers the three printed silhouettes.
  ctx.save();
  ctx.translate(550, 187);
  ctx.scale(1.6, 1);
  const haze = ctx.createRadialGradient(0, 0, 92, 0, 0, 144);
  haze.addColorStop(0, "#ffffdf");
  haze.addColorStop(1, "#ffffdf00");
  ctx.fillStyle = haze;
  ctx.fillRect(-144, -144, 288, 288);
  ctx.restore();

  const progress = ((time + 10) % 25) / 25;
  ctx.globalAlpha = Math.min(1, progress * 8, (1 - progress) * 8);
  const x = 285 + 845 * progress;
  const y = 235 - 135 * progress - 29 * Math.sin(progress * Math.PI);
  bird(ctx, time, x, y, 1.05, 0);
  bird(ctx, time, x - 90 + 8 * Math.sin(time * 0.8), y + 42, 0.76, 2);
  bird(ctx, time, x - 157, y + 79 + 9 * Math.sin(time * 0.7), 0.53, 4);
  ctx.globalAlpha = 1;
}

function mist(ctx: Pen, x: number, y: number, width: number, height: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(width, height);
  const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fog.addColorStop(0, "#fff9e6aa");
  fog.addColorStop(1, "#fff9e600");
  ctx.fillStyle = fog;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function lake(ctx: Pen, t: number) {
  // The shoreline starts at y=838. Keep ripples clear of the gate and the right bank.
  for (let i = 0; i < 95; i++) {
    const depth = ((i * 43) % 97) / 97;
    const wave = Math.sin(i * 3.2 + t * (1.3 + (i % 7) * 0.21));
    const x = 350 + ((i * 307) % 750) + 10 * wave;
    const y = 840 + depth * 185 + wave * 2;
    const width = (9 + 32 * depth) * (1.2 + wave);
    ctx.globalAlpha = (0.5 + 0.5 * Math.cos(i + t * 2.2)) * 0.85;
    ctx.fillStyle = i % 4 === 0 ? "#244553" : x > 860 ? "#ffedb9" : "#fffef3";
    ctx.beginPath();
    ctx.ellipse(x, y, width, 0.6 + depth, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function draw(ctx: Pen, t: number) {
  ctx.clearRect(0, 0, 1536, 1024);
  flock(ctx, t);
  mist(ctx, 585 + 155 * Math.sin(t * 0.23), 590, 330, 19);
  mist(ctx, 1000 - 120 * Math.sin(t * 0.19), 536, 210, 14);
  mist(ctx, 775 + 170 * Math.cos(t * 0.17), 680, 290, 22);
  mist(ctx, 485 + 125 * Math.sin(t * 0.24), 750, 305, 24);
  lake(ctx, t);
}

export function animateLandscape(canvas: HTMLCanvasElement, button: HTMLButtonElement) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ctx = context;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let paused = false;
  let frame = 0;
  let previous = 0;
  let time = 0;

  function tick(now: number) {
    if (now - previous >= 1000 / 24) {
      time += previous ? Math.min(now - previous, 100) / 1000 : 0;
      previous = now;
      draw(ctx, time);
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    button.hidden = reduced.matches;
    if (reduced.matches) ctx.clearRect(0, 0, 1536, 1024);
    else if (!paused && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  button.addEventListener("click", () => {
    paused = !paused;
    button.classList.toggle("paused", paused);
    button.ariaLabel = button.title = (paused ? "Play" : "Pause") + " landscape animation";
    sync();
  });
  reduced.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  // Bound the raster cost on small screens and keep a sharp overlay on high-DPI displays.
  new ResizeObserver(([entry]) => {
    const width = Math.min(1536, Math.round(entry.contentRect.width * devicePixelRatio));
    if (!width || canvas.width === width) return;
    canvas.width = width;
    canvas.height = Math.round((width * 2) / 3);
    ctx.setTransform(width / 1536, 0, 0, canvas.height / 1024, 0, 0);
    if (!reduced.matches) draw(ctx, time);
  }).observe(canvas);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
}
