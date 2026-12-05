/* PDF ekstre (kütüphanesiz): satırlar → canvas sayfaları (JPEG) → PDF. Türkçe harfler canvas'ta çizildiği için sorunsuz. */
(function (root) {
  'use strict';
  const calc = typeof module !== 'undefined' && module.exports ? require('./calc.js') : root.FT.calc;
  const W = 1240, H = 1754, M = 80; // A4, 150 dpi
  const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
  const usd = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'USD' });
  const fmt = (n, cur) => (cur === 'USD' ? usd : money).format(n);
  const day = (d) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;

  /** Ayın ekstre satırları: {k:'h', text} başlık, {k:'r', date, text, sub, amt} kalem, {k:'t', text, amt} toplam. */
  function statement(data, month, rate, nowMonth) {
    const r = calc.monthReport(data, month, rate, nowMonth), out = [];
    const nameOf = (list, id) => (list.find((x) => x.id === id) || {}).name;
    const source = (e) => (e.from ? (e.from.k === 'person' ? 'babam (borç)' : nameOf(e.from.k === 'card' ? data.cards : data.items, e.from.id))
      : e.card ? nameOf(data.cards, e.card) : null);
    const cat = (list, id) => (list.find((c) => c.id === id) || list[list.length - 1]).name;
    const h = (text) => out.push({ k: 'h', text });
    const row = (date, text, sub, amt) => out.push({ k: 'r', date, text, sub: sub || '', amt });
    const total = (text, n) => out.push({ k: 't', text, amt: money.format(n) });
    h('Özet'); total('Gelir', r.income); total('Gider', r.spend); total('Net', r.net);
    if (r.rec.length || r.ext.length) {
      h('Gelirler');
      for (const x of r.rec) row('', x.name, x.got ? 'Düzenli · alındı' : 'Düzenli · alınmadı', money.format(x.amount));
      for (const x of [...r.ext].sort((a, b) => (a.date < b.date ? -1 : 1))) row(day(x.date), x.name === x.cat ? cat(calc.INC_CATS, x.cat) : x.name, 'Ek gelir', money.format(x.amount));
      total('Toplam gelir', r.income);
    }
    if (data.payments.length) {
      h('Sabit ödemeler');
      for (const p of [...data.payments].sort((a, b) => a.day - b.day)) row(day(calc.dueDate(p, month)), p.name, calc.isPaid(p, month) ? 'Ödendi' : 'Ödenmedi', money.format(p.amount));
      total('Toplam sabit ödeme', r.fixed);
    }
    if (r.loans.length) {
      h('Kredi taksitleri');
      for (const x of r.loans) row('', x.name, '', money.format(x.amount));
      total('Toplam taksit', r.loanTotal);
    }
    const inMonth = data.expenses.filter((e) => e.date.slice(0, 7) === month).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const list = (es) => es.forEach((e) => row(day(e.date), e.note || cat(calc.EXP_CATS, e.cat), [cat(calc.EXP_CATS, e.cat), source(e)].filter(Boolean).join(' · '), fmt(e.amount, e.cur)));
    const own = inMonth.filter((e) => !e.dad), dad = inMonth.filter((e) => e.dad);
    h('Harcama dökümü');
    if (own.length) list(own); else row('', 'Bu ay harcama kaydı yok', '', '');
    total('Toplam harcama', r.expenses);
    if (r.cats.length) {
      h('Kategoriler');
      for (const x of r.cats) row('', cat(calc.EXP_CATS, x.cat), r.expenses ? '%' + Math.round((x.total / r.expenses) * 100) : '', money.format(x.total));
    }
    if (dad.length) {
      h('Babamın kartı (gidere eklenmez)'); list(dad);
      total('Toplam', calc.monthExpenses(data.expenses, month, rate, true).total);
    }
    return out;
  }

  const HEIGHT = { h: 84, r: 66, t: 52 };
  /** Satırları sayfalara böler; başlık sayfa sonunda yalnız kalmaz. */
  function paginate(rows, room) {
    const pages = [[]]; let used = 0;
    rows.forEach((x) => {
      const need = HEIGHT[x.k] + (x.k === 'h' ? HEIGHT.r : 0);
      if (used + need > room && pages[pages.length - 1].length) { pages.push([]); used = 0; }
      pages[pages.length - 1].push(x); used += HEIGHT[x.k];
    });
    return pages;
  }

  /** Tarayıcıda: her sayfayı çizip JPEG baytlarına çevirir (eşzamanlı: paylaşım için dokunuş korunur). */
  function drawPages(rows, title, subtitle) {
    const pages = paginate(rows, H - 2 * M - 190);
    return pages.map((list, i) => {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d');
      const text = (s, x, y, size, weight, color, align, max) => {
        g.font = `${weight} ${size}px -apple-system, Helvetica, Arial, sans-serif`; g.fillStyle = color; g.textAlign = align || 'left';
        let v = String(s);
        if (max && g.measureText(v).width > max) { while (v && g.measureText(v + '…').width > max) v = v.slice(0, -1); v += '…'; }
        g.fillText(v, x, y);
      };
      const line = (y, color) => { g.fillStyle = color; g.fillRect(M, y, W - 2 * M, 2); };
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      text(title, M, M + 44, 44, 700, '#111');
      text(subtitle, M, M + 90, 24, 400, '#666');
      line(M + 120, '#5e5ce6');
      let y = M + 140;
      for (const x of list) {
        if (x.k === 'h') { text(x.text, M, y + 58, 30, 700, '#5e5ce6'); line(y + 74, '#ddd'); }
        else if (x.k === 't') { text(x.text, M, y + 36, 25, 700, '#111'); text(x.amt, W - M, y + 36, 25, 700, '#111', 'right'); }
        else {
          const left = x.date ? M + 180 : M;
          if (x.date) text(x.date, M, y + 30, 23, 400, '#555');
          text(x.text, left, y + 30, 25, 500, '#111', 'left', W - M - 260 - left);
          text(x.sub, left, y + 56, 20, 400, '#777', 'left', W - M - 260 - left);
          text(x.amt, W - M, y + 30, 25, 500, '#111', 'right');
          line(y + 65, '#eee');
        }
        y += HEIGHT[x.k];
      }
      text(`Sayfa ${i + 1} / ${pages.length}`, W - M, H - M / 2, 20, 400, '#999', 'right');
      const bin = atob(cv.toDataURL('image/jpeg', 0.9).split(',')[1]);
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    });
  }

  /** JPEG sayfalarından A4 PDF baytları. */
  function buildPdf(jpegs, w, h) {
    const enc = new TextEncoder(), parts = [], offsets = [];
    let size = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
    const obj = (n, dict, stream) => {
      offsets[n] = size; push(`${n} 0 obj\n${dict}\n`);
      if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
      push('endobj\n');
    };
    push('%PDF-1.4\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${jpegs.length} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    jpegs.forEach((jpg, i) => {
      const p = 3 + i * 3, draw = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
      obj(p + 1, `<< /Length ${draw.length} >>`, draw);
      obj(p + 2, `<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
    });
    const xref = size, n = offsets.length;
    push(`xref\n0 ${n}\n0000000000 65535 f \n${offsets.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`);
    push(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(size); let at = 0;
    for (const b of parts) { out.set(b, at); at += b.length; }
    return out;
  }

  const make = (rows, title, subtitle) => buildPdf(drawPages(rows, title, subtitle), W, H);
  const api = { statement, paginate, buildPdf, make, day };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).pdf = api;
})(typeof window !== 'undefined' ? window : globalThis);
