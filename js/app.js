/* Arayüz: sekmeler, panel, listeler, kaydırma. Hesaplama calc/store modüllerinde. */
(function () {
  'use strict';
  const { calc, store: S, charts } = window.FT;
  const $ = (id) => document.getElementById(id);

  // ---- depolama (localStorage yoksa bellekte çalışır) ----
  let persistent = true, ls;
  try { ls = window.localStorage; ls.getItem('ft.probe'); } catch (e) {
    persistent = false;
    const m = {}; ls = { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } };
  }
  const st = S.createStore(ls);
  let data = st.load();
  const today = () => calc.todayStr();
  const thisMonth = () => calc.monthKey(today());
  // kind: 'asset' | 'debt' | 'pay'; editing: {kind, id} | null
  const state = { tab: 'summary', kind: 'asset', type: 'bank', cur: 'TRY', editing: null };

  // ---- biçimlendirme ----
  const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
  const money0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 6 });
  const usd = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'USD' });
  const usd0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const fmt = (n) => money.format(n);
  /** Kendi para biriminde tutar. */
  const fmtC = (n, cur) => (cur === 'USD' ? usd : money).format(n);
  const fmtC0 = (n, cur) => (cur === 'USD' ? usd0 : money0).format(n);
  const rate2 = (r) => r.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (r) => '%' + (r * 100).toLocaleString('tr-TR', { maximumFractionDigits: r < 0.1 ? 1 : 0 });
  const LEVEL = { great: ['var(--green)', 'Çok iyi'], good: ['var(--pos)', 'İyi'], warn: ['var(--orange)', 'Dikkat'], bad: ['var(--red)', 'Yüksek'] };
  // Net servet: varlık/borç kalemleri + kart borçları; $ olanlar kayıtlı kurla ₺'ye çevrilir
  const rate = () => data.settings.rate;
  // Ödeme kaynağı etkisi saklanmaz, türetilir (K-27): çizim sırasında data.items/cards etkin değerlerle değiştirilir,
  // olay işleyicileri ise ham (elle girilen) kayıtlarla çalışır.
  let viewDepth = 0;
  const viewNow = () => calc.applyEffects(data.items, data.cards, data.expenses, data.cardPays, data.settings.rate, data.flows, data.extras);
  function inView(fn) {
    return (...a) => {
      if (viewDepth) return fn(...a);
      const ri = data.items, rc = data.cards, v = viewNow();
      data.items = v.items; data.cards = v.cards; viewDepth++;
      try { return fn(...a); } finally { viewDepth--; data.items = ri; data.cards = rc; }
    };
  }
  const all = () => [...data.items, ...data.cards.map(calc.asDebt), ...data.loans.map(calc.loanAsDebt)];
  const hasUsd = () => data.items.some((x) => x.cur === 'USD') || data.cards.some((x) => x.cur === 'USD');
  const neg = (n) => (n < 0 ? '−' : '') + fmt(Math.abs(n));
  const signed = (n) => (n > 0 ? '+' : '') + neg(n);
  const input = (n) => num.format(n); // 48.900 / 2,5 — parseAmount geri okuyabilir
  const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const dateLabel = (d) => { const [y, m, dd] = d.split('-').map(Number); return dateFmt.format(new Date(y, m - 1, dd)); };
  function ago(d) {
    const n = calc.daysBetween(d, today());
    return n <= 0 ? 'Bugün' : n === 1 ? 'Dün' : n < 60 ? `${n} gün önce` : `${Math.round(n / 30)} ay önce`;
  }
  const inDays = (n) => (n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : n > 0 ? `${n} gün sonra` : `${-n} gün gecikti`);

  // ---- küçük DOM yardımcısı (metinler her zaman textContent ile, HTML enjeksiyonu yok) ----
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k);
    return el;
  }
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  const ico = (color, text) => h('span', { class: 'ico', style: { background: color }, 'aria-hidden': 'true' }, text);

  // ---- küçük çizgi simgeler (24×24, kontur) ----
  const P = {
    cash: ['M3 6.5h18v11H3z', 'M6.5 12h.01M17.5 12h.01', 'C12 12 2.6'],
    bank: ['M3 10l9-6 9 6', 'M5.5 10.5v7M10 10.5v7M14 10.5v7M18.5 10.5v7', 'M3 20h18'],
    gold: ['M2.5 19.5l2-5h6l2 5z', 'M11.5 19.5l2-5h6l2 5z', 'M7 14.5l2-5h6l2 5z'],
    fx: ['C12 12 9', 'M14.6 9.3c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2s1 1.6 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.1 0-2.1-.5-2.6-1.4', 'M12 6v2M12 16v2'],
    stock: ['M3 17.5l5.5-5.5 4 3.5L20.5 7', 'M15 7h5.5v5.5'],
    crypto: ['C12 12 9', 'M9.5 7.5v9M9.5 8h3.3a2 2 0 010 4H9.5M9.5 12h3.8a2 2 0 010 4H9.5', 'M11 6v1.5M11 16.5V18'],
    estate: ['M3.5 11.5L12 4.5l8.5 7', 'M6 9.5V20h12V9.5', 'M10 20v-5h4v5'],
    vehicle: ['M4 15.5v-3.2l2-4.4a2 2 0 011.8-1.2h8.4a2 2 0 011.8 1.2l2 4.4v3.2a1 1 0 01-1 1H5a1 1 0 01-1-1z', 'M4 12.3h16', 'C7.5 16.8 1.6', 'C16.5 16.8 1.6'],
    other: ['M4 8l8-4 8 4v8l-8 4-8-4z', 'M4 8l8 4 8-4M12 12v8'],
    loan: ['M7 3.5h7l4 4v13H7z', 'M14 3.5v4h4', 'M9.8 16.2l5-5', 'C10.2 11.6 .9', 'C14.4 15.8 .9'],
    card: ['M3 6h18v12H3z', 'M3 10h18', 'M6.5 14.5h4'],
    'debt-other': ['M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4z', 'M9 8h6M9 11.5h6M9 15h4'],
    trash: ['M4.5 7h15', 'M9.5 7V5h5v2', 'M6.5 7l1 13h9l1-13', 'M10 11v6M14 11v6'],
    coin: ['C12 12 8.5', 'C12 12 5', 'M12 3.5v1.5M12 19v1.5'],
    income: ['M12 3.5v11', 'M7.5 10L12 14.5l4.5-4.5', 'M4 15.5V19a1 1 0 001 1h14a1 1 0 001-1v-3.5'],
    receivable: ['C9 8 3.5', 'M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6', 'M15.5 11h6M18.5 8l3 3-3 3'],
  };
  const NS = 'http://www.w3.org/2000/svg';
  /** Simge: 'M…' path, 'C x y r' daire. */
  function svgIcon(name) {
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('viewBox', '0 0 24 24'); el.setAttribute('aria-hidden', 'true'); el.setAttribute('class', 'si');
    for (const d of P[name] || P.other) {
      let n;
      if (d[0] === 'C') { const [x, y, r] = d.slice(1).trim().split(/\s+/); n = document.createElementNS(NS, 'circle'); n.setAttribute('cx', x); n.setAttribute('cy', y); n.setAttribute('r', r); }
      else { n = document.createElementNS(NS, 'path'); n.setAttribute('d', d); }
      el.append(n);
    }
    return el;
  }
  const typeIco = (ti) => h('span', { class: 'ico', style: { background: ti.color }, 'aria-hidden': 'true' }, svgIcon(ti.id));
  const dot = (color) => h('span', { class: 'dot', style: { background: color } });
  const setSeg = (el, v) => el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));

  // ---- bildirim ----
  let tt, toastAction = null;
  function toast(msg, action) {
    $('toast-msg').textContent = msg;
    toastAction = action || null;
    const b = $('toast-btn');
    b.hidden = !action; if (action) b.textContent = action.label;
    $('toast').classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('show'), action ? 5000 : 3000);
  }
  $('toast-btn').addEventListener('click', () => {
    const a = toastAction; toastAction = null; $('toast').classList.remove('show'); if (a) a.fn();
  });
  /** Değişikliği uygular, kaydeder; "Geri al" için önceki durumu saklar. */
  function change(msg, fn) {
    const before = { items: data.items, payments: data.payments, cards: data.cards, scores: data.scores, loans: data.loans, goals: data.goals, expenses: data.expenses, incomes: data.incomes, extras: data.extras, cardPays: data.cardPays, flows: data.flows, settings: { ...data.settings } };
    fn(); commit();
    toast(msg, { label: 'Geri al', fn: () => { Object.assign(data, before); commit(); } });
  }

  function commit() {
    if (!st.save(data)) toast('Kaydedilemedi: depolama dolu veya kapalı. Yedek alın.');
    render();
  }

  // ---- tema ----
  function applyTheme() {
    const t = data.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    setSeg($('theme'), t);
    const style = data.settings.style || 'premium', bar = { premium: '#0a0b0f', wallet: '#f4f1ff' }[style];
    document.documentElement.dataset.style = style;
    setSeg($('style'), style);
    $('theme-box').hidden = style !== 'classic'; // açık/koyu yalnız klasik stilde
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = bar || (m.media.includes('dark') ? '#000000' : '#f2f2f7'); });
  }

  // ---- sekmeler ----
  function showTab(tab) {
    state.tab = tab;
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.dataset.tab !== tab;
    const hl = tab === 'loan' ? 'cards' : tab === 'market' || tab === 'settings' ? 'summary' : tab; // alt sayfalar
    for (const b of document.querySelectorAll('.tabbar [data-go]')) {
      if (b.dataset.go === hl) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    $('main').scrollTo(0, 0);
    if (tab === 'summary') drawCharts();
    if (tab === 'cards') drawScore();
    if (tab === 'pays') renderExps();
    if (tab !== 'loan') state.allRows = false;
  }
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.go)));

  // ---- ÖZET ----
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** Sayıyı önceki değerinden yenisine yumuşakça sayarak gösterir (hareket azaltma açıksa doğrudan). */
  function countUp(el, to, format) {
    const from = el._v ?? 0; el._v = to;
    cancelAnimationFrame(el._raf);
    if (calm.matches || from === to) { el.textContent = format(to); return; }
    const t0 = performance.now(), dur = 700;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = format(k < 1 ? from + (to - from) * e : to);
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }
  const MICON = { USD: ['$', '#34c759'], EUR: ['€', '#007aff'], GRA: ['Au', '#d4a017'], CEYREKALTIN: ['¼', '#c8932b'], XU100: ['BIST', '#e0245e'] };
  const MSVG = { GRA: 'gold', CEYREKALTIN: 'coin', XU100: 'stock' };
  const mIco = (id) => h('span', { class: 'mico', style: { background: MICON[id][1] }, 'aria-hidden': 'true' }, MSVG[id] ? svgIcon(MSVG[id]) : MICON[id][0]);
  const chg = (c) => (c === null ? '' : (c > 0 ? '▲ %' : c < 0 ? '▼ %' : '%') + Math.abs(c).toLocaleString('tr-TR'));
  const mPrice = (r) => (r.id === 'XU100' ? r.price.toLocaleString('tr-TR', { maximumFractionDigits: 0 }) : r.price < 1000 ? fmt(r.price) : money0.format(r.price));
  function renderTicker() {
    const mk = data.market;
    fill($('ticker'), mk ? mk.rows.filter((r) => r.id !== 'CEYREKALTIN').map((r) => h('button', { class: 'tick', onclick: () => showTab('market') },
      mIco(r.id), h('span', {}, h('b', {}, mPrice(r)), h('small', { class: r.change > 0 ? 'pos' : r.change < 0 ? 'neg' : '' }, chg(r.change)))))
      : h('button', { class: 'tick wide', onclick: () => { showTab('market'); fetchMarket(); } }, h('span', {}, h('b', {}, 'Piyasa fiyatlarını getir'), h('small', {}, 'Dolar · Euro · Altın · BIST 100')), h('span', { class: 'chev-r' }, '›')));
  }

  /** Net servet kartındaki 12 aylık çizgi; yeterli veri yoksa gizli. */
  function drawSpark(v) {
    const first = v.findIndex((x) => x), pts = first < 0 ? [] : v.slice(first);
    $('spark').style.display = pts.length > 1 ? '' : 'none';
    if (pts.length < 2) return;
    const lo = Math.min(...pts), span = Math.max(...pts) - lo || 1;
    const line = 'M' + pts.map((y, i) => `${(i / (pts.length - 1) * 300).toFixed(1)} ${(52 - (y - lo) / span * 46).toFixed(1)}`).join('L');
    $('spark-l').setAttribute('d', line); $('spark-a').setAttribute('d', line + 'L300 56L0 56Z');
  }

  function renderSummary() {
    const t = today(), nw = calc.netWorthAt(all(), t, rate()), ch = calc.change(all(), t, rate());
    const inUsd = data.settings.usd && rate() > 0, cv = (v) => (inUsd ? v / rate() : v);
    const fx = inUsd ? (n) => (n < 0 ? '−' : '') + usd.format(Math.abs(n)) : neg, fp = inUsd ? (n) => usd.format(n) : fmt;
    $('net-cap').textContent = inUsd ? 'Net servet ($) · ₺ için dokunun' : 'Net servet' + (rate() ? ' · $ için dokunun' : '');
    if ($('net')._usd !== inUsd) { $('net')._v = $('assets')._v = $('debts')._v = undefined; $('net')._usd = inUsd; }
    countUp($('net'), cv(nw.net), fx);
    $('hero').classList.toggle('minus', nw.net < 0);
    countUp($('assets'), cv(nw.assets), fp);
    countUp($('debts'), cv(nw.debts), fp);
    renderTicker();
    drawSpark(calc.monthlyNetWorth(all(), thisMonth(), 12, rate()).map((m) => m.net));
    const d = $('delta');
    if (!data.items.length && !data.cards.length && !data.loans.length) { d.textContent = 'Başlamak için + ile varlık ekleyin.'; d.className = 'delta'; }
    else if (!ch.hasPrev) { d.textContent = 'Geçen aya ait kayıt yok'; d.className = 'delta'; }
    else {
      d.textContent = `${signed(ch.diff)}${ch.pct === null ? '' : ` (${ch.pct >= 0 ? '+' : '−'}%${Math.abs(ch.pct * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })})`} geçen aya göre`;
      d.className = 'delta ' + (ch.diff > 0 ? 'pos' : ch.diff < 0 ? 'neg' : '');
    }

    const r = rate();
    $('rate-txt').textContent = r ? `1 $ = ${rate2(r)} ₺ · ${rateAge()}` : hasUsd() ? 'Dolar kuru yok: $ tutarlar hesaba katılmadı' : 'Dolar kuru girilmedi';
    $('rate-txt').className = !r && hasUsd() ? 'neg' : '';
    const items = calc.upcoming(data.payments, t).filter((u) => !calc.isPaid(u.payment, thisMonth()) && u.days <= 3)
      .map((u) => h('button', { class: 'cell notice', onclick: () => showTab('pays') },
        h('span', { class: 'ic', style: { background: u.overdue ? 'var(--red)' : 'var(--orange)' } }, '!'),
        h('span', {}, `${u.payment.name}: ${fmt(u.payment.amount)}`, h('small', {}, `${dateLabel(u.date)} · ${inDays(u.days)}`))));
    items.push(...cardNotices(t));
    for (const l of data.loans) {
      const st = calc.loanStatus(l, t);
      if (!st.next) continue;
      const days = calc.daysBetween(t, st.next.date);
      if (days >= 0 && days <= 3) items.push(h('button', { class: 'cell notice', onclick: () => openLoan(l.id) },
        h('span', { class: 'ic', style: { background: 'var(--orange)' } }, '!'),
        h('span', {}, `${l.name}: ${st.next.no}. taksit ${inDays(days).toLocaleLowerCase('tr')}`, h('small', {}, `${money.format(st.next.payment)} · ${dateLabel(st.next.date)}`))));
    }
    for (const b of calc.categoryBudgets(data.expenses, thisMonth(), rate(), data.settings.limits).filter((x) => x.level !== 'ok')) {
      const c = calc.EXP_CATS.find((x) => x.id === b.cat);
      items.push(h('button', { class: 'cell notice', onclick: () => showTab('pays') },
        h('span', { class: 'ic', style: { background: b.level === 'over' ? 'var(--red)' : 'var(--orange)' } }, '%'),
        h('span', {}, `${c.name}: ${b.level === 'over' ? 'aylık limit aşıldı' : "limitin %80'i harcandı"}`,
          h('small', {}, b.level === 'over' ? `${money0.format(-b.left)} fazla · limit ${money0.format(b.limit)}` : `${money0.format(b.left)} kaldı · limit ${money0.format(b.limit)}`))));
    }
    for (const x of calc.subsSummary(data.payments, t).trials) items.push(h('button', { class: 'cell notice', onclick: () => showTab('pays') },
      h('span', { class: 'ic', style: { background: 'var(--orange)' } }, '!'),
      h('span', {}, `${x.p.name}: ücretsiz deneme ${x.days === 0 ? 'bugün' : x.days + ' gün sonra'} bitiyor`, h('small', {}, `Devam etmeyecekseniz iptal edin; sonra ayda ${money0.format(x.p.amount)}.`))));
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, t) : null;
    if (data.items.length + data.cards.length + data.payments.length + data.expenses.length >= 3 && (age === null || age >= 7))
      items.unshift(h('button', { class: 'cell notice', onclick: exportBackup },
        h('span', { class: 'ic', style: { background: age === null || age >= 30 ? 'var(--red)' : 'var(--accent)' } }, '↓'),
        h('span', {}, 'Yedek zamanı: dokun, kaydet', h('small', {}, (age === null ? 'Henüz hiç yedek alınmadı' : `Son yedek ${age} gün önce`) + ' · "Dosyalara Kaydet" → iCloud Drive'))));
    fill($('notices'), items.length ? h('div', { class: 'group' }, items) : null);

    const bt = calc.byType(data.items, t, rate());
    fill($('legend'), bt.map((x) => { const ti = calc.typeInfo(x.type);
      return h('li', {}, dot(ti.color), ti.name, h('span', { class: 'v' }, fmt(x.total)), h('span', { class: 'p' }, '%' + Math.round(x.share * 100))); }));
    $('legend').hidden = !bt.length;
    if (state.tab === 'summary') drawCharts();
  }

  function drawCharts() { return inView(drawChartsInner)(); }
  function drawChartsInner() {
    const t = today(), bt = calc.byType(data.items, t, rate());
    charts.drawPie($('pie'), bt.map((x) => ({ value: x.total, color: calc.typeInfo(x.type).color })), data.settings.hide || data.settings.hideNet ? '•••' : money0.format(calc.netWorthAt(data.items, t, rate()).assets), 'Henüz varlık yok');
    const ser = calc.monthlyNetWorth(all(), thisMonth(), 12, rate());
    if (state.bar == null || state.bar >= ser.length) state.bar = ser.length - 1;
    charts.drawBars($('bars'), ser.map((m) => ({ label: charts.monthLabel(m.month), v: m.net })), 'Henüz kayıt yok', state.bar);
    const sel = ser[state.bar], prev = ser[state.bar - 1];
    $('bars-tip').textContent = ser.some((m) => m.net) ? `${charts.monthLong(sel.month)}: ${neg(sel.net)}` + (prev && prev.net ? `  (${signed(calc.round2(sel.net - prev.net))})` : '') : '';
  }

  // Grafiğe dokun/kaydır: o ayı seç
  function pickBar(e) {
    const cv = $('bars'), r = cv.getBoundingClientRect(), padL = 40, n = 12;
    const i = Math.floor(((e.clientX - r.left - padL) / (r.width - padL)) * n);
    if (i >= 0 && i < n && i !== state.bar) { state.bar = i; drawCharts(); }
  }
  $('bars').addEventListener('pointerdown', (e) => { pickBar(e); $('bars').setPointerCapture?.(e.pointerId); });
  $('bars').addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') pickBar(e); });

  // ---- VARLIKLAR ----
  function itemSub(it) {
    const e = calc.lastEntry(it);
    const q = e.qty ? `${num.format(e.qty)} × ${fmtC(e.price, it.cur)}` : '';
    const tl = it.cur === 'USD' ? (rate() ? '≈ ' + money0.format(calc.toTry(e.value, 'USD', rate())) : 'kur yok') : '';
    return [q || it.note, tl, ago(e.date)].filter(Boolean).join(' · ');
  }
  function itemRow(it) {
    const ti = calc.typeInfo(it.type), v = calc.lastEntry(it).value, debt = it.kind === 'debt';
    return h('div', { class: 'swipe', 'data-id': it.id },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('button', { class: 'front', 'aria-label': `${it.name}, ${ti.name}, ${debt ? 'borç ' : ''}${fmtC(v, it.cur)}. Güncellemek için dokunun.` },
        typeIco(ti),
        h('span', { class: 'tx-main' }, h('b', {}, it.name), h('small', {}, itemSub(it))),
        h('span', { class: 'amt' + (debt ? ' neg' : '') }, (debt ? '−' : '') + fmtC(v, it.cur))));
  }
  function waitRow(it) {
    const ti = calc.typeInfo(it.type), v = calc.lastEntry(it).value, done = it.type === 'receivable' ? 'Yattı' : 'Satıldı';
    return h('div', { class: 'swipe waiting', 'data-id': it.id },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('div', { class: 'front' },
        h('button', { class: 'pmain', 'aria-label': `${it.name}, ${ti.name}, ${fmtC(v, it.cur)}, beklemede. Güncellemek için dokunun.` },
          typeIco(ti), h('span', { class: 'tx-main' }, h('b', {}, it.name), h('small', {}, itemSub(it))), h('span', { class: 'amt' }, fmtC(v, it.cur))),
        h('button', { type: 'button', class: 'sold', 'data-act': 'sold', 'aria-label': `${it.name}: ${done}` }, '✓ ' + done)));
  }
  function renderItems() {
    if (!data.items.length) {
      return fill($('items'), h('div', { class: 'empty' }, h('b', {}, 'Henüz varlık yok'), 'Nakit, banka, altın, döviz, hisse, kripto, ev, araba ya da borç eklemek için alttaki + düğmesine dokunun.'));
    }
    const groups = calc.TYPES.map((t) => ({ t, list: data.items.filter((it) => it.type === t.id && !it.wait) })).filter((g) => g.list.length);
    const waiting = data.items.filter((it) => it.wait);
    const head = (name, total, debt) => h('h3', { class: 'day' }, h('span', {}, name), h('span', {}, (debt ? '−' : '') + fmt(total)));
    const sumOf = (list) => calc.round2(list.reduce((a, it) => a + calc.toTry(calc.lastEntry(it).value, it.cur, rate()), 0));
    const debts = data.items.filter((it) => it.kind === 'debt');
    const bt = calc.byType(data.items, today(), rate()), tot = bt.reduce((a, x) => a + x.total, 0);
    const top = h('div', { class: 'group pad isum' },
      h('span', { class: 'cap' }, 'Toplam varlık'), h('p', { class: 'big amtx' }, fmt(tot)),
      h('span', { class: 'stack', 'aria-hidden': 'true' }, bt.map((x) => h('i', { style: { width: x.share * 100 + '%', background: calc.typeInfo(x.type).color } }))),
      h('span', { class: 'chipset' }, bt.map((x) => h('span', { class: 'chip' }, dot(calc.typeInfo(x.type).color), `${calc.typeInfo(x.type).name} %${Math.round(x.share * 100)}`))));
    fill($('items'), top,
      groups.filter((g) => g.t.kind === 'asset').map((g) => [head(g.t.name, sumOf(g.list)), h('div', { class: 'group' }, g.list.map(itemRow))]),
      waiting.length ? [head('Satışta / beklemede (toplama girmez)', sumOf(waiting)), h('div', { class: 'group' }, waiting.map(waitRow))] : null,
      debts.length ? [head('Borçlar (kartlar hariç)', sumOf(debts), true), h('div', { class: 'group' }, groups.filter((g) => g.t.kind === 'debt').flatMap((g) => g.list).map(itemRow))] : null);
  }

  // ---- KARTLAR ----
  const dayShort = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'long' });
  const expDate = () => state.expDate || today();
  const expMonth = () => expDate().slice(0, 7);
  $('exp-per').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.expPeriod = b.dataset.v; renderExps(); } });
  const GRADS = ['#1e3c72, #2a5298', '#0f2027, #2c5364', '#5f2c82, #49a09d', '#8e2de2, #4a00e0', '#232526, #414345', '#134e5e, #71b280', '#3a1c71, #d76d77', '#000046, #1cb5e0'];
  const cardGrad = (c) => `linear-gradient(135deg, ${GRADS[[...c.id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % GRADS.length]})`;
  const shortDate = (d) => `${Number(d.slice(8))} ${charts.monthLabel(d.slice(0, 7))}`;
  const CUR_NAME = { USD: 'ABD kartları ($)', TRY: 'Türkiye kartları (₺)' };
  const balOf = (c) => calc.lastEntry(c).value;
  const meter = (ratio) => h('span', { class: 'meter' }, h('i', { style: { width: Math.min(ratio, 1) * 100 + '%', background: LEVEL[calc.utilLevel(ratio)][0] } }));

  /** Hesap kesimi 5 gün içindeyse ve oran %10'u geçiyorsa öneri; son ödemesi 3 gün içinde olan ödenmemişler. */
  function cardNotices(t) {
    const out = [];
    for (const c of data.cards) {
      const nc = calc.nextClose(c, t), b = balOf(c), r = b / c.limit;
      if (nc.days <= 5 && r >= 0.1) {
        out.push(h('button', { class: 'cell notice', onclick: () => showTab('cards') },
          h('span', { class: 'ic', style: { background: LEVEL[calc.utilLevel(r)][0] } }, '%'),
          h('span', {}, `${c.name}: hesap kesimi ${inDays(nc.days).toLocaleLowerCase('tr')}`,
            h('small', {}, `Oran ${pct(r)}. ${fmtC(calc.payDownTo(b, c.limit, 0.09), c.cur)} öderseniz %9 bildirilir.`))));
      }
    }
    for (const c of data.cards) {
      const ks = calc.keepStatus(c, data.expenses, t);
      if (!ks || ks.level !== 'urgent') continue;
      out.push(h('button', { class: 'cell notice', onclick: () => showTab('cards') },
        h('span', { class: 'ic', style: { background: 'var(--red)' } }, '!'),
        h('span', {}, `${c.name}: ekstre ${ks.days === 0 ? 'bugün' : ks.days + ' gün sonra'} kesiliyor, bu dönem harcama yok`,
          h('small', {}, 'Puan için küçük bir harcama yapın, ekstre gelince tamamını ödeyin.'))));
    }
    const m = thisMonth();
    for (const u of calc.upcoming(data.cards.map(calc.asPayment), t)) {
      if (calc.isPaid(u.payment, m) || u.days > 3) continue;
      out.push(h('button', { class: 'cell notice', onclick: () => showTab('cards') },
        h('span', { class: 'ic', style: { background: u.overdue ? 'var(--red)' : 'var(--orange)' } }, '!'),
        h('span', {}, `${u.payment.name}: kart son ödeme günü`, h('small', {}, `${dateLabel(u.date)} · ${inDays(u.days)}`))));
    }
    return out;
  }

  function cardRow(c) {
    const t = today(), m = thisMonth(), b = balOf(c), r = b / c.limit, lv = calc.utilLevel(r);
    const nc = calc.nextClose(c, t), paid = calc.isPaid(c, m), due = calc.dueDate({ day: c.dueDay }, paid ? calc.shiftMonth(m, 1) : m);
    const streak = calc.onTimeStreak(c, t);
    const ks = calc.keepStatus(c, data.expenses, t);
    const tip = r >= 0.1 ? `Kesimden önce ${fmtC0(Math.ceil(calc.payDownTo(b, c.limit, 0.09)), c.cur)} öde → %9` : null;
    return h('div', { class: 'swipe card' + (paid ? ' paid' : ''), 'data-id': c.id, style: { '--cg': cardGrad(c) } },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('div', { class: 'front' },
        h('button', { class: 'pmain', 'aria-label': `${c.name}, borç ${fmtC(b, c.cur)}, limit ${fmtC(c.limit, c.cur)}, oran ${pct(r)}. Güncellemek için dokunun.` },
          ico(LEVEL[lv][0], pct(r).replace('%', '')),
          h('span', { class: 'tx-main' },
            h('b', { class: 'cname' }, svgIcon('card'), c.name),
            h('small', {}, `Borç ${fmtC0(b, c.cur)} / ${fmtC0(c.limit, c.cur)} · ${pct(r)} ${LEVEL[lv][1].toLocaleLowerCase('tr')}`),
            h('small', {}, `Kullanılabilir ${fmtC0(Math.max(0, c.limit - b), c.cur)}`),
            meter(r),
            h('small', {}, `Kesim ${shortDate(nc.date)} · Son ödeme ${shortDate(due)}`),
            h('small', { class: paid ? 'ok' : '' }, paid ? `Bu ay ödendi${streak > 1 ? ` · ${streak} aydır zamanında` : ''}` : streak ? `${streak} aydır zamanında ödendi` : 'Bu ay ödenmedi'),
            ks ? h('small', { class: 'keep ' + ks.level }, ks.level === 'ok' ? `Bu dönem ${fmtC0(ks.spent, c.cur)} harcandı ✓`
              : ks.level === 'urgent' ? `Ekstre ${ks.days === 0 ? 'bugün' : ks.days + ' gün sonra'} kesiliyor, hâlâ harcama yok!` : 'Bu dönem harcama yok') : null,
            tip ? h('small', { class: 'tip' }, tip) : null)),
        h('button', { type: 'button', class: 'cpay', 'data-act': 'pay', 'aria-label': `${c.name} kartına ödeme yap` }, 'Öde'),
        h('button', { type: 'button', class: 'cspend', 'data-act': 'spend', 'aria-label': `${c.name} kartına harcama ekle` }, '＋ Harcama'),
        h('label', { class: 'switch', title: 'Bu ay ödendi' }, h('input', { type: 'checkbox', role: 'switch', checked: paid, 'aria-label': `${c.name} bu ay ödendi` }), h('i'))));
  }

  /** ABD kredi puanı karnesi: aktif kullanım, oran, zamanında ödeme, hesap yaşı. */
  function scoreCard(t) {
    const r = calc.creditReport(data.cards, data.expenses, t, 'USD'); if (!r) return null;
    const ICON = { good: ['✓', 'var(--green)'], warn: ['!', 'var(--orange)'], bad: ['✕', 'var(--red)'] };
    const TXT = {
      active: (x) => ['Her ay kullanım', x.value === null ? 'Kartlara "Puan için her ay kullan" işaretini açın.' : x.level === 'good' ? `${x.value} kart bu dönem kullanıldı.` : `${x.value} kart kullanıldı; diğerlerine kesimden önce küçük bir harcama yapın.`],
      util: (x) => ['Borç oranı (hedef %10 altı)', x.level === 'good' ? `Toplam oran ${pct(x.value)}, harika.` : `Toplam oran ${pct(x.value)}; kesimden önce ödeyip %10 altına indirin.`],
      ontime: (x) => ['Zamanında ödeme', x.value ? `${x.value} kartın bu ayki son ödeme günü geçti ama "ödendi" işaretli değil.` : 'Geciken ödeme yok. Otomatik ödeme (autopay) kurmak garantiler.'],
      age: (x) => ['Hesap yaşı', x.value === null ? 'Kartlara açılış tarihi girin.' : `Ortalama ${x.value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} yıl; eski kartları kapatmayın.`],
    };
    const good = r.filter((x) => x.level === 'good').length;
    return h('div', { class: 'group score-card' },
      h('div', { class: 'cell sc-head' }, h('b', {}, 'Puan karnesi'), h('span', { class: 'sc-n ' + (good === 4 ? 'pos' : '') }, `${good}/4`)),
      r.map((x) => { const [t1, t2] = TXT[x.id](x), [ic, col] = ICON[x.level];
        return h('div', { class: 'cell ms sc' }, h('span', { class: 'mico sm', style: { background: col } }, ic), h('span', { class: 'tx-main' }, t1, h('small', {}, t2))); }));
  }

  function renderCards() {
    if (!data.cards.length) {
      fill($('cards'), h('div', { class: 'empty' }, h('b', {}, 'Henüz kart yok'), 'Kredi kartlarınızı + → Kart ile ekleyin. Borç oranınızı, hesap kesim ve son ödeme günlerini burada takip edersiniz.'));
    } else {
      const t = today(), age = calc.avgAgeYears(data.cards, t);
      fill($('cards'), ['USD', 'TRY'].filter((cur) => data.cards.some((c) => c.cur === cur)).map((cur) => {
        const u = calc.utilization(data.cards, cur, t), lv = calc.utilLevel(u.ratio);
        return [
          h('h2', { class: 'gh' }, CUR_NAME[cur]),
          h('div', { class: 'group pad util' },
            h('span', { class: 'cap' }, 'Toplam borç oranı'),
            h('p', { class: 'big', style: { color: LEVEL[lv][0] } }, pct(u.ratio), h('span', { class: 'lvl' }, LEVEL[lv][1])),
            meter(u.ratio),
            h('p', { class: 'cap' }, `Borç ${fmtC(u.balance, cur)} / Limit ${fmtC(u.limit, cur)}`)),
          cur === 'USD' ? scoreCard(t) : null,
          h('div', { class: 'group cardlist' }, data.cards.filter((c) => c.cur === cur).map(cardRow)),
        ];
      }), age !== null ? h('p', { class: 'foot' }, `Ortalama hesap yaşı: ${age.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} yıl. Eski kartları kapatmamak yaşı korur.`) : null);
    }
    const sc = data.scores, last = sc[sc.length - 1], prev = sc[sc.length - 2];
    $('score').textContent = last ? String(last.value) : '—';
    const sd = $('score-delta');
    sd.textContent = last ? (prev ? `${last.value - prev.value >= 0 ? '+' : '−'}${Math.abs(last.value - prev.value)} · ` : '') + dateLabel(last.date) : 'Henüz puan girilmedi';
    sd.className = 'delta' + (prev ? (last.value > prev.value ? ' pos' : last.value < prev.value ? ' neg' : '') : '');
    if (state.tab === 'cards') drawScore();
  }
  function drawScore() {
    charts.drawLine($('score-chart'), data.scores.slice(-12).map((x) => ({ label: charts.monthLabel(x.date.slice(0, 7)), v: x.value })), 'Puan girince grafik oluşur');
  }
  $('cards').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="spend"], [data-act="pay"]'); if (!b) return;
    const c = data.cards.find((x) => x.id === b.closest('.swipe').dataset.id); if (!c) return;
    if (b.dataset.act === 'pay') return openSheet('cpay', c);
    state.preSrc = 'card:' + c.id; state.cur = c.cur; openSheet('exp', null);
  });
  $('cards').addEventListener('change', (e) => {
    const row = e.target.closest('.swipe'); if (!row) return;
    data.cards = data.cards.map((c) => (c.id === row.dataset.id ? calc.togglePaid(c, thisMonth()) : c));
    commit();
  });
  $('score-save').addEventListener('click', () => {
    const v = calc.validateScore({ date: today(), value: $('score-in').value });
    if (!v.ok) return toast(v.errors.join(' · '));
    data.scores = calc.upsertEntry(data.scores, v.value);
    $('score-in').value = ''; commit(); toast('Puan kaydedildi');
  });

  // ---- AYLIK ÖZET ----
  function renderMonthSum() {
    const t = today(), m = thisMonth(), pm = calc.shiftMonth(m, -1), r = rate();
    if (!data.items.length && !data.cards.length && !data.expenses.length && !data.incomes.length) return fill($('month-sum'), null);
    const ch = calc.change(all(), t, r), ex = calc.monthExpenses(data.expenses, m, r), exPrev = calc.monthExpenses(data.expenses, pm, r);
    const pmEnd = calc.monthEnd(pm);
    // En çok artan / azalan varlık (₺)
    const moves = data.items.filter((x) => x.kind === 'asset').map((x) => ({ x, d: calc.toTry(calc.valueAt(x, t), x.cur, r) - calc.toTry(calc.valueAt(x, pmEnd), x.cur, r) }))
      .filter((v) => Math.abs(v.d) >= 1).sort((a, b) => b.d - a.d);
    const row = (icon, color, label, value, cls) => h('div', { class: 'cell ms' }, h('span', { class: 'mico sm', style: { background: color } }, svgIcon(icon)),
      h('span', { class: 'tx-main' }, label), h('b', { class: 'amtx ' + (cls || '') }, value));
    const rows = [];
    if (ch.hasPrev) rows.push(row('stock', '#5e5ce6', 'Net servet', signed(ch.diff), ch.diff >= 0 ? 'pos' : 'neg'));
    if (moves.length) rows.push(row(moves[0].x.type, calc.typeInfo(moves[0].x.type).color, `En çok artan: ${moves[0].x.name}`, signed(calc.round2(moves[0].d)), moves[0].d >= 0 ? 'pos' : 'neg'));
    const rp = calc.monthReport(data, m, r, thisMonth());
    if (data.incomes.length || data.extras.length) {
      const f = calc.forecast(data, t, r);
      rows.unshift(h('button', { class: 'cell ms', onclick: () => showTab('pays') }, h('span', { class: 'mico sm', style: { background: f.safeDaily > 0 ? '#34c759' : '#ff3b30' } }, svgIcon('cash')),
        h('span', { class: 'tx-main' }, 'Bugün harcayabileceğin', h('small', {}, `Ay sonuna ${f.daysLeft} gün · serbest ${money0.format(Math.max(0, f.free))}`)), h('b', { class: 'amtx ' + (f.safeDaily > 0 ? 'pos' : 'neg') }, money0.format(f.safeDaily))));
    }
    if (rp.income) rows.push(h('button', { class: 'cell ms', onclick: () => showTab('pays') }, h('span', { class: 'mico sm', style: { background: '#00c7be' } }, svgIcon('income')),
      h('span', { class: 'tx-main' }, 'Gelir', h('small', {}, `Gider ${money0.format(rp.spend)} · net ${neg(rp.net)}`)), h('b', { class: 'amtx pos' }, money0.format(rp.income))));
    // Bugün / bu hafta (Pazartesi başlar) ve günlük ortalama + ay sonu harcama tahmini
    const wk = calc.periodRange('week', t), dayT = calc.periodExpenses(data.expenses, t, t, r).total, weekT = calc.periodExpenses(data.expenses, wk.from, wk.to, r).total;
    if (dayT || weekT) rows.push(h('button', { class: 'cell ms', onclick: () => { state.expPeriod = 'day'; state.expDate = t; showTab('pays'); } }, h('span', { class: 'mico sm', style: { background: '#ff9500' } }, svgIcon('cash')),
      h('span', { class: 'tx-main' }, 'Bugün · bu hafta', h('small', {}, `Hafta başı: ${shortDate(wk.from)} (Pzt)`)), h('b', { class: 'amtx' }, `${money0.format(dayT)} · ${money0.format(weekT)}`)));
    if (ex.total) { const dn = Number(t.slice(8)), avg = ex.total / dn;
      rows.push(h('div', { class: 'cell ms' }, h('span', { class: 'mico sm', style: { background: '#5e5ce6' } }, svgIcon('stock')),
        h('span', { class: 'tx-main' }, 'Günlük ortalama', h('small', {}, `Ay sonu harcama tahmini ${money0.format(avg * calc.daysInMonth(m))}`)), h('b', { class: 'amtx' }, money0.format(avg)))); }
    const ins = calc.spendInsight(data.expenses, t, r);
    if (ins) {
      const cn = calc.EXP_CATS.find((c) => c.id === ins.cat);
      rows.push(h('button', { class: 'cell ms', onclick: () => showTab('pays') }, h('span', { class: 'mico sm', style: { background: cn.color } }, ins.diff > 0 ? '↑' : '↓'),
        h('span', { class: 'tx-main' }, `${cn.name} ${ins.diff > 0 ? 'arttı' : 'azaldı'}`, h('small', {}, `Geçen ayın aynı günlerine göre (${money0.format(ins.prev)} → ${money0.format(ins.now)})`)),
        h('b', { class: 'amtx ' + (ins.diff > 0 ? 'neg' : 'pos') }, (ins.diff > 0 ? '+%' : '−%') + Math.round(Math.abs(ins.pct) * 100))));
    }
    const dadM = calc.monthExpenses(data.expenses, m, r, true).total;
    if (dadM) rows.push(h('button', { class: 'cell ms', onclick: () => { state.expWho = 'dad'; showTab('pays'); } }, h('span', { class: 'mico sm', style: { background: '#8e8e93' } }, svgIcon('card')),
      h('span', { class: 'tx-main' }, 'Babamın kartı', h('small', {}, 'Bütçene girmez, takip için')), h('b', { class: 'amtx' }, money0.format(dadM))));
    if (ex.total || exPrev.total) rows.push(h('button', { class: 'cell ms', onclick: () => showTab('pays') }, h('span', { class: 'mico sm', style: { background: '#34c759' } }, svgIcon('cash')),
      h('span', { class: 'tx-main' }, 'Harcama', h('small', {}, exPrev.total ? `Geçen ay ${money0.format(exPrev.total)}` : 'Geçen ay kayıt yok')), h('b', { class: 'amtx' }, money0.format(ex.total))));
    for (const cur of ['USD', 'TRY']) {
      const u = calc.utilization(data.cards, cur, t);
      if (u.limit) rows.push(row('card', LEVEL[calc.utilLevel(u.ratio)][0], `Kart oranı (${cur === 'USD' ? '$' : '₺'})`, pct(u.ratio)));
    }
    const ap = data.loans.map((l) => calc.loanStatus(l, t)).filter((x) => x.next && x.next.date.slice(0, 7) === m);
    if (ap.length) rows.push(row('loan', '#ff3b30', 'Bu ayki kredi taksitleri', money0.format(ap.reduce((a, x) => a + x.next.payment, 0))));
    fill($('month-sum'), rows.length ? [h('h2', { class: 'gh' }, `${charts.monthLong(m).split(' ')[0]} özeti`), h('div', { class: 'group' }, rows)] : null);
  }

  // ---- HEDEFLER ----
  function goalNow(g) {
    const nw = calc.netWorthAt(all(), today(), rate());
    if (g.type === 'net') return nw.net;
    if (g.type === 'debt') return nw.debts;
    const it = data.items.find((x) => x.id === g.item);
    return it ? calc.toTry(calc.lastEntry(it).value, it.cur, rate()) : 0;
  }
  function renderGoals() {
    const list = data.goals.map((g) => {
      const now = goalNow(g), p = calc.goalProgress(g, now, today()), gt = GOAL_TYPES.find((x) => x.id === g.type);
      return h('button', { class: 'cell goal', onclick: () => openSheet('goal', g) },
        h('span', { class: 'gtop' }, h('b', {}, g.name), h('span', { class: 'gp' + (p.done ? ' pos' : '') }, p.done ? 'Tamamlandı' : '%' + Math.round(p.progress * 100))),
        h('span', { class: 'meter big-m' }, h('i', { style: { width: p.progress * 100 + '%', background: p.done ? 'var(--green)' : `linear-gradient(90deg, ${gt.color}, #bf5af2)` } })),
        h('small', { class: 'amtx' }, g.type === 'debt' ? `Kalan borç ${money0.format(now)}` : `${money0.format(Math.max(0, now))} / ${money0.format(g.target)}`,
          p.monthly ? ` · ayda ${money0.format(p.monthly)} gerekli` : '', g.by ? ` · ${dateLabel(g.by)}` : ''));
    });
    fill($('goals'), [h('h2', { class: 'gh' }, 'Hedefler'), list.length ? h('div', { class: 'group' }, list) : null,
      h('div', { class: 'group' + (list.length ? ' gadd' : '') }, h('button', { class: 'cell link center', onclick: () => { state.cur = 'TRY'; openSheet('goal', null); } }, '＋ Hedef ekle'))]);
  }
  const delGoal = (id) => { const g = data.goals.find((x) => x.id === id); if (g) change(`"${g.name}" silindi`, () => { data.goals = calc.remove(data.goals, id); }); };

  // ---- BORÇ KAPATMA PLANI ----
  function renderPayoff() {
    const t = today(), secs = [];
    for (const cur of ['USD', 'TRY']) {
      const debts = data.cards.filter((c) => c.cur === cur && calc.valueAt(c, t) > 0).map((c) => ({ id: c.id, name: c.name, balance: calc.valueAt(c, t), rate: c.rate || 0 }));
      if (!debts.length) continue;
      const set = (data.settings.payoff || {})[cur] || { budget: 0, method: 'avalanche' };
      const inp = h('input', { inputmode: 'decimal', placeholder: cur === 'USD' ? 'Örn. 500' : 'Örn. 10.000', value: set.budget ? input(set.budget) : '', autocomplete: 'off' });
      inp.addEventListener('change', () => {
        const v = calc.parseAmount(inp.value);
        data.settings.payoff = { ...(data.settings.payoff || {}), [cur]: { budget: v > 0 ? v : 0, method: set.method } };
        if (!(v > 0)) delete data.settings.payoff[cur];
        commit();
      });
      const seg = h('div', { class: 'seg' }, h('button', { type: 'button', 'data-v': 'avalanche' }, 'Yüksek faiz önce'), h('button', { type: 'button', 'data-v': 'snowball' }, 'Küçük borç önce'));
      setSeg(seg, set.method);
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        data.settings.payoff = { ...(data.settings.payoff || {}), [cur]: { budget: set.budget, method: b.dataset.v } }; commit();
      });
      const total = debts.reduce((a, d) => a + d.balance, 0), noRate = debts.filter((d) => !d.rate).length;
      let res = null;
      if (set.budget > 0) {
        const p = calc.payoffPlan(debts, set.budget, set.method);
        const nm = (id) => debts.find((d) => d.id === id).name;
        res = !p.ok
          ? h('div', { class: 'group pad pay-warn' }, h('b', {}, p.need ? `Bu bütçe faizi karşılamıyor` : 'Bu bütçeyle borç kapanmıyor'),
            h('small', {}, p.need ? `Borç büyümesin diye ayda en az ${fmtC0(Math.ceil(p.need), cur)} ödemelisiniz (faiz + bakiyenin %1'i).` : 'Aylık tutarı artırın.'))
          : [h('div', { class: 'hero-card payoff-card' },
              h('p', { class: 'cap' }, 'Borçsuz kalma'), h('p', { class: 'big' }, `${p.months} ay`),
              h('p', { class: 'delta' }, dateLabel(calc.addMonths(t, p.months))),
              h('div', { class: 'pair' }, h('div', {}, h('span', { class: 'cap' }, 'Toplam faiz'), h('b', { class: 'amtx' }, fmtC0(p.interest, cur))),
                h('div', {}, h('span', { class: 'cap' }, 'Toplam ödeme'), h('b', { class: 'amtx' }, fmtC0(total + p.interest, cur))))),
            h('h3', { class: 'day' }, h('span', {}, 'Bu ay şöyle öde'), h('span', {}, fmtC0(set.budget, cur))),
            h('div', { class: 'group' }, p.first.filter((x) => x.pay > 0).sort((a, b) => b.pay - a.pay).map((x, i) => h('div', { class: 'cell ms' },
              h('span', { class: 'mico sm', style: { background: i === 0 ? 'var(--accent)' : '#8e8e93' } }, String(i + 1)),
              h('span', { class: 'tx-main' }, nm(x.id), h('small', {}, i === 0 ? 'Hedef kart: fazlası buraya' : 'Asgari (faiz + %1)')), h('b', { class: 'amtx' }, fmtC0(Math.round(x.pay), cur))))),
            h('h3', { class: 'day' }, h('span', {}, 'Kapanma sırası'), h('span', {}, '')),
            h('div', { class: 'group' }, p.order.map((o) => h('div', { class: 'cell ms' }, h('span', { class: 'tx-main' }, o.name), h('b', {}, `${o.month}. ay · ${shortDate(calc.addMonths(t, o.month))} ${calc.addMonths(t, o.month).slice(2, 4)}`))))];
      }
      secs.push(h('h2', { class: 'gh' }, `Borç kapatma planı (${cur === 'USD' ? '$' : '₺'})`),
        h('div', { class: 'group' }, h('label', { class: 'cell' }, h('span', {}, `Ayda ödeyebileceğim (${cur === 'USD' ? '$' : '₺'})`), inp), h('div', { class: 'cell' }, seg)),
        h('p', { class: 'foot' }, `Toplam kart borcu ${fmtC0(total, cur)}. ` + (noRate ? `${noRate} kartta faiz girilmedi (0 sayıldı); karta dokunup faizi ekleyin. ` : '') +
          'Her ay tüm kartlara asgari (faiz + %1) ödenir, kalanı sıradaki karta gider. Yeni harcama yapılmadığı varsayılır.'),
        res);
    }
    fill($('payoff'), secs);
  }

  // ---- KREDİLER ----
  function renderLoans() {
    const t = today();
    fill($('loans'), data.loans.length ? [h('h2', { class: 'gh' }, 'Krediler'), h('div', { class: 'group' }, data.loans.map((l) => {
      const st = calc.loanStatus(l, t);
      return h('button', { class: 'cell loanrow', onclick: () => openLoan(l.id) }, h('span', { class: 'ico', style: { background: '#ff3b30' } }, svgIcon('loan')),
        h('span', { class: 'tx-main' }, h('b', {}, l.name), h('small', {}, `${st.paid}/${st.months} taksit · ` + (st.next ? `sıradaki ${shortDate(st.next.date)} ${money0.format(st.next.payment)}` : 'bitti')),
          h('span', { class: 'meter' }, h('i', { style: { width: (st.paid / st.months) * 100 + '%', background: 'var(--green)' } }))),
        h('span', { class: 'amt neg amtx' }, '−' + money0.format(st.remaining)));
    }))] : null);
  }
  const lt = (id) => calc.LOAN_TYPES.find((x) => x.id === id);
  // Hesaplayıcı durumu (ekranda kalır)
  const calcS = { principal: '', months: '12', type: 'ihtiyac', kkdf: '15', bsmv: '15', first: '', offers: [{ bank: '', rate: '' }, { bank: '', rate: '' }, { bank: '', rate: '' }], sel: 0 };
  function openLoan(id) {
    state.loan = id; if (!calcS.first) calcS.first = calc.addMonths(today(), 1);
    showTab('loan'); renderLoanPage();
  }
  $('open-calc').addEventListener('click', () => openLoan(null));
  const field = (label, key, attrs) => h('label', { class: 'cell' }, h('span', {}, label), h('input', { value: calcS[key], autocomplete: 'off', ...attrs,
    oninput: (e) => { calcS[key] = e.target.value; renderCalcResults(); } }));
  function planTable(plan, paidUpTo) {
    const rows = plan.rows, show = state.allRows ? rows : rows.slice(0, 12);
    return [h('div', { class: 'group plan' },
      h('div', { class: 'prow head' }, h('span', {}, '#'), h('span', {}, 'Tarih'), h('span', {}, 'Taksit'), h('span', {}, 'Faiz+vergi'), h('span', {}, 'Kalan')),
      show.map((x) => h('div', { class: 'prow' + (x.no <= paidUpTo ? ' done' : '') }, h('span', {}, String(x.no)), h('span', {}, shortDate(x.date) + ' ' + x.date.slice(2, 4)),
        h('span', {}, money0.format(x.payment)), h('span', {}, money0.format(x.interest + x.tax)), h('span', {}, money0.format(x.remaining))))),
      rows.length > 12 ? h('button', { class: 'more link', onclick: () => { state.allRows = !state.allRows; renderLoanPage(); } }, state.allRows ? 'Daha az göster' : `Tüm ${rows.length} taksiti göster`) : null];
  }
  function renderLoanPage() {
    const l = state.loan && data.loans.find((x) => x.id === state.loan);
    $('loan-title').textContent = l ? l.name : 'Kredi hesapla';
    if (l) {
      const st = calc.loanStatus(l, today()), p = st.plan;
      return fill($('loan-body'),
        h('div', { class: 'hero-card loan-card' }, h('p', { class: 'cap' }, 'Kalan anapara'), h('p', { class: 'big' }, money0.format(st.remaining)),
          h('p', { class: 'delta' }, `${st.paid}/${st.months} taksit ödendi · bitiş ${dateLabel(st.end)}`),
          h('div', { class: 'pair' }, h('div', {}, h('span', { class: 'cap' }, 'Aylık taksit'), h('b', {}, money0.format(p.payment))),
            h('div', {}, h('span', { class: 'cap' }, 'Toplam faiz+vergi'), h('b', {}, money0.format(p.cost))))),
        h('p', { class: 'foot' }, `${lt(l.type).name} kredisi${l.bank ? ' · ' + l.bank : ''} · ${money0.format(l.principal)} · aylık %${num.format(l.rate)} · KKDF %${l.kkdf} · BSMV %${l.bsmv}. Vadesi gelen taksitler ödenmiş sayılır; kalan borç net servete otomatik yansır.`),
        h('h2', { class: 'gh' }, 'Ödeme planı'), planTable(p, st.paid),
        h('div', { class: 'group', style: { 'margin-top': '18px' } }, h('button', { type: 'button', class: 'cell danger center', onclick: () => {
          if (!confirm(`"${l.name}" takipten silinsin mi?`)) return;
          const id = l.id; showTab('cards'); change(`"${l.name}" silindi`, () => { data.loans = calc.remove(data.loans, id); });
        } }, 'Krediyi takipten sil')));
    }
    fill($('loan-body'),
      h('div', { class: 'group' },
        field('Kredi tutarı (₺)', 'principal', { inputmode: 'decimal', placeholder: 'Örn. 250.000' }),
        field('Vade (ay)', 'months', { inputmode: 'numeric', placeholder: 'Örn. 36' }),
        field('İlk taksit', 'first', { type: 'date' })),
      h('div', { class: 'chips ltypes' }, calc.LOAN_TYPES.map((t) => chip(t.id, t.name, '#ff3b30', t.id === calcS.type, () => {
        calcS.type = t.id; calcS.kkdf = String(t.kkdf); calcS.bsmv = String(t.bsmv); renderLoanPage();
      }))),
      h('div', { class: 'group' }, field('KKDF (%)', 'kkdf', { inputmode: 'decimal' }), field('BSMV (%)', 'bsmv', { inputmode: 'decimal' })),
      h('p', { class: 'foot' }, 'Vergiler faize eklenir. Varsayılanlar: ihtiyaç ve taşıtta %15 + %15, konutta 0. Güncel oranları bankanızdan teyit edin.'),
      h('h2', { class: 'gh' }, 'Banka teklifleri'),
      h('div', { class: 'group offers' }, calcS.offers.map((o, i) => h('div', { class: 'cell offer' },
        h('input', { class: 'obank', value: o.bank, placeholder: `Banka ${i + 1}`, autocomplete: 'off', oninput: (e) => { o.bank = e.target.value; renderCalcResults(); } }),
        h('span', { class: 'ofx' }, '%'),
        h('input', { class: 'orate', value: o.rate, inputmode: 'decimal', placeholder: 'aylık faiz', autocomplete: 'off', oninput: (e) => { o.rate = e.target.value; renderCalcResults(); } })))),
      h('p', { class: 'foot' }, 'Her bankanın aylık faiz oranını girin (ör. 3,49). En ucuz teklif işaretlenir; birine dokunup ödeme planını görün.'),
      h('div', { id: 'calc-res' }));
    renderCalcResults();
  }
  /** Teklifleri hesaplar; seçili teklifin planını ve "takibe ekle" düğmesini gösterir. */
  function renderCalcResults() {
    const box = $('calc-res'); if (!box) return;
    const res = calcS.offers.map((o, i) => {
      const v = calc.validateLoan({ name: o.bank || 'Kredi', type: calcS.type, bank: o.bank, principal: calcS.principal, rate: o.rate, months: calcS.months, kkdf: calcS.kkdf, bsmv: calcS.bsmv, first: calcS.first });
      return v.ok ? { i, o, loan: v.value, plan: calc.loanPlan(v.value) } : { i, o, err: v.errors };
    });
    const ok = res.filter((r) => r.plan);
    if (!ok.length) {
      const e = res.find((r) => r.o.rate)?.err;
      return fill(box, h('p', { class: 'foot' }, e ? e.join(' · ') : 'Tutar, vade ve en az bir bankanın faizini girin.'));
    }
    const best = ok.reduce((a, b) => (b.plan.total < a.plan.total ? b : a));
    if (!ok.some((r) => r.i === calcS.sel)) calcS.sel = best.i;
    const sel = ok.find((r) => r.i === calcS.sel);
    fill(box, h('div', { class: 'res' }, ok.map((r) => h('button', { type: 'button', class: 'rcard' + (r.i === calcS.sel ? ' on' : ''), onclick: () => { calcS.sel = r.i; renderCalcResults(); } },
      h('span', { class: 'rb' }, r.o.bank || `Banka ${r.i + 1}`, r === best && ok.length > 1 ? h('em', {}, 'En ucuz') : null),
      h('b', {}, money0.format(r.plan.payment), h('small', {}, ' /ay')),
      h('small', {}, `Toplam ${money0.format(r.plan.total)}`), h('small', {}, `Faiz+vergi ${money0.format(r.plan.cost)}`)))),
      ok.length > 1 ? h('p', { class: 'foot' }, `En ucuz teklif, en pahalıya göre ${money0.format(Math.max(...ok.map((r) => r.plan.total)) - best.plan.total)} daha az ödetir.`) : null,
      h('h2', { class: 'gh' }, `Ödeme planı · ${sel.o.bank || 'Banka ' + (sel.i + 1)}`), planTable(sel.plan, 0),
      h('div', { class: 'group', style: { 'margin-top': '18px' } }, h('button', { type: 'button', class: 'cell link center strong-l', onclick: () => {
        const name = `${sel.o.bank ? sel.o.bank + ' ' : ''}${lt(calcS.type).name} kredisi`;
        const v = calc.validateLoan({ ...sel.loan, id: null, name });
        data.loans = calc.add(data.loans, v.value); commit(); openLoan(v.value.id); toast('Kredi takibe eklendi');
      } }, 'Bu krediyi çektim, takibe ekle')));
  }

  // ---- HARCAMALAR ----
  // ---- BÜTÇE: aylık rapor + gelirler ----
  const incCat = (id) => calc.INC_CATS.find((c) => c.id === id) || calc.INC_CATS[calc.INC_CATS.length - 1];
  function renderBudget(m) {
    const r = calc.monthReport(data, m, rate(), thisMonth());
    fill($('rep'), h('p', { class: 'cap' }, `${charts.monthLong(m)} · net`), h('p', { class: 'big amtx' }, neg(r.net)),
      h('p', { class: 'delta' }, r.saving === null ? 'Gelir girilmedi' : r.saving >= 0 ? `Tasarruf oranı %${Math.round(r.saving * 100)}` : r.saving < -1 ? 'Gider gelirin iki katından fazla' : `Gelirden %${Math.round(-r.saving * 100)} fazla harcandı`),
      h('div', { class: 'pair' }, h('div', {}, h('span', { class: 'cap' }, 'Gelir'), h('b', { class: 'amtx' }, money0.format(r.income))),
        h('div', {}, h('span', { class: 'cap' }, 'Gider'), h('b', { class: 'amtx' }, money0.format(r.spend)))));
    $('rep').classList.toggle('minus', r.net < 0);
    const dadTotal = calc.monthExpenses(data.expenses, m, rate(), true).total;
    const line = (label, v, sub) => h('div', { class: 'cell ms' }, h('span', { class: 'tx-main' }, label, sub ? h('small', {}, sub) : null), h('b', { class: 'amtx' }, money0.format(v)));
    fill($('rep-out'), r.spend ? h('div', { class: 'group rep-lines' },
      line('Harcamalar', r.expenses, r.cats.length ? r.cats.slice(0, 3).map((x) => calc.EXP_CATS.find((c) => c.id === x.cat).name).join(', ') : null),
      r.fixed ? line('Sabit ödemeler', r.fixed, `${data.payments.length} ödeme`) : null,
      r.loanTotal ? line('Kredi taksitleri', r.loanTotal, r.loans.map((x) => x.name).join(', ')) : null,
      dadTotal ? h('button', { class: 'cell ms muted', onclick: () => { state.expWho = 'dad'; renderExps(); $('exp-who').scrollIntoView({ block: 'center' }); } },
        h('span', { class: 'tx-main' }, 'Babamın kartı', h('small', {}, 'Bilgi için; gidere eklenmez')), h('b', { class: 'amtx' }, money0.format(dadTotal))) : null) : null);
    const mk = thisMonth();
    fill($('incs'), data.incomes.length ? h('div', { class: 'group' }, [...data.incomes].sort((a, b) => a.day - b.day).map((p) => {
      const got = calc.isPaid(p, m);
      return h('div', { class: 'swipe' + (got ? ' paid inc' : ' inc'), 'data-id': p.id },
        h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
        h('div', { class: 'front' },
          h('button', { class: 'pmain' }, h('span', { class: 'ico', style: { background: got ? 'var(--green)' : '#5e5ce6' } }, String(p.day)),
            h('span', { class: 'tx-main' }, h('b', {}, p.name), h('small', {}, got ? 'Alındı' : m === mk ? `Her ayın ${p.day}. günü` : 'Alınmadı')),
            h('span', { class: 'amt pos amtx' }, '+' + fmtC(p.amount, p.cur))),
          h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked: got, 'aria-label': `${p.name} alındı` }), h('i'))));
    })) : null);
    const xs = data.extras.filter((e) => e.date.slice(0, 7) === m).sort((a, b) => (a.date < b.date ? 1 : -1));
    fill($('xincs'), xs.length ? h('div', { class: 'group' + (data.incomes.length ? ' gap' : '') }, xs.map((e) => h('div', { class: 'swipe', 'data-id': e.id },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('button', { class: 'front' }, h('span', { class: 'ico', style: { background: incCat(e.cat).color } }, svgIcon('income')),
        h('span', { class: 'tx-main' }, h('b', {}, e.note || incCat(e.cat).name), h('small', {}, `${incCat(e.cat).name} · ${dateLabel(e.date)}`)),
        h('span', { class: 'amt pos amtx' }, '+' + fmtC(e.amount, e.cur)))))) : null);
  }
  /** Bu ay için "bugün ne kadar harcayabilirim" ve ay sonu tahmini. */
  function renderForecast(m) {
    if (m !== thisMonth() || (!data.incomes.length && !data.extras.length)) return fill($('fc'), null);
    const f = calc.forecast(data, today(), rate());
    fill($('fc'), h('div', { class: 'group pad fc' },
      h('span', { class: 'cap' }, 'Bugün harcayabileceğin'),
      h('p', { class: 'big amtx ' + (f.safeDaily > 0 ? '' : 'neg') }, money0.format(f.safeDaily), h('small', {}, ' / gün')),
      h('p', { class: 'fc-sub' }, f.free > 0
        ? `Ay sonuna ${f.daysLeft} gün, ${money0.format(f.free)} serbest para kaldı (gelir − sabit ödemeler − taksitler − harcamalar).`
        : `Bu ay planlanan giderler geliri ${money0.format(-f.free)} aşıyor.`),
      h('div', { class: 'fc-row' },
        h('span', {}, h('small', {}, 'Günlük ortalama'), h('b', { class: 'amtx' }, money0.format(f.dailyAvg))),
        h('span', {}, h('small', {}, 'Ay sonu harcama'), h('b', { class: 'amtx' }, money0.format(f.projectedSpend))),
        h('span', {}, h('small', {}, 'Ay sonu net'), h('b', { class: 'amtx ' + (f.projectedNet >= 0 ? 'pos' : 'neg') }, (f.projectedNet < 0 ? '−' : '') + money0.format(Math.abs(f.projectedNet)))))));
  }
  /** Kategori limitleri: harcanan / limit çubukları; limit hücresi düzenlenebilir. */
  function renderLimits(m) {
    const lim = data.settings.limits || {}, ex = calc.monthExpenses(data.expenses, m, rate());
    const spent = new Map(ex.cats.map((c) => [c.cat, c.total]));
    const cats = calc.EXP_CATS.filter((c) => lim[c.id] || spent.get(c.id) || c.id === state.limAdd);
    const extra = calc.EXP_CATS.filter((c) => !cats.includes(c));
    const row = (c) => {
      const l = lim[c.id] || 0, sp = spent.get(c.id) || 0, ratio = l ? sp / l : 0, lv = !l ? '' : ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok';
      const inp = h('input', { inputmode: 'decimal', placeholder: 'Limit yok', value: l ? input(l) : '', autocomplete: 'off', 'aria-label': `${c.name} aylık limit` });
      inp.addEventListener('change', () => {
        const v = calc.parseAmount(inp.value), next = { ...(data.settings.limits || {}) };
        if (v > 0) next[c.id] = v; else delete next[c.id];
        data.settings.limits = Object.keys(next).length ? next : undefined; commit();
      });
      return h('div', { class: 'cell lim ' + lv },
        h('span', { class: 'lim-top' }, dot(c.color), h('b', {}, c.name), h('span', { class: 'lim-v amtx' }, money0.format(sp), l ? ` / ` : '', l ? '' : null), inp),
        l ? h('span', { class: 'meter' }, h('i', { style: { width: Math.min(ratio, 1) * 100 + '%', background: lv === 'over' ? 'var(--red)' : lv === 'warn' ? 'var(--orange)' : 'var(--green)' } })) : null,
        l ? h('small', {}, ratio > 1 ? `${money0.format(sp - l)} aşıldı` : `${money0.format(l - sp)} kaldı · %${Math.round(ratio * 100)}`) : null);
    };
    const add = h('select', { 'aria-label': 'Limit eklenecek kategori' }, h('option', { value: '' }, '＋ Kategoriye limit koy'), extra.map((c) => h('option', { value: c.id }, c.name)));
    add.addEventListener('change', () => {
      if (!add.value) return;
      state.limAdd = add.value; renderLimits(m);
      const i = $('limits').querySelector(`[aria-label="${calc.EXP_CATS.find((c) => c.id === state.limAdd).name} aylık limit"]`);
      if (i) i.focus();
    });
    fill($('limits'), h('h3', { class: 'day' }, h('span', {}, 'Kategori limitleri'), h('span', {}, '')),
      h('div', { class: 'group' }, cats.map(row), extra.length ? h('div', { class: 'cell lim-add' }, add) : null));
  }
  const delInc = (id) => { const p = data.incomes.find((x) => x.id === id); if (p) change(`"${p.name}" silindi`, () => { data.incomes = calc.remove(data.incomes, id); }); };
  const delXinc = (id) => { if (data.extras.some((x) => x.id === id)) change('Gelir silindi', () => { data.extras = calc.remove(data.extras, id); }); };
  swipeList($('incs'), delInc, (id) => { const p = data.incomes.find((x) => x.id === id); if (p) openSheet('inc', p); });
  swipeList($('xincs'), delXinc, (id) => { const e = data.extras.find((x) => x.id === id); if (e) openSheet('xinc', e); });
  $('incs').addEventListener('change', (e) => {
    const row = e.target.closest('.swipe'); if (!row) return;
    markPaid('incomes', row.dataset.id, expMonth(), true);
  });
  $('add-inc').addEventListener('click', () => { state.cur = 'TRY'; openSheet('inc', null); });
  $('add-xinc').addEventListener('click', () => { state.cur = 'TRY'; openSheet('xinc', null); });
  /** Dosyayı paylaşım menüsüyle verir; desteklenmiyorsa indirir. */
  async function shareFile(file, title) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); } catch (err) { if (err.name !== 'AbortError') toast('Paylaşılamadı: ' + err.message); }
      return;
    }
    const url = URL.createObjectURL(file), a = h('a', { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Rapor indirildi');
  }
  $('rep-share').addEventListener('click', () => {
    const m = expMonth(), r = calc.monthReport(data, m, rate(), thisMonth());
    const labels = Object.fromEntries(calc.EXP_CATS.map((c) => [c.id, c.name]));
    shareFile(new File([calc.reportCSV(r, labels)], `finans-rapor-${m}.csv`, { type: 'text/csv' }), `Finans raporu ${charts.monthLong(m)}`);
  });
  $('rep-pdf').addEventListener('click', () => {
    const m = expMonth(), title = `Finans ekstresi · ${charts.monthLong(m)}`;
    const sub = `Oluşturma: ${dateLabel(today())}` + (rate() ? ` · 1 $ = ${rate2(rate())} ₺` : '') + ' · Toplamlar ₺';
    const bytes = FT.pdf.make(FT.pdf.statement(data, m, rate(), thisMonth()), title, sub);
    shareFile(new File([bytes], `finans-ekstre-${m}.pdf`, { type: 'application/pdf' }), title);
  });

  function renderYear() {
    const y = state.year || Number(today().slice(0, 4)), r = calc.yearReport(data, y, rate(), today());
    const nav = (label, step, on) => h('button', { type: 'button', 'aria-label': step < 0 ? 'Önceki yıl' : 'Sonraki yıl', disabled: !on, onclick: () => { state.year = y + step; renderExps(); } }, label);
    const stat = (label, v, cls) => h('div', {}, h('span', { class: 'cap' }, label), h('b', { class: 'amtx ' + (cls || '') }, v));
    const line = (label, sub, v, cls) => h('div', { class: 'cell ms' }, h('span', { class: 'tx-main' }, label, sub ? h('small', { class: 'amtx' }, sub) : null), h('b', { class: 'amtx ' + (cls || '') }, v));
    const sign = (n) => (n < 0 ? '−' : '+') + money0.format(Math.abs(n));
    fill($('year'), h('div', { class: 'month ynav' }, nav('‹', -1, y > r.firstYear), h('span', { class: 'lbl' }, String(y)), nav('›', 1, y < Number(today().slice(0, 4)))),
      r.months.length ? [h('div', { class: 'group pad ystat' }, stat('Gelir', money0.format(r.income)), stat('Gider', money0.format(r.spend)), stat('Net', sign(r.net), r.net < 0 ? 'neg' : 'pos')),
        h('div', { class: 'group gap' }, r.top ? line('En pahalı ay', charts.monthLong(r.top.month), money0.format(r.top.spend)) : null,
          r.cats.slice(0, 3).map((c, i) => line(expCat(c.cat).name, `${i + 1}. en çok harcanan`, money0.format(c.total)))),
        h('div', { class: 'group gap' }, [...r.months].reverse().map((x) => line(charts.monthLong(x.month), `Gelir ${money0.format(x.income)} · gider ${money0.format(x.spend)}`, sign(x.net), x.net < 0 ? 'neg' : 'pos')))]
      : h('div', { class: 'empty' }, 'Bu yıl için kayıt yok.'));
  }

  function renderExps() { return inView(renderExpsInner)(); }
  function renderExpsInner() {
    const m = expMonth(), r = rate();
    renderYear(); renderBudget(m); renderForecast(m); renderLimits(m); renderCardPays();
    const dad = state.expWho === 'dad';
    const per = state.expPeriod || 'month', anchor = expDate(), rg = calc.periodRange(per, anchor), prg = calc.periodRange(per, calc.shiftPeriod(per, anchor, -1));
    setSeg($('exp-per'), per);
    setSeg($('exp-who'), dad ? 'dad' : 'me');
    $('limits').hidden = $('imp-wrap').hidden = dad; // limitler ve ekstre yükleme yalnızca kendi harcamalarım için
    const ex = calc.periodExpenses(data.expenses, rg.from, rg.to, r, dad), prev = calc.periodExpenses(data.expenses, prg.from, prg.to, r, dad);
    const lbl = per === 'month' ? charts.monthLong(m) : per === 'week' ? `${shortDate(rg.from)} – ${shortDate(rg.to)}` : (anchor === today() ? 'Bugün' : dayShort.format(new Date(anchor + 'T00:00:00')));
    const unit = { day: ['Önceki gün', 'Sonraki gün', 'dünkü harcamaya'], week: ['Önceki hafta', 'Sonraki hafta', 'geçen haftaya'], month: ['Önceki ay', 'Sonraki ay', 'geçen aya'] }[per];
    fill($('exp-month'),
      h('button', { class: 'chev', 'aria-label': unit[0], onclick: () => { state.expDate = calc.shiftPeriod(per, anchor, -1); renderExps(); } }, '‹'),
      h('button', { class: 'lbl', 'aria-label': 'Bugüne dön', onclick: () => { state.expDate = today(); renderExps(); } }, lbl),
      h('button', { class: 'chev', 'aria-label': unit[1], onclick: () => { state.expDate = calc.shiftPeriod(per, anchor, 1); renderExps(); } }, '›'));
    const perWord = { day: 'günün', week: 'haftanın', month: charts.monthLong(m) }[per];
    $('exp-cap').textContent = dad ? `${lbl} · babamın kartı (bütçeye girmez)` : per === 'month' ? `${perWord} harcaması` : `${lbl} harcaması`;
    $('exp-total').textContent = money.format(ex.total);
    const d = calc.round2(ex.total - prev.total);
    $('exp-delta').textContent = prev.total ? `${d > 0 ? '▲' : '▼'} ${money0.format(Math.abs(d))} ${unit[2]} göre` : '';
    $('exp-delta').className = 'delta ' + (d > 0 ? 'neg' : 'pos');
    const cat = (id) => calc.EXP_CATS.find((c) => c.id === id);
    fill($('exp-legend'), ex.cats.map((x) => h('li', {}, dot(cat(x.cat).color), cat(x.cat).name, h('span', { class: 'v' }, money0.format(x.total)), h('span', { class: 'p' }, '%' + Math.round(x.share * 100)))));
    $('exp-legend').hidden = !ex.cats.length;
    if (state.tab === 'pays') charts.drawPie($('exp-pie'), ex.cats.map((x) => ({ value: x.total, color: cat(x.cat).color })), data.settings.hide ? '•••' : money0.format(ex.total), 'Bu dönemde harcama yok');
    const list = data.expenses.filter((e) => e.date >= rg.from && e.date <= rg.to && !!e.dad === dad).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const byDay = []; for (const e of list.slice(0, 300)) { const g = byDay[byDay.length - 1]; if (g && g.date === e.date) g.items.push(e); else byDay.push({ date: e.date, items: [e] }); }
    fill($('exps'), byDay.map((g) => [h('h3', { class: 'day' }, h('span', {}, dateLabel(g.date)), h('span', {}, money0.format(g.items.reduce((a, e) => a + calc.toTry(e.amount, e.cur, r), 0)))),
      h('div', { class: 'group' }, g.items.map((e) => expRow(e)))]));
    $('exps').previousElementSibling.hidden = !list.length;
    setSeg($('imp-cur'), state.impCur || 'USD');
    const keepSel = $('imp-card').value;
    fill($('imp-card'), h('option', { value: '' }, 'Seçilmedi'), data.cards.map((c) => h('option', { value: c.id }, c.name)), h('option', { value: '__dad' }, 'Babamın kartı'));
    $('imp-card').value = keepSel === '__dad' || data.cards.some((c) => c.id === keepSel) ? keepSel : '';
    $('imp-cur-row').hidden = !!$('imp-card').value && $('imp-card').value !== '__dad';
  }
  const expCat = (id) => calc.EXP_CATS.find((c) => c.id === id) || calc.EXP_CATS[calc.EXP_CATS.length - 1];
  const EXP_ICON = { market: 'cash', food: 'other', transport: 'vehicle', bills: 'loan', subs: 'card', shopping: 'other', health: 'other', fun: 'other', travel: 'other' };
  /** Harcama satırı: dokun → düzenle; 🗑 ya da sola kaydır → sil (geri alınabilir). */
  function expRow(e, withDate) {
    const c = expCat(e.cat), sub = [e.note ? c.name : null, withDate ? dateLabel(e.date) : null, e.dad ? 'babamın kartı' : null, e.src === 'import' ? 'ekstre' : null].filter(Boolean).join(' · ');
    return h('div', { class: 'swipe exp', 'data-id': e.id },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('div', { class: 'front' },
        h('button', { class: 'pmain', 'aria-label': `${e.note || c.name}, ${fmtC(e.amount, e.cur)}. Düzenlemek için dokunun.` },
          h('span', { class: 'ico', style: { background: c.color } }, svgIcon(EXP_ICON[e.cat] || 'other')),
          h('span', { class: 'tx-main' }, h('b', {}, e.note || c.name), h('small', {}, sub)),
          h('span', { class: 'amt amtx' }, fmtC(e.amount, e.cur))),
        h('button', { type: 'button', class: 'xdel', 'data-act': 'del-exp', 'aria-label': 'Harcamayı sil' }, svgIcon('trash'))));
  }
  /** Kartlar: son kart ödemeleri (bankadan karta); 🗑 ile geri alınır. */
  function renderCardPays() {
    const list = [...data.cardPays].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0))).slice(0, 5);
    const nm = (arr, id) => (arr.find((x) => x.id === id) || { name: 'Silinmiş' }).name;
    const cur = (id) => (data.cards.find((x) => x.id === id) || { cur: 'TRY' }).cur;
    fill($('cpays'), list.length ? [h('h2', { class: 'gh' }, 'Son kart ödemeleri'), h('div', { class: 'group' }, list.map((p) => h('div', { class: 'cell ms cp', 'data-id': p.id },
      h('span', { class: 'mico sm', style: { background: 'var(--accent)' } }, svgIcon('card')),
      h('span', { class: 'tx-main' }, nm(data.cards, p.card), h('small', {}, `${nm(data.items, p.bank)} hesabından · ${dateLabel(p.date)}`)),
      h('b', { class: 'amtx' }, fmtC0(p.amount, cur(p.card))),
      h('button', { type: 'button', class: 'xdel', 'data-act': 'del-cpay', 'aria-label': 'Ödemeyi sil' }, svgIcon('trash')))))] : null);
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act="del-cpay"]'); if (!b) return;
    const id = b.closest('.cp').dataset.id;
    if (data.cardPays.some((x) => x.id === id)) change('Kart ödemesi silindi', () => { data.cardPays = calc.remove(data.cardPays, id); });
  });
  /** Özet: son 3 harcama (hızlı eklenenleri hemen düzeltip silebilmek için). */
  function renderRecent() {
    const last = data.expenses.map((e, i) => [e, i]).sort((a, b) => (a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : b[1] - a[1])).slice(0, 3).map((x) => x[0]);
    fill($('recent'), last.length ? [h('h3', { class: 'day' }, h('span', {}, 'Son harcamalar'), h('button', { class: 'link-s', onclick: () => showTab('pays') }, 'Tümü ›')),
      h('div', { class: 'group' }, last.map((e) => expRow(e, true)))] : null);
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act="del-exp"]'); if (!b) return;
    delExp(b.closest('.swipe').dataset.id);
  });
  const delExp = (id) => { if (data.expenses.some((x) => x.id === id)) change('Harcama silindi', () => { data.expenses = calc.remove(data.expenses, id); }); };
  const editExp = (id) => { const e = data.expenses.find((x) => x.id === id); if (e) openSheet('exp', e); };
  swipeList($('exps'), delExp, editExp);
  swipeList($('recent'), delExp, editExp);
  $('imp-cur').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.impCur = b.dataset.v; setSeg($('imp-cur'), b.dataset.v); } });
  $('exp-who').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.expWho = b.dataset.v; renderExps(); } });
  $('imp-card').addEventListener('change', () => { $('imp-cur-row').hidden = !!$('imp-card').value && $('imp-card').value !== '__dad'; });
  $('imp-btn').addEventListener('click', () => $('imp-file').click());
  $('imp-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 5e6) return toast('Dosya çok büyük (en çok 5 MB)');
    if (/\.(pdf|xlsx?)$/i.test(f.name)) return toast('Şimdilik yalnızca CSV okunuyor. Bankadan "CSV" olarak indirin.');
    let r;
    const ic = data.cards.find((c) => c.id === $('imp-card').value);
    try { r = calc.parseStatement(await f.text(), ic ? ic.cur : state.impCur || 'USD'); } catch (err) { return toast('Okunamadı: ' + err.message); }
    if (ic) r.expenses.forEach((x) => { x.card = ic.id; });
    if ($('imp-card').value === '__dad') r.expenses.forEach((x) => { x.dad = true; });
    const res = calc.mergeExpenses(data.expenses, r.expenses);
    if (r.expenses.length) state.expDate = r.expenses.map((x) => x.date).sort().pop();
    change(`${res.added} harcama eklendi` + (res.dup ? `, ${res.dup} zaten vardı` : '') + (r.skipped ? `, ${r.skipped} ödeme/iade atlandı` : ''), () => { data.expenses = res.list; });
  });

  // ---- SABİT ÖDEMELER ----
  function renderPays() {
    const m = thisMonth(), sm = calc.paidSummary(data.payments, m);
    $('p-total').textContent = fmt(sm.total);
    $('p-month').textContent = charts.monthLong(m).split(' ')[0] + ' ödenen';
    $('p-paid').textContent = fmt(sm.paid);
    $('p-left').textContent = fmt(sm.left);
    const ss = calc.subsSummary(data.payments, today());
    fill($('subs'), ss.count ? h('div', { class: 'group pad subsum' }, h('span', { class: 'cap' }, `${ss.count} abonelik`),
      h('p', {}, h('b', { class: 'amtx' }, money0.format(ss.monthly)), ' / ay · ', h('b', { class: 'amtx' }, money0.format(ss.yearly)), ' / yıl'),
      h('small', {}, 'Kullanmadıklarını iptal etmeyi düşünün. Ödemeye dokunup "Deneme bitişi" girerseniz bitmeden 3 gün önce uyarılırsınız.')) : null);
    const nx = calc.upcoming(data.payments, today()).find((u) => !calc.isPaid(u.payment, m));
    fill($('p-next'), nx ? h('div', { class: 'group next' }, h('div', { class: 'cell notice' },
      h('span', { class: 'ic', style: { background: nx.overdue ? 'var(--red)' : 'var(--accent)' } }, '›'),
      h('span', {}, `Sıradaki: ${nx.payment.name} · ${fmt(nx.payment.amount)}`, h('small', {}, `${dateLabel(nx.date)} · ${inDays(nx.days)}`)))) : null);
    if (!data.payments.length) {
      return fill($('pays'), h('div', { class: 'empty' }, h('b', {}, 'Sabit ödeme yok'), 'Kira, kredi taksiti, fatura, abonelik gibi her ay tekrar eden ödemeleri + ile ekleyin.'));
    }
    const rows = [...data.payments].sort((a, b) => a.day - b.day || a.name.localeCompare(b.name, 'tr'));
    fill($('pays'), h('h3', { class: 'day' }, h('span', {}, 'Ayın gününe göre'), h('span', {}, `${data.payments.length} ödeme`)),
      h('div', { class: 'group' }, rows.map((p) => {
        const paid = calc.isPaid(p, m), dd = calc.dueDate(p, m), days = calc.daysBetween(today(), dd);
        return h('div', { class: 'swipe' + (paid ? ' paid' : ''), 'data-id': p.id },
          h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
          h('div', { class: 'front' },
            h('button', { class: 'pmain', 'aria-label': `${p.name}, her ayın ${p.day}. günü, ${fmt(p.amount)}. Düzenlemek için dokunun.` },
              ico(paid ? 'var(--green)' : days < 0 ? 'var(--red)' : 'var(--accent)', String(p.day)),
              h('span', { class: 'tx-main' }, h('b', {}, p.name, p.sub ? h('em', { class: 'tag' }, 'abonelik') : null), h('small', {}, paid ? 'Bu ay ödendi' : inDays(days))),
              h('span', { class: 'amt' }, fmt(p.amount))),
            h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked: paid, 'aria-label': `${p.name} bu ay ödendi` }), h('i'))));
      })));
  }
  $('pays').addEventListener('change', (e) => {
    const row = e.target.closest('.swipe'); if (!row) return;
    markPaid('payments', row.dataset.id, thisMonth(), false);
  });
  /** Ödendi/alındı anahtarı: işaretler ve kayıtta kaynak seçiliyse bakiyeyi/kart borcunu günceller. */
  function markPaid(key, id, month, inc) {
    const rec = data[key].find((p) => p.id === id); if (!rec) return;
    const on = !calc.isPaid(rec, month), had = data.flows.some((f) => f.id === `${id}:${month}`);
    const apply = () => {
      data[key] = calc.replace(data[key], id, calc.togglePaid(rec, month));
      data.flows = calc.setFlow(data.flows, rec, month, on, today(), Date.now(), inc);
    };
    if (!(on ? rec.from : had)) { apply(); return commit(); }
    const src = on && (data.items.find((x) => x.id === rec.from.id) || data.cards.find((x) => x.id === rec.from.id));
    const amt = fmtC(rec.amount, rec.cur || 'TRY');
    change(!on ? 'İşaret kaldırıldı, bakiye geri alındı' : !src ? 'Kaynak silinmiş; bakiye değişmedi' : src.cur !== (rec.cur || 'TRY') && !rate() ? 'Kur girilince bakiyeye yansır (Piyasa)'
      : `${src.name}: ${inc ? '+' : rec.from.k === 'card' ? 'borç +' : '−'}${amt}`, apply);
  }

  // ---- sola kaydırarak silme (her liste için ayrı durum) ----
  function swipeList(list, onDelete, onTap) {
    const OPEN = 88;
    let drag = null, open = null, justDragged = false;
    const setX = (row, x) => { row.classList.toggle('reveal', !!x); row.querySelector('.front').style.transform = x ? `translateX(${x}px)` : ''; };
    const closeOpen = () => { if (open) { setX(open, 0); open = null; } };
    list.addEventListener('pointerdown', (e) => {
      const front = e.target.closest('.front'); if (!front || e.target.closest('.switch') || e.target.closest('[data-act]')) return;
      const row = front.parentElement;
      if (open && open !== row) closeOpen();
      drag = { row, x0: e.clientX, y0: e.clientY, base: open === row ? -OPEN : 0, x: 0, active: false, id: e.pointerId };
    });
    list.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.active) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        if (Math.abs(dx) < 8) return;
        drag.active = true; drag.row.classList.add('dragging');
        try { drag.row.setPointerCapture(e.pointerId); } catch (err) { /* desteklenmiyorsa yok say */ }
      }
      drag.x = Math.min(0, Math.max(-drag.row.clientWidth, drag.base + dx));
      setX(drag.row, drag.x);
    });
    function endDrag() {
      if (!drag) return;
      const { row, x, active } = drag; drag = null;
      if (!active) return;
      row.classList.remove('dragging'); justDragged = true; setTimeout(() => { justDragged = false; }, 50);
      if (x < -row.clientWidth * 0.55) { setX(row, -row.clientWidth); open = null; setTimeout(() => onDelete(row.dataset.id), 180); }
      else if (x < -OPEN / 2) { setX(row, -OPEN); open = row; }
      else { setX(row, 0); if (open === row) open = null; }
    }
    list.addEventListener('pointerup', endDrag);
    list.addEventListener('pointercancel', endDrag);
    list.addEventListener('click', (e) => {
      if (justDragged || e.target.closest('.switch') || e.target.closest('[data-act]')) return;
      const row = e.target.closest('.swipe'); if (!row) return;
      if (e.target.closest('.del')) { open = null; return onDelete(row.dataset.id); }
      if (open === row) return closeOpen();
      closeOpen(); onTap(row.dataset.id);
    });
  }
  const delItem = (id) => { const it = data.items.find((x) => x.id === id); if (it) change(`"${it.name}" silindi`, () => { data.items = calc.remove(data.items, id); }); };
  const delPay = (id) => { const p = data.payments.find((x) => x.id === id); if (p) change(`"${p.name}" silindi`, () => { data.payments = calc.remove(data.payments, id); }); };
  swipeList($('items'), delItem, (id) => { const it = data.items.find((x) => x.id === id); if (it) openSheet(it.kind, it); });
  swipeList($('pays'), delPay, (id) => { const p = data.payments.find((x) => x.id === id); if (p) openSheet('pay', p); });
  const delCard = (id) => { const c = data.cards.find((x) => x.id === id); if (c) change(`"${c.name}" silindi`, () => { data.cards = calc.remove(data.cards, id); }); };
  swipeList($('cards'), delCard, (id) => { const c = data.cards.find((x) => x.id === id); if (c) openSheet('card', c); });

  $('items').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="sold"]'); if (!b) return;
    const it = data.items.find((x) => x.id === b.closest('.swipe').dataset.id); if (!it) return;
    state.sold = it.id; openSheet('sold', { cur: it.cur });
  });

  // iPhone klavyesi kapanınca pencereyi bazen kaymış bırakır; sayfa kendisi kaymadığı için başa alınır
  document.addEventListener('focusout', () => setTimeout(() => {
    if (!document.activeElement || !/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) window.scrollTo(0, 0);
  }, 50));

  // ---- EKLE / DÜZENLE PANELİ ----
  const sheet = $('sheet'), F = sheet.elements; // form.name formun adıdır, alanlar elements'ten alınır
  let lastFocus = null;
  function showDialog(el) {
    lastFocus = document.activeElement;
    $('scrim').hidden = false; el.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function hideDialogs() {
    $('scrim').hidden = true; sheet.hidden = true; $('chooser').hidden = true;
    document.body.style.overflow = '';
    if (document.activeElement) document.activeElement.blur();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('scrim').addEventListener('click', hideDialogs);
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', hideDialogs));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('scrim').hidden) hideDialogs(); });

  const TITLES = { asset: ['Yeni varlık', 'Varlığı güncelle'], debt: ['Yeni borç', 'Borcu güncelle'], card: ['Yeni kart', 'Kartı güncelle'], pay: ['Yeni sabit ödeme', 'Sabit ödeme'], cpay: ['Karta ödeme', 'Karta ödeme'], exp: ['Yeni harcama', 'Harcama'], goal: ['Yeni hedef', 'Hedef'], inc: ['Yeni düzenli gelir', 'Düzenli gelir'], xinc: ['Yeni ek gelir', 'Ek gelir'], sold: ['Satıldı / yattı', 'Satıldı / yattı'] };
  const GOAL_TYPES = [{ id: 'net', name: 'Net servet', color: '#5e5ce6' }, { id: 'item', name: 'Bir varlık', color: '#34c759' }, { id: 'debt', name: 'Borçsuz kalmak', color: '#ff9500' }];
  const chip = (id, name, color, on, fn, icon) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), onclick: fn },
    icon ? h('span', { class: 'cico', style: { color } }, svgIcon(icon)) : dot(color), name);
  const isItem = () => state.kind === 'asset' || state.kind === 'debt';
  const qtyMode = () => isItem() && !!calc.typeInfo(state.type).qty;
  const show = (sel, on) => sheet.querySelectorAll(sel).forEach((el) => { el.hidden = !on; });
  /** Panelin görünür alanlarını kind/tür/para birimine göre ayarlar. */
  function layoutSheet() {
    const k = state.kind, inc = k === 'inc', xinc = k === 'xinc', pay = k === 'pay' || inc, card = k === 'card', exp = k === 'exp' || xinc, goal = k === 'goal', cpay = k === 'cpay', sold = k === 'sold';
    $('sheet-title').textContent = TITLES[k][state.editing ? 1 : 0];
    $('s-kind').hidden = true; // seçim ＋ ekranında yapılır
    $('s-types').hidden = !(isItem() || exp || goal);
    if (isItem()) {
      const types = calc.typesOf(k);
      if (!types.some((t) => t.id === state.type)) state.type = types[0].id;
      fill($('s-types'), types.map((t) => chip(t.id, t.name, t.color, t.id === state.type, () => { state.type = t.id; layoutSheet(); }, t.id)));
    } else if (xinc) {
      fill($('s-types'), calc.INC_CATS.map((c) => chip(c.id, c.name, c.color, c.id === state.icat, () => { state.icat = c.id; layoutSheet(); })));
    } else if (exp) {
      fill($('s-types'), calc.EXP_CATS.map((c) => chip(c.id, c.name, c.color, c.id === state.cat, () => { state.cat = c.id; layoutSheet(); })));
    } else if (goal) {
      fill($('s-types'), GOAL_TYPES.map((g) => chip(g.id, g.name, g.color, g.id === state.gtype, () => { state.gtype = g.id; layoutSheet(); })));
    }
    if ((pay && !inc) || goal) state.cur = 'TRY';
    const noAmt = goal && state.gtype === 'debt';
    sheet.querySelector('.amount').hidden = noAmt; $('s-cap').hidden = noAmt;
    show('[data-for="named"]', !exp && !cpay && !sold);
    show('[data-for="note"]', !sold);
    show('[data-for="wait"]', k === 'asset');
    if (k === 'asset' && !state.editing && !state.waitTouched) F.wait.checked = calc.waitsByDefault(state.type);
    show('[data-for="expsrc"]', k === 'exp' || cpay || pay || xinc || sold);
    $('src-lbl').textContent = cpay ? 'Ödeyen hesap' : inc || xinc || sold ? 'Yatacağı hesap' : 'Ödeme kaynağı';
    show('[data-for="sub"]', k === 'pay');
    show('[data-for="link"]', qtyMode() && state.cur === 'TRY');
    show('[data-for="trial"]', k === 'pay' && F.sub.checked);
    show('[data-for="goal"]', goal);
    show('[data-for="goalitem"]', goal && state.gtype === 'item');
    $('s-cur').hidden = (pay && !inc) || goal || cpay;
    setSeg($('s-cur'), state.cur);
    $('s-sym').textContent = state.cur === 'USD' ? '$' : '₺';
    $('s-cap').textContent = sold ? 'Eline geçen tutar' : cpay ? 'Ödenecek tutar' : card ? 'Güncel borç' : xinc ? 'Gelir tutarı' : pay ? 'Aylık tutar' : exp ? 'Harcama tutarı' : goal ? 'Hedef tutar' : k === 'debt' ? 'Kalan borç' : 'Güncel değer';
    show('[data-for="qty"]', qtyMode());
    show('[data-for="item"]', !pay && !goal && !sold);
    show('[data-for="pay"]', pay);
    show('[data-for="card"]', card);
    $('rate-lbl').textContent = state.cur === 'USD' ? 'Yıllık faiz (APR %)' : 'Aylık faiz (%)';
    F.crate.placeholder = state.cur === 'USD' ? 'Örn. 24,99' : 'Örn. 4,25';
    sheet.querySelector('[data-for="qty"] + [data-for="qty"] span').textContent = `Birim fiyat (${state.cur === 'USD' ? '$' : '₺'})`;
    F.name.placeholder = inc ? 'Örn. Burs' : goal ? 'Örn. Ev peşinatı' : pay ? 'Örn. Kira' : card ? 'Örn. Chase Freedom' : k === 'debt' ? 'Örn. Konut kredisi' : { gold: 'Örn. Gram altın', fx: 'Örn. Dolar', stock: 'Örn. Endeks fonu', crypto: 'Örn. Bitcoin', estate: 'Örn. Ev', vehicle: 'Örn. Araba', receivable: "Örn. Ahmet'in borcu" }[state.type] || 'Örn. Vadesiz hesap';
    $('s-hint').textContent = sold ? 'Tutar seçtiğiniz hesaba eklenir, kalem listeden kalkar. "Geri al" ile dönebilirsiniz.' : qtyMode() ? 'Miktar ve birim fiyat girerseniz değer otomatik hesaplanır. "Fiyat kaynağı" seçerseniz Piyasa\'da "Fiyatları güncelle"ye her bastığınızda değer güncel fiyatla yenilenir.'
      : cpay ? 'Tutar karttan düşer, seçtiğiniz hesaptan çıkar. Kart borcunun tamamını ödediyseniz "bu ay ödendi" kendiliğinden işaretlenir.'
      : exp ? 'Ödeme kaynağını seçin: nakit/banka seçilirse bakiyesi, kredi kartı seçilirse borcu otomatik güncellenir.'
      : inc ? 'Her ay gelen gelir (burs, maaş). Bütçe sayfasında "alındı" işaretleyince tutar seçtiğiniz hesaba eklenir.'
      : xinc ? 'Tek seferlik gelir; hesap seçerseniz tutar bakiyesine eklenir. Not olarak işin adını yazın.'
      : pay ? '"Ödendi" işaretleyince tutar kaynaktan düşer (kredi kartında borca eklenir). 31 gibi günler kısa aylarda son güne kayar.'
      : goal ? { net: 'Net servetiniz bu tutara ulaşınca hedef tamamlanır.', item: 'Seçtiğiniz varlığın değeri bu tutara ulaşınca tamamlanır.', debt: 'Bugünkü toplam borcunuz başlangıç kabul edilir; borçlar 0 olunca tamamlanır.' }[state.gtype] + ' Tarih girerseniz ayda ne kadar gerektiği hesaplanır.'
      : k === 'asset' && state.type === 'receivable' ? 'Size borcu olan kişi veya beklenen para. Beklemedeyken toplama girmez; gelince listedeki "✓ Yattı" düğmesine basın.'
      : card ? 'Toplam limit ile kullanılabilir limiti girerseniz borç otomatik hesaplanır (limit − kullanılabilir). Ya da borcu doğrudan yazın; borç yoksa 0. Hesap kesim günü: ekstrenin kesildiği gün (borç bu gün bildirilir). Açılış tarihi ortalama hesap yaşı için.'
      : k === 'debt' ? 'Kalan borç tutarını girin; net servetten düşülür. Kredi kartları için Kart seçin.' : '';
  }

  function openSheet(kind, rec) {
    if (kind === 'sold') { const it = data.items.find((x) => x.id === state.sold), vi = viewNow().items.find((x) => x.id === state.sold); rec = null; state.cur = it.cur; state.soldValue = calc.lastEntry(vi).value; }
    if (kind === 'cpay') { state.payCard = rec.id; state.cur = rec.cur; rec = null; }
    state.kind = kind; state.editing = rec ? { kind, id: rec.id } : null;
    if (rec && (kind === 'asset' || kind === 'debt')) state.type = rec.type;
    if (rec && rec.cur) state.cur = rec.cur;
    if (kind === 'exp') state.cat = rec ? rec.cat : state.cat || 'market';
    if (kind === 'xinc') state.icat = rec ? rec.cat : state.icat || 'gig';
    if (kind === 'goal') state.gtype = rec ? rec.type : state.gtype || 'net';
    const hasHist = rec && (kind === 'asset' || kind === 'debt' || kind === 'card');
    const vw = hasHist ? viewNow() : null;
    const effRec = hasHist ? ((kind === 'card' ? vw.cards : vw.items).find((x) => x.id === rec.id) || rec) : rec;
    const e = hasHist ? calc.lastEntry(effRec) : null; // etkin (harcamalar dahil) değer gösterilir
    F.amount.value = !rec ? '' : input(e ? e.value : kind === 'goal' ? rec.target : rec.amount);
    F.name.value = rec && rec.name ? rec.name : '';
    F.note.value = rec && rec.note ? rec.note : '';
    fill(F.gitem, data.items.filter((x) => x.kind === 'asset').map((x) => h('option', { value: x.id }, x.name)));
    if (kind === 'goal' && rec && rec.item) F.gitem.value = rec.item;
    F.by.value = kind === 'goal' && rec && rec.by ? rec.by : '';
    if (['exp', 'cpay', 'pay', 'inc', 'xinc', 'sold'].includes(kind)) {
      F.psrc.value = ''; fillSources(F.psrc, kind);
      const want = kind === 'cpay' ? '' : rec ? srcOf(rec) : kind !== 'exp' ? '' : state.preSrc || (state.expWho === 'dad' ? 'dad' : data.settings.lastSrc || '');
      if ([...F.psrc.options].some((o) => o.value === want)) F.psrc.value = want;
      if (kind === 'sold') F.amount.value = input(state.soldValue);
      if (kind === 'cpay') { const vc = viewNow().cards.find((x) => x.id === state.payCard); F.amount.value = vc ? input(Math.max(0, calc.lastEntry(vc).value)) : ''; }
    }
    state.preSrc = null;
    $('s-dup-wrap').hidden = !(rec && kind === 'exp');
    F.keep.checked = kind === 'card' && rec ? rec.keep : state.cur === 'USD';
    F.sub.checked = kind === 'pay' && rec ? !!rec.sub : false;
    state.waitTouched = false; F.wait.checked = rec ? !!rec.wait : calc.waitsByDefault(state.type);
    F.link.value = rec && rec.link ? rec.link : '';
    F.trial.value = kind === 'pay' && rec && rec.trial ? rec.trial : '';
    F.qty.value = e && e.qty ? input(e.qty) : '';
    F.price.value = e && e.qty ? input(e.price) : '';
    F.date.value = (kind === 'exp' || kind === 'xinc') && rec ? rec.date : today();
    F.day.value = (kind === 'pay' || kind === 'inc') && rec ? String(rec.day) : '';
    const cd = kind === 'card' && rec;
    F.limit.value = cd ? input(rec.limit) : '';
    F.crate.value = cd && rec.rate != null ? input(rec.cur === 'USD' ? Math.round(rec.rate * 12 * 100) / 100 : rec.rate) : '';
    F.avail.value = cd ? input(calc.round2(Math.max(0, rec.limit - calc.lastEntry(effRec).value))) : '';
    F.closeDay.value = cd ? String(rec.closeDay) : '';
    F.dueDay.value = cd ? String(rec.dueDay) : '';
    F.opened.value = cd && rec.opened ? rec.opened : '';
    $('s-err').textContent = '';
    $('s-del-wrap').hidden = !rec;
    $('s-del').textContent = { pay: 'Ödemeyi sil', debt: 'Borcu sil', card: 'Kartı sil', asset: 'Varlığı sil', exp: 'Harcamayı sil', goal: 'Hedefi sil', inc: 'Geliri sil', xinc: 'Geliri sil' }[kind];
    const hist = e ? [...rec.history].reverse().slice(0, 12) : [];
    $('s-hist-h').hidden = $('s-hist').hidden = !hist.length;
    $('s-hist-h').textContent = kind === 'card' ? 'Borç geçmişi' : 'Değer geçmişi';
    fill($('s-hist'), hist.map((x) => h('div', { class: 'cell hist' }, h('span', {}, dateLabel(x.date)),
      h('span', { class: 'v' }, fmtC(x.value, rec.cur), kind === 'card' ? h('small', {}, pct(x.value / rec.limit)) : null,
        x.qty ? h('small', {}, `${num.format(x.qty)} × ${fmtC(x.price, rec.cur)}`) : null))));
    layoutSheet(); sizeAmount();
    showDialog(sheet);
    if (!rec) F.amount.focus();
  }
  // Tutar alanı yazılan rakam kadar genişler; böylece para simgesiyle birlikte ortada kalır
  function sizeAmount() { F.amount.style.width = ((F.amount.value || '0').length + 0.6) + 'ch'; }
  F.amount.addEventListener('input', () => { F.qty.value = F.price.value = F.avail.value = ''; sizeAmount(); });
  // Miktar × fiyat → tutar
  const syncQty = () => {
    const q = calc.parseAmount(F.qty.value), p = calc.parseAmount(F.price.value);
    if (q > 0 && p > 0) { F.amount.value = input(calc.round2(q * p)); sizeAmount(); }
  };
  F.qty.addEventListener('input', syncQty);
  // Kart: limit − kullanılabilir limit → borç
  const syncAvail = () => {
    if (!F.avail.value.trim()) return;
    const l = calc.parseAmount(F.limit.value), a = calc.parseAmount(F.avail.value);
    if (l > 0 && a >= 0) { F.amount.value = input(calc.round2(Math.max(0, l - a))); sizeAmount(); }
  };
  F.limit.addEventListener('input', syncAvail);
  F.avail.addEventListener('input', syncAvail);
  F.price.addEventListener('input', syncQty);
  const TILES = [
    ['asset', 'Varlık', 'bank', '#007aff'], ['debt', 'Borç', 'debt-other', '#ff9500'], ['card', 'Kart', 'card', '#5e5ce6'], ['loan', 'Kredi', 'loan', '#ff3b30'],
    ['recv', 'Alacak', 'receivable', '#00c7be'], ['inc', 'Düzenli gelir', 'income', '#34c759'], ['xinc', 'Ek gelir', 'cash', '#00c7be'], ['exp', 'Harcama', 'card', '#ff2d55'], ['pay', 'Sabit ödeme', 'other', '#30b0c7'],
    ['goal', 'Hedef', 'stock', '#bf5af2'],
  ];
  fill($('tiles'), TILES.map(([k, name, icon, color]) => h('button', { type: 'button', class: 'tile', onclick: () => {
    $('chooser').hidden = true;
    if (k === 'loan') { $('scrim').hidden = true; document.body.style.overflow = ''; return openLoan(null); }
    if (k === 'recv') { state.cur = 'TRY'; state.type = 'receivable'; return openSheet('asset', null); }
    state.cur = k === 'card' ? 'USD' : 'TRY'; // önceki düzenlemeden kalan para birimi taşınmasın
    openSheet(k, null);
  } }, h('span', { class: 'mico', style: { background: color } }, svgIcon(icon)), name)));
  $('add').addEventListener('click', () => showDialog($('chooser')));
  $('s-kind').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.kind = b.dataset.v; layoutSheet();
  });
  F.sub.addEventListener('change', layoutSheet);
  F.wait.addEventListener('change', () => { state.waitTouched = true; });
  F.psrc.addEventListener('change', () => {
    const m = /^card:(.+)$/.exec(F.psrc.value), c = m && data.cards.find((x) => x.id === m[1]);
    if (c) { state.cur = c.cur; layoutSheet(); }
  });
  $('s-cur').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.cur = b.dataset.v;
    if (state.kind === 'card' && !state.editing) F.keep.checked = state.cur === 'USD';
    layoutSheet();
  });
  $('s-dup').addEventListener('click', () => {
    const old = state.editing && data.expenses.find((x) => x.id === state.editing.id); if (!old) return;
    const v = calc.validateExpense({ ...old, id: null, date: today(), t: Date.now(), src: 'manual' });
    if (!v.ok) return;
    hideDialogs(); state.expDate = today();
    change('Harcama bugüne tekrar eklendi', () => { data.expenses = calc.add(data.expenses, v.value); });
  });
  $('s-del').addEventListener('click', () => {
    const ed = state.editing; hideDialogs();
    ({ pay: delPay, card: delCard, exp: delExp, goal: delGoal, inc: delInc, xinc: delXinc }[ed.kind] || delItem)(ed.id);
  });

  /** Formdaki faizi aylık %'ye çevirir (ABD kartında APR / 12); boşsa null. */
  function cardRate() {
    const raw = F.crate.value.trim(); if (!raw) return null;
    const v = calc.parseAmount(raw);
    return Number.isFinite(v) ? (state.cur === 'USD' ? Math.round((v / 12) * 1e4) / 1e4 : v) : raw;
  }
  const effLastOf = (kind, id) => { if (!id) return null; const v = viewNow(), it = (kind === 'card' ? v.cards : v.items).find((x) => x.id === id); return it ? calc.lastEntry(it) : null; };
  /** Yeni değer kaydını geçmişe ekler; değer aynıysa geçmiş değişmez. {history, same} */
  function withEntry(old, en, effLast) {
    const last = effLast || (old && calc.lastEntry(old));
    const same = !!last && last.value === en.value && last.qty === en.qty && last.price === en.price;
    return { history: same ? old.history : calc.upsertEntry(old ? old.history : [], en), same };
  }

  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const ed = state.editing, err = (r) => { $('s-err').textContent = r.errors.join(' · '); };
    if (state.kind === 'pay') {
      const old = ed && data.payments.find((p) => p.id === ed.id);
      const v = calc.validatePayment({ id: ed && ed.id, name: F.name.value, amount: F.amount.value, day: F.day.value.trim(), note: F.note.value, paid: old ? old.paid : [],
        sub: F.sub.checked, trial: F.sub.checked && F.trial.value ? F.trial.value : null, from: srcFields(F.psrc.value, today()).from });
      if (!v.ok) return err(v);
      data.payments = ed ? calc.replace(data.payments, ed.id, v.value) : calc.add(data.payments, v.value);
      hideDialogs(); commit(); toast(ed ? 'Değişiklik kaydedildi' : 'Sabit ödeme eklendi');
      return;
    }
    if (state.kind === 'inc') {
      const old = ed && data.incomes.find((p) => p.id === ed.id);
      const v = calc.validateIncome({ id: ed && ed.id, name: F.name.value, amount: F.amount.value, day: F.day.value.trim(), cur: state.cur, note: F.note.value, paid: old ? old.paid : [], from: srcFields(F.psrc.value, today()).from });
      if (!v.ok) return err(v);
      data.incomes = ed ? calc.replace(data.incomes, ed.id, v.value) : calc.add(data.incomes, v.value);
      hideDialogs(); commit(); toast(ed ? 'Değişiklik kaydedildi' : 'Düzenli gelir eklendi');
      return;
    }
    if (state.kind === 'xinc') {
      const old = ed && data.extras.find((x) => x.id === ed.id);
      const v = calc.validateExtra({ from: srcFields(F.psrc.value, F.date.value).from, t: old && old.t ? old.t : Date.now(), id: ed && ed.id, amount: F.amount.value, cur: state.cur, cat: state.icat, date: F.date.value, note: F.note.value });
      if (!v.ok) return err(v);
      data.extras = ed ? calc.replace(data.extras, ed.id, v.value) : calc.add(data.extras, v.value);
      state.expDate = v.value.date;
      hideDialogs(); commit(); toast(ed ? 'Değişiklik kaydedildi' : 'Ek gelir eklendi');
      return;
    }
    if (state.kind === 'sold') {
      const it = data.items.find((x) => x.id === state.sold), amount = calc.parseAmount(F.amount.value);
      if (!(amount > 0) || amount > 1e10) return err({ errors: ['Tutar sıfırdan büyük olmalı'] });
      const sv = F.psrc.value, target = data.items.find((x) => sv.endsWith(':' + x.id));
      if ((target ? target.cur : 'TRY') !== state.cur && !rate()) return err({ errors: ['Önce dolar kurunu girin'] });
      hideDialogs();
      change(`"${it.name}": ${fmtC(amount, state.cur)} hesaba eklendi`, () => {
        const from = srcFields(sv, today()).from;
        data.flows = calc.add(data.flows, { id: `sold:${it.id}`, date: today(), t: Date.now(), amount, cur: state.cur, from, inc: true });
        data.items = calc.remove(data.items, it.id);
      });
      return;
    }
    if (state.kind === 'cpay') {
      const m = /^(cash|bank):(.+)$/.exec(F.psrc.value);
      const v = calc.validateCardPay({ amount: F.amount.value, date: F.date.value, card: state.payCard, bank: m ? m[2] : '', t: Date.now() });
      if (!v.ok) return err(v.errors.includes('Banka hesabı seçilmeli') ? { errors: ['Önce bir banka hesabı ekleyin (＋ → Varlık → Banka)'] } : v);
      const card = data.cards.find((x) => x.id === state.payCard), bal = Math.max(0, calc.lastEntry(viewNow().cards.find((x) => x.id === state.payCard) || card).value);
      data.cardPays = calc.add(data.cardPays, v.value);
      if (v.value.amount >= bal - 0.005 && !calc.isPaid(card, thisMonth())) data.cards = data.cards.map((c) => (c.id === card.id ? calc.togglePaid(c, thisMonth()) : c));
      hideDialogs(); commit(); toast('Kart ödemesi kaydedildi');
      return;
    }
    if (state.kind === 'exp') {
      const old = ed && data.expenses.find((x) => x.id === ed.id);
      let f = srcFields(F.psrc.value, F.date.value);
      if (old && !old.from && srcOf(old) === F.psrc.value) f = { from: null, card: old.card || null, dad: !!old.dad }; // eski kayıt: bakiyeye etki etmez
      const v = calc.validateExpense({ id: ed && ed.id, amount: F.amount.value, cur: state.cur, cat: state.cat, date: F.date.value, note: F.note.value, ...f, src: old ? old.src : 'manual', t: old && old.t ? old.t : Date.now() });
      if (!v.ok) return err(v);
      rememberSrc(f);
      data.expenses = ed ? calc.replace(data.expenses, ed.id, v.value) : calc.add(data.expenses, v.value);
      state.expDate = v.value.date;
      hideDialogs(); commit(); toast(ed ? 'Değişiklik kaydedildi' : 'Harcama eklendi');
      return;
    }
    if (state.kind === 'goal') {
      const old = ed && data.goals.find((x) => x.id === ed.id);
      const base = old && old.type === 'debt' ? old.base : calc.netWorthAt(all(), today(), rate()).debts;
      const v = calc.validateGoal({ id: ed && ed.id, name: F.name.value, type: state.gtype, target: F.amount.value, item: F.gitem.value, by: F.by.value || null, base, created: old ? old.created : today() });
      if (!v.ok) return err(v);
      data.goals = ed ? calc.replace(data.goals, ed.id, v.value) : calc.add(data.goals, v.value);
      hideDialogs(); commit(); toast(ed ? 'Hedef güncellendi' : 'Hedef eklendi');
      return;
    }
    const q = qtyMode() && (F.qty.value.trim() || F.price.value.trim());
    const en = calc.validateEntry(q ? { date: F.date.value, qty: F.qty.value, price: F.price.value } : { date: F.date.value, value: F.amount.value });
    if (!en.ok) return err(en);
    en.value.t = Date.now(); // aynı gün içinde "önce harcama mı, sonra elle düzeltme mi" ayrımı
    if (state.kind === 'card' && F.avail.value.trim()) {
      const l = calc.parseAmount(F.limit.value), a = calc.parseAmount(F.avail.value);
      if (!(a >= 0)) return err({ errors: ['Kullanılabilir limit geçersiz'] });
      if (l > 0 && a > l) return err({ errors: ['Kullanılabilir limit, toplam limitten büyük olamaz'] });
    }
    if (state.kind === 'card') {
      const old = ed && data.cards.find((x) => x.id === ed.id), w = withEntry(old, en.value, effLastOf(state.kind, ed && ed.id));
      const v = calc.validateCard({ id: ed && ed.id, name: F.name.value, cur: state.cur, limit: F.limit.value, closeDay: F.closeDay.value.trim(), dueDay: F.dueDay.value.trim(),
        opened: F.opened.value || null, rate: cardRate(), keep: F.keep.checked, note: F.note.value, history: w.history, paid: old ? old.paid : [] });
      if (!v.ok) return err(v);
      data.cards = ed ? calc.replace(data.cards, ed.id, v.value) : calc.add(data.cards, v.value);
      hideDialogs(); commit(); toast(ed ? (w.same ? 'Değişiklik kaydedildi' : 'Borç güncellendi') : 'Kart eklendi');
      return;
    }
    const old = ed && data.items.find((x) => x.id === ed.id), w = withEntry(old, en.value, effLastOf(state.kind, ed && ed.id));
    const v = calc.validateItem({ id: ed && ed.id, kind: state.kind, type: state.type, cur: state.cur, name: F.name.value, note: F.note.value, history: w.history, link: qtyMode() ? F.link.value || null : null, wait: state.kind === 'asset' ? F.wait.checked : undefined });
    if (!v.ok) return err(v);
    data.items = ed ? calc.replace(data.items, ed.id, v.value) : calc.add(data.items, v.value);
    hideDialogs(); commit();
    toast(ed ? (w.same ? 'Değişiklik kaydedildi' : 'Değer güncellendi') : state.kind === 'debt' ? 'Borç eklendi' : 'Varlık eklendi');
  });

  // ---- KUR ----
  const rateAge = () => { const d = data.settings.rateDate, n = calc.daysBetween(d, today());
    return (data.settings.rateSrc === 'manual' ? 'elle, ' : '') + (n <= 0 ? 'bugün' : n === 1 ? 'dün' : `${n} gün önce`); };
  function setRate(r, src) {
    data.settings.rate = r; data.settings.rateDate = r ? today() : null; data.settings.rateSrc = r ? src : null;
    commit();
  }
  let fetching = false;
  /** Yalnızca düğmeyle: open.er-api.com'dan USD→TRY. Hiçbir kullanıcı verisi gönderilmez. */
  async function fetchRate() {
    if (fetching) return;
    fetching = true;
    document.querySelectorAll('[data-rate]').forEach((b) => { b.disabled = true; });
    toast('Kur alınıyor…');
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('Sunucu yanıt vermedi (' + res.status + ')');
      const r = calc.parseRate(await res.json());
      setRate(r, 'api'); toast(`Kur güncellendi: 1 $ = ${rate2(r)} ₺`);
    } catch (err) {
      toast('Kur alınamadı' + (navigator.onLine === false ? ': internet yok' : ': ' + err.message) + (rate() ? '. Son kur kullanılıyor.' : ''));
    } finally {
      fetching = false;
      document.querySelectorAll('[data-rate]').forEach((b) => { b.disabled = false; });
    }
  }
  document.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', fetchRate));
  $('rate-in').addEventListener('change', () => {
    const raw = $('rate-in').value.trim();
    if (!raw) return setRate(null, null);
    const r = calc.parseAmount(raw);
    if (!(r > 1 && r < 10000)) { toast('Geçerli bir kur girin (ör. 50,79)'); return renderSettings(); }
    setRate(calc.round2(r * 100) / 100, 'manual'); toast('Kur kaydedildi');
  });

  // ---- PİYASA ----
  const mName = (id) => calc.MARKET.find((m) => m.id === id);
  function renderMarket() {
    const mk = data.market;
    $('market-info').textContent = mk ? `Son güncelleme: ${new Date(mk.fetched).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` +
      (mk.updated ? ` · kaynak ${mk.updated.slice(8, 10)}.${mk.updated.slice(5, 7)} ${mk.updated.slice(11)}` : '') : 'Henüz fiyat alınmadı. Güncel fiyatlar için düğmeye basın.';
    fill($('market'), mk ? h('div', { class: 'group' }, mk.rows.map((r) => {
      const m = mName(r.id), idx = m.unit === 'puan';
      const val = idx ? r.price.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) : money.format(r.price);
      return h('div', { class: 'cell mkt' }, mIco(r.id),
        h('span', { class: 'tx-main' }, h('b', {}, m.name), h('small', {}, idx ? 'Endeks' : r.id === 'USD' || r.id === 'EUR' ? '1 ' + (r.id === 'USD' ? '$' : '€') + ' satış' : 'Satış')),
        h('span', { class: 'mv' }, h('b', {}, val),
          r.change === null ? null : h('small', { class: r.change > 0 ? 'pos' : r.change < 0 ? 'neg' : '' }, (r.change > 0 ? '▲ %' : r.change < 0 ? '▼ %' : '%') + Math.abs(r.change).toLocaleString('tr-TR'))));
    })) : null);
  }
  let mFetching = false;
  async function fetchMarket() {
    if (mFetching) return;
    mFetching = true; $('market-btn').disabled = true; toast('Fiyatlar alınıyor…');
    try {
      const res = await fetch('https://finans.truncgil.com/v4/today.json', { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('Sunucu yanıt vermedi (' + res.status + ')');
      const r = calc.parseMarket(await res.json());
      data.market = { fetched: new Date().toISOString(), updated: r.updated, rows: r.rows };
      const rv = calc.revalue(data.items, r.rows, today());
      data.items = rv.items;
      const u = r.rows.find((x) => x.id === 'USD');
      if (u) setRate(Math.round(u.price * 1e4) / 1e4, 'api'); else commit();
      toast('Fiyatlar güncellendi' + (rv.changed.length ? ` · ${rv.changed.length} varlık yeniden değerlendi` : ''));
    } catch (err) {
      toast('Fiyatlar alınamadı' + (navigator.onLine === false ? ': internet yok' : ': ' + err.message));
    } finally { mFetching = false; $('market-btn').disabled = false; }
  }
  $('market-btn').addEventListener('click', fetchMarket);

  // ---- TAKVİM ----
  async function exportCalendar() {
    const ev = [
      ...data.payments.map((p) => ({ uid: 'p-' + p.id, day: p.day, title: `${p.name} ödemesi · ${money0.format(p.amount)}`, note: 'Finans: sabit ödeme' })),
      ...data.loans.filter((l) => calc.loanStatus(l, today()).next).map((l) => ({ uid: 'l-' + l.id, day: Number(l.first.slice(8)), title: `${l.name} taksiti · ${money0.format(calc.loanPlan(l).payment)}`, note: 'Finans: kredi taksiti' })),
      ...data.cards.flatMap((c) => [
        { uid: 'cd-' + c.id, day: c.dueDay, title: `${c.name} son ödeme günü`, note: 'Finans: zamanında ödeme kredi puanının en önemli parçası.' },
        ...(c.keep ? [{ uid: 'ck-' + c.id, day: c.closeDay > 5 ? c.closeDay - 5 : c.closeDay + 23, title: `${c.name}: bu dönem harcama yaptın mı?`, note: 'Finans: puan için kartı her ay küçük bir harcamayla kullanın, ekstre gelince tamamını ödeyin.' }] : []),
        { uid: 'cc-' + c.id, day: c.closeDay, title: `${c.name} hesap kesimi`, note: `Finans: borç oranını %10 altına indirmek için kesimden önce ödeme yapın. Limit ${fmtC0(c.limit, c.cur)}.` },
      ]),
    ];
    if (!ev.length) return toast('Takvime aktarılacak ödeme veya kart yok');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const file = new File([calc.buildICS(ev, today(), stamp)], 'finans-odemeler.ics', { type: 'text/calendar' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Finans ödemeleri' }); toast(`${ev.length} hatırlatıcı hazır: listeden Takvim'i seçin`); }
      catch (err) { if (err.name !== 'AbortError') toast('Paylaşılamadı: ' + err.message); }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: file.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`${ev.length} hatırlatıcı indirildi: dosyayı açıp "Tümünü ekle"ye dokunun`);
  }
  document.querySelectorAll('[data-ics]').forEach((b) => b.addEventListener('click', exportCalendar));

  // ---- GİZLİLİK (tutarları gizle) ----
  $('eye').addEventListener('click', (e) => {
    e.stopPropagation(); const s = data.settings;
    if (s.hide || s.hideNet) { s.hide = false; delete s.hideNet; } else s.hideNet = true;
    commit();
  });
  $('hide-all').addEventListener('change', () => { data.settings.hide = $('hide-all').checked; commit(); });
  $('hero').addEventListener('click', () => {
    if (!rate()) return toast('Önce dolar kurunu güncelleyin');
    data.settings.usd = !data.settings.usd; if (!data.settings.usd) delete data.settings.usd; commit();
  });

  // ---- ÖDEME KAYNAĞI ----
  const SRC_LABEL = (it) => `${it.name}${it.cur === 'USD' ? ' ($)' : ''}`;
  /** Kaynak seçici: '' | cash:id | cash:new | bank:id | card:id | dad | dad:debt ('cpay' için yalnızca nakit/banka). */
  function fillSources(sel, kind) {
    const keep = sel.value;
    const cash = data.items.filter((x) => x.kind === 'asset' && x.type === 'cash'), banks = data.items.filter((x) => x.kind === 'asset' && x.type === 'bank');
    const grp = (label, opts) => (opts.length ? h('optgroup', { label }, opts) : null);
    const opt = (v, t) => h('option', { value: v }, t);
    const auto = kind === 'pay' || kind === 'inc' || kind === 'xinc'; // sabit ödeme / gelir kaynağı
    fill(sel, auto ? [opt('', 'Kaynak yok (sadece takip)'),
      grp('Nakit', cash.length ? cash.map((x) => opt('cash:' + x.id, SRC_LABEL(x))) : [opt('cash:new', 'Nakit (Cüzdan oluştur)')]),
      grp('Banka hesabı / kartı', banks.map((x) => opt('bank:' + x.id, SRC_LABEL(x)))),
      kind === 'pay' ? grp('Kredi kartı', data.cards.map((c) => opt('card:' + c.id, `${c.name} (${c.cur === 'USD' ? '$' : '₺'})`))) : null]
      : kind === 'sold' ? [grp('Nakit', cash.length ? cash.map((x) => opt('cash:' + x.id, SRC_LABEL(x))) : [opt('cash:new', 'Nakit (Cüzdan oluştur)')]), grp('Banka', banks.map((x) => opt('bank:' + x.id, SRC_LABEL(x))))]
      : kind === 'cpay' ? [grp('Nakit', cash.map((x) => opt('cash:' + x.id, SRC_LABEL(x)))), grp('Banka', banks.map((x) => opt('bank:' + x.id, SRC_LABEL(x))))]
      : [opt('', 'Kaynak yok (sadece takip)'),
        grp('Nakit', cash.length ? cash.map((x) => opt('cash:' + x.id, SRC_LABEL(x))) : [opt('cash:new', 'Nakit (Cüzdan oluştur)')]),
        grp('Banka hesabı / kartı', banks.map((x) => opt('bank:' + x.id, SRC_LABEL(x)))),
        grp('Kredi kartı', data.cards.map((c) => opt('card:' + c.id, `${c.name} (${c.cur === 'USD' ? '$' : '₺'})`))),
        grp('Başkası ödedi', [opt('dad', 'Babam ödedi (bütçem dışı)'), opt('dad:debt', 'Babam ödedi (borç yaz)')])]);
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : (kind === 'cpay' || kind === 'sold' ? (sel.options[0] ? sel.options[0].value : '') : '');
  }
  /** Kayıttaki kaynağı seçici değerine çevirir (eski kayıtlar: kart / babam bayrağı). */
  const srcOf = (e) => (e.from ? (e.from.k === 'person' ? 'dad:debt' : `${e.from.k}:${e.from.id}`) : e.dad ? 'dad' : e.card ? `card:${e.card}` : '');
  const srcValueOf = (f) => (f.dad ? 'dad' : f.from ? (f.from.k === 'person' ? 'dad:debt' : `${f.from.k}:${f.from.id}`) : '');
  const ensureAsset = (find, make) => { let it = data.items.find(find); if (!it) { it = make(); data.items = calc.add(data.items, it); } return it.id; };
  const ensureWallet = (date) => ensureAsset((x) => x.kind === 'asset' && x.type === 'cash', () => calc.validateItem({ kind: 'asset', type: 'cash', name: 'Cüzdan', history: [{ date, value: 0, t: Date.now() - 5 }] }).value);
  const ensurePerson = (date) => ensureAsset((x) => x.kind === 'debt' && x.name === 'Babama borç', () => calc.validateItem({ kind: 'debt', type: 'debt-other', name: 'Babama borç', note: 'Babamın kartından yapılan harcamalar', history: [{ date, value: 0, t: Date.now() - 5 }] }).value);
  /** Seçici değerinden harcama alanları {from, card, dad}; gerekirse Cüzdan / Babama borç kalemini oluşturur. */
  function srcFields(sv, date) {
    if (sv === 'dad') return { from: null, card: null, dad: true };
    if (sv === 'dad:debt') return { from: { k: 'person', id: ensurePerson(date) }, card: null, dad: false };
    if (sv === 'cash:new') return { from: { k: 'cash', id: ensureWallet(date) }, card: null, dad: false };
    const m = /^(cash|bank|card):(.+)$/.exec(sv || '');
    return m ? { from: { k: m[1], id: m[2] }, card: m[1] === 'card' ? m[2] : null, dad: false } : { from: null, card: null, dad: false };
  }
  const rememberSrc = (f) => { const v = srcValueOf(f); if (v) data.settings.lastSrc = v; else delete data.settings.lastSrc; };

  // ---- HIZLI HARCAMA (Özet): tutar yaz, kategoriye dokun → bugün, ₺ ----
  const QUICK = ['market', 'food', 'transport', 'shopping', 'other'];
  /** Kategori düğmeleri; öneriden gelen kategori listede yoksa başa eklenir ve işaretlenir. */
  function renderQCats(sel) {
    const ids = sel && !QUICK.includes(sel) ? [sel, ...QUICK] : QUICK;
    fill($('q-cats'), ids.map((id) => { const c = calc.EXP_CATS.find((x) => x.id === id);
      return h('button', { type: 'button', class: 'q-cat' + (id === sel ? ' on' : ''), 'data-cat': id }, dot(c.color), c.name); }));
  }
  renderQCats();
  function renderQSugg() {
    const list = calc.quickNotes(data.expenses);
    $('q-sugg').hidden = !list.length;
    fill($('q-sugg'), list.map((x) => h('button', { type: 'button', class: 'q-chip', onclick: () => {
      $('q-amt').value = input(x.amount); $('q-note').value = x.note; renderQCats(x.cat);
    } }, x.note, h('small', { class: 'amtx' }, money0.format(x.amount)))));
  }
  $('q-cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    const sv = $('q-src').value;
    let v = calc.validateExpense({ amount: $('q-amt').value, date: today(), cat: b.dataset.cat, note: $('q-note').value, cur: 'TRY' });
    if (!v.ok) { $('q-amt').focus(); return toast('Önce tutarı yazın'); }
    const cardSrc = /^card:(.+)$/.exec(sv), cc = cardSrc && data.cards.find((x) => x.id === cardSrc[1]);
    $('q-amt').value = $('q-note').value = ''; $('q-amt').blur(); $('q-note').blur(); renderQCats();
    const name = v.value.note || calc.EXP_CATS.find((x) => x.id === v.value.cat).name;
    const srcName = $('q-src').selectedOptions[0] ? $('q-src').selectedOptions[0].textContent : '';
    change(`${money.format(v.value.amount)} ${name} harcaması eklendi${sv ? ' · ' + srcName : ''}`, () => {
      const f = srcFields(sv, today());
      v = calc.validateExpense({ ...v.value, id: null, ...f, cur: cc ? cc.cur : 'TRY', t: Date.now() });
      rememberSrc(f); data.expenses = calc.add(data.expenses, v.value);
    });
  });
  $('q-src').addEventListener('change', () => { const sv = $('q-src').value; if (sv) data.settings.lastSrc = sv; else delete data.settings.lastSrc; delete data.settings.quickDad; commit(); });
  for (const id of ['q-amt', 'q-note']) $(id).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); ($('q-cats').querySelector('.on') || $('q-cats').querySelector('[data-cat="other"]')).click(); }
  });

  // ---- UYGULAMA KİLİDİ (4 haneli şifre) ----
  const lock = { mode: null, pin: '', first: '', tries: 0, until: 0, hiddenAt: Date.now() };
  fill($('lk-keys'), ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => k
    ? h('button', { type: 'button', class: 'key' + (k === '⌫' ? ' del' : ''), 'aria-label': k === '⌫' ? 'Sil' : k, onclick: () => lockKey(k) }, k)
    : h('span')));
  const TITLES_LK = { unlock: 'Şifreyi girin', set1: 'Yeni şifre (4 hane)', set2: 'Şifreyi tekrar girin', off: 'Mevcut şifreyi girin' };
  function showLock(mode, msg) {
    Object.assign(lock, { mode, pin: '' });
    $('lk-title').textContent = TITLES_LK[mode];
    $('lk-msg').textContent = msg || '';
    $('lk-alt').textContent = mode === 'unlock' ? 'Şifremi unuttum' : 'Vazgeç';
    drawDots(); $('lock').hidden = false; document.body.classList.add('locked');
  }
  function hideLock() { $('lock').hidden = true; lock.mode = null; lock.hiddenAt = Date.now(); document.body.classList.remove('locked'); }
  function drawDots() { [...$('lk-dots').children].forEach((d, i) => d.classList.toggle('on', i < lock.pin.length)); }
  function shake(msg) { $('lk-msg').textContent = msg; lock.pin = ''; drawDots(); $('lk-dots').classList.remove('shake'); void $('lk-dots').offsetWidth; $('lk-dots').classList.add('shake'); }
  async function lockKey(k) {
    if (!lock.mode) return;
    if (Date.now() < lock.until) return shake(`Çok fazla deneme. ${Math.ceil((lock.until - Date.now()) / 1000)} sn bekleyin.`);
    if (k === '⌫') { lock.pin = lock.pin.slice(0, -1); return drawDots(); }
    if (lock.pin.length >= 4) return;
    lock.pin += k; drawDots();
    if (lock.pin.length < 4) return;
    const pin = lock.pin, L = data.settings.lock;
    try { await lockStep(pin, L); } catch (err) { shake('Şifre denetlenemedi: ' + err.message); }
  }
  async function lockStep(pin, L) {
    if (lock.mode === 'set1') { lock.first = pin; return showLock('set2'); }
    if (lock.mode === 'set2') {
      if (pin !== lock.first) return showLock('set1', 'Şifreler aynı değil, baştan girin.');
      const salt = calc.newSalt();
      data.settings.lock = { salt, hash: await calc.hashPin(pin, salt) };
      hideLock(); commit(); return toast('Şifre kilidi açıldı');
    }
    const ok = L && (await calc.hashPin(pin, L.salt)) === L.hash;
    if (!ok) {
      lock.tries++;
      if (lock.tries >= 5) { lock.tries = 0; lock.until = Date.now() + 30000; return shake('Çok fazla yanlış deneme. 30 sn bekleyin.'); }
      return shake('Yanlış şifre');
    }
    lock.tries = 0;
    if (lock.mode === 'off') { delete data.settings.lock; hideLock(); commit(); return toast('Şifre kilidi kapatıldı'); }
    hideLock();
  }
  $('lk-alt').addEventListener('click', () => {
    if (lock.mode !== 'unlock') return hideLock();
    if (!confirm('Şifreyi unuttuysanız tek yol bu cihazdaki TÜM verileri silmektir. Sonra yedekten geri yükleyebilirsiniz. Silinsin mi?')) return;
    st.clear(); location.reload();
  });
  document.addEventListener('keydown', (e) => { if (lock.mode && /^[0-9]$/.test(e.key)) lockKey(e.key); else if (lock.mode && e.key === 'Backspace') lockKey('⌫'); });
  $('lock-set').addEventListener('click', () => {
    if (!(window.crypto && crypto.subtle)) return toast('Bu tarayıcıda şifre kilidi kullanılamıyor (güvenli bağlantı gerekli)');
    showLock('set1');
  });
  $('lock-off').addEventListener('click', () => showLock('off'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock.hiddenAt = Date.now();
    else if (data.settings.lock && !lock.mode && Date.now() - lock.hiddenAt > 60000) showLock('unlock');
  });

  // ---- İLK AÇILIŞ ----
  function finishWelcome() { $('welcome').hidden = true; data.settings.onboarded = true; commit(); }
  $('w-start').addEventListener('click', () => { finishWelcome(); toast('Başlamak için alttaki + düğmesine dokunun'); });
  $('w-sample').addEventListener('click', () => { finishWelcome(); $('sample').click(); });

  // ---- AYARLAR ----
  function renderSettings() {
    $('lock-set').textContent = data.settings.lock ? 'Şifreyi değiştir' : 'Şifre kilidini aç';
    $('lock-off').hidden = !data.settings.lock;
    if (document.activeElement !== $('rate-in')) $('rate-in').value = rate() ? rate2(rate()) : '';
    $('rate-info').textContent = (rate() ? `Son güncelleme: ${rateAge()}. ` : '') +
      'Dolar varlıklar ve $ kart borçları net servete bu kurla ₺ olarak eklenir. "Güncelle" yalnızca kuru sorar; verileriniz gönderilmez.';
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, today()) : null;
    $('backup-info').textContent = (age === null ? 'Henüz yedek alınmadı.' : age === 0 ? 'Son yedek: bugün.' : `Son yedek: ${age} gün önce.`) +
      ' Yedek dosyasını Dosyalar\'a veya iCloud Drive\'a kaydedin.';
  }
  $('style').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v === 'premium') delete data.settings.style; else data.settings.style = b.dataset.v;
    commit();
  });
  $('theme').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    data.settings.theme = b.dataset.v; commit();
  });

  // Dışa aktar: iPhone'da paylaşım menüsü (Dosyalar'a kaydet, AirDrop...), yoksa indirme
  $('export').addEventListener('click', exportBackup);
  async function exportBackup() {
    if (!data.items.length && !data.payments.length && !data.cards.length && !data.loans.length && !data.expenses.length) return toast('Yedeklenecek veri yok');
    const name = `finans-yedek-${today()}.json`;
    const file = new File([S.toBackup(data, today())], name, { type: 'application/json' });
    const done = () => { data.settings.lastBackup = today(); commit(); toast(`Yedek hazır: ${data.items.length} kalem, ${data.cards.length} kart, ${data.payments.length} ödeme`); };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); done(); }
      catch (err) { if (err.name !== 'AbortError') toast('Paylaşılamadı: ' + err.message); }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    done();
  }
  $('import').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 5e6) return toast('Dosya çok büyük (en çok 5 MB)');
    let r;
    try { r = S.parseBackup(await f.text()); } catch (err) { return toast('Yüklenemedi: ' + err.message); }
    if ((data.items.length || data.payments.length || data.cards.length) &&
      !confirm(`Mevcut veriler (${data.items.length} kalem, ${data.cards.length} kart, ${data.payments.length} ödeme) yedektekilerle değiştirilecek. Devam edilsin mi?`)) return;
    change(`${r.items.length} kalem, ${r.cards.length} kart, ${r.payments.length} ödeme yüklendi` + (r.dropped ? ` (${r.dropped} hatalı kayıt atlandı)` : ''),
      () => { data.items = r.items; data.payments = r.payments; data.cards = r.cards; data.scores = r.scores; data.loans = r.loans; data.goals = r.goals; data.expenses = r.expenses; data.incomes = r.incomes; data.extras = r.extras; data.cardPays = r.cardPays; data.flows = r.flows; Object.assign(data.settings, r.prefs); });
  });

  $('sample').addEventListener('click', () => {
    const t = today(), cur = thisMonth();
    // Son 12 ayın her birinde 15'inde (bu ay için en geç bugün) bir değer kaydı
    const dates = []; for (let i = 11; i >= 0; i--) { const d = calc.shiftMonth(cur, -i) + '-15'; dates.push(d > t ? t : d); }
    const series = (f) => dates.map((date, i) => ({ date, ...f(i) }));
    const raw = [
      { kind: 'asset', type: 'bank', name: 'Vadesiz hesap', history: series((i) => ({ value: 18000 + i * 1500 + (i % 3) * 700 })) },
      { kind: 'asset', type: 'cash', name: 'Cüzdan', history: [{ date: dates[0], value: 1500 }] },
      { kind: 'asset', type: 'gold', name: 'Gram altın', link: 'GRA', history: series((i) => ({ qty: 10 + (i >= 6 ? 5 : 0), price: 2600 + i * 60 })) },
      { kind: 'asset', type: 'fx', cur: 'USD', name: 'ABD banka hesabı', history: series((i) => ({ value: 2500 + i * 150 })) },
      { kind: 'asset', type: 'stock', name: 'Endeks fonu', history: series((i) => ({ value: 20000 + i * 1200 - (i === 7 ? 4000 : 0) })) },
      { kind: 'asset', type: 'vehicle', name: 'Araba', history: series((i) => ({ value: 650000 - i * 5000 })) },
    ];
    const items = raw.map(calc.validateItem).filter((r) => r.ok).map((r) => r.value);
    const paidMonths = (n) => Array.from({ length: n }, (_, i) => calc.shiftMonth(cur, -i - 1));
    const cards = [
      { name: 'Chase Freedom', cur: 'USD', rate: 2.0825, limit: 5000, closeDay: 3, dueDay: 28, opened: '2021-06-01', history: series((i) => ({ value: 1800 - i * 100 })), paid: paidMonths(10) },
      { name: 'Discover it', cur: 'USD', rate: 1.9158, limit: 3000, closeDay: 12, dueDay: 7, opened: '2023-02-15', history: series((i) => ({ value: 400 + (i % 3) * 120 })), paid: [cur, ...paidMonths(11)] },
      { name: 'Bonus Kart', cur: 'TRY', rate: 4.25, limit: 60000, closeDay: 20, dueDay: 30, opened: '2019-09-01', history: series((i) => ({ value: 12000 + i * 900 })), paid: paidMonths(6) },
    ].map(calc.validateCard).filter((r) => r.ok).map((r) => r.value);
    const scores = dates.map((date, i) => ({ date, value: 690 + i * 5 - (i === 4 ? 12 : 0) }));
    const loans = [calc.validateLoan({ name: 'Taşıt kredisi', type: 'tasit', bank: 'Örnek Bank', principal: 300000, rate: 2.89, months: 36, kkdf: 15, bsmv: 15, first: calc.shiftMonth(cur, -10) + '-10' }).value];
    let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const shops = [['MİGROS', 'market', 250, 1400], ['YEMEKSEPETİ', 'food', 150, 600], ['OPET', 'transport', 800, 1800], ['TRENDYOL', 'shopping', 200, 2500], ['NETFLIX', 'subs', 230, 230], ['ECZANE', 'health', 80, 400], ['STARBUCKS', 'food', 120, 220]];
    const exps = [];
    for (const m of [calc.shiftMonth(cur, -1), cur]) for (let k = 0; k < 22; k++) {
      const [note, cat, lo, hi] = shops[Math.floor(rnd() * shops.length)], day = 1 + Math.floor(rnd() * 28), date = `${m}-${String(day).padStart(2, '0')}`;
      if (date <= t) exps.push({ date, amount: Math.round(lo + rnd() * (hi - lo)), cat, note, src: 'import' });
    }
    const incomes = [calc.validateIncome({ name: 'Burs', amount: 3000, day: 15, paid: Number(t.slice(8)) >= 15 ? [cur] : [] }).value,
      calc.validateIncome({ name: 'Yarı zamanlı iş', amount: 900, day: 1, cur: 'USD', paid: [cur] }).value];
    const extras = [calc.validateExtra({ amount: 1500, date: cur + '-08', cat: 'gig', note: 'Günlük iş: taşıma' }).value, calc.validateExtra({ amount: 1200, date: calc.shiftMonth(cur, -1) + '-22', cat: 'gig', note: 'Günlük iş: garsonluk' }).value].filter((x) => x.date <= t);
    exps.push({ date: t, amount: 12.5, cur: 'USD', cat: 'food', note: 'STARBUCKS', card: '__chase', src: 'manual' });
    const goals = [calc.validateGoal({ name: 'Net servet 1 milyon', type: 'net', target: 1000000, by: calc.shiftMonth(cur, 18) + '-01', created: t }).value];
    const pays = [['Kira', 15000, 1], ['Elektrik', 900, 20], ['İnternet', 450, 28], ['Telefon', 350, 31], ['Spotify', 70, 9, true], ['YouTube Premium', 80, 18, true, new Date(Date.parse(t + 'T00:00:00Z') + 2 * 864e5).toISOString().slice(0, 10)]]
      .map(([name, amount, day, sub, trial]) => calc.validatePayment({ name, amount, day, sub: !!sub, trial: trial || null, paid: day < Number(t.slice(8)) ? [cur] : [] })).filter((r) => r.ok).map((r) => r.value);
    change(`Örnek veri: ${items.length} kalem, ${cards.length} kart, ${pays.length} ödeme`, () => {
      data.items = [...data.items, ...items]; data.payments = [...data.payments, ...pays]; data.cards = [...data.cards, ...cards];
      const chase = cards.find((c) => c.name === 'Chase Freedom'); exps.forEach((x) => { if (x.card === '__chase') x.card = chase ? chase.id : null; });
      data.loans = [...data.loans, ...loans]; data.goals = [...data.goals, ...goals]; data.incomes = [...data.incomes, ...incomes]; data.extras = [...data.extras, ...extras]; data.expenses = calc.mergeExpenses(data.expenses, exps).list;
      data.scores = scores.reduce((acc, x) => calc.upsertEntry(acc, x), data.scores);
    });
    if (!rate()) setRate(50.79, 'manual');
  });
  $('wipe').addEventListener('click', () => {
    if (!confirm('Tüm varlıklar, borçlar, kartlar, krediler, gelirler, harcamalar, hedefler ve limitler silinecek (tema ve şifre kalır). Devam edilsin mi?')) return;
    change('Tüm veri silindi', () => { data.items = []; data.payments = []; data.cards = []; data.scores = []; data.loans = []; data.goals = []; data.expenses = []; data.incomes = []; data.extras = []; data.cardPays = []; data.flows = [];
      delete data.settings.limits; delete data.settings.payoff; data.market = null; });
  });

  // ---- render ----
  function render() { return inView(renderInner)(); }
  function renderInner() {
    renderQSugg();
    fillSources($('q-src'), 'exp'); $('q-src').value = data.settings.lastSrc || (data.settings.quickDad ? 'dad' : '');
    document.body.classList.toggle('hide-amt', data.settings.hide);
    document.body.classList.toggle('hide-net', !!data.settings.hideNet);
    $('hide-all').checked = data.settings.hide;
    $('eye').setAttribute('aria-label', data.settings.hide || data.settings.hideNet ? 'Net serveti göster' : 'Net serveti gizle');
    applyTheme(); renderSummary(); renderRecent(); renderMonthSum(); renderGoals(); renderItems(); renderCards(); renderPayoff(); renderLoans(); renderPays(); renderExps(); renderMarket(); renderSettings();
    if (state.tab === 'loan' && state.loan) renderLoanPage();

  }
  let raf;
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(redraw); });
  const redraw = () => { if (state.tab === 'summary') drawCharts(); if (state.tab === 'cards') drawScore(); };
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);
  // Uygulama arka plandan dönünce (ör. ertesi gün / yeni ay) "bugün", "ödendi" durumlarını tazele
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  render();
  if (data.settings.lock) showLock('unlock');
  if (!data.settings.onboarded && !data.items.length && !data.cards.length && !data.payments.length) $('welcome').hidden = false;
  if (!persistent) toast('Tarayıcı depolaması kapalı: veriler sayfa kapanınca kaybolur.');

  // Çevrimdışı çalışma: yalnızca HTTPS'te (yerel geliştirmede eski önbellek karışmasın diye ?sw=1 ile)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1/.test(location.search))) {
    // Yeni sürüm devraldığında sayfayı bir kez yenile; böylece güncelleme ilk açılışta görünür.
    // İlk kurulumda (önceden denetleyen yoksa) yenileme yapılmaz.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
      // iPhone'da uygulama arka plandan dönünce sayfa yeniden yüklenmez; güncellemeyi elle sor
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }
})();
