(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Reveal sections as they scroll in ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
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

  /* ---------- Mark the current section in the nav ---------- */
  const links = [...document.querySelectorAll('.side nav a')];
  const targets = links
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window && targets.length) {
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

  /* ---------- A one-octave piano ---------- */
  const wrap = document.querySelector('.piano-wrap');
  const piano = document.getElementById('piano');
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!wrap || !piano || !AudioCtx) return;

  // name, frequency (Hz), computer key, is black, white-key index it sits after
  const NOTES = [
    ['C4', 261.63, 'a', false], ['C#4', 277.18, 'w', true, 0],
    ['D4', 293.63, 's', false], ['D#4', 311.13, 'e', true, 1],
    ['E4', 329.63, 'd', false],
    ['F4', 349.23, 'f', false], ['F#4', 369.99, 't', true, 3],
    ['G4', 392.00, 'g', false], ['G#4', 415.30, 'y', true, 4],
    ['A4', 440.00, 'h', false], ['A#4', 466.16, 'u', true, 5],
    ['B4', 493.88, 'j', false],
    ['C5', 523.25, 'k', false],
  ];
  const WHITE_COUNT = NOTES.filter((n) => !n[3]).length;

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

  let whiteIndex = 0;
  NOTES.forEach(([name, , letter, black, after]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = black ? 'black' : 'white';
    b.textContent = letter.toUpperCase();
    b.setAttribute('aria-label', name.replace('#', ' sharp '));
    if (black) {
      b.style.left = `calc(0.5rem + (100% - 1rem) * ${(after + 1) / WHITE_COUNT} - 3.5%)`;
    } else {
      whiteIndex += 1;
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
  if ('IntersectionObserver' in window) {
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
