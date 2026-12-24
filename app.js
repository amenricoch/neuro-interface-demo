/* ==========================================================================
   НЕЙРОМОСТ — интерактивная лаборатория нейроинтерфейсов
   Без внешних зависимостей. Только ванильный JS и Canvas 2D.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     Утилиты
     ------------------------------------------------------------------------ */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const TAU = Math.PI * 2;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (x) => {
    const v = clamp(x, 0, 1);
    return v * v * (3 - 2 * v);
  };
  const setText = (el, text) => {
    if (el && el.textContent !== text) el.textContent = text;
  };
  const fmtTime = (value) => String(Math.round(value * 100) / 100).replace('.', ',');

  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     Декоративная сеть нейронов в hero
     ------------------------------------------------------------------------ */

  function buildOrbNet() {
    const svg = $('#orbNet');
    if (!svg) return;

    let seed = 20261224;
    const rnd = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const nodes = [];
    const addNode = (x, y, type) => nodes.push({ x, y, type });

    [-1, 1].forEach((side) => {
      for (let i = 0; i < 27; i += 1) {
        const a = rnd() * TAU;
        const rr = Math.sqrt(rnd());
        const x = 260 + side * 58 + Math.cos(a) * rr * 82;
        const y = 252 + Math.sin(a) * rr * 140;
        const roll = rnd();
        addNode(x, y, roll < 0.2 ? 'lime' : roll < 0.46 ? 'dim' : 'normal');
      }
    });

    for (let i = 0; i < 7; i += 1) {
      addNode(260 + (rnd() - 0.5) * 26, 122 + i * 43 + (rnd() - 0.5) * 14, i % 3 === 0 ? 'lime' : 'normal');
    }

    nodes.forEach((n) => {
      const dx = n.x - 260;
      const dy = n.y - 252;
      const dist = Math.hypot(dx, dy);
      if (dist > 198) {
        n.x = 260 + (dx / dist) * 198;
        n.y = 252 + (dy / dist) * 198;
      }
    });

    const edges = new Map();
    nodes.forEach((n, i) => {
      const nearest = nodes
        .map((m, j) => ({ j, d: Math.hypot(n.x - m.x, n.y - m.y) }))
        .filter((o) => o.j !== i && o.d < 94)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);

      nearest.forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (edges.has(key)) return;
        const lime = (n.type === 'lime' || nodes[j].type === 'lime') && rnd() < 0.72;
        edges.set(key, { a: i, b: j, lime });
      });
    });

    let html = '';
    html += '<circle cx="260" cy="252" r="198" fill="none" stroke="rgba(148,196,220,.10)" stroke-dasharray="2 9"/>';
    html += '<circle cx="260" cy="252" r="158" fill="none" stroke="rgba(148,196,220,.07)"/>';

    edges.forEach((edge) => {
      const a = nodes[edge.a];
      const b = nodes[edge.b];
      html += `<line class="net-line${edge.lime ? ' net-line--lime' : ''}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    });

    nodes.forEach((n, i) => {
      const r = n.type === 'lime' ? 2.6 + rnd() * 1.2 : n.type === 'dim' ? 1.3 + rnd() * 0.9 : 1.7 + rnd() * 1.4;
      if (n.type === 'lime') {
        html += `<circle class="net-ring" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(r + 4.6).toFixed(1)}" opacity="0.7"/>`;
      }
      const cls = n.type === 'lime' ? 'net-node net-node--lime net-pulse' : n.type === 'dim' ? 'net-node net-node--dim' : 'net-node';
      const delay = `${(-rnd() * 3.4).toFixed(2)}s`;
      const style = n.type === 'lime' ? ` style="animation-delay:${delay}"` : '';
      html += `<circle class="${cls}" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${r.toFixed(1)}" data-i="${i}"${style}/>`;
    });

    svg.innerHTML = html;
  }

  /* ------------------------------------------------------------------------
     Шапка, мобильное меню, прогресс скролла, активный пункт меню
     ------------------------------------------------------------------------ */

  function initChrome() {
    const header = $('#siteHeader');
    const scrollBar = $('#scrollBar');
    const navToggle = $('#navToggle');
    const navBackdrop = $('#navBackdrop');
    const mobileNav = $('#mobileNav');

    const closeNav = () => {
      if (!document.body.classList.contains('nav-open')) return;
      document.body.classList.remove('nav-open');
      if (navToggle) {
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Открыть меню');
      }
    };

    const openNav = () => {
      document.body.classList.add('nav-open');
      if (navToggle) {
        navToggle.setAttribute('aria-expanded', 'true');
        navToggle.setAttribute('aria-label', 'Закрыть меню');
      }
    };

    if (navToggle) {
      navToggle.addEventListener('click', () => {
        if (document.body.classList.contains('nav-open')) closeNav();
        else openNav();
      });
    }
    if (navBackdrop) navBackdrop.addEventListener('click', closeNav);
    if (mobileNav) {
      $$('a', mobileNav).forEach((link) => link.addEventListener('click', closeNav));
    }
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('nav-open')) {
        closeNav();
        if (navToggle) navToggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1020) closeNav();
    });

    let ticking = false;
    const onScroll = () => {
      const y = window.scrollY || window.pageYOffset || 0;
      if (header) header.classList.toggle('is-scrolled', y > 16);
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const progress = max > 0 ? clamp(y / max, 0, 1) : 0;
      if (scrollBar) scrollBar.style.transform = `scaleX(${progress.toFixed(4)})`;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(onScroll);
    }, { passive: true });
    onScroll();

    // Активный пункт навигации
    const navLinks = $$('[data-nav]');
    const sectionIds = ['simulator', 'architecture', 'technologies', 'limitations', 'ethics', 'sources'];
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(Boolean);

    if ('IntersectionObserver' in window && sections.length) {
      const navObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navLinks.forEach((link) => {
            link.classList.toggle('is-active', link.dataset.nav === id);
          });
        });
      }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
      sections.forEach((section) => navObserver.observe(section));
    }
  }

  /* ------------------------------------------------------------------------
     Появление блоков при скролле
     ------------------------------------------------------------------------ */

  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;

    if (reducedMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });

    items.forEach((el) => observer.observe(el));
  }

  /* ------------------------------------------------------------------------
     Лёгкий 3D-наклон orb при движении мыши
     ------------------------------------------------------------------------ */

  function initHeroTilt() {
    const wrap = $('#orbWrap');
    if (!wrap || reducedMotion) return;
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const zone = wrap.closest('.hero-visual') || wrap;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const tick = () => {
      rafId = 0;
      curX += (targetX - curX) * 0.085;
      curY += (targetY - curY) * 0.085;
      const settled = Math.abs(targetX - curX) < 0.03 && Math.abs(targetY - curY) < 0.03;
      if (settled) {
        curX = targetX;
        curY = targetY;
        wrap.style.transform = targetX === 0 && targetY === 0 ? '' : `perspective(900px) rotateX(${curY.toFixed(2)}deg) rotateY(${curX.toFixed(2)}deg)`;
        return;
      }
      wrap.style.transform = `perspective(900px) rotateX(${curY.toFixed(2)}deg) rotateY(${curX.toFixed(2)}deg)`;
      rafId = window.requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    zone.addEventListener('pointermove', (event) => {
      const rect = wrap.getBoundingClientRect();
      targetX = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 10, -7, 7);
      targetY = clamp(((event.clientY - rect.top) / rect.height - 0.5) * -8, -6, 6);
      kick();
    });
    zone.addEventListener('pointerleave', () => {
      targetX = 0;
      targetY = 0;
      kick();
    });
  }

  /* ------------------------------------------------------------------------
     Данные симулятора
     ------------------------------------------------------------------------ */

  const TASKS = {
    hand: {
      label: 'Сжать кисть',
      command: 'Протез: сжать кисть',
      hints: {
        eeg: 'Моторная кора (C3/Cz/C4): α-ритм снизился — признак движения.',
        ecog: 'Зона кисти: high-γ всплеск над моторной корой.',
        intra: 'Ансамбль M1: спайковый залп → сгибание кисти.'
      }
    },
    cursor: {
      label: 'Двигать курсор',
      command: 'Курсор: движение вправо',
      hints: {
        eeg: 'Представление движения руки превращено в вектор направления курсора.',
        ecog: 'High-γ в моторной коре → координаты курсора на экране.',
        intra: 'Спайки ансамбля M1 → скорость и направление курсора.'
      }
    },
    speech: {
      label: 'Произнести слово',
      command: 'Синтез речи: «да»',
      hints: {
        eeg: 'Речь для EEG — сложная задача: сигнал размыт, поэтому уверенность ниже.',
        ecog: 'Речевая кора: high-γ паттерн фонемы «да».',
        intra: 'Ансамбль речевой коры: паттерн артикуляции «да».'
      }
    }
  };

  const MODES = {
    eeg: {
      name: 'EEG',
      accentRgb: '45, 217, 240',
      title: 'EEG · 8 каналов · кожа головы',
      legendRaw: 'сырой сигнал',
      legendExtra: 'огибающая ERD',
      scale: '−100 … +100 мкВ',
      idleHint: 'Фоновая активность: декодер ждёт устойчивого изменения ритмов.',
      span: 4,
      tickStep: 1,
      eventLabel: 'НАМЕРЕНИЕ · ERD',
      confidence: { hand: 74, cursor: 77, speech: 63 },
      metrics: {
        band: '0,5–100 Гц',
        bandNote: 'ритмы коры: α, β, γ',
        resolution: '≈ 1–3 см',
        resolutionNote: 'сумма миллионов нейронов',
        contact: 'Неинвазивный',
        contactNote: 'электроды на коже головы',
        channels: '8–256',
        channelsNote: 'стандартные системы'
      },
      bands: [
        { name: 'δ 1–4 Гц', base: 0.42, delta: 0.02 },
        { name: 'θ 4–8 Гц', base: 0.36, delta: 0.04 },
        { name: 'α 8–13 Гц', base: 0.82, delta: -0.46 },
        { name: 'β 13–30 Гц', base: 0.46, delta: 0.22 },
        { name: 'γ 30–80 Гц', base: 0.18, delta: 0.34 },
        { name: 'high-γ 80+', base: 0.07, delta: 0.22 }
      ]
    },
    ecog: {
      name: 'ECoG',
      accentRgb: '78, 240, 207',
      title: 'ECoG · 8 каналов · поверхность коры',
      legendRaw: 'сырой сигнал',
      legendExtra: 'огибающая high-γ',
      scale: '−500 … +500 мкВ',
      idleHint: 'Фоновая активность: декодер отслеживает β- и high-γ-диапазоны.',
      span: 3,
      tickStep: 1,
      eventLabel: 'НАМЕРЕНИЕ · HIGH-Γ',
      confidence: { hand: 88, cursor: 90, speech: 84 },
      metrics: {
        band: '0,5–200 Гц',
        bandNote: 'β-ритмы и high-γ до 200 Гц',
        resolution: '≈ 1–5 мм',
        resolutionNote: 'колонки нейронов коры',
        contact: 'Субдуральный',
        contactNote: 'сетка под твёрдой мозговой оболочкой',
        channels: '16–256+',
        channelsNote: 'клинические сетки и полосы'
      },
      bands: [
        { name: 'δ 1–4 Гц', base: 0.34, delta: 0.03 },
        { name: 'θ 4–8 Гц', base: 0.38, delta: 0.05 },
        { name: 'α 8–13 Гц', base: 0.44, delta: -0.1 },
        { name: 'β 13–30 Гц', base: 0.52, delta: -0.12 },
        { name: 'γ 30–70 Гц', base: 0.26, delta: 0.34 },
        { name: 'high-γ 70–200', base: 0.12, delta: 0.62 }
      ]
    },
    intra: {
      name: 'Intracortical',
      accentRgb: '185, 242, 63',
      title: 'Intracortical · 4 LFP + 8 юнитов · внутри коры',
      legendRaw: 'LFP-сигнал',
      legendExtra: 'спайки нейронов',
      scale: 'LFP ±500 мкВ · спайки 0,3–3 кГц',
      idleHint: 'Фоновая активность: редкие спайки, декодер ждёт залпа ансамбля.',
      span: 1.8,
      tickStep: 0.3,
      eventLabel: 'НАМЕРЕНИЕ · SPIKE BURST',
      shade: [0.075, 0.035, 0.015],
      confidence: { hand: 96, cursor: 97, speech: 93 },
      metrics: {
        band: '0,3–3000 Гц',
        bandNote: 'спайки + локальные потенциалы',
        resolution: '≈ 50–100 мкм',
        resolutionNote: 'отдельные нейроны',
        contact: 'Инвазивный',
        contactNote: 'микроэлектроды внутри коры',
        channels: '96–1024+',
        channelsNote: 'массивы вроде Utah и Neuralink'
      },
      bands: [
        { name: 'LFP 1–4 Гц', base: 0.46, delta: 0.06 },
        { name: 'LFP 4–8 Гц', base: 0.38, delta: -0.02 },
        { name: 'LFP 8–13 Гц', base: 0.34, delta: -0.12 },
        { name: 'LFP 13–30 Гц', base: 0.42, delta: 0.1 },
        { name: 'LFP 30–150 Гц', base: 0.22, delta: 0.3 },
        { name: 'Спайки 300+ Гц', base: 0.14, delta: 0.78 }
      ]
    }
  };

  /* ------------------------------------------------------------------------
     Модели сигналов
     ------------------------------------------------------------------------ */

  const EEG_CHANNELS = [
    { label: 'Fp1', seed: 1.3, gain: 0.72, alpha: 0.35, event: 0.12 },
    { label: 'Fp2', seed: 2.7, gain: 0.76, alpha: 0.3, event: 0.1 },
    { label: 'C3', seed: 3.9, gain: 0.95, alpha: 0.78, event: 1.0 },
    { label: 'Cz', seed: 5.1, gain: 1.0, alpha: 0.72, event: 1.1 },
    { label: 'C4', seed: 6.4, gain: 0.92, alpha: 0.8, event: 1.0 },
    { label: 'P3', seed: 7.8, gain: 0.86, alpha: 1.08, event: 0.22 },
    { label: 'Pz', seed: 9.2, gain: 0.9, alpha: 1.22, event: 0.25 },
    { label: 'O1', seed: 10.6, gain: 0.95, alpha: 1.55, event: 0.05 }
  ];
  const EEG_SPEECH_WEIGHTS = [0.2, 0.22, 0.7, 1.15, 0.62, 0.25, 0.36, 0.05];

  const ECOG_CHANNELS = [
    { label: 'A1', seed: 1.1 },
    { label: 'A2', seed: 2.4 },
    { label: 'A3', seed: 3.7 },
    { label: 'A4', seed: 5.0 },
    { label: 'A5', seed: 6.3 },
    { label: 'A6', seed: 7.6 },
    { label: 'A7', seed: 8.9 },
    { label: 'A8', seed: 10.2 }
  ];
  const ECOG_EVENT = {
    hand: [0.12, 0.3, 0.95, 1.12, 0.92, 0.3, 0.12, 0.08],
    cursor: [0.08, 0.85, 1.1, 1.0, 0.35, 0.15, 0.08, 0.05],
    speech: [0.12, 0.3, 0.42, 1.05, 1.12, 0.9, 0.35, 0.1]
  };

  const INTRA_LFP = [
    { label: 'LFP1', seed: 1.4 },
    { label: 'LFP2', seed: 3.1 },
    { label: 'LFP3', seed: 4.8 },
    { label: 'LFP4', seed: 6.5 }
  ];
  const INTRA_LFP_EVENT = [0.38, 0.85, 1.05, 0.62];

  const INTRA_UNITS = [
    { label: 'U1', base: 7.5, ev: 7.5 },
    { label: 'U2', base: 9.0, ev: 9.5 },
    { label: 'U3', base: 6.5, ev: 10.5 },
    { label: 'U4', base: 8.0, ev: 12.0 },
    { label: 'U5', base: 7.0, ev: 11.0 },
    { label: 'U6', base: 9.5, ev: 8.5 },
    { label: 'U7', base: 6.0, ev: 7.0 },
    { label: 'U8', base: 8.5, ev: 9.0 }
  ];
  const TASK_UNIT_START = { hand: 2, cursor: 0, speech: 4 };

  const MONO = '"JetBrains Mono", "Ubuntu Sans Mono", "SFMono-Regular", Consolas, monospace';
  const RAW_COLOR = '#8ceefa';
  const LIME_COLOR = 'rgba(185, 242, 63, 0.92)';

  function eegWeight(index) {
    if (sim.task === 'speech') return EEG_SPEECH_WEIGHTS[index];
    return EEG_CHANNELS[index].event;
  }

  function eegSample(ch, index, ts, env) {
    const w = eegWeight(index);
    const erd = 1 - 0.68 * env * w;

    const alpha = 0.4 * ch.alpha * erd * Math.sin(TAU * 10.1 * ts + ch.seed + 0.35 * Math.sin(TAU * 0.6 * ts + ch.seed * 1.7));
    const theta = 0.2 * ch.gain * Math.sin(TAU * 5.2 * ts + ch.seed * 1.9 + 0.5 * Math.sin(TAU * 0.27 * ts + ch.seed));
    const delta = 0.13 * Math.sin(TAU * 1.25 * ts + ch.seed * 2.3);
    const beta = 0.09 * Math.sin(TAU * 20.5 * ts + ch.seed * 3.1 + 0.4 * Math.sin(TAU * 0.31 * ts + ch.seed)) * (0.7 + 0.3 * Math.sin(TAU * 0.21 * ts + ch.seed));
    const gamma = 0.27 * env * w * Math.sin(TAU * 43 * ts + ch.seed * 4.7) * (0.65 + 0.35 * Math.sin(TAU * 8.3 * ts + ch.seed));
    const noise = 0.07 * (
      Math.sin(TAU * 31.7 * ts + ch.seed * 5.3) +
      0.6 * Math.sin(TAU * 47.3 * ts + ch.seed * 7.1 + 1.2) +
      0.5 * Math.sin(TAU * 17.9 * ts + ch.seed * 8.8)
    );

    return alpha + theta + delta + beta + gamma + noise;
  }

  function ecogSample(ch, index, ts, env) {
    const w = ECOG_EVENT[sim.task][index];

    const slowA = 0.46 * Math.sin(TAU * 4.1 * ts + ch.seed + 0.45 * Math.sin(TAU * 0.23 * ts + ch.seed));
    const slowB = 0.27 * Math.sin(TAU * 7.6 * ts + ch.seed * 1.8 + 0.4 * Math.sin(TAU * 0.37 * ts + ch.seed * 2));
    const alpha = 0.18 * Math.sin(TAU * 10.4 * ts + ch.seed * 2.4) * (1 - 0.35 * env * w);
    const beta = 0.17 * Math.sin(TAU * 19.3 * ts + ch.seed * 3.2 + 0.5 * Math.sin(TAU * 0.5 * ts + ch.seed)) * (1 - 0.3 * env * w);
    const gammaBase = 0.035 * Math.sin(TAU * 64 * ts + ch.seed * 4.9) * (0.6 + 0.4 * Math.sin(TAU * 1.1 * ts + ch.seed));
    const gammaEvent = 0.5 * env * w * Math.sin(TAU * 82 * ts + ch.seed * 5.3) * (0.62 + 0.38 * Math.sin(TAU * 6.7 * ts + ch.seed));
    const noise = 0.05 * (
      Math.sin(TAU * 28.3 * ts + ch.seed * 6.1) +
      0.5 * Math.sin(TAU * 39.1 * ts + ch.seed * 7.7 + 1.4)
    );

    return slowA + slowB + alpha + beta + gammaBase + gammaEvent + noise;
  }

  function intraLfpSample(ch, index, ts, env) {
    const w = INTRA_LFP_EVENT[index];

    const slow = 0.46 * Math.sin(TAU * 2.6 * ts + ch.seed + 0.5 * Math.sin(TAU * 0.3 * ts + ch.seed * 2));
    const theta = 0.27 * Math.sin(TAU * 6.3 * ts + ch.seed * 1.7 + 0.4 * Math.sin(TAU * 0.4 * ts + ch.seed));
    const alpha = 0.17 * Math.sin(TAU * 11.2 * ts + ch.seed * 2.5) * (1 - 0.35 * env * w);
    const beta = 0.16 * Math.sin(TAU * 23 * ts + ch.seed * 3.3 + 0.5 * Math.sin(TAU * 0.7 * ts + ch.seed)) * (1 - 0.25 * env * w);
    const gamma = 0.42 * env * w * Math.sin(TAU * 84 * ts + ch.seed * 4.9) * (0.62 + 0.38 * Math.sin(TAU * 9.2 * ts + ch.seed));
    const noise = 0.05 * (
      Math.sin(TAU * 37.2 * ts + ch.seed * 5.7) +
      0.52 * Math.sin(TAU * 51.4 * ts + ch.seed * 6.9 + 0.8)
    );

    return slow + theta + alpha + beta + gamma + noise;
  }

  function hash2(a, b) {
    let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
    h ^= h >>> 12;
    h = Math.imul(h, 0x297a2d39);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /* ------------------------------------------------------------------------
     Состояние симулятора
     ------------------------------------------------------------------------ */

  const sim = {
    mode: 'eeg',
    task: 'hand',
    running: true,
    visible: true,
    simTime: 0,
    lastFrame: 0,
    raf: 0,
    renderAccum: 0,
    eventStart: -1e9,
    eventDur: 1.8,
    eventGap: 4.6,
    decodeDelay: 0.85,
    holdAfter: 1.7,
    act: 0,
    conf: 18,
    lastSpectrumUpdate: -1,
    w: 0,
    h: 0,
    dpr: 1,
    uiKey: '',
    stageKey: '',
    lastConfInt: -1,
    lastAnnounce: 0
  };

  let ctx = null;
  let bandFills = [];
  let els = {};

  const idleConf = (t) => 17.5 + 2.4 * Math.sin(t * 0.9) + 1.1 * Math.sin(t * 0.37 + 1.3);
  const targetConf = () => MODES[sim.mode].confidence[sim.task] + 0.8 * Math.sin(sim.simTime * 1.7);

  function eventEnvAt(ts) {
    const u = ts - sim.eventStart;
    if (u <= 0 || u >= sim.eventDur) return 0;
    const x = u / sim.eventDur;
    return smooth(x / 0.2) * (1 - smooth((x - 0.68) / 0.32));
  }

  function getDecoderState(t = sim.simTime) {
    const u = t - sim.eventStart;
    const holdEnd = sim.eventDur + sim.holdAfter;
    const decoded = u >= sim.decodeDelay && u < holdEnd;
    const analyzing = u >= 0 && u < sim.decodeDelay;
    let phase = 'idle';
    if (u >= 0 && u < sim.eventDur) phase = 'event';
    else if (u >= sim.eventDur && u < holdEnd) phase = 'hold';
    const key = decoded ? `decoded:${sim.mode}:${sim.task}` : analyzing ? `analyzing:${sim.mode}:${sim.task}` : `idle:${sim.mode}`;
    return { u, phase, decoded, analyzing, key };
  }

  /* ------------------------------------------------------------------------
     Отрисовка Canvas
     ------------------------------------------------------------------------ */

  function drawTimeGrid(L, cfg) {
    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = `500 9.5px ${MONO}`;
    ctx.textBaseline = 'alphabetic';
    const ticks = Math.floor(L.span / cfg.tickStep + 1e-6);
    for (let k = 0; k <= ticks; k += 1) {
      const offset = k * cfg.tickStep;
      const x = L.plotX + L.pw - (offset / L.span) * L.pw;
      if (x < L.plotX - 0.5) break;
      const xr = Math.round(x) + 0.5;
      ctx.strokeStyle = k === 0 ? `rgba(${cfg.accentRgb},.22)` : 'rgba(148,196,220,.065)';
      ctx.beginPath();
      ctx.moveTo(xr, L.plotY);
      ctx.lineTo(xr, L.plotY + L.ph);
      ctx.stroke();

      if (k === 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = `rgba(${cfg.accentRgb},.82)`;
        ctx.fillText('сейчас', x - 3, sim.h - 8);
      } else if (x > L.plotX + 20) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(126,153,169,.82)';
        ctx.fillText(`−${fmtTime(offset)} с`, x, sim.h - 8);
      }
    }
    ctx.restore();
  }

  function drawBaselines(L, labels, ys, opts = {}) {
    ctx.save();
    ctx.font = `500 ${opts.fontSize || 9.5}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < ys.length; i += 1) {
      const y = Math.round(ys[i]) + 0.5;
      ctx.strokeStyle = 'rgba(148,196,220,.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(L.plotX, y);
      ctx.lineTo(L.plotX + L.pw, y);
      ctx.stroke();
      ctx.fillStyle = opts.labelColor || 'rgba(137,166,183,.9)';
      ctx.fillText(labels[i], opts.x || 11, ys[i]);
    }
    ctx.restore();
  }

  function drawEventWindow(L, cfg) {
    const x0 = L.plotX + ((sim.eventStart - L.tStart) / L.span) * L.pw;
    const x1 = x0 + (sim.eventDur / L.span) * L.pw;
    const vx0 = Math.max(x0, L.plotX);
    const vx1 = Math.min(x1, L.plotX + L.pw);
    if (vx1 <= vx0) return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(L.plotX, L.plotY, L.pw, L.ph);
    ctx.clip();

    const shade = cfg.shade || [0.11, 0.055, 0.025];
    const grad = ctx.createLinearGradient(vx0, 0, vx1, 0);
    grad.addColorStop(0, `rgba(${cfg.accentRgb},${shade[0]})`);
    grad.addColorStop(0.55, `rgba(${cfg.accentRgb},${shade[1]})`);
    grad.addColorStop(1, `rgba(${cfg.accentRgb},${shade[2]})`);
    ctx.fillStyle = grad;
    ctx.fillRect(vx0, L.plotY, vx1 - vx0, L.ph);

    if (x0 >= L.plotX - 0.5 && x0 <= L.plotX + L.pw + 0.5) {
      const xr = Math.round(x0) + 0.5;
      ctx.strokeStyle = `rgba(${cfg.accentRgb},.55)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(xr, L.plotY);
      ctx.lineTo(xr, L.plotY + L.ph);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawEdgeFades(L) {
    let grad = ctx.createLinearGradient(L.plotX, 0, L.plotX + 26, 0);
    grad.addColorStop(0, 'rgba(5,13,19,.82)');
    grad.addColorStop(1, 'rgba(5,13,19,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(L.plotX, L.plotY, 26, L.ph);

    grad = ctx.createLinearGradient(L.plotX + L.pw - 18, 0, L.plotX + L.pw, 0);
    grad.addColorStop(0, 'rgba(4,10,15,0)');
    grad.addColorStop(1, 'rgba(4,10,15,.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(L.plotX + L.pw - 18, L.plotY, 18, L.ph);
  }

  function drawEventLabel(L, cfg) {
    const x0 = L.plotX + ((sim.eventStart - L.tStart) / L.span) * L.pw;
    if (x0 < L.plotX - 0.5 || x0 > L.plotX + L.pw + 0.5) return;
    const label = cfg.eventLabel;
    ctx.save();
    ctx.font = `600 8.5px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const tw = ctx.measureText(label).width;
    const tx = clamp(x0 + 7, L.plotX + 6, L.plotX + L.pw - tw - 6);
    ctx.fillStyle = 'rgba(4,10,15,.78)';
    ctx.fillRect(tx - 5, L.plotY + 2, tw + 10, 15);
    ctx.fillStyle = `rgba(${cfg.accentRgb},.95)`;
    ctx.fillText(label, tx, L.plotY + 5);
    ctx.restore();
  }

  function tracePath(L, sampleFn, yBase, unit, step) {
    const path = new Path2D();
    const steps = Math.max(2, Math.ceil(L.pw / step));
    for (let k = 0; k <= steps; k += 1) {
      const px = Math.min(L.pw, k * step);
      const ts = L.tStart + (px / L.pw) * L.span;
      const y = yBase - sampleFn(ts) * unit;
      if (k === 0) path.moveTo(L.plotX + px, y);
      else path.lineTo(L.plotX + px, y);
    }
    return path;
  }

  function strokeRaw(path, color, glowRgb, width, glowAlpha) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(${glowRgb},${glowAlpha})`;
    ctx.lineWidth = width * 4;
    ctx.stroke(path);
    ctx.restore();

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(path);
    ctx.restore();
  }

  function strokeLime(path, glow = true) {
    if (glow) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(185,242,63,.17)';
      ctx.lineWidth = 5;
      ctx.stroke(path);
      ctx.restore();
    }
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = LIME_COLOR;
    ctx.lineWidth = 1.25;
    ctx.stroke(path);
    ctx.restore();
  }

  function drawEEGScene(L) {
    const cfg = MODES.eeg;
    const count = EEG_CHANNELS.length;
    const spacing = L.ph / count;
    const ys = EEG_CHANNELS.map((_, i) => L.plotY + spacing * (i + 0.5));
    const unit = spacing * 0.35;

    drawBaselines(L, EEG_CHANNELS.map((c) => c.label), ys);
    drawEventWindow(L, cfg);

    for (let i = 0; i < count; i += 1) {
      const ch = EEG_CHANNELS[i];
      const path = tracePath(L, (ts) => eegSample(ch, i, ts, eventEnvAt(ts)), ys[i], unit, 1.5);
      strokeRaw(path, RAW_COLOR, cfg.accentRgb, 1.3, 0.16);
    }

    // Огибающая α-ритма: во время события она проседает (ERD)
    for (let i = 0; i < count; i += 1) {
      const w = eegWeight(i);
      if (w < 0.4) continue;
      const envelope = (ts) => {
        const env = eventEnvAt(ts);
        return 0.93 * w * (1 - 0.68 * env * w);
      };
      const path = tracePath(L, envelope, ys[i], unit, 3);
      strokeLime(path);
    }

    drawEdgeFades(L);
    drawEventLabel(L, cfg);
  }

  function drawECoGScene(L) {
    const cfg = MODES.ecog;
    const count = ECOG_CHANNELS.length;
    const spacing = L.ph / count;
    const ys = ECOG_CHANNELS.map((_, i) => L.plotY + spacing * (i + 0.5));
    const unit = spacing * 0.35;

    drawBaselines(L, ECOG_CHANNELS.map((c) => c.label), ys);
    drawEventWindow(L, cfg);

    for (let i = 0; i < count; i += 1) {
      const ch = ECOG_CHANNELS[i];
      const path = tracePath(L, (ts) => ecogSample(ch, i, ts, eventEnvAt(ts)), ys[i], unit, 1);
      strokeRaw(path, RAW_COLOR, cfg.accentRgb, 1.35, 0.16);
    }

    // Огибающая high-γ: поднимается над активными каналами во время намерения
    for (let i = 0; i < count; i += 1) {
      const w = ECOG_EVENT[sim.task][i];
      if (w < 0.35) continue;
      const envelope = (ts) => 0.05 + 0.88 * eventEnvAt(ts) * w;
      const fillPath = new Path2D();
      const steps = Math.max(2, Math.ceil(L.pw / 3));
      for (let k = 0; k <= steps; k += 1) {
        const px = Math.min(L.pw, k * 3);
        const ts = L.tStart + (px / L.pw) * L.span;
        const y = ys[i] - envelope(ts) * unit;
        if (k === 0) fillPath.moveTo(L.plotX + px, ys[i]);
        fillPath.lineTo(L.plotX + px, y);
      }
      fillPath.lineTo(L.plotX + L.pw, ys[i]);
      fillPath.closePath();
      ctx.fillStyle = 'rgba(185,242,63,.055)';
      ctx.fill(fillPath);

      const path = tracePath(L, envelope, ys[i], unit, 3);
      strokeLime(path);
    }

    drawEdgeFades(L);
    drawEventLabel(L, cfg);
  }

  function drawSpikeRaster(L, rasterTop, rowH) {
    const BIN = 0.008;
    const activeStart = TASK_UNIT_START[sim.task];
    const b0 = Math.floor(L.tStart / BIN) - 1;
    const b1 = Math.floor(L.tNow / BIN) + 1;

    ctx.save();
    for (let u = 0; u < INTRA_UNITS.length; u += 1) {
      const unit = INTRA_UNITS[u];
      const y = rasterTop + rowH * (u + 0.5);
      const isActive = u >= activeStart && u < activeStart + 4;

      for (let b = b0; b <= b1; b += 1) {
        const tb = b * BIN;
        const env = isActive ? eventEnvAt(tb) : 0;
        const rate = unit.base + (isActive ? unit.ev * 4.3 * env : 0);
        if (hash2(u + 17, b) >= rate * BIN) continue;

        const st = (b + hash2(u + 131, b)) * BIN;
        if (st < L.tStart || st > L.tNow) continue;

        const x = L.plotX + ((st - L.tStart) / L.span) * L.pw;
        const fade = clamp((st - L.tStart) / 0.07, 0, 1) * clamp((L.tNow - st) / 0.025 + 0.3, 0, 1);

        ctx.fillStyle = `rgba(185,242,63,${(0.16 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, TAU);
        ctx.fill();

        ctx.fillStyle = `rgba(204,248,108,${(0.95 * fade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 1.7, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawIntraScene(L) {
    const cfg = MODES.intra;
    const lfpCount = INTRA_LFP.length;
    const lfpH = L.ph * 0.57;
    const lfpSpacing = lfpH / lfpCount;
    const lfpYs = INTRA_LFP.map((_, i) => L.plotY + lfpSpacing * (i + 0.5));
    const unit = lfpSpacing * 0.35;

    const separatorY = L.plotY + lfpH + 6;
    const rasterLabelY = L.plotY + lfpH + 15;
    const rasterTop = L.plotY + lfpH + 28;
    const rasterH = L.plotY + L.ph - rasterTop;
    const rowH = rasterH / INTRA_UNITS.length;
    const rasterYs = INTRA_UNITS.map((_, i) => rasterTop + rowH * (i + 0.5));

    drawBaselines(L, INTRA_LFP.map((c) => c.label), lfpYs);

    ctx.save();
    ctx.strokeStyle = 'rgba(148,196,220,.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L.plotX, Math.round(separatorY) + 0.5);
    ctx.lineTo(L.plotX + L.pw, Math.round(separatorY) + 0.5);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 8.2px ${MONO}`;
    ctx.fillStyle = 'rgba(185,242,63,.78)';
    ctx.fillText('СПАЙКОВАЯ АКТИВНОСТЬ · 8 ЮНИТОВ', L.plotX, rasterLabelY);

    ctx.font = `500 8px ${MONO}`;
    ctx.fillStyle = 'rgba(137,166,183,.86)';
    INTRA_UNITS.forEach((u, j) => {
      ctx.fillText(u.label, 14, rasterYs[j]);
    });
    ctx.restore();

    drawEventWindow(L, cfg);

    for (let i = 0; i < lfpCount; i += 1) {
      const ch = INTRA_LFP[i];
      const path = tracePath(L, (ts) => intraLfpSample(ch, i, ts, eventEnvAt(ts)), lfpYs[i], unit, 1.2);
      strokeRaw(path, RAW_COLOR, cfg.accentRgb, 1.3, 0.15);
    }

    drawSpikeRaster(L, rasterTop, rowH);
    drawEdgeFades(L);
    drawEventLabel(L, cfg);
  }

  function drawSignal() {
    if (!ctx || !sim.w || !sim.h) return;
    const w = sim.w;
    const h = sim.h;
    const cfg = MODES[sim.mode];

    ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#07151f');
    bg.addColorStop(0.55, '#050e15');
    bg.addColorStop(1, '#040a0f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.82, h * 0.06, 0, w * 0.82, h * 0.06, w * 0.72);
    glow.addColorStop(0, `rgba(${cfg.accentRgb},.1)`);
    glow.addColorStop(0.55, `rgba(${cfg.accentRgb},.025)`);
    glow.addColorStop(1, `rgba(${cfg.accentRgb},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const left = w < 520 ? 38 : 48;
    const right = w < 520 ? 10 : 16;
    const top = 22;
    const bottom = 27;
    const pw = Math.max(20, w - left - right);
    const ph = Math.max(20, h - top - bottom);
    const span = cfg.span;
    const L = {
      plotX: left,
      plotY: top,
      pw,
      ph,
      tNow: sim.simTime,
      tStart: sim.simTime - span,
      span,
      accentRgb: cfg.accentRgb
    };

    drawTimeGrid(L, cfg);

    if (sim.mode === 'eeg') drawEEGScene(L);
    else if (sim.mode === 'ecog') drawECoGScene(L);
    else drawIntraScene(L);
  }

  /* ------------------------------------------------------------------------
     Интерфейс декодера и спектра
     ------------------------------------------------------------------------ */

  function buildBands() {
    if (!els.bandsList) return;
    els.bandsList.innerHTML = '';
    bandFills = [];
    MODES[sim.mode].bands.forEach((band) => {
      const row = document.createElement('div');
      row.className = 'band-row';

      const name = document.createElement('span');
      name.className = 'band-name';
      name.textContent = band.name;

      const track = document.createElement('span');
      track.className = 'band-track';

      const fill = document.createElement('span');
      fill.className = 'band-fill';
      track.appendChild(fill);
      row.append(name, track);
      els.bandsList.appendChild(row);
      bandFills.push(fill);
    });
  }

  function updateSpectrum(force) {
    if (!bandFills.length) return;
    const now = sim.simTime;
    if (!force && now - sim.lastSpectrumUpdate < 0.085) return;
    sim.lastSpectrumUpdate = now;

    const bands = MODES[sim.mode].bands;
    for (let i = 0; i < bands.length; i += 1) {
      const b = bands[i];
      const fill = bandFills[i];
      if (!fill) continue;
      const jitter = 0.045 * Math.sin(now * 2.1 + i * 1.7) * (0.35 + 0.65 * sim.act) + 0.018 * Math.sin(now * 5.3 + i * 0.9) * sim.act;
      const value = clamp(b.base + b.delta * sim.act + jitter, 0.035, 0.98);
      fill.style.width = `${(value * 100).toFixed(1)}%`;
    }
  }

  function stageStates(st) {
    const states = ['', '', '', ''];
    if (st.u < 0) return states;
    if (st.decoded) return ['done', 'done', 'done', 'done'];

    const u = st.u;
    const activeIndex = u < 0.22 ? 0 : u < 0.48 ? 1 : u < 0.68 ? 2 : 3;
    for (let i = 0; i < activeIndex; i += 1) states[i] = 'done';
    states[activeIndex] = 'active';
    return states;
  }

  function updateDecoderDOM(st, force) {
    if (!els.commandValue) return;
    const cfg = MODES[sim.mode];
    const task = TASKS[sim.task];

    if (force || st.key !== sim.uiKey) {
      sim.uiKey = st.key;

      if (els.status) {
        els.status.className = `status-pill ${st.decoded ? 'is-decoded' : st.analyzing ? 'is-analyzing' : 'is-idle'}`;
        els.status.textContent = st.decoded ? 'команда сформирована' : st.analyzing ? 'анализ сигнала' : 'покой';
      }

      els.commandValue.className = `command-value ${st.decoded ? 'is-decoded' : st.analyzing ? 'is-analyzing' : 'is-idle'}`;
      els.commandValue.textContent = st.decoded ? task.command : st.analyzing ? 'Анализ сигнала…' : 'Покой · команды нет';

      if (els.commandHint) {
        els.commandHint.textContent = st.decoded
          ? task.hints[sim.mode]
          : st.analyzing
            ? 'Выделяем признаки и сверяем паттерн с обученной моделью…'
            : cfg.idleHint;
      }
    }

    const states = stageStates(st);
    const stageKey = states.join(',');
    if (force || stageKey !== sim.stageKey) {
      sim.stageKey = stageKey;
      els.stages.forEach((el, i) => {
        if (!el) return;
        el.className = `mini-stage${states[i] ? ` is-${states[i]}` : ''}`;
      });
    }

    const confInt = clamp(Math.round(sim.conf), 0, 100);
    if (force || confInt !== sim.lastConfInt) {
      sim.lastConfInt = confInt;
      if (els.confValue) els.confValue.textContent = `${confInt}%`;
      if (els.confBar) els.confBar.style.width = `${clamp(sim.conf, 0, 100).toFixed(1)}%`;
      if (els.meter) els.meter.setAttribute('aria-valuenow', String(confInt));
    }
  }

  /* ------------------------------------------------------------------------
     Логика симуляции
     ------------------------------------------------------------------------ */

  function updateSim(dt) {
    if (sim.simTime >= sim.eventStart + sim.eventDur + sim.eventGap) {
      // Автоматический следующий импульс
      sim.eventStart = sim.simTime - 0.12;
      sim.act = 0;
      sim.conf = Math.min(sim.conf, idleConf(sim.simTime) + 4);
    }

    const st = getDecoderState();
    const targetAct = st.phase === 'event' ? 1 : 0;

    if (dt > 0) {
      const k = 1 - Math.exp(-dt * 5);
      sim.act += (targetAct - sim.act) * k;
      if (Math.abs(targetAct - sim.act) < 0.002) sim.act = targetAct;
    }

    const target = targetConf();
    let desired;
    if (st.decoded) desired = target;
    else if (st.analyzing) {
      const progress = smooth(clamp(st.u / sim.decodeDelay, 0, 1));
      desired = lerp(idleConf(sim.simTime), target, 0.5 * progress);
    } else {
      desired = idleConf(sim.simTime);
    }

    if (dt > 0) {
      const k2 = 1 - Math.exp(-dt * 6.5);
      sim.conf += (desired - sim.conf) * k2;
    } else if (!st.decoded) {
      sim.conf = desired;
    }

    updateDecoderDOM(st, false);
  }

  function updatePauseUI() {
    if (!els.shell) return;
    els.shell.classList.toggle('is-paused', !sim.running);
    if (els.simToggle) els.simToggle.setAttribute('aria-label', sim.running ? 'Приостановить симуляцию' : 'Запустить симуляцию');
    if (els.toggleText) els.toggleText.textContent = sim.running ? 'Пауза' : 'Запустить';
    if (els.toggleIcon) els.toggleIcon.setAttribute('href', sim.running ? '#i-pause' : '#i-play');
  }

  function refreshModeUI() {
    const cfg = MODES[sim.mode];
    if (els.shell) els.shell.dataset.mode = sim.mode;

    els.tabs.forEach((tab) => {
      const active = tab.dataset.mode === sim.mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });

    setText(els.scopeTitle, cfg.title);
    setText(els.legendRaw, cfg.legendRaw);
    setText(els.legendExtra, cfg.legendExtra);
    setText(els.scopeScale, cfg.scale);
    setText(els.metricBand, cfg.metrics.band);
    setText(els.metricBandNote, cfg.metrics.bandNote);
    setText(els.metricResolution, cfg.metrics.resolution);
    setText(els.metricResolutionNote, cfg.metrics.resolutionNote);
    setText(els.metricContact, cfg.metrics.contact);
    setText(els.metricContactNote, cfg.metrics.contactNote);
    setText(els.metricChannels, cfg.metrics.channels);
    setText(els.metricChannelsNote, cfg.metrics.channelsNote);

    if (els.canvas) {
      els.canvas.setAttribute('aria-label', `${cfg.title}. Интерактивная симуляция сигнала: выберите технологию и мысленную задачу, чтобы увидеть, как меняется сигнал и команда декодера.`);
    }

    buildBands();
  }

  function refreshTaskUI() {
    els.taskChips.forEach((chip) => {
      const active = chip.dataset.task === sim.task;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function announce(message) {
    if (!els.live) return;
    const now = Date.now();
    if (now - sim.lastAnnounce < 60) return;
    sim.lastAnnounce = now;
    els.live.textContent = '';
    window.setTimeout(() => {
      if (els.live) els.live.textContent = message;
    }, 30);
  }

  function restartEventForChange() {
    if (sim.running) {
      sim.eventStart = sim.simTime - 0.12;
      sim.act = 0;
      sim.conf = Math.min(sim.conf, idleConf(sim.simTime) + 4);
    } else {
      sim.eventStart = sim.simTime - (sim.decodeDelay + 0.35);
      sim.act = 1;
      sim.conf = clamp(targetConf(), 0, 100);
    }
  }

  function syncNow(force) {
    updateSim(0);
    drawSignal();
    updateSpectrum(true);
    updateDecoderDOM(getDecoderState(), Boolean(force));
    if (sim.running) startLoop();
  }

  function setMode(mode, options = {}) {
    if (!MODES[mode]) return;
    const changed = sim.mode !== mode;
    sim.mode = mode;
    refreshModeUI();
    restartEventForChange();
    syncNow(true);
    if (!options.silent) {
      announce(changed
        ? `Режим ${MODES[mode].name}. ${MODES[mode].title}. Задача: ${TASKS[sim.task].label}.`
        : `Режим ${MODES[mode].name}: новый импульс. Задача: ${TASKS[sim.task].label}.`);
    }
  }

  function setTask(task) {
    if (!TASKS[task]) return;
    sim.task = task;
    refreshTaskUI();
    restartEventForChange();
    syncNow(true);
    announce(`Задача: ${TASKS[task].label}. Режим ${MODES[sim.mode].name}.`);
  }

  function manualTrigger() {
    if (sim.running) {
      sim.eventStart = sim.simTime - 0.12;
      sim.act = 0;
      sim.conf = Math.min(sim.conf, idleConf(sim.simTime) + 4);
      syncNow(true);
      announce(`Импульс: ${TASKS[sim.task].label}. Декодер анализирует сигнал.`);
    } else {
      sim.eventStart = sim.simTime - (sim.decodeDelay + 0.35);
      sim.act = 1;
      sim.conf = clamp(targetConf(), 0, 100);
      syncNow(true);
      announce(`Импульс: ${TASKS[sim.task].label}. Команда «${TASKS[sim.task].command}», уверенность ${Math.round(sim.conf)}%.`);
    }
  }

  function setRunning(run) {
    sim.running = Boolean(run);
    updatePauseUI();
    if (sim.running) {
      sim.lastFrame = 0;
      startLoop();
      announce('Симуляция запущена.');
    } else {
      stopLoop();
      drawSignal();
      updateSpectrum(true);
      announce('Симуляция на паузе.');
    }
  }

  /* ------------------------------------------------------------------------
     Цикл анимации и наблюдение за видимостью
     ------------------------------------------------------------------------ */

  function frame(now) {
    sim.raf = 0;
    if (!sim.running || !sim.visible || document.hidden) {
      sim.lastFrame = 0;
      return;
    }
    if (!sim.lastFrame) sim.lastFrame = now;
    let dt = (now - sim.lastFrame) / 1000;
    sim.lastFrame = now;
    if (dt < 0) dt = 0;
    // Ограничиваем скачок только для действительно долгих пауз;
    // при низком FPS симуляция должна идти в ногу с реальным временем.
    if (dt > 0.5) dt = 0.5;

    sim.simTime += dt;
    sim.renderAccum += dt;

    updateSim(dt);

    if (sim.renderAccum >= 1 / 30) {
      sim.renderAccum = 0;
      drawSignal();
      updateSpectrum(false);
    }

    sim.raf = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!sim.running || sim.raf || !sim.visible || document.hidden) return;
    sim.lastFrame = 0;
    sim.raf = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (sim.raf) window.cancelAnimationFrame(sim.raf);
    sim.raf = 0;
    sim.lastFrame = 0;
  }

  function resizeCanvas() {
    if (!els.canvas || !els.canvasWrap) return;
    const rect = els.canvasWrap.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === sim.w && h === sim.h && dpr === sim.dpr) {
      drawSignal();
      return;
    }
    sim.w = w;
    sim.h = h;
    sim.dpr = dpr;
    els.canvas.width = Math.round(w * dpr);
    els.canvas.height = Math.round(h * dpr);
    drawSignal();
  }

  /* ------------------------------------------------------------------------
     Инициализация симулятора
     ------------------------------------------------------------------------ */

  function initSimulator() {
    const shell = $('#simShell');
    if (!shell) return;
    const canvas = $('#signalCanvas');
    const canvasWrap = $('#canvasWrap');
    ctx = canvas ? canvas.getContext('2d') : null;

    els = {
      shell,
      canvas,
      canvasWrap,
      tabs: $$('.mode-tab'),
      taskChips: $$('.task-chip'),
      simToggle: $('#simToggle'),
      toggleText: $('#simToggleText'),
      toggleIcon: $('#simToggleIcon'),
      scopeTitle: $('#scopeTitle'),
      legendRaw: $('#legendRaw'),
      legendExtra: $('#legendExtra'),
      scopeScale: $('#scopeScale'),
      bandsList: $('#bandsList'),
      status: $('#decoderStatus'),
      commandValue: $('#commandValue'),
      commandHint: $('#commandHint'),
      confValue: $('#confidenceValue'),
      confBar: $('#confidenceBar'),
      meter: $('#confidenceMeter'),
      stages: [$('#stageElectrode'), $('#stageFilter'), $('#stageFeatures'), $('#stageModel')],
      metricBand: $('#metricBand'),
      metricBandNote: $('#metricBandNote'),
      metricResolution: $('#metricResolution'),
      metricResolutionNote: $('#metricResolutionNote'),
      metricContact: $('#metricContact'),
      metricContactNote: $('#metricContactNote'),
      metricChannels: $('#metricChannels'),
      metricChannelsNote: $('#metricChannelsNote'),
      live: $('#simLive'),
      simTrigger: $('#simTrigger')
    };

    // Вкладки режимов
    els.tabs.forEach((tab) => {
      tab.addEventListener('click', () => setMode(tab.dataset.mode));
      tab.addEventListener('keydown', (event) => {
        const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const modes = ['eeg', 'ecog', 'intra'];
        let index = modes.indexOf(sim.mode);
        if (event.key === 'ArrowRight') index = (index + 1) % modes.length;
        if (event.key === 'ArrowLeft') index = (index - 1 + modes.length) % modes.length;
        if (event.key === 'Home') index = 0;
        if (event.key === 'End') index = modes.length - 1;
        const nextMode = modes[index];
        setMode(nextMode);
        const nextTab = els.tabs.find((t) => t.dataset.mode === nextMode);
        if (nextTab) nextTab.focus();
      });
    });

    // Мысленные задачи
    els.taskChips.forEach((chip) => {
      chip.addEventListener('click', () => setTask(chip.dataset.task));
    });

    // Кнопки симулятора
    if (els.simTrigger) els.simTrigger.addEventListener('click', manualTrigger);
    if (els.simToggle) els.simToggle.addEventListener('click', () => setRunning(!sim.running));

    // Кнопки «Показать в симуляторе» в карточках технологий
    $$('[data-goto-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.gotoMode;
        if (!MODES[mode]) return;
        const target = $('#simulator');
        if (target) target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        window.setTimeout(() => {
          setMode(mode);
        }, reducedMotion ? 0 : 420);
      });
    });

    // Начальное состояние
    if (reducedMotion) {
      sim.running = false;
      sim.simTime = 2.6;
      sim.eventStart = -0.15;
      sim.act = 1;
      sim.conf = clamp(MODES.eeg.confidence[sim.task], 0, 100);
    } else {
      sim.running = true;
      sim.simTime = 0;
      sim.eventStart = -0.15;
      sim.act = 0;
      sim.conf = idleConf(0);
    }

    refreshModeUI();
    refreshTaskUI();
    updatePauseUI();
    updateDecoderDOM(getDecoderState(), true);
    updateSpectrum(true);

    // Размер canvas и перерисовка
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(canvasWrap);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }
    resizeCanvas();

    // Цикл работает только когда симулятор виден на экране и вкладка активна
    if ('IntersectionObserver' in window) {
      sim.visible = false;
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          sim.visible = entry.isIntersecting;
          if (sim.visible) startLoop();
          else stopLoop();
        });
      }, { threshold: 0.01 });
      io.observe(shell);
    } else {
      sim.visible = true;
      if (sim.running) startLoop();
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopLoop();
      else if (sim.visible) startLoop();
    });

    // При возврате на вкладку/окно перерисовываем текущий кадр
    window.addEventListener('pageshow', () => {
      if (sim.running) startLoop();
      else drawSignal();
    });
  }

  /* ------------------------------------------------------------------------
     Старт
     ------------------------------------------------------------------------ */

  function init() {
    buildOrbNet();
    initChrome();
    initReveal();
    initHeroTilt();
    initSimulator();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
