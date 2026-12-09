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
      gf: 1.6 + Math.random() * 1.4,        // gust rhythm, different per windmill
      gp: Math.random() * Math.PI * 2,
    };
  });
  const blue = scene.querySelector(".home__blue");
  const vaneLayer = scene.querySelector(".home__vanes");
  const board = scene.querySelector(".home__board");
  const water = scene.querySelector(".home__water");
  const diver = scene.querySelector(".home__diver");
  const stander = scene.querySelector(".home__stander");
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

  // ---- diver: walks the board in the standing pose, then dives in the jump pose ----
  const BOARD_LIFT = 40;              // board sits a bit higher than in Figma, clear of the waves
  const BOARD_TOP = 1014.7 - BOARD_LIFT; // top line of the board
  const WALK_FROM = -60, WALK_TO = 615; // feet x; Figma stands her at 584, the board ends at 691
  const ENTRY = { x: 1005, y: 1135 }; // under the surface, past the Figma dive pose (946, 958)
  function placeStander(x, lift, rot, opacity) {
    // pivot on the feet, so leaning looks like leaning
    stander.setAttribute("transform", `translate(${x.toFixed(1)} ${(BOARD_TOP - lift).toFixed(1)}) rotate(${rot.toFixed(1)})`);
    stander.setAttribute("opacity", opacity);
  }
  function placeDiver(x, y, rot, opacity) {
    diver.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
    diver.setAttribute("opacity", opacity);
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    finish();
    board.setAttribute("transform", `translate(0 ${-BOARD_LIFT})`);
    drawWater(1, 0);
    placeStander(584 + 38, 0, 0, 1); // standing on the board, as in Figma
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
      // wind isn't steady: each windmill gets its own gusts and lulls
      const gust = 1
        + 0.55 * Math.sin(local * v.gf + v.gp)
        + 0.3 * Math.sin(local * v.gf * 2.7 + v.gp * 1.9);
      const speed = Math.min(MAX_SPEED, v.speed * Math.max(0.25, gust) * Math.pow(MAX_SPEED / v.speed, ramp));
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
  const BOARD_IN = 2.6, BOARD_DUR = 0.7;   // once the last spark has popped
  const WATER_IN = 3.0, WATER_DUR = 0.9;
  const WALK_IN = 3.5, WALK_DUR = 2.6;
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
      board.setAttribute("transform", `translate(${(-760 * (1 - bp)).toFixed(1)} ${-BOARD_LIFT})`);

      // water rises and keeps moving
      drawWater(easeOut(clamp01((t2 - WATER_IN) / WATER_DUR)), t2);

      // walk: bouncy little steps, rocking from foot to foot
      const wt = t2 - WALK_IN;
      const diveStart = WALK_DUR + PAUSE;
      if (wt > 0 && wt <= WALK_DUR) {
        const p = wt / WALK_DUR;
        const x = WALK_FROM + (WALK_TO - WALK_FROM) * p;
        const phase = (wt / STEP) * Math.PI;
        placeStander(x, Math.abs(Math.sin(phase)) * 9, 4 * Math.sin(phase), 1);
      } else if (wt > WALK_DUR && wt <= diveStart) {
        // at the edge: a peek over, a moment of doubt, a little crouch… and go
        const p = (wt - WALK_DUR) / PAUSE;
        const peek = 12 * Math.sin(Math.PI * clamp01(p / 0.55));
        const crouch = -6 * smoother(clamp01((p - 0.7) / 0.3));
        placeStander(WALK_TO, crouch, peek, 1);
      } else if (wt > diveStart) {
        // header: spring up off the end of the board, tip forward, go in head first
        const u = clamp01((wt - diveStart) / DIVE_DUR);
        const sx = WALK_TO, sy = BOARD_TOP - 72; // body centre at take-off
        const x = sx + (ENTRY.x - sx) * u;
        const y = sy + (ENTRY.y - sy) * (u * u) - 170 * 4 * u * (1 - u) * (1 - u * 0.4);
        const swap = clamp01(u / 0.05); // near-instant hand-over from standing to diving pose
        placeStander(sx + (ENTRY.x - sx) * u, BOARD_TOP - (y + 72), 40 * u, 1 - swap);
        placeDiver(x, y, -95 + 115 * smoother(clamp01(u * 1.1)), swap);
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
