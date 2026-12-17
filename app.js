'use strict';
/* Жинақ PWA — деректер тек осы құрылғыда (localStorage). Кодта жеке сан жоқ. */

const KEY = 'jinaq-v1';
const MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const MONTHS_DAT = ['қаңтарға', 'ақпанға', 'наурызға', 'сәуірге', 'мамырға', 'маусымға', 'шілдеге', 'тамызға', 'қыркүйекке', 'қазанға', 'қарашаға', 'желтоқсанға'];
const MONTHS_LOC = ['қаңтарда', 'ақпанда', 'наурызда', 'сәуірде', 'мамырда', 'маусымда', 'шілдеде', 'тамызда', 'қыркүйекте', 'қазанда', 'қарашада', 'желтоқсанда'];
const CATS = {
  food:    { name: 'Тамақ',     icon: 'food',  color: '#5B8CFF' },
  taxi:    { name: 'Такси',     icon: 'car',   color: '#8FB2FF' },
  family:  { name: 'Отбасыға',  icon: 'heart', color: '#FF8C99' },
  clothes: { name: 'Киім',      icon: 'shirt', color: '#C7B4FF' },
  study:   { name: 'Оқу',       icon: 'book',  color: '#4ADE9A' },
  shop:    { name: 'Дүкен',     icon: 'bag',   color: '#FFC857' },
  lend:    { name: 'Қарызға бердім', icon: 'gift', color: '#F29C4B' },
  other:   { name: 'Басқа',     icon: 'dots',  color: '#6D7BA6' },
};
const HUES = 4;

function blank() {
  return {
    v: 1,
    name: '',
    goal: { name: 'Мақсат', target: 0, deadline: '' },
    wallets: [{ id: 'w1', name: 'Негізгі жинақ', goal: true, hue: 0 }],
    entries: [],      // {id, walletId, amount(+/-), note, date}
    expenses: [],     // {id, cat, amount, note, date}
    payments: [],     // {id, debtId, amount, date}
    debts: [],        // {id, name, mfo, balance|null, monthly, rate}
    income: [],       // {id, name, amount, unsure}
    fixed: [],        // {id, name, amount}
    limit: { daily: 7000, cats: ['food', 'taxi'] },
    merchants: {},    // Wallet: дүкен аты → санат (үйреніп отырады)
    seen: [],         // Wallet: бұрын жазылған төлемдердің кілті (қайталамау үшін)
  };
}

let lastRaw = null;   // сақтауыштың біз білетін соңғы мәні
let lost = null;      // оқылмай қалған шикі дерек: бар болса, үстіне ештеңе жазылмайды (rescue)
let S = load();
let tab = (location.hash || '#home').slice(1);
if (!['home', 'spend', 'debt', 'plan'].includes(tab)) tab = 'home';

function load() {
  let raw = null; lost = null;
  try {
    lastRaw = raw = localStorage.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : blank();
  } catch (e) { lost = raw; return blank(); }
}
function normalize(d) {
  const b = blank();
  const o = Object.assign(b, d || {});
  o.name = String(o.name ?? '');
  o.goal = Object.assign(blank().goal, o.goal || {});
  o.goal.target = Number(o.goal.target) || 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.goal.deadline)) o.goal.deadline = '';
  o.limit = Object.assign(blank().limit, o.limit || {});
  for (const k of ['wallets', 'entries', 'expenses', 'payments', 'debts', 'income', 'fixed', 'seen']) if (!Array.isArray(o[k])) o[k] = [];
  // Бұзық көшірме қосымшаны құлатпасын: жарамсыз жазба алынады, жетпейтін өріс толтырылады.
  // ⚠️ load() файл басында шақырылады: мұнда төмендегі const-тарды (uid, sum…) қолдануға болмайды.
  const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : today();
  for (const k of ['wallets', 'entries', 'expenses', 'payments', 'debts', 'income', 'fixed']) {
    o[k] = o[k].filter(x => x && typeof x === 'object' && !Array.isArray(x));
    for (const x of o[k]) {
      if (!x.id) x.id = Math.random().toString(36).slice(2, 9);
      if (k === 'debts') { x.balance = x.balance == null ? null : num(x.balance); x.monthly = num(x.monthly); x.rate = num(x.rate); }
      else if (k !== 'wallets') x.amount = num(x.amount);
      if (k === 'entries' || k === 'expenses' || k === 'payments') x.date = day(x.date);
      else x.name = String(x.name ?? '');
    }
  }
  o.seen = o.seen.filter(x => typeof x === 'string');
  if (!Array.isArray(o.limit.cats)) o.limit.cats = blank().limit.cats;
  if (!o.merchants || typeof o.merchants !== 'object') o.merchants = {};
  if (!o.wallets.length) o.wallets = blank().wallets;
  return o;
}
/* Телефон жады толса не браузер сақтауға рұқсат бермесе: соңғы сақталған күйге қайтып, анық айтамыз.
   Қате әдейі жоғары лақтырылады: шақырған жер «Сақталды» деп жалғастырмасын. */
function save() {
  if (lost !== null) return;
  const raw = JSON.stringify(S);
  try { localStorage.setItem(KEY, raw); lastRaw = raw; } catch (e) {
    S = load(); closeSheet(); render();
    toast('Сақталмады: телефон жады толы. Баптаудан көшірме жүктеп ал', 6000);
    throw e;
  }
}
/* Қосымша екі жерде ашық тұрса, екіншісінде жазылғанды аламыз (әйтпесе соңғы сақтаған біріншісін өшіреді) */
function sync() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch (e) { return false; }
  if (raw === lastRaw) return false;
  S = load(); return true;
}

/* ── Көмекшілер ── */
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const fmt = n => nf.format(Math.round(n || 0)) + '\u00a0₸';
const fmtS = n => (n > 0 ? '+' : n < 0 ? '−' : '') + nf.format(Math.abs(Math.round(n || 0))) + '\u00a0₸';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ico = (n, cls = '') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
const sum = (a, f = x => x.amount) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
// «3 500,00 ₸» → 3500: соңындағы тиын алынады. Шегі — 999 999 999 ₸ (одан ұзын сан экранға сыймайды)
const parseAmt = v => Math.min(Number(String(v || '').replace(/[.,]\d{1,2}(?=\D*$)/, '').replace(/[^\d]/g, '')) || 0, 999999999);
function today(shift = 0) { const d = new Date(); d.setDate(d.getDate() + shift); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function dLabel(iso) {
  if (!iso) return '';
  const t = today();
  if (iso === t) return 'бүгін';
  const y = new Date(t); y.setDate(y.getDate() - 1);
  if (iso === y.toISOString().slice(0, 10)) return 'кеше';
  const [Y, M, D] = iso.split('-').map(Number);
  return `${D} ${MONTHS[M - 1]}${Y !== new Date().getFullYear() ? ' ' + Y : ''}`;
}
function monthLabel(y, m) { return `${MONTHS[m]} ${y}`; }
const monthLoc = (y, m) => `${y} ж. ${MONTHS_LOC[m]}`;          // 2027 ж. наурызда
function untilLabel(iso) {                                         // 31 наурызға дейін
  const [Y, M, D] = iso.split('-').map(Number);
  return `${Y !== new Date().getFullYear() ? Y + ' ж. ' : ''}${D} ${MONTHS_DAT[M - 1]} дейін`;
}
function addMonths(n) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return { y: d.getFullYear(), m: d.getMonth() }; }
function monthsUntil(iso) {
  if (!iso) return null;
  const ms = new Date(iso + 'T23:59:59') - new Date();
  return ms / (1000 * 60 * 60 * 24 * 30.44);
}
const daysUntil = iso => iso ? Math.ceil((new Date(iso + 'T23:59:59') - new Date()) / 86400000) : null;
const thisMonth = () => today().slice(0, 7);

/* ── Есептеулер ── */
const walletBal = w => sum(S.entries.filter(e => e.walletId === w.id));
const totalBal = () => sum(S.wallets, walletBal);
const goalSaved = () => sum(S.wallets.filter(w => w.goal), walletBal);
function goalPace() {
  // соңғы 30 күндегі мақсат әмияндарына таза түсім
  const f = today(-30);
  const ids = new Set(S.wallets.filter(w => w.goal).map(w => w.id));
  return sum(S.entries.filter(e => ids.has(e.walletId) && e.date >= f));
}
function monthIn() {
  const m = thisMonth();
  const ids = new Set(S.wallets.filter(w => w.goal).map(w => w.id));
  return sum(S.entries.filter(e => ids.has(e.walletId) && e.date.startsWith(m)));
}

function debtOrder() {
  // МФО бірінші, сосын мөлшерлемесі жоғары, сосын қалдығы аз
  return [...S.debts].sort((a, b) => (b.mfo - a.mfo) || ((b.rate || 0) - (a.rate || 0)) || ((a.balance ?? 1e12) - (b.balance ?? 1e12)));
}
/* Қарыз кестесі: «қар кесегі» — жабылған қарыздың төлемі келесі кезектегіге ауысады */
function debtSchedule(maxMonths = 60) {   // simulate() 60 ай қарайды: қысқа болса, ұзақ несие «жабылды» болып шығады
  const known = debtOrder().filter(d => d.balance != null && d.balance > 0);
  const budget = sum(S.debts.filter(d => d.balance == null || d.balance > 0), d => d.monthly);
  const bal = Object.fromEntries(known.map(d => [d.id, d.balance]));
  const rows = [];
  const finish = {};
  for (let i = 0; i < maxMonths && known.some(d => bal[d.id] > 0); i++) {
    // айлық бюджет тұрақты: жабылған қарыздың төлемі де бассейнде қалады
    let pool = sum(known, d => d.monthly);
    const pay = {};
    for (const d of known) {           // алдымен әрқайсысының міндетті төлемі
      if (bal[d.id] <= 0) continue;
      const r = (d.rate || 0) / 100 / 12;
      bal[d.id] += bal[d.id] * r;
      const p = Math.min(d.monthly, bal[d.id]);
      pay[d.id] = p; bal[d.id] -= p; pool -= p;
    }
    for (const d of known) {           // артығы — кезек бойынша бірінші қарызға
      if (pool <= 0) break;
      if (bal[d.id] <= 0) continue;
      const p = Math.min(pool, bal[d.id]);
      pay[d.id] = (pay[d.id] || 0) + p; bal[d.id] -= p; pool -= p;
    }
    for (const d of known) if (bal[d.id] <= 0.5 && finish[d.id] == null && pay[d.id]) finish[d.id] = i;
    rows.push({ i, pay, bal: { ...bal }, total: sum(Object.values(pay), x => x) });
  }
  return { rows, finish, budget, known };
}
function debtPayInMonth(sched, i) {
  // i-айдағы қарызға кететін ақша (балансы белгісіз қарыздар — айлық төлемімен шексіз)
  const unknown = sum(S.debts.filter(d => d.balance == null), d => d.monthly);
  const r = sched.rows[i];
  return unknown + (r ? r.total : 0);
}

/* Сценарий: ай сайын бос ақша жинаққа түседі деп, мақсатқа қашан жетеді */
function simulate(factor) {
  const sched = debtSchedule();
  const inc = sum(S.income, x => x.unsure ? x.amount * factor : x.amount);
  const fix = sum(S.fixed);
  const need = Math.max(0, S.goal.target - goalSaved());
  const firstFree = inc - fix - debtPayInMonth(sched, 0);
  let cum = 0, reach = null;
  for (let i = 0; i < 60; i++) {
    cum += inc - fix - debtPayInMonth(sched, i);
    if (need > 0 && cum >= need) { reach = i; break; }
  }
  const lastFree = inc - fix - debtPayInMonth(sched, 59);
  return { inc, fix, debt: debtPayInMonth(sched, 0), firstFree, lastFree, reach, need };
}

/* ── Рендер ── */
let shown = null;        // соңғы салынған бөлім
let drawnDay = '';       // қай күнге салынған: түн ауса, «бүгін» қайта есептеледі
const seenTab = {};      // бөлімнің соңғы көрінген мәндері: {num, bars, rows}
function render() {
  if (lost !== null) return rescue();
  try { draw(); } catch (e) { console.error(e); rescue(); }
}
/* Дерек оқылмаса не бет құласа, бос экранның орнына осы шығады. Телефондағы жазбаға тимейді. */
function rescue() {
  drawnDay = today();
  $('#app').innerHTML = `<div class="top"><h1>Жинақ</h1></div>
    <div class="panel" style="margin-top:24px"><h3>Бет ашылмады</h3>
      <div class="sub">Жазбаларың телефонда тұр, өшкен жоқ. Алдымен көшірмесін жүктеп ал, сосын қайта ашып көр.</div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-top:16px">
        <button class="btn" data-act="rescue-save">Көшірме жүктеу</button>
        <button class="btn ghost" data-act="reload">Қайта ашу</button>
        <label class="btn ghost">Көшірмеден қалпына келтіру<input type="file" id="rimp" accept=".json,application/json" hidden></label>
        <button class="btn danger" data-act="reset">Бәрін өшіріп, таза бастау</button>
      </div></div>`;
  $('#rimp').onchange = e => readFile(e.target, importText);
}
/* Жоспарда сан өзгергенде бүкіл бетті ауыстырмаймыз: әйтпесе келесі өріс пен батырмаға басу жоғалады */
function refreshPlan() {
  if (tab !== 'plan' || !$('#app .scen')) return render();
  const t = document.createElement('template'); t.innerHTML = vPlan();
  for (const s of ['.hero', '.total-row', '.scen']) {
    const next = t.content.querySelectorAll(s);
    $('#app').querySelectorAll(s).forEach((el, i) => next[i] && el.replaceWith(next[i]));
  }
  seenTab.plan.num = $('.hero .big .n').textContent;
}
function draw() {
  drawnDay = today();
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const app = $('#app');
  const first = shown === null;
  app.innerHTML = `<div class="view${first || shown === tab ? '' : ' enter'}">${({ home: vHome, spend: vSpend, debt: vDebt, plan: vPlan })[tab]()}</div>`;
  motion(app, first, shown === tab);
  shown = tab;
}

/* ── Қозғалыс ──
   Қосымша ашылғанда: цифр айналады, блоктар кезекпен шығады.
   Дерек өзгергенде: тек өзгерген цифр айналады, жолақ ескі мәннен жылжиды, жаңа жазба жарқ етеді.
   Бөлім ауысқанда: ештеңе күттірмейді (күніне ондаған рет басылады). */
const EASE = 'cubic-bezier(.23,1,.32,1)';
function motion(app, first, same) {
  const num = $('.hero .big .n'), bars = [...app.querySelectorAll('.bar > i')], rows = [...app.querySelectorAll('[data-row]')];
  const old = seenTab[tab];
  const now = { num: num.textContent, bars: bars.map(b => parseFloat(b.style.width) || 0), rows: new Set(rows.map(r => r.dataset.row)) };
  seenTab[tab] = now;
  if (!app.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // ашылу экраны тұрса, қозғалыс ол жабыла бастағанда басталады
  const wait = first ? Math.max(0, (window.bootFade || 0) - Date.now()) : 0;
  if (first) {
    if (wait) setTimeout(() => roll(num), wait); else roll(num);
    [...app.firstElementChild.children].slice(0, 8).forEach((el, k) => el.animate(
      [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 280, delay: wait + 40 * k, easing: EASE, fill: 'backwards' }));
  } else if (same && old && old.num !== now.num) {
    const go = () => { num.textContent = now.num; roll(num, old.num); };
    if (landDelay) { num.textContent = old.num; setTimeout(go, landDelay); } else go();
  }
  const sameBars = old && old.bars.length === now.bars.length;
  bars.forEach((b, k) => {
    const to = now.bars[k], from = old ? (sameBars ? old.bars[k] : to) : 0;
    if (to && from !== to) b.animate([{ transform: `scaleX(${from / to})` }, { transform: 'none' }], { duration: 600, delay: wait + landDelay, fill: 'backwards', easing: EASE });
  });
  if (!old) app.querySelectorAll('.donut [data-seg]').forEach(c => c.animate(
    [{ strokeDasharray: `0 ${c.dataset.seg}` }, { strokeDasharray: c.getAttribute('stroke-dasharray') }], { duration: 600, delay: wait, fill: 'backwards', easing: EASE }));
  if (same && old) rows.filter(r => !old.rows.has(r.dataset.row)).slice(0, 3).forEach(r => r.animate(
    [{ backgroundColor: 'rgba(91,140,255,.35)' }, { backgroundColor: 'rgba(91,140,255,0)' }], { duration: 900, delay: landDelay, easing: 'ease-out' }));
}

/* Сома ұшып барып, өз орнына түседі; түскен сәтте сан өзгереді (landDelay) */
const FLY = 480;
let landDelay = 0;
const calm = () => !document.body.animate || matchMedia('(prefers-reduced-motion: reduce)').matches;
function saveFly(text, ...targets) {
  const r = $('#amt').getBoundingClientRect();
  const x0 = innerWidth / 2, y0 = Math.min(Math.max(r.top + r.height / 2, 80), innerHeight - 80);
  closeSheet();
  landDelay = calm() ? 0 : FLY - 60;
  render();
  landDelay = 0;
  if (calm()) return false;
  // экранда толық көрініп тұрған бірінші нысана; болмаса — басты сан
  const visible = el => { if (!el) return false; const q = el.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight; };
  const to = [...targets, '.hero .big'].map(s => $(s)).find(visible);
  if (!to) return false;
  const q = to.getBoundingClientRect(), dx = q.left + q.width / 2 - x0, dy = q.top + q.height / 2 - y0;
  const out = document.createElement('div');
  out.className = 'fly'; out.setAttribute('role', 'status');
  out.style.left = x0 + 'px'; out.style.top = y0 + 'px';
  out.innerHTML = `<div><span class="num">${text}</span></div>`;
  document.body.append(out);
  const t = { duration: FLY, fill: 'forwards' };
  // көлденеңі мен тігі бөлек жылдамдықпен қозғалады — жол доға болып шығады
  out.animate([{ transform: 'none' }, { transform: `translateX(${dx}px)` }], { ...t, easing: 'cubic-bezier(.3,0,.7,1)' });
  out.firstChild.animate([{ transform: 'none' }, { transform: 'translateY(-26px)', offset: .25, easing: 'cubic-bezier(.5,0,.75,.6)' }, { transform: `translateY(${dy}px)` }], t);
  const fin = out.firstChild.firstChild.animate([{ transform: 'translate(-50%,-50%) scale(.9)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: .15 }, { transform: 'translate(-50%,-50%) scale(.7)', opacity: 1, offset: .9 }, { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }], t);
  fin.onfinish = () => {
    out.remove();
    to.animate([{ transform: 'none' }, { transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
  };
  return true;
}

/* Цифрлар айналады. old берілсе — тек өзгерген цифрлар, ескі мәнінен бастап */
function roll(el, old) {
  const text = el.textContent;
  let k = 0, left = 0;
  el.setAttribute('aria-label', text); el.textContent = '';
  [...text].forEach((ch, i) => {
    const was = old === undefined ? null : old[old.length - (text.length - i)];
    if (!/\d/.test(ch) || was === ch) { el.append(ch); return; }
    const start = /\d/.test(was ?? '') ? Number(was) : 0;
    const steps = old === undefined ? 10 + Number(ch) : (Number(ch) - start + 10) % 10 || 10;
    const box = document.createElement('span'), strip = document.createElement('span');
    box.className = 'od'; box.setAttribute('aria-hidden', 'true');
    for (let s = 0; s <= steps; s++) { const d = document.createElement('i'); d.textContent = (start + s) % 10; strip.append(d); }
    box.append(strip); el.append(box); left++;
    strip.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${steps * 1.2}em)` }],
      { duration: (old === undefined ? 700 : 450) + 60 * k++, easing: EASE, fill: 'forwards' })
      .onfinish = () => { if (!--left) { el.textContent = text; el.removeAttribute('aria-label'); } };
  });
  if (!left) { el.textContent = text; el.removeAttribute('aria-label'); }
}

function topBar(title) {
  const n = S.name.trim();
  return `<div class="top">
    ${title ? `<h1>${title}</h1>` : `<div class="hello">Сәлем${n ? ', <b>' + esc(n) + '</b>' : ''}!</div>`}
    <div class="spacer"></div>
    <button class="icon-btn" data-act="settings" aria-label="Баптау">${ico('settings')}</button>
  </div>`;
}

function hero(label, value, note) {
  return `<div class="hero">
    <div class="label">${label}</div>
    <div class="big num"><span class="n">${value}</span><small>₸</small></div>
    <div class="note num">${note}</div>
  </div>`;
}

function goalPanel() {
  const g = S.goal, saved = goalSaved();
  if (!g.target) {
    return `<div class="panel">
      <div class="goal-top"><div class="gi">${ico('heart')}</div><div class="gt"><b>Мақсат қойылмаған</b><span class="sub">Қанша жинау керек, қай күнге дейін?</span></div></div>
      <button class="btn block" style="margin-top:14px" data-act="goal">${ico('target')} Мақсат қою</button>
    </div>`;
  }
  const pct = Math.min(100, Math.round(saved / g.target * 100));
  const left = Math.max(0, g.target - saved);
  const mLeft = monthsUntil(g.deadline);
  const dLeft = daysUntil(g.deadline);
  const pace = goalPace();
  let hint = '';
  if (left <= 0) hint = `<div class="hint ok">Мақсатқа жеттің! <b>${fmt(saved)}</b> жиналды.</div>`;
  else if (g.deadline && mLeft > 0) {
    const perM = left / Math.max(mLeft, 0.25), perW = left / Math.max(dLeft / 7, 1);
    let paceTxt = '';
    if (pace > 0) {
      const mm = left / pace;
      const at = addMonths(Math.ceil(mm));
      paceTxt = mm <= mLeft
        ? `<br>Соңғы 30 күндегі қарқынмен (${fmt(pace)}/ай) <b>${monthLoc(at.y, at.m)}</b> жетесің, үлгересің.`
        : `<br>Соңғы 30 күндегі қарқын (${fmt(pace)}/ай) жетпейді: <b>${monthLoc(at.y, at.m)}</b> ғана жетесің.`;
    }
    hint = `<div class="hint ${pace && left / pace > mLeft ? 'warn' : ''}">Мерзімге үлгеру үшін айына <b>${fmt(perM)}</b> (аптасына ${fmt(perW)}) салу керек.${paceTxt}</div>`;
  } else if (g.deadline) hint = `<div class="hint bad">Мерзім өтіп кетті. Жаңа мерзім қойып ал.</div>`;
  else hint = `<div class="hint">Мерзім қойсаң, айына қанша салу керегін есептеймін.</div>`;
  return `<div class="panel" data-act="goal" role="button" tabindex="0" aria-label="Мақсатты өзгерту" style="cursor:pointer">
    <div class="goal-top">
      <div class="gi">${ico('heart')}</div>
      <div class="gt"><b>${esc(g.name)}</b><span class="sub">${g.deadline ? untilLabel(g.deadline) + ' · ' + (dLeft > 0 ? dLeft + ' күн қалды' : 'мерзім өтті') : 'мерзімі қойылмаған'}</span></div>
      <div class="pct num">${pct}%</div>
    </div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="row-between num"><span>${fmt(saved)} жиналды</span><span>${fmt(left)} қалды</span></div>
    ${hint}
  </div>`;
}

function feed(limit) {
  const wName = id => (S.wallets.find(w => w.id === id) || {}).name || 'Әмиян';
  const dName = id => (S.debts.find(d => d.id === id) || {}).name || 'Қарыз';
  const all = [
    ...S.entries.map(e => ({ k: 'e', id: e.id, date: e.date, amount: e.amount, title: e.note || (e.amount >= 0 ? 'Салдым' : 'Алдым'), sub: wName(e.walletId), icon: 'wallet' })),
    ...S.expenses.map(e => ({ k: 'x', id: e.id, date: e.date, amount: -e.amount, title: e.note || (CATS[e.cat] || CATS.other).name, sub: (e.src === 'wallet' ? 'Wallet · ' : '') + (CATS[e.cat] || CATS.other).name, icon: (CATS[e.cat] || CATS.other).icon })),
    ...S.payments.map(p => ({ k: 'p', id: p.id, date: p.date, amount: -p.amount, title: dName(p.debtId) + ' — төлем', sub: 'Қарыз', icon: 'card' })),
  ].sort((a, b) => (b.date > a.date) - (b.date < a.date));
  return limit ? all.slice(0, limit) : all;
}
function feedList(items, withDel, byDay, max = Infinity) {
  if (!items.length) return `<div class="empty">Әзірге ештеңе жоқ. Төмендегі батырмалармен бірінші жазбаңды қос.</div>`;
  let day = null;
  const daySum = {};
  if (byDay) for (const x of items) daySum[x.date] = (daySum[x.date] || 0) + x.amount;
  const dayHead = x => {
    if (!byDay || x.date === day) return '';
    day = x.date;
    return `<div class="day"><span>${dLabel(x.date)}</span><span class="num">${fmtS(daySum[x.date])}</span></div>`;
  };
  return `<div class="list">${items.slice(0, max).map(x => `${dayHead(x)}
    <div class="item" data-row="${x.k + x.id}">
      <div class="ii">${ico(x.icon)}</div>
      <div class="it"><b>${esc(x.title)}</b><span>${esc(x.sub)}${byDay ? '' : ' · ' + dLabel(x.date)}</span></div>
      <div class="ia num ${x.k === 'e' && x.amount >= 0 ? 'pos' : 'neg'}">${fmtS(x.amount)}</div>
      ${withDel ? `<button class="del" data-act="del" data-k="${x.k}" data-id="${x.id}" aria-label="Өшіру">${ico('trash')}</button>` : ''}
    </div>`).join('')}</div>${items.length > max ? `<button class="btn ghost block" style="margin-top:12px" data-act="more">Тағы көрсету (${items.length - max})</button>` : ''}`;
}

function vHome() {
  const total = totalBal(), mi = monthIn();
  const cards = S.wallets.map(w => {
    const b = walletBal(w);
    const n = S.entries.filter(e => e.walletId === w.id).length;
    return `<button class="wcard h${(w.hue || 0) % HUES}" data-act="wallet" data-id="${w.id}">
      ${w.goal ? '<span class="tag">Мақсатқа</span>' : ''}
      <span class="w-name">${esc(w.name)}</span>
      <span class="w-bal num"${fmt(b).length > 11 ? ` style="font-size:${fmt(b).length > 14 ? 14 : 17}px"` : ''}>${fmt(b)}</span>
      <span class="w-foot">${n} жазба</span>
    </button>`;
  }).join('');
  return `${topBar()}
  ${hero('Жалпы жинақ', nf.format(Math.round(total)), mi ? `осы айда ${fmtS(mi)}` : 'осы айда салынған ақша жоқ')}

  <div class="sec-head"><h2>Әмияндар</h2><button class="link" data-act="wallet-new">Қосу ${ico('plus')}</button></div>
  <div class="cards">${cards}
    <button class="wcard add" data-act="wallet-new">${ico('plus')}Жаңа әмиян</button>
  </div>

  <div class="panel">
    <div class="qa">
      <button data-act="in"><span class="ic">${ico('plus')}</span>Салдым</button>
      <button data-act="out"><span class="ic">${ico('minus')}</span>Алдым</button>
      <button data-act="spend"><span class="ic">${ico('bag')}</span>Шығын</button>
      <button data-act="pay"><span class="ic">${ico('card')}</span>Төледім</button>
    </div>
  </div>

  ${goalPanel()}

  <div class="sec-head"><h2>Соңғы операциялар</h2><button class="link" data-act="all">Барлығы</button></div>
  <div class="panel" style="margin-top:0;padding-top:8px;padding-bottom:8px">${feedList(feed(6), false)}</div>`;
}

function donut(parts) {
  const total = sum(parts, p => p.v);
  if (!total) return `<div class="donut">${''}</div>`;
  const R = 52, C = 2 * Math.PI * R;
  let off = 0;
  const segs = parts.map(p => {
    const len = p.v / total * C;
    const s = `<circle data-seg="${C}" r="${R}" cx="66" cy="66" stroke="${p.color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 66 66)"/>`;
    off += len; return s;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 132 132" role="img" aria-label="Санаттар бойынша шығын">
    <circle r="${R}" cx="66" cy="66" stroke="rgba(255,255,255,.06)" stroke-width="18"/>${segs}
    <text x="66" y="62" text-anchor="middle" fill="#AEB6D0" font-size="12" font-weight="700" stroke="none">осы ай</text>
    <text x="66" y="80" text-anchor="middle" fill="#fff" font-size="15" font-weight="800" stroke="none">${nf.format(Math.round(total / 1000))}к</text>
  </svg></div>`;
}

function vSpend() {
  const t = today(), m = thisMonth();
  const todayLim = sum(S.expenses.filter(e => e.date === t && S.limit.cats.includes(e.cat)));
  const lim = S.limit.daily || 0;
  const pct = lim ? Math.min(100, Math.round(todayLim / lim * 100)) : 0;
  const cls = !lim ? '' : todayLim > lim ? 'red' : pct >= 80 ? 'amber' : 'green';
  const month = S.expenses.filter(e => e.date.startsWith(m));
  const byCat = Object.keys(CATS).map(k => ({ k, v: sum(month.filter(e => e.cat === k)), color: CATS[k].color, name: CATS[k].name })).filter(p => p.v > 0).sort((a, b) => b.v - a.v);
  const mTotal = sum(month);
  const limCats = S.limit.cats.map(c => (CATS[c] || {}).name).filter(Boolean).join(' + ').toLowerCase();
  // соңғы 7 күннің орташасы (лимит санаттары)
  const w7 = today(-6);
  const avg7 = sum(S.expenses.filter(e => e.date >= w7 && S.limit.cats.includes(e.cat))) / 7;
  const all = feed().filter(x => x.k === 'x');
  // соңғы 30 шығын; соңғы күн жартылай кесілмесін (әйтпесе күн сомасы қате шығады)
  const items = all.filter((x, i) => i < 30 || x.date === all[29].date);
  return `${topBar('Шығын')}
  ${hero('Осы айдағы шығын', nf.format(Math.round(mTotal)), `${limCats || 'лимит'}: 7 күндегі орташа ${fmt(avg7)}/күн`)}

  <div class="panel">
    <div class="row-between" style="color:var(--text)"><b>Бүгінгі лимит: ${esc(limCats)}</b><b class="num">${fmt(todayLim)} / ${fmt(lim)}</b></div>
    <div class="bar ${cls}"><i style="width:${pct}%"></i></div>
    <div class="sub">${!lim ? 'Лимит қойылмаған (Баптау).' : todayLim > lim ? `Лимиттен <b style="color:#FFB3BC">${fmt(todayLim - lim)}</b> асып кетті.` : `Бүгін тағы <b style="color:#fff">${fmt(lim - todayLim)}</b> жұмсауға болады.`}</div>
    <div class="actions" style="display:flex;gap:10px;margin-top:14px">
      <button class="btn" style="flex:1" data-act="spend">${ico('plus')} Шығын жазу</button>
      <button class="btn ghost" style="flex:1" data-act="wallet-help">${ico('wallet')} Wallet</button>
    </div>
  </div>

  <div class="panel">
    <h3>Санаттар · ${MONTHS[new Date().getMonth()]}</h3>
    ${byCat.length ? `<div class="donut-wrap">${donut(byCat)}
      <div class="legend">${byCat.map(p => `<div><i style="background:${p.color}"></i><span>${esc(p.name)}</span><b class="num">${Math.round(p.v / mTotal * 100)}%</b></div>`).join('')}</div>
    </div>` : '<div class="empty">Осы айда шығын жазылмаған.</div>'}
  </div>

  <div class="sec-head"><h2>Шығындар</h2>${items.length < all.length ? `<button class="link" data-act="all">Барлығы</button>` : ''}</div>
  <div class="panel" style="margin-top:0;padding-top:8px;padding-bottom:8px">${feedList(items, true, true)}</div>`;
}

function vDebt() {
  const sch = debtSchedule();
  const order = debtOrder();
  const totalKnown = sum(S.debts.filter(d => d.balance != null), d => d.balance);
  const monthly = sum(S.debts.filter(d => d.balance == null || d.balance > 0), d => d.monthly);
  const unknownN = S.debts.filter(d => d.balance == null).length;
  const allUnknown = unknownN > 0 && unknownN === S.debts.length;
  const lastI = Math.max(-1, ...Object.values(sch.finish));
  const free = lastI >= 0 && !unknownN ? addMonths(lastI) : null;
  const cards = order.map((d, idx) => {
    const paid = sum(S.payments.filter(p => p.debtId === d.id));
    const fi = sch.finish[d.id];
    const at = fi != null ? addMonths(fi) : null;
    const base = (d.balance || 0) + paid;
    const pct = d.balance != null && base ? Math.round(paid / base * 100) : 0;
    const closed = d.balance != null && d.balance <= 0;
    return `<div class="panel debt ${d.mfo ? 'mfo' : ''}" data-debt="${d.id}">
      <div class="dh">
        <div class="ii">${ico('card')}</div>
        <div class="dt"><b>${esc(d.name)}${idx === 0 && !closed ? '<span class="prio">бірінші жап</span>' : ''}</b>
          <span class="sub">${closed ? 'Жабылды' : (d.mfo ? 'МФО' : 'Банк несиесі') + (d.balance == null ? `, айына ${fmt(d.monthly)}` : '')}</span></div>
        <button class="icon-btn" style="background:rgba(255,255,255,.06);border-color:var(--line)" data-act="debt-edit" data-id="${d.id}" aria-label="Өзгерту">${ico('pencil')}</button>
      </div>
      ${d.balance == null ? '' : `<div class="bar thin green"><i style="width:${pct}%"></i></div>
      <div class="grid3 num">
        <div><span>Қалдық</span><b>${fmt(d.balance)}</b></div>
        <div><span>Айына</span><b>${fmt(d.monthly)}</b></div>
        <div><span>Жабылады</span><b>${closed ? '✓' : at ? MONTHS[at.m].slice(0, 3) + ' ' + String(at.y).slice(2) : '5+ жыл'}</b></div>
      </div>`}
      ${closed ? '' : `<div class="btns">${d.balance == null ? `<button class="btn sm" data-act="debt-edit" data-id="${d.id}">Қалдығын жазу</button>` : ''}<button class="btn sm ${d.balance == null ? 'ghost' : ''}" data-act="pay" data-id="${d.id}">Төледім</button></div>`}
    </div>`;
  }).join('');

  const known = sch.known;
  const table = known.length && sch.rows.length ? `<div class="panel">
    <h3>Өтеу кестесі</h3>
    <div class="sub" style="margin-bottom:10px">Бір қарыз жабылса, оның төлемі келесісіне қосылады.</div>
    <div class="scroll-x"><table class="sched num">
      <thead><tr><th>Ай</th>${known.map(d => `<th>${esc(d.name)}</th>`).join('')}</tr></thead>
      <tbody>${sch.rows.slice(0, 18).map(r => { const a = addMonths(r.i); return `<tr><td>${MONTHS[a.m].slice(0, 3)} ${String(a.y).slice(2)}</td>${known.map(d => {
        const p = r.pay[d.id]; const done = sch.finish[d.id] === r.i;
        return `<td class="${done ? 'done' : ''}">${p ? nf.format(Math.round(p)) + (done ? ' ✓' : '') : '—'}</td>`;
      }).join('')}</tr>`; }).join('')}</tbody>
    </table></div>
  </div>` : '';

  return `${topBar('Қарыз')}
  ${allUnknown
    ? hero('Қарызға айына', nf.format(monthly), `${unknownN} қарыздың қалдығы жазылмаған, сондықтан жалпы сома шықпайды`)
    : hero('Жалпы қарыз', nf.format(Math.round(totalKnown)), `айына ${fmt(monthly)}${free ? ', соңғы төлем ' + monthLoc(free.y, free.m) : ''}${unknownN ? `<br>${unknownN} қарыздың қалдығы жазылмаған, сомаға кірмеді` : ''}`)}
  <div class="sec-head"><h2>Қарыздар</h2><button class="link" data-act="debt-new">Қосу ${ico('plus')}</button></div>
  ${cards || `<div class="panel"><div class="empty">Қарыз жазылмаған. «Қосу» батырмасын бас.</div></div>`}
  ${table}`;
}

function vPlan() {
  const rows = (list, kind) => list.map(x => `<div class="field-row ${kind}">
      <input class="name" type="text" value="${esc(x.name)}" data-edit="${kind}" data-id="${x.id}" data-f="name" aria-label="Атауы">
      ${kind === 'income' ? `<button class="toggle-mini ${x.unsure ? 'on' : ''}" data-act="unsure" data-id="${x.id}" title="Ай сайын түсетіні белгісіз">${x.unsure ? 'тұрақсыз' : 'тұрақты'}</button>` : ''}
      <input class="amt num" type="text" inputmode="numeric" value="${nf.format(x.amount || 0)}" data-edit="${kind}" data-id="${x.id}" data-f="amount" aria-label="Сома">
      <button class="del" data-act="row-del" data-kind="${kind}" data-id="${x.id}" aria-label="Өшіру" style="background:none;border:0;color:var(--faint);width:44px;height:44px;margin-right:-10px;flex:none;cursor:pointer">${ico('x')}</button>
    </div>`).join('');
  const debtM = sum(S.debts.filter(d => d.balance == null || d.balance > 0), d => d.monthly);
  const planFree = sum(S.income) - sum(S.fixed) - debtM;
  const scen = [
    { name: 'Бәрі түседі', f: 1 },
    { name: 'Тұрақсыздың жартысы түседі', f: 0.5 },
    { name: 'Тұрақсыз табыс түспейді', f: 0 },
  ].map(s => {
    const r = simulate(s.f);
    const g = S.goal;
    const mLeft = monthsUntil(g.deadline);
    let badge = '', txt = '';
    if (!g.target) { badge = '<span class="badge warn">мақсат жоқ</span>'; txt = '—'; }
    else if (r.need <= 0) { badge = '<span class="badge ok">жетті</span>'; txt = 'жиналды'; }
    else if (r.reach == null) { badge = '<span class="badge bad">жетпейді</span>'; txt = '5 жылда да жетпейді'; }
    else {
      const at = addMonths(r.reach);
      txt = monthLabel(at.y, at.m);
      badge = !g.deadline ? '<span class="badge ok">' + MONTHS[at.m] + '</span>'
        : r.reach + 1 <= Math.ceil(mLeft) ? '<span class="badge ok">үлгереді</span>'
        : `<span class="badge warn">${r.reach + 1 - Math.ceil(mLeft)} ай кешігеді</span>`;
    }
    return `<div class="sc"><div class="sct"><span>${s.name}</span>${badge}</div>
      <dl class="num">
        <dt>Табыс</dt><dd>${fmt(r.inc)}</dd>
        <dt>Шығын мен қарыз</dt><dd>${fmtS(-(r.fix + r.debt))}</dd>
        <dt>Жинаққа қалады</dt><dd style="color:${r.firstFree >= 0 ? 'var(--green)' : '#FFB3BC'}">${fmtS(r.firstFree)}</dd>
        ${Math.round(r.lastFree) !== Math.round(r.firstFree) ? `<dt>Қарыз жабылған соң</dt><dd style="color:${r.lastFree >= 0 ? 'var(--green)' : '#FFB3BC'}">${fmtS(r.lastFree)}</dd>` : ''}
        <dt>${esc(S.goal.name || 'Мақсат')}</dt><dd>${txt}</dd>
      </dl></div>`;
  }).join('');

  return `${topBar('Жоспар')}
  ${hero('Айына қалатын ақша', fmtS(planFree).replace('\u00a0₸', ''), S.income.some(x => x.unsure) ? 'тұрақсыз табыс толық түссе' : 'табыстан шығын мен қарызды шегергенде')}

  <div class="panel">
    <h3>Табыс, айына</h3>
    <div class="sub" style="margin-bottom:6px">Ай сайын түсе бермейтін табысты «тұрақсыз» деп белгіле.</div>
    ${rows(S.income, 'income') || '<div class="empty">Табыс жазылмаған.</div>'}
    <button class="link" data-act="row-add" data-kind="income">${ico('plus')} Табыс қосу</button>
    <div class="total-row num"><span>Барлығы</span><span>${fmt(sum(S.income))}</span></div>
  </div>

  <div class="panel">
    <h3>Міндетті шығын, айына</h3>
    <div class="sub" style="margin-bottom:6px">Қарыз төлемі (${fmt(debtM)}) «Қарыз» бөлімінен өзі қосылады.</div>
    ${rows(S.fixed, 'fixed') || '<div class="empty">Шығын жазылмаған.</div>'}
    <button class="link" data-act="row-add" data-kind="fixed">${ico('plus')} Шығын қосу</button>
    <div class="total-row num"><span>Барлығы</span><span>${fmt(sum(S.fixed))}</span></div>
  </div>

  <div class="sec-head"><h2>Мақсатқа қашан жетесің</h2></div>
  <div class="scen">${scen}</div>
  <div class="hint" style="margin-top:14px">Бұл болжам: қалған ақшаның бәрін мақсатқа саласың деп есептелді. Қазір жиналғаны: <b>${fmt(goalSaved())}</b>.</div>`;
}

/* ── Төменгі парақ ── */
let sheetOnSave = null;
let sheetHist = null, histMax = 200;   // парақтағы тізім: өшіргенде қайта салынады, мыңдаған жазба бөліп көрсетіледі
function drawHist() { const h = $('#hist'); if (h && sheetHist) h.innerHTML = sheetHist(); }
let sheetOpen = false, closeT, backing = false;   // backing: history.back() жіберілді, popstate әлі келген жоқ
function openSheet(html, onSave) {
  const sh = $('#sheet'), bd = $('#backdrop');
  clearTimeout(closeT); sheetOpen = true;          // жабылып жатқан парақтың таймері жаңасын өшірмесін
  sh.innerHTML = `<div class="grab"></div>${html}`;
  sheetOnSave = onSave || null; sheetHist = null; histMax = 200;
  if (!backing && !history.state?.sheet) history.pushState({ sheet: 1 }, '');   // «Артқа» парақты жабады, қосымшадан шығармайды
  sh.hidden = false; bd.hidden = false;
  requestAnimationFrame(() => { sh.classList.add('show'); bd.classList.add('show'); });
  const f = sh.querySelector('[autofocus]');
  if (f) setTimeout(() => { if (!sh.contains(document.activeElement)) f.focus(); }, 250);
}
function closeSheet(keepState) {
  const sh = $('#sheet'), bd = $('#backdrop');
  sheetOpen = false;
  sh.classList.remove('show'); bd.classList.remove('show');
  clearTimeout(closeT); closeT = setTimeout(() => { sh.hidden = true; bd.hidden = true; sh.innerHTML = ''; }, 200);
  sheetOnSave = null;
  if (keepState !== true && !backing && history.state?.sheet) { backing = true; history.back(); }
}
function head(t) { return `<div class="sh-head"><h3>${t}</h3><button class="icon-btn" style="background:rgba(255,255,255,.06);border-color:var(--line)" data-act="close" aria-label="Жабу">${ico('x')}</button></div>`; }
function amountField(v = '') { return `<input class="amount-input num" id="amt" type="text" inputmode="numeric" placeholder="0" value="${v ? nf.format(v) : ''}" autofocus autocomplete="off"><div class="amount-cur">теңге</div>`; }
function actions(saveTxt = 'Сақтау', extra = '') { return `<div class="actions">${extra}<button class="btn" data-act="save">${ico('check')} ${saveTxt}</button></div>`; }
function fieldErr(sel, text) {
  const el = $(sel), after = el.nextElementSibling?.classList.contains('amount-cur') ? el.nextElementSibling : el;
  if (!after.nextElementSibling?.classList.contains('field-err')) after.insertAdjacentHTML('afterend', `<div class="field-err" role="alert">${text}</div>`);
  el.focus();
  el.addEventListener('input', () => $('.field-err')?.remove(), { once: true });
}
let toastT;
function toast(t, ms = 1800) {
  const el = $('#toast'); clearTimeout(toastT); el.textContent = t; el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  toastT = setTimeout(() => { el.classList.remove('show'); toastT = setTimeout(() => el.hidden = true, 220); }, ms);
}
/* Таңдау бірден тазаланады: әйтпесе сол файлды екінші рет таңдағанда браузер үндемейді */
function readFile(input, fn) {
  const f = input.files[0]; if (!f) return;
  const text = f.text(); input.value = '';
  text.then(fn, () => toast('Файл оқылмады. Қайта таңдап көр', 4000));
}

function sheetEntry(sign = 1, walletId) {
  let sg = sign, wid = walletId || (S.wallets.find(w => w.goal) || S.wallets[0]).id;
  const draw = () => `${head('Әмиян')}
    <div class="seg" id="seg"><button data-s="1" class="${sg > 0 ? 'on' : ''}">+ Салдым</button><button data-s="-1" class="${sg < 0 ? 'on minus' : ''}">− Алдым</button></div>
    ${amountField()}
    <label>Қай әмиянға</label>
    <div class="pick" id="wpick">${S.wallets.map(w => `<button data-w="${w.id}" class="${w.id === wid ? 'on' : ''}">${ico('wallet')}${esc(w.name)}</button>`).join('')}</div>
    <label for="note">Түсініктеме (міндетті емес)</label><input type="text" id="note" placeholder="мыс. жалақыдан">
    <label for="dt">Күні</label><input type="date" id="dt" value="${today()}">
    ${actions()}`;
  openSheet(draw(), () => {
    const a = parseAmt($('#amt').value);
    if (!a) return fieldErr('#amt', 'Соманы жаз');
    S.entries.push({ id: uid(), walletId: wid, amount: a * sg, note: $('#note').value.trim(), date: $('#dt').value || today() });
    save(); if (!saveFly(fmtS(a * sg), `[data-act="wallet"][data-id="${wid}"]`)) toast(sg > 0 ? `+${fmt(a)} салынды` : `−${fmt(a)} алынды`);
  });
  $('#seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; sg = Number(b.dataset.s); [...$('#seg').children].forEach(x => { x.classList.toggle('on', x === b); x.classList.toggle('minus', x === b && sg < 0); }); };
  $('#wpick').onclick = e => { const b = e.target.closest('button'); if (!b) return; wid = b.dataset.w; [...$('#wpick').children].forEach(x => x.classList.toggle('on', x === b)); };
}

function sheetSpend() {
  let cat = 'food';
  openSheet(`${head('Шығын')}
    ${amountField()}
    <label>Санат</label>
    <div class="pick" id="cpick">${Object.entries(CATS).map(([k, c]) => `<button data-c="${k}" class="${k === cat ? 'on' : ''}">${ico(c.icon)}${c.name}</button>`).join('')}</div>
    <label for="note">Түсініктеме (міндетті емес)</label><input type="text" id="note" placeholder="мыс. түскі ас">
    <label for="dt">Күні</label><input type="date" id="dt" value="${today()}">
    ${actions()}`, () => {
    const a = parseAmt($('#amt').value);
    if (!a) return fieldErr('#amt', 'Соманы жаз');
    S.expenses.push({ id: uid(), cat, amount: a, note: $('#note').value.trim(), date: $('#dt').value || today() });
    save(); const flew = saveFly(fmtS(-a), tab === 'spend' ? '.hero .big' : '.tab[data-tab="spend"]');
    const t = today();
    const used = sum(S.expenses.filter(e => e.date === t && S.limit.cats.includes(e.cat)));
    if (S.limit.cats.includes(cat) && S.limit.daily && used > S.limit.daily) toast(`Лимиттен ${fmt(used - S.limit.daily)} асты`);
    else if (!flew) toast(`−${fmt(a)} жазылды`);
  });
  $('#cpick').onclick = e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; [...$('#cpick').children].forEach(x => x.classList.toggle('on', x === b)); };
}

function sheetWallet(id) {
  const w = S.wallets.find(x => x.id === id);
  const isNew = !w;
  const cur = w || { id: uid(), name: '', goal: false, hue: S.wallets.length % HUES };
  const list = () => {
    const items = S.entries.filter(e => e.walletId === id).sort((a, b) => b.date.localeCompare(a.date))
      .map(e => ({ k: 'e', id: e.id, date: e.date, amount: e.amount, title: e.note || (e.amount >= 0 ? 'Салдым' : 'Алдым'), sub: cur.name, icon: 'wallet' }));
    return `<label>Тарих · ${fmt(walletBal(cur))}</label>${feedList(items, true, false, histMax)}`;
  };
  const hist = isNew ? '' : `<div class="actions" style="margin-top:4px"><button class="btn sm" data-act="in" data-w="${id}">${ico('plus')} Салдым</button><button class="btn sm ghost" data-act="out" data-w="${id}">${ico('minus')} Алдым</button></div>
      <div id="hist">${list()}</div>`;
  openSheet(`${head(isNew ? 'Жаңа әмиян' : esc(cur.name))}
    ${hist}
    <label for="wn">Атауы</label><input type="text" id="wn" value="${esc(cur.name)}" placeholder="мыс. Үйге жинақ" ${isNew ? 'autofocus' : ''}>
    <label class="switch">Мақсатқа есептелсін<input type="checkbox" id="wg" ${cur.goal ? 'checked' : ''}></label>
    ${actions('Сақтау', isNew || S.wallets.length < 2 ? '' : `<button class="btn danger" data-act="wallet-del" data-id="${id}">${ico('trash')}</button>`)}`, () => {
    const n = $('#wn').value.trim();
    if (!n) return fieldErr('#wn', 'Атын жаз');
    const to = S.wallets.find(x => x.id === cur.id) || cur;   // парақ ашық тұрғанда S жаңаруы мүмкін (sync)
    to.name = n; to.goal = $('#wg').checked;
    if (!S.wallets.includes(to)) S.wallets.push(to);
    save(); closeSheet(); render(); toast('Сақталды');
  });
  if (!isNew) sheetHist = list;
}

function sheetGoal() {
  const g = S.goal;
  openSheet(`${head('Мақсат')}
    <label for="gn">Атауы</label><input type="text" id="gn" value="${esc(g.name)}" placeholder="мыс. Көлік алу">
    <label for="amt">Қанша керек</label>${amountField(g.target)}
    <label for="gd">Қай күнге дейін</label><input type="date" id="gd" value="${esc(g.deadline)}">
    <div class="sub small" style="margin-top:10px">Жиналған сома «Мақсатқа» белгісі бар әмияндардан өзі есептеледі.</div>
    ${actions()}`, () => {
    S.goal = { ...S.goal, name: $('#gn').value.trim() || 'Мақсат', target: parseAmt($('#amt').value), deadline: $('#gd').value };
    save(); closeSheet(); render(); toast('Мақсат сақталды');
  });
}

function sheetDebt(id) {
  const d = S.debts.find(x => x.id === id);
  const isNew = !d;
  const cur = d || { id: uid(), name: '', mfo: false, balance: null, monthly: 0, rate: 0 };
  openSheet(`${head(isNew ? 'Жаңа қарыз' : 'Қарызды өзгерту')}
    <label for="dn">Атауы</label><input type="text" id="dn" value="${esc(cur.name)}" placeholder="мыс. Kaspi несие" ${isNew ? 'autofocus' : ''}>
    <label class="switch">Бұл МФО (микроқаржы)<input type="checkbox" id="dm" ${cur.mfo ? 'checked' : ''}></label>
    <label for="db">Қазіргі қалдық, ₸ (білмесең бос қалдыр)</label><input type="text" inputmode="numeric" id="db" value="${cur.balance == null ? '' : nf.format(cur.balance)}">
    <label for="dmo">Айлық төлем, ₸</label><input type="text" inputmode="numeric" id="dmo" value="${cur.monthly ? nf.format(cur.monthly) : ''}">
    <label for="dr">Жылдық мөлшерлеме, % (міндетті емес)</label><input type="number" inputmode="decimal" id="dr" value="${cur.rate || ''}" min="0" step="0.1">
    ${actions('Сақтау', isNew ? '' : `<button class="btn danger" data-act="debt-del" data-id="${cur.id}">${ico('trash')}</button>`)}`, () => {
    const n = $('#dn').value.trim();
    if (!n) return fieldErr('#dn', 'Атын жаз');
    const bv = $('#db').value.trim();
    const to = S.debts.find(x => x.id === cur.id) || cur;
    to.name = n; to.mfo = $('#dm').checked;
    to.balance = bv === '' ? null : parseAmt(bv);
    to.monthly = parseAmt($('#dmo').value);
    to.rate = Number($('#dr').value) || 0;
    if (!S.debts.includes(to)) S.debts.push(to);
    save(); closeSheet(); render(); toast('Сақталды');
  });
}

function sheetPay(id) {
  const open = debtOrder().filter(d => d.balance == null || d.balance > 0);
  if (!open.length) { toast('Ашық қарыз жоқ'); return; }
  let did = id || open[0].id;
  const dd = () => S.debts.find(d => d.id === did);
  openSheet(`${head('Қарыз төлеу')}
    <div class="pick" id="dpick">${open.map(d => `<button data-d="${d.id}" class="${d.id === did ? 'on' : ''}">${ico('card')}${esc(d.name)}</button>`).join('')}</div>
    ${amountField(dd().monthly)}
    <label for="dt">Күні</label><input type="date" id="dt" value="${today()}">
    ${actions('Төледім')}`, () => {
    const a = parseAmt($('#amt').value);
    if (!a) return fieldErr('#amt', 'Соманы жаз');
    const d = dd();
    // applied — қалдықтан нақты шегерілгені: төлем өшірілсе, дәл осыны қайтарамыз
    S.payments.push({ id: uid(), debtId: d.id, amount: a, applied: d.balance == null ? 0 : Math.min(a, d.balance), date: $('#dt').value || today() });
    if (d.balance != null) d.balance = Math.max(0, d.balance - a);
    save(); const flew = saveFly(fmtS(-a), `.debt[data-debt="${d.id}"] .ii`, tab === 'debt' ? '.hero .big' : '.tab[data-tab="debt"]');
    if (d.balance === 0) toast(`${d.name} жабылды!`);
    else if (!flew) toast(`−${fmt(a)} төленді`);
  });
  $('#dpick').onclick = e => { const b = e.target.closest('button'); if (!b) return; did = b.dataset.d; [...$('#dpick').children].forEach(x => x.classList.toggle('on', x === b)); $('#amt').value = nf.format(dd().monthly || 0); };
}

function sheetAll() {
  const list = () => feedList(feed(), true, true, histMax);
  histMax = 200;
  openSheet(`${head('Барлық операциялар')}<div id="hist">${list()}</div>`);
  sheetHist = list;
}

function sheetSettings() {
  openSheet(`${head('Баптау')}
    <label for="sn">Атың</label><input type="text" id="sn" value="${esc(S.name)}" placeholder="атың">
    <label for="sl">Күндік лимит (тамақ + такси), ₸</label><input type="text" inputmode="numeric" id="sl" value="${nf.format(S.limit.daily || 0)}">
    <div class="actions" style="margin-top:14px"><button class="btn" data-act="save">${ico('check')} Сақтау</button></div>
    <label>Apple Wallet</label>
    <button class="btn ghost block" data-act="wallet-help">${ico('wallet')} Тосып төлегенді автомат жазу</button>
    <label>Деректер</label>
    <div class="sub small">Деректер тек осы телефонда сақталады. Телефон ауыстырсаң не тазаласаң — алдымен көшірме жүкте.</div>
    <div class="actions" style="margin-top:10px">
      <button class="btn ghost" data-act="export">Көшірме жүктеу</button>
      <label class="btn ghost" style="margin:0;color:var(--text);font-size:15.5px">Файлдан жүктеу<input type="file" id="imp" accept=".json,application/json" hidden></label>
    </div>
    <label for="paste">Не JSON мәтінін осында қой</label>
    <textarea id="paste" placeholder='{"v":1, ...}'></textarea>
    <div class="actions" style="margin-top:10px">
      <button class="btn ghost" data-act="import-paste">Мәтіннен жүктеу</button>
      <button class="btn danger" data-act="reset">Бәрін өшіру</button>
    </div>`, () => {
    S.name = $('#sn').value.trim();
    S.limit.daily = parseAmt($('#sl').value);
    save(); closeSheet(); render(); toast('Сақталды');
  });
  $('#imp').onchange = e => readFile(e.target, importText);
}
function importText(txt) {
  let d;
  try { d = JSON.parse(txt); } catch (e) { return toast('JSON қате — файлды тексер'); }
  if (!d || typeof d !== 'object' || d.v !== 1) return toast('Бұл Жинақ файлы емес');
  const hasData = S.entries.length || S.expenses.length || S.debts.length || S.income.length;
  if (hasData && !confirm('Қазіргі деректердің орнына жаңасы жазылады. Жалғастырайын ба?')) return;
  lost = null; S = normalize(d); save(); closeSheet(); render(); toast('Деректер жүктелді');
}
async function exportData(text = JSON.stringify(S, null, 1)) {
  const blob = new File([text], `jinaq-${today()}.json`, { type: 'application/json' });
  // iPhone-да үй экранынан ашылса, download файлды қосымшаның өз терезесінде ашып қоюы мүмкін (артқа жол жоқ),
  // сондықтан «Бөлісу» терезесін ашамыз: одан «Файлдарға сақтау» таңдалады.
  if (navigator.standalone && navigator.canShare?.({ files: [blob] })) {
    try { await navigator.share({ files: [blob] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `jinaq-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ── Apple Wallet: тосып төлегенде шығын өзі жазылады ──
   iPhone «Команды» → Автоматизация → Транзакция:
   ① негізгі жол — әр төлемді iCloud-тағы jinaq-wallet.txt файлына бір жол етіп қосады:
      2026-12-14T13:05:00+05:00|3 500,00 ₸|SHOP NAME
      қосымшада «Wallet файлын оқу» → файлды таңдайсың (қайталанған жолдар өткізіледі);
   ② қосалқы жол — сілтеме: …/#pay?a=3500&m=SHOP (Safari-де ашылады). */
const WALLET_FILE = 'jinaq-wallet.txt';
const KEYWORDS = [
  ['taxi', /yandex|яндекс|taxi|такси|indrive|uber|bolt/i],
  ['food', /cafe|café|кафе|coffee|кофе|starbucks|canteen|столов|food|burger|pizza|пицц|doner|донер|kfc|mcdonald|магнум|magnum|small|смолл|market|маркет|супермаркет|bakery|нан|ресторан|restaurant|sushi|суши|бургер|аптек/i],
  ['clothes', /waikiki|zara|befree|lime|reserved|h&m|одежд|киім|kiim/i],
  ['shop', /kaspi\s*(магазин|shop)|wildberries|ozon|technodom|sulpak|мечта|mechta|fix price/i],
  ['study', /курс|школ|school|academy|university|универ/i],
];
function parseMoney(v) {
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  const m = s.match(/^(.*?)[.,](\d{1,2})$/);          // соңғы 1–2 таңба — тиын
  const whole = (m ? m[1] : s).replace(/[.,]/g, '');
  return Math.round(Number(whole + (m ? '.' + m[2] : '')) || 0);
}
function guessCat(merchant) {
  const key = String(merchant || '').trim().toLowerCase();
  if (key && S.merchants[key]) return S.merchants[key];
  for (const [cat, re] of KEYWORDS) if (re.test(merchant || '')) return cat;
  return 'other';
}
function parseWhen(v) {
  const s = String(v || '').trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dm = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);  // 14.12.2026
  if (dm) return `${dm[3].length === 2 ? '20' + dm[3] : dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
  return today();
}
function walletAdd(when, amountRaw, merchant, keyRaw, had = new Set(S.seen)) {
  const amount = Math.abs(parseMoney(amountRaw));
  if (!amount) return null;
  const key = keyRaw || [when, amount, merchant].join('|');
  if (had.has(key)) return null;
  S.seen.push(key); had.add(key);
  // Шек файлдағы жол санынан көп болуы керек: ескі кілт түсіп қалса, сол төлем қайта жазылады
  if (S.seen.length > 20000) S.seen = S.seen.slice(-20000);
  const m = String(merchant || '').trim().slice(0, 80);
  const e = { id: uid(), cat: guessCat(m), amount, note: m || 'Wallet төлемі', date: parseWhen(when), src: 'wallet' };
  S.expenses.push(e);
  return e;
}
function importWalletText(txt) {
  const added = [], had = new Set(S.seen);
  let skipped = 0;
  for (const raw of String(txt || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const [when, amt, ...rest] = line.split('|');
    const e = walletAdd(when, amt, rest.join('|'), line, had);
    if (e) added.push(e); else skipped++;
  }
  save(); render();
  if (!added.length) toast(skipped ? 'Жаңа төлем жоқ — бәрі бұрын жазылған' : 'Файлда төлем табылмады');
  else sheetWalletReview(added);
}
function handlePayLink() {
  const h = location.hash;
  if (!h.startsWith('#pay')) return false;
  const p = new URLSearchParams(h.split('?')[1] || '');
  const e = walletAdd(p.get('d') || new Date().toISOString(), p.get('a'), p.get('m'), p.get('t') ? 'link|' + p.get('t') : null);
  save();
  tab = 'spend'; history.replaceState(null, '', '#spend'); render();
  if (e) sheetWalletReview([e]); else toast(parseMoney(p.get('a')) ? 'Бұл төлем бұрын жазылған' : 'Төлемнің сомасы келмеді');
  return true;
}
function sheetWalletReview(list) {
  const opts = cur => Object.entries(CATS).map(([k, c]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${c.name}</option>`).join('');
  openSheet(`${head(list.length === 1 ? 'Wallet төлемі жазылды' : `Wallet: ${list.length} төлем жазылды`)}
    <div class="sub small" style="margin-bottom:6px">Санатын дүкен атына қарап өзім таңдадым. Қате болса — ауыстыр, келесі жолы есте сақтаймын.</div>
    <div class="list">${list.map(e => `<div class="item">
      <div class="ii">${ico((CATS[e.cat] || CATS.other).icon)}</div>
      <div class="it"><b>${esc(e.note)}</b><span>${dLabel(e.date)} · <span class="num">${fmt(e.amount)}</span></span></div>
      <select class="cat-sel" data-exp="${e.id}" aria-label="Санат">${opts(e.cat)}</select>
    </div>`).join('')}</div>
    <div class="actions"><button class="btn" data-act="close">${ico('check')} Дайын</button></div>`);
}
function sheetWalletHelp() {
  const base = location.origin + location.pathname;
  openSheet(`${head('Apple Wallet → автомат')}
    <div class="sub">Картаны тосып төлегенде шығын өзі жазылады. iPhone-да бір рет баптайсың (iOS 17 не жаңасы керек).</div>
    <ol class="steps">
      <li>«Команды» қосымшасы → төменде <b>«Автоматизация»</b> → <b>«+»</b>.</li>
      <li><b>«Транзакция»</b> таңда → Kaspi картаңды белгіле → <b>«Запускать сразу»</b> → «Далее».</li>
      <li>«Новая пустая автоматизация» → әрекет қос: <b>«Текст»</b>. Ішіне осыны жаз (көк сөздер — айнымалылар, «Входные данные команды»-дан таңдайсың):<br>
        <code>Текущая дата|Сумма|Продавец</code><br>
        «Текущая дата»-ны басып, форматын <b>ISO 8601</b> қыл.</li>
      <li>Тағы әрекет қос: <b>«Добавить в текстовый файл»</b>. Файл жолы: <code>Shortcuts/${WALLET_FILE}</code>, «Создать новую строку» қосулы тұрсын.</li>
      <li>Дайын. Енді әр төлемнен кейін осы жерден <b>«Wallet файлын оқу»</b> бас → iCloud Drive → Shortcuts → <code>${WALLET_FILE}</code>. Бұрын жазылғандары қайталанбайды.</li>
    </ol>
    <div class="hint small">Айнымалы атаулары iOS тіліне қарай сәл өзгеше болуы мүмкін (ағылшынша: Current Date · Amount · Merchant).</div>
    <label class="btn block" style="margin:16px 0 0;color:#fff;font-size:15.5px">${ico('wallet')} Wallet файлын оқу<input type="file" id="wimp" accept=".txt,text/plain" hidden></label>
    <div class="actions"><button class="btn ghost" data-act="wallet-demo">Сынап көру (3 500 ₸)</button></div>
    <div class="sub small" style="margin-top:14px">Қосалқы жол (Safari-де ашылады): «Открыть URL» әрекетіне <code>${esc(base)}#pay?a=</code>Сумма<code>&m=</code>Продавец</div>`);
  $('#wimp').onchange = e => readFile(e.target, importWalletText);
}

/* ── Оқиғалар ── */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act], .tab');
  if (!t) return;
  if (t.classList.contains('tab')) { go(t.dataset.tab); return; }
  const a = t.dataset.act, id = t.dataset.id;
  switch (a) {
    case 'go': go(t.dataset.tab); break;
    case 'close': closeSheet(); break;
    case 'save': if (sheetOnSave) sheetOnSave(); break;
    case 'in': swapSheet(() => sheetEntry(1, t.dataset.w)); break;
    case 'out': swapSheet(() => sheetEntry(-1, t.dataset.w)); break;
    case 'spend': sheetSpend(); break;
    case 'pay': sheetPay(id); break;
    case 'goal': sheetGoal(); break;
    case 'wallet': sheetWallet(id); break;
    case 'wallet-new': sheetWallet(); break;
    case 'wallet-del': {
      const w = S.wallets.find(x => x.id === id);
      const n = S.entries.filter(x => x.walletId === id).length;
      if (!confirm(`«${w.name}» әмиянын${n ? ' және оның ' + n + ' жазбасын' : ''} өшірейін бе?`)) return;
      S.wallets = S.wallets.filter(x => x.id !== id); S.entries = S.entries.filter(x => x.walletId !== id);
      save(); closeSheet(); render(); toast('Өшірілді'); break;
    }
    case 'debt-new': sheetDebt(); break;
    case 'debt-edit': sheetDebt(id); break;
    case 'debt-del': {
      const d = S.debts.find(x => x.id === id);
      if (!confirm(`«${d.name}» қарызын өшірейін бе? Төлем тарихы да өшеді.`)) return;
      S.debts = S.debts.filter(x => x.id !== id); S.payments = S.payments.filter(x => x.debtId !== id);
      save(); closeSheet(); render(); toast('Өшірілді'); break;
    }
    case 'del': {
      const k = t.dataset.k;
      if (!confirm('Бұл жазбаны өшірейін бе?')) return;
      if (k === 'e') S.entries = S.entries.filter(x => x.id !== id);
      if (k === 'x') S.expenses = S.expenses.filter(x => x.id !== id);
      if (k === 'p') {
        const p = S.payments.find(x => x.id === id);
        const d = p && S.debts.find(x => x.id === p.debtId);
        if (d && d.balance != null) d.balance += p.applied ?? p.amount;   // төлемді қайтарамыз
        S.payments = S.payments.filter(x => x.id !== id);
      }
      save(); render();
      drawHist();   // ашық парақ болса, тізімі мен күн сомасы бірге жаңарады
      toast('Өшірілді'); break;
    }
    case 'all': sheetAll(); break;
    case 'more': histMax += 500; drawHist(); break;
    case 'reload': location.reload(); break;
    case 'rescue-save': exportData(localStorage.getItem(KEY) || '{}'); break;
    case 'settings': sheetSettings(); break;
    case 'export': exportData(); break;
    case 'wallet-help': swapSheet(sheetWalletHelp); break;
    case 'wallet-demo': {
      const e = walletAdd(new Date().toISOString(), '3 500,00 ₸', 'Сынақ кафе', 'demo|' + Date.now());
      save(); render(); swapSheet(() => sheetWalletReview([e])); break;
    }
    case 'import-paste': importText($('#paste').value); break;
    case 'reset':
      if (!confirm('Барлық деректер өшеді. Алдымен көшірме жүктедің бе?')) return;
      if (!confirm('Шынымен бәрін өшірейін бе?')) return;
      lost = null; S = blank(); save(); closeSheet(); render(); toast('Тазаланды'); break;
    case 'unsure': { const x = S.income.find(i => i.id === id); x.unsure = !x.unsure; save(); render(); break; }
    case 'row-add': { const k = t.dataset.kind; S[k].push({ id: uid(), name: k === 'income' ? 'Жаңа табыс' : 'Жаңа шығын', amount: 0, unsure: false }); save(); render(); break; }
    case 'row-del': { const k = t.dataset.kind, x = S[k].find(i => i.id === id); if (x?.amount && !confirm(`«${x.name}» жолын өшірейін бе?`)) return; S[k] = S[k].filter(x => x.id !== id); save(); render(); break; }
  }
});
function swapSheet(fn) {
  if ($('#sheet').hidden) return fn();
  closeSheet(true); setTimeout(fn, 210);
}
$('#backdrop').addEventListener('click', () => closeSheet());
window.addEventListener('popstate', () => {
  if (backing) {
    backing = false;
    // парақ жабылып жатқанда бөлім ауысса, «артқа» ескі бөлімнің мекенжайын қайтарады: қазіргісін қоямыз
    if (location.hash.slice(1) !== tab) history.replaceState(history.state, '', '#' + tab);
    if (sheetOpen && !history.state?.sheet) history.pushState({ sheet: 1 }, '');
    return;
  }
  if (!history.state?.sheet && sheetOpen) closeSheet(true);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  if (e.key === 'Enter' && !$('#sheet').hidden && e.target.tagName === 'INPUT' && sheetOnSave) { e.preventDefault(); sheetOnSave(); }
  if (e.key === 'Enter' && e.target.matches('[data-act="goal"].panel')) sheetGoal();
});
// Сома өрісін жазып отырғанда бөліп көрсету: 1 234 567
document.addEventListener('input', e => {
  const el = e.target;
  if (['amt', 'db', 'dmo', 'sl'].includes(el.id) || el.dataset.f === 'amount') {
    // курсордың оң жағындағы цифр саны сақталады: санның ортасын түзегенде курсор соңына секірмейді
    let right = el.value.slice(el.selectionStart).replace(/\D/g, '').length;
    const n = parseAmt(el.value); el.value = n ? nf.format(n) : '';
    let p = el.value.length;
    while (p > 0 && right > 0) if (/\d/.test(el.value[--p])) right--;
    while (p > 0 && p < el.value.length && !/\d/.test(el.value[p - 1])) p--;
    el.setSelectionRange(p, p);
  }
  // Жоспар өрісі әр әріпте сақталады: жазып тұрып қосымшаны жауып тастаса да, жоғалмайды
  if (el.dataset.edit) { planField(el); save(); }
});
function planField(el) {
  const x = S[el.dataset.edit].find(i => i.id === el.dataset.id);
  if (x) x[el.dataset.f] = el.dataset.f === 'amount' ? parseAmt(el.value) : el.value.trim();
}
// Жоспар өрістері — шыққанда сақтау; Wallet санатын ауыстыру
document.addEventListener('change', e => {
  const el = e.target;
  if (el.classList.contains('cat-sel')) {
    const x = S.expenses.find(i => i.id === el.dataset.exp);
    if (!x) return;
    x.cat = el.value;
    if (x.src === 'wallet' && x.note) S.merchants[x.note.toLowerCase()] = el.value;   // үйреніп алады
    const ii = el.closest('.item').querySelector('.ii');
    ii.innerHTML = ico((CATS[x.cat] || CATS.other).icon);
    save(); render(); return;
  }
  if (!el.dataset.edit) return;
  planField(el);
  if (el.dataset.f === 'amount') el.value = nf.format(parseAmt(el.value));
  save(); refreshPlan();
});
/* Қосымша телефонда күндеп ашық тұрады: қайта оралғанда күн ауысқанын және басқа терезедегі жазбаны ескереміз */
function wake() {
  if (document.hidden) return;
  if (!sync() && drawnDay === today()) return;
  if ($('#app').contains(document.activeElement) && document.activeElement.dataset.edit) refreshPlan(); else render();
}
document.addEventListener('visibilitychange', wake);
window.addEventListener('pageshow', wake);
window.addEventListener('storage', wake);
setInterval(wake, 60000);
if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});   // жүйе деректі өздігінен тазаламасын

function go(t) { tab = t; history.replaceState(null, '', '#' + t); window.scrollTo({ top: 0 }); render(); }
window.addEventListener('hashchange', () => { if (handlePayLink()) return; const t = location.hash.slice(1); if (t && t !== tab && ['home', 'spend', 'debt', 'plan'].includes(t)) { tab = t; render(); } });

if (history.state?.sheet) history.replaceState(null, '');   // парақ ашық тұрғанда қайта жүктелсе
if (!handlePayLink()) render();

/* ── Офлайн (Service Worker) ── */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadCtrl = !!navigator.serviceWorker.controller;   // бірінші орнатуда қайта жүктемейміз
  navigator.serviceWorker.register('sw.js').then(reg => {
    // қосымша фоннан қайта ашылғанда жаңа нұсқаны тексереміз
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadCtrl || reloaded) return; reloaded = true;
    const busy = () => !$('#sheet').hidden || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    const tryReload = () => busy() ? setTimeout(tryReload, 1500) : location.reload();
    tryReload();
  });
}
