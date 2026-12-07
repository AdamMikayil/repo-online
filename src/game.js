// Логика игры. Вызывается из App.vue после того, как разметка появилась на странице
export function initGame() {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, GROUND = 300;

  /* ---------- Сохранение ---------- */
  const KEY = 'jumper-save-v1';
  const makeDefaults = () => ({ games: 0, best: 0, totalScore: 0, jumps: 0, bushes: 0, birds: 0, ducks: 0, unlocked: {}, quests: [], stars: 0, questsDone: 0, botCount: 3, wins: 0, skin: { mode: 'stick', body: '#222222', head: '#222222', parts: { hair: '#3b2a1a', skin: '#f1c9a0', eyes: '#222222', shirt: '#3b82f6', pants: '#1e3a8a', shoes: '#222222' }, pixels: [] } });
  let stats = makeDefaults();
  try { stats = { ...makeDefaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { }
  if (![0, 1, 3, 5].includes(stats.botCount)) stats.botCount = 3;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(stats)); } catch (e) { } };

  /* ---------- Достижения ---------- */
  // value(s, run) — текущий прогресс, goal — цель
  const ACH = [
    { id: 'first', icon: '👟', name: 'Первый шаг', desc: 'Сыграй первую игру', goal: 1, value: s => s.games },
    { id: 'warm', icon: '🔥', name: 'Разминка', desc: 'Набери 1 000 очков за забег', goal: 1000, value: (s, r) => Math.max(s.best, r) },
    { id: 'sprint', icon: '⚡', name: 'Спринтер', desc: 'Набери 5 000 очков за забег', goal: 5000, value: (s, r) => Math.max(s.best, r) },
    { id: 'runner', icon: '🏃', name: 'Бегун', desc: 'Набери 10 000 очков за забег', goal: 10000, value: (s, r) => Math.max(s.best, r) },
    { id: 'hopper', icon: '🦘', name: 'Кузнечик', desc: 'Прыгни 100 раз за всё время', goal: 100, value: s => s.jumps },
    { id: 'bushes', icon: '🌿', name: 'Покоритель кустов', desc: 'Перепрыгни 100 кустов', goal: 100, value: s => s.bushes },
    { id: 'birds', icon: '🐦', name: 'Неуловимый', desc: 'Увернись от 50 птиц', goal: 50, value: s => s.birds },
    { id: 'ducks', icon: '🙇', name: 'Ниже травы', desc: 'Пригнись под 15 низкими птицами', goal: 15, value: s => s.ducks },
    { id: 'persist', icon: '💪', name: 'Упорный', desc: 'Сыграй 20 игр', goal: 20, value: s => s.games },
    { id: 'marathon', icon: '🏅', name: 'Марафонец', desc: 'Набери 42 195 очков суммарно', goal: 42195, value: (s, r) => s.totalScore + r },
    { id: 'quester', icon: '📜', name: 'Искатель приключений', desc: 'Выполни 5 квестов', goal: 5, value: s => s.questsDone },
    { id: 'qmaster', icon: '👑', name: 'Мастер квестов', desc: 'Выполни 25 квестов', goal: 25, value: s => s.questsDone },
    { id: 'champ', icon: '🏆', name: 'Чемпион', desc: 'Переживи всех ботов в 3 забегах (от 2 ботов)', goal: 3, value: s => s.wins },
  ];

  function checkAch(run = 0) {
    ACH.forEach(a => {
      if (!stats.unlocked[a.id] && a.value(stats, run) >= a.goal) {
        stats.unlocked[a.id] = Date.now();
        save();
        toast(`${a.icon} Достижение: ${a.name}!`);
        beep(880, .15, 'triangle'); setTimeout(() => beep(1175, .2, 'triangle'), 130);
      }
    });
  }

  function renderAch() {
    const done = ACH.filter(a => stats.unlocked[a.id]).length;
    document.getElementById('achCount').textContent = `(${done} / ${ACH.length})`;
    document.getElementById('achList').innerHTML = ACH.map(a => {
      const ok = !!stats.unlocked[a.id];
      const v = Math.min(a.value(stats, 0), a.goal);
      const pct = Math.round(v / a.goal * 100);
      return `<div class="card ${ok ? 'done' : 'locked'}">
    <div class="icon">${a.icon}</div>
    <div style="flex:1"><b>${a.name} ${ok ? '✔' : ''}</b><small>${a.desc}</small>
    ${ok ? '' : `<div class="bar"><i style="width:${pct}%"></i></div><small>${v.toLocaleString('ru')} / ${a.goal.toLocaleString('ru')}</small>`}
    </div></div>`;
    }).join('');
  }

  /* ---------- Уведомления и звук ---------- */
  const toastEl = document.getElementById('toast');
  const toastQ = []; let toastBusy = false;
  function toast(t) { toastQ.push(t); if (!toastBusy) nextToast(); }
  function nextToast() {
    const t = toastQ.shift();
    if (!t) { toastBusy = false; return; }
    toastBusy = true; toastEl.textContent = t; toastEl.classList.add('show');
    setTimeout(() => { toastEl.classList.remove('show'); setTimeout(nextToast, 400); }, 2600);
  }

  let audio = null, muted = false;
  function beep(freq, dur = .1, type = 'square') {
    if (muted || !audio) return;
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(.08, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + dur);
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
  }

  /* ---------- Состояние игры ---------- */
  let state = 'menu'; // menu | play | pause | over
  let player, obstacles, clouds, speed, dist, spawnTimer, time, anim = 0, last, runStats, bots = [];

  /* ---------- Боты ---------- */
  // skill — шанс правильно среагировать на каждое препятствие (чем выше, тем дольше бот живёт)
  const BOT_POOL = [
    { name: 'Рекс', body: '#dc2626', head: '#7f1d1d', acc: 'cap', ac: '#ef4444', skill: .965 },
    { name: 'Мия', body: '#db2777', head: '#9d174d', acc: 'bow', ac: '#f9a8d4', skill: .94 },
    { name: 'Бот-9', body: '#64748b', head: '#334155', acc: 'antenna', ac: '#ef4444', skill: .985 },
    { name: 'Лёва', body: '#ea580c', head: '#9a3412', acc: 'hat', ac: '#1f2937', skill: .90 },
    { name: 'Зиг', body: '#16a34a', head: '#14532d', acc: 'headband', ac: '#facc15', skill: .925 },
    { name: 'Нико', body: '#7c3aed', head: '#4c1d95', acc: 'glasses', ac: '#e5e7eb', skill: .88 },
    { name: 'Снежок', body: '#38bdf8', head: '#0369a1', acc: 'cap', ac: '#ffffff', skill: .95 },
  ];
  function makeBots() {
    const n = stats.botCount || 0;
    const defs = BOT_POOL.slice().sort(() => Math.random() - .5).slice(0, n);
    const slots = [18, 46, 134, 162, 190].sort(() => Math.random() - .5);
    return defs.map((d, i) => ({ ...d, id: i, x: slots[i], bias: (Math.random() - .5) * .08, phase: Math.random() * 6, h: 0, vy: 0, duck: false, alive: true, fall: 0, score: 0 }));
  }

  function reset() {
    player = { x: 90, h: 0, vy: 0, duck: false };
    obstacles = []; speed = 300; dist = 0; spawnTimer = 1; time = 0;
    runStats = { bushes: 0, birds: 0, ducks: 0, jumps: 0 };
    bots = makeBots();
  }
  clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 170 + Math.random() * 60, y: 30 + Math.random() * 90, s: .6 + Math.random() * .8 }));
  reset();

  const score = () => Math.floor(dist / 10);
  const onGround = () => player.h <= 0;

  /* ---------- Квесты ---------- */
  function plural(n, a, b, c) { const m = n % 100, d = n % 10; return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; }

  // mode: 'run' — за один забег, 'total' — копится между играми. Награда = номер цели (от 1 до 5 ⭐)
  const QUEST_POOL = [
    { metric: 'score', mode: 'run', icon: '🎯', goals: [300, 600, 1000, 2000, 3000], text: n => `Набери ${n} очков за один забег` },
    { metric: 'time', mode: 'run', icon: '⏱️', goals: [15, 30, 45, 60, 90], text: n => `Продержись ${n} сек. за один забег` },
    { metric: 'bushes', mode: 'run', icon: '🌿', goals: [3, 6, 10, 15, 20], text: n => `Перепрыгни ${n} ${plural(n, 'куст', 'куста', 'кустов')} за один забег` },
    { metric: 'birds', mode: 'run', icon: '🐦', goals: [3, 6, 10, 15, 20], text: n => `Увернись от ${n} птиц за один забег` },
    { metric: 'ducks', mode: 'run', icon: '🙇', goals: [2, 4, 6, 8, 10], text: n => `Пригнись под ${n} низкими птицами за один забег` },
    { metric: 'jumps', mode: 'run', icon: '🦘', goals: [5, 10, 15, 20, 30], text: n => `Прыгни ${n} раз за один забег` },
    { metric: 'bushes', mode: 'total', icon: '🌳', goals: [20, 40, 80, 150, 300], text: n => `Перепрыгни ${n} кустов суммарно` },
    { metric: 'birds', mode: 'total', icon: '🕊️', goals: [15, 30, 60, 100, 200], text: n => `Увернись от ${n} птиц суммарно` },
    { metric: 'ducks', mode: 'total', icon: '⬇️', goals: [5, 10, 20, 35, 50], text: n => `Пригнись под ${n} низкими птицами суммарно` },
    { metric: 'jumps', mode: 'total', icon: '🏀', goals: [20, 50, 100, 200, 400], text: n => `Прыгни ${n} раз суммарно` },
    { metric: 'games', mode: 'total', icon: '🎮', goals: [2, 3, 5, 8, 12], text: n => `Сыграй ${n} ${plural(n, 'игру', 'игры', 'игр')}` },
  ];

  function getRun(m) { return m === 'score' ? score() : m === 'time' ? Math.floor(time) : (runStats[m] || 0); }

  function newQuest() {
    const used = new Set(stats.quests.map(q => q.p));
    const free = QUEST_POOL.map((_, i) => i).filter(i => !used.has(i));
    const p = free[Math.floor(Math.random() * free.length)];
    const d = QUEST_POOL[p];
    const gi = Math.floor(Math.pow(Math.random(), 1.6) * d.goals.length); // лёгкие цели выпадают чаще
    // квест «за один забег», появившийся посреди забега, считается с текущего момента
    const base = d.mode === 'run' && state === 'play' ? getRun(d.metric) : 0;
    return { p, goal: d.goals[gi], reward: gi + 1, progress: 0, base };
  }

  function fixQuests() {
    if (!Array.isArray(stats.quests)) stats.quests = [];
    stats.quests = stats.quests.filter(q => QUEST_POOL[q.p]);
    while (stats.quests.length < 3) stats.quests.push(newQuest());
    save();
  }

  function resetRunQuests() {
    stats.quests.forEach(q => { if (QUEST_POOL[q.p].mode === 'run') { q.progress = 0; q.base = 0; } });
  }

  function checkQuests() {
    let any = false;
    stats.quests.forEach((q, i) => {
      if (q.progress >= q.goal) {
        any = true; stats.stars += q.reward; stats.questsDone++;
        toast(`📜 Квест выполнен! +${q.reward} ⭐`);
        beep(660, .12, 'triangle'); setTimeout(() => beep(990, .18, 'triangle'), 120);
        stats.quests[i] = newQuest();
      }
    });
    if (any) { save(); checkAch(state === 'play' ? score() : 0); }
  }

  function updateRunQuests() {
    stats.quests.forEach(q => {
      const d = QUEST_POOL[q.p];
      if (d.mode === 'run') q.progress = Math.max(q.progress, getRun(d.metric) - q.base);
    });
    checkQuests();
  }

  function addTotal(metric, n) {
    stats.quests.forEach(q => {
      const d = QUEST_POOL[q.p];
      if (d.mode === 'total' && d.metric === metric) q.progress += n;
    });
    checkQuests();
  }

  function renderQuests() {
    document.getElementById('stars').textContent = stats.stars;
    document.getElementById('questList').innerHTML = stats.quests.map((q, i) => {
      const d = QUEST_POOL[q.p];
      const v = Math.min(q.progress, q.goal), pct = Math.round(v / q.goal * 100);
      return `<div class="card"><div class="icon">${d.icon}</div>
    <div style="flex:1"><b>${d.text(q.goal)}</b>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <small>${v} / ${q.goal} · награда: <span class="stars">+${q.reward} ⭐</span></small></div>
    <button class="small alt" data-i="${i}" ${stats.stars < 1 ? 'disabled' : ''} title="Заменить квест за 1 ⭐">🔄 −1⭐</button></div>`;
    }).join('');
  }

  fixQuests();

  /* ---------- Экраны ---------- */
  const $ = id => document.getElementById(id);
  function show(name) { ['menu', 'ach', 'quests', 'skin', 'over'].forEach(n => $(n).classList.toggle('hidden', n !== name)); }

  function startGame() {
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
    reset(); resetRunQuests(); state = 'play'; show(null);
  }
  function toMenu() { reset(); state = 'menu'; show('menu'); }

  $('btnPlay').onclick = startGame;
  $('btnAgain').onclick = startGame;
  $('btnMenu').onclick = toMenu;
  $('btnAch').onclick = () => { renderAch(); show('ach'); };
  $('btnBack').onclick = () => show('menu');
  $('btnQuests').onclick = () => { renderQuests(); show('quests'); };
  $('btnBack2').onclick = () => show('menu');
  $('questList').onclick = e => {
    const b = e.target.closest('button[data-i]');
    if (!b || stats.stars < 1) return;
    stats.stars--; stats.quests[+b.dataset.i] = newQuest(); save(); renderQuests();
  };
  $('btnReset').onclick = () => {
    if (confirm('Точно удалить рекорд, статистику, квесты и все достижения?')) { const sk = stats.skin, bc = stats.botCount; stats = makeDefaults(); stats.skin = sk; stats.botCount = bc; fixQuests(); toast('Прогресс сброшен (персонаж сохранён)'); }
  };
  const BOT_OPTIONS = [0, 1, 3, 5];
  function botLabel() { return '🤖 Боты: ' + (stats.botCount || 'выкл'); }
  $('btnBots').textContent = botLabel();
  $('btnBots').onclick = () => {
    const i = BOT_OPTIONS.indexOf(stats.botCount);
    stats.botCount = BOT_OPTIONS[(i + 1) % BOT_OPTIONS.length];
    save(); $('btnBots').textContent = botLabel(); reset();
  };
  /* ---------- Персонаж ---------- */
  const GW = 16, GH = 20, CELL = 12;
  // B — одежда, A — рукава, P — штаны, F — обувь, H — волосы, S — кожа, E — глаза
  const TEMPLATE = [
    '................',
    '......HHHH......',
    '.....HHHHHH.....',
    '.....HSSSSH.....',
    '.....SESSES.....',
    '.....SSSSSS.....',
    '......SSSS......',
    '.......SS.......',
    '....BBBBBBBB....',
    '...ABBBBBBBBA...',
    '...ABBBBBBBBA...',
    '...ABBBBBBBBA...',
    '...SBBBBBBBBS...',
    '....PPPPPPPP....',
    '....PPPPPPPP....',
    '....PPP..PPP....',
    '....PPP..PPP....',
    '....PPP..PPP....',
    '....FFF..FFF....',
    '...FFFF..FFFF...',
  ];
  const PRESETS = [
    { name: 'Обычный', icon: '🧍', p: { hair: '#3b2a1a', skin: '#f1c9a0', eyes: '#222222', shirt: '#3b82f6', pants: '#1e3a8a', shoes: '#222222' } },
    { name: 'Ниндзя', icon: '🥷', p: { hair: '#1f2937', skin: '#374151', eyes: '#ffffff', shirt: '#111827', pants: '#1f2937', shoes: '#111827' } },
    { name: 'Робот', icon: '🤖', p: { hair: '#9ca3af', skin: '#cbd5e1', eyes: '#ef4444', shirt: '#64748b', pants: '#475569', shoes: '#1f2937' } },
    { name: 'Супергерой', icon: '🦸', p: { hair: '#facc15', skin: '#f1c9a0', eyes: '#222222', shirt: '#dc2626', pants: '#1d4ed8', shoes: '#7f1d1d' } },
    { name: 'Зомби', icon: '🧟', p: { hair: '#365314', skin: '#84cc16', eyes: '#7f1d1d', shirt: '#78716c', pants: '#44403c', shoes: '#292524' } },
  ];
  const PALETTE = ['#000000', '#ffffff', '#9ca3af', '#4b5563', '#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#f1c9a0', '#8b5a2b', '#3b2a1a'];
  const PART_LABELS = [['hair', 'Волосы'], ['skin', 'Кожа'], ['eyes', 'Глаза'], ['shirt', 'Одежда'], ['pants', 'Штаны'], ['shoes', 'Обувь']];

  let spriteCanvas = null, tool = 'pen', cur = '#3b82f6', painting = false;
  const partInputs = [];
  const ed = $('editor'), ectx = ed.getContext('2d');

  function darken(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.round(c * k).toString(16).padStart(2, '0');
    return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
  }
  function buildFromParts(p) {
    const map = { H: p.hair, S: p.skin, E: p.eyes, B: p.shirt, A: darken(p.shirt, .8), P: p.pants, F: p.shoes };
    return TEMPLATE.join('').split('').map(ch => map[ch] || '');
  }
  function rebuildSprite() {
    const px = stats.skin.pixels;
    if (px.length !== GW * GH) { spriteCanvas = null; return; }
    const c = document.createElement('canvas'); c.width = GW; c.height = GH;
    const g = c.getContext('2d');
    px.forEach((col, i) => { if (col) { g.fillStyle = col; g.fillRect(i % GW, Math.floor(i / GW), 1, 1); } });
    spriteCanvas = c;
  }
  function ensureSkin() {
    const d = makeDefaults().skin;
    stats.skin = { ...d, ...(stats.skin || {}) };
    stats.skin.parts = { ...d.parts, ...(stats.skin.parts || {}) };
    if (!Array.isArray(stats.skin.pixels) || stats.skin.pixels.length !== GW * GH) stats.skin.pixels = [];
    if (stats.skin.mode === 'pixel' && !stats.skin.pixels.length) stats.skin.pixels = buildFromParts(stats.skin.parts);
    rebuildSprite();
  }
  function randColor() {
    const h = Math.random() * 360, s = .7, l = .5, a = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  }

  function renderEditor() {
    const sk = stats.skin;
    ectx.clearRect(0, 0, ed.width, ed.height);
    if (sk.mode === 'pixel') {
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        ectx.fillStyle = (x + y) % 2 ? '#c9d3dd' : '#e6edf3';
        ectx.fillRect(x * CELL, y * CELL, CELL, CELL);
        const c = sk.pixels[y * GW + x];
        if (c) { ectx.fillStyle = c; ectx.fillRect(x * CELL, y * CELL, CELL, CELL); }
      }
    } else {
      ectx.fillStyle = '#e6edf3'; ectx.fillRect(0, 0, ed.width, ed.height);
      ectx.save(); ectx.scale(3.6, 3.6); drawStick(ectx, 12, 64, 0, false, sk.body, sk.head); ectx.restore();
    }
  }
  function syncSkinUI() {
    const sk = stats.skin;
    $('modeStick').classList.toggle('on', sk.mode === 'stick');
    $('modePixel').classList.toggle('on', sk.mode === 'pixel');
    $('panelStick').classList.toggle('hidden', sk.mode !== 'stick');
    $('panelPixel').classList.toggle('hidden', sk.mode !== 'pixel');
    $('cBody').value = sk.body; $('cHead').value = sk.head; $('cCur').value = cur;
    partInputs.forEach(([k, inp]) => inp.value = sk.parts[k]);
    document.querySelectorAll('#toolRow [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
  }
  function setMode(m) {
    const sk = stats.skin; sk.mode = m;
    if (m === 'pixel' && sk.pixels.length !== GW * GH) sk.pixels = buildFromParts(sk.parts);
    rebuildSprite(); save(); syncSkinUI(); renderEditor();
  }
  function applyParts() { stats.skin.pixels = buildFromParts(stats.skin.parts); rebuildSprite(); save(); renderEditor(); }
  function setColor(c) { cur = c; $('cCur').value = c; }

  function floodFill(i) {
    const px = stats.skin.pixels, target = px[i];
    if (target === cur) return;
    const st = [i];
    while (st.length) {
      const j = st.pop();
      if (px[j] !== target) continue;
      px[j] = cur;
      const x = j % GW;
      if (x > 0) st.push(j - 1);
      if (x < GW - 1) st.push(j + 1);
      if (j >= GW) st.push(j - GW);
      if (j < GW * (GH - 1)) st.push(j + GW);
    }
  }
  function cellAt(e) {
    const r = ed.getBoundingClientRect();
    const x = Math.floor((e.clientX - r.left) / r.width * GW), y = Math.floor((e.clientY - r.top) / r.height * GH);
    return (x < 0 || y < 0 || x >= GW || y >= GH) ? -1 : y * GW + x;
  }
  function paint(i) {
    if (i < 0) return;
    const px = stats.skin.pixels;
    if (tool === 'pen') px[i] = cur;
    else if (tool === 'erase') px[i] = '';
    else if (tool === 'fill') floodFill(i);
    else if (tool === 'pick') { if (px[i]) setColor(px[i]); tool = 'pen'; syncSkinUI(); }
    rebuildSprite(); renderEditor();
  }
  ed.addEventListener('pointerdown', e => {
    if (stats.skin.mode !== 'pixel') return;
    ed.setPointerCapture(e.pointerId);
    painting = tool === 'pen' || tool === 'erase';
    paint(cellAt(e));
  });
  ed.addEventListener('pointermove', e => { if (painting) paint(cellAt(e)); });
  const endPaint = () => { painting = false; save(); };
  ed.addEventListener('pointerup', endPaint);
  ed.addEventListener('pointercancel', endPaint);

  // элементы интерфейса
  PALETTE.forEach(c => { const s = document.createElement('i'); s.style.background = c; s.onclick = () => setColor(c); $('palette').appendChild(s); });
  PRESETS.forEach(pr => {
    const b = document.createElement('button'); b.className = 'mini alt'; b.textContent = pr.icon + ' ' + pr.name;
    b.onclick = () => { stats.skin.parts = { ...pr.p }; syncSkinUI(); applyParts(); };
    $('presetRow').appendChild(b);
  });
  PART_LABELS.forEach(([k, name]) => {
    const l = document.createElement('label'), inp = document.createElement('input');
    inp.type = 'color'; l.append(name + ' ', inp);
    inp.oninput = () => { stats.skin.parts[k] = inp.value; save(); };
    partInputs.push([k, inp]); $('partsRow').appendChild(l);
  });
  const bb = document.createElement('button');
  bb.className = 'mini'; bb.textContent = '🔨 Собрать из цветов'; bb.title = 'Заменит текущий рисунок шаблоном с этими цветами';
  bb.onclick = applyParts; $('partsRow').appendChild(bb);

  $('modeStick').onclick = () => setMode('stick');
  $('modePixel').onclick = () => setMode('pixel');
  $('cBody').oninput = e => { stats.skin.body = e.target.value; save(); renderEditor(); };
  $('cHead').oninput = e => { stats.skin.head = e.target.value; save(); renderEditor(); };
  $('btnRandom').onclick = () => { stats.skin.body = randColor(); stats.skin.head = randColor(); save(); syncSkinUI(); renderEditor(); };
  $('cCur').oninput = e => { cur = e.target.value; };
  document.querySelectorAll('#toolRow [data-tool]').forEach(b => b.onclick = () => { tool = b.dataset.tool; syncSkinUI(); });
  $('btnClear').onclick = () => { stats.skin.pixels = new Array(GW * GH).fill(''); rebuildSprite(); save(); renderEditor(); };
  $('btnSkin').onclick = () => { syncSkinUI(); renderEditor(); show('skin'); };
  $('btnBack3').onclick = () => show('menu');
  ensureSkin();

  document.querySelectorAll('button').forEach(b => b.addEventListener('click', () => b.blur()));

  /* ---------- Управление ---------- */
  function jump() {
    if (state === 'over') return startGame();
    if (state !== 'play') return;
    if (onGround()) { player.vy = 640; player.duck = false; stats.jumps++; runStats.jumps++; save(); beep(520, .12); addTotal('jumps', 1); checkAch(score()); }
  }
  addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); if (!e.repeat) { if (state === 'menu') { if (!$('menu').classList.contains('hidden')) startGame(); } else jump(); } }
    if (['ArrowDown', 'KeyS'].includes(e.code)) { e.preventDefault(); if (state === 'play' && onGround()) player.duck = true; }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') state = 'pause'; else if (state === 'pause') state = 'play'; }
    if (e.code === 'KeyM') muted = !muted;
  });
  addEventListener('keyup', e => { if (['ArrowDown', 'KeyS'].includes(e.code)) player.duck = false; });
  cv.addEventListener('pointerdown', e => {
    if (state === 'pause') { state = 'play'; return; }
    // тап по нижней половине — пригнуться, по верхней — прыжок
    const y = (e.clientY - cv.getBoundingClientRect().top) / cv.clientHeight;
    if (y > .75 && state === 'play') { if (onGround()) { player.duck = true; setTimeout(() => player.duck = false, 450); } }
    else jump();
  });
  addEventListener('blur', () => { if (state === 'play') state = 'pause'; });

  /* ---------- Логика ---------- */
  function spawn() {
    const r = Math.random();
    if (r < .5) {
      obstacles.push({ type: 'bush', x: W + 20, y: GROUND - 32, w: 30 + Math.random() * 25, h: 32 });
    } else {
      const high = Math.random() < .4;
      obstacles.push({ type: 'bird', low: !high, x: W + 20, y: GROUND - (high ? 112 : 48), w: 34, h: 18 });
    }
    spawnTimer = (.9 + Math.random()) * (300 / speed) + .45;
  }
  function rectOf(e) {
    const h = e.duck ? 28 : 50;
    return { x: e.x + 5, y: GROUND - e.h - h + 4, w: 20, h: h - 6 };
  }
  const playerRect = () => rectOf(player);
  const hit = (a, b) => a.x < b.x + b.w - 3 && a.x + a.w > b.x + 3 && a.y < b.y + b.h - 2 && a.y + a.h > b.y + 2;

  // бот смотрит на ближайшие препятствия и решает: прыгнуть, пригнуться или (иногда) ошибиться
  function updateBots(dt) {
    bots.forEach(b => {
      if (!b.alive) { b.fall += dt; b.x -= speed * dt; return; }
      if (b.h > 0 || b.vy > 0) {
        b.vy -= 1800 * dt; b.h += b.vy * dt;
        if (b.h <= 0) { b.h = 0; b.vy = 0; }
      }
      let wantJump = false, wantDuck = false;
      for (const o of obstacles) {
        if (o.type === 'bird' && !o.low) continue; // высокие птицы пролетают над стоящим
        const vrel = speed + (o.type === 'bird' ? 80 : 0);
        const tc = (o.x - (b.x + 25)) / vrel;        // через сколько секунд коснётся
        const tEnd = (o.x + o.w - (b.x + 5)) / vrel; // через сколько секунд пройдёт
        if (tEnd < 0 || tc > 1.2) continue;
        o.bm = o.bm || {};
        if (o.bm[b.id] === undefined) o.bm[b.id] = Math.random() > b.skill; // true — бот проглядел препятствие
        if (o.bm[b.id]) continue;
        if (o.type === 'bush') {
          const tj = .355 - (o.w + 20) / (2 * vrel) + b.bias;
          if (tc <= tj && tc > tj - .2) wantJump = true;
        } else if (tc < .3 + b.bias) wantDuck = true;
      }
      if (b.h <= 0) {
        if (wantJump) { b.vy = 640; b.duck = false; } else b.duck = wantDuck;
      }
      if (obstacles.some(o => hit(rectOf(b), o))) { b.alive = false; b.fall = 0; b.score = score(); b.duck = false; b.h = 0; }
    });
  }

  function gameOver() {
    state = 'over';
    const sc = score();
    const record = sc > stats.best;
    stats.games++; stats.totalScore += sc; if (record) stats.best = sc;
    if (bots.length >= 2 && bots.every(b => !b.alive)) stats.wins++;
    updateRunQuests(); addTotal('games', 1);
    save(); checkAch(0);
    beep(180, .35, 'sawtooth');
    let html = `Очки: <b>${sc}</b> · Рекорд: <b>${stats.best}</b>${record ? ' 🎉 новый!' : ''}`;
    if (bots.length) {
      const rows = bots.map(b => ({ name: b.name, alive: b.alive, score: b.score, me: false }));
      rows.push({ name: 'Ты', alive: false, score: sc, me: true });
      rows.sort((a, c) => (c.alive - a.alive) || (c.score - a.score) || (a.me - c.me));
      const place = rows.findIndex(r => r.me) + 1, medal = ['🥇', '🥈', '🥉'];
      html += `<br>Ты занял <b>${place}</b> место из ${rows.length}${place === 1 ? ' 🏆' : ''}`;
      html += '<br><ul class="rank">' + rows.map((r, i) =>
        `<li class="${r.me ? 'me' : ''}">${medal[i] || (i + 1) + '.'} ${r.name} — ${r.alive ? '🏃 ещё бежит' : r.score}</li>`).join('') + '</ul>';
    }
    $('overInfo').innerHTML = html;
    show('over');
  }

  function updateGame(dt) {
    time += dt;
    speed = Math.min(300 + time * 8, 700);
    dist += speed * dt;

    if (player.h > 0 || player.vy > 0) {
      player.vy -= 1800 * dt; player.h += player.vy * dt;
      if (player.h <= 0) { player.h = 0; player.vy = 0; }
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) spawn();
    obstacles.forEach(o => o.x -= (speed + (o.type === 'bird' ? 80 : 0)) * dt);
    obstacles = obstacles.filter(o => o.x + o.w > -10);

    updateBots(dt);
    const pr = playerRect();
    if (obstacles.some(o => hit(pr, o))) return gameOver();

    obstacles.forEach(o => {
      if (!o.passed && o.x + o.w < player.x + 5) {
        o.passed = true;
        if (o.type === 'bush') { stats.bushes++; runStats.bushes++; save(); addTotal('bushes', 1); }
        else {
          stats.birds++; runStats.birds++; save(); addTotal('birds', 1);
          if (o.low && player.duck) { stats.ducks++; runStats.ducks++; save(); addTotal('ducks', 1); }
        }
      }
    });
    updateRunQuests();
    checkAch(score());
  }

  function update(dt) {
    anim += dt;
    if (state === 'play') updateGame(dt);
    else if (state === 'menu' || state === 'over') dist += 120 * dt; // фон слегка движется
    const k = state === 'play' ? speed : 60;
    clouds.forEach(c => { c.x -= k * .15 * c.s * dt; if (c.x < -80) { c.x = W + 40; c.y = 30 + Math.random() * 90; } });
  }

  /* ---------- Отрисовка ---------- */
  function drawPlayer() {
    const x = player.x, base = GROUND - player.h;
    const run = Math.sin(anim * 14) * 8 * (onGround() && state === 'play' || state === 'menu' ? 1 : .3);
    if (stats.skin.mode === 'pixel' && spriteCanvas) {
      ctx.imageSmoothingEnabled = false;
      if (player.duck) ctx.drawImage(spriteCanvas, x - 5, base - 30, 44, 30);
      else ctx.drawImage(spriteCanvas, x - 5, base - 50 - (onGround() ? Math.abs(run) / 4 : 0), 40, 50);
      return;
    }
    drawStick(ctx, x, base, run, player.duck, stats.skin.body, stats.skin.head);
  }

  // человечек из палочек; ctx передаётся параметром, чтобы рисовать и в редакторе
  function drawStick(ctx, x, base, run, duck, body, head) {
    ctx.strokeStyle = body; ctx.fillStyle = head; ctx.lineWidth = 4; ctx.lineCap = 'round';
    const line = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
    if (duck) {
      ctx.beginPath(); ctx.arc(x + 20, base - 20, 8, 0, 7); ctx.fill();
      line(x + 14, base - 14, x + 6, base - 6);
      line(x + 6, base - 6, x + 2 + run, base); line(x + 6, base - 6, x + 12 - run, base);
    } else {
      ctx.beginPath(); ctx.arc(x + 15, base - 42, 8, 0, 7); ctx.fill();
      line(x + 15, base - 34, x + 15, base - 16);
      line(x + 15, base - 16, x + 15 + run, base); line(x + 15, base - 16, x + 15 - run, base);
      line(x + 15, base - 30, x + 15 - run, base - 18); line(x + 15, base - 30, x + 15 + run, base - 18);
    }
  }
  // аксессуары, чтобы боты выглядели по-разному (hx, hy — центр головы)
  function drawAcc(b, hx, hy) {
    ctx.fillStyle = ctx.strokeStyle = b.ac; ctx.lineWidth = 2;
    if (b.acc === 'cap') {
      ctx.beginPath(); ctx.arc(hx, hy - 1, 8.5, Math.PI, 0); ctx.fill(); ctx.fillRect(hx, hy - 3, 12, 3);
    } else if (b.acc === 'hat') {
      ctx.fillRect(hx - 9, hy - 8, 18, 3); ctx.fillRect(hx - 5, hy - 19, 10, 11);
    } else if (b.acc === 'bow') {
      ctx.beginPath();
      ctx.moveTo(hx + 3, hy - 9); ctx.lineTo(hx - 3, hy - 14); ctx.lineTo(hx - 3, hy - 6); ctx.closePath();
      ctx.moveTo(hx + 3, hy - 9); ctx.lineTo(hx + 9, hy - 14); ctx.lineTo(hx + 9, hy - 6); ctx.closePath();
      ctx.fill();
    } else if (b.acc === 'antenna') {
      ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(hx, hy - 8); ctx.lineTo(hx, hy - 16); ctx.stroke();
      ctx.beginPath(); ctx.arc(hx, hy - 17, 3, 0, 7); ctx.fill();
    } else if (b.acc === 'headband') {
      ctx.fillRect(hx - 8, hy - 5, 16, 3);
    } else if (b.acc === 'glasses') {
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hx - 3, hy - 1, 2.8, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(hx + 4, hy - 1, 2.8, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hx - .2, hy - 1); ctx.lineTo(hx + 1.2, hy - 1); ctx.stroke();
    }
  }
  function drawBot(b, idx) {
    const base = GROUND - b.h;
    const run = Math.sin(anim * 14 + b.phase) * 8 * (b.h <= 0 && (state === 'play' || state === 'menu') ? 1 : .3);
    ctx.save();
    if (!b.alive) {
      if (b.x > -80) {
        ctx.globalAlpha = .5;
        ctx.translate(b.x + 15, GROUND); ctx.rotate(Math.min(b.fall * 6, 1.57)); ctx.translate(-(b.x + 15), -GROUND);
        drawStick(ctx, b.x, GROUND, 0, false, b.body, b.head);
      }
      ctx.restore();
      if (b.fall < .9 && b.x > -80) { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💥', b.x + 15, GROUND - 55 - b.fall * 20); }
      return;
    }
    ctx.globalAlpha = .88;
    drawStick(ctx, b.x, base, run, b.duck, b.body, b.head);
    const hx = b.duck ? b.x + 20 : b.x + 15, hy = b.duck ? base - 20 : base - 42;
    drawAcc(b, hx, hy);
    ctx.globalAlpha = 1;
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#1d2a3a';
    ctx.fillText(b.name, b.x + 15, hy - 24 - (idx % 2) * 11);
    ctx.restore();
  }
  function drawBush(o) {
    ctx.fillStyle = '#2e8b3d';
    const n = Math.ceil(o.w / 18);
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(o.x + 10 + i * (o.w - 20) / Math.max(n - 1, 1), o.y + o.h - 12, 14 - (i % 2) * 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#1f6b2b'; ctx.fillRect(o.x, o.y + o.h - 4, o.w, 4);
  }
  function drawBird(o) {
    const flap = Math.sin(anim * 20 + o.x) * 10;
    ctx.fillStyle = '#c0392b';
    ctx.beginPath(); ctx.ellipse(o.x + 17, o.y + 10, 14, 7, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(o.x + 4, o.y + 8, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#f1c40f';
    ctx.beginPath(); ctx.moveTo(o.x - 1, o.y + 8); ctx.lineTo(o.x - 8, o.y + 10); ctx.lineTo(o.x - 1, o.y + 12); ctx.fill();
    ctx.fillStyle = '#922b21';
    ctx.beginPath(); ctx.moveTo(o.x + 12, o.y + 8); ctx.lineTo(o.x + 24, o.y + 8); ctx.lineTo(o.x + 18, o.y - 6 + flap); ctx.fill();
  }
  function drawCloud(c) {
    ctx.fillStyle = '#ffffffcc';
    [[0, 0, 18], [18, -6, 22], [40, 0, 16]].forEach(([dx, dy, r]) => { ctx.beginPath(); ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, 7); ctx.fill(); });
  }

  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, '#9ad4ff'); g.addColorStop(1, '#eaf7ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    clouds.forEach(drawCloud);

    ctx.fillStyle = '#8a6d3b'; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = '#5da845'; ctx.fillRect(0, GROUND, W, 6);
    ctx.fillStyle = '#6e5530';
    for (let i = -1; i < W / 40 + 1; i++) ctx.fillRect(i * 40 - (dist % 40), GROUND + 24, 14, 3);

    obstacles.forEach(o => o.type === 'bush' ? drawBush(o) : drawBird(o));
    bots.forEach(drawBot);
    drawPlayer();

    ctx.fillStyle = '#222'; ctx.font = 'bold 18px monospace'; ctx.textAlign = 'right';
    ctx.fillText('HI ' + String(stats.best).padStart(5, '0') + '   ' + String(score()).padStart(5, '0'), W - 15, 28);
    ctx.textAlign = 'left'; ctx.font = '12px sans-serif'; ctx.fillStyle = '#0006';
    ctx.fillText('Esc — пауза · M — звук ' + (muted ? '(выкл)' : '(вкл)'), 12, 22);

    // активные квесты и звёзды
    ctx.font = '13px sans-serif'; ctx.fillStyle = '#1d2a3a';
    if (state === 'play' || state === 'pause') stats.quests.forEach((q, i) => {
      const d = QUEST_POOL[q.p];
      ctx.fillText(`${d.icon} ${d.text(q.goal)}: ${Math.min(q.progress, q.goal)}/${q.goal}`, 12, 44 + i * 18);
    });
    ctx.textAlign = 'right'; ctx.fillStyle = '#b45309'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText('⭐ ' + stats.stars, W - 15, 50);
    if (bots.length && (state === 'play' || state === 'pause')) {
      ctx.fillStyle = '#334155';
      ctx.fillText('🤖 ' + bots.filter(b => b.alive).length + '/' + bots.length, W - 15, 70);
    }

    if (state === 'pause') {
      ctx.fillStyle = '#0008'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = 'bold 40px sans-serif'; ctx.fillText('Пауза', W / 2, H / 2 - 5);
      ctx.font = '18px sans-serif'; ctx.fillText('Esc или клик — продолжить', W / 2, H / 2 + 28);
    }
  }

  function loop(t) {
    const dt = Math.min((t - (last || t)) / 1000, .05);
    last = t; update(dt); draw(); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
