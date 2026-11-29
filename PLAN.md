# PLAN v2 — Varlık takibi (2026-11-27) — UYGULANDI 2026-11-29

Kullanıcı kararı: günlük gelir/gider takibi İSTENMİYOR. Uygulama **varlık (net servet) takibi + aylık sabit ödemeler** olacak.
Altyapı korunur: PWA, iOS yerli tasarım, CSP (`connect-src 'none'`), localStorage, tema, service worker, ikonlar, Node testleri.
Kural: kullanıcı 5 saatlik limitin %80'ini geçmek istemiyor → yeni oturumda, kısa bağlamla çalış.

## İsterler
1. **Varlıklar:** ad, tür (Nakit, Banka, Altın, Döviz, Hisse/Fon, Kripto, Gayrimenkul, Araç, Diğer), güncel değer (₺), not.
2. **Borçlar:** kredi, kredi kartı vb.; net servetten düşülür.
3. **Değer geçmişi:** her güncelleme o günün kaydı olarak saklanır (aynı gün tekrar güncellenirse üzerine yazılır).
4. **Özet:** büyük net servet, geçen aya göre değişim (₺ ve %), türe göre halka grafik, son 12 ay net servet çubuk grafiği.
5. **Sabit ödemeler:** ad, tutar, ayın kaçıncı günü; aylık toplam; "bu ay ödendi" işareti; yaklaşan ödeme sırası.
6. **Ayarlar:** tema, JSON yedek dışa/içe aktarma (paylaşım menüsü), tüm veriyi sil.
7. Eski gelir/gider modülü ve CSV kaldırılır; yeni anahtar `ft.v2`, eski veri taşınmaz.

## Varsayımlar (2026-11-29 kararlaştırıldı: elle fiyat, isteğe bağlı miktar × fiyat, tek ₺)
- Fiyatlar **elle** girilir; internetten otomatik kur/altın/hisse fiyatı YOK (gizlilik kuralıyla çelişir, CSP ağı kapatıyor).
- Altın/döviz için isteğe bağlı "miktar × birim fiyat" alanı (ör. 10 gr × 3.000 ₺) — teyit edilecek.
- Tek para birimi ₺.

## Adımlar
1. `js/calc.js` yeniden: varlık/borç doğrulama, `netWorthAt(items, date)`, `monthlyNetWorth(items, endMonth, n)`, `byType`, sabit ödeme `monthTotal`, `upcoming(payments, today)`, `isPaid` + testler
2. `js/store.js`: `ft.v2` şeması + sanitize + testler; `csv.js` sil, JSON yedek
3. `index.html` + `app.js`: sekmeler Özet / Varlıklar / ＋ / Sabit / Ayarlar; ekleme paneli (varlık · borç · sabit ödeme)
4. 393×852 doğrulama, `sw.js` VERSION → v2, commit + push (yayın: https://enesozmekik1.github.io/finans/)
