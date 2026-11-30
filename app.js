import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

/* =================== utilitários =================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EUR = new Intl.NumberFormat('pt-PT', {style:'currency', currency:'EUR'});
const fmt = c => EUR.format((c || 0) / 100);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const clampDate = (y, m, day) => iso(new Date(y, m-1, Math.min(day, daysIn(y, m))));
const monthKey = d => d.slice(0, 7);
const shiftMonth = (mk, n) => { const [y, m] = mk.split('-').map(Number); const d = new Date(y, m-1+n, 1); return `${d.getFullYear()}-${pad(d.getMonth()+1)}`; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const ymd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b-1, c || 1); };
const monthLabel = mk => cap(new Intl.DateTimeFormat('pt-PT', {month:'long', year:'numeric'}).format(ymd(mk)).replace(' de ', ' '));
const monthName = mk => new Intl.DateTimeFormat('pt-PT', {month:'long'}).format(ymd(mk));
const monthShort = mk => new Intl.DateTimeFormat('pt-PT', {month:'short'}).format(ymd(mk)).replace('.', '');
const shortDate = d => `${Number(d.slice(8, 10))} ${monthShort(d)}`;
const longToday = () => new Intl.DateTimeFormat('pt-PT', {weekday:'long', day:'numeric', month:'long'}).format(new Date());
const dayLabel = d => {
  if (d === today()) return 'Hoje';
  const y = new Date(); y.setDate(y.getDate()-1);
  if (d === iso(y)) return 'Ontem';
  return new Intl.DateTimeFormat('pt-PT', {weekday:'long', day:'numeric', month:'long'}).format(ymd(d));
};
const parseAmount = s => {
  s = String(s || '').replace(/[\s€]/g, '');
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(',', '.');
  const v = Number(s);
  return s && isFinite(v) ? Math.round(v * 100) : NaN;
};
const toInput = c => (c / 100).toFixed(2).replace('.', ',');

/* =================== ícones (desenhados para esta app) =================== */
const P = {
  cart:'M3 4h2l2.4 11h10.2L20 8H6.2M9 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM17 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
  home:'M4 11l8-6.5 8 6.5v8a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  bolt:'M13 3L5.5 13.5h6L10.5 21 18.5 10h-6z',
  car:'M5 17v2M19 17v2M4 17h16v-5l-2.2-5H6.2L4 12zM4 12h16M7.5 14.5h.01M16.5 14.5h.01',
  fork:'M7 3v7M5 3v5a2 2 0 0 0 4 0V3M7 10v11M18 3c-2.2 1-3.5 3.3-3.5 6.5V13H18v8',
  heart:'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  book:'M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5zM5 20.5V5.5M9 7.5h6',
  smile:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  shirt:'M8.5 4L3.5 7l2 4 2-1v10h9V10l2 1 2-4-5-3a3.5 3.5 0 0 1-7 0z',
  play:'M3.5 5h17v12h-17zM8 21h8M10.5 8.5v5l4-2.5z',
  gift:'M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5c-1.5-3-5.5-3.2-5.5-1.2S10 7.5 12 7.5zM12 7.5c1.5-3 5.5-3.2 5.5-1.2S14 7.5 12 7.5z',
  dots:'M6 12h.01M12 12h.01M18 12h.01',
  briefcase:'M4 8h16v11H4zM9 8V5.5h6V8M4 13h16',
  spark:'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 16.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
  undo:'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  coins:'M12 9c3.9 0 7-1.3 7-3s-3.1-3-7-3-7 1.3-7 3 3.1 3 7 3zM5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6',
  piggy:'M19 11c0-3.3-3.1-6-7-6s-7 2.7-7 6c0 2 1.1 3.7 2.8 4.8L8 19.5h3V17.8h2v1.7h3l.4-3.1c.9-.6 1.6-1.4 2.1-2.4H21v-3h-2zM9.5 5.5L8.5 3M15 10.5h.01',
  plane:'M3 13.5l7 1.5-1 5h2l3.5-5H20a1.5 1.5 0 0 0 0-3h-5.5L11 7H9l1 5-7 1.5z',
  paw:'M8 10a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 8 10zM16 10a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM5 14.2A1.6 1.6 0 1 0 5 11a1.6 1.6 0 0 0 0 3.2zM19 14.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM12 13c-2.5 0-5 3-5 5.4 0 1.4 1.3 2 2.5 1.6 1-.3 1.7-.6 2.5-.6s1.5.3 2.5.6c1.2.4 2.5-.2 2.5-1.6 0-2.4-2.5-5.4-5-5.4z',
  baby:'M12 20a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM9.5 12h.01M14.5 12h.01M10 15.5a3 3 0 0 0 4 0M12 6c0-1.5 1-2.5 2.5-2.5',
  dumbbell:'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12',
  phone:'M7 3h10v18H7zM11 18h2',
  bank:'M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18',
  cash:'M3 7h18v10H3zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM6.5 10v.01M17.5 14v.01',
  card:'M3 6h18v12H3zM3 10h18M7 15h3',
  transfer:'M4 8h15l-3.5-3.5M20 16H5l3.5 3.5',
  plus:'M12 5v14M5 12h14',
  down:'M12 5v14M6 13l6 6 6-6',
  up:'M12 19V5M6 11l6-6 6 6',
  repeat:'M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5',
  list:'M4 6h16M4 12h16M4 18h10'
};
const svg = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || P.dots}"/></svg>`;
const CAT_ICONS = ['cart','home','bolt','car','fork','heart','book','smile','shirt','play','gift','plane','paw','baby','dumbbell','phone','piggy','briefcase','spark','undo','coins','dots'];
const GUESS = [[/super|mercado|compras|mercearia/i,'cart'],[/renda|casa|habita|presta/i,'home'],[/luz|água|agua|gás|gas|net|eletric|contas da casa/i,'bolt'],[/transp|carro|gasol|combust|uber|metro|autocarro|portagem/i,'car'],[/restaur|jantar|almo|café|cafe|comida/i,'fork'],[/saúde|saude|farmác|farmac|médic|medic/i,'heart'],[/educa|escola|livro|curso/i,'book'],[/lazer|diver|cinema|saída|saida/i,'smile'],[/roupa|calçado|calcado/i,'shirt'],[/subscri|netflix|spotify|stream/i,'play'],[/presente|prenda/i,'gift'],[/viage|férias|ferias/i,'plane'],[/animal|cão|cao|gato|pet/i,'paw'],[/beb|filh|criança|crianca/i,'baby'],[/ginás|ginas|desporto|gym/i,'dumbbell'],[/telem|telefone/i,'phone'],[/poupan/i,'piggy'],[/salár|salar|ordenado/i,'briefcase'],[/extra|freela|bónus|bonus|prémio|premio/i,'spark'],[/reembol|devolu/i,'undo']];
const iconOf = c => c?.icon || GUESS.find(([re]) => re.test(c?.name || ''))?.[1] || (c?.type === 'income' ? 'coins' : 'dots');
const KIND_ICON = {bank:'bank', cash:'cash', card:'card', savings:'piggy', meal:'fork'};
const KIND_COLOR = {bank:'#6C8EEF', cash:'#4FB39A', card:'#9B7EDE', savings:'#E86A92', meal:'#F2A65A'};

const PALETTE = ['#F28C6B','#F5B841','#6C8EEF','#4FB39A','#9B7EDE','#E86A92','#7BC67B','#5BB8D6','#C98B5E','#8E9AAF','#F2A65A','#B07CC6','#3E8E7E','#E0715A','#6FA8DC','#D4A373'];
const DEFAULT_CATS = [
  ['Supermercado','expense','cart','#7BC67B'],['Casa','expense','home','#F28C6B'],['Contas da casa','expense','bolt','#F5B841'],['Transportes','expense','car','#6C8EEF'],
  ['Restauração','expense','fork','#E0715A'],['Saúde','expense','heart','#E86A92'],['Educação','expense','book','#5BB8D6'],['Lazer','expense','smile','#9B7EDE'],
  ['Roupa','expense','shirt','#B07CC6'],['Subscrições','expense','play','#3E8E7E'],['Presentes','expense','gift','#F2A65A'],['Outras despesas','expense','dots','#8E9AAF'],
  ['Salário','income','briefcase','#4FB39A'],['Trabalho extra','income','spark','#F5B841'],['Reembolsos','income','undo','#6FA8DC'],['Outras receitas','income','coins','#C98B5E']
];
const KINDS = {bank:'Conta bancária', cash:'Dinheiro', card:'Cartão de crédito', savings:'Poupança', meal:'Cartão refeição'};
const FREQ = {monthly:'Todos os meses', weekly:'Todas as semanas', yearly:'Todos os anos'};
const ROUTES = [['inicio','Início','home'],['movimentos','Movimentos','list'],['contas','Contas','card'],['recorrentes','Fixos','repeat']];
const T = {accounts:'accounts', categories:'categories', recurring:'recurring', txs:'transactions'};

/* =================== estado =================== */
const S = {accounts:{}, categories:{}, recurring:{}, txs:{}, month: monthKey(today()), f:{q:'', acc:'', cat:'', type:''}, state:'loading', name:'', email:''};
let sb = null, uid = null, channel = null, chartRO = null, lastLoad = 0, installEvt = null, noIconCol = false;
const recovering = location.hash.includes('type=recovery');
const appUrl = location.origin + location.pathname;

/* =================== derivados =================== */
const byCreated = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''));
const accList = all => Object.values(S.accounts).filter(a => all || !a.archived).sort(byCreated);
const catList = type => Object.values(S.categories).filter(c => !type || c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
const txList = () => Object.values(S.txs).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : -byCreated(a, b));
const catOf = id => S.categories[id] || {name:'Sem categoria', color:'#8E9AAF'};
const accName = id => S.accounts[id]?.name || 'Conta removida';
const firstName = () => (S.name || '').trim().split(/\s+/)[0];
const initial = () => (firstName() || S.email || '?').charAt(0).toUpperCase();
function balances(){
  const b = {};
  for (const a of Object.values(S.accounts)) b[a.id] = a.initial || 0;
  for (const t of Object.values(S.txs)) {
    if (t.type === 'income') b[t.account_id] = (b[t.account_id] || 0) + t.amount;
    else if (t.type === 'expense') b[t.account_id] = (b[t.account_id] || 0) - t.amount;
    else { b[t.account_id] = (b[t.account_id] || 0) - t.amount; b[t.to_account_id] = (b[t.to_account_id] || 0) + t.amount; }
  }
  return b;
}
function monthTotals(mk){
  let inc = 0, exp = 0;
  for (const t of Object.values(S.txs)) if (monthKey(t.date) === mk) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; }
  return {inc, exp};
}
function nextOcc(r, from){
  const [y, m, d] = from.split('-').map(Number);
  if (r.freq === 'weekly') return iso(new Date(y, m-1, d+7));
  if (r.freq === 'yearly') return clampDate(y+1, m, r.day || d);
  return m === 12 ? clampDate(y+1, 1, r.day || d) : clampDate(y, m+1, r.day || d);
}
function pending(){
  const done = new Set(Object.values(S.txs).filter(t => t.recurring_id).map(t => t.recurring_id + '|' + t.date));
  const out = [], t = today();
  for (const r of Object.values(S.recurring)) {
    if (r.paused || !r.next_date) continue;
    let d = r.next_date, n = 0;
    while (d <= t && n < 24) { if (!done.has(r.id + '|' + d)) out.push({r, date:d}); d = nextOcc(r, d); n++; }
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}

/* =================== dados (Supabase) =================== */
async function fetchAll(table){
  const out = [];
  for (let from = 0; ; from += 1000) {
    const {data, error} = await sb.from(table).select('*').order('created_at').range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}
async function loadAll(){
  const res = await Promise.all(Object.values(T).map(fetchAll));
  Object.keys(T).forEach((k, i) => { S[k] = Object.fromEntries(res[i].map(r => [r.id, r])); });
  lastLoad = Date.now();
}
function subscribe(){
  channel = sb.channel('fin-' + uid);
  for (const [k, table] of Object.entries(T)) {
    channel.on('postgres_changes', {event:'*', schema:'public', table, filter:`user_id=eq.${uid}`}, p => {
      if (p.eventType === 'DELETE') { if (p.old?.id) delete S[k][p.old.id]; }
      else if (p.new?.id) S[k][p.new.id] = p.new;
      scheduleRender();
    });
  }
  channel.subscribe();
}
let rTimer = null;
const scheduleRender = () => { clearTimeout(rTimer); rTimer = setTimeout(render, 60); };

const errMsg = e => {
  if (!navigator.onLine) return 'Sem ligação à internet.';
  if (e?.code === '23503') return 'Isto está a ser usado noutro sítio e não pode ser apagado.';
  if (e?.code === '23505') return 'Já existe um registo igual.';
  return 'Não foi possível guardar. Tenta de novo.' + (e?.message ? ` (${e.message})` : '');
};
// Se a base de dados ainda não tiver a coluna "icon" (schema antigo), guarda sem ela.
const isIconColErr = e => /icon/i.test(e?.message || '') && /column|schema/i.test(e?.message || '');
const stripIcon = row => { if (Array.isArray(row)) return row.map(stripIcon); const {icon, ...r} = row; return r; };
async function q(k, build, row){
  let res = await build(k === 'categories' && noIconCol ? stripIcon(row) : row);
  if (res.error && k === 'categories' && isIconColErr(res.error)) { noIconCol = true; res = await build(stripIcon(row)); }
  if (res.error) throw res.error;
  return res.data;
}
async function ins(k, row){ const data = await q(k, r => sb.from(T[k]).insert(r).select().single(), row); S[k][data.id] = data; render(); return data; }
async function upd(k, id, row){ const data = await q(k, r => sb.from(T[k]).update(r).eq('id', id).select().single(), row); S[k][data.id] = data; render(); return data; }
async function rem(k, id){ const {error} = await sb.from(T[k]).delete().eq('id', id); if (error) throw error; delete S[k][id]; render(); }

/* =================== render =================== */
const route = () => { const h = location.hash.slice(1); return ROUTES.some(r => r[0] === h) ? h : 'inicio'; };
function renderNav(){
  const r = route();
  const html = ROUTES.map(([k, l, ic]) => `<a class="nl" href="#${k}" ${k === r ? 'aria-current="page"' : ''}>${svg(ic)}${l}</a>`).join('');
  $('#navS').innerHTML = html; $('#navB').innerHTML = html;
  $('#whoAv').textContent = initial();
  $('#whoName').textContent = firstName() || 'A minha conta';
  $('#whoEmail').textContent = S.email;
}
const monthNav = () => `<div class="mon"><button data-act="mprev" aria-label="Mês anterior"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span>${esc(monthLabel(S.month))}</span><button data-act="mnext" aria-label="Mês seguinte"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
const catIco = (c, sm) => `<span class="ico${sm ? ' sm' : ''}" style="--c:${esc(c.color)}">${svg(iconOf(c))}</span>`;
function txRow(t){
  const c = catOf(t.category_id), tf = t.type === 'transfer';
  const title = t.note || (tf ? 'Transferência' : c.name);
  const sub = tf ? `${accName(t.account_id)} → ${accName(t.to_account_id)}` : (t.note ? c.name : accName(t.account_id));
  const sign = t.type === 'income' ? '+' : tf ? '' : '−';
  const ic = tf ? `<span class="ico" style="--c:#8E9AAF">${svg('transfer')}</span>` : catIco(c);
  return `<button class="tx" data-act="edittx" data-id="${esc(t.id)}">${ic}<span class="t"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="amt ${t.type === 'income' ? 'in' : tf ? 'tf' : ''}">${sign}${esc(fmt(t.amount))}</span></button>`;
}
const accCard = (a, bal, act = 'editacc') => `<button class="accc ${a.archived ? 'arch' : ''}" data-act="${act}" data-id="${esc(a.id)}"><span class="ico sm" style="--c:${KIND_COLOR[a.kind] || '#8E9AAF'}">${svg(KIND_ICON[a.kind] || 'bank')}</span><span><span class="n">${esc(a.name)}</span><br><span class="lbl">${esc(KINDS[a.kind] && KINDS[a.kind] !== a.name ? KINDS[a.kind] : '')}${a.archived ? (KINDS[a.kind] !== a.name ? ', arquivada' : 'Arquivada') : ''}&nbsp;</span></span><span class="v num ${bal < 0 ? 'neg' : ''}">${esc(fmt(bal))}</span></button>`;

function render(){
  if (!uid) return;
  renderNav();
  const m = $('#main');
  if (chartRO) { chartRO.disconnect(); chartRO = null; }
  if (S.state === 'loading') { m.innerHTML = `<div class="status">A carregar os teus dados…</div>`; return; }
  if (S.state === 'error') { m.innerHTML = `<div class="status"><p>Não foi possível carregar os dados.</p><button class="btn pri" data-act="reload">Tentar de novo</button></div>`; return; }
  if (!accList(true).length) return renderWelcome(m);
  ({inicio:vInicio, movimentos:vMov, contas:vContas, recorrentes:vRec})[route()](m);
}

function renderWelcome(m){
  m.innerHTML = `<div class="narrow"><h1>${firstName() ? `Bem-vindo, ${esc(firstName())}` : 'Bem-vindo'}</h1><p>Começa por criar a tua primeira conta, por exemplo a conta à ordem do banco, com o saldo que tem hoje. Criamos também as categorias do dia a dia, que podes mudar quando quiseres.</p>
  <form id="wf" class="panel">
   <label class="fl">Nome da conta<input name="name" required maxlength="60" placeholder="Ex.: Conta à ordem" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo de hoje<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off"></label></div>
   <div class="err" id="werr"></div>
   <div class="fbtn"><button class="btn pri">Criar conta</button></div>
  </form></div>`;
  $('#wf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, name = f.name.value.trim(), init = f.initial.value.trim() ? parseAmount(f.initial.value) : 0;
    if (!name) return; if (isNaN(init)) { $('#werr').textContent = 'Escreve o saldo só com números, por exemplo 1250,40.'; return; }
    f.querySelector('button').disabled = true;
    try {
      if (!Object.keys(S.categories).length) {
        const rows = DEFAULT_CATS.map(([n, type, icon, color]) => ({name:n, type, icon, color}));
        const data = await q('categories', r => sb.from('categories').insert(r).select(), rows);
        for (const c of data) S.categories[c.id] = c;
      }
      await ins('accounts', {name, kind:f.kind.value, initial:init});
    } catch (err) { $('#werr').textContent = errMsg(err); f.querySelector('button').disabled = false; }
  });
}

function vInicio(m){
  const bal = balances(), accs = accList();
  const total = accs.reduce((s, a) => s + (bal[a.id] || 0), 0);
  const {inc, exp} = monthTotals(S.month);
  const isNow = S.month === monthKey(today());
  const saved = inc - exp, over = saved < 0;
  const pct = inc ? Math.min(100, Math.round(exp / inc * 100)) : (exp ? 100 : 0);
  const say = !inc && !exp ? (isNow ? 'Ainda não registaste nada este mês' : `Sem movimentos em ${monthName(S.month)}`)
    : over ? (isNow ? 'Este mês gastaste mais do que entrou' : `Em ${monthName(S.month)} gastaste mais do que entrou`)
    : (isNow ? 'Este mês já poupaste' : `Em ${monthName(S.month)} poupaste`);
  const mt = !inc && !exp ? 'Usa o botão + para registar o primeiro movimento.' : inc ? `Gastaste ${pct}% do que entrou.` : 'Ainda não entrou dinheiro este mês.';
  const pend = pending();
  const byCat = {};
  for (const t of Object.values(S.txs)) if (t.type === 'expense' && monthKey(t.date) === S.month) byCat[t.category_id] = (byCat[t.category_id] || 0) + t.amount;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  const recent = txList().slice(0, 6);
  const hour = new Date().getHours(), hi = hour < 12 ? 'Bom dia' : hour < 20 ? 'Boa tarde' : 'Boa noite';
  m.innerHTML = `
  <div class="top"><div class="hello"><div><h1>${hi}${firstName() ? ', ' + esc(firstName()) : ''}</h1><p class="sub">${esc(longToday())}</p></div><button class="avatar" data-act="profile" aria-label="O meu perfil">${esc(initial())}</button></div>${monthNav()}</div>
  <section class="month ${over ? 'over' : ''}" aria-label="Resumo do mês">
   <div><div class="say">${esc(say)}</div><div class="big num">${esc(fmt(over ? -saved : saved))}</div>
    <div class="meter" role="img" aria-label="${esc(mt)}"><i style="width:${pct}%"></i></div><div class="mt">${esc(mt)}</div></div>
   <div class="flows">
    <div class="flow in"><span class="ic">${svg('down')}</span><span class="t">Entrou</span><b class="num">${esc(fmt(inc))}</b></div>
    <div class="flow out"><span class="ic">${svg('up')}</span><span class="t">Saiu</span><b class="num">${esc(fmt(exp))}</b></div>
   </div>
  </section>
  ${pend.length ? `<section class="pend"><div class="sh"><h2>Por confirmar</h2><button class="btn sm pri" data-act="penall">Confirmar ${pend.length === 1 ? '' : 'todos'}</button></div>
   ${pend.map((p, i) => `<div class="prow">${catIco(catOf(p.r.category_id), true)}<span class="t"><strong>${esc(p.r.name)}</strong><span>${esc(shortDate(p.date))}, ${esc(accName(p.r.account_id))}</span></span>
   <span class="acts"><input id="pa${i}" inputmode="decimal" value="${esc(toInput(p.r.amount))}" aria-label="Valor de ${esc(p.r.name)}"><button class="btn sm soft" data-act="penok" data-i="${i}">Confirmar</button><button class="btn sm dng" data-act="penskip" data-i="${i}">Saltar</button></span></div>`).join('')}
   <p class="note">Se a fatura deste mês veio diferente, muda o valor antes de confirmar.</p></section>` : ''}
  <section class="sec"><div class="sh"><h2>As tuas contas</h2><span class="lbl">Total <b class="num" style="color:var(--ink)">${esc(fmt(total))}</b></span></div>
   <div class="accrow">${accs.map(a => accCard(a, bal[a.id] || 0, 'goacc')).join('')}</div></section>
  <div class="cols">
   <section class="sec panel"><div class="sh"><h2>Para onde foi o dinheiro</h2></div>
    ${cats.length ? `<div class="bars">${cats.map(([id, v]) => { const c = catOf(id); return `<div class="bar">${catIco(c, true)}<div class="b"><div class="bh"><span>${esc(c.name)}</span><b class="num">${esc(fmt(v))}<small>${Math.round(v / exp * 100)}%</small></b></div><div class="tr" style="--c:${esc(c.color)}"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div></div></div>`; }).join('')}</div>` : `<div class="empty">Sem despesas em ${esc(monthName(S.month))}.</div>`}
   </section>
   <section class="sec panel"><div class="sh"><h2>Últimos 6 meses</h2></div><div class="fig"><svg id="ch6" role="img" aria-label="Dinheiro que entrou e saiu nos últimos seis meses"></svg></div>
    <div class="legend"><span><i style="background:var(--sage)"></i>Entrou</span><span><i style="background:var(--apricot)"></i>Saiu</span></div></section>
  </div>
  <section class="sec panel"><div class="sh"><h2>Movimentos recentes</h2><a class="link" href="#movimentos">Ver todos</a></div>
   ${recent.length ? `<div class="rows">${recent.map(txRow).join('')}</div>` : `<div class="empty">Ainda não há movimentos. Toca em + para registar o primeiro.</div>`}</section>`;
  const s = $('#ch6');
  const data = Array.from({length:6}, (_, i) => shiftMonth(S.month, i - 5)).map(mk => ({mk, ...monthTotals(mk)}));
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    const top = 10, bot = 28, ch = H - top - bot;
    const mx = Math.max(1, ...data.map(d => Math.max(d.inc, d.exp)));
    const gw = W / 6, bw = Math.max(6, Math.min(20, gw * 0.26));
    let out = '';
    for (let g = 1; g <= 3; g++) { const y = top + ch - ch * g / 3; out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#F1E5DC" stroke-dasharray="3 5"/>`; }
    out += `<line x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}" stroke="#E8D9CD"/>`;
    data.forEach((d, i) => {
      const cx = gw * i + gw / 2, hi2 = d.inc / mx * ch, he = d.exp / mx * ch, cur = d.mk === S.month;
      if (cur) out += `<rect x="${cx - gw / 2 + 4}" y="0" width="${gw - 8}" height="${H - 4}" rx="14" fill="#FFF3EA"/>`;
      out += `<rect x="${cx - bw - 2}" y="${top + ch - hi2}" width="${bw}" height="${hi2}" rx="${Math.min(6, bw / 2)}" fill="#2E8B57"><title>Entrou ${esc(fmt(d.inc))}</title></rect>`;
      out += `<rect x="${cx + 2}" y="${top + ch - he}" width="${bw}" height="${he}" rx="${Math.min(6, bw / 2)}" fill="#FFB48F"><title>Saiu ${esc(fmt(d.exp))}</title></rect>`;
      out += `<text x="${cx}" y="${H - 9}" text-anchor="middle" font-size="13" font-family="Figtree,system-ui" fill="${cur ? '#2B2231' : '#7D7184'}" font-weight="${cur ? 700 : 500}">${esc(monthShort(d.mk))}</text>`;
    });
    s.innerHTML = out;
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(s);
}

function vMov(m){
  if (!$('#movShell')) {
    m.innerHTML = `<div id="movShell"><div class="top"><div><h1>Movimentos</h1></div><div id="movMon"></div></div>
    <div class="filters"><input id="fq" type="search" placeholder="Procurar" aria-label="Procurar nas notas ou categorias">
    <select id="ftype" aria-label="Tipo"><option value="">Tudo</option><option value="expense">Despesas</option><option value="income">Receitas</option><option value="transfer">Transferências</option></select>
    <select id="facc" aria-label="Conta"></select><select id="fcat" aria-label="Categoria"></select></div>
    <div class="sum" id="msum"></div><div id="mlist"></div></div>`;
    $('#fq').value = S.f.q; $('#ftype').value = S.f.type;
    $('#fq').addEventListener('input', e => { S.f.q = e.target.value; fillMov(); });
    for (const [id, k] of [['ftype','type'],['facc','acc'],['fcat','cat']]) $('#' + id).addEventListener('change', e => { S.f[k] = e.target.value; fillMov(); });
  }
  fillMov();
}
function fillMov(){
  $('#movMon').innerHTML = monthNav();
  $('#facc').innerHTML = `<option value="">Todas as contas</option>` + accList(true).map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  $('#facc').value = S.f.acc;
  $('#fcat').innerHTML = `<option value="">Todas as categorias</option>` + catList().map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  $('#fcat').value = S.f.cat;
  const qs = S.f.q.trim().toLowerCase();
  const list = txList().filter(t => monthKey(t.date) === S.month
    && (!S.f.type || t.type === S.f.type)
    && (!S.f.acc || t.account_id === S.f.acc || t.to_account_id === S.f.acc)
    && (!S.f.cat || t.category_id === S.f.cat)
    && (!qs || (t.note || '').toLowerCase().includes(qs) || catOf(t.category_id).name.toLowerCase().includes(qs)));
  let inc = 0, exp = 0; for (const t of list) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; }
  $('#msum').innerHTML = `<span>${list.length} ${list.length === 1 ? 'movimento' : 'movimentos'}</span><span>Entrou <b class="num">${esc(fmt(inc))}</b></span><span>Saiu <b class="num">${esc(fmt(exp))}</b></span>`;
  if (!list.length) { $('#mlist').innerHTML = `<div class="panel empty" style="margin-top:16px">Nada encontrado em ${esc(monthName(S.month))}.</div>`; return; }
  const groups = [];
  for (const t of list) { const g = groups[groups.length - 1]; if (g && g.d === t.date) g.items.push(t); else groups.push({d:t.date, items:[t]}); }
  $('#mlist').innerHTML = groups.map(g => {
    const net = g.items.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0);
    return `<div class="day"><span>${esc(dayLabel(g.d))}</span><span class="num">${net ? (net > 0 ? '+' : '') + esc(fmt(net)) : ''}</span></div><div class="panel rows" style="padding:6px">${g.items.map(txRow).join('')}</div>`;
  }).join('');
}

function vContas(m){
  const bal = balances(), all = accList(true);
  const counts = {}; for (const t of Object.values(S.txs)) counts[t.category_id] = (counts[t.category_id] || 0) + 1;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  m.innerHTML = `<div class="top"><div><h1>Contas e categorias</h1></div><button class="btn pri" data-act="newacc">${svg('plus')}Nova conta</button></div>
  <div class="accs">${all.map(a => accCard(a, bal[a.id] || 0)).join('')}</div>
  <div class="catgrid">${['expense','income'].map(type => `<section class="panel"><div class="sh"><h2>${type === 'expense' ? 'Categorias de despesa' : 'Categorias de receita'}</h2><button class="btn sm soft" data-act="newcat" data-type="${type}">${svg('plus')}Adicionar</button></div>
   <div class="rows">${catList(type).map(c => `<button class="tx" data-act="editcat" data-id="${esc(c.id)}">${catIco(c, true)}<span class="t"><strong>${esc(c.name)}</strong></span><span class="lbl">${counts[c.id] ? counts[c.id] + (counts[c.id] === 1 ? ' movimento' : ' movimentos') : ''}</span></button>`).join('') || '<div class="empty">Sem categorias.</div>'}</div></section>`).join('')}</div>
  <div class="setgrid">
   <section class="panel"><h2>O meu perfil</h2><p class="lbl">Sessão iniciada como ${esc(S.email)}.</p><div class="fbtn" style="justify-content:flex-start"><button class="btn sm soft" data-act="profile">Mudar o nome</button><button class="btn sm" data-act="logout">Terminar sessão</button></div></section>
   <section class="panel"><h2>Cópia de segurança</h2><p class="lbl">Descarrega todos os movimentos num ficheiro que abre no Excel ou no Google Sheets.</p><button class="btn" data-act="export">Descarregar CSV</button></section>
   <section class="panel"><h2>Instalar no telemóvel</h2>${standalone ? '<p class="lbl">Já estás a usar a aplicação instalada.</p>' : `
    ${installEvt ? '<p><button class="btn pri" data-act="install">Instalar aplicação</button></p>' : ''}
    <p class="lbl"><b>iPhone:</b> no Safari, toca em Partilhar e depois em “Adicionar ao ecrã principal”.<br><b>Android:</b> no Chrome, abre o menu ⋮ e escolhe “Instalar aplicação”.</p>`}</section>
  </div>`;
}

function vRec(m){
  const list = Object.values(S.recurring).sort((a, b) => (a.next_date || '').localeCompare(b.next_date || ''));
  let monthly = 0; for (const r of list) if (!r.paused) { const f = r.freq === 'weekly' ? 52 / 12 : r.freq === 'yearly' ? 1 / 12 : 1; monthly += (r.type === 'income' ? 1 : -1) * r.amount * f; }
  m.innerHTML = `<div class="top"><div><h1>Movimentos fixos</h1><p class="sub">Renda, salário, subscrições. Quando chega a data, aparecem no início para confirmares.</p></div><button class="btn pri" data-act="newrec">${svg('plus')}Novo fixo</button></div>
  ${list.length ? `<div class="sum" style="margin:0 8px 12px"><span>Em média, por mês: <b class="num">${monthly > 0 ? '+' : ''}${esc(fmt(Math.round(monthly)))}</b></span></div>
  <div class="panel rows" style="padding:6px">${list.map(r => `<button class="tx" data-act="editrec" data-id="${esc(r.id)}">${catIco(catOf(r.category_id))}<span class="t"><strong>${esc(r.name)}</strong><span>${r.paused ? 'Em pausa' : `${esc(FREQ[r.freq])}, o próximo a ${esc(shortDate(r.next_date))}`}</span></span><span class="amt ${r.type === 'income' ? 'in' : ''}">${r.type === 'income' ? '+' : '−'}${esc(fmt(r.amount))}</span></button>`).join('')}</div>`
  : `<div class="panel empty">Ainda não tens movimentos fixos. Começa pela renda ou pelo salário.</div>`}`;
}

/* =================== folhas (formulários) =================== */
function openSheet(html, onMount){
  $('#sheet').innerHTML = '<div class="grab" aria-hidden="true"></div>' + html; $('#ov').classList.add('on');
  const f = $('#sheet').querySelector('input:not([type=radio]):not([type=checkbox]),select');
  if (f && matchMedia('(min-width:721px)').matches) f.focus();
  onMount && onMount($('#sheet'));
}
function closeSheet(){ $('#ov').classList.remove('on'); $('#sheet').innerHTML = ''; }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ov').classList.contains('on')) closeSheet(); });

const catTiles = (type, sel) => `<div class="tiles for-${type}" role="radiogroup" aria-label="Categoria">${catList(type).map(c => `<label><input type="radio" name="cat_${type}" value="${esc(c.id)}" ${c.id === sel ? 'checked' : ''}>${catIco(c, true)}<span>${esc(c.name)}</span></label>`).join('')}</div>`;
const accOpts = sel => accList().concat(sel && S.accounts[sel]?.archived ? [S.accounts[sel]] : []).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const segType = (types, cur) => `<div class="seg">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${v === cur ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
const fbtns = (delAct, id) => `<div class="fbtn">${delAct ? `<button type="button" class="btn dng" data-act="${delAct}" data-id="${esc(id)}">Apagar</button>` : ''}<button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>`;

async function save(fn, errEl){
  const btn = $('#sheet .btn.pri'); if (btn) btn.disabled = true;
  try { await fn(); closeSheet(); }
  catch (e) { if (errEl) errEl.textContent = errMsg(e); if (btn) btn.disabled = false; }
}

function txSheet(id){
  const t = id ? S.txs[id] : null, type = t?.type || 'expense', accs = accList();
  const defAcc = t?.account_id || accs[0]?.id;
  const toAcc = t?.to_account_id || accs.find(a => a.id !== defAcc)?.id;
  openSheet(`<h2>${t ? 'Editar movimento' : 'Novo movimento'}</h2>
  <form id="tf" data-type="${type}">
   ${segType([['expense','Despesa'],['income','Receita'],['transfer','Transferência']], type)}
   <label class="amount"><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${t ? esc(toInput(t.amount)) : ''}" aria-label="Valor em euros"><span>€</span></label>
   ${catTiles('expense', type === 'expense' ? t?.category_id : null)}${catTiles('income', type === 'income' ? t?.category_id : null)}
   <div class="fl2"><label class="fl"><span class="not-transfer">Conta</span><span class="for-transfer">Sai de</span><select name="acc">${accOpts(defAcc)}</select></label>
   <label class="fl for-transfer">Entra em<select name="to">${accOpts(toAcc)}</select></label>
   <label class="fl">Data<input type="date" name="date" value="${esc(t?.date || today())}" required></label></div>
   <label class="fl">Nota<input name="note" maxlength="120" autocomplete="off" placeholder="Opcional, ex.: Continente" value="${esc(t?.note || '')}"></label>
   <div class="err" id="ferr"></div>${fbtns(t && 'deltx', id)}
  </form>`, sh => {
    const f = sh.querySelector('#tf');
    f.addEventListener('change', e => { if (e.target.name === 'type') f.dataset.type = e.target.value; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 12,50.'; f.amount.focus(); return; }
      if (!f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const row = {type, amount, account_id:f.acc.value, date:f.date.value || today(), note:f.note.value.trim(), to_account_id:null, category_id:null};
      if (type === 'transfer') { if (!f.to.value || f.to.value === f.acc.value) { err.textContent = 'Escolhe duas contas diferentes.'; return; } row.to_account_id = f.to.value; }
      else { const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe a categoria.'; return; } row.category_id = c.value; }
      save(() => id ? upd('txs', id, row) : ins('txs', row), err);
    });
  });
}

function accSheet(id){
  const a = id ? S.accounts[id] : null;
  const used = id && Object.values(S.txs).some(t => t.account_id === id || t.to_account_id === id);
  openSheet(`<h2>${a ? 'Editar conta' : 'Nova conta'}</h2><form id="af">
   <label class="fl">Nome<input name="name" required maxlength="60" value="${esc(a?.name || '')}" placeholder="Ex.: Conta à ordem" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${a?.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo inicial<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${a ? esc(toInput(a.initial || 0)) : ''}"></label></div>
   <p class="note" style="margin-top:-6px">O saldo antes do primeiro movimento que registares aqui. Num cartão de crédito com dívida, escreve o valor com sinal menos, por exemplo -250.</p>
   <div class="err" id="ferr"></div>
   <div class="fbtn">${a ? (used ? `<button type="button" class="btn dng" data-act="archacc" data-id="${esc(id)}">${a.archived ? 'Reativar' : 'Arquivar'}</button>` : `<button type="button" class="btn dng" data-act="delacc" data-id="${esc(id)}">Apagar</button>`) : ''}<button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>`, sh => {
    const f = sh.querySelector('#af');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const init = f.initial.value.trim() ? parseAmount(f.initial.value) : 0, err = sh.querySelector('#ferr');
      if (isNaN(init)) { err.textContent = 'Escreve o saldo só com números, por exemplo 1250,40.'; return; }
      const row = {name:f.name.value.trim(), kind:f.kind.value, initial:init};
      save(() => id ? upd('accounts', id, row) : ins('accounts', row), err);
    });
  });
}

function catSheet(id, typeNew){
  const c = id ? S.categories[id] : null, type = c?.type || typeNew;
  const color = c?.color || PALETTE[catList().length % PALETTE.length];
  const icon = iconOf(c || {type});
  openSheet(`<h2>${c ? 'Editar categoria' : type === 'expense' ? 'Nova categoria de despesa' : 'Nova categoria de receita'}</h2><form id="cf">
   <label class="fl">Nome<input name="name" required maxlength="40" value="${esc(c?.name || '')}" autocomplete="off"></label>
   <div class="fl">Ícone</div><div class="tiles" style="grid-template-columns:repeat(auto-fill,minmax(52px,1fr))">${CAT_ICONS.map(ic => `<label aria-label="${ic}"><input type="radio" name="icon" value="${ic}" ${ic === icon ? 'checked' : ''}><span class="ico sm" style="--c:${esc(color)}">${svg(ic)}</span></label>`).join('')}</div>
   <div class="fl">Cor</div><div class="swatches">${PALETTE.map(p => `<label style="background:${p}" aria-label="Cor ${p}"><input type="radio" name="color" value="${p}" ${p === color ? 'checked' : ''}></label>`).join('')}</div>
   <div class="err" id="ferr"></div>${fbtns(c && 'delcat', id)}
  </form>`, sh => {
    const f = sh.querySelector('#cf');
    f.addEventListener('change', e => { if (e.target.name === 'color') f.querySelectorAll('.tiles .ico').forEach(el => el.style.setProperty('--c', e.target.value)); });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const row = {name:f.name.value.trim(), type, color:f.querySelector('input[name=color]:checked')?.value || color, icon:f.querySelector('input[name=icon]:checked')?.value || icon};
      save(() => id ? upd('categories', id, row) : ins('categories', row), sh.querySelector('#ferr'));
    });
  });
}

function recSheet(id){
  const r = id ? S.recurring[id] : null, type = r?.type || 'expense';
  openSheet(`<h2>${r ? 'Editar movimento fixo' : 'Novo movimento fixo'}</h2>
  <form id="rf" data-type="${type}">
   ${segType([['expense','Despesa'],['income','Receita']], type)}
   <label class="fl">Descrição<input name="name" required maxlength="60" placeholder="Ex.: Renda, Salário, Netflix" value="${esc(r?.name || '')}" autocomplete="off"></label>
   <label class="amount"><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${r ? esc(toInput(r.amount)) : ''}" aria-label="Valor em euros"><span>€</span></label>
   ${catTiles('expense', type === 'expense' ? r?.category_id : null)}${catTiles('income', type === 'income' ? r?.category_id : null)}
   <div class="fl2"><label class="fl">Conta<select name="acc">${accOpts(r?.account_id)}</select></label>
   <label class="fl">Repete<select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${(r?.freq || 'monthly') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
   <label class="fl">Próxima vez<input type="date" name="next" required value="${esc(r?.next_date || today())}"></label>
   ${r ? `<label class="chk"><input type="checkbox" name="paused" ${r.paused ? 'checked' : ''}> Pôr em pausa</label>` : ''}
   <div class="err" id="ferr"></div>${fbtns(r && 'delrec', id)}
  </form>`, sh => {
    const f = sh.querySelector('#rf');
    f.addEventListener('change', e => { if (e.target.name === 'type') f.dataset.type = e.target.value; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 650,00.'; return; }
      const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe a categoria.'; return; }
      if (!f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const next = f.next.value;
      const row = {name:f.name.value.trim(), type, amount, category_id:c.value, account_id:f.acc.value, freq:f.freq.value, day:Number(next.slice(8, 10)), next_date:next, paused:!!f.paused?.checked};
      save(() => id ? upd('recurring', id, row) : ins('recurring', row), err);
    });
  });
}

function profileSheet(){
  openSheet(`<h2>O meu perfil</h2><form id="pf">
   <label class="fl">Como te chamamos?<input name="name" maxlength="40" value="${esc(S.name)}" autocomplete="given-name" placeholder="O teu nome"></label>
   <p class="note" style="margin-top:-6px">Aparece na saudação do início. Mais tarde, a tua família vai ver este nome nas despesas partilhadas.</p>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn dng" data-act="logout">Terminar sessão</button><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>`, sh => {
    sh.querySelector('#pf').addEventListener('submit', e => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      save(async () => { const {error} = await sb.auth.updateUser({data:{name}}); if (error) throw error; S.name = name; render(); }, sh.querySelector('#ferr'));
    });
  });
}

/* =================== toasts e apagar com "Anular" =================== */
let undoFn = null, toastTimer = null;
function toast(text, undo){
  $('#toastT').textContent = text; undoFn = undo || null;
  $('#toastU').style.display = undo ? '' : 'none';
  $('#toast').classList.add('on'); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 6000);
}
$('#toastU').addEventListener('click', async () => { $('#toast').classList.remove('on'); const f = undoFn; undoFn = null; if (f) try { await f(); } catch (e) { toast(errMsg(e)); } });
async function del(k, id, label){
  const row = {...S[k][id]};
  closeSheet();
  try { await rem(k, id); toast(`${label} apagado`, () => ins(k, row)); }
  catch (e) { toast(errMsg(e)); }
}

/* =================== exportar CSV =================== */
function exportCsv(){
  const qv = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const tipo = {expense:'Despesa', income:'Receita', transfer:'Transferência'};
  const lines = [['Data','Tipo','Valor','Conta','Conta destino','Categoria','Nota'].join(';')];
  for (const t of txList()) {
    const v = (t.type === 'expense' ? -t.amount : t.amount) / 100;
    lines.push([t.date, tipo[t.type], v.toFixed(2).replace('.', ','), accName(t.account_id), t.to_account_id ? accName(t.to_account_id) : '', t.category_id ? catOf(t.category_id).name : '', t.note].map(qv).join(';'));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `movimentos-${today()}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* =================== ações =================== */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'close') return closeSheet();
  if (a === 'mprev' || a === 'mnext') { S.month = shiftMonth(S.month, a === 'mprev' ? -1 : 1); return render(); }
  if (a === 'logout') { closeSheet(); await sb.auth.signOut(); return; }
  if (a === 'reload') { S.state = 'loading'; render(); try { await loadAll(); S.state = 'ready'; } catch { S.state = 'error'; } return render(); }
  if (S.state !== 'ready') return;
  if (a === 'profile') return profileSheet();
  if (a === 'newtx') { if (!accList().length) return toast('Cria primeiro uma conta.'); return txSheet(); }
  if (a === 'edittx') return txSheet(id);
  if (a === 'deltx') return del('txs', id, 'Movimento');
  if (a === 'goacc') { S.f.acc = id; S.f.cat = ''; S.f.type = ''; location.hash = 'movimentos'; return; }
  if (a === 'newacc') return accSheet();
  if (a === 'editacc') return accSheet(id);
  if (a === 'delacc') return del('accounts', id, 'Conta');
  if (a === 'archacc') { const ar = !S.accounts[id].archived; closeSheet(); try { await upd('accounts', id, {archived:ar}); toast(ar ? 'Conta arquivada' : 'Conta reativada'); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'newcat') return catSheet(null, b.dataset.type);
  if (a === 'editcat') return catSheet(id);
  if (a === 'delcat') {
    const n = Object.values(S.txs).filter(t => t.category_id === id).length + Object.values(S.recurring).filter(r => r.category_id === id).length;
    if (n) { $('#ferr').textContent = `Esta categoria tem ${n} ${n === 1 ? 'movimento' : 'movimentos'}. Muda-lhe o nome em vez de a apagar.`; return; }
    return del('categories', id, 'Categoria');
  }
  if (a === 'newrec') return recSheet();
  if (a === 'editrec') return recSheet(id);
  if (a === 'delrec') return del('recurring', id, 'Movimento fixo');
  if (a === 'export') return exportCsv();
  if (a === 'install' && installEvt) { installEvt.prompt(); installEvt = null; return; }
  if (a === 'penok' || a === 'penskip' || a === 'penall') {
    const pend = pending();
    const items = a === 'penall' ? pend.map((p, i) => [p, i]) : [[pend[+b.dataset.i], +b.dataset.i]];
    const vals = items.map(([p, i]) => p && parseAmount($('#pa' + i)?.value ?? toInput(p.r.amount)));
    b.disabled = true;
    try {
      for (let k = 0; k < items.length; k++) {
        const [p] = items[k]; if (!p) continue;
        if (a !== 'penskip') {
          if (!(vals[k] > 0)) { toast(`Valor inválido em ${p.r.name}`); continue; }
          const {data, error} = await sb.from('transactions').upsert({type:p.r.type, amount:vals[k], account_id:p.r.account_id, category_id:p.r.category_id, date:p.date, note:p.r.name, recurring_id:p.r.id}, {onConflict:'recurring_id,date', ignoreDuplicates:true}).select();
          if (error) throw error;
          for (const t of data || []) S.txs[t.id] = t;
        }
        const r = S.recurring[p.r.id], nd = nextOcc(r, p.date);
        if (nd > r.next_date) await upd('recurring', r.id, {next_date:nd});
      }
      toast(a === 'penskip' ? 'Saltado' : 'Confirmado');
      render();
    } catch (er) { toast(errMsg(er)); b.disabled = false; }
  }
});
window.addEventListener('hashchange', () => { if (!uid) return; closeSheet(); render(); window.scrollTo(0, 0); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (uid && route() === 'contas') render(); });
const net = () => { $('#offline').hidden = navigator.onLine; };
window.addEventListener('online', () => { net(); refresh(); });
window.addEventListener('offline', net);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastLoad > 30000) refresh(); });
async function refresh(){ if (!uid || S.state !== 'ready') return; try { await loadAll(); render(); } catch {} }

/* =================== autenticação =================== */
const LOGO = `<span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="12" width="4" height="8" rx="1.5" fill="#4B2E6F" opacity=".45"/><rect x="10" y="8" width="4" height="12" rx="1.5" fill="#4B2E6F" opacity=".7"/><rect x="16" y="4" width="4" height="16" rx="1.5" fill="#4B2E6F"/></svg></span>`;
function showAuth(mode, msg = ''){
  $('#appView').hidden = true; $('#navB').hidden = true; $('#fab').hidden = true;
  const v = $('#authView'); v.hidden = false;
  const titles = {login:'Olá outra vez', signup:'Criar conta', forgot:'Recuperar palavra-passe', reset:'Nova palavra-passe'};
  const intro = {login:'Entra para veres as tuas contas.', signup:'As finanças da casa, no telemóvel e no computador.', forgot:'Enviamos-te um email com um link para escolheres uma nova palavra-passe.', reset:'Escolhe a tua nova palavra-passe.'};
  v.innerHTML = `<div class="box"><div class="hero">${LOGO}<h1>${titles[mode]}</h1><p>${intro[mode]}</p></div>
  <form id="authF" novalidate>
   ${mode === 'signup' ? `<label class="fl">Como te chamamos?<input name="name" autocomplete="given-name" maxlength="40" placeholder="O teu nome"></label>` : ''}
   ${mode !== 'reset' ? `<label class="fl">Email<input name="email" type="email" autocomplete="email" required></label>` : ''}
   ${mode !== 'forgot' ? `<label class="fl">Palavra-passe<input name="pw" type="password" minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required></label>` : ''}
   ${mode === 'signup' || mode === 'reset' ? '<p class="note" style="margin:-8px 0 8px">Pelo menos 8 caracteres.</p>' : ''}
   <div class="err" id="aerr"></div><div class="ok" id="aok">${esc(msg)}</div>
   <div class="fbtn"><button class="btn pri" style="width:100%">${mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : mode === 'forgot' ? 'Enviar email' : 'Guardar palavra-passe'}</button></div>
   <div class="alt">${mode === 'login' ? '<button type="button" class="link" data-mode="signup">Criar conta</button><button type="button" class="link" data-mode="forgot">Esqueci-me da palavra-passe</button>' : mode !== 'reset' ? '<button type="button" class="link" data-mode="login">Já tenho conta</button>' : ''}</div>
  </form></div>`;
  v.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => showAuth(b.dataset.mode)));
  const f = $('#authF');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#aerr'), ok = $('#aok'), btn = f.querySelector('.btn.pri');
    err.textContent = ''; ok.textContent = '';
    const email = f.email?.value.trim(), pw = f.pw?.value;
    if (f.email && !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Escreve um email válido.'; return; }
    if (f.pw && pw.length < (mode === 'login' ? 1 : 8)) { err.textContent = mode === 'login' ? 'Escreve a palavra-passe.' : 'A palavra-passe precisa de pelo menos 8 caracteres.'; return; }
    btn.disabled = true;
    let res;
    try {
      if (mode === 'login') res = await sb.auth.signInWithPassword({email, password:pw});
      else if (mode === 'signup') res = await sb.auth.signUp({email, password:pw, options:{emailRedirectTo:appUrl, data:{name:f.name.value.trim()}}});
      else if (mode === 'forgot') res = await sb.auth.resetPasswordForEmail(email, {redirectTo:appUrl});
      else res = await sb.auth.updateUser({password:pw});
    } catch (ex) { res = {error: ex}; }
    btn.disabled = false;
    if (res.error) { err.textContent = authErr(res.error); return; }
    if (mode === 'signup' && !res.data.session) showAuth('login', 'Conta criada. Abre o email que te enviámos para a confirmar e depois entra aqui.');
    else if (mode === 'forgot') ok.textContent = 'Se existir uma conta com esse email, o link chega dentro de momentos.';
    else if (mode === 'reset') { history.replaceState(null, '', appUrl); const {data} = await sb.auth.getSession(); startApp(data.session, true); }
  });
}
function authErr(e){
  const m = (e.message || '').toLowerCase();
  const detail = e.message ? ` (Detalhe técnico: ${e.message}${e.status ? ', ' + e.status : ''})` : '';
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('load failed')) return 'Não foi possível contactar o Supabase. Confirma o SUPABASE_URL no config.js (deve ser https://xxxx.supabase.co, sem nada depois).' + detail;
  if (m.includes('invalid api key') || m.includes('no api key') || m.includes('apikey')) return 'A chave do Supabase no config.js não é válida. Copia de novo a chave publishable (sb_publishable_…).' + detail;
  if (m.includes('sending') && m.includes('email')) return 'O Supabase não conseguiu enviar o email de confirmação. Desliga "Confirm email" no Supabase (Authentication → Sign In / Providers → Email) e tenta de novo.' + detail;
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'A criação de contas está desligada no Supabase (Authentication → Sign In / Providers → "Allow new users to sign up").' + detail;
  if (m.includes('invalid login')) return 'Email ou palavra-passe errados.';
  if (m.includes('not confirmed')) return 'Ainda não confirmaste o email. Procura a mensagem na caixa de entrada (ou no spam).';
  if (m.includes('already registered')) return 'Já existe uma conta com este email.';
  if (m.includes('rate limit') || e.status === 429) return 'Demasiadas tentativas. Espera uns minutos e tenta de novo.';
  if (m.includes('password')) return 'Esta palavra-passe não é aceite. Usa pelo menos 8 caracteres.';
  return 'Não foi possível concluir.' + (detail || ' Verifica a ligação e tenta de novo.');
}

async function startApp(session, force){
  if (!session) { stopApp(); return showAuth('login'); }
  if (session.user.id === uid && !force) { S.name = session.user.user_metadata?.name || S.name; return; }
  stopApp();
  uid = session.user.id; S.email = session.user.email; S.name = session.user.user_metadata?.name || '';
  $('#authView').hidden = true; $('#appView').hidden = false; $('#navB').hidden = false; $('#fab').hidden = false;
  S.state = 'loading'; render();
  try { await loadAll(); S.state = 'ready'; subscribe(); } catch (e) { S.state = 'error'; }
  render();
}
function stopApp(){
  if (channel) { sb.removeChannel(channel); channel = null; }
  uid = null; Object.assign(S, {accounts:{}, categories:{}, recurring:{}, txs:{}, state:'loading'});
  closeSheet();
}

/* =================== arranque =================== */
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
net();
if (SUPABASE_URL.startsWith('COLA') || SUPABASE_KEY.startsWith('COLA')) {
  const v = $('#authView'); v.hidden = false;
  v.innerHTML = `<div class="box"><div class="hero">${LOGO}<h1>Falta configurar</h1><p>Abre o ficheiro config.js e cola o Project URL e a chave publishable do teu projeto Supabase. Os passos estão no README.</p></div></div>`;
} else {
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || (recovering && event !== 'SIGNED_OUT' && !uid && session)) { showAuth('reset'); return; }
    setTimeout(() => startApp(session), 0);
  });
}
