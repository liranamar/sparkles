// Home intro (Figma: sparkles / home → home2).
// Hills and poles are CSS. This drives the windmill vanes:
//   appear on their poles → turn slowly → speed up a lot → break off the poles
//   → the big one bursts and fills the screen with blue → "it starts with a spark".
(function () {
  const scene = document.getElementById("home-scene");
  if (!scene) return;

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

  const finish = () => {
    blue.style.opacity = 1;
    vaneLayer.style.display = "none";
    scene.classList.add("is-burst");
  };

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return;
  }

  // Timeline (seconds from load)
  const APPEAR = 1.0;   // fade/grow in on the pole
  const SPEED_UP = 4.4; // start accelerating (eases in, no jolt)
  const TOP = 6.6;      // full speed
  const BREAK = 6.3;    // vanes leave the poles
  const BURST = 7.0;    // screen is fully blue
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
    // a touch of blur sells the speed; it clears again as the big vane bursts
    const blur = 3 * ramp * (1 - clamp01((t - BREAK) / 0.4));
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
      v.el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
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
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
