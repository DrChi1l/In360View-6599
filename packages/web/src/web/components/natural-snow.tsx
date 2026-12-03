import { useEffect, useRef } from "react";

type Particle = {
  x: number; y: number; radius: number; speed: number;
  wind: number; sway: number; frequency: number; phase: number;
  opacity: number; sprite: number;
};
const random = (min: number, max: number) => min + Math.random() * (max - min);

/** Soft irregular white flakes, not repeating snowflake icons. Sprites are painted once. */
function makeSprites() {
  return Array.from({ length: 12 }, (_, i) => {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 64;
    const c = sprite.getContext("2d");
    if (!c) return sprite;
    const soft = i >= 8;
    const halo = c.createRadialGradient(32, 32, 0, 32, 32, 30);
    halo.addColorStop(0, "rgba(255,255,255,.95)");
    halo.addColorStop(soft ? .30 : .45, "rgba(255,255,255,.8)");
    halo.addColorStop(soft ? .70 : .65, "rgba(255,255,255,.18)");
    halo.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = halo;
    c.fillRect(0, 0, 64, 64);
    if (!soft) {
      c.fillStyle = "rgba(255,255,255,.88)";
      c.beginPath();
      for (let j = 0; j < 9; j++) {
        const theta = j / 9 * Math.PI * 2;
        const radius = random(8, 17);
        const x = 32 + Math.cos(theta) * radius;
        const y = 32 + Math.sin(theta) * radius;
        if (j === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.closePath(); c.fill();
    }
    return sprite;
  });
}

/** Local, responsive snowfall. Random starting positions and new paths at each respawn. */
export function NaturalSnow({animated=true}:{animated?:boolean}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const sprites = makeSprites();
    let width = 0, height = 0, particles: Particle[] = [];
    let frame = 0, last = 0, time = 0, visible = true, disposed = false;

    function newParticle(initial: boolean): Particle {
      const depth = Math.random();
      // Most flakes are small and distant; a handful are soft and close to the lens.
      const near = depth > .83;
      const radius = near ? random(3.5, 7.2) : depth > .48 ? random(1.8, 3.8) : random(.65, 1.8);
      return {
        x: random(-15, width + 15), y: initial ? random(0, height) : random(-65, -9),
        radius, speed: near ? random(21, 31) : depth > .48 ? random(13, 23) : random(7, 15),
        wind: random(-5, 9), sway: random(2, 8),
        frequency: random(.35, 1.45), phase: random(0, Math.PI * 2),
        opacity: near ? random(.22, .48) : depth > .48 ? random(.58, .88) : random(.42, .78),
        sprite: near ? Math.floor(random(8, 12)) : Math.floor(random(0, 8)),
      };
    }

    function paint() {
      ctx!.clearRect(0, 0, width, height);
      for (const p of particles) {
        // Fade the central text area subtly, while keeping snow visible over the photograph.
        const dx = (p.x - width / 2) / Math.max(1, Math.min(width * .39, 410));
        const dy = (p.y - height * .49) / Math.max(1, height * .35);
        const textSoftening = Math.max(0, 1 - dx * dx - dy * dy);
        ctx!.globalAlpha = p.opacity * (1 - .38 * textSoftening);
        // Transparent sprite margin makes the actual visible flake smaller than its drawing box.
        const r = p.radius * 2;
        ctx!.drawImage(sprites[p.sprite], p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx!.globalAlpha = 1;
    }

    function stop() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; }
    function tick(now: number) {
      frame = 0;
      if (disposed || !animated || !visible || document.hidden || !width || !height) return;
      if (!last) last = now;
      const elapsed = now - last;
      if (elapsed >= 30) {
        const dt = Math.min(elapsed / 1000, .065);
        last = now; time += dt;
        const breeze = Math.sin(time * .24) * 4 + Math.sin(time * .53 + 1) * 2;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const flutter = Math.sin(time * p.frequency + p.phase) * p.sway;
          p.x += (p.wind + flutter + breeze) * dt;
          p.y += p.speed * (1 + .10 * Math.sin(time * p.frequency + p.phase)) * dt;
          if (p.y > height + 18 || p.x < -36 || p.x > width + 36) particles[i] = newParticle(false);
        }
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function start() {
      if (!frame && !disposed && animated && visible && !document.hidden && width && height) {
        last = 0; frame = requestAnimationFrame(tick);
      }
    }
    function resize() {
      const rect = canvas!.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) { stop(); return; }
      width = rect.width; height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(310, Math.max(125, Math.round(width * height / 2300)));
      particles = Array.from({ length: !animated ? Math.min(65, count) : count }, () => newParticle(true));
      paint(); start();
    }
    function visibilityChanged() { if (document.hidden) stop(); else { resizeIfNeeded(); start(); } }
    const observer = typeof ResizeObserver!=="undefined" ? new ResizeObserver(resize) : null;
    observer?.observe(canvas);
    window.addEventListener("resize", resize);
    const intersection = typeof IntersectionObserver!=="undefined" ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) { resizeIfNeeded(); start(); } else stop();
    }) : null;
    intersection?.observe(canvas);
    function resizeIfNeeded(){
      const rect=canvas!.getBoundingClientRect();
      if(Math.abs(rect.width-width)>1||Math.abs(rect.height-height)>1||!width||!height)resize();
    }
    document.addEventListener("visibilitychange", visibilityChanged);
    resize();
    return () => {
      disposed = true; stop(); observer?.disconnect(); intersection?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [animated]);
  return <canvas ref={ref} className="christmas-natural-snow" aria-hidden="true" />;
}
