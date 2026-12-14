import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
const VERSION = '18';
import { TEMPLATES, detectTemplate, matchRule, suggestPattern, niceName, importKey, norm } from './bancos.js';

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
  list:'M4 6h16M4 12h16M4 18h10',
  trend:'M3 17l6-6 4 4 8-8M15 7h6v6',
  chart:'M4 20V10M10 20V4M16 20v-7M22 20H2',
  tag:'M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8zM7.5 7.5h.01',
  users:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 21a6.5 6.5 0 0 1 13 0M16 3.6a4 4 0 0 1 0 7.3M21.5 21a6.5 6.5 0 0 0-4-6'
};
const svg = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || P.dots}"/></svg>`;
const CAT_ICONS = ['cart','home','bolt','car','fork','heart','book','smile','shirt','play','gift','plane','paw','baby','dumbbell','phone','piggy','briefcase','spark','undo','coins','dots'];
const GUESS = [[/super|mercado|compras|mercearia/i,'cart'],[/renda|casa|habita|presta/i,'home'],[/luz|água|agua|gás|gas|net|eletric|contas da casa/i,'bolt'],[/transp|carro|gasol|combust|uber|metro|autocarro|portagem/i,'car'],[/restaur|jantar|almo|café|cafe|comida/i,'fork'],[/saúde|saude|farmác|farmac|médic|medic/i,'heart'],[/educa|escola|livro|curso/i,'book'],[/lazer|diver|cinema|saída|saida/i,'smile'],[/roupa|calçado|calcado/i,'shirt'],[/subscri|netflix|spotify|stream/i,'play'],[/presente|prenda/i,'gift'],[/viage|férias|ferias/i,'plane'],[/animal|cão|cao|gato|pet/i,'paw'],[/beb|filh|criança|crianca/i,'baby'],[/ginás|ginas|desporto|gym/i,'dumbbell'],[/telem|telefone/i,'phone'],[/poupan/i,'piggy'],[/salár|salar|ordenado/i,'briefcase'],[/extra|freela|bónus|bonus|prémio|premio/i,'spark'],[/reembol|devolu/i,'undo']];
const iconOf = c => c?.icon || GUESS.find(([re]) => re.test(c?.name || ''))?.[1] || (c?.type === 'income' ? 'coins' : 'dots');
const KIND_ICON = {bank:'bank', cash:'cash', card:'card', savings:'piggy', meal:'fork', invest:'trend'};
const KIND_COLOR = {bank:'#6C8EEF', cash:'#4FB39A', card:'#9B7EDE', savings:'#E86A92', meal:'#F2A65A', invest:'#2F6BD8'};

const PALETTE = ['#F28C6B','#F5B841','#6C8EEF','#4FB39A','#9B7EDE','#E86A92','#7BC67B','#5BB8D6','#C98B5E','#8E9AAF','#F2A65A','#B07CC6','#3E8E7E','#E0715A','#6FA8DC','#D4A373'];
const DEFAULT_CATS = [
  ['Supermercado','expense','cart','#7BC67B'],['Casa','expense','home','#F28C6B'],['Contas da casa','expense','bolt','#F5B841'],['Transportes','expense','car','#6C8EEF'],
  ['Restauração','expense','fork','#E0715A'],['Saúde','expense','heart','#E86A92'],['Educação','expense','book','#5BB8D6'],['Lazer','expense','smile','#9B7EDE'],
  ['Roupa','expense','shirt','#B07CC6'],['Subscrições','expense','play','#3E8E7E'],['Presentes','expense','gift','#F2A65A'],['Outras despesas','expense','dots','#8E9AAF'],
  ['Salário','income','briefcase','#4FB39A'],['Trabalho extra','income','spark','#F5B841'],['Reembolsos','income','undo','#6FA8DC'],['Outras receitas','income','coins','#C98B5E']
];
const KINDS = {bank:'Conta bancária', cash:'Dinheiro', card:'Cartão de crédito', savings:'Poupança', meal:'Cartão refeição', invest:'Investimento (XTB, aforro…)'};
const FREQ = {weekly:'Todas as semanas', biweekly:'Quinzenal (de 2 em 2 semanas)', monthly:'Todos os meses', quarterly:'Trimestral (de 3 em 3 meses)', semiannual:'Semestral (de 6 em 6 meses)', yearly:'Todos os anos'};
// Quantas vezes por mês, em média (para o efeito mensal dos fixos)
const PER_MONTH = {weekly:52 / 12, biweekly:26 / 12, monthly:1, quarterly:1 / 3, semiannual:1 / 6, yearly:1 / 12};
const ROUTES = [['inicio','Início','home'],['movimentos','Movimentos','list'],['estatisticas','Estatísticas','chart'],['entidades','Entidades','tag'],['investimentos','Investimentos','trend'],['compras','Compras','cart'],['partilhado','Partilhado','users'],['recorrentes','Fixos','repeat'],['contas','Contas','card']];
const MOBILE_NAV = ['inicio','movimentos','compras','partilhado'];
const T = {accounts:'accounts', categories:'categories', recurring:'recurring', txs:'transactions'};
const TS = {splits:'splits', conns:'connections'};
const TT = {...T, ...TS, rules:'import_rules', ents:'entities', vals:'valuations', esh:'entity_shares', lists:'shopping_lists', items:'shopping_items'};

/* =================== estado =================== */
const S = {accounts:{}, categories:{}, recurring:{}, txs:{}, splits:{}, conns:{}, people:{}, shareOk:true, rules:{}, rulesOk:true, ents:{}, entsOk:true, vals:{}, valsOk:true, esh:{}, eshOk:true, lists:{}, items:{}, shopOk:true, recSplitOk:true, year:new Date().getFullYear(), entType:'expense', entCat:'', month: monthKey(today()), f:{q:'', acc:'', cat:'', type:''}, state:'loading', name:'', email:''};
let sb = null, uid = null, channel = null, chartRO = null, lastLoad = 0, installEvt = null, noIconCol = false;
const recovering = location.hash.includes('type=recovery');
const appUrl = location.origin + location.pathname;

/* =================== derivados =================== */
const byCreated = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''));
const accList = all => Object.values(S.accounts).filter(a => all || !a.archived).sort(byCreated);
const catList = type => Object.values(S.categories).filter(c => !type || c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
const txList = () => Object.values(S.txs).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : -byCreated(a, b));
const SHARED_CAT = {id:'__shared', name:'Despesas partilhadas', color:'#8E9AAF'};
const catOf = id => id === '__shared' ? SHARED_CAT : S.categories[id] || {name:'Sem categoria', color:'#8E9AAF'};
const accName = id => S.accounts[id]?.name || 'Conta removida';
const firstName = () => (S.name || '').trim().split(/\s+/)[0];
const initial = () => (firstName() || S.email || '?').charAt(0).toUpperCase();
function balances(){
  const b = {};
  for (const a of Object.values(S.accounts)) b[a.id] = a.initial || 0;
  const add = (id, v) => { b[id] = (b[id] || 0) + v; };
  for (const t of Object.values(S.txs)) {
    if (t.type === 'income' || t.type === 'settle_in') add(t.account_id, t.amount);
    else if (t.type === 'expense' || t.type === 'settle_out') add(t.account_id, -t.amount);
    else if (t.type === 'transfer') { add(t.account_id, -t.amount); add(t.to_account_id, t.amount); }
  }
  return b;
}

/* ---- partilha ---- */
const splitOfTx = t => t?.split_id ? S.splits[t.split_id] || null : null;
// Numa despesa que dividi, só a minha parte conta como despesa minha.
// Pessoas de fora: índices do que cada uma deve e das partes em cada movimento (refeitos em cada render).
let ESH_TX = new Map(), ESH_BAL = new Map();
function indexEsh(){
  ESH_TX = new Map(); ESH_BAL = new Map();
  for (const x of Object.values(S.esh)) {
    if (x.kind === 'share' && x.transaction_id) ESH_TX.set(x.transaction_id, (ESH_TX.get(x.transaction_id) || 0) + x.amount);
    ESH_BAL.set(x.entity_id, (ESH_BAL.get(x.entity_id) || 0) + x.amount);
  }
}
const extOf = txId => Object.values(S.esh).filter(x => x.transaction_id === txId && x.kind === 'share');
const extBal = eid => ESH_BAL.get(eid) || 0;
const myShare = t => {
  if (t.type !== 'expense') return t.amount;
  const s = splitOfTx(t), hh = s && s.kind === 'expense' && s.creditor === uid ? s.amount : 0;
  return Math.max(0, t.amount - hh - (ESH_TX.get(t.id) || 0));
};
// Partes de um fixo dividido, para um valor (o do mês pode ser diferente do habitual: as partes acompanham).
// Por valor (split_mode 'amount'): cada pessoa paga sempre o mesmo, e o resto é meu.
function recParts(r, amount = r.amount){
  if (r.type !== 'expense') return {hh:0, ext:[], mine:amount};
  const raw = (Array.isArray(r.ext_shares) ? r.ext_shares : []).filter(x => x && x.entity_id && x.amount > 0);
  if (r.split_mode === 'amount') {
    const hh = r.split_with ? Number(r.split_amount) || 0 : 0, sum = hh + raw.reduce((s, x) => s + x.amount, 0);
    if (sum <= amount) return {hh, ext:raw.map(x => ({entity_id:x.entity_id, amount:x.amount})), mine:amount - sum, fixed:true};
  }
  const hh = r.split_with && r.split_pct != null ? Math.round(amount * (100 - Number(r.split_pct)) / 100) : 0;
  const ext = raw.map(x => ({entity_id:x.entity_id, amount: r.amount ? Math.round(x.amount * amount / r.amount) : x.amount}));
  return {hh, ext, mine: amount - hh - ext.reduce((s, x) => s + x.amount, 0)};
}
const recNames = r => [...(r.type === 'expense' && r.split_with ? [personFirst(r.split_with)] : []), ...recParts(r).ext.map(x => entName(x.entity_id) || 'alguém')];
const andList = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1];
// Nomes com quem um movimento foi dividido (casa e de fora)
const splitNames = t => { const s = splitOfTx(t), out = []; if (s && s.kind === 'expense' && s.creditor === uid) out.push(personFirst(s.debtor)); for (const x of extOf(t.id)) out.push(entName(x.entity_id) || 'alguém'); return out; };
// Despesas: as minhas e o que pago a outras pessoas (a minha parte do que elas pagaram conta quando lhes pago).
const isExp = t => t.type === 'expense' || t.type === 'settle_out';
// Pagamento ligado a uma pessoa de fora: a entidade é essa pessoa e não se pode trocar.
const extPayOf = t => Object.values(S.esh).some(x => x.transaction_id === t.id && x.kind === 'payment');
// A minha parte de despesas que outras pessoas pagaram.
const owedShares = () => Object.values(S.splits).filter(s => s.kind === 'expense' && s.debtor === uid);
const personName = id => { const p = S.people[id]; return p?.name || (p?.email || '').split('@')[0] || 'Alguém'; };
const personFirst = id => personName(id).split(/\s+/)[0];
const otherOf = c => c.requester === uid ? c.addressee : c.requester;
const friends = () => Object.values(S.conns).filter(c => c.status === 'accepted').map(otherOf).sort((a, b) => personName(a).localeCompare(personName(b), 'pt'));
const connWith = pid => Object.values(S.conns).find(c => otherOf(c) === pid);
const incoming = () => Object.values(S.conns).filter(c => c.status === 'pending' && c.addressee === uid);
const outgoing = () => Object.values(S.conns).filter(c => c.status === 'pending' && c.requester === uid);
function balanceWith(pid){ // > 0: essa pessoa deve-me; < 0: eu devo-lhe
  let b = 0;
  for (const s of Object.values(S.splits)) {
    if (s.creditor === uid && s.debtor === pid) b += s.amount;
    else if (s.creditor === pid && s.debtor === uid) b -= s.amount;
  }
  return b;
}
const splitList = pid => Object.values(S.splits).filter(s => !pid || s.creditor === pid || s.debtor === pid).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : -byCreated(a, b));
const myTxForSplit = sid => Object.values(S.txs).find(t => t.split_id === sid);

function monthTotals(mk){
  let inc = 0, exp = 0;
  for (const t of Object.values(S.txs)) if (monthKey(t.date) === mk) { if (t.type === 'income') inc += t.amount; else if (isExp(t)) exp += myShare(t); }
  return {inc, exp};
}
function nextOcc(r, from){
  const [y, m, d] = from.split('-').map(Number);
  if (r.freq === 'weekly') return iso(new Date(y, m-1, d+7));
  if (r.freq === 'biweekly') return iso(new Date(y, m-1, d+14));
  const months = {quarterly:3, semiannual:6, yearly:12}[r.freq] || 1;
  const t = (m - 1) + months, ny = y + Math.floor(t / 12), nm = t % 12 + 1;
  return clampDate(ny, nm, r.day || d); // mantém o dia do mês (31 passa a 30 ou 28 quando o mês é mais curto)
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
  await Promise.all([loadShared(), loadRules(), loadEnts(), loadVals(), loadEsh(), loadShop(), (async () => {
    // fixos divididos: só se a base de dados já tiver as colunas (v15)
    const {error} = await sb.from('recurring').select('ext_shares').limit(1); S.recSplitOk = !error;
  })(), (async () => {
    // fixos divididos por valor: só se a base de dados já tiver as colunas (v18)
    const [a, b] = await Promise.all([sb.from('recurring').select('split_mode,split_amount').limit(1), sb.from('transactions').select('split_mode').limit(1)]);
    S.recModeOk = !a.error; S.txModeOk = !b.error;
  })()]);
  indexEsh();
  lastLoad = Date.now();
}
// Entidades (Continente, Pingo Doce…): opcionais até a base de dados ser atualizada.
async function loadEsh(){
  try { const r = await fetchAll('entity_shares'); S.esh = Object.fromEntries(r.map(x => [x.id, x])); S.eshOk = true; }
  catch { S.esh = {}; S.eshOk = false; }
}
async function loadVals(){
  try { const r = await fetchAll('valuations'); S.vals = Object.fromEntries(r.map(x => [x.id, x])); S.valsOk = true; }
  catch { S.vals = {}; S.valsOk = false; }
}
async function loadEnts(){
  try { const r = await fetchAll('entities'); S.ents = Object.fromEntries(r.map(x => [x.id, x])); S.entsOk = true; }
  catch { S.ents = {}; S.entsOk = false; }
}
const entOf = id => id ? S.ents[id] || null : null;
const entName = id => entOf(id)?.name || '';
const entList = () => Object.values(S.ents).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
const findEnt = name => { const n = String(name || '').trim().toLowerCase(); return n ? Object.values(S.ents).find(e => e.name.toLowerCase() === n) || null : null; };
const entDatalist = () => `<datalist id="entDL">${entList().map(e => `<option value="${esc(e.name)}"></option>`).join('')}</datalist>`;
// Devolve o id da entidade com este nome, criando-a se ainda não existir.
async function ensureEntity(name, catId){
  name = String(name || '').trim().slice(0, 60);
  if (!name || !S.entsOk) return null;
  const e = findEnt(name);
  if (e) { if (!e.category_id && catId) await upd('ents', e.id, {category_id:catId}); return e.id; }
  return (await ins('ents', {name, category_id:catId || null})).id;
}
// Vários nomes de uma vez (importação): cria as que faltam num só pedido.
async function ensureEntities(items){
  if (!S.entsOk) return () => null;
  const miss = new Map();
  for (const {name, cat} of items) { const n = String(name || '').trim().slice(0, 60); if (n && !findEnt(n) && !miss.has(n.toLowerCase())) miss.set(n.toLowerCase(), {name:n, category_id:cat || null}); }
  if (miss.size) { const {data, error} = await sb.from('entities').insert([...miss.values()]).select(); if (error) throw error; for (const e of data) S.ents[e.id] = e; }
  return n => findEnt(n)?.id || null;
}
// Regras de importação: também opcionais (só existem depois de atualizar a base de dados).
async function loadRules(){
  try { const r = await fetchAll('import_rules'); S.rules = Object.fromEntries(r.map(x => [x.id, x])); S.rulesOk = true; }
  catch { S.rules = {}; S.rulesOk = false; }
}
// A partilha é opcional: se a base de dados ainda não tiver as tabelas, o resto funciona na mesma.
async function loadShared(){
  try {
    const [sp, cn] = await Promise.all([fetchAll('splits'), fetchAll('connections')]);
    S.splits = Object.fromEntries(sp.map(r => [r.id, r]));
    S.conns = Object.fromEntries(cn.map(r => [r.id, r]));
    await loadPeople();
    S.shareOk = true;
  } catch (e) { S.splits = {}; S.conns = {}; S.people = {}; S.shareOk = false; }
}
async function loadPeople(){
  const {data, error} = await sb.from('profiles').select('id,email,name');
  if (error) throw error;
  S.people = Object.fromEntries(data.map(p => [p.id, p]));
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
  // Partilha: as regras de acesso da base de dados só deixam chegar o que te diz respeito.
  for (const [k, table] of Object.entries(TS)) {
    channel.on('postgres_changes', {event:'*', schema:'public', table}, async p => {
      if (p.eventType === 'DELETE') { if (p.old?.id) delete S[k][p.old.id]; }
      else if (p.new?.id) S[k][p.new.id] = p.new;
      if (k === 'conns') try { await loadPeople(); } catch {}
      scheduleRender();
    });
  }
  for (const [k, table] of [['lists','shopping_lists'],['items','shopping_items']]) {
    channel.on('postgres_changes', {event:'*', schema:'public', table}, p => {
      if (p.eventType === 'DELETE') { if (p.old?.id) delete S[k][p.old.id]; } else if (p.new?.id) S[k][p.new.id] = p.new;
      if (route() === 'compras' || k === 'lists') scheduleRender();
    });
  }
  channel.on('postgres_changes', {event:'*', schema:'public', table:'entity_shares', filter:`user_id=eq.${uid}`}, p => {
    if (p.eventType === 'DELETE') { if (p.old?.id) delete S.esh[p.old.id]; } else if (p.new?.id) S.esh[p.new.id] = p.new;
    scheduleRender();
  });
  channel.on('postgres_changes', {event:'*', schema:'public', table:'valuations', filter:`user_id=eq.${uid}`}, p => {
    if (p.eventType === 'DELETE') { if (p.old?.id) delete S.vals[p.old.id]; } else if (p.new?.id) S.vals[p.new.id] = p.new;
    scheduleRender();
  });
  channel.on('postgres_changes', {event:'*', schema:'public', table:'entities', filter:`user_id=eq.${uid}`}, p => {
    if (p.eventType === 'DELETE') { if (p.old?.id) delete S.ents[p.old.id]; } else if (p.new?.id) S.ents[p.new.id] = p.new;
    scheduleRender();
  });
  channel.on('postgres_changes', {event:'*', schema:'public', table:'import_rules', filter:`user_id=eq.${uid}`}, p => {
    if (p.eventType === 'DELETE') { if (p.old?.id) delete S.rules[p.old.id]; } else if (p.new?.id) S.rules[p.new.id] = p.new;
    if (route() === 'contas') scheduleRender();
  });
  channel.on('postgres_changes', {event:'UPDATE', schema:'public', table:'profiles'}, p => { if (p.new?.id && S.people[p.new.id]) { S.people[p.new.id] = p.new; scheduleRender(); } });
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
async function ins(k, row){ const data = await q(k, r => sb.from(TT[k]).insert(r).select().single(), row); S[k][data.id] = data; render(); return data; }
async function upd(k, id, row){ const data = await q(k, r => sb.from(TT[k]).update(r).eq('id', id).select().single(), row); S[k][data.id] = data; render(); return data; }
async function rem(k, id){ const {error} = await sb.from(TT[k]).delete().eq('id', id); if (error) throw error; delete S[k][id]; render(); }

/* =================== render =================== */
const route = () => { const h = location.hash.slice(1); return h === 'importar' || ROUTES.some(r => r[0] === h) ? h : 'inicio'; };
function renderNav(){
  const r = route(), ready = S.state === 'ready';
  const badges = {recorrentes: ready ? pending().length : 0, partilhado: ready ? incoming().length : 0};
  const link = ([k, l, ic]) => `<a class="nl" href="#${k}" ${k === r ? 'aria-current="page"' : ''}>${svg(ic)}<span>${l}</span>${badges[k] ? `<span class="badge" aria-label="${badges[k]} por ver">${badges[k]}</span>` : ''}</a>`;
  $('#navS').innerHTML = ROUTES.map(link).join('');
  const moreBadge = ROUTES.filter(x => !MOBILE_NAV.includes(x[0])).reduce((s, x) => s + (badges[x[0]] || 0), 0);
  $('#navB').innerHTML = ROUTES.filter(x => MOBILE_NAV.includes(x[0])).map(link).join('')
    + `<button class="nl" data-act="more" ${MOBILE_NAV.includes(r) ? '' : 'aria-current="page"'}><svg class="i" viewBox="0 0 24 24" aria-hidden="true" style="stroke-width:3"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg><span>Mais</span>${moreBadge ? `<span class="badge">${moreBadge}</span>` : ''}</button>`;
  $('#whoName').textContent = S.name || 'A minha conta';
  $('#whoAv').textContent = (S.name || S.email || '?').trim().charAt(0).toUpperCase();
  $('#whoEmail').textContent = S.email;
  $('#appVer').textContent = 'Versão ' + VERSION;
}
const monthNav = () => `<div class="mon"><button data-act="mprev" aria-label="Mês anterior"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span>${esc(monthLabel(S.month))}</span><button data-act="mnext" aria-label="Mês seguinte"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
const dot = color => `<span class="dot" style="background:${esc(color)}"></span>`;
// Ícone da categoria num quadrado de cor suave (estilo pêssego)
const ict = (c, big) => `<span class="ict${big ? ' lg' : ''}" style="--c:${esc(c?.color || '#B4A9B9')}">${svg(c ? iconOf(c) : 'dots')}</span>`;
const greet = () => { const h = new Date().getHours(); return h < 6 ? 'Boa noite' : h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite'; };
function txRow(t, showDate){
  const meta = showDate ? `<span class="meta">${esc(shortDate(t.date))}</span>` : '';
  if (t.virtual) { // a minha parte de uma despesa paga por outra pessoa
    const s = t.split;
    return `<button class="r" data-act="splitrow" data-id="${esc(s.id)}">${dot(s.category_color || SHARED_CAT.color)}<span class="t"><strong>${esc(s.description || s.category_name || 'Despesa partilhada')}</strong><span>${esc(`A tua parte, pago por ${personFirst(s.creditor)}`)}</span></span>${meta}<span class="amt">−${esc(fmt(s.amount))}</span></button>`;
  }
  const c = catOf(t.category_id), tf = t.type === 'transfer', st = t.type === 'settle_in', pay = t.type === 'settle_out';
  const sp = splitOfTx(t), split = sp && sp.kind === 'expense' && sp.creditor === uid;
  const en = entName(t.entity_id);
  const title = en || t.note || (tf ? 'Transferência' : st || pay ? 'Acerto de contas' : c.name);
  const extra = [title !== c.name ? c.name : '', en && t.note && t.note.toLowerCase() !== en.toLowerCase() ? t.note : ''].filter(Boolean).join(', ');
  const sub = tf ? `${accName(t.account_id)} → ${accName(t.to_account_id)}`
    : st ? `Recebido em ${accName(t.account_id)}`
    : pay ? [t.category_id ? c.name : 'Pagamento a outra pessoa', accName(t.account_id)].join(', ')
    : splitNames(t).length ? `Dividido com ${andList(splitNames(t))}, a tua parte é ${fmt(myShare(t))}`
    : (extra || accName(t.account_id));
  const sign = t.type === 'income' || t.type === 'settle_in' ? '+' : tf ? '' : '−';
  const cls = t.type === 'income' ? 'in' : (tf || st) ? 'tf' : '';
  return `<button class="r" data-act="edittx" data-id="${esc(t.id)}">${tf ? `<span class="ict" style="--c:#8E86A0">${svg('transfer')}</span>` : st || (pay && !t.category_id) ? `<span class="ict" style="--c:#8E86A0">${svg('users')}</span>` : ict(S.categories[t.category_id])}<span class="t"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span>${meta}<span class="amt ${cls}">${sign}${esc(fmt(t.amount))}</span></button>`;
}
// lista de movimentos com as minhas partes de despesas pagas por outros
const virtualShares = () => owedShares().map(s => ({virtual:true, id:'s-' + s.id, date:s.date, type:'expense', amount:s.amount, note:s.description, category_id:'__shared', created_at:s.created_at, split:s}));
const allRows = () => txList().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : -byCreated(a, b));
const accTable = (accs, bal) => `<table><thead><tr><th>Conta</th><th class="hide-m">Tipo</th><th class="n">Saldo</th></tr></thead><tbody>${accs.map(a => { const v = accValue(a, bal); return `<tr data-act="${isInv(a) ? 'goinv' : 'editacc'}" data-id="${esc(a.id)}" tabindex="0"><td class="${a.archived ? 'arch' : ''}">${esc(a.name)}${a.archived ? ' <span class="lbl">(arquivada)</span>' : ''}</td><td class="hide-m lbl">${esc(isInv(a) ? 'Investimento' : KINDS[a.kind] || '')}</td><td class="n ${v < 0 ? 'neg' : ''}">${esc(fmt(v))}${isInv(a) && invInfo(a.id).gain != null ? `<br><span class="lbl ${invInfo(a.id).gain >= 0 ? 'pos' : 'neg'}">${esc(pctTxt(invInfo(a.id).pct))}</span>` : ''}</td></tr>`; }).join('')}</tbody></table>`;

function render(){
  if (!uid) return;
  renderNav();
  const m = $('#main');
  if (chartRO) { chartRO.disconnect(); chartRO = null; }
  while (ros.length) ros.pop().disconnect();
  indexEsh();
  if (S.state === 'loading') { m.innerHTML = `<div class="status">A carregar os teus dados…</div>`; return; }
  if (S.state === 'error') { m.innerHTML = `<div class="status"><p>Não foi possível carregar os dados.</p><button class="btn pri" data-act="reload">Tentar de novo</button></div>`; return; }
  $('#fab').hidden = route() === 'importar' || route() === 'compras';
  if (!accList(true).length) return renderWelcome(m);
  ({inicio:vInicio, movimentos:vMov, compras:vShop, estatisticas:vStats, entidades:vEnts, investimentos:vInv, partilhado:vPart, contas:vContas, recorrentes:vRec, importar:vImport})[route()](m);
}

function renderWelcome(m){
  m.innerHTML = `<div class="narrow"><div class="top"><div><h1>Primeira conta</h1><p class="sub">Começa pela conta que usas mais, com o saldo que tem hoje.</p></div></div>
  <form id="wf" class="card">
   <label class="fl">Nome da conta<input name="name" required maxlength="60" placeholder="Ex.: Conta à ordem" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo de hoje<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off"></label></div>
   <p class="note" style="margin-top:0">Criamos também as categorias do dia a dia. Podes mudá-las depois em Contas.</p>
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
  const total = accs.reduce((s, a) => s + accValue(a, bal), 0);
  const invTotal = accs.filter(isInv).reduce((s, a) => s + accValue(a, bal), 0);
  const outdated = invOutdated();
  const {inc, exp} = monthTotals(S.month);
  const prev = monthTotals(shiftMonth(S.month, -1));
  const saved = inc - exp;
  const pct = inc ? Math.round(exp / inc * 100) : (exp ? 100 : 0);
  const diff = (now, before, noun) => { if (!before) return `sem ${noun} no mês anterior`; const p = Math.round((now - before) / before * 100); return p === 0 ? 'igual ao mês anterior' : `${p > 0 ? '+' : '−'}${Math.abs(p)}% face ao mês anterior`; };
  const pend = pending();
  const byCat = {};
  for (const t of Object.values(S.txs)) if (isExp(t) && monthKey(t.date) === S.month) { const v = myShare(t); if (v) byCat[t.category_id] = (byCat[t.category_id] || 0) + v; }
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  const recent = allRows().slice(0, 8);
  const fr = friends();
  const byEnt = {};
  for (const t of Object.values(S.txs)) if (isExp(t) && t.entity_id && S.ents[t.entity_id] && monthKey(t.date) === S.month) byEnt[t.entity_id] = (byEnt[t.entity_id] || 0) + myShare(t);
  const todoN = todoCount();
  const xOpen = S.eshOk ? extPeople().filter(id => extBal(id)) : [];
  const topEnts = Object.entries(byEnt).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  m.innerHTML = `
  <div class="top hello"><div><h1>${greet()}${S.name ? `, ${esc(firstName())}` : ''}</h1><p class="sub">${esc(cap(longToday()))}</p></div>${monthNav()}</div>
  <section class="hero">
   <div class="hl"><div class="k">${S.month === monthKey(today()) ? `Este mês ${saved < 0 ? 'gastaste a mais' : 'já poupaste'}` : `Em ${monthName(S.month)} ${saved < 0 ? 'gastaste a mais' : 'poupaste'}`}</div>
    <div class="big num">${esc(fmt(Math.abs(saved)))}</div>
    <div class="meter ${pct > 100 ? 'over' : ''}" aria-hidden="true"><i style="width:${Math.min(100, pct)}%"></i></div>
    <p>${inc ? `Gastaste ${pct}% do que entrou.` : 'Ainda não entrou dinheiro este mês.'}</p></div>
   <div class="hr">
    <div class="io"><span class="ic in">${svg('down')}</span><span class="t"><span>Entrou</span><small>${esc(diff(inc, prev.inc, 'receitas'))}</small></span><b class="num">${esc(fmt(inc))}</b></div>
    <div class="io"><span class="ic out">${svg('up')}</span><span class="t"><span>Saiu</span><small>${esc(diff(exp, prev.exp, 'despesas'))}</small></span><b class="num">${esc(fmt(exp))}</b></div>
   </div>
  </section>
  ${outdated.length ? `<section class="card pend" style="margin-top:12px"><div class="hd"><div><h2>Valor dos investimentos</h2><p class="csub">Regista quanto valiam a ${esc(shortDate(lastDayPrevMonth()))}, para veres o ganho ou a perda do mês.</p></div><a class="link" href="#investimentos">Ver investimentos</a></div>
   <div class="fbtn" style="justify-content:flex-start;margin:0">${outdated.map(a => `<button class="btn sm pri" data-act="newval" data-id="${esc(a.id)}">${esc(a.name)}</button>`).join('')}</div></section>` : ''}
  ${pendHtml(pend)}
  <div class="sech"><h2>As tuas contas</h2><span class="lbl">Total <b class="num ${total < 0 ? 'neg' : ''}">${esc(fmt(total))}</b></span></div>
  <div class="accs">${accs.map(a => { const v = accValue(a, bal); return `<button class="acard" data-act="${isInv(a) ? 'goinv' : 'accmov'}" data-id="${esc(a.id)}"><span class="ict lg" style="--c:${esc(KIND_COLOR[a.kind] || '#6C8EEF')}">${svg(KIND_ICON[a.kind] || 'bank')}</span><strong>${esc(a.name)}</strong><span class="lbl">${esc(isInv(a) ? 'Investimento' : KINDS[a.kind] || '')}</span><b class="num ${v < 0 ? 'neg' : ''}">${esc(fmt(v))}</b></button>`; }).join('')}<button class="acard add" data-act="newacc"><span class="ict lg" style="--c:#8E86A0">${svg('plus')}</span><strong>Nova conta</strong></button></div>
  <div class="grid g2">
   <section class="card"><h2>Para onde foi o dinheiro</h2><p class="csub">Despesas de ${esc(monthName(S.month))} por categoria</p>
    ${cats.length ? `<div class="bars">${cats.map(([id, v]) => { const c = catOf(id); return `<div class="bar"><div class="bh">${dot(c.color)}<span class="nm">${esc(c.name)}</span><b class="num" style="font-weight:400">${esc(fmt(v))}</b><small>${Math.round(v / exp * 100)}%</small></div><div class="tr"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div></div>`; }).join('')}</div>` : `<div class="empty">Sem despesas neste mês.</div>`}
   </section>
   <section class="card"><h2>Últimos 6 meses</h2><p class="csub">Dinheiro que entrou e saiu em cada mês</p><div class="fig"><svg id="ch6" role="img" aria-label="Dinheiro que entrou e saiu nos últimos seis meses"></svg></div>
    <div class="legend"><span><i style="background:#3E9A6A"></i>Entrou</span><span><i style="background:#C3A6E0"></i>Saiu</span></div></section>
  </div>
  <div class="grid g21">
   <section class="card"><div class="hd"><div><h2>Movimentos recentes</h2><p class="csub">Os últimos registos, de todas as contas</p></div><a class="link" href="#movimentos">Ver todos</a></div>
    ${recent.length ? `<div class="rows">${recent.map(t => txRow(t, true)).join('')}</div>` : `<div class="empty">Ainda não há movimentos. Usa “Novo movimento” para registar o primeiro.</div>`}</section>
   <div style="display:grid;gap:12px;align-content:start">
    ${todoN ? `<section class="card todo-card"><div class="hd"><div><h2>Por classificar</h2><p class="csub">${todoN} ${todoN === 1 ? 'movimento sem' : 'movimentos sem'} categoria ou entidade. Classificá-los melhora as estatísticas.</p></div><a class="btn sm" href="#movimentos" data-act="gotodo">Classificar</a></div></section>` : ''}
    ${topEnts.length ? `<section class="card"><div class="hd"><div><h2>Onde gastaste mais</h2><p class="csub">Entidades com mais despesa em ${esc(monthName(S.month))}</p></div><a class="link" href="#entidades">Ver o ano</a></div>
     <div class="rows">${topEnts.map(([eid, v]) => `<button class="r" data-act="editent" data-id="${esc(eid)}"><span class="t"><strong>${esc(entName(eid))}</strong></span><span class="amt">${esc(fmt(v))}</span></button>`).join('')}</div></section>` : ''}
    ${fr.length || xOpen.length ? `<section class="card"><div class="hd"><div><h2>Partilhado</h2><p class="csub">Quem deve a quem</p></div><a class="link" href="#partilhado">Ver</a></div>
     <div class="rows">${fr.map(p => { const b = balanceWith(p); return `<a class="r" href="#partilhado" style="text-decoration:none;color:inherit"><span class="t"><strong>${esc(personName(p))}</strong></span><span class="amt ${b > 0 ? 'in' : b < 0 ? 'neg' : 'tf'}">${b > 0 ? 'deve-te ' + esc(fmt(b)) : b < 0 ? 'deves ' + esc(fmt(-b)) : 'contas certas'}</span></a>`; }).join('')}
     ${xOpen.map(id => { const b = extBal(id); return `<button class="r" data-act="exthist" data-id="${esc(id)}"><span class="t"><strong>${esc(entName(id))}</strong></span><span class="amt ${b > 0 ? 'in' : 'neg'}">${b > 0 ? 'deve-te ' + esc(fmt(b)) : 'deves ' + esc(fmt(-b))}</span></button>`; }).join('')}</div></section>` : ''}
   </div>
  </div>`;
  const s = $('#ch6');
  const data = Array.from({length:6}, (_, i) => shiftMonth(S.month, i - 5)).map(mk => ({mk, ...monthTotals(mk)}));
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    const top = 8, bot = 24, ch = H - top - bot;
    const mx = Math.max(1, ...data.map(d => Math.max(d.inc, d.exp)));
    const gw = W / 6, bw = Math.max(5, Math.min(16, gw * 0.22));
    let out = '';
    for (let g = 1; g <= 3; g++) { const y = top + ch - ch * g / 3; out += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#EEEEF0"/>`; }
    out += `<line x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}" stroke="#D9DADE"/>`;
    data.forEach((d, i) => {
      const cx = gw * i + gw / 2, hi = d.inc / mx * ch, he = d.exp / mx * ch, cur = d.mk === S.month;
      out += `<rect x="${cx - bw - 1.5}" y="${top + ch - hi}" width="${bw}" height="${hi}" rx="2" fill="#3E9A6A"><title>Entrou ${esc(fmt(d.inc))}</title></rect>`;
      out += `<rect x="${cx + 1.5}" y="${top + ch - he}" width="${bw}" height="${he}" rx="2" fill="#C3A6E0"><title>Saiu ${esc(fmt(d.exp))}</title></rect>`;
      out += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="12" fill="${cur ? '#1F2328' : '#6B7078'}" font-weight="${cur ? 600 : 400}">${esc(monthShort(d.mk))}</text>`;
    });
    s.innerHTML = out;
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(s);
}

// O que falta classificar num movimento (transferências e acertos não precisam de categoria).
function missingOf(t){
  if (t.virtual || t.type === 'transfer' || t.type === 'settle_in') return [];
  const m = [];
  if (!t.category_id) m.push('categoria');
  if (S.entsOk && !t.entity_id) m.push('entidade');
  return m;
}
const missLabel = m => m.length === 2 ? 'Falta categoria e entidade' : `Falta ${m[0]}`;
const todoCount = () => Object.values(S.txs).filter(t => missingOf(t).length).length;
const movSpan = () => S.f.span || 'month';
const movNav = () => {
  const sp = movSpan();
  if (sp === 'all') return '';
  const label = sp === 'year' ? S.month.slice(0, 4) : monthLabel(S.month);
  return `<div class="mon"><button data-act="mprev" aria-label="Anterior"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span>${esc(label)}</span><button data-act="mnext" aria-label="Seguinte"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>`;
};
S.sel = new Set();

function vMov(m){
  if (!$('#movShell')) {
    m.innerHTML = `<div id="movShell"><div class="top"><div><h1>Movimentos</h1><p class="sub">Tudo o que entrou e saiu. Os que estão por classificar aparecem assinalados.</p></div><div class="fbtn" style="margin:0"><a class="btn" href="#importar">Importar extrato</a><div id="movMon"></div></div></div>
    <div class="filters">
     <input id="fq" type="search" placeholder="Procurar por entidade, nota, categoria ou texto do banco" aria-label="Procurar">
     <button class="btn only-sm" data-act="togglef" id="ftog">Filtros</button>
     <div class="moref" id="moref">
     <select id="fspan" aria-label="Período"><option value="month">Por mês</option><option value="year">Por ano</option><option value="all">Tudo</option></select>
     <select id="ftype" aria-label="Tipo"><option value="">Todos os tipos</option><option value="expense">Despesas</option><option value="income">Receitas</option><option value="transfer">Transferências e acertos</option></select>
     <select id="fst" aria-label="Estado"><option value="">Classificados e por classificar</option><option value="todo">Só por classificar</option><option value="ok">Só classificados</option></select>
     <select id="facc" aria-label="Conta"></select><select id="fcat" aria-label="Categoria"></select><select id="fent" aria-label="Entidade"></select>
     <input id="fmin" inputmode="decimal" placeholder="Valor mínimo (€)" aria-label="Valor mínimo" style="flex:0 1 150px">
     </div>
    </div>
    <div class="sum" id="msum"></div><div id="mbulk"></div><div id="mlist"></div></div>`;
    $('#fq').value = S.f.q; $('#ftype').value = S.f.type; $('#fspan').value = movSpan(); $('#fst').value = S.f.st || ''; $('#fmin').value = S.f.min || '';
    $('#fq').addEventListener('input', e => { S.f.q = e.target.value; fillMov(); });
    $('#fmin').addEventListener('input', e => { S.f.min = e.target.value; fillMov(); });
    for (const [id, k] of [['ftype','type'],['facc','acc'],['fcat','cat'],['fent','ent'],['fspan','span'],['fst','st']]) $('#' + id).addEventListener('change', e => { S.f[k] = e.target.value; S.sel.clear(); fillMov(); });
  }
  fillMov();
}

function movList(){
  const qs = S.f.q.trim().toLowerCase(), sp = movSpan(), min = parseAmount(S.f.min);
  const list = allRows().filter(t => (sp === 'all' || (sp === 'year' ? t.date.slice(0, 4) === S.month.slice(0, 4) : monthKey(t.date) === S.month))
    && (!S.f.type || t.type === S.f.type || (S.f.type === 'expense' && t.type === 'settle_out') || (S.f.type === 'transfer' && t.type === 'settle_in'))
    && (!S.f.acc || (!t.virtual && (t.account_id === S.f.acc || t.to_account_id === S.f.acc)))
    && (!S.f.cat || t.category_id === S.f.cat)
    && (!S.f.ent || t.entity_id === S.f.ent)
    && (!S.f.st || (S.f.st === 'todo') === (missingOf(t).length > 0))
    && (!(min > 0) || t.amount >= min)
    && (!qs || (t.note || '').toLowerCase().includes(qs) || catOf(t.category_id).name.toLowerCase().includes(qs) || entName(t.entity_id).toLowerCase().includes(qs) || (t.bank_desc || '').toLowerCase().includes(qs)));
  const dir = S.f.dir === 'asc' ? 1 : -1;
  if (S.f.sort === 'amount') list.sort((a, b) => (a.amount - b.amount) * dir);
  else if (S.f.dir === 'asc') list.reverse();
  return list;
}

function fillMov(){
  $('#movMon').innerHTML = movNav();
  const nf = ['type','acc','cat','ent','st','min'].filter(k => S.f[k]).length + (movSpan() !== 'month' ? 1 : 0);
  $('#ftog').textContent = nf ? `Filtros (${nf})` : 'Filtros';
  $('#facc').innerHTML = `<option value="">Todas as contas</option>` + accList(true).map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  $('#facc').value = S.f.acc;
  $('#fcat').innerHTML = `<option value="">Todas as categorias</option>` + catList().map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  $('#fcat').value = S.f.cat;
  const fe = $('#fent'); fe.hidden = !S.entsOk || !entList().length;
  fe.innerHTML = `<option value="">Todas as entidades</option>` + entList().map(e => `<option value="${esc(e.id)}">${esc(e.name)}</option>`).join('');
  fe.value = S.f.ent || '';
  const list = movList(), sp = movSpan();
  let inc = 0, exp = 0, todo = 0;
  for (const t of list) { if (t.type === 'income') inc += t.amount; else if (isExp(t)) exp += myShare(t); if (missingOf(t).length) todo++; }
  const where = sp === 'all' ? '' : sp === 'year' ? ` em ${S.month.slice(0, 4)}` : ` em ${monthName(S.month)}`;
  $('#msum').innerHTML = `<span>${list.length} ${list.length === 1 ? 'movimento' : 'movimentos'}${esc(where)}</span><span>Entrou <b class="num">${esc(fmt(inc))}</b></span><span>Saiu <b class="num">${esc(fmt(exp))}</b></span>${todo && S.f.st !== 'todo' ? `<button class="link warnlink" data-act="showtodo">${todo} por classificar</button>` : ''}`;
  for (const id of [...S.sel]) if (!S.txs[id]) S.sel.delete(id);
  renderBulk();
  if (!list.length) { $('#mlist').innerHTML = `<div class="card empty" style="margin-top:12px;padding:14px 16px">Nada encontrado${esc(where)}${S.f.st === 'todo' ? ': está tudo classificado' : ''}.</div>`; return; }
  const arrow = k => S.f.sort === k || (!S.f.sort && k === 'date') ? (S.f.dir === 'asc' ? ' ↑' : ' ↓') : '';
  const shown = list.slice(0, 500);
  $('#mlist').innerHTML = `<div class="card tcard"><table class="txt"><thead><tr><th class="ck"><input type="checkbox" id="selAll" aria-label="Selecionar todos" ${shown.filter(t => !t.virtual).every(t => S.sel.has(t.id)) ? 'checked' : ''}></th><th><button class="th" data-act="sort" data-k="date">Data${arrow('date')}</button></th><th>Descrição</th><th class="hide-m">Categoria</th><th class="hide-m">Conta</th><th class="n"><button class="th" data-act="sort" data-k="amount">Valor${arrow('amount')}</button></th></tr></thead>
   <tbody>${shown.map(txTr).join('')}</tbody></table></div>${list.length > 500 ? `<p class="note">A mostrar os primeiros 500 de ${list.length}. Usa os filtros para ver os restantes.</p>` : ''}`;
}

function txTr(t){
  const miss = missingOf(t);
  const sign = t.type === 'income' || t.type === 'settle_in' ? '+' : t.type === 'transfer' ? '' : '−';
  const cls = t.type === 'income' ? 'in' : (t.type === 'transfer' || t.type === 'settle_in') ? 'tf' : '';
  let title, sub, cat, acc;
  if (t.virtual) {
    const s = t.split; title = s.description || s.category_name || 'Despesa partilhada'; sub = `A tua parte, pago por ${personFirst(s.creditor)}`; cat = s.category_name || SHARED_CAT.name; acc = '—';
  } else {
    const c = catOf(t.category_id), en = entName(t.entity_id), sp = splitOfTx(t), split = sp && sp.kind === 'expense' && sp.creditor === uid;
    title = en || t.note || (t.type === 'transfer' ? 'Transferência' : /^settle/.test(t.type) ? 'Acerto de contas' : (t.bank_desc || (t.category_id ? c.name : 'Sem descrição')));
    sub = [en && t.note && t.note.toLowerCase() !== en.toLowerCase() ? t.note : '', splitNames(t).length ? `dividido com ${andList(splitNames(t))}, a tua parte é ${fmt(myShare(t))}` : '', !en && !t.note ? '' : (t.bank_desc && t.bank_desc !== title ? t.bank_desc : '')].filter(Boolean).join(' · ').replace(/ · /g, ', ');
    cat = t.type === 'transfer' ? '' : t.type === 'settle_in' ? 'Acerto' : t.category_id ? c.name : '';
    acc = t.type === 'transfer' ? `${accName(t.account_id)} → ${accName(t.to_account_id)}` : accName(t.account_id);
  }
  const color = t.virtual ? (t.split.category_color || SHARED_CAT.color) : t.category_id ? catOf(t.category_id).color : '#D0D3D8';
  return `<tr class="${miss.length ? 'todo' : ''}" data-act="${t.virtual ? 'splitrow' : 'edittx'}" data-id="${esc(t.virtual ? t.split.id : t.id)}" tabindex="0">
   <td class="ck">${t.virtual ? '' : `<input type="checkbox" data-sel="${esc(t.id)}" aria-label="Selecionar" ${S.sel.has(t.id) ? 'checked' : ''}>`}</td>
   <td class="dt num">${esc(shortDate(t.date))}${movSpan() !== 'month' ? ` <span class="lbl">${t.date.slice(2, 4)}</span>` : ''}</td>
   <td class="ds"><div><strong>${esc(title)}</strong>${miss.length ? ` <span class="flag">${esc(missLabel(miss))}</span>` : ''}</div>${sub ? `<div class="lbl sm1">${esc(sub)}</div>` : ''}<div class="mmeta lbl">${esc([shortDate(t.date), cat, acc !== '—' ? acc : ''].filter(Boolean).join(', '))}</div></td>
   <td class="hide-m">${cat ? `${dot(color)} ${esc(cat)}` : t.type === 'transfer' ? '<span class="lbl">Transferência</span>' : '<span class="lbl">—</span>'}</td>
   <td class="hide-m lbl">${esc(acc)}</td>
   <td class="n amt ${cls}">${sign}${esc(fmt(t.amount))}</td></tr>`;
}

function renderBulk(){
  const box = $('#mbulk'); if (!box) return;
  const n = S.sel.size;
  if (!n) { box.innerHTML = ''; return; }
  const keepCat = $('#bkCat')?.value || '', keepEnt = $('#bkEnt')?.value || '';
  const catOptsAll = catOpts(['expense','income'], keepCat);
  box.innerHTML = `<div class="bulk"><b>${n} ${n === 1 ? 'selecionado' : 'selecionados'}</b>
   <select id="bkCat" aria-label="Categoria a aplicar"><option value="">Categoria (manter)</option>${catOptsAll}</select>
   ${S.entsOk ? `<input id="bkEnt" list="entDL" maxlength="60" placeholder="Entidade (manter)" value="${esc(keepEnt)}" aria-label="Entidade a aplicar" autocomplete="off">${entDatalist()}` : ''}
   <button class="btn sm pri" data-act="bulkapply">Aplicar</button><button class="btn sm" data-act="bulkclear">Limpar seleção</button></div>`;
}

async function bulkApply(btn){
  const ids = [...S.sel].filter(id => S.txs[id]), cat = $('#bkCat').value, en = ($('#bkEnt')?.value || '').trim();
  if (!cat && !en) { toast('Escolhe uma categoria ou escreve uma entidade.'); return; }
  btn.disabled = true;
  try {
    const entId = en ? await ensureEntity(en, cat || null) : null;
    const ct = cat ? S.categories[cat].type : null;
    const withCat = cat ? ids.filter(id => ct === 'expense' ? isExp(S.txs[id]) : S.txs[id].type === ct) : [];
    const rest = ids.filter(id => !withCat.includes(id));
    const run = async (list, patch) => {
      for (let k = 0; k < list.length; k += 100) {
        const part = list.slice(k, k + 100);
        const {error} = await sb.from('transactions').update(patch).in('id', part); if (error) throw error;
        for (const id of part) Object.assign(S.txs[id], patch);
      }
    };
    const entOk = id => !extPayOf(S.txs[id]) && S.txs[id].type !== 'transfer' && S.txs[id].type !== 'settle_in';
    if (withCat.length) { await run(withCat.filter(entOk), {category_id:cat, ...(entId ? {entity_id:entId} : {})}); await run(withCat.filter(id => !entOk(id)), {category_id:cat}); }
    if (entId && rest.length) await run(rest.filter(entOk), {entity_id:entId});
    const skipped = cat ? rest.length : 0;
    S.sel.clear(); render();
    toast(`${ids.length - (entId ? 0 : skipped)} ${ids.length === 1 ? 'movimento atualizado' : 'movimentos atualizados'}${skipped ? `. A categoria não se aplicou a ${skipped} (${ct === 'expense' ? 'não são despesas' : 'não são receitas'})` : ''}`);
  } catch (e) { btn.disabled = false; toast(errMsg(e)); }
}
document.addEventListener('change', e => {
  if (e.target.matches('input[data-sel]')) { const id = e.target.dataset.sel; e.target.checked ? S.sel.add(id) : S.sel.delete(id); renderBulk(); const all = $('#selAll'); if (all) all.checked = [...document.querySelectorAll('input[data-sel]')].every(x => x.checked); }
  if (e.target.id === 'selAll') { document.querySelectorAll('input[data-sel]').forEach(x => { x.checked = e.target.checked; e.target.checked ? S.sel.add(x.dataset.sel) : S.sel.delete(x.dataset.sel); }); renderBulk(); }
});

function vContas(m){
  const bal = balances(), all = accList(true);
  const counts = {}; for (const t of Object.values(S.txs)) counts[t.category_id] = (counts[t.category_id] || 0) + 1;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const total = accList().reduce((s, a) => s + accValue(a, bal), 0);
  m.innerHTML = `<div class="top"><div><h1>Contas e categorias</h1><p class="sub">As tuas contas, as categorias dos movimentos e as definições.</p></div><button class="btn pri" data-act="newacc">${svg('plus')}Nova conta</button></div>
  <section class="card"><div class="hd"><div><h2>Contas</h2><p class="csub">Toca numa conta para a editar. Total das contas ativas: <span class="num" style="color:var(--ink)">${esc(fmt(total))}</span></p></div></div>${accTable(all, bal)}</section>
  <div class="grid g2">${['expense','income'].map(type => `<section class="card"><div class="hd"><div><h2>${type === 'expense' ? 'Categorias de despesa' : 'Categorias de receita'}</h2><p class="csub">${catList(type).length} categorias</p></div><button class="btn sm" data-act="newcat" data-type="${type}">${svg('plus')}Adicionar</button></div>
   <div class="rows">${catList(type).map(c => `<button class="r" data-act="editcat" data-id="${esc(c.id)}">${dot(c.color)}<span class="t"><strong>${esc(c.name)}</strong></span><span class="meta" style="display:inline">${counts[c.id] ? counts[c.id] + (counts[c.id] === 1 ? ' movimento' : ' movimentos') : ''}</span></button>`).join('') || '<div class="empty">Sem categorias.</div>'}</div></section>`).join('')}</div>
  <div class="grid" style="margin-top:12px">${vRules()}</div>
  <div class="grid g2">
   <section class="card"><h2>Cópia de segurança</h2><p class="csub">Descarrega todos os movimentos num ficheiro que abre no Excel ou no Google Sheets.</p><button class="btn" data-act="export">Descarregar CSV</button></section>
   <section class="card"><h2>Perfil e telemóvel</h2><p class="csub">Sessão iniciada como ${esc(S.email)}.</p>
    <div class="fbtn" style="justify-content:flex-start;margin:0 0 10px"><button class="btn sm" data-act="profile">Mudar o nome</button><button class="btn sm" data-act="logout">Terminar sessão</button>${installEvt && !standalone ? '<button class="btn sm pri" data-act="install">Instalar aplicação</button>' : ''}</div>
    <p class="note">Versão ${VERSION}.</p>
    ${standalone ? '<p class="note">Estás a usar a aplicação instalada.</p>' : '<p class="note">Para instalar no iPhone: no Safari, Partilhar e depois “Adicionar ao ecrã principal”. No Android: menu ⋮ do Chrome e “Instalar aplicação”.</p>'}</section>
  </div>`;
}

function vRec(m){
  const list = Object.values(S.recurring).sort((a, b) => (a.next_date || '').localeCompare(b.next_date || ''));
  let monthly = 0; for (const r of list) if (!r.paused) monthly += (r.type === 'income' ? r.amount : -recParts(r).mine) * (PER_MONTH[r.freq] || 1);
  const pend = pending(), pendIds = new Set(pend.map(p => p.r.id));
  m.innerHTML = `<div class="top"><div><h1>Movimentos fixos</h1><p class="sub">Renda, salário, subscrições. Quando chega a data, pedem confirmação aqui e no Início.</p></div><button class="btn pri" data-act="newrec">${svg('plus')}Novo fixo</button></div>
  ${pend.length ? `<div style="margin:-12px 0 12px">${pendHtml(pend)}</div>` : ''}
  ${list.length ? `<section class="card"><div class="hd"><div><h2>Fixos ativos e em pausa</h2><p class="csub">Efeito médio por mês (só a tua parte nos divididos): <span class="num" style="color:var(--ink)">${monthly > 0 ? '+' : ''}${esc(fmt(Math.round(monthly)))}</span></p></div></div>
  <div class="rows">${list.map(r => `<button class="r" data-act="editrec" data-id="${esc(r.id)}">${dot(catOf(r.category_id).color)}<span class="t"><strong>${esc(r.name)}</strong>${pendIds.has(r.id) ? ' <span class="flag">por confirmar</span>' : ''}<span>${r.paused ? 'Em pausa' : `${esc(FREQ[r.freq])}, o próximo a ${esc(shortDate(r.next_date))}`}${recNames(r).length ? `, dividido com ${esc(andList(recNames(r)))}` : ''}</span></span><span class="amt ${r.type === 'income' ? 'in' : ''}">${r.type === 'income' ? '+' : '−'}${esc(fmt(r.amount))}${recNames(r).length ? `<small>a tua parte ${esc(fmt(recParts(r).mine))}</small>` : ''}</span></button>`).join('')}</div></section>`
  : `<div class="card empty" style="padding:14px 16px">Ainda não tens movimentos fixos. Começa pela renda ou pelo salário.</div>`}`;
}

function vPart(m){
  const fr = friends(), inc = incoming(), out = outgoing();
  const pf = S.f.person && fr.includes(S.f.person) ? S.f.person : '';
  const hist = splitList(pf).filter(s => !S.f.pkind || s.kind === S.f.pkind);
  m.innerHTML = `<div class="top"><div><h1>Partilhado</h1><p class="sub">Despesas divididas com quem vive contigo e com pessoas de fora, e quem deve a quem.</p></div>${S.shareOk ? `<button class="btn pri" data-act="addperson">${svg('plus')}Adicionar pessoa</button>` : ''}</div>
  ${!S.shareOk ? `<section class="card"><h2>Falta atualizar a base de dados</h2><p class="csub">Para usar a partilha, corre outra vez o ficheiro supabase/schema.sql no SQL Editor do Supabase. Não apaga nada do que já tens.</p></section>` : `
  ${inc.length ? `<section class="card" style="margin-bottom:12px"><h2>Pedidos para partilhar <span class="badge">${inc.length}</span></h2><p class="csub">Estas pessoas querem dividir despesas contigo.</p>
   <div class="rows">${inc.map(c => `<div class="r"><span class="t"><strong>${esc(personName(c.requester))}</strong><span>${esc(S.people[c.requester]?.email || '')}</span></span><button class="btn sm" data-act="decline" data-id="${esc(c.id)}">Recusar</button><button class="btn sm pri" data-act="accept" data-id="${esc(c.id)}">Aceitar</button></div>`).join('')}</div></section>` : ''}
  ${!fr.length && !inc.length ? `<section class="card"><h2>Ainda não partilhas despesas com ninguém</h2><p class="csub">Adiciona uma pessoa pelo email com que ela criou conta nesta aplicação. Quando ela aceitar, já podes dividir despesas, por exemplo as compras do supermercado, ao registá-las.</p><button class="btn pri" data-act="addperson">${svg('plus')}Adicionar pessoa</button></section>` : ''}
  ${fr.length ? `<div class="stats people">${fr.map(p => { const b = balanceWith(p), n = splitList(p).filter(s => s.kind === 'expense').length; return `<div class="card stat"><div class="k">${esc(personName(p))}</div>
    <div class="v ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}">${b ? esc(fmt(Math.abs(b))) : 'Contas certas'}</div>
    <div class="h">${b > 0 ? `${esc(personFirst(p))} deve-te este valor` : b < 0 ? `Deves este valor a ${esc(personFirst(p))}` : 'Ninguém deve nada'}${n ? `, ${n} ${n === 1 ? 'despesa dividida' : 'despesas divididas'}` : ''}</div>
    <div class="fbtn" style="justify-content:flex-start;margin-top:10px">${b ? `<button class="btn sm pri" data-act="settle" data-id="${esc(p)}">Acertar contas</button>` : `<button class="btn sm dng" data-act="unlink" data-id="${esc(p)}">Deixar de partilhar</button>`}</div></div>`; }).join('')}</div>` : ''}
  ${out.length ? `<section class="card" style="margin-top:12px"><h2>À espera de resposta</h2><div class="rows">${out.map(c => `<div class="r"><span class="t"><strong>${esc(personName(c.addressee))}</strong><span>${esc(S.people[c.addressee]?.email || '')}</span></span><button class="btn sm" data-act="decline" data-id="${esc(c.id)}">Cancelar pedido</button></div>`).join('')}</div></section>` : ''}
  ${fr.length ? `<section class="card" style="margin-top:12px"><div class="hd"><div><h2>Histórico</h2><p class="csub">A verde, o que ficam a dever-te. A vermelho, o que ficas a dever.</p></div>
    <span class="fbtn" style="margin:0"><select class="pick" data-act-change="pkind" aria-label="Tipo"><option value="">Despesas e acertos</option><option value="expense" ${S.f.pkind === 'expense' ? 'selected' : ''}>Só despesas divididas</option><option value="settlement" ${S.f.pkind === 'settlement' ? 'selected' : ''}>Só acertos</option></select>
    ${fr.length > 1 ? `<select class="pick" data-act-change="person" aria-label="Pessoa"><option value="">Todas as pessoas</option>${fr.map(p => `<option value="${esc(p)}" ${p === pf ? 'selected' : ''}>${esc(personName(p))}</option>`).join('')}</select>` : ''}</span></div>
    ${hist.length ? `<div class="rows">${hist.map(sharedRow).join('')}</div>` : `<div class="empty">${S.f.pkind ? 'Nada com este filtro.' : 'Ainda não há despesas divididas. Ao registar uma despesa, escolhe “Dividir com”.'}</div>`}</section>` : ''}`}${extSection()}`;
  m.querySelector('[data-act-change=person]')?.addEventListener('change', e => { S.f.person = e.target.value; render(); });
  m.querySelector('[data-act-change=pkind]')?.addEventListener('change', e => { S.f.pkind = e.target.value; render(); });
}
function sharedRow(s){
  const other = s.creditor === uid ? s.debtor : s.creditor, nm = personFirst(other), mine = s.creditor === uid;
  let title, sub, amt, cls;
  if (s.kind === 'expense') {
    title = s.description || s.category_name || 'Despesa';
    sub = mine ? `Pagaste ${fmt(s.total || s.amount)}, a parte de ${nm} é ${fmt(s.amount)}` : `${nm} pagou ${fmt(s.total || s.amount)}, a tua parte é ${fmt(s.amount)}`;
    amt = (mine ? '+' : '−') + fmt(s.amount); cls = mine ? 'in' : 'neg';
  } else {
    title = 'Acerto de contas';
    sub = mine ? `Pagaste ${fmt(s.amount)} a ${nm}` : `${nm} pagou-te ${fmt(s.amount)}`;
    amt = fmt(s.amount); cls = 'tf';
  }
  return `<button class="r" data-act="splitrow" data-id="${esc(s.id)}">${dot(s.kind === 'expense' ? (s.category_color || SHARED_CAT.color) : '#B8BDC4')}<span class="t"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="meta">${esc(shortDate(s.date))}</span><span class="amt ${cls}">${esc(amt)}</span></button>`;
}

/* =================== lista de compras =================== */
// Secções do supermercado, pela ordem em que costumam aparecer; a secção é adivinhada pelo nome.
const SECTIONS = ['Frutas e legumes','Padaria','Talho e peixaria','Charcutaria','Laticínios e ovos','Mercearia','Congelados','Bebidas','Limpeza','Higiene','Bebé e animais','Outros'];
const SECTION_GUESS = [
  ['Frutas e legumes', /banana|ma[cç][aã]|laranja|lim[aã]o|tomate|alface|cebola|alho|batata|cenoura|fruta|legume|p[eê]ra|uva|morango|courgette|pepino|pimento|br[oó]colo|espinafre|abacate|kiwi|melancia|mel[aã]o|ananas|cogumelo|salsa|coentro|abobora|ab[oó]bora|couve|nabo|manga/],
  ['Padaria', /\bp[aã]o\b|p[aã]es|broa|tosta|croissant|bolo|baguete|regueifa|papo/],
  ['Talho e peixaria', /frango|carne|peru|porco|vaca|bife|costeleta|picad[ao]|hamb[uú]rguer|salsicha|peixe|salm[aã]o|bacalhau|pescada|dourada|robalo|camar[aã]o|lula|polvo/],
  ['Charcutaria', /fiambre|presunto|chouri[cç]o|salpic[aã]o|mortadela|paio|bacon/],
  ['Laticínios e ovos', /leite|iogurte|queijo|manteiga|natas|ovo|requeij[aã]o|kefir|mozzarella/],
  ['Congelados', /congelad|gelado|pizza|douradinho|ervilha/],
  ['Bebidas', /[aá]gua|sumo|vinho|cerveja|refrigerante|coca|ice tea|cola\b|gin|whisky/],
  ['Limpeza', /detergente|lix[ií]via|papel de cozinha|esponja|sacos? do lixo|amaciador|limpa|desengordurante|pastilhas/],
  ['Higiene', /champ[oô]|shampoo|gel de banho|pasta de dentes|escova de dentes|papel higi[eé]nico|desodori[zs]ante|pens[oa]s|cotonete|l[aâ]mina|creme|sabonete|algod[aã]o/],
  ['Bebé e animais', /fralda|toalhitas|papa|ra[cç][aã]o|areia|gato|c[aã]o\b/],
  ['Mercearia', /arroz|massa|esparguete|farinha|a[cç][uú]car|\bsal\b|azeite|[oó]leo|feij[aã]o|gr[aã]o|atum|conserva|caf[eé]|ch[aá]\b|cereais|bolacha|molho|ketchup|maionese|mostarda|vinagre|mel\b|compota|chocolate|aveia|lentilha|polpa|tomate pelado|especiaria|caldo/]
];
const guessSection = name => { const n = String(name || '').toLowerCase(); return (SECTION_GUESS.find(([, re]) => re.test(n)) || ['Outros'])[0]; };

async function loadShop(){
  try {
    const [l, i] = await Promise.all([fetchAll('shopping_lists'), fetchAll('shopping_items')]);
    S.lists = Object.fromEntries(l.map(x => [x.id, x])); S.items = Object.fromEntries(i.map(x => [x.id, x])); S.shopOk = true;
  } catch { S.lists = {}; S.items = {}; S.shopOk = false; }
}
const listsArr = () => Object.values(S.lists).sort(byCreated);
function curList(){
  let id = S.listId;
  if (!id) try { id = localStorage.getItem('lista'); } catch {}
  return S.lists[id] || listsArr()[0] || null;
}
const itemsOf = lid => Object.values(S.items).filter(i => i.list_id === lid && !i.cleared);
const whoName = id => id === uid ? 'tu' : personFirst(id);

function vShop(m){
  const keep = {name:$('#addf [name=name]')?.value || '', qty:$('#addf [name=qty]')?.value || '', focus:document.activeElement?.closest?.('#addf') ? document.activeElement.name : ''};
  vShopDraw(m);
  const f = $('#addf'); if (!f) return;
  f.name.value = keep.name; f.qty.value = keep.qty;
  if (keep.focus) f[keep.focus]?.focus();
}
function vShopDraw(m){
  if (!S.shopOk) { m.innerHTML = `<div class="top"><div><h1>Compras</h1></div></div><section class="card"><h2>Falta atualizar a base de dados</h2><p class="csub">Para usar a lista de compras, corre outra vez o ficheiro supabase/schema.sql no SQL Editor do Supabase. Não apaga nada.</p></section>`; return; }
  const L = curList();
  if (!L) {
    m.innerHTML = `<div class="top"><div><h1>Compras</h1><p class="sub">Uma lista partilhada com a casa, para irem marcando à medida que apanham as coisas.</p></div></div>
    <section class="card narrow"><h2>Criar a lista de compras</h2><p class="csub">As pessoas ligadas a ti em Partilhado vão ver e editar esta lista. Se alguém da casa já criou uma, aparece aqui sozinha.</p><button class="btn pri" data-act="newlist" data-name="Supermercado">${svg('plus')}Criar lista “Supermercado”</button></section>`;
    return;
  }
  const items = itemsOf(L.id), todo = items.filter(i => !i.checked), done = items.filter(i => i.checked).sort((a, b) => String(b.checked_at || '').localeCompare(String(a.checked_at || '')));
  const shared = L.owner !== uid ? `Lista de ${personFirst(L.owner)}, partilhada contigo.` : friends().length ? `Partilhada com ${andList(friends().map(personFirst))}.` : 'Só tu vês esta lista. Para a partilhar, liga-te às pessoas da casa em Partilhado.';
  // sugestões: o que mais compram e não está na lista
  const active = new Set(items.map(i => i.name.toLowerCase()));
  const freq = {};
  for (const i of Object.values(S.items)) if (i.list_id === L.id && (i.cleared || i.checked)) { const k = i.name.toLowerCase(); (freq[k] ||= {name:i.name, n:0}).n++; }
  const sugg = Object.values(freq).filter(x => !active.has(x.name.toLowerCase())).sort((a, b) => b.n - a.n).slice(0, 12);
  const groups = SECTIONS.map(sec => ({sec, items: todo.filter(i => (i.section || 'Outros') === sec).sort((a, b) => a.name.localeCompare(b.name, 'pt'))})).filter(g => g.items.length);
  const lists = listsArr();
  m.innerHTML = `<div class="top"><div><h1>Compras</h1><p class="sub">${esc(shared)}</p></div>
   <div class="fbtn" style="margin:0">${lists.length > 1 ? `<select id="listSel" aria-label="Lista" class="pick">${lists.map(l => `<option value="${esc(l.id)}" ${l.id === L.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>` : ''}<button class="btn" data-act="listmenu">${lists.length > 1 ? 'Listas' : esc(L.name)}</button></div></div>
  <form id="addf" class="card addbar" autocomplete="off">
   <input name="name" maxlength="80" placeholder="Acrescentar, ex.: leite" aria-label="Artigo" list="shopDL" enterkeyhint="done">
   <input name="qty" maxlength="20" placeholder="Qtd." aria-label="Quantidade" class="qty">
   <button class="btn pri" aria-label="Acrescentar">${svg('plus')}<span class="hide-m">Acrescentar</span></button>
   <datalist id="shopDL">${Object.values(freq).map(x => `<option value="${esc(x.name)}"></option>`).join('')}</datalist>
  </form>
  ${sugg.length ? `<div class="sugg" aria-label="Costumam comprar">${sugg.map(x => `<button class="chipbtn" data-act="quickadd" data-name="${esc(x.name)}">+ ${esc(x.name)}</button>`).join('')}</div>` : ''}
  <section class="card shop">
   <div class="hd"><h2>Por apanhar <span class="lbl" style="font-weight:400">${todo.length}</span></h2></div>
   ${groups.length ? groups.map(g => `<div class="sec">${esc(g.sec)}</div>${g.items.map(shopRow).join('')}`).join('') : `<div class="empty">${done.length ? 'Já está tudo no carrinho.' : 'A lista está vazia. Acrescenta o que falta lá em casa.'}</div>`}
  </section>
  ${done.length ? `<section class="card shop" style="margin-top:12px"><div class="hd"><h2>No carrinho <span class="lbl" style="font-weight:400">${done.length}</span></h2>
    <div class="fbtn" style="margin:0"><button class="btn sm" data-act="shopexp">Registar a despesa</button><button class="btn sm pri" data-act="shopclear">Limpar os comprados</button></div></div>
    ${done.map(shopRow).join('')}</section>` : ''}`;
  const f = $('#addf');
  f.addEventListener('submit', e => { e.preventDefault(); addItem(L.id, f.name.value, f.qty.value); f.name.value = ''; f.qty.value = ''; f.name.focus(); });
  $('#listSel')?.addEventListener('change', e => { S.listId = e.target.value; try { localStorage.setItem('lista', S.listId); } catch {} render(); });
}

function shopRow(i){
  return `<div class="it ${i.checked ? 'on' : ''}"><button class="ck2" data-act="tick" data-id="${esc(i.id)}" role="checkbox" aria-checked="${i.checked}" aria-label="${i.checked ? 'Tirar do carrinho' : 'Pôr no carrinho'}: ${esc(i.name)}">${i.checked ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>
   <button class="itx" data-act="edititem" data-id="${esc(i.id)}"><span class="nm">${esc(i.name)}</span>${i.qty ? `<span class="q">${esc(i.qty)}</span>` : ''}${i.checked && i.checked_by ? `<span class="by">${esc(whoName(i.checked_by))}</span>` : i.added_by && i.added_by !== uid ? `<span class="by">pôs ${esc(personFirst(i.added_by))}</span>` : ''}</button></div>`;
}

// Escrita otimista: a lista muda logo no ecrã e a base de dados acompanha (no supermercado a rede pode falhar).
async function shopWrite(fn, undo){
  try { await fn(); }
  catch (e) { try { await new Promise(r => setTimeout(r, 800)); await fn(); } catch (e2) { undo && undo(); render(); toast(navigator.onLine ? 'Não foi possível guardar na lista. Tenta de novo.' : 'Sem rede: a alteração não ficou guardada.'); } }
}
function addItem(lid, name, qty){
  name = String(name || '').trim().slice(0, 80); qty = String(qty || '').trim().slice(0, 20);
  if (!name) return;
  if (itemsOf(lid).some(i => !i.checked && i.name.toLowerCase() === name.toLowerCase())) { toast(`“${name}” já está na lista`); return; }
  const tmp = 'tmp-' + Math.random().toString(36).slice(2);
  const row = {list_id:lid, name: name.charAt(0).toUpperCase() + name.slice(1), qty, section:guessSection(name)};
  S.items[tmp] = {id:tmp, ...row, checked:false, cleared:false, added_by:uid, created_at:new Date().toISOString()}; render(); focusAdd();
  shopWrite(async () => { const {data, error} = await sb.from('shopping_items').insert(row).select().single(); if (error) throw error; delete S.items[tmp]; S.items[data.id] = data; render(); focusAdd(); }, () => delete S.items[tmp]);
}
const focusAdd = () => { const n = document.querySelector('#addf [name=name]'); if (n && matchMedia('(min-width:721px)').matches) n.focus(); };
function tick(id){
  const i = S.items[id]; if (!i || String(id).startsWith('tmp-')) return;
  const before = {checked:i.checked, checked_by:i.checked_by, checked_at:i.checked_at};
  const patch = i.checked ? {checked:false, checked_by:null, checked_at:null} : {checked:true, checked_by:uid, checked_at:new Date().toISOString()};
  Object.assign(i, patch); render();
  shopWrite(async () => { const {error} = await sb.from('shopping_items').update(patch).eq('id', id); if (error) throw error; }, () => Object.assign(i, before));
}
async function clearBought(lid){
  const done = itemsOf(lid).filter(i => i.checked); if (!done.length) return;
  const ids = done.map(i => i.id);
  for (const i of done) i.cleared = true;
  render();
  try {
    const {error} = await sb.from('shopping_items').update({cleared:true}).in('id', ids); if (error) throw error;
    // limpeza: sugestões só com o que foi comprado nos últimos 6 meses
    const old = new Date(Date.now() - 183 * 864e5).toISOString();
    const stale = Object.values(S.items).filter(i => i.list_id === lid && i.cleared && String(i.checked_at || i.created_at) < old).map(i => i.id);
    if (stale.length) { await sb.from('shopping_items').delete().in('id', stale.slice(0, 200)); for (const s of stale.slice(0, 200)) delete S.items[s]; }
    toast(`${ids.length} ${ids.length === 1 ? 'artigo tirado' : 'artigos tirados'} da lista`, async () => { const {error: er} = await sb.from('shopping_items').update({cleared:false}).in('id', ids); if (er) throw er; for (const id of ids) if (S.items[id]) S.items[id].cleared = false; render(); });
  } catch (e) { for (const i of done) i.cleared = false; render(); toast(errMsg(e)); }
}

function itemSheet(id){
  const i = S.items[id]; if (!i) return;
  openSheet(`<h2>${esc(i.name)}</h2><form id="itf">
   <div class="fl2"><label class="fl">Artigo<input name="name" required maxlength="80" value="${esc(i.name)}" autocomplete="off"></label>
   <label class="fl">Quantidade<input name="qty" maxlength="20" value="${esc(i.qty)}" placeholder="Ex.: 2, 1 kg" autocomplete="off"></label></div>
   <label class="fl">Secção<select name="section">${SECTIONS.map(s => `<option ${s === (i.section || 'Outros') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
   <p class="note" style="margin-top:-4px">${i.added_by ? `Acrescentado por ${esc(whoName(i.added_by))}` : ''}${i.checked && i.checked_by ? `, no carrinho por ${esc(whoName(i.checked_by))}` : ''}.</p>
   <div class="err" id="ferr"></div>${fbtns('delitem', id)}
  </form>`, sh => {
    sh.querySelector('#itf').addEventListener('submit', e => {
      e.preventDefault(); const f = e.target;
      const row = {name:f.name.value.trim().slice(0, 80), qty:f.qty.value.trim().slice(0, 20), section:f.section.value};
      if (!row.name) return;
      save(() => upd('items', id, row), sh.querySelector('#ferr'));
    });
  });
}

function listMenuSheet(){
  const L = curList(), lists = listsArr();
  openSheet(`<h2>Listas</h2>
  <div class="rows">${lists.map(l => `<div class="r"><span class="t" style="display:grid"><strong>${esc(l.name)}</strong><span>${l.owner === uid ? 'Criada por ti' : `De ${esc(personFirst(l.owner))}`}, ${itemsOf(l.id).filter(i => !i.checked).length} por apanhar</span></span>${l.id === L?.id ? '<span class="lbl">Aberta</span>' : `<button class="btn sm" data-act="openlist" data-id="${esc(l.id)}">Abrir</button>`}</div>`).join('')}</div>
  <form id="lnf" style="margin-top:14px"><label class="fl">Mudar o nome da lista aberta<input name="name" maxlength="40" value="${esc(L?.name || '')}" autocomplete="off"></label>
   <div class="fbtn">${L && L.owner === uid ? `<button type="button" class="btn dng" data-act="dellist" data-id="${esc(L.id)}">Apagar esta lista</button>` : ''}<button type="button" class="btn" data-act="newlist" data-name="">Nova lista</button><button class="btn pri">Guardar nome</button></div>
   <div class="err" id="ferr"></div></form>`, sh => {
    sh.querySelector('#lnf').addEventListener('submit', e => { e.preventDefault(); const n = e.target.name.value.trim().slice(0, 40); if (n && L) save(() => upd('lists', L.id, {name:n}), sh.querySelector('#ferr')); });
  });
}
async function newList(name){
  name = String(name || '').trim() || 'Nova lista';
  if (!name || name === 'Nova lista') { const n = $('#lnf [name=name]'); if (n && n.value.trim() && n.value.trim() !== curList()?.name) name = n.value.trim(); }
  try { const l = await ins('lists', {name:name.slice(0, 40)}); S.listId = l.id; try { localStorage.setItem('lista', l.id); } catch {} closeSheet(); render(); } catch (e) { toast(errMsg(e)); }
}

/* =================== estatísticas =================== */
const ros = []; // observadores dos gráficos desta página
const observe = (el, draw) => { const ro = new ResizeObserver(draw); ro.observe(el); ros.push(ro); };
const EUR0 = new Intl.NumberFormat('pt-PT', {maximumFractionDigits:0});
const fmt0 = c => EUR0.format(Math.round((c || 0) / 100));
const PERIODS = [['mes','Este mês'],['mespassado','Mês passado'],['3m','Últimos 3 meses'],['6m','Últimos 6 meses'],['12m','Últimos 12 meses'],['ano','Este ano'],['anopassado','Ano passado'],['custom','Escolher datas']];
S.st = {p:'12m', from:'', to:'', acc:''};

function statRange(){
  const now = new Date(), y = now.getFullYear(), mk = monthKey(today()), end = d => iso(new Date(+d.slice(0, 4), +d.slice(5, 7), 0));
  const back = n => ({from: shiftMonth(mk, -(n - 1)) + '-01', to: today()});
  const p = S.st.p;
  if (p === 'mes') return {from: mk + '-01', to: today()};
  if (p === 'mespassado') { const pm = shiftMonth(mk, -1); return {from: pm + '-01', to: end(pm)}; }
  if (p === '3m') return back(3);
  if (p === '6m') return back(6);
  if (p === 'ano') return {from: `${y}-01-01`, to: today()};
  if (p === 'anopassado') return {from: `${y - 1}-01-01`, to: `${y - 1}-12-31`};
  if (p === 'custom' && S.st.from && S.st.to && S.st.from <= S.st.to) return {from: S.st.from, to: S.st.to};
  return back(12);
}
const monthsIn = (from, to) => { const out = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = shiftMonth(m, 1)) out.push(m); return out; };
// Período anterior com o mesmo número de meses (para comparar)
const prevRange = (from, to) => { const n = monthsIn(from, to).length, f = shiftMonth(from.slice(0, 7), -n); return {from: f + '-01', to: iso(new Date(+shiftMonth(to.slice(0, 7), -n).slice(0, 4), +shiftMonth(to.slice(0, 7), -n).slice(5, 7), 0))}; };

// Receitas e despesas do período (só a minha parte nas divididas; com as minhas partes de despesas de outros).
function flows(from, to, acc){
  const out = [];
  for (const t of Object.values(S.txs)) {
    if (t.date < from || t.date > to || (!isExp(t) && t.type !== 'income')) continue;
    if (acc && t.account_id !== acc) continue;
    const v = isExp(t) ? myShare(t) : t.amount; if (!v) continue;
    out.push({t, date:t.date, type:isExp(t) ? 'expense' : 'income', v, cat:t.category_id || '', ent:t.entity_id || '', fixed:!!t.recurring_id});
  }
  return out;
}
// Património num dia: contas normais pelo saldo; investimentos pelo último valor registado + movimentos depois dele.
function worthAt(d, acc){
  let w = 0;
  for (const a of Object.values(S.accounts)) {
    if (acc && a.id !== acc) continue;
    if (isInv(a)) { const l = valsOf(a.id).filter(v => v.date <= d).pop(); w += l ? l.value + (contribAt(a.id, d) - contribAt(a.id, l.date)) : contribAt(a.id, d); }
    else w += contribAt(a.id, d);
  }
  return w;
}

function vStats(m){
  const {from, to} = statRange(), acc = S.st.acc, months = monthsIn(from, to), pr = prevRange(from, to);
  const F = flows(from, to, acc), P = flows(pr.from, pr.to, acc);
  const sum = (arr, ty) => arr.filter(x => x.type === ty).reduce((s, x) => s + x.v, 0);
  const inc = sum(F, 'income'), exp = sum(F, 'expense'), pinc = sum(P, 'income'), pexp = sum(P, 'expense');
  const saved = inc - exp, rate = inc ? saved / inc : null, fixed = F.filter(x => x.type === 'expense' && x.fixed).reduce((s, x) => s + x.v, 0);
  const delta = (a, b) => b ? `${a >= b ? '+' : '−'}${Math.abs(Math.round((a - b) / b * 100))}% face ao período anterior` : 'sem dados no período anterior';
  // por categoria (despesas), com o período anterior
  const byCat = {}, byCatP = {};
  for (const x of F) if (x.type === 'expense') byCat[x.cat] = (byCat[x.cat] || 0) + x.v;
  for (const x of P) if (x.type === 'expense') byCatP[x.cat] = (byCatP[x.cat] || 0) + x.v;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]), cmax = cats[0]?.[1] || 1;
  const catName = id => id ? catOf(id).name : 'Sem categoria', catColor = id => id ? catOf(id).color : '#D0D3D8';
  // mapa categoria × mês (10 maiores)
  const heat = cats.slice(0, 10).map(([id]) => ({id, vals: months.map(mm => F.filter(x => x.type === 'expense' && x.cat === id && monthKey(x.date) === mm).reduce((s, x) => s + x.v, 0))}));
  // entidades
  const byEnt = {};
  for (const x of F) if (x.type === 'expense' && x.ent && S.ents[x.ent]) { const o = byEnt[x.ent] ||= {v:0, n:0}; o.v += x.v; o.n++; }
  const ents = Object.entries(byEnt).sort((a, b) => b[1].v - a[1].v).slice(0, 10), emax = ents[0]?.[1].v || 1;
  const noEnt = F.filter(x => x.type === 'expense' && !(x.ent && S.ents[x.ent])).reduce((s, x) => s + x.v, 0);
  // dia da semana (segunda a domingo)
  const wd = [0, 0, 0, 0, 0, 0, 0];
  for (const x of F) if (x.type === 'expense') wd[(ymd(x.date).getDay() + 6) % 7] += x.v;
  const wmax = Math.max(1, ...wd), WD = ['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'];
  // maiores despesas
  const big = F.filter(x => x.type === 'expense').sort((a, b) => b.v - a.v).slice(0, 10);
  const todo = Object.values(S.txs).filter(t => t.date >= from && t.date <= to && (!acc || t.account_id === acc) && missingOf(t).length).length;
  const label = PERIODS.find(p => p[0] === S.st.p)?.[1] || '';
  const cell = (v, max) => { const a = max ? v / max : 0; return `<td class="n hc" style="background:rgba(47,107,216,${(a * .55).toFixed(2)});color:${a > .6 ? '#fff' : 'inherit'}" title="${esc(fmt(v))}">${v ? esc(fmt0(v)) : ''}</td>`; };

  m.innerHTML = `<div class="top"><div><h1>Estatísticas</h1><p class="sub">${esc(shortDate(from))} ${from.slice(0, 4)} a ${esc(shortDate(to))} ${to.slice(0, 4)}, comparado com o período anterior de igual duração.</p></div></div>
  <div class="filters">
   <select id="stp" aria-label="Período">${PERIODS.map(([k, l]) => `<option value="${k}" ${k === S.st.p ? 'selected' : ''}>${l}</option>`).join('')}</select>
   ${S.st.p === 'custom' ? `<input type="date" id="stf" value="${esc(S.st.from || from)}" aria-label="De" style="flex:0 1 160px"><input type="date" id="stt" value="${esc(S.st.to || to)}" aria-label="Até" style="flex:0 1 160px">` : ''}
   <select id="sta" aria-label="Conta"><option value="">Todas as contas</option>${accList(true).map(a => `<option value="${esc(a.id)}" ${a.id === acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
  </div>
  ${todo ? `<p class="note" style="margin:0 0 8px">${todo} ${todo === 1 ? 'movimento' : 'movimentos'} deste período ainda por classificar: contam nos totais, mas aparecem como “Sem categoria” ou sem entidade. <a class="link" href="#movimentos" data-act="gotodo">Classificar</a></p>` : ''}
  <div class="stats">
   <div class="card stat"><div class="k">Receitas</div><div class="v pos">${esc(fmt(inc))}</div><div class="h">${esc(delta(inc, pinc))}</div></div>
   <div class="card stat"><div class="k">Despesas</div><div class="v">${esc(fmt(exp))}</div><div class="h">${esc(delta(exp, pexp))}</div></div>
   <div class="card stat"><div class="k">${saved < 0 ? 'Gastaste a mais' : 'Poupaste'}</div><div class="v ${saved < 0 ? 'neg' : ''}">${esc(fmt(Math.abs(saved)))}</div><div class="h">${rate == null ? 'sem receitas no período' : `taxa de poupança de ${Math.round(rate * 100)}%`}</div></div>
   <div class="card stat"><div class="k">Despesa por mês</div><div class="v">${esc(fmt(Math.round(exp / months.length)))}</div><div class="h">${exp ? `${Math.round(fixed / exp * 100)}% em movimentos fixos` : 'média do período'}</div></div>
  </div>
  <div class="grid g2">
   <section class="card"><h2>Receitas e despesas por mês</h2><p class="csub">Barras: quanto entrou e saiu. Ponto: quanto sobrou.</p><div class="fig"><svg id="stMonth" role="img" aria-label="Receitas e despesas por mês"></svg></div>
    <div class="legend"><span><i style="background:#3E9A6A"></i>Receitas</span><span><i style="background:#C3A6E0"></i>Despesas</span><span><i style="background:#1F2328;border-radius:50%"></i>Saldo do mês</span></div></section>
   <section class="card"><h2>Património</h2><p class="csub">Soma das contas no fim de cada mês, com os investimentos pelo valor registado.</p><div class="fig"><svg id="stWorth" role="img" aria-label="Património no fim de cada mês"></svg></div></section>
  </div>
  <section class="card" style="margin-top:12px"><h2>Despesas por categoria</h2><p class="csub">Comparado com ${esc(shortDate(pr.from))} ${pr.from.slice(0, 4)} a ${esc(shortDate(pr.to))} ${pr.to.slice(0, 4)}.</p>
   ${cats.length ? `<table class="ctab"><thead><tr><th>Categoria</th><th class="n">Período</th><th class="n hide-m">Anterior</th><th class="n">Variação</th><th class="hide-m" style="width:30%"></th></tr></thead><tbody>${cats.map(([id, v]) => { const pv = byCatP[id] || 0, d = pv ? Math.round((v - pv) / pv * 100) : null; return `<tr style="cursor:default"><td>${dot(catColor(id))} ${esc(catName(id))}</td><td class="n">${esc(fmt(v))}</td><td class="n hide-m lbl">${pv ? esc(fmt(pv)) : '—'}</td><td class="n ${d > 0 ? 'neg' : d < 0 ? 'pos' : ''}">${d == null ? '<span class="lbl">novo</span>' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`}</td><td class="hide-m"><span class="hbar"><i style="width:${(v / cmax * 100).toFixed(1)}%"></i></span></td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Sem despesas neste período.</div>'}
  </section>
  ${heat.length && months.length > 1 ? `<section class="card" style="margin-top:12px"><h2>Categorias mês a mês</h2><p class="csub">Em euros. Quanto mais escuro, maior a despesa dessa categoria nesse mês.</p>
   <div class="scroll"><table class="heat"><thead><tr><th></th>${months.map(mm => `<th class="n">${esc(monthShort(mm))}${months.length > 12 || mm.slice(0, 4) !== to.slice(0, 4) ? ` <span class="lbl">${mm.slice(2, 4)}</span>` : ''}</th>`).join('')}<th class="n">Total</th></tr></thead>
   <tbody>${heat.map(h => { const mx = Math.max(...h.vals); return `<tr style="cursor:default"><td class="hn">${dot(catColor(h.id))} ${esc(catName(h.id))}</td>${h.vals.map(v => cell(v, mx)).join('')}<td class="n"><b style="font-weight:500">${esc(fmt0(h.vals.reduce((a, b) => a + b, 0)))}</b></td></tr>`; }).join('')}</tbody></table></div></section>` : ''}
  <div class="grid g2">
   <section class="card"><h2>Onde gastaste mais</h2><p class="csub">As 10 entidades com mais despesa${noEnt ? `. ${esc(fmt(noEnt))} sem entidade` : ''}.</p>
    ${ents.length ? `<div class="bars">${ents.map(([id, o]) => `<div class="bar"><div class="bh"><span class="nm"><a class="link" style="min-height:auto" href="#entidades" data-act="editent" data-id="${esc(id)}">${esc(entName(id))}</a> <span class="lbl">${o.n}×</span></span><b class="num" style="font-weight:400">${esc(fmt(o.v))}</b></div><div class="tr" style="margin-left:0"><i style="width:${(o.v / emax * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>` : '<div class="empty">Ainda sem entidades neste período.</div>'}</section>
   <section class="card"><h2>Despesa por dia da semana</h2><p class="csub">Total gasto em cada dia da semana no período.</p>
    <div class="bars">${WD.map((d, k) => `<div class="bar"><div class="bh"><span class="nm">${d}</span><b class="num" style="font-weight:400">${esc(fmt(wd[k]))}</b><small>${exp ? Math.round(wd[k] / exp * 100) : 0}%</small></div><div class="tr" style="margin-left:0"><i style="width:${(wd[k] / wmax * 100).toFixed(1)}%"></i></div></div>`).join('')}</div></section>
  </div>
  <section class="card" style="margin-top:12px"><h2>Maiores despesas</h2><p class="csub">As 10 maiores do período (a tua parte, nas divididas).</p>
   ${big.length ? `<div class="rows">${big.map(x => x.t.virtual ? txRow({...x.t, virtual:true, date:x.date, amount:x.v, type:'expense'}, true) : txRow(x.t, true)).join('')}</div>` : '<div class="empty">Sem despesas neste período.</div>'}</section>`;

  $('#stp').addEventListener('change', e => { S.st.p = e.target.value; render(); });
  $('#sta').addEventListener('change', e => { S.st.acc = e.target.value; render(); });
  $('#stf')?.addEventListener('change', e => { S.st.from = e.target.value; render(); });
  $('#stt')?.addEventListener('change', e => { S.st.to = e.target.value; render(); });

  // gráfico: receitas e despesas por mês
  const sm = $('#stMonth'), md = months.map(mm => ({mm, inc:F.filter(x => x.type === 'income' && monthKey(x.date) === mm).reduce((s, x) => s + x.v, 0), exp:F.filter(x => x.type === 'expense' && monthKey(x.date) === mm).reduce((s, x) => s + x.v, 0)}));
  observe(sm, () => {
    const W = sm.clientWidth, H = sm.clientHeight; if (!W || !H) return;
    const top = 10, bot = 24, ch = H - top - bot, n = md.length;
    const mx = Math.max(1, ...md.map(d => Math.max(d.inc, d.exp))), mn = Math.min(0, ...md.map(d => d.inc - d.exp));
    const Y = v => top + ch - (v - mn) / (mx - mn) * ch, gw = W / n, bw = Math.max(3, Math.min(14, gw * 0.28));
    let o = `<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="#D9DADE"/>`;
    const every = Math.ceil(n / Math.max(1, Math.floor(W / 46)));
    md.forEach((d, i) => {
      const cx = gw * i + gw / 2;
      o += `<rect x="${cx - bw - 1}" y="${Y(d.inc)}" width="${bw}" height="${Y(0) - Y(d.inc)}" rx="2" fill="#3E9A6A"><title>${esc(monthShort(d.mm))}: receitas ${esc(fmt(d.inc))}</title></rect>`;
      o += `<rect x="${cx + 1}" y="${Y(d.exp)}" width="${bw}" height="${Y(0) - Y(d.exp)}" rx="2" fill="#C3A6E0"><title>${esc(monthShort(d.mm))}: despesas ${esc(fmt(d.exp))}</title></rect>`;
      o += `<circle cx="${cx}" cy="${Y(d.inc - d.exp)}" r="3.5" fill="${d.inc - d.exp < 0 ? '#B42318' : '#1F2328'}"><title>Saldo ${esc(fmt(d.inc - d.exp))}</title></circle>`;
      if (i % every === 0) o += `<text x="${cx}" y="${H - 6}" text-anchor="middle" font-size="12" fill="#6B7078">${esc(monthShort(d.mm))}</text>`;
    });
    sm.innerHTML = o;
  });
  // gráfico: património
  // o gráfico começa no primeiro mês em que há contas ou movimentos
  const firstMk = [...Object.values(S.txs).filter(t => !acc || t.account_id === acc || t.to_account_id === acc).map(t => monthKey(t.date)), ...Object.values(S.accounts).filter(a => !acc || a.id === acc).map(a => String(a.created_at || '').slice(0, 7)).filter(Boolean)].sort()[0] || months[0];
  const wMonths = months.filter(mm => mm >= firstMk).length ? months.filter(mm => mm >= firstMk) : months.slice(-1);
  const sw = $('#stWorth'), wpts = wMonths.map(mm => { const e = iso(new Date(+mm.slice(0, 4), +mm.slice(5, 7), 0)); const d = e > today() ? today() : e; return {mm, v:worthAt(d, acc)}; });
  observe(sw, () => {
    const W = sw.clientWidth, H = sw.clientHeight; if (!W || !H) return;
    const top = 18, bot = 24, l = 6, r = 6, ch = H - top - bot;
    let lo = Math.min(...wpts.map(p => p.v)), hi = Math.max(...wpts.map(p => p.v)); const pad = (hi - lo) * .15 || Math.abs(hi) * .05 || 100; lo -= pad; hi += pad;
    const X = i => wpts.length === 1 ? W / 2 : l + (W - l - r) * i / (wpts.length - 1), Y = v => top + ch - (v - lo) / (hi - lo) * ch;
    let o = ''; for (let g = 0; g <= 3; g++) { const y = top + ch * g / 3; o += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#EEEEF0"/>`; }
    o += `<path d="${wpts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')} L${X(wpts.length - 1)},${top + ch} L${X(0)},${top + ch}Z" fill="rgba(47,107,216,.08)"/>`;
    o += `<path d="${wpts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" fill="none" stroke="#2F6BD8" stroke-width="2"/>`;
    const every = Math.ceil(wpts.length / Math.max(1, Math.floor(W / 46)));
    wpts.forEach((p, i) => { o += `<circle cx="${X(i)}" cy="${Y(p.v)}" r="2.5" fill="#2F6BD8"><title>${esc(monthShort(p.mm))}: ${esc(fmt(p.v))}</title></circle>`; if (i % every === 0 || i === wpts.length - 1) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === wpts.length - 1 ? 'end' : 'middle'}" font-size="12" fill="#6B7078">${esc(monthShort(p.mm))}</text>`; });
    const lp = wpts[wpts.length - 1]; o += `<text x="${W - r}" y="12" text-anchor="end" font-size="12" fill="#2F6BD8">${esc(fmt(lp.v))}</text>`;
    sw.innerHTML = o;
  });
}

/* =================== investimentos =================== */
// Numa conta de investimento, o "capital investido" numa data é o saldo inicial mais tudo o que lá entrou
// menos tudo o que saiu até essa data (reforços e levantamentos). O valor é o que registas à mão.
const isInv = a => a?.kind === 'invest';
const invAccounts = all => accList(all).filter(isInv);
const valsOf = accId => Object.values(S.vals).filter(v => v.account_id === accId).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function contribAt(accId, date){
  let c = S.accounts[accId]?.initial || 0;
  for (const t of Object.values(S.txs)) {
    if (date && t.date > date) continue;
    if (t.account_id === accId) c += (t.type === 'income' || t.type === 'settle_in') ? t.amount : -t.amount;
    if (t.type === 'transfer' && t.to_account_id === accId) c += t.amount;
  }
  return c;
}
function invInfo(accId){
  const vs = valsOf(accId), last = vs[vs.length - 1], contrib = contribAt(accId);
  if (!last) return {vs, last:null, contrib, value:contrib, gain:null, pct:null, month:null, after:0};
  const cAt = contribAt(accId, last.date), gain = last.value - cAt, after = contrib - cAt;
  let month = null;
  if (vs.length > 1) { const p = vs[vs.length - 2]; month = (last.value - p.value) - (cAt - contribAt(accId, p.date)); }
  return {vs, last, contrib, cAt, value:last.value + after, gain, pct: cAt ? gain / cAt : null, month, after};
}
// Saldo a mostrar: nas contas de investimento é o valor (último registado + reforços depois disso).
const accValue = (a, bal) => isInv(a) ? invInfo(a.id).value : (bal[a.id] || 0);
const lastDayPrevMonth = () => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth(), 0)); };
// Contas de investimento sem valor registado para o fim do mês passado (ou mais recente).
const invOutdated = () => S.valsOk ? invAccounts().filter(a => { const l = valsOf(a.id).pop(); return !l || l.date < lastDayPrevMonth(); }) : [];
const pctTxt = p => p == null ? '' : `${p >= 0 ? '+' : '−'}${Math.abs(p * 100).toFixed(1).replace('.', ',')}%`;
const signed = c => `${c > 0 ? '+' : c < 0 ? '−' : ''}${fmt(Math.abs(c))}`;

function vInv(m){
  const accs = invAccounts(true);
  if (!S.valsOk) { m.innerHTML = `<div class="top"><div><h1>Investimentos</h1></div></div><section class="card"><h2>Falta atualizar a base de dados</h2><p class="csub">Para acompanhar investimentos, corre outra vez o ficheiro supabase/schema.sql no SQL Editor do Supabase. Não apaga nada.</p></section>`; return; }
  if (!accs.length) {
    m.innerHTML = `<div class="top"><div><h1>Investimentos</h1><p class="sub">Quanto puseste, quanto vale e quanto ganhaste ou perdeste.</p></div></div>
    <section class="card narrow"><h2>Ainda não tens contas de investimento</h2><p class="csub">Cria uma conta do tipo “Investimento” para cada sítio onde tens dinheiro investido (por exemplo XTB ou Certificados de Aforro). No saldo inicial, põe o dinheiro que lá tinhas posto até hoje; depois regista o valor atual da conta.</p><button class="btn pri" data-act="newinv">${svg('plus')}Nova conta de investimento</button></section>`;
    return;
  }
  const act = accs.filter(a => !a.archived), infos = Object.fromEntries(accs.map(a => [a.id, invInfo(a.id)]));
  const tot = act.reduce((o, a) => { const i = infos[a.id]; o.value += i.value; o.contrib += i.contrib; if (i.gain != null) { o.gain += i.gain; o.base += i.cAt; } if (i.month != null) o.month += i.month; return o; }, {value:0, contrib:0, gain:0, base:0, month:0});
  const out = invOutdated();
  m.innerHTML = `<div class="top"><div><h1>Investimentos</h1><p class="sub">Quanto puseste, quanto vale e quanto ganhaste ou perdeste. Os reforços não contam como ganho.</p></div><div class="fbtn" style="margin:0"><button class="btn" data-act="newinv">${svg('plus')}Nova conta</button></div></div>
  <div class="stats">
   <div class="card stat"><div class="k">Valor atual</div><div class="v">${esc(fmt(tot.value))}</div><div class="h">em ${act.length} ${act.length === 1 ? 'conta' : 'contas'}</div></div>
   <div class="card stat"><div class="k">Capital investido</div><div class="v">${esc(fmt(tot.contrib))}</div><div class="h">o que lá puseste, menos o que tiraste</div></div>
   <div class="card stat"><div class="k">Ganho ou perda</div><div class="v ${tot.gain > 0 ? 'pos' : tot.gain < 0 ? 'neg' : ''}">${esc(signed(tot.gain))}</div><div class="h">${tot.base ? esc(pctTxt(tot.gain / tot.base)) + ' sobre o investido' : 'regista um valor para calcular'}</div></div>
   <div class="card stat"><div class="k">No último mês</div><div class="v ${tot.month > 0 ? 'pos' : tot.month < 0 ? 'neg' : ''}">${esc(signed(tot.month))}</div><div class="h">variação entre os dois últimos valores, sem reforços</div></div>
  </div>
  ${out.length ? `<section class="card pend" style="margin-top:12px"><div class="hd"><div><h2>Atualizar valores</h2><p class="csub">Falta o valor de ${esc(shortDate(lastDayPrevMonth()))} nestas contas.</p></div></div>
   <div class="fbtn" style="justify-content:flex-start;margin:0">${out.map(a => `<button class="btn sm pri" data-act="newval" data-id="${esc(a.id)}">Registar valor de ${esc(a.name)}</button>`).join('')}</div></section>` : ''}
  <section class="card" style="margin-top:12px"><h2>Evolução</h2><p class="csub">Valor de todas as contas em cada data registada, comparado com o capital investido.</p><div class="fig"><svg id="invch" role="img" aria-label="Evolução do valor dos investimentos e do capital investido"></svg></div>
   <div class="legend"><span><i style="background:#2F6BD8"></i>Valor</span><span><i style="background:#B8BDC4"></i>Investido</span></div></section>
  <div class="invgrid">${accs.map(a => { const i = infos[a.id]; return `<section class="card ${a.archived ? 'arch' : ''}">
    <div class="hd"><div><h2>${esc(a.name)}${a.archived ? ' <span class="lbl">(arquivada)</span>' : ''}</h2><p class="csub">${i.last ? `Último valor a ${esc(shortDate(i.last.date))}${i.after ? `, mais ${esc(signed(i.after))} em movimentos depois disso` : ''}` : 'Ainda sem valor registado'}</p></div><button class="btn sm" data-act="editacc" data-id="${esc(a.id)}">Editar</button></div>
    <table><tbody>
     <tr style="cursor:default"><td class="lbl">Valor</td><td class="n">${esc(fmt(i.value))}</td></tr>
     <tr style="cursor:default"><td class="lbl">Capital investido</td><td class="n">${esc(fmt(i.contrib))}</td></tr>
     <tr style="cursor:default"><td class="lbl">Ganho ou perda</td><td class="n ${i.gain > 0 ? 'pos' : i.gain < 0 ? 'neg' : ''}">${i.gain == null ? '—' : `${esc(signed(i.gain))} <span class="lbl">${esc(pctTxt(i.pct))}</span>`}</td></tr>
     <tr style="cursor:default"><td class="lbl">No último mês</td><td class="n ${i.month > 0 ? 'pos' : i.month < 0 ? 'neg' : ''}">${i.month == null ? '—' : esc(signed(i.month))}</td></tr>
    </tbody></table>
    <div class="fbtn" style="justify-content:flex-start;margin-top:10px"><button class="btn sm pri" data-act="newval" data-id="${esc(a.id)}">Registar valor</button><button class="btn sm" data-act="reforco" data-id="${esc(a.id)}">Reforçar</button><button class="btn sm" data-act="invhist" data-id="${esc(a.id)}">Histórico</button></div>
   </section>`; }).join('')}</div>`;
  // gráfico: em cada data com valor registado, soma o último valor de cada conta até essa data
  const s = $('#invch');
  const dates = [...new Set(Object.values(S.vals).filter(v => act.some(a => a.id === v.account_id)).map(v => v.date))].sort();
  const pts = dates.map(d => {
    let value = 0, contrib = 0;
    for (const a of act) { const l = valsOf(a.id).filter(v => v.date <= d).pop(); if (!l) continue; value += l.value; contrib += contribAt(a.id, d); }
    return {d, value, contrib};
  });
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    if (pts.length < 2) { s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="13" fill="#6B7078">O gráfico aparece quando houver pelo menos dois valores registados.</text>`; return; }
    const top = 12, bot = 24, left = 8, right = 8, ch = H - top - bot;
    const all = pts.flatMap(p => [p.value, p.contrib]); let lo = Math.min(...all), hi = Math.max(...all);
    const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 100; lo -= pad; hi += pad;
    const X = i => left + (W - left - right) * (pts.length === 1 ? .5 : i / (pts.length - 1)), Y = v => top + ch - (v - lo) / (hi - lo) * ch;
    const line = k => pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[k]).toFixed(1)}`).join('');
    let o = '';
    for (let g = 0; g <= 3; g++) { const y = top + ch * g / 3; o += `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#EEEEF0"/>`; }
    o += `<path d="${line('contrib')}" fill="none" stroke="#B8BDC4" stroke-width="2" stroke-dasharray="4 4"/>`;
    o += `<path d="${line('value')}" fill="none" stroke="#2F6BD8" stroke-width="2"/>`;
    const every = Math.ceil(pts.length / Math.max(2, Math.floor(W / 70)));
    pts.forEach((p, i) => {
      o += `<circle cx="${X(i)}" cy="${Y(p.value)}" r="3" fill="#2F6BD8"><title>${esc(shortDate(p.d))}: valor ${esc(fmt(p.value))}, investido ${esc(fmt(p.contrib))}</title></circle>`;
      if (i % every === 0 || i === pts.length - 1) o += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" font-size="12" fill="#6B7078">${esc(new Intl.DateTimeFormat('pt-PT', {month:'short', year:'2-digit'}).format(ymd(p.d)).replace('.', ''))}</text>`;
    });
    const lp = pts[pts.length - 1];
    o += `<text x="${W - right}" y="${Math.max(12, Y(lp.value) - 8)}" text-anchor="end" font-size="12" fill="#2F6BD8">${esc(fmt(lp.value))}</text>`;
    s.innerHTML = o;
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(s);
}

function valSheet(accId, valId){
  const a = S.accounts[accId], v = valId ? S.vals[valId] : null;
  const has = d => valsOf(accId).some(x => x.date === d && x.id !== valId);
  const date = v?.date || (has(lastDayPrevMonth()) ? today() : lastDayPrevMonth());
  openSheet(`<h2>${v ? 'Editar valor' : 'Registar valor'}: ${esc(a.name)}</h2>
  <p class="csub" style="margin-top:-8px">O valor global da conta nesse dia, tal como aparece na plataforma (posições mais dinheiro disponível).</p>
  <form id="vf">
   <div class="fl2"><label class="fl">Data<input class="big" type="date" name="date" value="${esc(date)}" required style="font-size:15px"></label>
   <label class="fl">Valor (€)<input class="big" name="value" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${v ? esc(toInput(v.value)) : ''}"></label></div>
   <p class="note" id="vInfo" style="margin:-4px 0 12px"></p>
   <div class="err" id="ferr"></div>${fbtns(v && 'delval', valId)}
  </form>`, sh => {
    const f = sh.querySelector('#vf');
    const info = () => {
      const d = f.date.value, val = parseAmount(f.value.value), c = contribAt(accId, d);
      sh.querySelector('#vInfo').textContent = !d ? '' : `Capital investido até ${shortDate(d)}: ${fmt(c)}.` + (val >= 0 || val < 0 ? ` Ganho ou perda: ${signed(val - c)}${c ? ` (${pctTxt((val - c) / c)})` : ''}.` : '') + (has(d) ? ' Já existe um valor nesta data: escolhe outra ou edita esse no histórico.' : '');
    };
    info(); f.addEventListener('input', info);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const val = parseAmount(f.value.value), d = f.date.value, err = sh.querySelector('#ferr');
      if (isNaN(val)) { err.textContent = 'Escreve o valor, por exemplo 10425,30.'; return; }
      if (!d) { err.textContent = 'Escolhe a data.'; return; }
      if (has(d)) { err.textContent = 'Já existe um valor nesta data.'; return; }
      save(() => v ? upd('vals', valId, {date:d, value:val}) : ins('vals', {account_id:accId, date:d, value:val}), err);
    });
  });
}

function invHistSheet(accId){
  const a = S.accounts[accId], vs = valsOf(accId).slice().reverse();
  const rows = vs.map((v, k) => {
    const c = contribAt(accId, v.date), p = vs[k + 1];
    const var_ = p ? (v.value - p.value) - (c - contribAt(accId, p.date)) : null;
    return `<tr data-act="editval" data-id="${esc(v.id)}" data-acc="${esc(accId)}" tabindex="0"><td>${esc(shortDate(v.date))} <span class="lbl">${v.date.slice(0, 4)}</span></td><td class="n">${esc(fmt(v.value))}</td><td class="n hide-m">${esc(fmt(c))}</td><td class="n ${v.value - c > 0 ? 'pos' : v.value - c < 0 ? 'neg' : ''}">${esc(signed(v.value - c))}</td><td class="n ${var_ > 0 ? 'pos' : var_ < 0 ? 'neg' : ''}">${var_ == null ? '—' : esc(signed(var_))}</td></tr>`;
  }).join('');
  const moves = Object.values(S.txs).filter(t => t.account_id === accId || t.to_account_id === accId).sort((x, y) => x.date < y.date ? 1 : -1).slice(0, 30);
  openSheet(`<h2>Histórico: ${esc(a.name)}</h2>
  ${vs.length ? `<table><thead><tr><th>Data</th><th class="n">Valor</th><th class="n hide-m">Investido</th><th class="n">Ganho</th><th class="n">No período</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="note">“No período” é a variação desde o valor anterior, já sem os reforços e levantamentos feitos entretanto. Toca numa linha para a corrigir ou apagar.</p>` : '<p class="csub">Ainda não registaste nenhum valor.</p>'}
  <h2 style="font-size:14px;margin:16px 0 4px">Reforços e levantamentos</h2>
  ${moves.length ? `<div class="rows">${moves.map(t => txRow(t, true)).join('')}</div>` : '<p class="csub">Ainda não há movimentos nesta conta. Usa “Reforçar” para registar uma transferência para cá.</p>'}
  <div class="fbtn"><button type="button" class="btn" data-act="close">Fechar</button><button type="button" class="btn pri" data-act="newval" data-id="${esc(accId)}">Registar valor</button></div>`);
}

/* =================== entidades =================== */
// Totais de um ano por entidade. Nas despesas divididas conta só a minha parte.
function entStats(year, type, catF, acc){
  const by = new Map(), none = {total:0, n:0}; let total = 0;
  const y = String(year);
  for (const t of Object.values(S.txs)) {
    if ((type === 'expense' ? !isExp(t) : t.type !== type) || !t.date.startsWith(y) || (catF && t.category_id !== catF) || (acc && t.account_id !== acc)) continue;
    const v = type === 'expense' ? myShare(t) : t.amount; if (!v) continue;
    total += v;
    const k = t.entity_id && S.ents[t.entity_id] ? t.entity_id : '';
    if (!k) { none.total += v; none.n++; continue; }
    const o = by.get(k) || {id:k, total:0, n:0, last:'', cats:{}};
    o.total += v; o.n++; if (t.date > o.last) o.last = t.date; o.cats[t.category_id] = (o.cats[t.category_id] || 0) + v;
    by.set(k, o);
  }
  return {list:[...by.values()].sort((a, b) => b.total - a.total), total, none};
}
const mainCat = o => Object.entries(o.cats).sort((a, b) => b[1] - a[1])[0]?.[0];

function vEnts(m){
  const year = S.year, type = S.entType, catF = S.entCat && S.categories[S.entCat]?.type === type ? S.entCat : '';
  const acc = S.entAcc && S.accounts[S.entAcc] ? S.entAcc : '';
  const {list, total, none} = entStats(year, type, catF, acc);
  const now = new Date(), months = year === now.getFullYear() ? now.getMonth() + 1 : year < now.getFullYear() ? 12 : 1;
  const max = list[0]?.total || 1, out = type === 'expense';
  m.innerHTML = `<div class="top"><div><h1>Entidades</h1><p class="sub">Onde gastas e de quem recebes, ao longo do ano.</p></div>
   <div class="mon"><button data-act="yprev" aria-label="Ano anterior"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><span style="min-width:5em">${year}</span><button data-act="ynext" aria-label="Ano seguinte"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div></div>
  ${!S.entsOk ? `<section class="card"><h2>Falta atualizar a base de dados</h2><p class="csub">Para usar entidades, corre outra vez o ficheiro supabase/schema.sql no SQL Editor do Supabase. Não apaga nada e converte os nomes das tuas regras de importação em entidades.</p></section>` : `
  <div class="filters"><div class="seg" style="margin:0;flex:0 0 240px"><label><input type="radio" name="etype" value="expense" ${out ? 'checked' : ''}>Despesas</label><label><input type="radio" name="etype" value="income" ${out ? '' : 'checked'}>Receitas</label></div>
   <select id="ecat" aria-label="Categoria"><option value="">Todas as categorias</option>${catList(type).map(c => `<option value="${esc(c.id)}" ${c.id === catF ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
   <select id="eacc" aria-label="Conta"><option value="">Todas as contas</option>${accList(true).map(a => `<option value="${esc(a.id)}" ${a.id === acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
   <input id="eq" type="search" placeholder="Procurar entidade" aria-label="Procurar entidade" value="${esc(S.entQ || '')}"></div>
  <div class="stats" style="margin-top:8px">
   <div class="card stat"><div class="k">${out ? 'Gasto' : 'Recebido'} em ${year}</div><div class="v ${out ? '' : 'pos'}">${esc(fmt(total))}</div><div class="h">${catF ? esc(catOf(catF).name) : 'todas as categorias'}</div></div>
   <div class="card stat"><div class="k">Por mês, em média</div><div class="v">${esc(fmt(Math.round(total / months)))}</div><div class="h">${months === 12 ? 'nos 12 meses' : `nos ${months} ${months === 1 ? 'mês' : 'meses'} até agora`}</div></div>
   <div class="card stat"><div class="k">Entidades</div><div class="v">${list.length}</div><div class="h">${list[0] ? `a maior é ${esc(entName(list[0].id))}` : 'nenhuma neste ano'}</div></div>
   <div class="card stat"><div class="k">Sem entidade</div><div class="v">${esc(fmt(none.total))}</div><div class="h">${none.n ? `${none.n} ${none.n === 1 ? 'movimento' : 'movimentos'} por identificar` : 'tudo identificado'}</div></div>
  </div>
  <section class="card" style="margin-top:12px"><div class="hd"><div><h2>${out ? 'Onde gastaste' : 'De quem recebeste'} em ${year}</h2><p class="csub">Toca numa entidade para ver os movimentos, mudar o nome ou juntá-la a outra.</p></div></div>
   ${list.length ? `<div class="rows">${list.map(o => { const e = S.ents[o.id], c = catOf(mainCat(o)); return `<button class="r ent" data-act="editent" data-id="${esc(o.id)}" data-name="${esc(e.name.toLowerCase())}"><span class="t" style="display:grid;gap:3px"><span style="display:flex;gap:8px;align-items:center">${dot(c.color)}<strong>${esc(e.name)}</strong><span class="hide-m">${esc(c.name)}</span></span><span>${o.n} ${o.n === 1 ? 'movimento' : 'movimentos'}, média ${esc(fmt(Math.round(o.total / o.n)))}, o último a ${esc(shortDate(o.last))}</span><span class="tr"><i style="width:${(o.total / max * 100).toFixed(1)}%"></i></span></span><span class="amt ${out ? '' : 'in'}">${esc(fmt(o.total))}<small>${total ? Math.round(o.total / total * 100) : 0}%</small></span></button>`; }).join('')}</div>`
   : `<div class="empty">Ainda não há ${out ? 'despesas' : 'receitas'} com entidade em ${year}. Escreve a entidade ao registar um movimento, ou importa um extrato.</div>`}
  </section>`}`;
  m.querySelectorAll('input[name=etype]').forEach(r => r.addEventListener('change', e => { S.entType = e.target.value; S.entCat = ''; render(); }));
  $('#ecat')?.addEventListener('change', e => { S.entCat = e.target.value; render(); });
  $('#eacc')?.addEventListener('change', e => { S.entAcc = e.target.value; render(); });
  const filt = () => { const q = (S.entQ || '').trim().toLowerCase(); m.querySelectorAll('.r.ent').forEach(r => { r.hidden = !!q && !r.dataset.name.includes(q); }); };
  $('#eq')?.addEventListener('input', e => { S.entQ = e.target.value; filt(); }); filt();
}

function entSheet(id){
  const e = S.ents[id]; if (!e) return;
  const y = String(S.year);
  const txs = Object.values(S.txs).filter(t => t.entity_id === id && t.date.startsWith(y)).sort((a, b) => a.date < b.date ? 1 : -1);
  const allN = Object.values(S.txs).filter(t => t.entity_id === id).length;
  const out = txs.filter(isExp).reduce((s, t) => s + myShare(t), 0), inn = txs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const others = entList().filter(x => x.id !== id);
  const catOptsAll = catOpts(['expense','income'], e.category_id);
  openSheet(`<h2>${esc(e.name)}</h2>
  <p class="csub" style="margin-top:-8px">Em ${y}: ${out ? `gastaste ${esc(fmt(out))}` : ''}${out && inn ? ' e ' : ''}${inn ? `recebeste ${esc(fmt(inn))}` : ''}${!out && !inn ? 'sem movimentos' : ''}${txs.length ? `, em ${txs.length} ${txs.length === 1 ? 'movimento' : 'movimentos'}` : ''}.</p>
  <form id="enf">
   <div class="fl2"><label class="fl">Nome<input name="name" required maxlength="60" value="${esc(e.name)}" autocomplete="off"></label>
   <label class="fl">Categoria habitual<select name="cat"><option value="">Nenhuma</option>${catOptsAll}</select></label></div>
   ${others.length ? `<label class="fl">Juntar com outra entidade<select name="merge"><option value="">Não juntar</option>${others.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select></label>
   <p class="note" style="margin-top:-6px">Ao juntar, os ${allN} movimentos, os fixos e as regras de importação de “${esc(e.name)}” passam para a entidade escolhida, e “${esc(e.name)}” deixa de existir.</p>` : ''}
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn dng" data-act="delent" data-id="${esc(id)}">Apagar</button><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>
  ${txs.length ? `<h2 style="font-size:14px;margin:16px 0 4px">Movimentos em ${y}</h2><div class="rows">${txs.slice(0, 40).map(t => txRow(t, true)).join('')}</div>${txs.length > 40 ? `<p class="note">E mais ${txs.length - 40}. Vê todos em Movimentos, filtrando por esta entidade.</p>` : ''}` : ''}`, sh => {
    const f = sh.querySelector('#enf');
    f.addEventListener('change', ev => { if (ev.target.name === 'merge') sh.querySelector('.btn.pri').textContent = ev.target.value ? 'Juntar' : 'Guardar'; });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const err = sh.querySelector('#ferr'), name = f.name.value.trim().slice(0, 60), target = f.merge?.value;
      if (target) return save(() => mergeEnt(id, target), err);
      const clash = findEnt(name);
      if (clash && clash.id !== id) { err.textContent = `Já existe a entidade “${clash.name}”. Para as juntar, escolhe-a em “Juntar com outra entidade”.`; return; }
      save(() => upd('ents', id, {name, category_id:f.cat.value || null}), err);
    });
  });
}

async function mergeEnt(src, dst){
  const a = S.ents[src], b = S.ents[dst];
  for (const tb of ['transactions', 'recurring', 'import_rules']) {
    const {error} = await sb.from(tb).update({entity_id:dst}).eq('entity_id', src);
    if (error) throw error;
  }
  for (const k of ['txs', 'recurring', 'rules']) for (const o of Object.values(S[k])) if (o.entity_id === src) o.entity_id = dst;
  if (!b.category_id && a.category_id) await upd('ents', dst, {category_id:a.category_id});
  await rem('ents', src);
  toast(`“${a.name}” juntou-se a “${b.name}”`);
}

let delArmed = null;
async function delEnt(id, btn){
  if (delArmed !== id) { delArmed = id; btn.textContent = 'Confirmar: apagar'; setTimeout(() => { if (delArmed === id) delArmed = null; }, 4000); return; }
  delArmed = null;
  const nm = S.ents[id]?.name;
  closeSheet();
  try {
    await rem('ents', id);
    for (const k of ['txs', 'recurring', 'rules']) for (const o of Object.values(S[k])) if (o.entity_id === id) o.entity_id = null;
    render(); toast(`Entidade “${nm}” apagada. Os movimentos ficaram sem entidade.`);
  } catch (e) { toast(errMsg(e)); }
}

/* =================== importar extratos =================== */
// Leitor de Excel (SheetJS), carregado só quando é preciso.
const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
let xlsxReady = null;
const loadXLSX = () => xlsxReady ||= new Promise((res, rej) => {
  if (window.XLSX) return res(window.XLSX);
  const s = document.createElement('script'); s.src = XLSX_URL; s.async = true;
  s.onload = () => window.XLSX ? res(window.XLSX) : rej(new Error('XLSX'));
  s.onerror = () => { xlsxReady = null; rej(new Error('Não foi possível carregar o leitor de Excel. Verifica a ligação à internet.')); };
  document.head.appendChild(s);
});
async function readSheetRows(file){
  const X = await loadXLSX();
  const buf = await file.arrayBuffer();
  const isCsv = /\.csv$/i.test(file.name);
  const wb = X.read(buf, {type:'array', raw:isCsv});
  const ws = wb.Sheets[wb.SheetNames[0]];
  return X.utils.sheet_to_json(ws, {header:1, raw:true, defval:null, blankrows:true});
}

let IMP = null; // {accId, tpl, rows:[…], bankBal, bankDate, adjust}
const rulesArr = () => Object.values(S.rules);
const defaultCat = type => catList(type).find(c => /^outr/i.test(c.name))?.id || '';

function buildImport(tpl, accId, parsed){
  const existing = new Set(Object.values(S.txs).map(t => t.import_key).filter(Boolean));
  const seen = {}, fr = friends();
  const rows = parsed.map((mv, i) => {
    const base = importKey(tpl.id, accId, mv); seen[base] = (seen[base] ?? -1) + 1;
    const key = importKey(tpl.id, accId, mv, seen[base]);
    const rule = matchRule(mv.desc, rulesArr());
    const type = mv.amount < 0 ? 'expense' : 'income';
    const pattern = rule ? rule.pattern : suggestPattern(mv.desc);
    const name = (rule && (entName(rule.entity_id) || rule.name)) || niceName(pattern);
    const ent = findEnt(name);
    const okCat = id => id && S.categories[id]?.type === type ? id : '';
    const ruleCat = okCat(rule?.category_id) || okCat(ent?.category_id);
    const xfer = rule?.transfer_account_id && S.accounts[rule.transfer_account_id] && rule.transfer_account_id !== accId ? rule.transfer_account_id : '';
    const withP = !xfer && type === 'expense' && rule?.split_with && fr.includes(rule.split_with) ? rule.split_with : '';
    return {i, ...mv, key, dup: existing.has(key), rule, type, abs: Math.abs(mv.amount), pattern,
      name, cat: ruleCat || defaultCat(type),
      include: !existing.has(key) && !(rule && rule.ignore), action: rule ? 'keep' : 'rule',
      withP, xfer, settle: !!(rule?.settles && S.eshOk), pct: withP ? Number(rule.split_pct ?? 50) : 50, touched: false};
  });
  // saldo mais recente do extrato (o ficheiro pode vir por ordem crescente ou decrescente)
  const withBal = parsed.filter(m => m.balance != null);
  let latest = null;
  if (withBal.length) {
    const asc = withBal[0].date <= withBal[withBal.length - 1].date;
    latest = asc ? withBal[withBal.length - 1] : withBal[0];
  }
  const hadTx = Object.values(S.txs).some(t => t.account_id === accId || t.to_account_id === accId);
  IMP = {accId, tpl, rows, bankBal: latest?.balance ?? null, bankDate: latest?.date || null, adjust: !hadTx};
}

function impNumbers(){
  const rows = IMP.rows.filter(r => !r.dup), inc = rows.filter(r => r.include);
  const delta = inc.reduce((s, r) => s + r.amount, 0);
  const after = (balances()[IMP.accId] || 0) + delta;
  return {rows, inc, after, diff: IMP.bankBal == null ? 0 : IMP.bankBal - after};
}

function vImport(m){
  if (!IMP?.rows) {
    const accs = accList();
    m.innerHTML = `<div class="top"><div><h1>Importar extrato</h1><p class="sub">Lê os movimentos do ficheiro Excel que exportas do homebanking. Revês tudo antes de gravar.</p></div><a class="btn" href="#movimentos">Voltar</a></div>
    ${!S.rulesOk ? `<section class="card" style="margin-bottom:12px"><h2>Falta atualizar a base de dados</h2><p class="csub">Para importar extratos, corre outra vez o ficheiro supabase/schema.sql no SQL Editor do Supabase. Não apaga nada do que já tens.</p></section>` : ''}
    <section class="card narrow"><form id="impf">
     <label class="fl">Conta onde entram os movimentos<select name="acc">${accOpts(IMP?.accId || accs[0]?.id)}</select></label>
     <label class="fl">Ficheiro do banco<input type="file" name="file" accept=".xlsx,.xls,.csv" required style="padding:6px 10px"></label>
     <p class="note" style="margin-top:0">Bancos que a aplicação já conhece: ${TEMPLATES.map(t => esc(t.name)).join(', ')}. Exporta os movimentos em Excel no homebanking. Se o teu banco ainda não estiver na lista, a aplicação avisa.</p>
     <div class="err" id="ferr"></div>
     <div class="fbtn"><button class="btn pri" ${S.rulesOk ? '' : 'disabled'}>Ler ficheiro</button></div>
    </form></section>`;
    $('#impf').addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, err = $('#ferr'), btn = f.querySelector('.btn.pri'), file = f.file.files[0];
      if (!file) { err.textContent = 'Escolhe o ficheiro do banco.'; return; }
      btn.disabled = true; btn.textContent = 'A ler…'; err.textContent = '';
      try {
        const rows = await readSheetRows(file);
        const tpl = detectTemplate(rows);
        if (!tpl) throw new Error('Ainda não conheço o formato deste ficheiro. Envia um exemplo para ser acrescentado à aplicação.');
        const parsed = tpl.parse(rows);
        if (!parsed.length) throw new Error('Não encontrei movimentos neste ficheiro.');
        buildImport(tpl, f.acc.value, parsed);
        render(); window.scrollTo(0, 0);
      } catch (ex) { err.textContent = ex.message || 'Não foi possível ler o ficheiro.'; btn.disabled = false; btn.textContent = 'Ler ficheiro'; }
    });
    return;
  }
  const {rows} = impNumbers();
  const dups = IMP.rows.length - rows.length;
  const fresh = rows.filter(r => !r.rule), known = rows.filter(r => r.rule);
  const entHint = S.entsOk ? ' O nome é a entidade (onde compraste ou de quem recebeste): escreve igual para juntar movimentos na mesma entidade.' : '';
  const dates = IMP.rows.map(r => r.date).sort();
  m.innerHTML = `<div class="top"><div><h1>Rever importação</h1><p class="sub">${esc(IMP.tpl.name)}, conta ${esc(accName(IMP.accId))}. ${IMP.rows.length} movimentos de ${esc(shortDate(dates[0]))} a ${esc(shortDate(dates[dates.length - 1]))}.</p></div><button class="btn" data-act="impcancel">Escolher outro ficheiro</button></div>
  <div class="stats impstats">
   <div class="card stat"><div class="k">Novos</div><div class="v">${fresh.length}</div><div class="h">descrições sem regra</div></div>
   <div class="card stat"><div class="k">Reconhecidos</div><div class="v">${known.length}</div><div class="h">pelas tuas regras</div></div>
   <div class="card stat"><div class="k">Já importados</div><div class="v">${dups}</div><div class="h">ficam de fora</div></div>
  </div>
  <div id="impBal"></div>
  ${fresh.length ? `<section class="card" style="margin-top:12px"><h2>Novos</h2><p class="csub">Dá uma entidade e uma categoria.${entHint} A regra fica guardada e, nas próximas importações, estes movimentos já vêm preenchidos. Movimentos com o mesmo texto são preenchidos em conjunto.</p><div class="imp">${fresh.map(impRow).join('')}</div></section>` : ''}
  ${known.length ? `<section class="card" style="margin-top:12px"><h2>Reconhecidos pelas tuas regras</h2><p class="csub">Já vêm preenchidos. Podes mudar algum só nesta importação. Para mudar a regra, vai a Contas.</p><div class="imp">${known.map(impRow).join('')}</div></section>` : ''}
  ${!rows.length ? `<section class="card" style="margin-top:12px"><p class="csub" style="margin:0">Todos os movimentos deste ficheiro já tinham sido importados. Não há nada novo.</p></section>` : ''}
  ${S.entsOk ? entDatalist() : ''}
  <div class="impbar"><span id="impCount"></span><span style="flex:1"></span><button class="btn" data-act="impcancel">Cancelar</button><button class="btn pri" data-act="impsave" id="impSave">Importar</button></div>`;
  impRefresh();
}

function impRow(r){
  const fr = friends(), out = r.type === 'expense';
  const others = accList().filter(a => a.id !== IMP.accId);
  const catSel = `<select data-f="cat" aria-label="Categoria ou transferência"><option value="">Sem categoria</option><optgroup label="${out ? 'Despesa' : 'Receita'}">${catList(r.type).map(c => `<option value="${esc(c.id)}" ${!r.xfer && c.id === r.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new:${r.type}">+ Nova categoria…</option></optgroup>${others.length ? `<optgroup label="Transferência entre contas tuas">${others.map(a => `<option value="acc:${esc(a.id)}" ${r.xfer === a.id ? 'selected' : ''}>${out ? 'Para' : 'De'} ${esc(a.name)}</option>`).join('')}</optgroup>` : ''}${S.eshOk && S.entsOk ? `<optgroup label="Acerto com uma pessoa"><option value="settle" ${r.settle ? 'selected' : ''}>${out ? 'Paguei a minha parte a esta pessoa' : 'Esta pessoa pagou-me a parte dela'}</option></optgroup>` : ''}</select>`;
  const split = out && fr.length && !r.xfer && !r.settle ? `<select data-f="withP" aria-label="Dividir com"><option value="">Não dividir</option>${fr.map(p => `<option value="${esc(p)}" ${p === r.withP ? 'selected' : ''}>Dividir com ${esc(personFirst(p))}</option>`).join('')}</select>
    <label class="pctl" ${r.withP ? '' : 'hidden'}><input data-f="pct" inputmode="decimal" value="${esc(String(r.pct).replace('.', ','))}" aria-label="A minha parte em %">% meu</label>` : '';
  const ruleLine = r.rule
    ? `<div class="impr lbl">${r.rule.ignore ? 'A tua regra manda ignorar' : 'Regra'}: contém “${esc(r.rule.pattern)}”</div>`
    : `<div class="impr"><select data-f="action" aria-label="Nas próximas importações"><option value="rule" ${r.action === 'rule' ? 'selected' : ''}>Guardar regra para quando contém</option><option value="ignore" ${r.action === 'ignore' ? 'selected' : ''}>Ignorar sempre quando contém</option><option value="none" ${r.action === 'none' ? 'selected' : ''}>Não guardar regra</option></select>
       <input data-f="pattern" value="${esc(r.pattern)}" aria-label="Texto da regra" ${r.action === 'none' ? 'hidden' : ''}></div>`;
  return `<div class="improw ${r.include ? '' : 'off'}" data-i="${r.i}">
   <input type="checkbox" data-f="include" ${r.include ? 'checked' : ''} aria-label="Importar este movimento">
   <div class="impm">
    <div class="impt"><span class="lbl num">${esc(shortDate(r.date))}</span><span class="bank" title="${esc(r.desc)}">${esc(r.desc)}</span><span class="amt ${out ? '' : 'in'}">${out ? '−' : '+'}${esc(fmt(r.abs))}</span></div>
    <div class="impf"><input data-f="name" value="${esc(r.name)}" maxlength="60" list="entDL" aria-label="Entidade" placeholder="Entidade">${catSel}${split}</div>
    ${ruleLine}
   </div></div>`;
}

function impRefresh(){
  const {inc, after, diff} = impNumbers();
  const c = $('#impCount'); if (c) c.textContent = `${inc.length} ${inc.length === 1 ? 'movimento' : 'movimentos'} para importar`;
  const b = $('#impSave'); if (b) { b.textContent = `Importar ${inc.length || ''}`.trim(); b.disabled = !inc.length; }
  const box = $('#impBal'); if (!box) return;
  if (IMP.bankBal == null) { box.innerHTML = ''; return; }
  box.innerHTML = `<section class="card" style="margin-top:12px"><h2>Saldo</h2>
   <p class="csub" style="margin-bottom:0">No extrato, o saldo a ${esc(shortDate(IMP.bankDate))} era <b class="num" style="color:var(--ink);font-weight:500">${esc(fmt(IMP.bankBal))}</b>. Depois de importar, a conta ${esc(accName(IMP.accId))} fica com <b class="num" style="color:var(--ink);font-weight:500">${esc(fmt(after))}</b> na aplicação.${diff ? '' : ' Batem certo.'}</p>
   ${diff ? `<label class="chk" style="margin:10px 0 0"><input type="checkbox" id="impAdj" ${IMP.adjust ? 'checked' : ''}> Ajustar o saldo inicial da conta em ${diff > 0 ? '+' : '−'}${esc(fmt(Math.abs(diff)))} para ficar igual ao banco</label>
    <p class="note">Faz sentido quando começas a importar ou se faltaram movimentos antigos. Se ignoraste transferências entre as tuas contas, a diferença pode ser normal.</p>` : ''}</section>`;
  $('#impAdj')?.addEventListener('change', e => { IMP.adjust = e.target.checked; });
}

// Alterações na lista: guardar no estado e copiar para movimentos novos com o mesmo texto.
function impChange(e){
  const el = e.target.closest('[data-f]'), rowEl = e.target.closest('.improw'); if (!el || !rowEl || !IMP) return;
  const r = IMP.rows[+rowEl.dataset.i], f = el.dataset.f;
  const val = el.type === 'checkbox' ? el.checked : el.value;
  r[f] = f === 'pct' ? Number(String(val).replace(',', '.')) : val;
  if (f === 'cat') {
    r.settle = val === 'settle'; if (r.settle) { r.cat = ''; r.withP = ''; }
    if (String(val).startsWith('acc:')) { r.xfer = val.slice(4); r.cat = ''; r.withP = ''; } else r.xfer = '';
    const ws = rowEl.querySelector('[data-f=withP]'); if (ws) { ws.hidden = !!(r.xfer || r.settle); if (r.xfer || r.settle) { ws.value = ''; rowEl.querySelector('.pctl').hidden = true; } }
  }
  if (f !== 'include' && f !== 'pattern') r.touched = true;
  if (f === 'name' && e.type === 'change') {
    const en = findEnt(r.name);
    if (en?.category_id && S.categories[en.category_id]?.type === r.type) { r.cat = en.category_id; const s = rowEl.querySelector('[data-f=cat]'); if (s) s.value = r.cat; }
  }
  if (f === 'include') rowEl.classList.toggle('off', !val);
  if (f === 'withP') rowEl.querySelector('.pctl').hidden = !val;
  if (f === 'action') {
    rowEl.querySelector('[data-f=pattern]').hidden = val === 'none';
    if (val === 'ignore') { r.include = false; rowEl.querySelector('[data-f=include]').checked = false; rowEl.classList.add('off'); }
  }
  if (e.type === 'change' && !r.rule && ['name','cat','withP','pct','action'].includes(f)) {
    for (const o of IMP.rows) {
      if (o === r || o.rule || o.dup || o.touched || o.pattern !== r.pattern || o.type !== r.type) continue;
      o[f] = r[f]; if (f === 'cat') { o.xfer = r.xfer; o.settle = r.settle; if (r.xfer || r.settle) o.withP = ''; }
      const oe = document.querySelector(`.improw[data-i="${o.i}"]`); if (!oe) continue;
      const inp = oe.querySelector(`[data-f="${f}"]`); if (inp) inp.value = f === 'pct' ? String(r.pct).replace('.', ',') : f === 'cat' && r.xfer ? 'acc:' + r.xfer : f === 'cat' && r.settle ? 'settle' : r[f];
      if (f === 'cat') { const ws = oe.querySelector('[data-f=withP]'); if (ws) { ws.hidden = !!r.xfer; if (r.xfer) { ws.value = ''; oe.querySelector('.pctl').hidden = true; } } }
      if (f === 'withP') oe.querySelector('.pctl').hidden = !r[f];
      if (f === 'action') { oe.querySelector('[data-f=pattern]').hidden = r[f] === 'none'; if (r[f] === 'ignore') { o.include = false; oe.querySelector('[data-f=include]').checked = false; oe.classList.add('off'); } }
    }
  }
  impRefresh();
}
document.addEventListener('input', e => { if (e.target.closest('.imp')) impChange(e); });
document.addEventListener('change', e => { if (e.target.closest('.imp')) impChange(e); });

async function impSave(btn){
  const {rows, inc, diff} = impNumbers();
  for (const r of inc) if (r.type === 'expense' && r.withP && !(r.pct >= 0 && r.pct < 100)) { toast(`A tua parte em “${r.name}” tem de ser entre 0% e 99%.`); return; }
  for (const r of inc) if (r.settle && !r.name.trim()) { toast('Num acerto com uma pessoa, escreve o nome dela no campo da entidade.'); return; }
  btn.disabled = true; btn.textContent = 'A importar…';
  try {
    // 0. entidades que ainda não existem
    const idOf = await ensureEntities(rows.filter(r => r.include || (!r.rule && r.action === 'rule')).map(r => ({name:r.name, cat:r.cat})));
    // 1. regras novas (uma por texto)
    const have = new Set(rulesArr().map(r => r.pattern)), newRules = [];
    for (const r of rows) {
      if (r.rule || r.action === 'none') continue;
      const p = norm(r.pattern).slice(0, 80);
      if (p.length < 2 || have.has(p)) continue;
      have.add(p);
      const ig = r.action === 'ignore';
      newRules.push({pattern:p, name: ig ? '' : r.name.trim().slice(0, 60), category_id: ig ? null : (r.cat || null), ignore: ig, ...(S.entsOk ? {entity_id: ig ? null : idOf(r.name)} : {}),
        split_with: !ig && !r.xfer && r.type === 'expense' && r.withP ? r.withP : null, split_pct: !ig && !r.xfer && r.type === 'expense' && r.withP ? r.pct : null,
        ...(r.xfer && !ig ? {transfer_account_id:r.xfer, category_id:null} : {}),
        ...(r.settle && !ig ? {settles:true, category_id:null, split_with:null, split_pct:null} : {})});
    }
    if (newRules.length) { const {data, error} = await sb.from('import_rules').insert(newRules).select(); if (error) throw error; for (const x of data) S.rules[x.id] = x; }
    // 2. divisões das despesas partilhadas
    const toSplit = inc.filter(r => r.type === 'expense' && r.withP && !r.xfer && !r.settle);
    const splitIds = new Map();
    if (toSplit.length) {
      const sRows = toSplit.map(r => { const c = catOf(r.cat); return {kind:'expense', creditor:uid, debtor:r.withP, amount:Math.max(1, Math.round(r.abs * (100 - r.pct) / 100)), total:r.abs, description:(r.name || r.desc).slice(0, 120), category_name:(r.cat ? c.name : '').slice(0, 40), category_color:r.cat ? c.color : '', date:r.date}; });
      const {data, error} = await sb.from('splits').insert(sRows).select(); if (error) throw error;
      data.forEach((s, k) => { S.splits[s.id] = s; splitIds.set(toSplit[k], s.id); });
    }
    // 3. movimentos (em blocos; os já existentes são ignorados pela base de dados)
    const txRows = inc.map(r => ({type: r.xfer ? 'transfer' : r.settle ? (r.amount < 0 ? 'settle_out' : 'settle_in') : r.type, amount:r.abs, date:r.date, note: S.entsOk && idOf(r.name) ? '' : (r.name || '').trim().slice(0, 120), bank_desc:r.desc.slice(0, 200), import_key:r.key, split_id:splitIds.get(r) || null, ...(S.entsOk ? {entity_id:idOf(r.name)} : {}),
      // numa transferência, o dinheiro sai da conta de onde saiu (o extrato diz pelo sinal)
      ...(r.xfer ? {account_id: r.amount < 0 ? IMP.accId : r.xfer, to_account_id: r.amount < 0 ? r.xfer : IMP.accId, category_id:null} : {account_id:IMP.accId, to_account_id:null, category_id: r.settle ? null : (r.cat || null)})}));
    let done = 0;
    for (let k = 0; k < txRows.length; k += 200) {
      const {data, error} = await sb.from('transactions').upsert(txRows.slice(k, k + 200), {onConflict:'user_id,import_key', ignoreDuplicates:true}).select();
      if (error) throw error;
      for (const t of data || []) { S.txs[t.id] = t; done++; }
    }
    // acertos com pessoas de fora: o que a pessoa te pagou (ou tu lhe pagaste) abate ao que deve
    const setl = inc.filter(r => r.settle).map(r => { const t = Object.values(S.txs).find(x => x.import_key === r.key); const e = idOf(r.name); return t && e ? {entity_id:e, transaction_id:t.id, kind:'payment', amount: r.amount < 0 ? r.abs : -r.abs, date:r.date} : null; }).filter(Boolean);
    if (setl.length) { const {data, error} = await sb.from('entity_shares').insert(setl).select(); if (error) throw error; for (const x of data) S.esh[x.id] = x; }
    // 4. acertar o saldo inicial, se pedido
    if (IMP.adjust && diff) { const a = S.accounts[IMP.accId]; await upd('accounts', a.id, {initial:(a.initial || 0) + diff}); }
    const last = inc.map(r => r.date).sort().pop();
    IMP = null; S.month = monthKey(last || today()); S.f = {q:'', acc:'', cat:'', type:'', person:S.f.person};
    toast(`${done} ${done === 1 ? 'movimento importado' : 'movimentos importados'}${newRules.length ? `, ${newRules.length} ${newRules.length === 1 ? 'regra nova' : 'regras novas'}` : ''}`);
    location.hash = 'movimentos';
  } catch (e) {
    btn.disabled = false; btn.textContent = 'Importar';
    toast(/import_key|bank_desc|import_rules/.test(e?.message || '') ? 'Falta atualizar a base de dados: corre outra vez o supabase/schema.sql.' : errMsg(e));
  }
}

function vRules(){
  const list = rulesArr().sort((a, b) => a.pattern.localeCompare(b.pattern));
  return `<section class="card"><div class="hd"><div><h2>Regras de importação</h2><p class="csub">Como as descrições do banco passam a nomes teus. Só tu as vês.</p></div><div class="fbtn" style="margin:0"><button class="btn sm" data-act="newrule">${svg('plus')}Nova regra</button><a class="btn sm pri" href="#importar">Importar extrato</a></div></div>
   ${!S.rulesOk ? '<p class="note">Falta atualizar a base de dados para usar a importação: corre outra vez o supabase/schema.sql.</p>'
     : list.length ? `<div class="rows">${list.map(r => `<button class="r" data-act="editrule" data-id="${esc(r.id)}"><span class="t"><strong>Contém “${esc(r.pattern)}”</strong><span>${r.ignore ? 'Ignorar' : r.settles ? `Acerto com ${esc(entName(r.entity_id) || 'a pessoa')}` : r.transfer_account_id ? `Transferência de ou para ${esc(accName(r.transfer_account_id))}${entName(r.entity_id) ? ', ' + esc(entName(r.entity_id)) : ''}` : `${esc(entName(r.entity_id) || r.name || 'sem entidade')}${r.category_id ? ', ' + esc(catOf(r.category_id).name) : ''}${r.split_with ? `, dividido com ${esc(personFirst(r.split_with))}` : ''}`}</span></span></button>`).join('')}</div>`
     : '<div class="empty">Ainda não tens regras. São criadas quando importas o primeiro extrato.</div>'}</section>`;
}

function ruleSheet(id){
  const r = id ? S.rules[id] : null, fr = friends();
  const catOptsAll = catOpts(['expense','income'], r?.category_id);
  openSheet(`<h2>${r ? 'Editar regra' : 'Nova regra'}</h2><form id="rlf" data-split="${r?.split_with ? '1' : ''}">
   <label class="fl">Quando a descrição do banco contém<input name="pattern" required maxlength="80" value="${esc(r?.pattern || '')}" placeholder="Ex.: CONTINENTE" autocomplete="off" style="text-transform:uppercase"></label>
   <label class="chk"><input type="checkbox" name="ignore" ${r?.ignore ? 'checked' : ''}> Ignorar estes movimentos (não importar)</label>
   <div class="rl-apply" ${r?.ignore ? 'hidden' : ''}>
    <div class="fl2"><label class="fl">Entidade<input name="name" maxlength="60" list="entDL" value="${esc(entName(r?.entity_id) || r?.name || '')}" autocomplete="off" placeholder="Ex.: Continente"></label>${entDatalist()}
    <label class="fl">Categoria<select name="cat"><option value="">Sem categoria</option>${catOptsAll}</select></label></div>
    ${S.eshOk ? `<label class="chk"><input type="checkbox" name="settles" ${r?.settles ? 'checked' : ''}> É um acerto com esta pessoa (ex.: o MB WAY de um amigo a pagar a parte dele)</label>` : ''}
    ${S.valsOk ? `<label class="fl">Ou transferência para/de outra conta tua<select name="xfer"><option value="">Não é transferência</option>${accList().map(a => `<option value="${esc(a.id)}" ${a.id === r?.transfer_account_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
    ${fr.length ? `<div class="fl2"><label class="fl">Dividir com (só despesas)<select name="with"><option value="">Não dividir</option>${fr.map(p => `<option value="${esc(p)}" ${p === r?.split_with ? 'selected' : ''}>${esc(personName(p))}</option>`).join('')}</select></label>
    <label class="fl sp">A minha parte (%)<input name="pct" inputmode="decimal" value="${esc(String(r?.split_pct ?? 50).replace('.', ','))}"></label></div>` : ''}
   </div>
   <p class="note" style="margin-top:0">Se várias regras servirem, conta a de texto mais comprido. As regras aplicam-se às importações seguintes; os movimentos já importados não mudam.</p>
   <div class="err" id="ferr"></div>${fbtns(r && 'delrule', id)}
  </form>`, sh => {
    const f = sh.querySelector('#rlf');
    f.addEventListener('change', () => { sh.querySelector('.rl-apply').hidden = f.ignore.checked; if (f.with) f.dataset.split = f.with.value ? '1' : ''; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const pattern = norm(f.pattern.value).slice(0, 80), err = sh.querySelector('#ferr'), ig = f.ignore.checked;
      if (pattern.length < 2) { err.textContent = 'Escreve pelo menos 2 letras.'; return; }
      if (rulesArr().some(x => x.pattern === pattern && x.id !== id)) { err.textContent = 'Já existe uma regra com este texto.'; return; }
      const withP = !ig && f.with?.value || null, pct = withP ? Number(String(f.pct.value).replace(',', '.')) : null;
      if (withP && !(pct >= 0 && pct < 100)) { err.textContent = 'A tua parte tem de ser entre 0% e 99%.'; return; }
      const st = !ig && !!f.settles?.checked;
      if (st && !f.name.value.trim()) { err.textContent = 'Num acerto, escreve o nome da pessoa no campo Entidade.'; return; }
      const xf = !ig && !st && f.xfer?.value || null;
      const row = {pattern, ignore:ig, name: ig ? '' : f.name.value.trim(), category_id: ig || xf ? null : (f.cat.value || null), split_with: xf || st ? null : withP, split_pct: xf || st ? null : pct, ...(S.valsOk ? {transfer_account_id:xf} : {}), ...(S.eshOk ? {settles:st} : {})};
      if (st) row.category_id = null;
      save(async () => { if (S.entsOk) row.entity_id = ig ? null : await ensureEntity(row.name, row.category_id); return id ? upd('rules', id, row) : ins('rules', row); }, err);
    });
  });
}

/* =================== pessoas de fora =================== */
// Pessoas com quem tens contas (entidades com partes ou pagamentos), por saldo.
const extPeople = () => [...ESH_BAL.keys()].filter(id => S.ents[id]).sort((a, b) => Math.abs(extBal(b)) - Math.abs(extBal(a)) || entName(a).localeCompare(entName(b), 'pt'));
function extSection(){
  if (!S.eshOk || !S.entsOk) return S.entsOk ? `<section class="card" style="margin-top:12px"><h2>Pessoas de fora</h2><p class="csub">Para dividir despesas com quem não usa a aplicação, corre outra vez o supabase/schema.sql no SQL Editor do Supabase.</p></section>` : '';
  const ppl = extPeople(), open = ppl.filter(id => extBal(id)), even = ppl.filter(id => !extBal(id));
  return `<section class="card" style="margin-top:12px"><div class="hd"><div><h2>Pessoas de fora</h2><p class="csub">Amigos e outras pessoas sem conta na aplicação. Só tu as vês. Para dividir uma despesa com elas, usa “Dividir esta despesa” ao registá-la.</p></div><button class="btn sm" data-act="extpay" data-id="">Registar pagamento</button></div>
   ${open.length ? `<div class="stats people">${open.map(id => { const b = extBal(id); return `<div class="card stat"><div class="k">${esc(entName(id))}</div>
     <div class="v ${b > 0 ? 'pos' : 'neg'}">${esc(fmt(Math.abs(b)))}</div><div class="h">${b > 0 ? `${esc(entName(id))} deve-te este valor` : `Deves este valor a ${esc(entName(id))}`}</div>
     <div class="fbtn" style="justify-content:flex-start;margin-top:10px"><button class="btn sm pri" data-act="extpay" data-id="${esc(id)}">${b > 0 ? 'Recebi' : 'Paguei'}</button><button class="btn sm" data-act="exthist" data-id="${esc(id)}">Histórico</button></div></div>`; }).join('')}</div>`
     : `<div class="empty">${ppl.length ? 'Ninguém te deve nada, nem tu deves a ninguém.' : 'Ainda não dividiste despesas com pessoas de fora.'}</div>`}
   ${even.length ? `<p class="note">Contas certas com ${even.map(id => `<button class="link" style="min-height:auto" data-act="exthist" data-id="${esc(id)}">${esc(entName(id))}</button>`).join(', ')}.</p>` : ''}
  </section>`;
}

// Registar um pagamento recebido de (ou feito a) uma pessoa de fora
function extPaySheet(eid){
  const b = eid ? extBal(eid) : 0, accs = accList().filter(a => !isInv(a));
  const nm = eid ? entName(eid) : '';
  const def = accs.find(a => a.kind === 'bank') || accs[0];
  openSheet(`<h2>Registar pagamento${nm ? ` de ou para ${esc(nm)}` : ''}</h2>
  ${eid && b ? `<p class="csub" style="margin-top:-8px">${b > 0 ? `${esc(nm)} deve-te ${esc(fmt(b))}.` : `Deves ${esc(fmt(-b))} a ${esc(nm)}.`}</p>` : ''}
  <form id="xpf">
   <div class="seg"><label><input type="radio" name="dir" value="in" ${b >= 0 ? 'checked' : ''}>Recebi</label><label><input type="radio" name="dir" value="out" ${b < 0 ? 'checked' : ''}>Paguei</label></div>
   <label class="fl">Pessoa<input name="who" list="entDL" maxlength="60" autocomplete="off" placeholder="Nome, ex.: Rui" value="${esc(nm)}"></label>${entDatalist()}
   <div class="fl2"><label class="fl">Valor (€)<input class="big" name="amount" inputmode="decimal" autocomplete="off" value="${b ? esc(toInput(Math.abs(b))) : ''}" placeholder="0,00"></label>
   <label class="fl">Data<input class="big" type="date" name="date" value="${today()}" required style="font-size:15px"></label></div>
   <label class="chk"><input type="checkbox" name="reg" checked> Registar na conta</label>
   <label class="fl regacc">Conta onde ${b < 0 ? 'saiu' : 'entrou'} o dinheiro<select name="acc">${accOpts(def?.id)}</select></label>
   <div class="payclass">${catChips('expense', null)}</div>
   <p class="note" style="margin-top:-4px" id="xpNote"></p>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Registar</button></div>
  </form>`, sh => {
    const f = sh.querySelector('#xpf');
    const sync = () => {
      const out = f.querySelector('input[name=dir]:checked').value === 'out';
      sh.querySelector('.regacc').hidden = !f.reg.checked; sh.querySelector('.regacc').firstChild.textContent = `Conta onde ${out ? 'saiu' : 'entrou'} o dinheiro`;
      sh.querySelector('.payclass').hidden = !(out && f.reg.checked);
      sh.querySelector('#xpNote').textContent = out ? 'O que pagas conta como despesa tua, com a categoria que escolheres.' : 'Não conta como receita: a tua despesa já foi só a tua parte. Muda o saldo da conta e o que essa pessoa te deve.';
    };
    sync(); f.addEventListener('change', sync);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const who = f.who.value.trim(), amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!who) { err.textContent = 'Escreve o nome da pessoa.'; return; }
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 30,00.'; return; }
      if (f.reg.checked && !f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const out = f.querySelector('input[name=dir]:checked').value === 'out', date = f.date.value || today();
      save(async () => {
        const entId = await ensureEntity(who);
        let tx = null;
        if (f.reg.checked) tx = await ins('txs', {type: out ? 'settle_out' : 'settle_in', amount, account_id:f.acc.value, date, note:'', entity_id:entId, category_id: out ? f.querySelector('input[name=cat_expense]:checked')?.value || null : null, to_account_id:null});
        await ins('esh', {entity_id:entId, transaction_id:tx?.id || null, kind:'payment', amount: out ? amount : -amount, date});
        toast(out ? `Pagamento a ${who} registado` : `Recebido de ${who} registado`);
      }, err);
    });
  });
}

function extHistSheet(eid){
  const b = extBal(eid), nm = entName(eid);
  const rows = Object.values(S.esh).filter(x => x.entity_id === eid).sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : -byCreated(x, y));
  openSheet(`<h2>${esc(nm)}</h2><p class="csub" style="margin-top:-8px">${b > 0 ? `Deve-te ${esc(fmt(b))}.` : b < 0 ? `Deves-lhe ${esc(fmt(-b))}.` : 'Contas certas.'} A verde, o que fica a dever-te; a vermelho, o que já te pagou ou ficas a dever.</p>
  <div class="rows">${rows.map(x => {
    const t = x.transaction_id ? S.txs[x.transaction_id] : null;
    const title = x.kind === 'share' ? `Parte em ${t ? (entName(t.entity_id) || t.note || catOf(t.category_id).name) : 'despesa'}` : x.amount < 0 ? `${nm} pagou-te` : `Pagaste a ${nm}`;
    const sub = x.kind === 'share' && t ? `Pagaste ${fmt(t.amount)} com ${accName(t.account_id)}` : t ? `${x.amount < 0 ? 'Entrou em' : 'Saiu de'} ${accName(t.account_id)}` : 'Sem movimento na conta';
    return `<button class="r" data-act="${t ? 'edittx' : 'delesh'}" data-id="${esc(t ? t.id : x.id)}">${dot(x.amount > 0 ? '#3E9A6A' : '#B42318')}<span class="t"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="meta">${esc(shortDate(x.date))}</span><span class="amt ${x.amount > 0 ? 'in' : 'neg'}">${x.amount > 0 ? '+' : '−'}${esc(fmt(Math.abs(x.amount)))}</span></button>`;
  }).join('') || '<div class="empty">Sem registos.</div>'}</div>
  <p class="note">Toca numa linha para abrir o movimento. Um pagamento sem movimento na conta apaga-se ao tocar.</p>
  <div class="fbtn"><button type="button" class="btn" data-act="close">Fechar</button><button type="button" class="btn pri" data-act="extpay" data-id="${esc(eid)}">Registar pagamento</button></div>`);
}

/* =================== folhas (formulários) =================== */
function openSheet(html, onMount){
  $('#sheet').innerHTML = '<div class="grab" aria-hidden="true"></div>' + html; $('#ov').classList.add('on'); $('#sheet').scrollTop = 0;
  const f = $('#sheet').querySelector('input:not([type=radio]):not([type=checkbox]),select');
  if (f && matchMedia('(min-width:721px)').matches) f.focus();
  onMount && onMount($('#sheet'));
}
function closeSheet(){ $('#ov').classList.remove('on'); $('#sheet').innerHTML = ''; }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') closeSheet(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#ov').classList.contains('on')) closeSheet();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-act]')) { e.preventDefault(); e.target.click(); }
});

const catTile = (c, sel) => `<label class="ctile"><input type="radio" name="cat_${c.type}" value="${esc(c.id)}" ${c.id === sel ? 'checked' : ''}>${ict(c)}<span class="cn">${esc(c.name)}</span></label>`;
const catChips = (type, sel) => `<div class="fl for-${type}" style="margin-bottom:6px">Categoria</div><div class="cgrid for-${type}" role="radiogroup" aria-label="Categoria">${catList(type).map(c => catTile(c, sel)).join('')}<button type="button" class="ctile add" data-act="catnew" data-type="${type}"><span class="ict">${svg('plus')}</span><span class="cn">Nova</span></button></div>`;
// Opções de categoria para listas de escolha, com "+ Nova categoria…" no fim de cada grupo.
const catOpts = (types, sel) => types.map(tp => `<optgroup label="${tp === 'expense' ? 'Despesas' : 'Receitas'}">${catList(tp).map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new:${tp}">+ Nova categoria de ${tp === 'expense' ? 'despesa' : 'receita'}…</option></optgroup>`).join('');
const accOpts = sel => accList().concat(sel && S.accounts[sel]?.archived ? [S.accounts[sel]] : []).map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const segType = (types, cur) => `<div class="seg">${types.map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${v === cur ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
const fbtns = (delAct, id) => `<div class="fbtn">${delAct ? `<button type="button" class="btn dng" data-act="${delAct}" data-id="${esc(id)}">Apagar</button>` : ''}<button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>`;

async function save(fn, errEl){
  const btn = $('#sheet .btn.pri'); if (btn) btn.disabled = true;
  try { await fn(); closeSheet(); }
  catch (e) { if (errEl) errEl.textContent = errMsg(e); if (btn) btn.disabled = false; }
}

function txSheet(id, preset){
  const t = id ? S.txs[id] : null, type = t?.type || preset?.type || 'expense', accs = accList();
  const sp = splitOfTx(t), mySplit = sp && sp.kind === 'expense' && sp.creditor === uid ? sp : null;
  const exts = t ? extOf(t.id) : [];
  const canExt = S.eshOk && S.entsOk;
  const splitHtml = splitBoxHtml({withP:mySplit?.debtor || '', hh:mySplit?.amount || 0, ext:exts.map(x => ({name:entName(x.entity_id), amt:x.amount})), amount:t?.amount || 0, mode: !t ? 'pct' : t.split_mode === 'amount' ? 'amt' : t.split_mode === 'pct' ? 'pct' : undefined});
  const defAcc = t?.account_id || (preset?.to ? (accs.find(a => a.id !== preset.to && !isInv(a)) || accs.find(a => a.id !== preset.to))?.id : accs[0]?.id);
  const toAcc = t?.to_account_id || preset?.to || accs.find(a => a.id !== defAcc)?.id;
  openSheet(`<h2>${t ? 'Editar movimento' : 'Novo movimento'}</h2>
  <form id="tf" data-type="${type}">
   ${segType([['expense','Despesa'],['income','Receita'],['transfer','Transferência']], type)}
   <label class="amtbig"><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" aria-label="Valor em euros" value="${t ? esc(toInput(t.amount)) : ''}"><span>€</span></label>
   ${catChips('expense', type === 'expense' ? (t?.category_id || preset?.cat) : null)}${catChips('income', type === 'income' ? t?.category_id : null)}
   ${S.entsOk ? `<label class="fl not-transfer">Entidade<input name="ent" list="entDL" maxlength="60" autocomplete="off" placeholder="Onde compraste ou de quem recebeste, ex.: Continente" value="${esc(entName(t?.entity_id))}"></label>${entDatalist()}` : ''}
   ${splitHtml}
   <div class="fl2"><label class="fl"><span class="not-transfer">Conta</span><span class="for-transfer">Sai de</span><select name="acc">${accOpts(defAcc)}</select></label>
   <label class="fl for-transfer">Entra em<select name="to">${accOpts(toAcc)}</select></label>
   <label class="fl">Data<input type="date" name="date" value="${esc(t?.date || today())}" required></label></div>
   <label class="fl not-transfer">Nota<input name="note" maxlength="120" autocomplete="off" placeholder="Opcional" value="${esc(t?.note || '')}"></label>
   <label class="fl for-transfer">Nota<input name="note2" maxlength="120" autocomplete="off" placeholder="Opcional" value="${esc(t?.note || '')}"></label>
   <div class="err" id="ferr"></div>${fbtns(t && 'deltx', id)}
  </form>`, sh => {
    const f = sh.querySelector('#tf');
    const spl = splitBoxLogic(sh, f);
    const fit = () => { const v = f.amount.value || '0,00'; f.amount.style.width = [...v].reduce((w, ch) => w + (/[,.\s]/.test(ch) ? .4 : 1), .3) + 'ch'; };
    fit(); f.amount.addEventListener('input', fit);
    let catTouched = !!t;
    const autoCat = () => {
      const e = findEnt(f.ent?.value); if (!e?.category_id || catTouched) return;
      const radio = f.querySelector(`input[name=cat_${f.dataset.type}][value="${CSS.escape(e.category_id)}"]`); if (radio) radio.checked = true;
    };
    f.addEventListener('input', e => { if (e.target.name === 'ent') autoCat(); });
    f.addEventListener('change', e => { if (e.target.name === 'type') { f.dataset.type = e.target.value; autoCat(); } if (/^cat_/.test(e.target.name)) catTouched = true; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 12,50.'; f.amount.focus(); return; }
      if (!f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const note = (type === 'transfer' ? f.note2.value : f.note.value).trim();
      const row = {type, amount, account_id:f.acc.value, date:f.date.value || today(), note, to_account_id:null, category_id:null};
      if (type === 'transfer') { if (!f.to.value || f.to.value === f.acc.value) { err.textContent = 'Escolhe duas contas diferentes.'; return; } row.to_account_id = f.to.value; }
      else { const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe a categoria.'; return; } row.category_id = c.value; }
      const v = type === 'expense' ? spl.validate() : {ok:true, withP:'', hh:0, ext:[]};
      if (!v.ok) { err.textContent = v.msg; return; }
      const c = v, withP = v.withP;
      const ext = type === 'expense' && canExt ? v.ext : [];
      if (S.txModeOk) row.split_mode = withP || ext.length ? (v.mode === 'amt' ? 'amount' : 'pct') : null;
      save(async () => {
        if (S.entsOk) row.entity_id = type === 'transfer' ? null : await ensureEntity(f.ent?.value, row.category_id);
        let splitId = mySplit?.id || null;
        if (withP) {
          const cat = catOf(row.category_id);
          const sRow = {kind:'expense', creditor:uid, debtor:withP, amount:c.hh, total:amount, description:(entName(row.entity_id) || row.note || cat.name).slice(0, 120), category_name:cat.name.slice(0, 40), category_color:cat.color, date:row.date};
          if (mySplit) await upd('splits', mySplit.id, sRow); else splitId = (await ins('splits', sRow)).id;
          row.split_id = splitId;
        } else if (mySplit) row.split_id = null;
        const saved = id ? await upd('txs', id, row) : await ins('txs', row);
        if (!withP && mySplit) await rem('splits', mySplit.id);
        // partes das pessoas de fora: substitui as que havia
        if (canExt) {
          for (const o of extOf(saved.id)) await rem('esh', o.id);
          if (ext.length) {
            const idOf = await ensureEntities(ext.map(x => ({name:x.name})));
            const {data, error} = await sb.from('entity_shares').insert(ext.map(x => ({entity_id:idOf(x.name), transaction_id:saved.id, kind:'share', amount:x.amt, date:row.date}))).select();
            if (error) throw error;
            for (const s of data) S.esh[s.id] = s;
          }
          render();
        }
      }, err);
    });
  });
}

function accSheet(id){
  const a = id ? S.accounts[id] : null;
  const used = id && Object.values(S.txs).some(t => t.account_id === id || t.to_account_id === id);
  openSheet(`<h2>${a ? 'Editar conta' : 'Nova conta'}</h2><form id="af">
   <label class="fl">Nome<input name="name" required maxlength="60" value="${esc(a?.name || '')}" placeholder="Ex.: Conta à ordem" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${a?.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo inicial (€)<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${a ? esc(toInput(a.initial || 0)) : ''}"></label></div>
   <p class="note" id="accNote" style="margin-top:-4px"></p>
   <div class="err" id="ferr"></div>
   <div class="fbtn">${a ? (used ? `<button type="button" class="btn dng" data-act="archacc" data-id="${esc(id)}">${a.archived ? 'Reativar' : 'Arquivar'}</button>` : `<button type="button" class="btn dng" data-act="delacc" data-id="${esc(id)}">Apagar</button>`) : ''}<button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>`, sh => {
    const f = sh.querySelector('#af');
    const note = () => { sh.querySelector('#accNote').textContent = f.kind.value === 'invest'
      ? 'Numa conta de investimento, o saldo inicial é o dinheiro que lá puseste até hoje (não o valor atual). Os reforços seguintes registam-se como transferências para esta conta, e o valor regista-se em Investimentos.'
      : 'O saldo antes do primeiro movimento que registares aqui. Num cartão de crédito com dívida, escreve o valor com sinal menos, por exemplo -250.'; };
    note(); f.kind.addEventListener('change', note);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const init = f.initial.value.trim() ? parseAmount(f.initial.value) : 0, err = sh.querySelector('#ferr');
      if (isNaN(init)) { err.textContent = 'Escreve o saldo só com números, por exemplo 1250,40.'; return; }
      const row = {name:f.name.value.trim(), kind:f.kind.value, initial:init};
      save(() => id ? upd('accounts', id, row) : ins('accounts', row), err);
    });
  });
}

/* ---------- criar categorias em qualquer sítio ---------- */
// Grava uma categoria nova (ou devolve a que já existe com o mesmo nome) sem redesenhar o ecrã,
// para não perder o que estava a ser preenchido.
async function addCat(name, type){
  const ex = catList(type).find(c => c.name.toLowerCase() === name.toLowerCase()); if (ex) return ex;
  const row = {name, type, color:PALETTE[catList().length % PALETTE.length], icon:iconOf({name, type})};
  const data = await q('categories', r => sb.from('categories').insert(r).select().single(), row);
  S.categories[data.id] = data; return data;
}
// Pequeno campo "Nome + Criar" no lugar de um botão ou de uma lista de escolha.
function catNewInline(anchor, type, onDone){
  if (anchor.nextElementSibling?.classList.contains('newcat')) return anchor.nextElementSibling.querySelector('input').focus();
  const box = document.createElement('span'); box.className = 'newcat';
  box.innerHTML = `<input maxlength="40" autocomplete="off" placeholder="Nova categoria de ${type === 'expense' ? 'despesa' : 'receita'}" aria-label="Nome da nova categoria"><button type="button" class="btn sm pri">Criar</button><button type="button" class="btn sm" aria-label="Cancelar">×</button>`;
  anchor.hidden = true; anchor.after(box);
  const inp = box.querySelector('input'), [ok, no] = box.querySelectorAll('button');
  const close = () => { box.remove(); anchor.hidden = false; };
  const go = async () => {
    const name = inp.value.trim(); if (!name) return inp.focus();
    ok.disabled = true;
    try { const c = await addCat(name, type); close(); onDone(c); toast(`Categoria “${c.name}” criada`); }
    catch (er) { ok.disabled = false; toast(errMsg(er)); }
  };
  ok.addEventListener('click', go); no.addEventListener('click', close);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
  inp.focus();
}
// Nas listas de escolha, "+ Nova categoria…" abre o campo e, depois de criar, fica escolhida.
document.addEventListener('focusin', e => { if (e.target.tagName === 'SELECT') e.target.dataset.prev = e.target.value; });
document.addEventListener('change', e => {
  const sel = e.target; if (sel.tagName !== 'SELECT' || !sel.value.startsWith('__new:')) return;
  e.stopImmediatePropagation();
  const type = sel.value.slice(6); sel.value = sel.dataset.prev || '';
  catNewInline(sel, type, c => {
    document.querySelectorAll(`select option[value="__new:${type}"]`).forEach(o => { const n = document.createElement('option'); n.value = c.id; n.textContent = c.name; o.before(n); });
    sel.value = c.id; sel.dataset.prev = c.id; sel.dispatchEvent(new Event('change', {bubbles:true}));
  });
}, true);

/* ---------- apagar categorias (mesmo as que estão em uso) ---------- */
function catUse(id){
  const n = o => Object.values(o).filter(x => x.category_id === id).length;
  return {txs:n(S.txs), rec:n(S.recurring), rules:n(S.rules), ents:n(S.ents)};
}
function delCatSheet(id){
  const c = S.categories[id]; if (!c) return;
  const u = catUse(id);
  if (!u.txs && !u.rec && !u.rules && !u.ents) return del('categories', id, 'Categoria');
  const parts = [u.txs && `${u.txs} ${u.txs === 1 ? 'movimento' : 'movimentos'}`, u.rec && `${u.rec} ${u.rec === 1 ? 'fixo' : 'fixos'}`, u.rules && `${u.rules} ${u.rules === 1 ? 'regra de importação' : 'regras de importação'}`, u.ents && `${u.ents} ${u.ents === 1 ? 'entidade' : 'entidades'} (categoria habitual)`].filter(Boolean);
  const others = catList(c.type).filter(x => x.id !== id);
  openSheet(`<h2>Apagar “${esc(c.name)}”</h2>
   <p class="note" style="margin-top:0">Esta categoria está em ${esc(andList(parts))}. Escolhe para onde passam antes de a apagar.</p>
   <label class="fl">Passar para<select id="dcTo">${others.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}<option value="">Ficar sem categoria</option></select></label>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn" data-act="close">Cancelar</button><button type="button" class="btn dng" data-act="delcatgo" data-id="${esc(id)}">Apagar categoria</button></div>`);
}
async function delCatGo(id, btn){
  const c = S.categories[id], to = $('#dcTo')?.value || null; btn.disabled = true;
  try {
    const sets = [['txs','transactions',true], ['recurring','recurring',true], ['rules','import_rules',S.rulesOk], ['ents','entities',S.entsOk]];
    for (const [k, table, ok] of sets) {
      if (!ok || !Object.values(S[k]).some(x => x.category_id === id)) continue;
      const {error} = await sb.from(table).update({category_id:to}).eq('category_id', id); if (error) throw error;
      for (const x of Object.values(S[k])) if (x.category_id === id) x.category_id = to;
    }
    if (S.f.cat === id) S.f.cat = ''; if (S.entCat === id) S.entCat = '';
    closeSheet(); await rem('categories', id);
    toast(`Categoria “${c.name}” apagada${to ? `. O que lá estava passou para ${S.categories[to].name}` : ''}`);
  } catch (er) { btn.disabled = false; const el = $('#ferr'); if (el) el.textContent = errMsg(er); else toast(errMsg(er)); }
}

function catSheet(id, typeNew){
  const c = id ? S.categories[id] : null, type = c?.type || typeNew;
  const color = c?.color || PALETTE[catList().length % PALETTE.length];
  openSheet(`<h2>${c ? 'Editar categoria' : type === 'expense' ? 'Nova categoria de despesa' : 'Nova categoria de receita'}</h2><form id="cf">
   <label class="fl">Nome<input name="name" required maxlength="40" value="${esc(c?.name || '')}" autocomplete="off"></label>
   <div class="fl" style="margin-bottom:6px">Cor</div><div class="swatches">${PALETTE.map(p => `<label style="background:${p}" aria-label="Cor ${p}"><input type="radio" name="color" value="${p}" ${p === color ? 'checked' : ''}></label>`).join('')}</div>
   <div class="err" id="ferr"></div>${fbtns(c && 'delcat', id)}
  </form>`, sh => {
    const f = sh.querySelector('#cf');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const row = {name:f.name.value.trim(), type, color:f.querySelector('input[name=color]:checked')?.value || color};
      if (!c) row.icon = iconOf({name:row.name, type});
      save(() => id ? upd('categories', id, row) : ins('categories', row), sh.querySelector('#ferr'));
    });
  });
}

/* ---------- bloco "Dividir": por percentagem ou por valor ---------- */
const spPct = n => isFinite(n) ? String(Math.round(n * 10) / 10).replace('.', ',') : '';
const pctNum = raw => { const t = String(raw ?? '').replace('%', '').trim(); if (!t) return NaN; const v = Number(t.replace(',', '.')); return isFinite(v) ? v : NaN; };
// Uma parte em cêntimos "cabe" numa percentagem com uma casa decimal?
const cleanPct = (c, amount) => amount > 0 && Math.round(amount * (Math.round(c / amount * 1000) / 10) / 100) === c;
const xrowHtml = (mode, name = '', val = '') => `<div class="xrow"><input name="xn" list="entDL" maxlength="60" autocomplete="off" placeholder="Nome, ex.: Rui" value="${esc(name)}" aria-label="Pessoa"><input name="xa" inputmode="decimal" autocomplete="off" placeholder="${mode === 'amt' ? '0,00 €' : '%'}" value="${esc(val)}" aria-label="Parte dessa pessoa"><button type="button" class="btn sm dng" data-x="del" aria-label="Tirar esta pessoa">×</button></div>`;
// init: {withP, hh (cêntimos), ext:[{name, amt}], amount, mode:'pct'|'amt'}
function splitBoxHtml(init, opts = {}){
  const fr = friends(), canExt = S.eshOk && S.entsOk, withP = init.withP || '';
  const hhOn = fr.length > 0 || !!withP;
  if (!hhOn && !canExt) return '';
  const amount = init.amount || 0, ext = init.ext || [];
  let mode = init.mode;
  if (!mode) mode = [init.hh, ...ext.map(x => x.amt)].filter(v => v > 0).every(v => cleanPct(v, amount)) ? 'pct' : 'amt';
  const show = c => !(c > 0) ? '' : mode === 'pct' ? (amount > 0 ? spPct(c / amount * 100) : '') : toInput(c);
  const has = !!withP || ext.length > 0;
  const hv = withP ? show(init.hh) : mode === 'pct' ? '50' : '';
  return `<div class="for-expense">
   <button type="button" class="btn sm" id="spOpen" ${has ? 'hidden' : ''} style="margin:-4px 0 12px">${opts.label || 'Dividir esta despesa'}</button>
   <div class="splitbox" id="spBox" ${has ? '' : 'hidden'} data-mode="${mode}">
    <div class="seg sm" role="radiogroup" aria-label="Como dividir"><label><input type="radio" name="spm" value="pct" ${mode === 'pct' ? 'checked' : ''}>Por percentagem</label><label><input type="radio" name="spm" value="amt" ${mode === 'amt' ? 'checked' : ''}>Por valor (€)</label></div>
    ${hhOn ? `<div class="fl2"><label class="fl">Com alguém da casa<select name="with"><option value="">Ninguém</option>${fr.concat(withP && !fr.includes(withP) ? [withP] : []).map(p => `<option value="${esc(p)}" ${p === withP ? 'selected' : ''}>${esc(personName(p))}</option>`).join('')}</select></label>
    <label class="fl sp"><span>Parte dessa pessoa <span class="u">${mode === 'pct' ? '(%)' : '(€)'}</span></span><input name="hv" inputmode="decimal" autocomplete="off" value="${esc(hv)}"></label></div>
    <div class="chips sp" aria-label="Divisões rápidas"><button type="button" class="btn sm" data-hq="half">Metade</button><button type="button" class="btn sm" data-hq="all">Tudo da outra pessoa</button></div>` : ''}
    ${canExt ? `<div class="fl" style="margin-bottom:4px"><span>Pessoas de fora, que te pagam a parte delas <span class="u">${mode === 'pct' ? '(%)' : '(€)'}</span></span></div>
    <div id="xrows">${ext.map(x => xrowHtml(mode, x.name, show(x.amt))).join('')}</div>
    <div class="fbtn" style="justify-content:flex-start;margin:0 0 8px"><button type="button" class="btn sm" data-x="add">+ Pessoa</button><button type="button" class="btn sm" data-x="equal">Partes iguais</button></div>` : ''}
    <p class="note" id="spInfo" style="margin:0 0 12px"></p>${opts.foot ? `<p class="note" style="margin:-8px 0 12px">${opts.foot}</p>` : ''}</div></div>`;
}
// Liga o bloco ao formulário. Devolve calc() e validate().
function splitBoxLogic(sh, f){
  const box = sh.querySelector('#spBox'); if (!box) return {calc:() => ({amount:parseAmount(f.amount.value), withP:'', hh:0, ext:[], extSum:0, mine:parseAmount(f.amount.value), mode:'pct'}), validate:() => ({ok:true, withP:'', hh:0, ext:[], mode:'pct'})};
  const canExt = !!sh.querySelector('#xrows');
  const mode = () => f.querySelector('input[name=spm]:checked')?.value || 'pct';
  const amt = () => parseAmount(f.amount.value);
  const toC = raw => { const a = amt(); if (mode() === 'amt') return parseAmount(raw); const p = pctNum(raw); return a > 0 && isFinite(p) ? Math.round(a * p / 100) : NaN; };
  const calc = () => {
    const amount = amt(), withP = f.with?.value || '', md = mode();
    const hh = withP ? toC(f.hv.value) : 0;
    const ext = [...sh.querySelectorAll('.xrow')].map(r => ({name:r.querySelector('[name=xn]').value.trim(), raw:r.querySelector('[name=xa]').value.trim()})).filter(x => x.name || x.raw).map(x => ({...x, amt:toC(x.raw), p:pctNum(x.raw)}));
    const extSum = ext.reduce((s, x) => s + (x.amt > 0 ? x.amt : 0), 0);
    return {amount, withP, md, hh, hp:pctNum(f.hv?.value), ext, extSum, mine: amount - (hh > 0 ? hh : 0) - extSum};
  };
  const info = () => {
    if (f.with) f.dataset.split = f.with.value ? '1' : '';
    const el = sh.querySelector('#spInfo'); if (!el) return;
    const c = calc(), pct = c.md === 'pct';
    if (!(c.amount > 0)) { el.textContent = c.withP || c.ext.length ? 'Escreve primeiro o valor total.' : ''; return; }
    if (c.withP && pct && !(c.hp > 0 && c.hp <= 100)) { el.textContent = 'A parte da pessoa tem de ser entre 1% e 100%.'; return; }
    if (!(c.hh > 0) && !c.extSum) { el.textContent = c.ext.length || c.withP ? `Escreve ${pct ? 'a percentagem' : 'o valor'} de cada pessoa.` : ''; return; }
    const parts = [];
    if (c.hh > 0) parts.push(`${personFirst(c.withP)} paga ${fmt(c.hh)}`);
    for (const x of c.ext) if (x.amt > 0) parts.push(`${x.name || 'alguém'} paga ${fmt(x.amt)}`);
    el.textContent = c.mine < 0 ? `As partes dos outros (${fmt(c.amount - c.mine)}) passam o valor total.` : `${parts.join(', ')}. A tua parte é ${fmt(c.mine)}.`;
  };
  // Mudar de percentagem para valor (ou ao contrário) converte o que já estava escrito.
  let cur = mode();
  const convert = () => {
    const nm = mode(), a = amt(); if (nm === cur) return;
    const conv = inp => { if (!inp || !inp.value.trim()) return; if (!(a > 0)) { inp.value = ''; return; }
      inp.value = nm === 'amt' ? (isFinite(pctNum(inp.value)) ? toInput(Math.round(a * pctNum(inp.value) / 100)) : '') : (parseAmount(inp.value) > 0 ? spPct(parseAmount(inp.value) / a * 100) : ''); };
    conv(f.hv); sh.querySelectorAll('.xrow [name=xa]').forEach(conv);
    sh.querySelectorAll('#spBox .u').forEach(u => { u.textContent = nm === 'pct' ? '(%)' : '(€)'; });
    sh.querySelectorAll('.xrow [name=xa]').forEach(i => { i.placeholder = nm === 'amt' ? '0,00 €' : '%'; });
    box.dataset.mode = nm; cur = nm;
  };
  const setVal = (inp, frac) => { const a = amt(); inp.value = mode() === 'pct' ? spPct(frac * 100) : a > 0 ? toInput(Math.round(a * frac)) : ''; };
  f.addEventListener('input', info);
  f.addEventListener('change', e => { if (e.target.name === 'spm') convert(); if (e.target.name === 'with' && e.target.value && !f.hv.value.trim()) setVal(f.hv, .5); info(); });
  f.addEventListener('click', e => {
    if (e.target.id === 'spOpen') { e.target.hidden = true; box.hidden = false; if (!sh.querySelector('.xrow') && canExt) sh.querySelector('#xrows').insertAdjacentHTML('beforeend', xrowHtml(mode())); (box.querySelector('select') || box.querySelector('[name=xn]'))?.focus(); return; }
    const q = e.target.closest('[data-hq]'); if (q) { if (!(amt() > 0) && mode() === 'amt') { sh.querySelector('#ferr').textContent = 'Escreve primeiro o valor total.'; return; } setVal(f.hv, q.dataset.hq === 'half' ? .5 : 1); info(); return; }
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'add') { sh.querySelector('#xrows').insertAdjacentHTML('beforeend', xrowHtml(mode())); sh.querySelector('.xrow:last-child [name=xn]').focus(); }
    if (x.dataset.x === 'del') x.closest('.xrow').remove();
    if (x.dataset.x === 'equal') {
      if (!(amt() > 0)) { sh.querySelector('#ferr').textContent = 'Escreve primeiro o valor total.'; return; }
      if (!sh.querySelector('.xrow')) sh.querySelector('#xrows').insertAdjacentHTML('beforeend', xrowHtml(mode()));
      const rs = [...sh.querySelectorAll('.xrow [name=xa]')], n = rs.length + 1 + (f.with?.value ? 1 : 0);
      rs.forEach(i => setVal(i, 1 / n)); if (f.with?.value) setVal(f.hv, 1 / n);
      sh.querySelector('#ferr').textContent = '';
    }
    info();
  });
  info();
  return {calc, validate(){
    const c = calc(), pct = c.md === 'pct';
    if (c.withP) {
      if (pct && !(c.hp > 0 && c.hp <= 100)) return {ok:false, msg:`A parte de ${personFirst(c.withP)} tem de ser entre 1% e 100%.`};
      if (!(c.hh > 0)) return {ok:false, msg: pct ? 'O valor é pequeno demais para dividir.' : `Escreve quanto paga ${personFirst(c.withP)}, por exemplo 25,00.`};
    }
    for (const x of c.ext) {
      if (!x.name) return {ok:false, msg:'Falta o nome de uma das pessoas de fora.'};
      if (!(x.amt > 0)) return {ok:false, msg:`Escreve ${pct ? 'a percentagem' : 'a parte'} de ${x.name}, por exemplo ${pct ? '25' : '30,00'}.`};
    }
    const lower = c.ext.map(x => x.name.toLowerCase());
    if (new Set(lower).size !== lower.length) return {ok:false, msg:'A mesma pessoa aparece duas vezes.'};
    if (c.mine < 0) return {ok:false, msg:'As partes dos outros passam o valor total.'};
    return {ok:true, withP:c.withP, hh:c.withP ? c.hh : 0, ext:c.ext.map(x => ({name:x.name, amt:x.amt})), mode:c.md, mine:c.mine};
  }};
}

function recSheet(id){
  const r = id ? S.recurring[id] : null, type = r?.type || 'expense';
  openSheet(`<h2>${r ? 'Editar movimento fixo' : 'Novo movimento fixo'}</h2>
  <form id="rf" data-type="${type}">
   ${segType([['expense','Despesa'],['income','Receita']], type)}
   <div class="fl2"><label class="fl">Descrição<input name="name" required maxlength="60" placeholder="Ex.: Renda, Salário, Netflix" value="${esc(r?.name || '')}" autocomplete="off"></label>
   <label class="fl">Valor (€)<input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${r ? esc(toInput(r.amount)) : ''}"></label></div>
   ${S.entsOk ? `<label class="fl">Entidade<input name="ent" list="entDL" maxlength="60" autocomplete="off" placeholder="Opcional, ex.: Senhorio, Netflix" value="${esc(entName(r?.entity_id))}"></label>${entDatalist()}` : ''}
   ${catChips('expense', type === 'expense' ? r?.category_id : null)}${catChips('income', type === 'income' ? r?.category_id : null)}
   ${S.recSplitOk ? (() => { const p = r ? recParts(r) : {hh:0, ext:[]}; return splitBoxHtml({withP:r?.split_with || '', hh:p.hh, ext:p.ext.map(x => ({name:entName(x.entity_id), amt:x.amount})), amount:r?.amount || 0, mode: r?.split_mode === 'amount' && S.recModeOk ? 'amt' : (r?.split_with || p.ext.length) ? 'pct' : 'pct'}, {label:'Dividir este fixo', foot: S.recModeOk ? 'Por percentagem, as partes acompanham o valor de cada mês. Por valor, cada pessoa paga sempre o mesmo e o resto é teu.' : 'Quando confirmares o fixo, a divisão é criada para esse mês.'}); })() : ''}
   <div class="fl2"><label class="fl">Conta<select name="acc">${accOpts(r?.account_id)}</select></label>
   <label class="fl">Repete<select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${(r?.freq || 'monthly') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
   <label class="fl">Próxima vez<input type="date" name="next" required value="${esc(r?.next_date || today())}"></label>
   ${r ? `<label class="chk"><input type="checkbox" name="paused" ${r.paused ? 'checked' : ''}> Em pausa</label>` : ''}
   <div class="err" id="ferr"></div>${fbtns(r && 'delrec', id)}
  </form>`, sh => {
    const f = sh.querySelector('#rf');
    if (!S.recModeOk) sh.querySelector('#spBox .seg')?.setAttribute('hidden', '');
    const sp = splitBoxLogic(sh, f);
    f.addEventListener('change', e => { if (e.target.name === 'type') f.dataset.type = e.target.value; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 650,00.'; return; }
      const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe a categoria.'; return; }
      if (!f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const v = type === 'expense' ? sp.validate() : {ok:true, withP:'', ext:[]};
      if (!v.ok) { err.textContent = v.msg; return; }
      const next = f.next.value;
      const row = {name:f.name.value.trim(), type, amount, category_id:c.value, account_id:f.acc.value, freq:f.freq.value, day:Number(next.slice(8, 10)), next_date:next, paused:!!f.paused?.checked};
      if (S.recSplitOk) {
        row.split_with = v.withP || null;
        row.split_pct = v.withP ? Math.min(99.99, Math.max(0, Math.round((amount - v.hh) / amount * 10000) / 100)) : null;
        if (S.recModeOk) { const any = v.withP || v.ext.length; row.split_mode = any ? (v.mode === 'amt' ? 'amount' : 'pct') : null; row.split_amount = any && v.mode === 'amt' && v.withP ? v.hh : null; }
      }
      save(async () => {
        if (S.entsOk) row.entity_id = await ensureEntity(f.ent?.value, row.category_id);
        if (S.recSplitOk) {
          const idOf = v.ext.length ? await ensureEntities(v.ext.map(x => ({name:x.name}))) : null;
          row.ext_shares = v.ext.map(x => ({entity_id:idOf(x.name), amount:x.amt}));
        }
        return id ? upd('recurring', id, row) : ins('recurring', row);
      }, err);
    });
  });
}

function settleSheet(pid){
  const b = balanceWith(pid), nm = personFirst(pid), accs = accList();
  const dir = b > 0 ? 'in' : 'out';
  openSheet(`<h2>Acertar contas com ${esc(personName(pid))}</h2>
  <p class="csub" style="margin-top:-8px">${b > 0 ? `${esc(nm)} deve-te ${esc(fmt(b))}.` : `Deves ${esc(fmt(-b))} a ${esc(nm)}.`} Regista aqui o pagamento.</p>
  <form id="sf">
   <div class="seg"><label><input type="radio" name="dir" value="out" ${dir === 'out' ? 'checked' : ''}>Paguei a ${esc(nm)}</label><label><input type="radio" name="dir" value="in" ${dir === 'in' ? 'checked' : ''}>${esc(nm)} pagou-me</label></div>
   <div class="fl2"><label class="fl">Valor (€)<input class="big" name="amount" inputmode="decimal" autocomplete="off" value="${esc(toInput(Math.abs(b)))}"></label>
   <label class="fl">Data<input class="big" type="date" name="date" value="${today()}" required style="font-size:15px"></label></div>
   ${accs.length ? `<label class="chk"><input type="checkbox" name="reg" checked> Registar também numa conta minha</label>
   <label class="fl regacc">Conta<select name="acc">${accOpts(accs[0].id)}</select></label>` : ''}
   <div class="payclass">
    ${S.entsOk ? `<label class="fl">Entidade<input name="ent" list="entDL" maxlength="60" autocomplete="off" placeholder="Opcional, ex.: Continente"></label>${entDatalist()}` : ''}
    ${catChips('expense', null)}
    <label class="fl">Nota<input name="note" maxlength="120" autocomplete="off" value="Acerto com ${esc(nm)}"></label>
   </div>
   <p class="note" style="margin-top:-4px" id="sfNote"></p>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Registar acerto</button></div>
  </form>`, sh => {
    const f = sh.querySelector('#sf');
    const sync = () => {
      const r = sh.querySelector('.regacc'), out = f.querySelector('input[name=dir]:checked').value === 'out', reg = !f.reg || f.reg.checked;
      if (r) r.hidden = !f.reg.checked;
      sh.querySelector('.payclass').hidden = !(out && f.reg && reg);
      sh.querySelector('#sfNote').textContent = out ? (f.reg && reg ? 'O que pagas conta como despesa tua neste dia, com a categoria que escolheres.' : 'Sem registar numa conta, o pagamento não aparece nas tuas despesas.') : 'O que recebes não conta como receita: é a parte da outra pessoa numa despesa tua, que já contou só pela tua parte.';
    };
    sync(); f.addEventListener('change', sync);
    f.addEventListener('submit', e => {
      e.preventDefault();
      const amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Escreve o valor, por exemplo 41,18.'; return; }
      const out = f.querySelector('input[name=dir]:checked').value === 'out', date = f.date.value || today();
      save(async () => {
        const s = await ins('splits', {kind:'settlement', creditor: out ? uid : pid, debtor: out ? pid : uid, amount, description:'Acerto de contas', date});
        if (f.reg?.checked && f.acc?.value) {
          const cat = out ? f.querySelector('input[name=cat_expense]:checked')?.value || null : null;
          const entId = out && S.entsOk ? await ensureEntity(f.ent?.value, cat) : null;
          await ins('txs', {type: out ? 'settle_out' : 'settle_in', amount, account_id:f.acc.value, date, note: out ? f.note.value.trim() : `Acerto com ${nm}`, split_id:s.id, category_id:cat, to_account_id:null, ...(entId ? {entity_id:entId} : {})});
        }
        toast('Acerto registado');
      }, err);
    });
  });
}

function addPersonSheet(){
  openSheet(`<h2>Adicionar pessoa</h2><form id="apf">
   <label class="fl">Email da pessoa<input name="email" type="email" autocomplete="email" required placeholder="nome@exemplo.pt"></label>
   <p class="note" style="margin-top:-4px">Tem de ser o email com que a pessoa criou conta nesta aplicação. Ela recebe um pedido e só depois de aceitar é que podem dividir despesas.</p>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Enviar pedido</button></div>
  </form>`, sh => {
    sh.querySelector('#apf').addEventListener('submit', async e => {
      e.preventDefault();
      const email = e.target.email.value.trim(), err = sh.querySelector('#ferr'), btn = sh.querySelector('.btn.pri');
      if (!/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Escreve um email válido.'; return; }
      btn.disabled = true;
      const {data, error} = await sb.rpc('request_connection', {target_email: email});
      btn.disabled = false;
      if (error) {
        const m = error.message || '';
        err.textContent = m.includes('NO_USER') ? 'Não existe nenhuma conta com esse email. Envia o link da aplicação a essa pessoa para ela criar conta primeiro.'
          : m.includes('SELF') ? 'Esse é o teu próprio email.' : errMsg(error);
        return;
      }
      await loadShared(); closeSheet(); render();
      toast({pending:'Pedido enviado. Fica à espera que a pessoa aceite.', accepted:'Já estão ligados: essa pessoa tinha-te enviado um pedido.', exists_pending:'Já existe um pedido entre vocês, à espera de resposta.', exists_accepted:'Já partilham despesas.'}[data] || 'Pedido enviado.');
    });
  });
}

function splitSheet(sid){
  const s = S.splits[sid]; if (!s) return;
  const other = s.creditor === uid ? s.debtor : s.creditor, nm = personFirst(other), mine = s.created_by === uid;
  const linked = myTxForSplit(sid);
  if (s.kind === 'expense' && mine && linked) return txSheet(linked.id);
  const canReg = s.kind === 'settlement' && !linked && accList().length;
  const lines = s.kind === 'expense'
    ? [['Despesa', s.description || s.category_name], ['Pago por', personName(s.creditor)], ['Valor total', fmt(s.total || s.amount)], ['A tua parte', fmt(s.amount)], ['Data', dayLabel(s.date)]]
    : [['Quem pagou', s.creditor === uid ? 'Tu' : personName(s.creditor)], ['Quem recebeu', s.debtor === uid ? 'Tu' : personName(s.debtor)], ['Valor', fmt(s.amount)], ['Data', dayLabel(s.date)], ['Nas tuas contas', linked ? accName(linked.account_id) : 'Ainda não registado']];
  openSheet(`<h2>${s.kind === 'expense' ? 'Despesa partilhada' : 'Acerto de contas'}</h2>
  <table style="margin-bottom:12px"><tbody>${lines.map(([k, v]) => `<tr style="cursor:default"><td class="lbl" style="width:40%">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
  ${s.kind === 'expense' && !mine ? `<p class="note">Registada por ${esc(nm)}. Só ${esc(nm)} pode alterar ou apagar esta despesa. A tua parte conta como despesa tua quando pagares a ${esc(nm)} (Acertar contas), com a categoria que escolheres nesse pagamento.</p>` : ''}
  ${canReg ? `<form id="rgf" style="margin-top:12px"><label class="fl">Registar ${s.creditor === uid ? 'a saída' : 'a entrada'} do dinheiro na conta<select name="acc">${accOpts(accList()[0].id)}</select></label></form>` : ''}
  <div class="err" id="ferr"></div>
  <div class="fbtn">${mine ? `<button type="button" class="btn dng" data-act="delsplit" data-id="${esc(sid)}">Apagar</button>` : ''}<button type="button" class="btn" data-act="close">Fechar</button>${canReg ? '<button class="btn pri" data-act="regsettle" data-id="' + esc(sid) + '">Registar na conta</button>' : ''}</div>`);
}

// Pagamento feito a outra pessoa: conta como despesa minha, por isso classifica-se como uma despesa.
function payTxSheet(id){
  const t = S.txs[id]; if (!t) return;
  const s = splitOfTx(t), ext = extPayOf(t), who = ext ? entName(t.entity_id) : s ? personFirst(s.creditor === uid ? s.debtor : s.creditor) : '';
  openSheet(`<h2>Pagamento${who ? ` a ${esc(who)}` : ''}</h2>
  <p class="csub" style="margin-top:-8px">${esc(fmt(t.amount))}, ${esc(dayLabel(t.date))}. Conta como despesa tua, com a categoria que escolheres.</p>
  <form id="pf" data-type="expense">
   ${S.entsOk ? (ext ? `<p class="note" style="margin:0 0 12px">Entidade: ${esc(who)} (a pessoa a quem pagaste).</p>` : `<label class="fl">Entidade<input name="ent" list="entDL" maxlength="60" autocomplete="off" placeholder="Onde foi a despesa, ex.: Continente" value="${esc(entName(t.entity_id))}"></label>${entDatalist()}`) : ''}
   ${catChips('expense', t.category_id)}
   <div class="fl2"><label class="fl">Conta<select name="acc">${accOpts(t.account_id)}</select></label>
   <label class="fl">Nota<input name="note" maxlength="120" autocomplete="off" placeholder="Opcional" value="${esc(t.note || '')}"></label></div>
   <p class="note" style="margin-top:-4px">${s ? `O valor e a data vêm do acerto com ${esc(who)}. Para os mudar, apaga este pagamento e regista-o de novo no Partilhado.` : 'Apagar este movimento também anula o pagamento no que deves a essa pessoa.'}</p>
   <div class="err" id="ferr"></div>${fbtns('deltx', id)}
  </form>`, sh => {
    const f = sh.querySelector('#pf');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const c = f.querySelector('input[name=cat_expense]:checked'), err = sh.querySelector('#ferr');
      if (!f.acc.value) { err.textContent = 'Escolhe a conta.'; return; }
      const row = {category_id:c ? c.value : null, account_id:f.acc.value, note:f.note.value.trim()};
      save(async () => { if (S.entsOk && !ext) row.entity_id = await ensureEntity(f.ent?.value, row.category_id); return upd('txs', id, row); }, err);
    });
  });
}

function settleTxSheet(id){
  const t = S.txs[id], s = splitOfTx(t);
  if (!s && t.entity_id && Object.values(S.esh).some(x => x.transaction_id === id)) {
    const nm = entName(t.entity_id);
    return openSheet(`<h2>${t.type === 'settle_in' ? `${esc(nm)} pagou-te` : `Pagaste a ${esc(nm)}`}</h2>
    <p class="csub">${esc(fmt(t.amount))}, ${esc(dayLabel(t.date))}, ${t.type === 'settle_in' ? 'entrou em' : 'saiu de'} ${esc(accName(t.account_id))}. Não conta como receita nem despesa.</p>
    <p class="note">Apagar este movimento também anula o pagamento no que ${esc(nm)} te deve.</p>
    <div class="fbtn"><button type="button" class="btn dng" data-act="deltx" data-id="${esc(id)}">Apagar</button><button type="button" class="btn" data-act="exthist" data-id="${esc(t.entity_id)}">Ver ${esc(nm)}</button><button type="button" class="btn" data-act="close">Fechar</button></div>`);
  }
  openSheet(`<h2>Acerto de contas</h2>
  <p class="csub">${t.type === 'settle_in' ? 'Dinheiro recebido' : 'Dinheiro pago'}: ${esc(fmt(t.amount))}, ${esc(dayLabel(t.date))}, na conta ${esc(accName(t.account_id))}.${s ? '' : ' O acerto partilhado já foi apagado.'}</p>
  <p class="note">Apagar aqui só tira o movimento da tua conta. ${s && s.created_by === uid ? 'Para anular o acerto com a outra pessoa, apaga-o na página Partilhado.' : ''}</p>
  <div class="fbtn"><button type="button" class="btn dng" data-act="deltx" data-id="${esc(id)}">Apagar movimento</button><button type="button" class="btn" data-act="close">Fechar</button></div>`);
}

// Bloco "Por confirmar": fixos cuja data já chegou (aparece no Início e em Fixos)
function pendHtml(pend){
  return pend.length ? `<section class="card pend"><div class="hd"><h2>Por confirmar</h2><button class="btn sm pri" data-act="penall">Confirmar ${pend.length === 1 ? '' : 'todos'}</button></div>
   ${pend.map((p, i) => `<div class="prow">${ict(S.categories[p.r.category_id])}<span class="t"><strong>${esc(p.r.name)}</strong><span>${esc(shortDate(p.date))}, ${esc(accName(p.r.account_id))}${recNames(p.r).length ? `, dividido com ${esc(andList(recNames(p.r)))}` : ''}</span></span>
   <span class="acts"><input id="pa${i}" inputmode="decimal" value="${esc(toInput(p.r.amount))}" aria-label="Valor de ${esc(p.r.name)}"><button class="btn sm ghost" data-act="penok" data-i="${i}">Confirmar</button><button class="btn sm dng" data-act="penskip" data-i="${i}">Saltar</button></span></div>`).join('')}
   <p class="note">Se a fatura deste mês veio diferente, muda o valor antes de confirmar.</p></section>` : '';
}

// Ao confirmar um fixo dividido, cria a divisão desse mês (com quem é da casa e com pessoas de fora).
async function launchSplit(r, t){
  const parts = recParts(r, t.amount);
  if (parts.hh > 0 && S.shareOk && friends().includes(r.split_with)) {
    const c = catOf(t.category_id);
    const s = await ins('splits', {kind:'expense', creditor:uid, debtor:r.split_with, amount:parts.hh, total:t.amount, description:(entName(t.entity_id) || r.name).slice(0, 120), category_name:c.name.slice(0, 40), category_color:c.color, date:t.date});
    await upd('txs', t.id, {split_id:s.id});
  }
  const ext = parts.ext.filter(x => S.ents[x.entity_id]);
  if (ext.length && S.eshOk) {
    const {data, error} = await sb.from('entity_shares').insert(ext.map(x => ({entity_id:x.entity_id, transaction_id:t.id, kind:'share', amount:x.amount, date:t.date}))).select();
    if (error) throw error;
    for (const x of data) S.esh[x.id] = x;
  }
}

// Telemóvel: os separadores que não cabem na barra de baixo
function moreSheet(){
  const np = pending().length;
  const items = [['estatisticas','Estatísticas','chart','Gráficos e análises'],['recorrentes','Fixos','repeat', np ? `${np} por confirmar` : 'Renda, salário, subscrições'],['entidades','Entidades','tag','Quanto gastas em cada sítio'],['investimentos','Investimentos','trend','Valor, reforços e ganhos'],['contas','Contas e categorias','card','Contas, categorias, regras, definições'],['importar','Importar extrato','list','Ler o Excel do banco']];
  openSheet(`<h2>Mais</h2><div class="rows">${items.map(([k, l, ic, d]) => `<a class="r" href="#${k}" style="text-decoration:none;color:inherit">${svg(ic)}<span class="t" style="display:grid"><strong>${l}</strong><span>${esc(d)}</span></span>${k === 'recorrentes' && np ? `<span class="badge">${np}</span>` : ''}</a>`).join('')}</div>
  <div class="fbtn"><button type="button" class="btn" data-act="close">Fechar</button></div>`);
}

function profileSheet(){
  openSheet(`<h2>O meu nome</h2><form id="pf">
   <label class="fl">Como te chamamos?<input name="name" maxlength="40" value="${esc(S.name)}" autocomplete="given-name" placeholder="O teu nome"></label>
   <p class="note" style="margin-top:-4px">Aparece no Resumo. Mais tarde, a tua família vai ver este nome nas despesas partilhadas.</p>
   <div class="err" id="ferr"></div>
   <div class="fbtn"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>`, sh => {
    sh.querySelector('#pf').addEventListener('submit', e => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      save(async () => { const {error} = await sb.auth.updateUser({data:{name}}); if (error) throw error; if (S.shareOk) await sb.from('profiles').update({name}).eq('id', uid); S.name = name; render(); }, sh.querySelector('#ferr'));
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
  try { await rem(k, id); toast(`${label} ${/a$/.test(label) ? 'apagada' : 'apagado'}`, () => ins(k, row)); }
  catch (e) { toast(errMsg(e)); }
}
// Apagar um movimento que eu dividi apaga também a divisão (a outra pessoa deixa de a ver).
async function delTx(id){
  const t = {...S.txs[id]}, s = splitOfTx(t), sp = s && s.created_by === uid && s.kind === 'expense' ? {...s} : null;
  const xs = Object.values(S.esh).filter(x => x.transaction_id === id).map(x => ({...x}));
  closeSheet();
  try {
    if (sp) await rem('splits', sp.id);
    await rem('txs', id);
    for (const x of xs) delete S.esh[x.id]; // a base de dados apaga-as com o movimento
    render();
    toast(sp || xs.length ? 'Movimento e divisão apagados' : 'Movimento apagado', async () => { if (sp) await ins('splits', sp); await ins('txs', t); for (const x of xs) await ins('esh', x); });
  } catch (e) { toast(errMsg(e)); }
}
// Apagar uma divisão ou acerto que eu criei; o movimento ligado na minha conta também sai.
async function delSplit(sid){
  const s = {...S.splits[sid]}, t = myTxForSplit(sid), tc = t ? {...t} : null;
  closeSheet();
  try {
    if (tc && s.kind === 'expense') { await rem('splits', sid); await upd('txs', tc.id, {split_id:null}); toast('Divisão apagada. O movimento ficou na tua conta, sem divisão.'); return; }
    await rem('splits', sid);
    if (tc) await rem('txs', tc.id);
    toast('Acerto apagado', async () => { await ins('splits', s); if (tc) await ins('txs', tc); });
  } catch (e) { toast(errMsg(e)); }
}

/* =================== exportar CSV =================== */
function exportCsv(){
  const qv = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const tipo = {expense:'Despesa', income:'Receita', transfer:'Transferência', settle_in:'Acerto recebido', settle_out:'Acerto pago'};
  const eur = c => (c / 100).toFixed(2).replace('.', ',');
  const lines = [['Data','Tipo','Valor','A minha parte','Dividido com','Conta','Conta destino','Categoria','Entidade','Nota','Descrição no banco'].join(';')];
  for (const t of allRows()) {
    if (t.virtual) { const s = t.split; lines.push([t.date, 'Parte de despesa partilhada', '', eur(-s.amount), personName(s.creditor) + ' (pagou)', '', '', s.category_name, '', s.description, ''].map(qv).join(';')); continue; }
    const out = t.type === 'expense' || t.type === 'settle_out', sp = splitOfTx(t), split = sp && sp.kind === 'expense' && sp.creditor === uid;
    lines.push([t.date, tipo[t.type], eur(out ? -t.amount : t.amount), isExp(t) ? eur(-myShare(t)) : '', split ? personName(sp.debtor) : '', accName(t.account_id), t.to_account_id ? accName(t.to_account_id) : '', t.category_id ? catOf(t.category_id).name : '', entName(t.entity_id), t.note, t.bank_desc || ''].map(qv).join(';'));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `movimentos-${today()}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* =================== ações =================== */
document.addEventListener('click', async e => {
  if (e.target.matches('input[data-sel], #selAll') || e.target.closest('td.ck')) return;
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (a === 'close') return closeSheet();
  if (a === 'mprev' || a === 'mnext') { const step = route() === 'movimentos' && movSpan() === 'year' ? 12 : 1; S.month = shiftMonth(S.month, a === 'mprev' ? -step : step); return render(); }
  if (a === 'sort') { const k = b.dataset.k; if ((S.f.sort || 'date') === k) S.f.dir = S.f.dir === 'asc' ? 'desc' : 'asc'; else { S.f.sort = k; S.f.dir = 'desc'; } return fillMov(); }
  if (a === 'showtodo') { S.f.st = 'todo'; const s = $('#fst'); if (s) s.value = 'todo'; return fillMov(); }
  if (a === 'bulkclear') { S.sel.clear(); return fillMov(); }
  if (a === 'bulkapply') return bulkApply(b);
  if (a === 'logout') { closeSheet(); await sb.auth.signOut(); return; }
  if (a === 'reload') { S.state = 'loading'; render(); try { await loadAll(); S.state = 'ready'; } catch { S.state = 'error'; } return render(); }
  if (S.state !== 'ready') return;
  if (a === 'profile') return profileSheet();
  if (a === 'newtx') { if (!accList().length) return toast('Cria primeiro uma conta.'); return txSheet(); }
  if (a === 'edittx') return S.txs[id]?.type === 'settle_out' ? payTxSheet(id) : S.txs[id]?.type === 'settle_in' ? settleTxSheet(id) : txSheet(id);
  if (a === 'deltx') return delTx(id);
  if (a === 'splitrow') return splitSheet(id);
  if (a === 'delsplit') return delSplit(id);
  if (a === 'addperson') return addPersonSheet();
  if (a === 'settle') return settleSheet(id);
  if (a === 'accept') { try { await upd('conns', id, {status:'accepted'}); await loadPeople(); render(); toast('Ligação aceite. Já podem dividir despesas.'); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'decline') { try { await rem('conns', id); toast('Pedido removido'); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'unlink') { const c = connWith(id); if (!c) return; if (balanceWith(id)) return toast('Acertem as contas antes de deixar de partilhar.'); try { await rem('conns', c.id); toast(`Deixaste de partilhar com ${personFirst(id)}`); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'regsettle') {
    const s = S.splits[id], acc = $('#rgf [name=acc]')?.value; if (!s || !acc) return;
    b.disabled = true;
    try { const tx = await ins('txs', {type: s.creditor === uid ? 'settle_out' : 'settle_in', amount:s.amount, account_id:acc, date:s.date, note:`Acerto com ${personFirst(s.creditor === uid ? s.debtor : s.creditor)}`, split_id:s.id, category_id:null, to_account_id:null}); closeSheet(); toast('Registado na tua conta'); if (tx.type === 'settle_out') payTxSheet(tx.id); }
    catch (er) { $('#ferr').textContent = errMsg(er); b.disabled = false; }
    return;
  }
  if (a === 'goacc') { S.f.acc = id; S.f.cat = ''; S.f.type = ''; location.hash = 'movimentos'; return; }
  if (a === 'newacc') return accSheet();
  if (a === 'editacc') return accSheet(id);
  if (a === 'delacc') return del('accounts', id, 'Conta');
  if (a === 'archacc') { const ar = !S.accounts[id].archived; closeSheet(); try { await upd('accounts', id, {archived:ar}); toast(ar ? 'Conta arquivada' : 'Conta reativada'); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'accmov') { S.f = {...S.f, acc:id}; location.hash = 'movimentos'; if (route() === 'movimentos') render(); return; }
  if (a === 'newcat') return catSheet(null, b.dataset.type);
  if (a === 'editcat') return catSheet(id);
  if (a === 'delcat') return delCatSheet(id);
  if (a === 'delcatgo') return delCatGo(id, b);
  if (a === 'catnew') return catNewInline(b, b.dataset.type, c => {
    b.insertAdjacentHTML('beforebegin', catTile(c, c.id));
    const r = b.previousElementSibling.querySelector('input'); r.dispatchEvent(new Event('change', {bubbles:true}));
  });
  if (a === 'newrec') return recSheet();
  if (a === 'editrec') return recSheet(id);
  if (a === 'delrec') return del('recurring', id, 'Movimento fixo');
  if (a === 'export') return exportCsv();
  if (a === 'gotodo') { e.preventDefault(); S.f.st = 'todo'; S.f.span = 'all'; location.hash = 'movimentos'; if (route() === 'movimentos') { $('#movShell')?.remove(); render(); } return; }
  if (a === 'more') return moreSheet();
  if (a === 'tick') return tick(id);
  if (a === 'quickadd') { const L = curList(); if (L) addItem(L.id, b.dataset.name, ''); return; }
  if (a === 'edititem') return itemSheet(id);
  if (a === 'delitem') return del('items', id, 'Artigo');
  if (a === 'shopclear') { const L = curList(); if (L) clearBought(L.id); return; }
  if (a === 'shopexp') { const sup = catList('expense').find(c => /supermerc/i.test(c.name)); return txSheet(null, {type:'expense', cat:sup?.id}); }
  if (a === 'listmenu') return listMenuSheet();
  if (a === 'openlist') { S.listId = id; try { localStorage.setItem('lista', id); } catch {} closeSheet(); return render(); }
  if (a === 'newlist') return newList(b.dataset.name);
  if (a === 'dellist') { S.listId = null; try { localStorage.removeItem('lista'); } catch {} return del('lists', id, 'Lista'); }
  if (a === 'extpay') return extPaySheet(id || '');
  if (a === 'exthist') return extHistSheet(id);
  if (a === 'delesh') { const x = {...S.esh[id]}; closeSheet(); try { await rem('esh', id); toast('Pagamento apagado', () => ins('esh', x)); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'togglef') { $('#moref').classList.toggle('open'); return; }
  if (a === 'goinv') { location.hash = 'investimentos'; return; }
  if (a === 'newinv') { closeSheet(); accSheet(); const k = $('#af [name=kind]'); if (k) { k.value = 'invest'; k.dispatchEvent(new Event('change')); } return; }
  if (a === 'newval') return valSheet(id);
  if (a === 'editval') return valSheet(b.dataset.acc, id);
  if (a === 'delval') return del('vals', id, 'Valor');
  if (a === 'invhist') return invHistSheet(id);
  if (a === 'reforco') return txSheet(null, {type:'transfer', to:id});
  if (a === 'yprev' || a === 'ynext') { S.year += a === 'yprev' ? -1 : 1; return render(); }
  if (a === 'editent') { if (route() === 'inicio') S.year = Number(S.month.slice(0, 4)); return entSheet(id); }
  if (a === 'delent') return delEnt(id, b);
  if (a === 'impcancel') { IMP = IMP ? {accId:IMP.accId} : null; return render(); }
  if (a === 'impsave') return impSave(b);
  if (a === 'newrule') return ruleSheet();
  if (a === 'editrule') return ruleSheet(id);
  if (a === 'delrule') return del('rules', id, 'Regra');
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
          const {data, error} = await sb.from('transactions').upsert({type:p.r.type, amount:vals[k], account_id:p.r.account_id, category_id:p.r.category_id, date:p.date, note:p.r.name, recurring_id:p.r.id, ...(S.entsOk ? {entity_id:p.r.entity_id || null} : {})}, {onConflict:'recurring_id,date', ignoreDuplicates:true}).select();
          if (error) throw error;
          for (const t of data || []) { S.txs[t.id] = t; await launchSplit(p.r, t); }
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
const LOGO = `<span class="logo" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="4" y="12" width="4" height="8" rx="1.5" fill="currentColor" opacity=".45"/><rect x="10" y="8" width="4" height="12" rx="1.5" fill="currentColor" opacity=".7"/><rect x="16" y="4" width="4" height="16" rx="1.5" fill="currentColor"/></svg></span>`;
function showAuth(mode, msg = ''){
  $('#appView').hidden = true; $('#navB').hidden = true; $('#fab').hidden = true;
  const v = $('#authView'); v.hidden = false;
  const titles = {login:'Entrar', signup:'Criar conta', forgot:'Recuperar palavra-passe', reset:'Nova palavra-passe'};
  const intro = {login:'Entra para veres as tuas contas.', signup:'Só precisas de um email e de uma palavra-passe.', forgot:'Enviamos-te um email com um link para escolheres uma nova palavra-passe.', reset:'Escolhe a tua nova palavra-passe.'};
  v.innerHTML = `<div class="box"><div class="brand"><b>Finanças</b><span>As contas da casa, no telemóvel e no computador</span></div>
  <form id="authF" class="card" novalidate><h1>${titles[mode]}</h1><p class="sub" style="margin-bottom:16px">${intro[mode]}</p>
   ${mode === 'signup' ? `<label class="fl">Como te chamamos?<input name="name" autocomplete="given-name" maxlength="40" placeholder="O teu nome"></label>` : ''}
   ${mode !== 'reset' ? `<label class="fl">Email<input name="email" type="email" autocomplete="email" required></label>` : ''}
   ${mode !== 'forgot' ? `<label class="fl">Palavra-passe<input name="pw" type="password" minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required></label>` : ''}
   ${mode === 'signup' || mode === 'reset' ? '<p class="note" style="margin:-6px 0 8px">Pelo menos 8 caracteres.</p>' : ''}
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
  v.innerHTML = `<div class="box"><div class="brand"><b>Finanças</b></div><div class="card"><h1>Falta configurar</h1><p class="sub">Abre o ficheiro config.js e cola o Project URL e a chave publishable do teu projeto Supabase. Os passos estão no README.</p></div></div>`;
} else {
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || (recovering && event !== 'SIGNED_OUT' && !uid && session)) { showAuth('reset'); return; }
    setTimeout(() => startApp(session), 0);
  });
}
