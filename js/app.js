/* Arayüz: sekmeler, paneller, liste, kaydırma. Hesaplama calc/csv/store modüllerinde. */
(function () {
  'use strict';
  const { calc, csv, store: S, charts } = window.FT;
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
  const state = { month: calc.monthKey(today()), tab: 'summary', type: '', editing: null, sType: 'expense', sCat: null, lastCat: {} };

  // ---- biçimlendirme ----
  const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
  const money0 = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
  const fmt = (n) => money.format(n);
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
  const dayFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
  function dayLabel(d) {
    const diff = calc.daysBetween(d, today());
    if (diff === 0) return 'Bugün';
    if (diff === 1) return 'Dün';
    const [y, m, dd] = d.split('-').map(Number);
    return dayFmt.format(new Date(y, m - 1, dd)) + (y !== new Date().getFullYear() ? ' ' + y : '');
  }
  const catOf = (id) => data.categories.find((c) => c.id === id) || { id, name: 'Silinmiş', color: '#8e8e93', kind: 'expense' };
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
  const ico = (c) => h('span', { class: 'ico', style: { background: c.color }, 'aria-hidden': 'true' }, initial(c.name));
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

  function commit() {
    if (!st.save(data)) toast('Kaydedilemedi: depolama dolu veya kapalı. CSV ile yedek alın.');
    render();
  }

  // ---- tema ----
  function applyTheme() {
    const t = data.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    setSeg($('theme'), t);
  }

  // ---- ay başlığı ----
  function renderMonths() {
    for (const el of document.querySelectorAll('[data-month]')) {
      fill(el,
        h('button', { class: 'chev', 'aria-label': 'Önceki ay', onclick: () => setMonth(calc.shiftMonth(state.month, -1)) }, '‹'),
        h('button', { class: 'lbl', 'aria-label': 'Bu aya dön', onclick: () => setMonth(calc.monthKey(today())) }, charts.monthLong(state.month)),
        h('button', { class: 'chev', 'aria-label': 'Sonraki ay', onclick: () => setMonth(calc.shiftMonth(state.month, 1)) }, '›'));
    }
  }
  const setMonth = (m) => { state.month = m; render(); };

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
  const sum = () => calc.summarize(data.transactions, state.month);

  function budgetLine(r) {
    const pct = Math.round(r.ratio * 100);
    return r.level === 'over' ? `%${pct} · ${fmt(-r.remaining)} aşıldı` : `%${pct} · ${fmt(r.remaining)} kaldı`;
  }

  function renderSummary() {
    const s = sum();
    $('net-label').textContent = charts.monthLong(state.month) + ' neti';
    $('net').textContent = (s.net < 0 ? '−' : '') + fmt(Math.abs(s.net));
    $('net').className = 'big' + (s.net < 0 ? ' neg' : '');
    $('inc').textContent = fmt(s.income);
    $('exp').textContent = fmt(s.expense);

    const items = calc.budgetReport(data.transactions, state.month, data.budgets)
      .filter((r) => r.level === 'warn' || r.level === 'over')
      .map((r) => h('button', { class: 'cell notice', onclick: () => showTab('budget') },
        h('span', { class: 'ic', style: { background: r.level === 'over' ? 'var(--red)' : 'var(--orange)' } }, '!'),
        h('span', {}, `${catOf(r.category).name}: ${r.level === 'over' ? 'limit aşıldı' : "limitin %80'i geçildi"}`, h('small', {}, budgetLine(r)))));
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, today()) : null;
    if (data.transactions.length >= 10 && (age === null || age > 30))
      items.push(h('button', { class: 'cell notice', onclick: () => showTab('settings') },
        h('span', { class: 'ic', style: { background: 'var(--accent)' } }, 'i'),
        h('span', {}, 'Yedek almayı unutma', h('small', {}, age === null ? 'Henüz hiç yedek alınmadı' : `Son yedek ${age} gün önce`))));
    fill($('notices'), items.length ? h('div', { class: 'group' }, items) : null);

    const slices = s.byCategory.map((x) => ({ value: x.total, color: catOf(x.category).color, name: catOf(x.category).name, share: x.share }));
    fill($('legend'), slices.map((x) => h('li', {}, dot(x.color), x.name, h('span', { class: 'v' }, fmt(x.value)), h('span', { class: 'p' }, '%' + Math.round(x.share * 100)))));
    $('legend').hidden = !slices.length;
    if (state.tab === 'summary') drawCharts();
  }

  function drawCharts() {
    const s = sum();
    charts.drawPie($('pie'), s.byCategory.map((x) => ({ value: x.total, color: catOf(x.category).color })), money0.format(s.expense));
    charts.drawBars($('bars'), calc.monthlySeries(data.transactions, state.month, 6).map((m) => ({ label: charts.monthLabel(m.month), a: m.income, b: m.expense })));
  }

  // ---- İŞLEMLER ----
  const MAX_ROWS = 300;
  function renderList() {
    const rows = calc.sortTx(calc.filterTx(data.transactions, {
      month: $('f-scope').value === 'all' ? '' : state.month, type: state.type, category: $('f-cat').value, q: $('q').value,
    }, data.categories));
    const net = calc.round2(rows.reduce((a, t) => a + (t.type === 'income' ? t.amount : -t.amount), 0));
    $('meta').textContent = rows.length ? `${rows.length} işlem · net ${signed(net)}` + (rows.length > MAX_ROWS ? ` · ilk ${MAX_ROWS} gösteriliyor` : '') : '';
    if (!rows.length) {
      return fill($('list'), data.transactions.length
        ? h('div', { class: 'empty' }, h('b', {}, 'Sonuç yok'), 'Aramayı veya filtreleri değiştirin.')
        : h('div', { class: 'empty' }, h('b', {}, 'Henüz işlem yok'), 'Eklemek için alttaki + düğmesine dokunun.'));
    }
    fill($('list'), calc.groupByDay(rows.slice(0, MAX_ROWS)).map((g) => [
      h('h3', { class: 'day' }, h('span', {}, dayLabel(g.date)), h('span', {}, signed(g.net))),
      h('div', { class: 'group' }, g.items.map((t) => {
        const c = catOf(t.category);
        return h('div', { class: 'swipe', 'data-id': t.id },
          h('button', { class: 'del', tabindex: '-1', 'aria-hidden': 'true' }, 'Sil'),
          h('button', { class: 'front', 'aria-label': `${c.name}, ${t.note ? t.note + ', ' : ''}${signed(t.type === 'income' ? t.amount : -t.amount)}. Düzenlemek için dokunun.` },
            ico(c),
            h('span', { class: 'tx-main' }, h('b', {}, c.name), t.note ? h('small', {}, t.note) : null),
            h('span', { class: 'amt' + (t.type === 'income' ? ' pos' : '') }, signed(t.type === 'income' ? t.amount : -t.amount))));
      })),
    ]));
  }

  function renderFilterCats() {
    const sel = $('f-cat'), keep = sel.value;
    fill(sel, h('option', { value: '' }, 'Tüm kategoriler'),
      data.categories.map((c) => h('option', { value: c.id }, c.name + (c.kind === 'income' ? ' (gelir)' : ''))));
    sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '';
  }

  $('q').addEventListener('input', renderList);
  $('f-cat').addEventListener('change', renderList);
  $('f-scope').addEventListener('change', renderList);
  $('f-type').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.type = b.dataset.v; setSeg($('f-type'), state.type); renderList();
  });

  function deleteTx(id) {
    const tx = data.transactions.find((t) => t.id === id); if (!tx) return;
    data.transactions = calc.removeTx(data.transactions, id);
    commit();
    toast('İşlem silindi', { label: 'Geri al', fn: () => { data.transactions = calc.addTx(data.transactions, tx); commit(); } });
  }

  // ---- sola kaydırarak silme ----
  const OPEN = 88;
  let drag = null, open = null, justDragged = false;
  const setX = (row, x) => { row.classList.toggle('reveal', !!x); row.querySelector('.front').style.transform = x ? `translateX(${x}px)` : ''; };
  const closeOpen = () => { if (open) { setX(open, 0); open = null; } };

  $('list').addEventListener('pointerdown', (e) => {
    const front = e.target.closest('.front'); if (!front) return;
    const row = front.parentElement;
    if (open && open !== row) closeOpen();
    drag = { row, x0: e.clientX, y0: e.clientY, base: open === row ? -OPEN : 0, x: 0, active: false, id: e.pointerId };
  });
  $('list').addEventListener('pointermove', (e) => {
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
    if (x < -row.clientWidth * 0.55) { setX(row, -row.clientWidth); open = null; setTimeout(() => deleteTx(row.dataset.id), 180); }
    else if (x < -OPEN / 2) { setX(row, -OPEN); open = row; }
    else { setX(row, 0); if (open === row) open = null; }
  }
  $('list').addEventListener('pointerup', endDrag);
  $('list').addEventListener('pointercancel', endDrag);
  $('list').addEventListener('click', (e) => {
    if (justDragged) return;
    const row = e.target.closest('.swipe'); if (!row) return;
    if (e.target.closest('.del')) { open = null; return deleteTx(row.dataset.id); }
    if (open === row) return closeOpen();
    closeOpen();
    const tx = data.transactions.find((t) => t.id === row.dataset.id);
    if (tx) openSheet(tx);
  });

  // ---- İŞLEM PANELİ ----
  const sheet = $('sheet');
  let lastFocus = null;
  function showDialog(el) {
    lastFocus = document.activeElement;
    $('scrim').hidden = false; el.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function hideDialogs() {
    $('scrim').hidden = true; sheet.hidden = true; $('mini').hidden = true;
    document.body.style.overflow = '';
    if (document.activeElement) document.activeElement.blur();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('scrim').addEventListener('click', hideDialogs);
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', hideDialogs));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('scrim').hidden) hideDialogs(); });

  function sheetTitle() {
    $('sheet-title').textContent = state.editing ? 'İşlemi düzenle' : state.sType === 'income' ? 'Yeni gelir' : 'Yeni gider';
  }
  function renderChips() {
    const cats = data.categories.filter((c) => c.kind === state.sType);
    if (!cats.some((c) => c.id === state.sCat)) state.sCat = cats.some((c) => c.id === state.lastCat[state.sType]) ? state.lastCat[state.sType] : null;
    fill($('s-cats'), cats.map((c) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(c.id === state.sCat),
      onclick: () => { state.sCat = c.id; renderChips(); },
    }, dot(c.color), c.name)));
  }
  function openSheet(tx) {
    state.editing = tx ? tx.id : null;
    state.sType = tx ? tx.type : state.sType;
    state.sCat = tx ? tx.category : null;
    setSeg($('s-type'), state.sType); renderChips(); sheetTitle();
    sheet.amount.value = tx ? String(tx.amount).replace('.', ',') : '';
    sheet.date.value = tx ? tx.date : today();
    sheet.note.value = tx ? tx.note : '';
    $('s-err').textContent = '';
    $('s-del-wrap').hidden = !tx;
    sizeAmount();
    showDialog(sheet);
    if (!tx) sheet.amount.focus();
  }
  // Tutar alanı yazılan rakam kadar genişler; böylece "₺" ile birlikte ortada kalır
  function sizeAmount() { sheet.amount.style.width = ((sheet.amount.value || '0').length + 0.6) + 'ch'; }
  sheet.amount.addEventListener('input', sizeAmount);
  $('add').addEventListener('click', () => openSheet(null));
  $('s-type').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    state.sType = b.dataset.v; setSeg($('s-type'), state.sType); renderChips(); sheetTitle();
  });
  $('s-del').addEventListener('click', () => { const id = state.editing; hideDialogs(); deleteTx(id); });
  sheet.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = calc.validateTx({ type: state.sType, amount: sheet.amount.value, category: state.sCat, date: sheet.date.value, note: sheet.note.value });
    if (!v.ok) { $('s-err').textContent = v.errors.join(' · '); return; }
    const tx = v.value, wasEdit = !!state.editing;
    data.transactions = wasEdit ? calc.updateTx(data.transactions, state.editing, tx) : calc.addTx(data.transactions, tx);
    state.lastCat[tx.type] = tx.category;
    state.month = calc.monthKey(tx.date);
    hideDialogs(); commit();
    const r = tx.type === 'expense' && calc.budgetReport(data.transactions, state.month, data.budgets).find((x) => x.category === tx.category);
    if (r && (r.level === 'warn' || r.level === 'over')) toast(`${catOf(tx.category).name}: ${budgetLine(r)}`);
    else toast(wasEdit ? 'Değişiklik kaydedildi' : 'Kaydedildi');
  });

  // ---- KÜÇÜK PANEL (bütçe limiti, kategori) ----
  let miniSave = null;
  function openMini(title, body, onSave) {
    $('mini-title').textContent = title;
    fill($('mini-body'), body);
    miniSave = onSave;
    showDialog($('mini'));
  }
  $('mini').addEventListener('submit', (e) => { e.preventDefault(); if (miniSave && miniSave() !== false) hideDialogs(); });
  const miniErr = () => h('p', { class: 'err', id: 'mini-err', role: 'alert' });
  const showMiniErr = (m) => { $('mini-err').textContent = m; return false; };

  function editBudget(c) {
    const input = h('input', { inputmode: 'decimal', placeholder: 'Limit yok', autocomplete: 'off', value: data.budgets[c.id] ? String(data.budgets[c.id]).replace('.', ',') : '' });
    openMini(c.name, [
      h('div', { class: 'group' }, h('label', { class: 'cell' }, h('span', {}, 'Aylık limit (₺)'), input)),
      h('p', { class: 'mini-note' }, 'Boş bırakırsanız limit kaldırılır.'), miniErr(),
    ], () => {
      const raw = input.value.trim();
      if (!raw) delete data.budgets[c.id];
      else {
        const v = calc.parseAmount(raw);
        if (!(v > 0)) return showMiniErr('Sıfırdan büyük bir tutar girin');
        data.budgets[c.id] = calc.round2(v);
      }
      commit();
    });
    input.focus();
  }

  function editCategory(c) {
    const isNew = !c;
    let kind = c ? c.kind : 'expense', color = c ? c.color : S.colorAt(data.categories.length);
    const name = h('input', { placeholder: 'Örn. Spor', maxlength: '40', autocomplete: 'off', value: c ? c.name : '' });
    const kindSeg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Tür' },
      h('button', { type: 'button', 'data-v': 'expense' }, 'Gider'), h('button', { type: 'button', 'data-v': 'income' }, 'Gelir'));
    setSeg(kindSeg, kind);
    kindSeg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { kind = b.dataset.v; setSeg(kindSeg, kind); } });
    const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Renk' });
    const drawSw = () => fill(sw, S.PALETTE.map((p) => h('button', { type: 'button', role: 'radio', 'aria-label': p, 'aria-checked': String(p === color), style: { background: p }, onclick: () => { color = p; drawSw(); } })));
    drawSw();
    openMini(isNew ? 'Yeni kategori' : 'Kategori', [
      h('div', { class: 'group' }, h('label', { class: 'cell' }, h('span', {}, 'Ad'), name)),
      isNew ? h('div', { class: 'group pad', style: { 'margin-top': '16px' } }, kindSeg) : null,
      h('div', { class: 'group pad', style: { 'margin-top': '16px' } }, sw),
      miniErr(),
      isNew ? null : h('div', { class: 'group', style: { 'margin-top': '18px' } },
        h('button', { type: 'button', class: 'cell danger center', onclick: () => deleteCategory(c) }, 'Kategoriyi sil')),
    ], () => {
      const n = name.value.trim().slice(0, 40);
      if (!n) return showMiniErr('Ad boş olamaz');
      if (data.categories.some((x) => x !== c && x.kind === kind && x.name.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'))) return showMiniErr('Bu adda kategori zaten var');
      if (isNew) data.categories.push({ id: calc.makeId(), name: n, kind, color });
      else Object.assign(c, { name: n, color });
      commit();
    });
    if (isNew) name.focus();
  }

  function deleteCategory(c) {
    const same = data.categories.filter((x) => x.kind === c.kind && x !== c);
    const target = same.find((x) => x.id.startsWith('other')) || same[0];
    if (!target) return showMiniErr('Bu türde en az bir kategori kalmalı');
    const n = data.transactions.filter((t) => t.category === c.id).length;
    if (!confirm(`"${c.name}" silinsin mi?` + (n ? `\n${n} işlem "${target.name}" kategorisine taşınacak.` : ''))) return;
    data.transactions = calc.reassign(data.transactions, c.id, target.id);
    data.categories = data.categories.filter((x) => x !== c);
    delete data.budgets[c.id];
    hideDialogs(); commit();
  }

  // ---- BÜTÇE ----
  function renderBudgets() {
    const rep = new Map(calc.budgetReport(data.transactions, state.month, data.budgets).map((r) => [r.category, r]));
    const spent = new Map(sum().byCategory.map((x) => [x.category, x.total]));
    fill($('budgets'), data.categories.filter((c) => c.kind === 'expense').map((c) => {
      const r = rep.get(c.id), sp = spent.get(c.id) || 0;
      return h('button', { class: 'cell bud', onclick: () => editBudget(c) },
        h('span', { class: 'top' }, ico(c), h('span', { class: 'nm' }, c.name),
          h('span', { class: 'val' }, r ? `${money0.format(r.spent)} / ${money0.format(r.limit)}` : sp ? money0.format(sp) : 'Limit yok'),
          h('span', { class: 'chev-r', 'aria-hidden': 'true' }, '›')),
        r ? h('span', { class: 'meter ' + r.level }, h('i', { style: { width: Math.min(r.ratio, 1) * 100 + '%' } })) : null,
        r ? h('small', { class: r.level }, budgetLine(r)) : null);
    }));
  }

  // ---- AYARLAR ----
  function renderSettings() {
    fill($('cats'),
      data.categories.map((c) => h('button', { class: 'cell', style: { '--inset': '58px' }, onclick: () => editCategory(c) },
        ico(c), h('span', { style: { flex: '1' } }, c.name),
        h('span', { class: 'val', style: { color: 'var(--label2)', 'font-size': '15px' } }, c.kind === 'income' ? 'Gelir' : 'Gider'),
        h('span', { class: 'chev-r', 'aria-hidden': 'true' }, '›'))),
      h('button', { class: 'cell link', onclick: () => editCategory(null) }, 'Kategori ekle'));
    const lb = data.settings.lastBackup, age = lb ? calc.daysBetween(lb, today()) : null;
    $('backup-info').textContent = age === null ? 'Henüz yedek alınmadı.' : age === 0 ? 'Son yedek: bugün.' : `Son yedek: ${age} gün önce.`;
  }
  $('theme').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    data.settings.theme = b.dataset.v; commit();
  });

  // CSV dışa aktar: iPhone'da paylaşım menüsü (Dosyalar'a kaydet, AirDrop...), yoksa indirme
  $('export').addEventListener('click', async () => {
    if (!data.transactions.length) return toast('Dışa aktarılacak işlem yok');
    const name = `finans-${today()}.csv`;
    const text = csv.toCSV(calc.sortTx(data.transactions, 'date', 'asc'), data.categories);
    const file = new File([text], name, { type: 'text/csv' });
    const done = () => { data.settings.lastBackup = today(); commit(); toast(`${data.transactions.length} işlem dışa aktarıldı`); };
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
    const r = csv.importCSV(await f.text(), data.categories, data.transactions, (i) => S.colorAt(i));
    data.categories.push(...r.newCategories);
    data.transactions = [...data.transactions, ...r.transactions];
    if (r.transactions.length) state.month = calc.monthKey(calc.sortTx(r.transactions)[0].date);
    commit();
    const e0 = r.errors[0];
    toast(`${r.transactions.length} işlem eklendi` + (r.skipped ? `, ${r.skipped} tekrar atlandı` : '') +
      (r.errors.length ? `, ${r.errors.length} hatalı satır (satır ${e0.line}: ${e0.msg})` : ''));
  });

  $('sample').addEventListener('click', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cur = calc.monthKey(today()), out = [];
    const exp = [['food', 40, 400, 'Market'], ['transport', 20, 150, ''], ['bills', 80, 500, 'Elektrik'], ['fun', 30, 300, 'Sinema'], ['shopping', 50, 700, ''], ['health', 30, 250, 'Eczane']];
    for (let i = 5; i >= 0; i--) {
      const m = calc.shiftMonth(cur, -i), lastDay = i === 0 ? Number(today().slice(8)) : 28;
      const day = (n) => `${m}-${String(Math.min(lastDay, Math.max(1, n))).padStart(2, '0')}`;
      out.push({ type: 'income', amount: 32000 + Math.round(rnd() * 2000), category: 'salary', date: day(1), note: '' });
      out.push({ type: 'expense', amount: 12000, category: 'rent', date: day(3), note: '' });
      if (rnd() < 0.5) out.push({ type: 'income', amount: 1000 + Math.round(rnd() * 3000), category: 'extra', date: day(15), note: 'Serbest iş' });
      for (const [c, lo, hi, note] of exp) for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++)
        out.push({ type: 'expense', amount: Math.round((lo + rnd() * (hi - lo)) * 100) / 100, category: c, date: day(1 + Math.floor(rnd() * 28)), note });
    }
    const ids = new Set(data.categories.map((c) => c.id));
    const ok = out.map((t) => calc.validateTx(t)).filter((r) => r.ok && ids.has(r.value.category)).map((r) => r.value);
    data.transactions = [...data.transactions, ...ok];
    if (ids.has('food') && !data.budgets.food) data.budgets.food = 1500;
    if (ids.has('fun') && !data.budgets.fun) data.budgets.fun = 1000;
    state.month = cur; commit(); toast(`${ok.length} örnek işlem eklendi`);
  });
  $('wipe').addEventListener('click', () => {
    if (!confirm('Tüm işlemler, kategoriler ve bütçeler silinecek. Bu geri alınamaz. Devam edilsin mi?')) return;
    const theme = data.settings.theme;
    data = S.defaults(); data.settings.theme = theme;
    commit(); toast('Tüm veri silindi');
  });

  // ---- render ----
  function render() {
    applyTheme(); renderMonths(); renderSummary(); renderFilterCats(); renderList(); renderBudgets(); renderSettings();
  }
  let raf;
  window.addEventListener('resize', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => state.tab === 'summary' && drawCharts()); });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => state.tab === 'summary' && drawCharts());
  // Uygulama arka plandan dönünce (ör. ertesi gün) "Bugün/Dün" etiketlerini tazele
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  render();
  if (!persistent) toast('Tarayıcı depolaması kapalı: veriler sayfa kapanınca kaybolur.');

  // Çevrimdışı çalışma: yalnızca HTTPS'te (yerel geliştirmede eski önbellek karışmasın diye ?sw=1 ile)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1/.test(location.search))) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
