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
const monthLabel = mk => cap(new Intl.DateTimeFormat('pt-PT', {month:'long', year:'numeric'}).format(ymd(mk)));
const monthShort = mk => new Intl.DateTimeFormat('pt-PT', {month:'short'}).format(ymd(mk)).replace('.', '');
const shortDate = d => new Intl.DateTimeFormat('pt-PT', {day:'numeric', month:'short'}).format(ymd(d));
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

const PALETTE = ['#e4572e','#f3a712','#29335c','#669bbc','#2a9d8f','#8ab17d','#b56576','#6d597a','#c9a227','#3d5a80','#e07a5f','#7f8c8d','#0b7a46','#5e60ce','#ef476f','#118ab2'];
const DEFAULT_CATS = [
  ['Supermercado','expense'],['Casa','expense'],['Contas da casa','expense'],['Transportes','expense'],
  ['Restauração','expense'],['Saúde','expense'],['Educação','expense'],['Lazer','expense'],
  ['Roupa','expense'],['Subscrições','expense'],['Presentes','expense'],['Outras despesas','expense'],
  ['Salário','income'],['Trabalho extra','income'],['Reembolsos','income'],['Outras receitas','income']
];
const KINDS = {bank:'Conta bancária', cash:'Dinheiro', card:'Cartão de crédito', savings:'Poupança', meal:'Cartão refeição'};
const FREQ = {monthly:'Mensal', weekly:'Semanal', yearly:'Anual'};
const ICON = {
  inicio:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  movimentos:'<path d="M4 6h16M4 12h16M4 18h10"/>',
  contas:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
  recorrentes:'<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>'
};
const ROUTES = [['inicio','Início'],['movimentos','Movimentos'],['contas','Contas'],['recorrentes','Recorrentes']];
const T = {accounts:'accounts', categories:'categories', recurring:'recurring', txs:'transactions'};

/* =================== estado =================== */
const S = {accounts:{}, categories:{}, recurring:{}, txs:{}, month: monthKey(today()), f:{q:'', acc:'', cat:'', type:''}, state:'loading'};
let sb = null, uid = null, channel = null, chartRO = null, lastLoad = 0, installEvt = null;
const recovering = location.hash.includes('type=recovery');
const appUrl = location.origin + location.pathname;

/* =================== derivados =================== */
const byCreated = (a, b) => String(a.created_at || '').localeCompare(String(b.created_at || ''));
const accList = all => Object.values(S.accounts).filter(a => all || !a.archived).sort(byCreated);
const catList = type => Object.values(S.categories).filter(c => !type || c.type === type).sort((a, b) => a.name.localeCompare(b.name, 'pt'));
const txList = () => Object.values(S.txs).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : -byCreated(a, b));
const catOf = id => S.categories[id] || {name:'Sem categoria', color:'#999999'};
const accName = id => S.accounts[id]?.name || 'Conta removida';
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
  return 'Não foi possível guardar. Tenta de novo.';
};
async function ins(k, row){ const {data, error} = await sb.from(T[k]).insert(row).select().single(); if (error) throw error; S[k][data.id] = data; render(); return data; }
async function upd(k, id, row){ const {data, error} = await sb.from(T[k]).update(row).eq('id', id).select().single(); if (error) throw error; S[k][data.id] = data; render(); return data; }
async function rem(k, id){ const {error} = await sb.from(T[k]).delete().eq('id', id); if (error) throw error; delete S[k][id]; render(); }

/* =================== render =================== */
const route = () => { const h = location.hash.slice(1); return ROUTES.some(r => r[0] === h) ? h : 'inicio'; };
function renderNav(){
  const r = route();
  const html = ROUTES.map(([k, l]) => `<a class="nl" href="#${k}" ${k === r ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${l}</a>`).join('');
  $('#navS').innerHTML = html; $('#navB').innerHTML = html;
}
const monthNav = () => `<div class="mon"><button class="ib" data-act="mprev" aria-label="Mês anterior">‹</button><span>${esc(monthLabel(S.month))}</span><button class="ib" data-act="mnext" aria-label="Mês seguinte">›</button></div>`;
function txRow(t){
  const c = catOf(t.category_id), tf = t.type === 'transfer';
  const title = t.note || (tf ? 'Transferência' : c.name);
  const sub = tf ? `${accName(t.account_id)} → ${accName(t.to_account_id)}` : `${t.note ? c.name + ' · ' : ''}${accName(t.account_id)}`;
  const sign = t.type === 'income' ? '+' : tf ? '' : '−';
  return `<button class="row" data-act="edittx" data-id="${esc(t.id)}"><span class="dot" style="background:${tf ? 'var(--mute)' : esc(c.color)}"></span><span class="t"><strong>${esc(title)}</strong><span>${esc(sub)}</span></span><span class="amt ${t.type === 'income' ? 'in' : tf ? 'tf' : ''}">${sign}${esc(fmt(t.amount))}</span></button>`;
}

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
  m.innerHTML = `<div class="narrow"><h1>Bem-vindo às tuas finanças</h1><p>Começa por criar a tua primeira conta — por exemplo a conta à ordem do banco — com o saldo que tem hoje. Criamos também um conjunto de categorias base, que podes alterar depois.</p>
  <form id="wf" class="card">
   <label class="fl">Nome da conta<input name="name" required maxlength="60" placeholder="Ex.: Conta à ordem" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo atual<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off"></label></div>
   <div class="err" id="werr"></div>
   <div class="fbtn"><button class="btn pri">Criar conta e começar</button></div>
  </form></div>`;
  $('#wf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, name = f.name.value.trim(), initial = f.initial.value.trim() ? parseAmount(f.initial.value) : 0;
    if (!name) return; if (isNaN(initial)) { $('#werr').textContent = 'Saldo inválido.'; return; }
    f.querySelector('button').disabled = true;
    try {
      if (!Object.keys(S.categories).length) {
        const {data, error} = await sb.from('categories').insert(DEFAULT_CATS.map(([n, type], i) => ({name:n, type, color:PALETTE[i % PALETTE.length]}))).select();
        if (error) throw error;
        for (const c of data) S.categories[c.id] = c;
      }
      await ins('accounts', {name, kind:f.kind.value, initial});
    } catch (err) { $('#werr').textContent = errMsg(err); f.querySelector('button').disabled = false; }
  });
}

function vInicio(m){
  const bal = balances(), accs = accList();
  const total = accs.reduce((s, a) => s + (bal[a.id] || 0), 0);
  const {inc, exp} = monthTotals(S.month);
  const pend = pending();
  const byCat = {};
  for (const t of Object.values(S.txs)) if (t.type === 'expense' && monthKey(t.date) === S.month) byCat[t.category_id] = (byCat[t.category_id] || 0) + t.amount;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  const recent = txList().slice(0, 6);
  m.innerHTML = `
  <div class="top"><h1>Resumo</h1>${monthNav()}</div>
  <section class="hero">
   <div><div class="lbl">Saldo total em ${accs.length} ${accs.length === 1 ? 'conta' : 'contas'}</div><div class="big">${esc(fmt(total))}</div></div>
   <div class="stats">
    <div class="stat"><span>Receitas do mês</span><b class="amt in">+${esc(fmt(inc))}</b></div>
    <div class="stat"><span>Despesas do mês</span><b>−${esc(fmt(exp))}</b></div>
    <div class="stat"><span>${inc - exp >= 0 ? 'Poupado este mês' : 'Gasto acima do que entrou'}</span><b>${esc(fmt(inc - exp))}</b></div>
   </div>
  </section>
  ${pend.length ? `<section class="pend"><div class="hd"><h2>Movimentos fixos por lançar (${pend.length})</h2><button class="btn sm pri" data-act="penall">Lançar todos</button></div>
   <div class="rows">${pend.map((p, i) => `<div class="row"><span class="t"><strong>${esc(p.r.name)}</strong><span>${esc(shortDate(p.date))} · ${esc(accName(p.r.account_id))}</span></span>
   <span class="acts"><input id="pa${i}" inputmode="decimal" value="${esc(toInput(p.r.amount))}" aria-label="Valor de ${esc(p.r.name)}"><button class="btn sm" data-act="penok" data-i="${i}">Lançar</button><button class="btn sm" data-act="penskip" data-i="${i}">Saltar</button></span></div>`).join('')}</div>
   <p class="note">Ajusta o valor antes de lançar se a fatura deste mês for diferente.</p></section>` : ''}
  <div class="grid2">
   <section class="card"><h2>Despesas por categoria</h2>
    ${cats.length ? `<div class="bars">${cats.map(([id, v]) => { const c = catOf(id); return `<div class="bar"><div class="bh"><span><span class="dot" style="background:${esc(c.color)}"></span> ${esc(c.name)}</span><b>${esc(fmt(v))} · ${Math.round(v / exp * 100)}%</b></div><div class="tr"><i style="width:${(v / max * 100).toFixed(1)}%;background:${esc(c.color)}"></i></div></div>`; }).join('')}</div>` : `<div class="empty">Sem despesas em ${esc(monthLabel(S.month).toLowerCase())}.</div>`}
   </section>
   <section class="card"><h2>Receitas e despesas · 6 meses</h2><div class="fig"><svg id="ch6" role="img" aria-label="Receitas e despesas dos últimos seis meses"></svg></div>
    <div class="sum"><span><span class="dot" style="background:var(--pos)"></span> Receitas</span><span><span class="dot" style="background:var(--ink)"></span> Despesas</span></div></section>
   <section class="card"><div class="hd"><h2>Contas</h2><a class="link" href="#contas">Gerir</a></div>
    <div class="rows">${accs.map(a => `<div class="row"><span class="t"><strong>${esc(a.name)}</strong><span>${esc(KINDS[a.kind] || '')}</span></span><span class="amt">${esc(fmt(bal[a.id]))}</span></div>`).join('')}</div></section>
   <section class="card"><div class="hd"><h2>Últimos movimentos</h2><a class="link" href="#movimentos">Ver todos</a></div>
    ${recent.length ? `<div class="rows">${recent.map(txRow).join('')}</div>` : `<div class="empty">Ainda não há movimentos. Usa o botão amarelo para registar o primeiro.</div>`}</section>
  </div>`;
  const s = $('#ch6');
  const data = Array.from({length:6}, (_, i) => shiftMonth(S.month, i - 5)).map(mk => ({mk, ...monthTotals(mk)}));
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W || !H) return;
    const top = 24, bot = 26, ch = H - top - bot;
    const mx = Math.max(1, ...data.map(d => Math.max(d.inc, d.exp)));
    const gw = W / 6, bw = Math.min(22, gw * 0.3);
    let out = `<line x1="0" x2="${W}" y1="${top + ch}" y2="${top + ch}" stroke="var(--line)"/>`;
    data.forEach((d, i) => {
      const cx = gw * i + gw / 2, hi = d.inc / mx * ch, he = d.exp / mx * ch;
      out += `<rect x="${cx - bw - 2}" y="${top + ch - hi}" width="${bw}" height="${hi}" rx="3" fill="var(--pos)"><title>Receitas ${esc(fmt(d.inc))}</title></rect>`;
      out += `<rect x="${cx + 2}" y="${top + ch - he}" width="${bw}" height="${he}" rx="3" fill="var(--ink)"><title>Despesas ${esc(fmt(d.exp))}</title></rect>`;
      const cur = d.mk === S.month;
      out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="13" fill="${cur ? 'var(--ink)' : 'var(--mute)'}" font-weight="${cur ? 700 : 400}">${esc(monthShort(d.mk))}</text>`;
    });
    out += `<text x="${W - 2}" y="14" text-anchor="end" font-size="13" fill="var(--mute)">Saldo do mês: ${esc(fmt(data[5].inc - data[5].exp))}</text>`;
    s.innerHTML = out;
  };
  chartRO = new ResizeObserver(draw); chartRO.observe(s);
}

function vMov(m){
  if (!$('#movShell')) {
    m.innerHTML = `<div id="movShell"><div class="top"><h1>Movimentos</h1><div id="movMon"></div></div>
    <div class="filters"><input id="fq" type="search" placeholder="Procurar nas notas ou categorias" aria-label="Procurar">
    <select id="ftype" aria-label="Tipo"><option value="">Todos os tipos</option><option value="expense">Despesas</option><option value="income">Receitas</option><option value="transfer">Transferências</option></select>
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
  const q = S.f.q.trim().toLowerCase();
  const list = txList().filter(t => monthKey(t.date) === S.month
    && (!S.f.type || t.type === S.f.type)
    && (!S.f.acc || t.account_id === S.f.acc || t.to_account_id === S.f.acc)
    && (!S.f.cat || t.category_id === S.f.cat)
    && (!q || (t.note || '').toLowerCase().includes(q) || catOf(t.category_id).name.toLowerCase().includes(q)));
  let inc = 0, exp = 0; for (const t of list) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; }
  $('#msum').innerHTML = `<span>${list.length} ${list.length === 1 ? 'movimento' : 'movimentos'}</span><span>Receitas <b>${esc(fmt(inc))}</b></span><span>Despesas <b>${esc(fmt(exp))}</b></span>`;
  if (!list.length) { $('#mlist').innerHTML = `<div class="empty">Nenhum movimento encontrado em ${esc(monthLabel(S.month).toLowerCase())}.</div>`; return; }
  const groups = [];
  for (const t of list) { const g = groups[groups.length - 1]; if (g && g.d === t.date) g.items.push(t); else groups.push({d:t.date, items:[t]}); }
  $('#mlist').innerHTML = groups.map(g => {
    const net = g.items.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0);
    return `<div class="day"><span>${esc(dayLabel(g.d))}</span><span>${esc(fmt(net))}</span></div><div class="rows card" style="padding:4px 12px">${g.items.map(txRow).join('')}</div>`;
  }).join('');
}

function vContas(m){
  const bal = balances(), all = accList(true);
  const counts = {}; for (const t of Object.values(S.txs)) counts[t.category_id] = (counts[t.category_id] || 0) + 1;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  m.innerHTML = `<div class="top"><h1>Contas e definições</h1><button class="btn pri" data-act="newacc">+ Nova conta</button></div>
  <div class="accs">${all.map(a => `<button class="acc ${a.archived ? 'arch' : ''}" data-act="editacc" data-id="${esc(a.id)}"><span class="lbl">${esc(KINDS[a.kind] || '')}${a.archived ? ' · arquivada' : ''}</span><strong>${esc(a.name)}</strong><span class="v">${esc(fmt(bal[a.id]))}</span></button>`).join('')}</div>
  <div class="grid2">${['expense','income'].map(type => `<section class="card"><div class="hd"><h2>Categorias de ${type === 'expense' ? 'despesa' : 'receita'}</h2><button class="btn sm" data-act="newcat" data-type="${type}">+ Adicionar</button></div>
   <div class="rows">${catList(type).map(c => `<button class="row" data-act="editcat" data-id="${esc(c.id)}"><span class="dot" style="background:${esc(c.color)}"></span><span class="t"><strong>${esc(c.name)}</strong></span><span class="lbl">${counts[c.id] || 0}</span></button>`).join('') || '<div class="empty">Sem categorias.</div>'}</div></section>`).join('')}
   <section class="card"><h2>Cópia de segurança</h2><p class="lbl" style="margin-top:0">Descarrega todos os movimentos num ficheiro CSV que abre no Excel ou no Google Sheets.</p><button class="btn" data-act="export">Exportar movimentos (CSV)</button></section>
   <section class="card"><h2>Instalar no telemóvel</h2>${standalone ? '<p class="lbl" style="margin-top:0">A aplicação já está instalada neste dispositivo.</p>' : `
    ${installEvt ? '<p><button class="btn add" data-act="install">Instalar aplicação</button></p>' : ''}
    <p class="lbl" style="margin-top:0"><b>iPhone:</b> abre no Safari, toca em Partilhar e depois em “Adicionar ao ecrã principal”.<br><b>Android:</b> no Chrome, menu ⋮ e “Instalar aplicação”.</p>`}
    <p class="lbl">Sessão iniciada como <b>${esc(S.email)}</b>. <button class="link" data-act="logout">Terminar sessão</button></p></section>
  </div>`;
}

function vRec(m){
  const list = Object.values(S.recurring).sort((a, b) => (a.next_date || '').localeCompare(b.next_date || ''));
  let monthly = 0; for (const r of list) if (!r.paused) { const f = r.freq === 'weekly' ? 52 / 12 : r.freq === 'yearly' ? 1 / 12 : 1; monthly += (r.type === 'income' ? 1 : -1) * r.amount * f; }
  m.innerHTML = `<div class="top"><h1>Movimentos recorrentes</h1><button class="btn pri" data-act="newrec">+ Novo recorrente</button></div>
  <p class="lbl" style="margin-top:-12px">Renda, salário, subscrições… Quando chega a data, aparecem no Resumo para confirmares com um toque.</p>
  ${list.length ? `<div class="sum"><span>Impacto mensal estimado <b>${esc(fmt(Math.round(monthly)))}</b></span></div>
  <div class="card" style="padding:4px 16px"><div class="rows">${list.map(r => { const c = catOf(r.category_id); return `<button class="row" data-act="editrec" data-id="${esc(r.id)}"><span class="dot" style="background:${esc(c.color)}"></span><span class="t"><strong>${esc(r.name)}</strong><span>${esc(FREQ[r.freq])} · ${r.paused ? 'em pausa' : 'próximo a ' + esc(shortDate(r.next_date))} · ${esc(accName(r.account_id))}</span></span><span class="amt ${r.type === 'income' ? 'in' : ''}">${r.type === 'income' ? '+' : '−'}${esc(fmt(r.amount))}</span></button>`; }).join('')}</div></div>`
  : `<div class="card empty">Ainda não tens movimentos recorrentes. Cria um para a renda, o salário ou o ginásio.</div>`}`;
}

/* =================== folhas (formulários) =================== */
function openSheet(html, onMount){
  $('#sheet').innerHTML = html; $('#ov').classList.add('on');
  const f = $('#sheet').querySelector('input:not([type=radio]):not([type=checkbox]),select');
  if (f && matchMedia('(min-width:701px)').matches) f.focus();
  onMount && onMount($('#sheet'));
}
function closeSheet(){ $('#ov').classList.remove('on'); $('#sheet').innerHTML = ''; }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#ov').classList.contains('on')) closeSheet(); });

const catChips = (type, sel) => `<div class="chips for-${type}">${catList(type).map(c => `<label><input type="radio" name="cat_${type}" value="${esc(c.id)}" ${c.id === sel ? 'checked' : ''}><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</label>`).join('')}</div>`;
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
   <label class="amount"><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${t ? esc(toInput(t.amount)) : ''}" aria-label="Valor"><span>€</span></label>
   ${catChips('expense', type === 'expense' ? t?.category_id : null)}${catChips('income', type === 'income' ? t?.category_id : null)}
   <div class="fl2"><label class="fl"><span class="not-transfer">Conta</span><span class="for-transfer">De</span><select name="acc">${accOpts(defAcc)}</select></label>
   <label class="fl for-transfer">Para<select name="to">${accOpts(toAcc)}</select></label>
   <label class="fl">Data<input type="date" name="date" value="${esc(t?.date || today())}" required></label></div>
   <label class="fl">Nota<input name="note" maxlength="120" autocomplete="off" placeholder="Opcional" value="${esc(t?.note || '')}"></label>
   <div class="err" id="ferr"></div>${fbtns(t && 'deltx', id)}
  </form>`, sh => {
    const f = sh.querySelector('#tf');
    f.addEventListener('change', e => { if (e.target.name === 'type') f.dataset.type = e.target.value; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Indica um valor maior que zero.'; f.amount.focus(); return; }
      if (!f.acc.value) { err.textContent = 'Escolhe uma conta.'; return; }
      const row = {type, amount, account_id:f.acc.value, date:f.date.value || today(), note:f.note.value.trim(), to_account_id:null, category_id:null};
      if (type === 'transfer') { if (!f.to.value || f.to.value === f.acc.value) { err.textContent = 'Escolhe duas contas diferentes.'; return; } row.to_account_id = f.to.value; }
      else { const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe uma categoria.'; return; } row.category_id = c.value; }
      save(() => id ? upd('txs', id, row) : ins('txs', row), err);
    });
  });
}

function accSheet(id){
  const a = id ? S.accounts[id] : null;
  const used = id && Object.values(S.txs).some(t => t.account_id === id || t.to_account_id === id);
  openSheet(`<h2>${a ? 'Editar conta' : 'Nova conta'}</h2><form id="af">
   <label class="fl">Nome<input name="name" required maxlength="60" value="${esc(a?.name || '')}" autocomplete="off"></label>
   <div class="fl2"><label class="fl">Tipo<select name="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${a?.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
   <label class="fl">Saldo inicial<input name="initial" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${a ? esc(toInput(a.initial || 0)) : ''}"></label></div>
   <p class="note" style="margin-top:-6px">O saldo que a conta tinha antes do primeiro movimento registado aqui. Num cartão de crédito com dívida, usa um valor negativo (ex.: -250).</p>
   <div class="err" id="ferr"></div>
   <div class="fbtn">${a ? (used ? `<button type="button" class="btn dng" data-act="archacc" data-id="${esc(id)}">${a.archived ? 'Reativar' : 'Arquivar'}</button>` : `<button type="button" class="btn dng" data-act="delacc" data-id="${esc(id)}">Apagar</button>`) : ''}<button type="button" class="btn" data-act="close">Cancelar</button><button class="btn pri">Guardar</button></div>
  </form>`, sh => {
    const f = sh.querySelector('#af');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const initial = f.initial.value.trim() ? parseAmount(f.initial.value) : 0, err = sh.querySelector('#ferr');
      if (isNaN(initial)) { err.textContent = 'Saldo inválido.'; return; }
      const row = {name:f.name.value.trim(), kind:f.kind.value, initial};
      save(() => id ? upd('accounts', id, row) : ins('accounts', row), err);
    });
  });
}

function catSheet(id, typeNew){
  const c = id ? S.categories[id] : null, type = c?.type || typeNew;
  const color = c?.color || PALETTE[catList().length % PALETTE.length];
  openSheet(`<h2>${c ? 'Editar categoria' : 'Nova categoria de ' + (type === 'expense' ? 'despesa' : 'receita')}</h2><form id="cf">
   <label class="fl">Nome<input name="name" required maxlength="40" value="${esc(c?.name || '')}" autocomplete="off"></label>
   <div class="fl">Cor</div><div class="chips">${PALETTE.map(p => `<label style="padding:0 10px" aria-label="Cor ${p}"><input type="radio" name="color" value="${p}" ${p === color ? 'checked' : ''}><span class="dot" style="background:${p};width:18px;height:18px"></span></label>`).join('')}</div>
   <div class="err" id="ferr"></div>${fbtns(c && 'delcat', id)}
  </form>`, sh => {
    const f = sh.querySelector('#cf');
    f.addEventListener('submit', e => {
      e.preventDefault();
      const row = {name:f.name.value.trim(), type, color:f.querySelector('input[name=color]:checked')?.value || color};
      save(() => id ? upd('categories', id, row) : ins('categories', row), sh.querySelector('#ferr'));
    });
  });
}

function recSheet(id){
  const r = id ? S.recurring[id] : null, type = r?.type || 'expense';
  openSheet(`<h2>${r ? 'Editar recorrente' : 'Novo movimento recorrente'}</h2>
  <form id="rf" data-type="${type}">
   ${segType([['expense','Despesa'],['income','Receita']], type)}
   <label class="fl">Descrição<input name="name" required maxlength="60" placeholder="Ex.: Renda, Salário, Netflix" value="${esc(r?.name || '')}" autocomplete="off"></label>
   <label class="amount"><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" value="${r ? esc(toInput(r.amount)) : ''}" aria-label="Valor"><span>€</span></label>
   ${catChips('expense', type === 'expense' ? r?.category_id : null)}${catChips('income', type === 'income' ? r?.category_id : null)}
   <div class="fl2"><label class="fl">Conta<select name="acc">${accOpts(r?.account_id)}</select></label>
   <label class="fl">Frequência<select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${(r?.freq || 'monthly') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
   <label class="fl">Próxima data<input type="date" name="next" required value="${esc(r?.next_date || today())}"></label>
   ${r ? `<label class="chk"><input type="checkbox" name="paused" ${r.paused ? 'checked' : ''}> Em pausa</label>` : ''}
   <div class="err" id="ferr"></div>${fbtns(r && 'delrec', id)}
  </form>`, sh => {
    const f = sh.querySelector('#rf');
    f.addEventListener('change', e => { if (e.target.name === 'type') f.dataset.type = e.target.value; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const type = f.dataset.type, amount = parseAmount(f.amount.value), err = sh.querySelector('#ferr');
      if (!(amount > 0)) { err.textContent = 'Indica um valor maior que zero.'; return; }
      const c = f.querySelector(`input[name=cat_${type}]:checked`); if (!c) { err.textContent = 'Escolhe uma categoria.'; return; }
      if (!f.acc.value) { err.textContent = 'Escolhe uma conta.'; return; }
      const next = f.next.value;
      const row = {name:f.name.value.trim(), type, amount, category_id:c.value, account_id:f.acc.value, freq:f.freq.value, day:Number(next.slice(8, 10)), next_date:next, paused:!!f.paused?.checked};
      save(() => id ? upd('recurring', id, row) : ins('recurring', row), err);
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
  const q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const tipo = {expense:'Despesa', income:'Receita', transfer:'Transferência'};
  const lines = [['Data','Tipo','Valor','Conta','Conta destino','Categoria','Nota'].join(';')];
  for (const t of txList()) {
    const v = (t.type === 'expense' ? -t.amount : t.amount) / 100;
    lines.push([t.date, tipo[t.type], v.toFixed(2).replace('.', ','), accName(t.account_id), t.to_account_id ? accName(t.to_account_id) : '', t.category_id ? catOf(t.category_id).name : '', t.note].map(q).join(';'));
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
  if (a === 'logout') { await sb.auth.signOut(); return; }
  if (a === 'reload') { S.state = 'loading'; render(); try { await loadAll(); S.state = 'ready'; } catch { S.state = 'error'; } return render(); }
  if (S.state !== 'ready') return;
  if (a === 'newtx') { if (!accList().length) return toast('Cria primeiro uma conta.'); return txSheet(); }
  if (a === 'edittx') return txSheet(id);
  if (a === 'deltx') return del('txs', id, 'Movimento');
  if (a === 'newacc') return accSheet();
  if (a === 'editacc') return accSheet(id);
  if (a === 'delacc') return del('accounts', id, 'Conta');
  if (a === 'archacc') { const ar = !S.accounts[id].archived; closeSheet(); try { await upd('accounts', id, {archived:ar}); toast(ar ? 'Conta arquivada' : 'Conta reativada'); } catch (er) { toast(errMsg(er)); } return; }
  if (a === 'newcat') return catSheet(null, b.dataset.type);
  if (a === 'editcat') return catSheet(id);
  if (a === 'delcat') {
    const n = Object.values(S.txs).filter(t => t.category_id === id).length + Object.values(S.recurring).filter(r => r.category_id === id).length;
    if (n) { $('#ferr').textContent = `Esta categoria está a ser usada em ${n} ${n === 1 ? 'movimento' : 'movimentos'}. Muda-lhe o nome em vez de a apagar.`; return; }
    return del('categories', id, 'Categoria');
  }
  if (a === 'newrec') return recSheet();
  if (a === 'editrec') return recSheet(id);
  if (a === 'delrec') return del('recurring', id, 'Recorrente');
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
      if (a === 'penall') toast('Movimentos lançados');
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
function showAuth(mode, msg = ''){
  $('#appView').hidden = true; $('#navB').hidden = true; $('#fab').hidden = true;
  const v = $('#authView'); v.hidden = false;
  const titles = {login:'Entrar', signup:'Criar conta', forgot:'Recuperar palavra-passe', reset:'Nova palavra-passe'};
  v.innerHTML = `<form class="card" id="authF" novalidate>
   <h1>${titles[mode]}</h1>
   <p class="lbl" style="margin:0 0 20px">${mode === 'forgot' ? 'Enviamos-te um email com um link para definires uma nova palavra-passe.' : mode === 'reset' ? 'Escolhe a tua nova palavra-passe.' : 'As tuas finanças pessoais, no telemóvel e no computador.'}</p>
   ${mode !== 'reset' ? `<label class="fl">Email<input name="email" type="email" autocomplete="email" required></label>` : ''}
   ${mode !== 'forgot' ? `<label class="fl">Palavra-passe<input name="pw" type="password" minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required></label>` : ''}
   ${mode === 'signup' || mode === 'reset' ? '<p class="note" style="margin-top:-8px">Pelo menos 8 caracteres.</p>' : ''}
   <div class="err" id="aerr"></div><div class="ok" id="aok">${esc(msg)}</div>
   <div class="fbtn"><button class="btn pri" style="width:100%">${mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : mode === 'forgot' ? 'Enviar email' : 'Guardar'}</button></div>
   <div class="alt">${mode === 'login' ? '<button type="button" class="link" data-mode="signup">Criar conta</button><button type="button" class="link" data-mode="forgot">Esqueci-me da palavra-passe</button>' : mode !== 'reset' ? '<button type="button" class="link" data-mode="login">Já tenho conta</button>' : ''}</div>
  </form>`;
  v.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => showAuth(b.dataset.mode)));
  const f = $('#authF');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#aerr'), ok = $('#aok'), btn = f.querySelector('.btn.pri');
    err.textContent = ''; ok.textContent = '';
    const email = f.email?.value.trim(), pw = f.pw?.value;
    if (f.email && !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = 'Indica um email válido.'; return; }
    if (f.pw && pw.length < (mode === 'login' ? 1 : 8)) { err.textContent = mode === 'login' ? 'Indica a palavra-passe.' : 'A palavra-passe precisa de pelo menos 8 caracteres.'; return; }
    btn.disabled = true;
    let res;
    try {
    if (mode === 'login') res = await sb.auth.signInWithPassword({email, password:pw});
    else if (mode === 'signup') res = await sb.auth.signUp({email, password:pw, options:{emailRedirectTo:appUrl}});
    else if (mode === 'forgot') res = await sb.auth.resetPasswordForEmail(email, {redirectTo:appUrl});
    else res = await sb.auth.updateUser({password:pw});
    } catch (ex) { res = {error: ex}; }
    btn.disabled = false;
    if (res.error) { err.textContent = authErr(res.error); return; }
    if (mode === 'signup' && !res.data.session) showAuth('login', 'Conta criada. Abre o email que te enviámos para a confirmar e depois entra aqui.');
    else if (mode === 'forgot') ok.textContent = 'Se existir uma conta com esse email, vais receber o link dentro de momentos.';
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
  if (m.includes('password')) return 'A palavra-passe não é aceite: usa pelo menos 8 caracteres.';
  return 'Não foi possível concluir.' + (detail || ' Verifica a ligação e tenta de novo.');
}

async function startApp(session, force){
  if (!session) { stopApp(); return showAuth('login'); }
  if (session.user.id === uid && !force) return;
  stopApp();
  uid = session.user.id; S.email = session.user.email;
  $('#authView').hidden = true; $('#appView').hidden = false; $('#navB').hidden = false; $('#fab').hidden = false;
  $('#whoEmail').textContent = S.email;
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
  v.innerHTML = `<div class="card narrow"><h1>Falta configurar</h1><p>Abre o ficheiro <b>config.js</b> e cola o Project URL e a chave publishable do teu projeto Supabase. Os passos estão no README.</p></div>`;
} else {
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' || (recovering && event !== 'SIGNED_OUT' && !uid && session)) { showAuth('reset'); return; }
    // adia para fora do callback (recomendação do supabase-js)
    setTimeout(() => startApp(session), 0);
  });
}
