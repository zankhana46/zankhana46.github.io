(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasIO = 'IntersectionObserver' in window;

  /* ---------- Reveal sections as they scroll in ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if (hasIO && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Count the headline numbers up once, when they appear ---------- */
  const nums = document.querySelectorAll('.num[data-to]');
  const countUp = (el) => {
    const to = parseFloat(el.dataset.to);
    const dec = parseInt(el.dataset.dec || '0', 10);
    const start = performance.now();
    const dur = 1100;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = (to * eased).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (hasIO && !reduceMotion) {
    const numIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { countUp(e.target); numIO.unobserve(e.target); }
      });
    }, { threshold: 0.6 });
    nums.forEach((n) => numIO.observe(n));
  }

  /* ---------- Mark the current section in the nav ---------- */
  const links = [...document.querySelectorAll('.top nav a')];
  const targets = links
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if (hasIO && targets.length) {
    const visible = new Map();
    const setCurrent = () => {
      let current = null;
      let best = Infinity;
      visible.forEach((top, el) => {
        if (Math.abs(top) < best) { best = Math.abs(top); current = el; }
      });
      links.forEach((a) => {
        const on = current && a.getAttribute('href') === '#' + current.id;
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    };
    const navIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) visible.set(e.target, e.boundingClientRect.top);
        else visible.delete(e.target);
      });
      setCurrent();
    }, { rootMargin: '-20% 0px -55% 0px', threshold: [0, 1] });
    targets.forEach((t) => navIO.observe(t));
  }

  /* ---------- A note travels along the staff as you scroll ---------- */
  const root = document.documentElement;
  let ticking = false;
  const setProgress = () => {
    const max = root.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    root.style.setProperty('--p', p.toFixed(4));
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(setProgress); }
  }, { passive: true });
  window.addEventListener('resize', setProgress);
  setProgress();

  /* ---------- Reels: a vertical, story-style tour ---------- */
  const dlg = document.getElementById('reels');
  const openers = document.querySelectorAll('[data-open-reels]');
  if (dlg && typeof dlg.showModal === 'function') {
    openers.forEach((b) => { b.hidden = false; });

    const frame = dlg.querySelector('.reel-frame');
    const slides = [...dlg.querySelectorAll('.slide')];
    const barsEl = dlg.querySelector('.bars');
    const counter = dlg.querySelector('.counter');
    const pauseBtn = document.getElementById('reel-pause');
    const DUR = 7000;
    const auto = true; // reduced motion only changes the starting state: the reel opens paused and the viewer presses play
    let cur = 0;
    let holdTimer = null;
    let userPaused = reduceMotion;

    slides.forEach(() => {
      const i = document.createElement('i');
      i.appendChild(document.createElement('b'));
      barsEl.appendChild(i);
    });
    const bars = [...barsEl.children];

    const syncPause = () => {
      frame.classList.toggle('stopped', userPaused);
      pauseBtn.textContent = userPaused ? '▶' : '❚❚';
      pauseBtn.setAttribute('aria-label', userPaused ? 'Play' : 'Pause');
    };

    const show = (n) => {
      cur = Math.max(0, Math.min(slides.length - 1, n));
      slides.forEach((s, i) => {
        s.style.setProperty('--o', i - cur);
        const on = i === cur;
        s.classList.toggle('active', on);
        s.setAttribute('aria-hidden', String(!on));
        s.inert = !on;
      });
      bars.forEach((bar, i) => {
        const b = bar.firstChild;
        b.style.animation = 'none';
        b.style.width = i < cur ? '100%' : '0%';
      });
      const b = bars[cur].firstChild;
      if (auto) {
        void b.offsetWidth; // restart the fill animation
        b.style.width = '';
        b.style.animation = `reel-fill ${DUR}ms linear forwards`;
      } else {
        b.style.width = '100%';
      }
      frame.dataset.fg = slides[cur].dataset.fg;
      counter.textContent = `${cur + 1} / ${slides.length}`;
    };

    barsEl.addEventListener('animationend', (e) => {
      if (e.target === bars[cur].firstChild && cur < slides.length - 1) show(cur + 1);
    });

    openers.forEach((b) => b.addEventListener('click', () => {
      userPaused = reduceMotion;
      syncPause();
      dlg.showModal();
      show(0);
    }));
    const close = () => dlg.close();
    document.getElementById('reel-close').addEventListener('click', close);
    document.getElementById('reel-prev').addEventListener('click', () => show(cur - 1));
    document.getElementById('reel-next').addEventListener('click', () => show(cur + 1));
    pauseBtn.addEventListener('click', () => { userPaused = !userPaused; syncPause(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
    dlg.addEventListener('close', () => frame.classList.remove('held'));

    // tap the right side for next, the left third for previous, hold to pause, swipe vertically
    let down = null;
    frame.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a, button')) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      holdTimer = setTimeout(() => frame.classList.add('held'), 500);
    });
    const endPress = (e, cancelled) => {
      clearTimeout(holdTimer);
      frame.classList.remove('held');
      if (!down || cancelled) { down = null; return; }
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      const dt = performance.now() - down.t;
      down = null;
      if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) { show(cur + (dy < 0 ? 1 : -1)); return; }
      if (dt < 500 && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        const r = frame.getBoundingClientRect();
        show(cur + (e.clientX - r.left < r.width * 0.3 ? -1 : 1));
      }
    };
    frame.addEventListener('pointerup', (e) => endPress(e, false));
    frame.addEventListener('pointercancel', (e) => endPress(e, true));

    let wheelLock = false;
    frame.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (wheelLock || Math.abs(e.deltaY) < 20) return;
      wheelLock = true;
      setTimeout(() => { wheelLock = false; }, 650);
      show(cur + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    dlg.addEventListener('keydown', (e) => {
      const onControl = e.target.closest && e.target.closest('a, button');
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
      else if (e.key === ' ' && !onControl) { e.preventDefault(); show(cur + 1); }
    });

    dlg.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => {
      const which = b.dataset.goto;
      close();
      const pianoWrap = document.querySelector('.piano-wrap');
      const target = which === 'piano'
        ? (pianoWrap && !pianoWrap.hidden ? pianoWrap : document.getElementById('contact'))
        : document.querySelector(which);
      if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: which === 'piano' ? 'center' : 'start' });
    }));
    dlg.querySelector('[data-replay]').addEventListener('click', () => show(0));

    syncPause();
  }

  /* ---------- A two-octave piano, C4 to C6 ---------- */
  const wrap = document.querySelector('.piano-wrap');
  const piano = document.getElementById('piano');
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!wrap || !piano || !AudioCtx) return;

  // Computer keys, from C4 upward: the bottom row plays the lower octave, the top row the upper one.
  const LETTERS = ['z', 's', 'x', 'd', 'c', 'v', 'g', 'b', 'h', 'n', 'j', 'm',
                   'q', '2', 'w', '3', 'e', 'r', '5', 't', '6', 'y', '7', 'u', 'i'];
  const PITCHES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const BLACK = [1, 3, 6, 8, 10];

  // name, frequency (Hz), computer key, is black, index of the white key it sits after
  const NOTES = [];
  let whites = 0;
  LETTERS.forEach((letter, i) => {
    const midi = 60 + i;
    const black = BLACK.includes(i % 12);
    if (!black) whites += 1;
    NOTES.push([
      PITCHES[i % 12] + (4 + Math.floor(i / 12)),
      440 * Math.pow(2, (midi - 69) / 12),
      letter,
      black,
      whites - 1,
    ]);
  });
  const WHITE_COUNT = whites;

  let ctx = null;
  let master = null;

  const audio = () => {
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.22;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 3200;
      master.connect(tone).connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  // A struck-string approximation: a few harmonics with a fast attack and a long decay.
  const play = (freq) => {
    const c = audio();
    const t = c.currentTime;
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(1, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    env.connect(master);
    [[1, 'sine', 1], [2, 'triangle', 0.3], [3, 'sine', 0.1], [4, 'sine', 0.04]].forEach(([mult, type, level]) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.value = freq * mult;
      g.gain.value = level;
      // upper partials die away faster, as they do on a real piano
      if (mult > 1) {
        g.gain.setValueAtTime(level, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1 / mult + 0.3);
      }
      osc.connect(g).connect(env);
      osc.start(t);
      osc.stop(t + 2.3);
    });
  };

  const keyEls = new Map();

  const press = (name) => {
    const note = NOTES.find((n) => n[0] === name);
    const el = keyEls.get(name);
    if (!note || !el) return;
    play(note[1]);
    el.classList.add('down');
  };
  const release = (name) => {
    const el = keyEls.get(name);
    if (el) el.classList.remove('down');
  };

  NOTES.forEach(([name, , letter, black, after]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = black ? 'black' : 'white';
    b.textContent = letter.toUpperCase();
    b.setAttribute('aria-label', name.replace('#', ' sharp '));
    if (black) {
      b.style.width = `calc((100% - 1rem) * ${0.6 / WHITE_COUNT})`;
      b.style.left = `calc(0.5rem + (100% - 1rem) * ${(after + 1 - 0.3) / WHITE_COUNT})`;
    }
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(name); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => release(name)));
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) press(name); }
    });
    b.addEventListener('keyup', (e) => {
      if (e.key === 'Enter' || e.key === ' ') release(name);
    });
    keyEls.set(name, b);
    piano.appendChild(b);
  });

  wrap.hidden = false;

  // Computer-keyboard play, only while the piano is on screen so it never hijacks typing elsewhere.
  const byLetter = new Map(NOTES.map((n) => [n[2], n[0]]));
  let onScreen = false;
  if (hasIO) {
    new IntersectionObserver((entries) => {
      onScreen = entries[0].isIntersecting;
    }, { threshold: 0.3 }).observe(wrap);
  }

  window.addEventListener('keydown', (e) => {
    if (!onScreen || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const name = byLetter.get(e.key.toLowerCase());
    if (name) press(name);
  });
  window.addEventListener('keyup', (e) => {
    const name = byLetter.get(e.key.toLowerCase());
    if (name) release(name);
  });
})();
