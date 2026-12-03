// =====================================================================
// Importação de extratos: modelos por banco (iguais para todos) e
// funções de apoio às regras de nomes (que são de cada utilizador).
//
// Para acrescentar um banco: junta um objeto a TEMPLATES com
//   id      – identificador curto, nunca muda (entra na chave anti-duplicados)
//   name    – nome mostrado na aplicação
//   detect  – recebe as linhas da 1.ª folha (array de arrays) e diz se é deste banco
//   parse   – devolve [{date:'AAAA-MM-DD', desc, amount (cêntimos, negativo = saída), balance (cêntimos ou null)}]
// =====================================================================

export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const pad = n => String(n).padStart(2, '0');

// Datas: número de série do Excel, objeto Date, ou texto "dd-mm-aaaa" / "aaaa-mm-dd".
export function toDate(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number' && isFinite(v)) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return d.toISOString().slice(0, 10);
  }
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

// Valores: número, ou texto "1.234,56" / "-30,00" / "1234.56". Devolve cêntimos.
export function toCents(v){
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v).replace(/[\s€]/g, '').replace(/−/g, '-');
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return s && isFinite(n) ? Math.round(n * 100) : null;
}

const findHeader = (rows, names) => {
  const want = names.map(norm);
  return rows.findIndex(r => Array.isArray(r) && want.every(w => r.some(c => norm(c) === w)));
};
const isEmptyRow = r => !Array.isArray(r) || r.every(c => c == null || String(c).trim() === '');

export const TEMPLATES = [
  {
    // ActivoBank — exportação Excel (movNNNN-AAAAMMDD-HHMMSS.xlsx) com cabeçalho
    // "Moeda / Tipo / Data de / Data até" e colunas Data Lanc. | Data Valor | Descrição | Valor | Saldo.
    // O id não muda: entra na chave que evita importar o mesmo movimento duas vezes.
    id: 'lanc-valor-saldo',
    name: 'ActivoBank',
    detect: rows => findHeader(rows, ['Data Lanc.', 'Descrição', 'Valor', 'Saldo']) >= 0,
    parse(rows){
      const h = findHeader(rows, ['Data Lanc.', 'Descrição', 'Valor', 'Saldo']);
      const head = rows[h].map(norm), col = n => head.indexOf(norm(n));
      const iDate = col('Data Lanc.'), iDesc = col('Descrição'), iVal = col('Valor'), iBal = col('Saldo');
      const out = [];
      for (let r = h + 1; r < rows.length; r++) {
        const row = rows[r];
        if (isEmptyRow(row)) continue;
        const date = toDate(row[iDate]), amount = toCents(row[iVal]);
        if (!date || !amount) continue;
        out.push({date, desc: String(row[iDesc] ?? '').replace(/\s+/g, ' ').trim(), amount, balance: toCents(row[iBal])});
      }
      return out;
    }
  }
];

export const detectTemplate = rows => TEMPLATES.find(t => { try { return t.detect(rows); } catch { return false; } }) || null;

// ---------- regras de nomes ----------

// A regra que se aplica é a de padrão mais comprido contido na descrição (a mais específica).
export function matchRule(desc, rules){
  const d = norm(desc);
  let best = null;
  for (const r of rules) if (r.pattern && d.includes(r.pattern) && (!best || r.pattern.length > best.pattern.length)) best = r;
  return best;
}

// Sugere o texto que identifica o comerciante: tira prefixos do banco (COMPRA, DD, TRF…),
// o número do cartão e fica com as primeiras palavras seguidas sem algarismos.
const PREFIXES = [/^COMPRA\b\.?/, /^PAG(AMENTO)?\b\.?( BXVAL-?)?/, /^DD\b/, /^CRED\b\.?/, /^LEV(ANTAMENTO)?\b\.?/, /^TRF\b\.?/, /^TRANSF\b\.?/, /^MB WAY\b/, /^P\/O?(?=\s|$)/, /^DE\b/, /^PARA\b/];
const STOP = new Set(['CONTACTLESS', 'LISBOA', 'PORTO', 'PT', 'PRT']);
export function suggestPattern(desc){
  let s = norm(desc), prev;
  do { prev = s; for (const p of PREFIXES) s = s.replace(p, '').trim(); s = s.replace(/^\d{4}\b/, '').trim(); } while (s !== prev);
  const out = [];
  for (const t of s.split(' ')) {
    if (/\d/.test(t)) { if (out.length) break; else continue; }
    if (STOP.has(t) && out.length) break;
    out.push(t);
    if (out.length === 3) break;
  }
  let p = out.join(' ').replace(/[-.,]+$/, '').trim();
  if (p.length < 3) p = s.slice(0, 30).trim() || norm(desc).slice(0, 30);
  return p;
}
export const niceName = p => norm(p).toLowerCase().replace(/(^|[\s\-/])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).slice(0, 60);

// Chave que identifica um movimento do banco, para nunca o importar duas vezes.
export const importKey = (bankId, accountId, m, n = 0) => [bankId, accountId, m.date, m.amount, m.balance ?? '', norm(m.desc), n].join('|').slice(0, 300);
