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

    /** Halka grafik. slices: [{value, color}]; ortada centerText. */
    api.drawPie = function (canvas, slices, centerText) {
      const { ctx, w, h } = setup(canvas);
      const total = slices.reduce((a, s) => a + s.value, 0);
      if (!total) return empty(ctx, w, h, 'Bu ay gider yok');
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

    /** Gruplu çubuk. series: [{label, a, b}] — a=gelir, b=gider */
    api.drawBars = function (canvas, series) {
      const { ctx, w, h } = setup(canvas);
      const max = Math.max(...series.flatMap((s) => [s.a, s.b]));
      if (!max) return empty(ctx, w, h, 'Son 6 ayda kayıt yok');
      const top = niceMax(max), padL = 36, padB = 20, padT = 6, ph = h - padB - padT, pw = w - padL;
      ctx.strokeStyle = css('--sep'); ctx.fillStyle = css('--label2'); ctx.lineWidth = 1;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (let i = 0; i <= 2; i++) {
        const y = Math.round(padT + ph - (ph * i) / 2) + 0.5;
        ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w, y); ctx.stroke();
        ctx.fillText(compact((top * i) / 2), padL - 6, y);
      }
      const gw = pw / series.length, bw = Math.min(12, gw * 0.28), rad = Math.min(3, bw / 2);
      series.forEach((s, i) => {
        const x = padL + gw * i + gw / 2;
        [[s.a, css('--green'), -bw - 1], [s.b, css('--red'), 1]].forEach(([v, c, off]) => {
          const bh = (v / top) * ph;
          if (bh <= 0) return;
          ctx.fillStyle = c; ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(x + off, padT + ph - bh, bw, bh, [rad, rad, 0, 0]) : ctx.rect(x + off, padT + ph - bh, bw, bh);
          ctx.fill();
        });
        ctx.fillStyle = css('--label2'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText(s.label, x, h - padB + 5);
      });
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.FT = root.FT || {}).charts = api;
})(typeof window !== 'undefined' ? window : globalThis);
