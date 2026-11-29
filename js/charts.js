/* Canvas grafikleri (halka + çubuk). niceMax/compact/monthLabel saf fonksiyonlar olarak test edilir. */
(function (root) {
  'use strict';

  /** Eksen üst sınırı için "güzel" sayı: 1, 2, 2.5, 5, 10 × 10^k. */
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
    return 10 * p;
  }

  const compact = (n) => (n >= 1e6 ? +(n / 1e6).toFixed(1) + ' Mn' : n >= 1e3 ? +(n / 1e3).toFixed(1) + ' B' : String(Math.round(n)));

  const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const MONTHS_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const monthLabel = (key) => MONTHS[Number(key.slice(5, 7)) - 1];
  const monthLong = (key) => `${MONTHS_LONG[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

  const api = { niceMax, compact, monthLabel, monthLong };

  if (typeof document !== 'undefined') {
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

    function setup(canvas) {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.font = '12px -apple-system, system-ui, sans-serif';
      return { ctx, w, h };
    }

    function empty(ctx, w, h, msg) {
      ctx.fillStyle = css('--label2'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '15px -apple-system, system-ui, sans-serif';
      ctx.fillText(msg, w / 2, h / 2);
    }

    /** Halka grafik. slices: [{value, color}]; ortada centerText; boşsa emptyMsg. */
    api.drawPie = function (canvas, slices, centerText, emptyMsg) {
      const { ctx, w, h } = setup(canvas);
      const total = slices.reduce((a, s) => a + s.value, 0);
      if (!total) return empty(ctx, w, h, emptyMsg || 'Veri yok');
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 2, lw = r * 0.24;
      let a = -Math.PI / 2;
      ctx.lineWidth = lw;
      const gap = slices.length > 1 ? 0.012 : 0;
      for (const s of slices) {
        const d = (s.value / total) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(cx, cy, r - lw / 2, a + gap, a + Math.max(d - gap, gap + 0.001));
        ctx.strokeStyle = s.color; ctx.stroke();
        a += d;
      }
      if (centerText) {
        ctx.fillStyle = css('--label'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '600 17px -apple-system, system-ui, sans-serif';
        ctx.fillText(centerText, cx, cy);
      }
    };

    /** Tek seri çubuk; negatif değerler sıfır çizgisinin altında kırmızı. series: [{label, v}] */
    api.drawBars = function (canvas, series, emptyMsg, active) {
      const { ctx, w, h } = setup(canvas);
      const hi = Math.max(0, ...series.map((s) => s.v)), lo = Math.min(0, ...series.map((s) => s.v));
      if (!hi && !lo) return empty(ctx, w, h, emptyMsg || 'Veri yok');
      const top = hi ? niceMax(hi) : 0, bot = lo ? -niceMax(-lo) : 0, span = top - bot;
      const padL = 40, padB = 20, padT = 6, ph = h - padB - padT, pw = w - padL;
      const yOf = (v) => padT + ((top - v) / span) * ph;
      ctx.strokeStyle = css('--sep'); ctx.fillStyle = css('--label2'); ctx.lineWidth = 1;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of [...new Set([top, 0, bot])]) {
        const y = Math.round(yOf(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w, y); ctx.stroke();
        ctx.fillText((v < 0 ? '−' : '') + compact(Math.abs(v)), padL - 6, y);
      }
      const gw = pw / series.length, bw = Math.min(14, gw * 0.55), rad = Math.min(3, bw / 2), y0 = yOf(0);
      series.forEach((s, i) => {
        const x = padL + gw * i + gw / 2;
        const bh = Math.abs(yOf(s.v) - y0);
        ctx.globalAlpha = active == null || active === i ? 1 : 0.35;
        if (bh > 0) {
          const g = ctx.createLinearGradient(0, s.v < 0 ? y0 : y0 - bh, 0, s.v < 0 ? y0 + bh : y0);
          const c1 = s.v < 0 ? css('--red') : css('--accent'), c2 = s.v < 0 ? css('--orange') : css('--indigo');
          g.addColorStop(0, s.v < 0 ? c1 : c2); g.addColorStop(1, s.v < 0 ? c2 : c1);
          ctx.fillStyle = g; ctx.beginPath();
          const y = s.v < 0 ? y0 : y0 - bh, r = s.v < 0 ? [0, 0, rad, rad] : [rad, rad, 0, 0];
          ctx.roundRect ? ctx.roundRect(x - bw / 2, y, bw, bh, r) : ctx.rect(x - bw / 2, y, bw, bh);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = active === i ? css('--label') : css('--label2'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        if (active === i || series.length <= 6 || i % 2 === (series.length - 1) % 2) ctx.fillText(s.label, x, h - padB + 5);
      });
    };

    /** Çizgi grafik (kredi puanı). points: [{label, v}]; eksen verinin aralığına göre. */
    api.drawLine = function (canvas, points, emptyMsg) {
      const { ctx, w, h } = setup(canvas);
      if (!points.length) return empty(ctx, w, h, emptyMsg || 'Veri yok');
      const vs = points.map((p) => p.v);
      let lo = Math.floor((Math.min(...vs) - 10) / 50) * 50, hi = Math.ceil((Math.max(...vs) + 10) / 50) * 50;
      if (hi === lo) hi = lo + 50;
      const padL = 36, padB = 20, padT = 8, padR = 18, ph = h - padB - padT, pw = w - padL - padR;
      const x = (i) => padL + (points.length === 1 ? pw / 2 : (pw * i) / (points.length - 1));
      const y = (v) => padT + ((hi - v) / (hi - lo)) * ph;
      ctx.strokeStyle = css('--sep'); ctx.fillStyle = css('--label2'); ctx.lineWidth = 1; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of [lo, (lo + hi) / 2, hi]) {
        const yy = Math.round(y(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(w - padR, yy); ctx.stroke();
        ctx.fillText(String(Math.round(v)), padL - 6, yy);
      }
      ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(x(i), y(p.v)) : ctx.moveTo(x(i), y(p.v))));
      ctx.stroke();
      ctx.fillStyle = css('--accent');
      points.forEach((p, i) => { ctx.beginPath(); ctx.arc(x(i), y(p.v), 3.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = css('--label2'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const step = Math.ceil(points.length / 6);
      points.forEach((p, i) => { if ((points.length - 1 - i) % step === 0) ctx.fillText(p.label, x(i), h - padB + 5); });
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).charts = api;
})(typeof window !== 'undefined' ? window : globalThis);
