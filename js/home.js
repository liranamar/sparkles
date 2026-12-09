// Home intro (Figma: sparkles / home → home2).
// Hills and poles are CSS. This drives the windmill vanes:
//   appear on their poles → turn slowly → speed up a lot → break off the poles
//   → the big one bursts and fills the screen with blue → "it starts with a spark"
//   → the diving board slides in, the bottom turns to waves, the diver walks the
//     board, dives in, and the page drops down to the work.
(function () {
  const scene = document.getElementById("home-scene");
  if (!scene) return;

  // the intro is the top of the page: start there on reload too
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  const vanes = [...scene.querySelectorAll(".vane")].map((el) => {
    const [hx, hy] = el.dataset.hub.split(" ").map(Number);
    return {
      el, hx, hy,
      delay: Number(el.dataset.delay),      // when it shows up (s)
      speed: 360 / Number(el.dataset.turn), // slow windmill speed (deg/s)
      angle: 0,
      big: hx === 960,                      // the middle one bursts into the blue
    };
  });
  const blue = scene.querySelector(".home__blue");
  const vaneLayer = scene.querySelector(".home__vanes");
  const board = scene.querySelector(".home__board");
  const water = scene.querySelector(".home__water");
  const diver = scene.querySelector(".home__diver");
  const work = document.getElementById("work");

  const finish = () => {
    blue.style.opacity = 1;
    vaneLayer.style.display = "none";
    scene.classList.add("is-burst");
  };

  // ---- water: the bottom of the blue turns into moving waves ----
  const SURFACE = 1050; // Figma: just under the board
  let splashAt = null;  // {x, t} once the diver hits the water
  function drawWater(level, time) {
    // level 0→1 raises the water from below the frame to SURFACE
    const base = 1080 + 40 - (1080 + 40 - SURFACE) * level;
    let d = `M0 1080 L0 ${base.toFixed(1)}`;
    for (let x = 0; x <= 1920; x += 16) {
      let y = base
        + 7 * Math.sin(x / 95 - time * 2.2)
        + 4 * Math.sin(x / 41 + time * 1.3);
      if (splashAt) {
        const k = time - splashAt.t;
        const dist = Math.abs(x - splashAt.x);
        // a ring of ripples running out from where the diver went in
        y += 26 * Math.exp(-k * 1.8) * Math.exp(-((dist - k * 260) ** 2) / 9000) * Math.sin(dist / 30 - k * 9);
      }
      d += ` L${x} ${y.toFixed(1)}`;
    }
    water.setAttribute("d", d + " L1920 1080 Z");
  }

  // ---- diver: walks the board upright, then flips into the Figma dive pose ----
  const UPRIGHT = -130;           // rotate the dive pose so the head is up
  const FEET = 1015 - 56;         // centre height when standing on the board's top line
  const WALK_FROM = -90, WALK_TO = 640;
  const ENTRY = { x: 1005, y: 1135 }; // under the surface, past the Figma pose (946, 958)
  function placeDiver(x, y, rot, opacity) {
    diver.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
    diver.setAttribute("opacity", opacity);
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    finish();
    board.setAttribute("transform", "translate(0 0)");
    drawWater(1, 0);
    placeDiver(946, 958, 0, 1); // as drawn in Figma
    return;
  }

  // Timeline (seconds from load)
  const APPEAR = 0.6;   // fade/grow in on the pole
  const SPEED_UP = 1.9; // start accelerating (eases in, no jolt)
  const TOP = 3.6;      // full speed
  const BREAK = 3.3;    // vanes leave the poles
  const BURST = 3.9;    // screen is fully blue
  const MAX_SPEED = 1100; // deg/s — kept under ~20°/frame so it never strobes backwards

  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeIn = (x) => x * x * x;
  const smoother = (x) => x * x * x * (x * (x * 6 - 15) + 10); // 0→1 with flat ends

  let t = 0;
  let last = null;
  let done = false;

  function frame(now) {
    if (last === null) last = now;
    const dt = Math.min(0.05, (now - last) / 1000); // cap so a background tab doesn't jump the story
    t += dt;
    last = now;

    // acceleration: interpolate speed on a log scale so every moment feels like
    // the same "push" — slow → fast with no step in between
    const ramp = smoother(clamp01((t - SPEED_UP) / (TOP - SPEED_UP)));
    const b = clamp01((t - BREAK) / (BURST - BREAK)); // break-off / burst progress
    const lift = easeOut(clamp01((t - (BREAK - 0.35)) / 0.5)); // little hop off the pole

    for (const v of vanes) {
      const local = t - v.delay;
      if (local <= 0) continue;
      const speed = v.speed * Math.pow(MAX_SPEED / v.speed, ramp);
      v.angle = (v.angle + speed * Math.min(dt, local)) % 360;

      const show = easeOut(clamp01(local / APPEAR));
      let scale = 0.2 + 0.8 * show;
      let dx = 0;
      let dy = -18 * lift;
      let opacity = show;

      if (b > 0) {
        if (v.big) {
          scale *= 1 + 70 * easeIn(b); // fills the screen with its blue
        } else {
          const dir = Math.sign(v.hx - 960) || 1;
          dx = dir * 520 * easeIn(b);
          dy -= 420 * easeIn(b);
          scale *= 1 + 5 * easeIn(b);
          opacity *= 1 - b;
        }
      }

      v.el.style.opacity = opacity;
      v.el.setAttribute(
        "transform",
        `translate(${v.hx + dx} ${v.hy + dy}) rotate(${v.angle}) scale(${scale}) translate(${-v.hx} ${-v.hy})`
      );
    }

    // clean full-blue screen at the end of the burst
    blue.style.opacity = easeIn(clamp01((b - 0.5) / 0.5));

    if (b >= 1 && !done) {
      done = true;
      finish();
      afterBurst(now);
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- part two, seconds after the screen turns blue ----
  // (title grows in at .45s and the sparks pop by ~2.5s — that part is CSS)
  const BOARD_IN = 2.0, BOARD_DUR = 0.7;
  const WATER_IN = 2.2, WATER_DUR = 0.9;
  const WALK_IN = 2.6, WALK_DUR = 2.6;
  const PAUSE = 0.9;     // hesitation at the end of the board
  const DIVE_DUR = 0.85;
  const SCROLL_AT = 0.5; // after the splash
  const STEP = 0.38;     // seconds per step

  // don't yank the page if the visitor already scrolled or touched it
  let userMoved = false;
  const stop = () => { userMoved = true; };
  ["wheel", "touchstart", "keydown"].forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));

  function afterBurst(start) {
    let t2 = 0, prev = start, scrolled = false;
    function step(now) {
      t2 += Math.min(0.05, (now - prev) / 1000);
      prev = now;

      // board slides in from the left
      const bp = easeOut(clamp01((t2 - BOARD_IN) / BOARD_DUR));
      board.setAttribute("transform", `translate(${(-760 * (1 - bp)).toFixed(1)} 0)`);

      // water rises and keeps moving
      drawWater(easeOut(clamp01((t2 - WATER_IN) / WATER_DUR)), t2);

      // walk: little hops, rocking from foot to foot
      const wt = t2 - WALK_IN;
      const diveStart = WALK_DUR + PAUSE;
      if (wt > WALK_DUR && wt <= diveStart) {
        // at the edge: a peek over, a moment of doubt, a little crouch… and go
        const p = (wt - WALK_DUR) / PAUSE;
        const peek = 14 * Math.sin(Math.PI * clamp01(p / 0.55));
        const crouch = 8 * smoother(clamp01((p - 0.7) / 0.3));
        placeDiver(WALK_TO, FEET + crouch, UPRIGHT + peek, 1);
      } else if (wt > 0 && wt <= WALK_DUR) {
        const p = wt / WALK_DUR;
        const x = WALK_FROM + (WALK_TO - WALK_FROM) * p;
        const phase = (wt / STEP) * Math.PI;
        const hop = Math.abs(Math.sin(phase)) * 10;
        placeDiver(x, FEET - hop, UPRIGHT + 7 * Math.sin(phase), 1);
      } else if (wt > diveStart) {
        // header: spring up off the end of the board, flip forward, go in head first
        const u = clamp01((wt - diveStart) / DIVE_DUR);
        const x = WALK_TO + (ENTRY.x - WALK_TO) * u;
        const y = FEET + (ENTRY.y - FEET) * (u * u) - 190 * 4 * u * (1 - u) * (1 - u * 0.4);
        const turn = smoother(clamp01(u * 1.15));
        placeDiver(x, y, UPRIGHT + (0 - UPRIGHT + 20) * turn, 1);
        if (u >= 0.93 && !splashAt) splashAt = { x: ENTRY.x - 20, t: t2 };
      }

      // then drop down to the work
      if (splashAt && !scrolled && t2 - splashAt.t > SCROLL_AT) {
        scrolled = true;
        if (!userMoved && window.scrollY < 20 && work) {
          work.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }

      // keep the waves alive for a while after the dive
      if (!splashAt || t2 - splashAt.t < 6) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
})();
