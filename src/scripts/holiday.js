/**
 * Christmas decorations: Santa hat on the logo, lights under the header, and a short snowfall that piles up.
 * site.ts loads this file only between the dates in HOLIDAY (src/data/site.ts).
 */
export function decorate() {
  const CFG = {
    // --- Santa hat ---
    hat: true,
    logoSelector: '[data-logo] img',
    hatWidth: 0.26,  // hat width as a fraction of the logo width
    hatX: 0.30,     // horizontal offset as a fraction of logo width (negative = further left)
    hatLift: -.60,   // how far the hat sits above the logo's top edge (fraction of hat height)
    hatRotate: -25,  // degrees

    // --- Christmas lights along the bottom of the header ---
    lights: true,
    headerSelector: '',     // leave blank to auto-detect the header around the logo
    lightsInside: false,    // false = hang just below the header edge; true = sit inside the header's bottom edge
    lightSpacing: 28,       // px between bulbs
    lightColors: ['#e3262e', '#1fae4b'], // red, green (alternating)
    lightsTwinkle: true,

    // --- Snow ---
    snow: true,
    oncePerSession: false, // true = only snow on the first page a visitor sees per browser session
    delayMs: 500,         // wait after page load before snow starts
    snowSeconds: 5,       // how long new flakes keep spawning
    flakes: 170,          // total flakes on a ~1200px-wide screen (scaled down on mobile)
    maxPile: 22,          // max height of the snow pile in px
    keepPile: true,       // true = pile stays on screen for the whole page view
    holdSeconds: 4,       // only used when keepPile is false: how long the pile stays before fading
  };

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Styles ----------
  const css = `
    .holiday-hat{position:absolute;pointer-events:none;z-index:5;transform-origin:50% 90%;
      filter:drop-shadow(0 2px 2px rgba(0,0,0,.25));animation:holidayHatIn .6s cubic-bezier(.3,1.6,.5,1) both}
    @keyframes holidayHatIn{from{opacity:0;transform:translateY(-12px) rotate(var(--holiday-rot)) scale(.8)}
      to{opacity:1;transform:translateY(0) rotate(var(--holiday-rot)) scale(1)}}
    #holiday-snow{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99999;
      transition:opacity 1.4s ease}
    .holiday-lights{position:absolute;left:0;right:0;height:20px;pointer-events:none;z-index:50;
      overflow:hidden;background-repeat:repeat-x;background-position:0 0}
    .holiday-lights.is-below{top:100%}
    .holiday-lights.is-inside{bottom:-4px}
    .holiday-bulb{position:absolute;top:5px;width:7px;height:10px;background:var(--c);
      border-radius:50% 50% 50% 50% / 40% 40% 60% 60%;
      background-image:radial-gradient(circle at 35% 30%,rgba(255,255,255,.75) 0 1.5px,transparent 2.5px);
      box-shadow:0 0 6px 1px var(--c)}
    .holiday-bulb::before{content:"";position:absolute;top:-3px;left:1.5px;width:4px;height:4px;
      background:#4a4a4a;border-radius:1px}
    .holiday-lights.twinkle .holiday-bulb{animation:holidayTwinkle 1.8s ease-in-out infinite alternate}
    @keyframes holidayTwinkle{0%{opacity:.45;box-shadow:0 0 2px 0 var(--c)}
      100%{opacity:1;box-shadow:0 0 8px 2px var(--c)}}
    @media (prefers-reduced-motion: reduce){.holiday-hat{animation:none;transform:rotate(var(--holiday-rot))}
      .holiday-lights.twinkle .holiday-bulb{animation:none}}
  `;
  const style = document.createElement('style');
  style.id = 'holiday-holiday-css';
  style.textContent = css;
  document.head.appendChild(style);

  // ---------- Santa hat ----------
  const HAT_SVG = `
    <svg viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M14 80 Q30 22 78 13 Q104 9 109 40 Q97 31 85 37 Q75 45 94 80 Z" fill="#d42a2a"/>
      <path d="M60 78 Q66 48 85 37 Q75 45 94 80 Z" fill="#a91d1d" opacity=".55"/>
      <path d="M22 70 Q36 30 76 19" fill="none" stroke="#ff6b6b" stroke-width="3" stroke-linecap="round" opacity=".45"/>
      <rect x="6" y="70" width="96" height="20" rx="10" fill="#fff"/>
      <rect x="6" y="80" width="96" height="10" rx="5" fill="#e6ecf2"/>
      <circle cx="108" cy="44" r="11" fill="#fff"/>
      <circle cx="111" cy="47" r="6" fill="#e6ecf2"/>
    </svg>`;

  function addHat() {
    const img = document.querySelector(CFG.logoSelector);
    if (!img) return;
    const parent = img.parentElement;
    const cs = getComputedStyle(parent);
    if (cs.position === 'static') parent.style.position = 'relative';
    if (cs.display === 'inline') parent.style.display = 'inline-block';

    const hat = document.createElement('div');
    hat.className = 'holiday-hat';
    hat.style.setProperty('--holiday-rot', CFG.hatRotate + 'deg');
    hat.innerHTML = HAT_SVG;
    parent.appendChild(hat);

    const place = () => {
      const w = img.offsetWidth;
      if (!w) return;
      const hw = w * CFG.hatWidth;
      const hh = hw * (100 / 120);
      hat.style.width = hw + 'px';
      hat.style.left = (img.offsetLeft + w * CFG.hatX) + 'px';
      hat.style.top = (img.offsetTop - hh * CFG.hatLift) + 'px';
    };
    place();
    if ('ResizeObserver' in window) new ResizeObserver(place).observe(img); // handles sticky-header shrink
    window.addEventListener('resize', place);
    if (!img.complete) img.addEventListener('load', place);
  }

  // ---------- Christmas lights ----------
  function addLights() {
    const logo = document.querySelector(CFG.logoSelector);
    const header = (CFG.headerSelector && document.querySelector(CFG.headerSelector)) ||
      (logo && logo.closest('header')) ||
      document.querySelector('header');
    if (!header) return;
    if (getComputedStyle(header).position === 'static') header.style.position = 'relative';

    const S = CFG.lightSpacing;
    // Drooping wire: one swag per bulb, lowest point in the middle where the bulb hangs
    const wire = `<svg xmlns='http://www.w3.org/2000/svg' width='${S}' height='12'>` +
      `<path d='M0 2 Q${S / 2} 10 ${S} 2' fill='none' stroke='#333' stroke-width='1.5'/></svg>`;

    const strip = document.createElement('div');
    strip.className = 'holiday-lights ' + (CFG.lightsInside ? 'is-inside' : 'is-below') +
      (CFG.lightsTwinkle ? ' twinkle' : '');
    strip.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(wire)}")`;
    strip.setAttribute('aria-hidden', 'true');
    header.appendChild(strip);

    let lastCount = -1;
    const build = () => {
      const count = Math.floor(header.offsetWidth / S);
      if (count === lastCount) return;
      lastCount = count;
      strip.innerHTML = '';
      for (let i = 0; i < count; i++) {
        const b = document.createElement('span');
        b.className = 'holiday-bulb';
        b.style.left = (i * S + S / 2 - 3.5) + 'px';
        b.style.setProperty('--c', CFG.lightColors[i % CFG.lightColors.length]);
        b.style.animationDelay = (-Math.random() * 1.8).toFixed(2) + 's';
        b.style.animationDuration = (1.2 + Math.random() * 1.4).toFixed(2) + 's';
        strip.appendChild(b);
      }
    };
    build();
    if ('ResizeObserver' in window) new ResizeObserver(build).observe(header);
    else window.addEventListener('resize', build);
  }

  // ---------- Snow ----------
  function letItSnow() {
    const KEY = 'holiday_snow_shown';
    if (CFG.oncePerSession) {
      try { if (sessionStorage.getItem(KEY)) return; sessionStorage.setItem(KEY, '1'); } catch (e) {}
    }

    const canvas = document.createElement('canvas');
    canvas.id = 'holiday-snow';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    const COL = 4; // pile resolution in px
    let W, H, pile, stopped = false;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const old = pile;
      pile = new Float32Array(Math.ceil(W / COL) + 2);
      if (old) for (let i = 0; i < pile.length; i++) pile[i] = old[Math.min(i, old.length - 1)];
      if (stopped) { ctx.clearRect(0, 0, W, H); drawPile(); } // redraw the static pile after a resize
    };
    resize();
    window.addEventListener('resize', resize);

    const total = Math.max(50, Math.round(CFG.flakes * Math.min(1, W / 1200)));
    const spawnEvery = (CFG.snowSeconds * 1000) / total;
    const flakes = [];
    let spawned = 0, spawnAcc = 0, last = performance.now(), t0 = last, doneAt = 0;

    const spawn = () => {
      const r = 1.4 + Math.random() * 2.8;
      flakes.push({
        x: Math.random() * W, y: -10 - Math.random() * 40, r,
        vy: 45 + r * 22 + Math.random() * 25,          // px/s
        amp: 12 + Math.random() * 22, freq: 0.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2, drift: (Math.random() - 0.5) * 18,
        a: 0.75 + Math.random() * 0.25,
      });
      spawned++;
    };

    const deposit = (x, r) => {
      const c = Math.floor(x / COL);
      const spread = 3;
      for (let i = -spread; i <= spread; i++) {
        const j = c + i;
        if (j < 0 || j >= pile.length) continue;
        const w = 1 - Math.abs(i) / (spread + 1);
        pile[j] = Math.min(CFG.maxPile, pile[j] + r * 0.55 * w);
      }
    };

    const settle = () => { // let steep spots slump so the pile looks natural
      for (let i = 0; i < pile.length - 1; i++) {
        const d = pile[i] - pile[i + 1];
        if (Math.abs(d) > 1.5) { const m = d * 0.25; pile[i] -= m; pile[i + 1] += m; }
      }
    };

    const drawPile = () => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H - pile[0]);
      for (let i = 1; i < pile.length - 1; i++) {
        const x = i * COL, y = H - pile[i];
        const nx = (i + 1) * COL, ny = H - pile[i + 1];
        ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.shadowColor = 'rgba(60,80,110,.35)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = -1;
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.shadowColor = 'transparent';
    };

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = now - t0;

      if (spawned < total && elapsed < CFG.snowSeconds * 1000) {
        spawnAcc += dt * 1000;
        while (spawnAcc >= spawnEvery && spawned < total) { spawn(); spawnAcc -= spawnEvery; }
      }

      ctx.clearRect(0, 0, W, H);

      // Flakes get a soft blue-gray shadow so they still show on white backgrounds
      ctx.shadowColor = 'rgba(60,80,110,.45)';
      ctx.shadowBlur = 3;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.x += (Math.sin(elapsed / 1000 * f.freq + f.phase) * f.amp + f.drift) * dt;
        const c = Math.max(0, Math.min(pile.length - 1, Math.floor(f.x / COL)));
        if (f.y + f.r >= H - pile[c]) { deposit(f.x, f.r); flakes.splice(i, 1); continue; }
        if (f.x < -20 || f.x > W + 20) { flakes.splice(i, 1); continue; }
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowColor = 'transparent';

      settle();
      drawPile();

      if (spawned >= total && flakes.length === 0) {
        if (CFG.keepPile) {
          // Smooth the pile out, draw it once, and stop animating (no ongoing CPU use)
          for (let k = 0; k < 30; k++) settle();
          stopped = true;
          ctx.clearRect(0, 0, W, H);
          drawPile();
          return;
        }
        if (!doneAt) doneAt = now;
        if (now - doneAt > CFG.holdSeconds * 1000) {
          canvas.style.opacity = '0';
          setTimeout(() => { canvas.remove(); window.removeEventListener('resize', resize); }, 1500);
          return;
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  if (CFG.hat) addHat();
  if (CFG.lights) addLights();
  if (CFG.snow && !reduceMotion) setTimeout(letItSnow, CFG.delayMs);
}
