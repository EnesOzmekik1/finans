/* CSV dışa/içe aktarma — saf mantık. Sütunlar: tarih;tür;kategori;tutar;not */
(function (root) {
  'use strict';
  const calc = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.FT.calc;

  const HEADER = ['tarih', 'tür', 'kategori', 'tutar', 'not'];
  const TYPE_OUT = { income: 'gelir', expense: 'gider' };
  const TYPE_IN = { gelir: 'income', income: 'income', gider: 'expense', expense: 'expense' };
  const lc = (s) => String(s).trim().toLocaleLowerCase('tr');
  const unguard = (s) => s.replace(/^'(?=[=+\-@\t\r])/, '');

  /** Hücreyi kaçışlar; =,+,-,@ ile başlayan metni (Excel formül enjeksiyonu) ' ile etkisizleştirir. */
  function escapeCell(v, delim) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return s.includes(delim) || /["\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(txs, cats, delim = ';') {
    const names = new Map(cats.map((c) => [c.id, c.name]));
    const rows = [HEADER, ...txs.map((t) => [t.date, TYPE_OUT[t.type], names.get(t.category) || t.category, t.amount, t.note])];
    return '﻿' + rows.map((r) => r.map((v) => escapeCell(v, delim)).join(delim)).join('\r\n') + '\r\n';
  }

  /** Ayraç tahmini: ilk satırdaki tırnak dışı ; , veya sekme sayısı. */
  function detectDelimiter(text) {
    const first = text.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
    const n = (ch) => first.split(ch).length - 1;
    const best = [';', ',', '\t'].map((d) => [d, n(d)]).sort((a, b) => b[1] - a[1])[0];
    return best[1] > 0 ? best[0] : ';';
  }

  /** RFC 4180 benzeri ayrıştırıcı: tırnaklı alan, "" kaçışı, alan içi satır sonu. Satır başına {line, cells}. */
  function parseCSV(text, delim) {
    text = text.replace(/^﻿/, '');
    delim = delim || detectDelimiter(text);
    const rows = [];
    let cells = [], cur = '', q = false, line = 1, start = 1, any = false;
    const endRow = () => {
      cells.push(cur);
      if (any || cells.length > 1 || cells[0] !== '') rows.push({ line: start, cells });
      cells = []; cur = ''; any = false;
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else { if (ch === '\n') line++; cur += ch; }
      } else if (ch === '"' && cur === '') { q = true; any = true; }
      else if (ch === delim) { cells.push(cur); cur = ''; }
      else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRow(); line++; start = line;
      } else cur += ch;
    }
    if (cur !== '' || cells.length || any) endRow();
    return rows;
  }

  /** GG.AA.YYYY, GG/AA/YYYY veya YYYY-AA-GG → YYYY-AA-GG (geçersizse null). */
  function normalizeDate(s) {
    s = String(s).trim();
    const m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    if (m) s = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return calc.isDate(s) ? s : null;
  }

  const sig = (t) => [t.date, t.type, t.category, t.amount, t.note].join('\u0001');

  /**
   * İçe aktarma. existing: mevcut işlemler (aynı kayıtlar atlanır). cats: mevcut kategoriler.
   * Dönen: {transactions, newCategories, errors:[{line,msg}], skipped}
   */
  function importCSV(text, cats, existing = [], newColor = () => '#8e8e93') {
    const rows = parseCSV(text);
    const out = { transactions: [], newCategories: [], errors: [], skipped: 0 };
    if (rows.length && ['tarih', 'date'].includes(lc(rows[0].cells[0]))) rows.shift();
    const catMap = new Map(cats.map((c) => [c.kind + '|' + lc(c.name), c.id]));
    const seen = new Set(existing.map(sig));
    for (const { line, cells } of rows) {
      if (cells.length < 4) { out.errors.push({ line, msg: 'En az 4 sütun gerekli (tarih;tür;kategori;tutar;not)' }); continue; }
      const [d, ty, cn, am, note = ''] = cells;
      const date = normalizeDate(d);
      const type = TYPE_IN[lc(ty)];
      const name = unguard(cn.trim());
      if (!date) { out.errors.push({ line, msg: `Geçersiz tarih: "${d}"` }); continue; }
      if (!type) { out.errors.push({ line, msg: `Geçersiz tür: "${ty}" (gelir/gider)` }); continue; }
      if (!name) { out.errors.push({ line, msg: 'Kategori boş' }); continue; }
      const key = type + '|' + lc(name);
      let id = catMap.get(key);
      const v = calc.validateTx({ type, amount: am, category: id || 'x', date, note: unguard(note) });
      if (!v.ok) { out.errors.push({ line, msg: v.errors.join('; ') }); continue; }
      if (!id) {
        id = calc.makeId();
        out.newCategories.push({ id, name: name.slice(0, 40), kind: type, color: newColor(cats.length + out.newCategories.length) });
        catMap.set(key, id);
      }
      const tx = { ...v.value, category: id };
      const s = sig(tx);
      if (seen.has(s)) { out.skipped++; continue; }
      seen.add(s);
      out.transactions.push(tx);
    }
    return out;
  }

  const api = { toCSV, parseCSV, importCSV, escapeCell, detectDelimiter, normalizeDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).csv = api;
})(typeof window !== 'undefined' ? window : globalThis);
