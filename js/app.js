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
  const state = { tab: 'summary', kind: 'asset', type: 'bank', editing: null };

  // ---- biçimlendirme ----
  const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
  const money0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 6 });
  const fmt = (n) => money.format(n);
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
  const initial = (name) => name.trim().charAt(0).toLocaleUpperCase('tr');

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
    const before = { items: data.items, payments: data.payments };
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
  }

  // ---- sekmeler ----
  function showTab(tab) {
    state.tab = tab;
    for (const s of document.querySelectorAll('.tab')) s.hidden = s.dataset.tab !== tab;
    for (const b of document.querySelectorAll('.tabbar [data-go]')) {
      if (b.dataset.go === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
    if (tab === 'summary') drawCharts();
  }
  document.querySelectorAll('.tabbar [data-go]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.go)));

  // ---- ÖZET ----
  function renderSummary() {
    const t = today(), nw = calc.netWorthAt(data.items, t), ch = calc.change(data.items, t);
    $('net').textContent = neg(nw.net);
    $('net').className = 'big' + (nw.net < 0 ? ' neg' : '');
    $('assets').textContent = fmt(nw.assets);
    $('debts').textContent = fmt(nw.debts);
    const d = $('delta');
    if (!data.items.length) { d.textContent = 'Başlamak için + ile varlık ekleyin.'; d.className = 'delta'; }
    else if (!ch.hasPrev) { d.textContent = 'Geçen aya ait kayıt yok'; d.className = 'delta'; }
    else {
      d.textContent = `${signed(ch.diff)}${ch.pct === null ? '' : ` (${ch.pct >= 0 ? '+' : '−'}%${Math.abs(ch.pct * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })})`} geçen aya göre`;
      d.className = 'delta ' + (ch.diff > 0 ? 'pos' : ch.diff < 0 ? 'neg' : '');
    }

    const items = calc.upcoming(data.payments, t).filter((u) => !calc.isPaid(u.payment, thisMonth()) && u.days <= 3)
      .map((u) => h('button', { class: 'cell notice', onclick: () => showTab('pays') },
        h('span', { class: 'ic', style: { background: u.overdue ? 'var(--red)' : 'var(--orange)' } }, '!'),
        h('span', {}, `${u.payment.name}: ${fmt(u.payment.amount)}`, h('small', {}, `${dateLabel(u.date)} · ${inDays(u.days)}`))));
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, t) : null;
    if (data.items.length + data.payments.length >= 3 && (age === null || age > 30))
      items.push(h('button', { class: 'cell notice', onclick: () => showTab('settings') },
        h('span', { class: 'ic', style: { background: 'var(--accent)' } }, 'i'),
        h('span', {}, 'Yedek almayı unutma', h('small', {}, age === null ? 'Henüz hiç yedek alınmadı' : `Son yedek ${age} gün önce`))));
    fill($('notices'), items.length ? h('div', { class: 'group' }, items) : null);

    const bt = calc.byType(data.items, t);
    fill($('legend'), bt.map((x) => { const ti = calc.typeInfo(x.type);
      return h('li', {}, dot(ti.color), ti.name, h('span', { class: 'v' }, fmt(x.total)), h('span', { class: 'p' }, '%' + Math.round(x.share * 100))); }));
    $('legend').hidden = !bt.length;
    if (state.tab === 'summary') drawCharts();
  }

  function drawCharts() {
    const t = today(), bt = calc.byType(data.items, t);
    charts.drawPie($('pie'), bt.map((x) => ({ value: x.total, color: calc.typeInfo(x.type).color })), money0.format(calc.netWorthAt(data.items, t).assets), 'Henüz varlık yok');
    charts.drawBars($('bars'), calc.monthlyNetWorth(data.items, thisMonth(), 12).map((m) => ({ label: charts.monthLabel(m.month), v: m.net })), 'Henüz kayıt yok');
  }

  // ---- VARLIKLAR ----
  function itemSub(it) {
    const e = calc.lastEntry(it);
    const q = e.qty ? `${num.format(e.qty)} × ${fmt(e.price)}` : '';
    return [q || it.note, ago(e.date)].filter(Boolean).join(' · ');
  }
  function itemRow(it) {
    const ti = calc.typeInfo(it.type), v = calc.lastEntry(it).value, debt = it.kind === 'debt';
    return h('div', { class: 'swipe', 'data-id': it.id },
      h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
      h('button', { class: 'front', 'aria-label': `${it.name}, ${ti.name}, ${debt ? 'borç ' : ''}${fmt(v)}. Güncellemek için dokunun.` },
        ico(ti.color, initial(ti.name)),
        h('span', { class: 'tx-main' }, h('b', {}, it.name), h('small', {}, itemSub(it))),
        h('span', { class: 'amt' + (debt ? ' neg' : '') }, (debt ? '−' : '') + fmt(v))));
  }
  function renderItems() {
    if (!data.items.length) {
      return fill($('items'), h('div', { class: 'empty' }, h('b', {}, 'Henüz varlık yok'), 'Nakit, banka, altın, döviz, hisse, kripto, ev, araba ya da borç eklemek için alttaki + düğmesine dokunun.'));
    }
    const groups = calc.TYPES.map((t) => ({ t, list: data.items.filter((it) => it.type === t.id) })).filter((g) => g.list.length);
    const head = (name, total, debt) => h('h3', { class: 'day' }, h('span', {}, name), h('span', {}, (debt ? '−' : '') + fmt(total)));
    const sumOf = (list) => calc.round2(list.reduce((a, it) => a + calc.lastEntry(it).value, 0));
    const debts = data.items.filter((it) => it.kind === 'debt');
    fill($('items'),
      groups.filter((g) => g.t.kind === 'asset').map((g) => [head(g.t.name, sumOf(g.list)), h('div', { class: 'group' }, g.list.map(itemRow))]),
      debts.length ? [head('Borçlar', sumOf(debts), true), h('div', { class: 'group' }, groups.filter((g) => g.t.kind === 'debt').flatMap((g) => g.list).map(itemRow))] : null);
  }

  // ---- SABİT ÖDEMELER ----
  function renderPays() {
    const m = thisMonth(), sm = calc.paidSummary(data.payments, m);
    $('p-total').textContent = fmt(sm.total);
    $('p-month').textContent = charts.monthLong(m).split(' ')[0] + ' ödenen';
    $('p-paid').textContent = fmt(sm.paid);
    $('p-left').textContent = fmt(sm.left);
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
              h('span', { class: 'tx-main' }, h('b', {}, p.name), h('small', {}, paid ? 'Bu ay ödendi' : inDays(days))),
              h('span', { class: 'amt' }, fmt(p.amount))),
            h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked: paid, 'aria-label': `${p.name} bu ay ödendi` }), h('i'))));
      })));
  }
  $('pays').addEventListener('change', (e) => {
    const row = e.target.closest('.swipe'); if (!row) return;
    const m = thisMonth();
    data.payments = data.payments.map((p) => (p.id === row.dataset.id ? calc.togglePaid(p, m) : p));
    commit();
  });

  // ---- sola kaydırarak silme (her liste için ayrı durum) ----
  function swipeList(list, onDelete, onTap) {
    const OPEN = 88;
    let drag = null, open = null, justDragged = false;
    const setX = (row, x) => { row.classList.toggle('reveal', !!x); row.querySelector('.front').style.transform = x ? `translateX(${x}px)` : ''; };
    const closeOpen = () => { if (open) { setX(open, 0); open = null; } };
    list.addEventListener('pointerdown', (e) => {
      const front = e.target.closest('.front'); if (!front || e.target.closest('.switch')) return;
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
      if (justDragged || e.target.closest('.switch')) return;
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

  // ---- EKLE / DÜZENLE PANELİ ----
  const sheet = $('sheet'), F = sheet.elements; // form.name formun adıdır, alanlar elements'ten alınır
  let lastFocus = null;
  function showDialog(el) {
    lastFocus = document.activeElement;
    $('scrim').hidden = false; el.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function hideDialogs() {
    $('scrim').hidden = true; sheet.hidden = true;
    document.body.style.overflow = '';
    if (document.activeElement) document.activeElement.blur();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('scrim').addEventListener('click', hideDialogs);
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', hideDialogs));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('scrim').hidden) hideDialogs(); });

  const TITLES = { asset: ['Yeni varlık', 'Varlığı güncelle'], debt: ['Yeni borç', 'Borcu güncelle'], pay: ['Yeni sabit ödeme', 'Sabit ödeme'] };
  const qtyMode = () => state.kind !== 'pay' && !!calc.typeInfo(state.type).qty;
  /** Panelin görünür alanlarını tür/kind'e göre ayarlar. */
  function layoutSheet() {
    const pay = state.kind === 'pay';
    $('sheet-title').textContent = TITLES[state.kind][state.editing ? 1 : 0];
    $('s-kind').hidden = !!state.editing;
    setSeg($('s-kind'), state.kind);
    $('s-types').hidden = pay;
    if (!pay) {
      const types = calc.typesOf(state.kind);
      if (!types.some((t) => t.id === state.type)) state.type = types[0].id;
      fill($('s-types'), types.map((t) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(t.id === state.type),
        onclick: () => { state.type = t.id; layoutSheet(); },
      }, dot(t.color), t.name)));
    }
    sheet.querySelectorAll('[data-for="qty"]').forEach((el) => { el.hidden = !qtyMode(); });
    sheet.querySelector('[data-for="item"]').hidden = pay;
    sheet.querySelector('[data-for="pay"]').hidden = !pay;
    F.name.placeholder = pay ? 'Örn. Kira' : state.kind === 'debt' ? 'Örn. Konut kredisi' : { gold: 'Örn. Gram altın', fx: 'Örn. Dolar', stock: 'Örn. Endeks fonu', crypto: 'Örn. Bitcoin', estate: 'Örn. Ev', vehicle: 'Örn. Araba' }[state.type] || 'Örn. Vadesiz hesap';
    $('s-hint').textContent = qtyMode() ? 'Miktar ve birim fiyat girerseniz değer otomatik hesaplanır. Fiyatı güncel kurdan siz girin.'
      : pay ? '31 gibi günler kısa aylarda ayın son gününe kayar.' : state.kind === 'debt' ? 'Kalan borç tutarını girin; net servetten düşülür.' : '';
  }

  function openSheet(kind, rec) {
    state.kind = kind; state.editing = rec ? { kind, id: rec.id } : null;
    if (rec && kind !== 'pay') state.type = rec.type;
    const e = rec && kind !== 'pay' ? calc.lastEntry(rec) : null;
    F.amount.value = rec ? input(kind === 'pay' ? rec.amount : e.value) : '';
    F.name.value = rec ? rec.name : '';
    F.note.value = rec ? rec.note : '';
    F.qty.value = e && e.qty ? input(e.qty) : '';
    F.price.value = e && e.qty ? input(e.price) : '';
    F.date.value = today();
    F.day.value = kind === 'pay' && rec ? String(rec.day) : '';
    $('s-err').textContent = '';
    $('s-del-wrap').hidden = !rec;
    $('s-del').textContent = kind === 'pay' ? 'Ödemeyi sil' : kind === 'debt' ? 'Borcu sil' : 'Varlığı sil';
    const hist = e ? [...rec.history].reverse().slice(0, 12) : [];
    $('s-hist-h').hidden = $('s-hist').hidden = !hist.length;
    fill($('s-hist'), hist.map((x) => h('div', { class: 'cell hist' }, h('span', {}, dateLabel(x.date)),
      h('span', { class: 'v' }, fmt(x.value), x.qty ? h('small', {}, `${num.format(x.qty)} × ${fmt(x.price)}`) : null))));
    layoutSheet(); sizeAmount();
    showDialog(sheet);
    if (!rec) F.amount.focus();
  }
  // Tutar alanı yazılan rakam kadar genişler; böylece "₺" ile birlikte ortada kalır
  function sizeAmount() { F.amount.style.width = ((F.amount.value || '0').length + 0.6) + 'ch'; }
  F.amount.addEventListener('input', () => { F.qty.value = F.price.value = ''; sizeAmount(); });
  // Miktar × fiyat → tutar
  const syncQty = () => {
    const q = calc.parseAmount(F.qty.value), p = calc.parseAmount(F.price.value);
    if (q > 0 && p > 0) { F.amount.value = input(calc.round2(q * p)); sizeAmount(); }
  };
  F.qty.addEventListener('input', syncQty);
  F.price.addEventListener('input', syncQty);
  $('add').addEventListener('click', () => openSheet(state.tab === 'pays' ? 'pay' : state.kind === 'pay' ? 'asset' : state.kind, null));
  $('s-kind').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.kind = b.dataset.v; layoutSheet();
  });
  $('s-del').addEventListener('click', () => {
    const ed = state.editing; hideDialogs();
    if (ed.kind === 'pay') delPay(ed.id); else delItem(ed.id);
  });

  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const ed = state.editing, err = (r) => { $('s-err').textContent = r.errors.join(' · '); };
    if (state.kind === 'pay') {
      const old = ed && data.payments.find((p) => p.id === ed.id);
      const v = calc.validatePayment({ id: ed && ed.id, name: F.name.value, amount: F.amount.value, day: F.day.value.trim(), note: F.note.value, paid: old ? old.paid : [] });
      if (!v.ok) return err(v);
      data.payments = ed ? calc.replace(data.payments, ed.id, v.value) : calc.add(data.payments, v.value);
      hideDialogs(); commit(); toast(ed ? 'Değişiklik kaydedildi' : 'Sabit ödeme eklendi');
      return;
    }
    const q = qtyMode() && (F.qty.value.trim() || F.price.value.trim());
    const en = calc.validateEntry(q ? { date: F.date.value, qty: F.qty.value, price: F.price.value } : { date: F.date.value, value: F.amount.value });
    if (!en.ok) return err(en);
    const old = ed && data.items.find((x) => x.id === ed.id);
    let history = old ? old.history : [];
    const last = old && calc.lastEntry(old);
    // Değer değişmediyse yeni kayıt açma (yalnızca ad/tür/not güncellenir)
    const same = last && last.value === en.value.value && last.qty === en.value.qty && last.price === en.value.price;
    if (!same) history = calc.upsertEntry(history, en.value);
    const v = calc.validateItem({ id: ed && ed.id, kind: state.kind, type: state.type, name: F.name.value, note: F.note.value, history });
    if (!v.ok) return err(v);
    data.items = ed ? calc.replace(data.items, ed.id, v.value) : calc.add(data.items, v.value);
    hideDialogs(); commit();
    toast(ed ? (same ? 'Değişiklik kaydedildi' : 'Değer güncellendi') : state.kind === 'debt' ? 'Borç eklendi' : 'Varlık eklendi');
  });

  // ---- AYARLAR ----
  function renderSettings() {
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, today()) : null;
    $('backup-info').textContent = (age === null ? 'Henüz yedek alınmadı.' : age === 0 ? 'Son yedek: bugün.' : `Son yedek: ${age} gün önce.`) +
      ' Yedek dosyasını Dosyalar\'a veya iCloud Drive\'a kaydedin.';
  }
  $('theme').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    data.settings.theme = b.dataset.v; commit();
  });

  // Dışa aktar: iPhone'da paylaşım menüsü (Dosyalar'a kaydet, AirDrop...), yoksa indirme
  $('export').addEventListener('click', async () => {
    if (!data.items.length && !data.payments.length) return toast('Yedeklenecek veri yok');
    const name = `finans-yedek-${today()}.json`;
    const file = new File([S.toBackup(data, today())], name, { type: 'application/json' });
    const done = () => { data.settings.lastBackup = today(); commit(); toast(`Yedek hazır: ${data.items.length} kalem, ${data.payments.length} ödeme`); };
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); done(); }
      catch (err) { if (err.name !== 'AbortError') toast('Paylaşılamadı: ' + err.message); }
      return;
    }
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    done();
  });
  $('import').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 5e6) return toast('Dosya çok büyük (en çok 5 MB)');
    let r;
    try { r = S.parseBackup(await f.text()); } catch (err) { return toast('Yüklenemedi: ' + err.message); }
    if ((data.items.length || data.payments.length) &&
      !confirm(`Mevcut veriler (${data.items.length} kalem, ${data.payments.length} ödeme) yedektekilerle değiştirilecek. Devam edilsin mi?`)) return;
    change(`${r.items.length} kalem, ${r.payments.length} ödeme yüklendi` + (r.dropped ? ` (${r.dropped} hatalı kayıt atlandı)` : ''),
      () => { data.items = r.items; data.payments = r.payments; });
  });

  $('sample').addEventListener('click', () => {
    const t = today(), cur = thisMonth();
    // Son 12 ayın her birinde 15'inde (bu ay için en geç bugün) bir değer kaydı
    const dates = []; for (let i = 11; i >= 0; i--) { const d = calc.shiftMonth(cur, -i) + '-15'; dates.push(d > t ? t : d); }
    const series = (f) => dates.map((date, i) => ({ date, ...f(i) }));
    const raw = [
      { kind: 'asset', type: 'bank', name: 'Vadesiz hesap', history: series((i) => ({ value: 18000 + i * 1500 + (i % 3) * 700 })) },
      { kind: 'asset', type: 'cash', name: 'Cüzdan', history: [{ date: dates[0], value: 1500 }] },
      { kind: 'asset', type: 'gold', name: 'Gram altın', history: series((i) => ({ qty: 10 + (i >= 6 ? 5 : 0), price: 2600 + i * 60 })) },
      { kind: 'asset', type: 'fx', name: 'Dolar', note: 'Kasada', history: series((i) => ({ qty: 1000, price: 32 + i * 0.4 })) },
      { kind: 'asset', type: 'stock', name: 'Endeks fonu', history: series((i) => ({ value: 20000 + i * 1200 - (i === 7 ? 4000 : 0) })) },
      { kind: 'asset', type: 'vehicle', name: 'Araba', history: series((i) => ({ value: 650000 - i * 5000 })) },
      { kind: 'debt', type: 'loan', name: 'Taşıt kredisi', history: series((i) => ({ value: 180000 - i * 9000 })) },
      { kind: 'debt', type: 'card', name: 'Kredi kartı', history: [{ date: dates[11], value: 7400 }] },
    ];
    const items = raw.map(calc.validateItem).filter((r) => r.ok).map((r) => r.value);
    const pays = [['Kira', 15000, 1], ['Taşıt kredisi taksiti', 9000, 10], ['Elektrik', 900, 20], ['İnternet', 450, 28], ['Telefon', 350, 31]]
      .map(([name, amount, day]) => calc.validatePayment({ name, amount, day, paid: day < Number(t.slice(8)) ? [cur] : [] })).filter((r) => r.ok).map((r) => r.value);
    change(`${items.length} örnek kalem, ${pays.length} örnek ödeme eklendi`, () => { data.items = [...data.items, ...items]; data.payments = [...data.payments, ...pays]; });
  });
  $('wipe').addEventListener('click', () => {
    if (!confirm('Tüm varlıklar, borçlar ve sabit ödemeler silinecek. Devam edilsin mi?')) return;
    change('Tüm veri silindi', () => { data.items = []; data.payments = []; });
  });

  // ---- render ----
  function render() {
    applyTheme(); renderSummary(); renderItems(); renderPays(); renderSettings();
  }
  let raf;
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => state.tab === 'summary' && drawCharts()); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => state.tab === 'summary' && drawCharts());
  // Uygulama arka plandan dönünce (ör. ertesi gün / yeni ay) "bugün", "ödendi" durumlarını tazele
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  render();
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
