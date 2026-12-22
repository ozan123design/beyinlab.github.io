(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const panel = $('#gamePanel'), shell = $('#playSection'), title = $('#gameTitle');
  if (!panel || !shell) return;

  const IDS = ['sudoku', 'memory', 'chess', 'okey'];
  const handlers = {};
  let game = null, timeouts = [], intervals = {};
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timeouts.push(t); return t; };
  const every = (key, fn, ms) => { clearInterval(intervals[key]); intervals[key] = setInterval(fn, ms); };
  const stopAll = () => {
    timeouts.forEach(clearTimeout); timeouts = [];
    Object.values(intervals).forEach(clearInterval); intervals = {};
  };
  const shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  const sqName = i => 'abcdefgh'[i & 7] + (8 - (i >> 3));

  /* ---------- sound (WebAudio, no files needed) ---------- */
  let muted = false;
  try { muted = localStorage.getItem('pt_mute') === '1'; } catch (e) {}
  let audio = null;
  function tone(freqs, dur, type, gain, gap = 0) {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      freqs.forEach((f, i) => {
        const t0 = audio.currentTime + i * gap;
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(audio.destination);
        o.start(t0); o.stop(t0 + dur + 0.05);
      });
    } catch (e) {}
  }
  const sfx = {
    tap: () => tone([640], 0.05, 'triangle', 0.07),
    place: () => tone([220], 0.1, 'square', 0.04),
    draw: () => tone([440, 660], 0.08, 'triangle', 0.06, 0.05),
    ok: () => tone([523, 659, 784], 0.18, 'sine', 0.12, 0.1),
    bell: () => tone([1046, 1318, 1568, 2093], 0.7, 'sine', 0.12, 0.12),
    bad: () => tone([196, 147], 0.25, 'sawtooth', 0.05, 0.12)
  };

  /* ---------- shared UI ---------- */
  const head = (kicker, h2, desc, extra = '') => `
    <div class="boardgame-head pt-head">
      <div><span class="boardgame-kicker">${kicker}</span><h2>${h2}</h2><p>${desc}</p></div>
      <div class="pt-head-tools">${extra}<button class="pt-tool" data-act="mute" aria-label="Sesi aç/kapat">${muted ? '🔇' : '🔊'}</button></div>
    </div>`;
  const win = (cls, inner) => `<div class="pt-win ${cls}">${inner}</div>`;

  panel.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || !panel.contains(el)) return;
    if (el.dataset.act === 'mute') {
      muted = !muted;
      try { localStorage.setItem('pt_mute', muted ? '1' : '0'); } catch (x) {}
      el.textContent = muted ? '🔇' : '🔊';
      return;
    }
    if (handlers[game]) handlers[game](el.dataset.act, el);
  });

  /* ================= SUDOKU ================= */
  let su = null;
  const okCell = (g, i, v) => {
    const r = i / 9 | 0, c = i % 9, br = r - r % 3, bc = c - c % 3;
    for (let k = 0; k < 9; k++) if (g[r * 9 + k] === v || g[k * 9 + c] === v) return false;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) if (g[(br + y) * 9 + bc + x] === v) return false;
    return true;
  };
  function countSol(grid, limit) {
    const g = grid.slice(); let count = 0;
    const rec = () => {
      if (count >= limit) return;
      let best = -1, opts = null;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const o = [];
        for (let v = 1; v <= 9; v++) if (okCell(g, i, v)) o.push(v);
        if (!o.length) return;
        if (!opts || o.length < opts.length) { best = i; opts = o; if (o.length === 1) break; }
      }
      if (best < 0) { count++; return; }
      for (const v of opts) { g[best] = v; rec(); g[best] = 0; if (count >= limit) return; }
    };
    rec();
    return count;
  }
  function genFull() {
    const g = Array(81).fill(0);
    const fill = i => {
      if (i === 81) return true;
      if (g[i]) return fill(i + 1);
      for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        if (okCell(g, i, v)) { g[i] = v; if (fill(i + 1)) return true; g[i] = 0; }
      }
      return false;
    };
    fill(0);
    return g;
  }
  function suNew(level) {
    const sol = genFull(), target = Math.min(56, 30 + (level - 1) * 3);
    const grid = sol.slice(); let holes = 0;
    for (const i of shuffle([...Array(81).keys()])) {
      if (holes >= target) break;
      const keep = grid[i]; grid[i] = 0;
      if (countSol(grid, 2) === 1) holes++; else grid[i] = keep; // keep only uniquely solvable puzzles
    }
    su = { level, sol, grid, given: grid.map(v => v !== 0), sel: -1, mistakes: 0, hints: 3,
      notes: Array(81).fill(0), noteMode: false, elapsed: 0, done: false, over: false,
      msg: 'Bir hücreye dokun, sonra sayı seç.' };
    every('su', () => {
      if (game !== 'sudoku' || !su || su.done || su.over) return;
      su.elapsed++;
      const t = $('#ptSuTime'); if (t) t.textContent = fmt(su.elapsed);
    }, 1000);
    suDraw();
  }
  function suDraw() {
    if (game !== 'sudoku') return;
    title.textContent = 'Sudoku · Seviye ' + su.level;
    const diff = ['Kolay', 'Orta', 'Zor', 'Uzman', 'Usta'][Math.min(4, (su.level - 1) >> 1)];
    const sel = su.sel, sr = sel >= 0 ? (sel / 9 | 0) : -1, sc = sel % 9, sv = sel >= 0 ? su.grid[sel] : 0;
    const cells = su.grid.map((v, i) => {
      const r = i / 9 | 0, c = i % 9, cls = ['su-cell'];
      if (su.given[i]) cls.push('given');
      if (i === sel) cls.push('sel');
      else if (sel >= 0 && (r === sr || c === sc || ((r / 3 | 0) === (sr / 3 | 0) && (c / 3 | 0) === (sc / 3 | 0)))) cls.push('peer');
      if (sv && v === sv) cls.push('same');
      if (c === 2 || c === 5) cls.push('gr');
      if (r === 2 || r === 5) cls.push('gb');
      let inner = v || '';
      if (!v && su.notes[i]) inner = '<span class="su-notes">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<b>${su.notes[i] & (1 << n) ? n : ''}</b>`).join('') + '</span>';
      return `<button class="${cls.join(' ')}" data-act="cell" data-i="${i}"${su.done || su.over ? ' disabled' : ''}>${inner}</button>`;
    }).join('');
    let ov = '';
    if (su.done) ov = win('', `<h3>Seviye ${su.level} tamamlandı!</h3><p>Süre ${fmt(su.elapsed)} · Hata ${su.mistakes}</p><button class="boardgame-primary" data-act="su-next">Sonraki seviye →</button>`);
    if (su.over) ov = win('lose', `<h3>Oyun bitti</h3><p>3 yanlış yaptın.</p><button class="boardgame-primary" data-act="su-retry">Bu seviyeyi tekrar dene</button>`);
    panel.innerHTML = head('ZİHİN ANTRENMANI', 'Sudoku', `${diff} · Seviye ${su.level}`) + `
      <div class="su-layout">
        <div class="su-board" role="grid">${cells}</div>
        <aside class="su-side">
          <div class="pt-stats"><span>Süre <b id="ptSuTime">${fmt(su.elapsed)}</b></span><span>Hata <b>${su.mistakes}/3</b></span><span>İpucu <b>${su.hints}</b></span></div>
          <div class="su-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-act="num" data-n="${n}">${n}</button>`).join('')}<button data-act="num" data-n="0" aria-label="Sil">⌫</button></div>
          <div class="su-tools"><button class="${su.noteMode ? 'on' : ''}" data-act="note">✎ Not ${su.noteMode ? 'açık' : 'kapalı'}</button><button data-act="hint">💡 İpucu</button></div>
          <p class="boardgame-hint">${su.msg}</p>
        </aside>
      </div>${ov}`;
  }
  function suCheckDone() {
    if (su.grid.every((v, k) => v === su.sol[k])) { su.done = true; sfx.bell(); }
  }
  function suInput(n) {
    if (su.sel < 0 || su.done || su.over) return;
    const i = su.sel, r = i / 9 | 0, c = i % 9;
    if (su.given[i]) { su.msg = 'Bu hücre sabit.'; return suDraw(); }
    if (su.noteMode && n) {
      if (su.grid[i]) { su.msg = 'Dolu hücreye not yazılmaz.'; return suDraw(); }
      su.notes[i] ^= 1 << n; sfx.tap(); su.msg = ''; return suDraw();
    }
    if (!n) { su.grid[i] = 0; su.notes[i] = 0; sfx.tap(); su.msg = ''; return suDraw(); }
    if (su.grid[i] === n) return;
    if (n !== su.sol[i]) {
      su.mistakes++; sfx.bad();
      su.msg = `Yanlış! Bu hücrede ${n} olamaz.`;
      if (su.mistakes >= 3) su.over = true;
      return suDraw();
    }
    su.grid[i] = n; su.notes[i] = 0; sfx.place(); su.msg = '';
    for (let k = 0; k < 81; k++) {
      const kr = k / 9 | 0, kc = k % 9;
      if (kr === r || kc === c || ((kr / 3 | 0) === (r / 3 | 0) && (kc / 3 | 0) === (c / 3 | 0))) su.notes[k] &= ~(1 << n);
    }
    suCheckDone();
    suDraw();
  }
  function suHint() {
    const i = su.sel;
    if (i < 0 || su.done || su.over || su.given[i] || su.grid[i]) { su.msg = 'İpucu için boş bir hücre seç.'; return suDraw(); }
    if (!su.hints) { su.msg = 'İpucu hakkın bitti.'; return suDraw(); }
    su.hints--; su.grid[i] = su.sol[i]; su.notes[i] = 0; sfx.ok(); su.msg = '';
    suCheckDone();
    suDraw();
  }
  handlers.sudoku = (act, el) => {
    if (act === 'cell') { su.sel = +el.dataset.i; sfx.tap(); return suDraw(); }
    if (act === 'num') return suInput(+el.dataset.n);
    if (act === 'note') { su.noteMode = !su.noteMode; return suDraw(); }
    if (act === 'hint') return suHint();
    if (act === 'su-next') return suNew(su.level + 1);
    if (act === 'su-retry') return suNew(su.level);
  };

  /* ================= MEMORY (leveled + timed) ================= */
  const SYMS = ['🍉', '🍋', '🍒', '🍇', '🍓', '🥝', '🍍', '🥥', '🍑', '🍊', '🐱', '🐶', '🦊', '🐼', '🐸', '🦁', '🐵', '🐧', '🦄', '🐙', '🚀', '🪐', '⭐', '🌙', '⚽', '🏀', '🎲', '🎯', '🎸', '🎧', '💎', '👑', '🌈', '🔥', '🍀', '🌻', '🦋', '🐢'];
  // [columns, rows, seconds] for levels 1..5; afterwards same board with less time
  const MEM_LV = [[3, 4, 75], [4, 4, 80], [4, 5, 95], [5, 6, 120], [6, 6, 130]];
  let mem = null;
  function memCfg(level) {
    const base = MEM_LV[Math.min(level - 1, MEM_LV.length - 1)];
    const extra = Math.max(0, level - MEM_LV.length);
    return { c: base[0], r: base[1], t: Math.max(40, base[2] - extra * 10) };
  }
  function memNew(level) {
    const cfg = memCfg(level), pairs = cfg.c * cfg.r / 2;
    const syms = shuffle(SYMS.slice()).slice(0, pairs);
    mem = { level, cfg, pairs, cards: shuffle([...syms, ...syms]), open: [], matched: new Set(),
      moves: 0, left: cfg.t, lock: false, over: false, won: false };
    const cur = mem;
    every('mem', () => {
      if (game !== 'memory' || mem !== cur || mem.over || mem.won) return;
      mem.left--;
      if (mem.left <= 0) { mem.left = 0; mem.over = true; sfx.bad(); memDraw(); return; }
      const t = $('#ptMemTime'); if (t) t.textContent = fmt(mem.left);
      const b = $('#ptMemBar'); if (b) b.style.width = (mem.left / mem.cfg.t * 100) + '%';
    }, 1000);
    memDraw();
  }
  function memFlip(i) {
    if (mem.lock || mem.over || mem.won || mem.matched.has(i) || mem.open.includes(i)) return;
    sfx.tap();
    mem.open.push(i);
    if (mem.open.length === 1) return memDraw();
    mem.moves++;
    mem.lock = true;
    const [a, b] = mem.open;
    if (mem.cards[a] === mem.cards[b]) {
      mem.matched.add(a); mem.matched.add(b);
      mem.open = []; mem.lock = false; sfx.ok();
      if (mem.matched.size === mem.cards.length) { mem.won = true; clearInterval(intervals.mem); sfx.bell(); }
      return memDraw();
    }
    memDraw();
    const cur = mem;
    later(() => {
      if (game !== 'memory' || mem !== cur) return;
      mem.open = []; mem.lock = false; memDraw();
    }, 800);
  }
  function memDraw() {
    if (game !== 'memory') return;
    title.textContent = 'Hafıza Kartları · Seviye ' + mem.level;
    const { c } = mem.cfg;
    const cards = mem.cards.map((s, i) => {
      const done = mem.matched.has(i), up = done || mem.open.includes(i);
      return `<button class="memory-card${up ? ' flipped' : ''}${done ? ' matched' : ''}" data-act="card" data-i="${i}" aria-label="${up ? s : 'Kapalı kart'}">${up ? s : '?'}</button>`;
    }).join('');
    let ov = '';
    if (mem.won) {
      const used = mem.moves, p = mem.pairs;
      const stars = used <= p + 2 ? 3 : used <= p * 1.5 + 4 ? 2 : 1;
      ov = win('', `<h3>Seviye ${mem.level} tamamlandı!</h3><p>${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} · ${used} hamle · ${fmt(mem.cfg.t - mem.left)}</p><button class="boardgame-primary" data-act="mem-next">Sonraki seviye →</button>`);
    } else if (mem.over) {
      ov = win('lose', `<h3>Süre doldu</h3><p>Bu seviyeyi ${fmt(mem.cfg.t)} içinde bitirmen gerekiyordu.</p><button class="boardgame-primary" data-act="mem-retry">Tekrar dene</button>`);
    }
    panel.innerHTML = head('HAFIZANI GELİŞTİR', 'Hafıza Kartları', 'Kartları eşleştir. Süre bitmeden tahtayı temizle.', `<span class="pt-level">SEVİYE <b>${mem.level}</b></span>`) + `
      <div class="memory-progress"><span>Hamle <b>${mem.moves}</b></span><span>Eşleşme <b>${mem.matched.size / 2}/${mem.pairs}</b></span><span>Süre <b id="ptMemTime">${fmt(mem.left)}</b></span></div>
      <div class="pt-bar"><i id="ptMemBar" style="width:${(mem.left / mem.cfg.t * 100).toFixed(1)}%"></i></div>
      <div class="memory-grid memory-grid-level" style="--mem-cols:${c}">${cards}</div>${ov}
      <div class="pt-actions"><button class="boardgame-secondary" data-act="mem-restart">Bu seviyeyi baştan başlat</button></div>`;
  }
  handlers.memory = (act, el) => {
    if (act === 'card') return memFlip(+el.dataset.i);
    if (act === 'mem-next') return memNew(mem.level + 1);
    if (act === 'mem-retry' || act === 'mem-restart') return memNew(mem.level);
  };

  /* ================= CHESS ================= */
  const CH = (() => {
    const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const RD = [[-1, 0], [1, 0], [0, -1], [0, 1]], BD = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const side = p => p === '.' ? 0 : (p < 'a' ? 1 : -1);
    const is = (p, L, s) => p === (s === 1 ? L.toUpperCase() : L);

    // board: 64 chars, index 0 = a8 ... 63 = h1; uppercase white, lowercase black
    function fromFen(fen) {
      const [pos, t, cs = '-', ep = '-', half = '0', full = '1'] = fen.split(' ');
      const b = [];
      for (const ch of pos) {
        if (ch === '/') continue;
        if (ch >= '1' && ch <= '8') for (let k = 0; k < +ch; k++) b.push('.'); else b.push(ch);
      }
      return { b, t: t === 'w' ? 1 : -1,
        cr: { K: cs.includes('K'), Q: cs.includes('Q'), k: cs.includes('k'), q: cs.includes('q') },
        ep: ep === '-' ? -1 : (8 - +ep[1]) * 8 + (ep.charCodeAt(0) - 97),
        half: +half, full: +full, last: null };
    }
    const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    function attacked(b, s, by) {
      const r = s >> 3, c = s & 7;
      const pr = by === 1 ? r + 1 : r - 1;
      if (pr >= 0 && pr < 8) for (const dc of [-1, 1]) {
        const cc = c + dc; if (cc >= 0 && cc < 8 && is(b[pr * 8 + cc], 'p', by)) return true;
      }
      for (const [dr, dc] of KN) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && is(b[rr * 8 + cc], 'n', by)) return true;
      }
      for (const [dr, dc] of KG) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && is(b[rr * 8 + cc], 'k', by)) return true;
      }
      for (const [dirs, L] of [[RD, 'r'], [BD, 'b']]) for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const p = b[rr * 8 + cc];
          if (p !== '.') { if (is(p, L, by) || is(p, 'q', by)) return true; break; }
          rr += dr; cc += dc;
        }
      }
      return false;
    }
    const inCheck = (st, s) => {
      const k = st.b.indexOf(s === 1 ? 'K' : 'k');
      return k >= 0 && attacked(st.b, k, -s);
    };

    function genPseudo(st) {
      const out = [], b = st.b, t = st.t;
      for (let f = 0; f < 64; f++) {
        const p = b[f];
        if (side(p) !== t) continue;
        const L = p.toLowerCase(), r = f >> 3, c = f & 7;
        if (L === 'p') {
          const dir = -t, start = t === 1 ? 6 : 1, promoRow = t === 1 ? 0 : 7;
          const push = (to, fl) => {
            if ((to >> 3) === promoRow) for (const q of ['q', 'r', 'b', 'n']) out.push({ f, t: to, p: q, fl: '' });
            else out.push({ f, t: to, p: '', fl });
          };
          const r1 = r + dir;
          if (r1 >= 0 && r1 < 8) {
            const one = r1 * 8 + c;
            if (b[one] === '.') {
              push(one, '');
              if (r === start && b[one + dir * 8] === '.') push(one + dir * 8, '');
            }
            for (const dc of [-1, 1]) {
              const cc = c + dc; if (cc < 0 || cc > 7) continue;
              const to = r1 * 8 + cc;
              if (side(b[to]) === -t) push(to, '');
              else if (to === st.ep) push(to, 'ep');
            }
          }
          continue;
        }
        const dl = L === 'n' ? KN : L === 'k' ? KG : L === 'r' ? RD : L === 'b' ? BD : [...RD, ...BD];
        const slide = L === 'r' || L === 'b' || L === 'q';
        for (const [dr, dc] of dl) {
          let rr = r + dr, cc = c + dc;
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            const to = rr * 8 + cc;
            if (side(b[to]) !== t) out.push({ f, t: to, p: '', fl: '' });
            if (b[to] !== '.' || !slide) break;
            rr += dr; cc += dc;
          }
        }
        if (L === 'k' && f === (t === 1 ? 60 : 4) && !inCheck(st, t)) {
          const R = t === 1 ? 'R' : 'r';
          const ks = t === 1 ? st.cr.K : st.cr.k, qs = t === 1 ? st.cr.Q : st.cr.q;
          if (ks && b[f + 3] === R && b[f + 1] === '.' && b[f + 2] === '.' && !attacked(b, f + 1, -t) && !attacked(b, f + 2, -t))
            out.push({ f, t: f + 2, p: '', fl: 'c' });
          if (qs && b[f - 4] === R && b[f - 1] === '.' && b[f - 2] === '.' && b[f - 3] === '.' && !attacked(b, f - 1, -t) && !attacked(b, f - 2, -t))
            out.push({ f, t: f - 2, p: '', fl: 'c' });
        }
      }
      return out;
    }
    function applyMove(st, m) {
      const b = st.b.slice(), p = b[m.f], cap = b[m.t], t = st.t;
      b[m.f] = '.';
      if (m.fl === 'ep') b[m.t + (t === 1 ? 8 : -8)] = '.';
      if (m.fl === 'c') {
        if (m.t > m.f) { b[m.f + 1] = b[m.f + 3]; b[m.f + 3] = '.'; }
        else { b[m.f - 1] = b[m.f - 4]; b[m.f - 4] = '.'; }
      }
      b[m.t] = m.p ? (t === 1 ? m.p.toUpperCase() : m.p) : p;
      const cr = Object.assign({}, st.cr);
      if (p === 'K') { cr.K = false; cr.Q = false; }
      if (p === 'k') { cr.k = false; cr.q = false; }
      const killRook = s => { if (s === 63) cr.K = false; if (s === 56) cr.Q = false; if (s === 7) cr.k = false; if (s === 0) cr.q = false; };
      killRook(m.f); killRook(m.t);
      const isPawn = p.toLowerCase() === 'p';
      return { b, t: -t, cr,
        ep: isPawn && Math.abs(m.t - m.f) === 16 ? (m.f + m.t) / 2 : -1,
        half: isPawn || cap !== '.' || m.fl === 'ep' ? 0 : st.half + 1,
        full: st.full + (t === -1 ? 1 : 0), last: { f: m.f, t: m.t } };
    }
    const legalMoves = st => genPseudo(st).filter(m => !inCheck(applyMove(st, m), st.t));
    const result = st => {
      if (!legalMoves(st).length) return inCheck(st, st.t) ? 'mate' : 'stalemate';
      if (st.half >= 100) return 'draw50';
      return null;
    };
    const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    const evalPos = st => {
      let s = 0;
      for (let i = 0; i < 64; i++) {
        const p = st.b[i]; if (p === '.') continue;
        const sd = side(p), L = p.toLowerCase(), r = i >> 3, c = i & 7;
        let v = VALUE[L];
        if (L === 'p') v += (sd === 1 ? 6 - r : r - 1) * 8;
        if (L === 'n' || L === 'b') v += (3.5 - Math.abs(3.5 - r) + 3.5 - Math.abs(3.5 - c)) * 4;
        s += sd * v;
      }
      return s;
    };
    // negamax from the side-to-move's view
    const negamax = (st, depth, alpha, beta) => {
      const moves = legalMoves(st);
      if (!moves.length) return inCheck(st, st.t) ? -100000 - depth : 0;
      if (st.half >= 100) return 0;
      if (depth <= 0) return st.t * evalPos(st);
      moves.sort((a, b) => (st.b[b.t] !== '.') - (st.b[a.t] !== '.'));
      let best = -Infinity;
      for (const m of moves) {
        const v = -negamax(applyMove(st, m), depth - 1, -beta, -alpha);
        if (v > best) best = v;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    };
    const perft = (st, d) => {
      if (!d) return 1;
      let n = 0;
      for (const m of legalMoves(st)) n += perft(applyMove(st, m), d - 1);
      return n;
    };
    const materialDiff = st => st.b.reduce((s, p) => s + (p === '.' ? 0 : side(p) * VALUE[p.toLowerCase()]), 0);
    return { START, fromFen, legalMoves, applyMove, inCheck, result, negamax, perft, side, materialDiff };
  })();

  const CH_GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const CH_LV = [{ n: 'Kolay', d: 1, noise: 60 }, { n: 'Orta', d: 2, noise: 12 }, { n: 'Zor', d: 3, noise: 0 }];
  let cs = null;

  function newChess(level) {
    cs = { hist: [CH.fromFen(CH.START)], sel: -1, flip: false,
      level: level ?? (cs ? cs.level : 1), busy: false, promo: null, log: [] };
    chDraw();
  }
  function chClick(i) {
    const cur = cs.hist.at(-1);
    if (cs.busy || cs.promo || cur.t !== 1 || CH.result(cur)) return;
    if (cs.sel >= 0) {
      const opts = CH.legalMoves(cur).filter(m => m.f === cs.sel && m.t === i);
      if (opts.length) {
        if (opts[0].p) { cs.promo = opts; return chDraw(); }
        return chPlay(opts[0]);
      }
    }
    if (CH.side(cur.b[i]) === 1) { cs.sel = cs.sel === i ? -1 : i; sfx.tap(); return chDraw(); }
    cs.sel = -1; chDraw();
  }
  function chPromo(p) {
    if (!cs.promo) return;
    const m = cs.promo.find(x => x.p === p);
    cs.promo = null;
    if (m) chPlay(m);
  }
  function chPlay(m) {
    const nx = CH.applyMove(cs.hist.at(-1), m);
    cs.hist.push(nx);
    cs.log.push(sqName(m.f) + '-' + sqName(m.t) + (m.p ? '=' + m.p.toUpperCase() : ''));
    cs.sel = -1; sfx.place();
    if (CH.result(nx)) { if (CH.result(nx) === 'mate') sfx.bell(); return chDraw(); }
    cs.busy = true; chDraw();
    const tok = cs;
    later(() => { if (game === 'chess' && cs === tok) chBot(); }, 380);
  }
  function chBot() {
    const cur = cs.hist.at(-1), lv = CH_LV[cs.level];
    const moves = CH.legalMoves(cur);
    let best = moves[0], bv = -Infinity;
    for (const m of moves) {
      const v = -CH.negamax(CH.applyMove(cur, m), lv.d - 1, -Infinity, Infinity) + Math.random() * lv.noise;
      if (v > bv) { bv = v; best = m; }
    }
    const nx = CH.applyMove(cur, best);
    cs.hist.push(nx);
    cs.log.push(sqName(best.f) + '-' + sqName(best.t) + (best.p ? '=' + best.p.toUpperCase() : ''));
    cs.busy = false; sfx.place();
    const r = CH.result(nx);
    if (r === 'mate') sfx.bad();
    chDraw();
  }
  function chUndo() {
    if (cs.busy || cs.hist.length < 2) return;
    cs.hist.pop();
    if (cs.hist.length > 1 && cs.hist.at(-1).t === -1) cs.hist.pop();
    cs.log = cs.log.slice(0, Math.max(0, cs.hist.length - 1));
    cs.sel = -1; cs.promo = null;
    chDraw();
  }
  function chDraw() {
    if (game !== 'chess') return;
    const cur = cs.hist.at(-1), res = CH.result(cur);
    const legal = CH.legalMoves(cur);
    const targets = new Set(cs.sel >= 0 ? legal.filter(m => m.f === cs.sel).map(m => m.t) : []);
    const checked = CH.inCheck(cur, cur.t);
    const kingIdx = checked ? cur.b.indexOf(cur.t === 1 ? 'K' : 'k') : -1;
    const lf = cur.last ? cur.last.f : -1, lt = cur.last ? cur.last.t : -1;
    const squares = [...Array(64).keys()].map(k => {
      const i = cs.flip ? 63 - k : k, dr = k >> 3, dc = k & 7, p = cur.b[i];
      const cls = ['ch-sq', ((i >> 3) + (i & 7)) % 2 ? 'dk' : 'lt'];
      if (i === cs.sel) cls.push('sel');
      if (targets.has(i)) cls.push(cur.b[i] !== '.' ? 'cap' : 'mv');
      if (i === lf || i === lt) cls.push('last');
      if (i === kingIdx) cls.push('chk');
      const glyph = p === '.' ? '' : `<span class="ch-p ${CH.side(p) === 1 ? 'w' : 'b'}">${CH_GLYPH[p.toLowerCase()]}</span>`;
      const rank = cs.flip ? dr + 1 : 8 - dr, file = cs.flip ? 'hgfedcba'[dc] : 'abcdefgh'[dc];
      const labels = (dc === 0 ? `<small class="lb">${rank}</small>` : '') + (dr === 7 ? `<small class="lf">${file}</small>` : '');
      return `<button class="${cls.join(' ')}" data-act="sq" data-i="${i}" aria-label="${sqName(i)}">${glyph}${labels}</button>`;
    }).join('');
    const mat = CH.materialDiff(cur);
    let status;
    if (res === 'mate') status = 'Şah mat! ' + (cur.t === 1 ? 'Siyah' : 'Beyaz') + ' kazandı.';
    else if (res === 'stalemate') status = 'Pat · berabere.';
    else if (res === 'draw50') status = '50 hamle kuralı · berabere.';
    else if (cs.busy) status = 'Bilgisayar düşünüyor…';
    else status = (cur.t === 1 ? 'Sıra sende (Beyaz)' : 'Sıra bilgisayarda') + (checked ? ' · ŞAH!' : '');
    const moveRows = [];
    for (let k = 0; k < cs.log.length; k += 2) moveRows.push(`${k / 2 + 1}. ${cs.log[k]}${cs.log[k + 1] ? '  ' + cs.log[k + 1] : ''}`);
    const promo = cs.promo ? `<div class="ch-promo"><span>Terfi:</span>${['q', 'r', 'b', 'n'].map(q => `<button data-act="promo" data-p="${q}">${CH_GLYPH[q]}</button>`).join('')}</div>` : '';
    const over = res ? win('', `<h3>${res === 'mate' ? (cur.t === 1 ? 'Kaybettin' : 'Kazandın!') : 'Berabere'}</h3><p>${status}</p><button class="boardgame-primary" data-act="ch-new">Yeni oyun →</button>`) : '';
    panel.innerHTML = head('BİLGİSAYARA KARŞI', 'Satranç', 'Sen beyazla oynuyorsun. Taşa dokun, gidebileceği yere dokun.', `<span class="pt-level">${CH_LV[cs.level].n}</span>`) + `
      <div class="ch-wrap">
        <div class="ch-col">
          <div class="ch-status ${checked ? 'warn' : ''}"><span class="ch-dot ${cur.t === 1 ? 'w' : 'b'}"></span><b id="ptChStatus">${status}</b></div>
          <div class="ch-board" id="ptChBoard">${squares}</div>
          ${promo}
        </div>
        <aside class="ch-side">
          <div class="ch-mat">Materyal: <b>${mat > 0 ? '+' : ''}${(mat / 100).toFixed(1)}</b> <small>(pozitif = sen önde)</small></div>
          <div class="ch-log">${moveRows.join('<br>') || '<span>Henüz hamle yok.</span>'}</div>
          <div class="ch-actions">
            <button data-act="undo" ${cs.busy || cs.hist.length < 2 ? 'disabled' : ''}>↶ Geri al</button>
            <button data-act="flip">↻ Çevir</button>
            <button data-act="lvl">Seviye: ${CH_LV[cs.level].n}</button>
            <button class="boardgame-primary" data-act="ch-new">Yeni oyun</button>
          </div>
        </aside>
      </div>${over}`;
  }
  handlers.chess = (act, el) => {
    if (act === 'sq') return chClick(+el.dataset.i);
    if (act === 'promo') return chPromo(el.dataset.p);
    if (act === 'undo') return chUndo();
    if (act === 'flip') { cs.flip = !cs.flip; return chDraw(); }
    if (act === 'lvl') return newChess((cs.level + 1) % CH_LV.length);
    if (act === 'ch-new') return newChess();
  };

  /* ================= OKEY (101-style, 106 tiles, okey wildcards) ================= */
  const OKC = ['Kırmızı', 'Mavi', 'Siyah', 'Sarı'];
  const OKS = ['●', '◆', '▲', '■'];
  const PN = ['Sen', 'Ali', 'Ayşe', 'Can'];
  let ok = null;
  const okWild = (t, N) => t.c < 0 || t.n === N;
  const tileName = t => t.c < 0 ? 'sahte okey' : `${t.n} ${OKC[t.c]}`;
  const sortHand = (h, mode) => h.sort((a, b) => {
    const wa = a.c < 0 || a.n === ok.okN, wb = b.c < 0 || b.n === ok.okN;
    if (wa !== wb) return wa ? 1 : -1;
    if (mode === 'n') return (a.n - b.n) || (a.c - b.c);
    return (a.c - b.c) || (a.n - b.n);
  });
  function okSupport(hand, t, N) {
    let s = okWild(t, N) ? 4 : 0;
    for (const u of hand) {
      if (u === t) continue;
      if (okWild(u, N)) { s += 3; continue; }
      if (t.c < 0) continue;
      if (u.c === t.c) { const d = Math.abs(u.n - t.n); if (d === 1) s += 3; else if (d === 2) s += 1; }
      else if (u.n === t.n) s += 2;
    }
    return s;
  }
  // Win = 14 tiles split into sets (runs of 3+ same colour, or groups of 3-4 same number, different colours) plus one pair.
  function okeyCanWin(tiles, N) {
    const cnt = [0, 1, 2, 3].map(() => Array(14).fill(0));
    let j = 0;
    for (const t of tiles) { if (t.c < 0 || t.n === N) j++; else cnt[t.c][t.n]++; }
    return solveHand(cnt, j, false);
  }
  function solveHand(cnt, j, pair) {
    let c0 = -1, n0 = -1;
    for (let n = 1; n <= 13 && c0 < 0; n++) for (let c = 0; c < 4; c++) if (cnt[c][n]) { c0 = c; n0 = n; break; }
    if (c0 < 0) return pair ? j === 0 : j === 2;
    cnt[c0][n0]--;
    let res = false;
    if (!pair) {
      if (cnt[c0][n0] > 0) { cnt[c0][n0]--; res = solveHand(cnt, j, true); cnt[c0][n0]++; }
      if (!res && j > 0) res = solveHand(cnt, j - 1, true);
    }
    if (!res) {
      // run containing x: may start below x only with jokers (no real tiles lower than x remain)
      for (let a = n0; a >= 1 && n0 - a <= j && !res; a--) {
        const low = n0 - a;
        if (n0 - a + 1 >= 3 && solveHand(cnt, j - low, pair)) { res = true; break; }
        const used = []; let jj = j - low;
        for (let n = n0 + 1; n <= 13; n++) {
          if (cnt[c0][n] > 0) { cnt[c0][n]--; used.push(n); }
          else if (jj > 0) jj--;
          else break;
          if (n - a + 1 >= 3 && solveHand(cnt, jj, pair)) { res = true; break; }
        }
        for (const n of used) cnt[c0][n]++;
      }
    }
    if (!res) {
      const others = [0, 1, 2, 3].filter(c => c !== c0);
      for (let mask = 0; mask < 8 && !res; mask++) {
        const pick = others.filter((_, k) => (mask >> k) & 1);
        if (pick.length < 2) continue;
        const need = pick.filter(c => cnt[c][n0] === 0).length;
        if (need > j) continue;
        const taken = pick.filter(c => cnt[c][n0] > 0);
        taken.forEach(c => cnt[c][n0]--);
        res = solveHand(cnt, j - need, pair);
        taken.forEach(c => cnt[c][n0]++);
      }
    }
    cnt[c0][n0]++;
    return res;
  }
  function okNew() {
    const deck = [];
    for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) for (let k = 0; k < 2; k++) deck.push({ c, n });
    deck.push({ c: -1, n: 0 }, { c: -1, n: 0 });
    shuffle(deck);
    let ind = deck.pop();
    while (ind.c < 0) { deck.unshift(ind); shuffle(deck); ind = deck.pop(); }
    const hands = [[], [], [], []];
    for (let k = 0; k < 15; k++) hands[0].push(deck.pop());
    for (let p = 1; p < 4; p++) for (let k = 0; k < 14; k++) hands[p].push(deck.pop());
    const prev = ok;
    ok = { deck, hands, discard: [deck.pop()], ind, okN: ind.n === 13 ? 1 : ind.n + 1,
      turn: 0, phase: 'discard', sel: -1, sort: 'c', over: null, last: '',
      round: prev ? prev.round + 1 : 1, score: prev ? prev.score : [0, 0, 0, 0],
      msg: 'Sen başlıyorsun: 15 taşın var. Bir taş seçip at.' };
    sortHand(ok.hands[0], 'c');
    okDraw();
  }
  function tileHtml(t, cls = '') {
    const c = t.c < 0 ? 'fake' : 'c' + t.c;
    return `<span class="ok-tile static ${c} ${cls}">${t.c < 0 ? '★' : t.n}<small>${t.c < 0 ? '' : OKS[t.c]}</small></span>`;
  }
  function okxTile(t, opts = {}) {
    const fake = t.c < 0;
    const cls = ['okx-tile', fake ? 'okx-fake' : 'okx-c' + t.c,
      !fake && t.n === ok.okN ? 'okx-wild' : '', opts.sel ? 'okx-sel' : ''].join(' ');
    const inner = `<span>${fake ? '★' : t.n}</span>`;
    return opts.attrs ? `<button class="${cls}" ${opts.attrs}>${inner}</button>` : `<div class="${cls}">${inner}</div>`;
  }
  function okDraw() {
    if (game !== 'okey' || !ok) return;
    title.textContent = 'Okey · El ' + ok.round;
    const mine = ok.turn === 0 && !ok.over;
    const canDraw = mine && ok.phase === 'draw';
    const canTake = canDraw && ok.discard.length > 0;
    const canDisc = mine && ok.phase === 'discard' && ok.sel >= 0;
    const seat = p => {
      const act = ok.turn === p && !ok.over;
      const n = ok.hands[p].length;
      const backs = Array.from({ length: n }, () => '<i></i>').join('');
      return `<div class="okx-seat okx-s${p}${act ? ' active' : ''}">
        <div class="okx-av">${PN[p][0]}</div>
        <div class="okx-who"><b>${PN[p]}</b><small>${ok.score[p]} el · ${n} taş</small></div>
        <div class="okx-backs">${backs}</div>
      </div>`;
    };
    const top = ok.discard.at(-1);
    const center = `
      <div class="okx-center">
        <button class="okx-pile" data-act="draw" ${canDraw ? '' : 'disabled'}>
          <span class="okx-stack"><i></i><i></i><i></i></span>
          <small>Taş çek · ${ok.deck.length}</small>
        </button>
        <div class="okx-disc">
          <small>Atılan</small>
          ${top ? okxTile(top) : '<div class="okx-empty"></div>'}
          <button class="okx-take" data-act="take" ${canTake ? '' : 'disabled'}>Atılanı al</button>
        </div>
        <div class="okx-ind">
          <small>Gösterge</small>
          ${okxTile(ok.ind)}
          <small>Okey: <b>${ok.okN}</b></small>
        </div>
      </div>`;
    const rack = ok.hands[0].map((t, i) => okxTile(t, {
      attrs: `data-act="pick" data-i="${i}"${mine ? '' : ' disabled'}`,
      sel: ok.sel === i
    })).join('');
    const ov = ok.over ? win('', `<h3>${ok.over.winner === 0 ? 'Eli sen bitirdin!' : ok.over.winner < 0 ? 'El berabere' : PN[ok.over.winner] + ' eli bitirdi'}</h3>
      <p>Skor — Sen ${ok.score[0]} · Ali ${ok.score[1]} · Ayşe ${ok.score[2]} · Can ${ok.score[3]}</p>
      <button class="boardgame-primary" data-act="ok-new">Yeni el →</button>`) : '';
    panel.innerHTML = head('KLASİK MASA OYUNU', 'Okey', 'Taş çek, sıraya diz, elini bitir.', `<span class="pt-level">EL <b>${ok.round}</b></span>`) + `
      <div class="okx-table">
        <div class="okx-seat-top">${seat(2)}</div>
        <div class="okx-seat-left">${seat(1)}</div>
        ${center}
        <div class="okx-seat-right">${seat(3)}</div>
        <div class="okx-msg">${ok.msg}</div>
        <div class="okx-you">
          <div class="okx-you-info"><span class="okx-av okx-av-me">S</span><b>Sen</b><small>${ok.score[0]} el · ${ok.hands[0].length} taş</small></div>
          <div class="okx-rack">${rack}</div>
          <div class="okx-btns">
            <button class="okx-btn okx-go" data-act="discard" ${canDisc ? '' : 'disabled'}>Seçili taşı at</button>
            <button class="okx-btn" data-act="sort">Diz: ${ok.sort === 'c' ? 'renk' : 'sayı'}</button>
            <button class="okx-btn" data-act="ok-new">Yeni el</button>
          </div>
        </div>
      </div>${ov}`;
  }
  function okFinish(winner, text) {
    ok.over = { winner };
    if (winner >= 0) ok.score[winner]++;
    ok.msg = text;
    winner === 0 ? sfx.bell() : sfx.bad();
    okDraw();
  }
  function okNextTurn() {
    ok.turn = (ok.turn + 1) % 4;
    ok.phase = 'draw';
    if (ok.turn === 0) { ok.msg = (ok.last ? ok.last + ' ' : '') + 'Sıra sende: taş çek veya atılanı al.'; okDraw(); return; }
    ok.msg = ok.last;
    okDraw();
    const tok = ok, p = ok.turn;
    later(() => { if (game === 'okey' && ok === tok && !ok.over) okCpu(p); }, 700);
  }
  function okCpu(p) {
    const h = ok.hands[p], top = ok.discard.at(-1);
    let how;
    if (top && okSupport(h, top, ok.okN) >= 3) { h.push(ok.discard.pop()); how = 'atılanı aldı'; }
    else if (ok.deck.length) { h.push(ok.deck.pop()); how = 'taş çekti'; }
    else { ok.over = { winner: -1 }; ok.msg = 'Taşlar bitti, el berabere.'; okDraw(); return; }
    sortHand(h, 'c');
    for (let i = 0; i < h.length; i++) {
      const rest = h.filter((_, k) => k !== i);
      if (okeyCanWin(rest, ok.okN)) { ok.hands[p] = rest; return okFinish(p, `${PN[p]} elini bitirdi.`); }
    }
    let bi = 0, bs = Infinity;
    h.forEach((t, i) => {
      const s = (okWild(t, ok.okN) ? 1e6 : okSupport(h, t, ok.okN)) + Math.random() * 0.5;
      if (s < bs) { bs = s; bi = i; }
    });
    const thrown = h.splice(bi, 1)[0];
    ok.discard.push(thrown);
    ok.last = `${PN[p]} ${how}, ${tileName(thrown)} attı.`;
    okNextTurn();
  }
  handlers.okey = (act, el) => {
    if (!ok) return;
    if (act === 'ok-new') return okNew();
    if (ok.over || ok.turn !== 0) return;
    if (act === 'pick') {
      const i = +el.dataset.i;
      ok.sel = ok.sel === i ? -1 : i;
      sfx.tap();
      return okDraw();
    }
    if (act === 'draw' || act === 'take') {
      if (ok.phase !== 'draw') return;
      if (act === 'take') { if (!ok.discard.length) return; ok.hands[0].push(ok.discard.pop()); }
      else {
        if (!ok.deck.length) { ok.over = { winner: -1 }; ok.msg = 'Taş kalmadı, el berabere.'; return okDraw(); }
        ok.hands[0].push(ok.deck.pop());
      }
      sortHand(ok.hands[0], ok.sort);
      ok.phase = 'discard'; ok.sel = -1;
      ok.msg = 'Bir taş seç ve “Seçili taşı at” de.';
      sfx.draw();
      return okDraw();
    }
    if (act === 'discard') {
      if (ok.phase !== 'discard' || ok.sel < 0) return;
      const t = ok.hands[0][ok.sel];
      const rest = ok.hands[0].filter((_, k) => k !== ok.sel);
      ok.hands[0] = rest;
      if (okeyCanWin(rest, ok.okN)) return okFinish(0, 'Elini bitirdin! Tebrikler.');
      ok.discard.push(t);
      ok.sel = -1;
      ok.last = `Sen ${tileName(t)} attın.`;
      sfx.place();
      return okNextTurn();
    }
    if (act === 'sort') {
      ok.sort = ok.sort === 'c' ? 'n' : 'c';
      sortHand(ok.hands[0], ok.sort);
      ok.sel = -1;
      return okDraw();
    }
  };

  /* ---------- open / close ---------- */
  function openGame(id) {
    stopAll();
    game = id;
    shell.classList.remove('hidden');
    document.body.classList.add('game-is-open');
    shell.classList.toggle('pt-okey-rotate', id === 'okey');
    try { if (shell.requestFullscreen && !document.fullscreenElement) shell.requestFullscreen().catch(() => {}); } catch (e) {}
    if (id === 'okey') { try { window.screen.orientation?.lock?.('landscape').catch(() => {}); } catch (e) {} }
    if (id === 'sudoku') suNew(1);
    if (id === 'memory') memNew(1);
    if (id === 'chess') newChess(1);
    if (id === 'okey') okNew();
  }
  function closeGame() {
    stopAll();
    game = null;
    document.body.classList.remove('game-is-open');
    shell.classList.remove('pt-okey-rotate');
    try { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); } catch (e) {}
    try { window.screen.orientation?.unlock?.(); } catch (e) {}
  }

  document.addEventListener('click', e => {
    const card = e.target.closest('.game-card[data-game]');
    if (!card) return;
    const id = card.dataset.game;
    if (!IDS.includes(id)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    openGame(id);
  }, true);
  $('#backBtn')?.addEventListener('click', closeGame);

  // test hooks (harmless): lets the engine be checked from the console
  window.PTBoardgames = { CH, okeyCanWin, countSol, genFull };
})();
