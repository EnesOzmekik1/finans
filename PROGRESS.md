# PROGRESS

## Biten
- [x] 1 Plan, ilerleme, wiki proje dosyaları
- [x] 2 Mantık modülleri + testler (45 test)
- [x] 3 PWA kabuğu: index.html (CSP), manifest, sw.js, ikonlar
- [x] 4 iOS tarzı CSS (açık/koyu, safe-area)
- [x] 5 app.js: sekmeler, ekleme paneli, kaydırarak silme + geri al, bütçe, kategori, ayarlar, CSV paylaş
- [x] 6 393×852'de doğrulandı (açık/koyu, tüm sekmeler, akış testleri, service worker 13 dosyayı önbellekledi, konsol hatası yok)
- [x] 7 README

## Sıradaki
- Yayın: GitHub'a yükleme + GitHub Pages (kullanıcının GitHub girişi ve onayı gerekir), sonra iPhone'da "Ana Ekrana Ekle".

## Doğrulamada bulunup düzeltilen hatalar
1. `fill()` iç içe dizileri açmıyordu → günlük liste "[object …]" basıyordu.
2. Boş çubuk grafikte yanlış mesaj.
3. Gider kategorisi "Kira" yeşil çıkıyordu (yeşil = gelir) → palet sırası.
4. Kaydırma katmanının kırmızısı köşelerden sızıyordu.
5. Tutar alanı ortalanmıyordu → genişlik rakam sayısına göre.
6. Bütçe çubuğu görünmüyordu (`span` → `display:block`).
7. `1.000` 1 TL sayılıyordu → binlik ayraç desteği + test.

## Notlar
- Node: `export PATH=/opt/homebrew/bin:$PATH`; testler `node --test tests/`.
- CSP `form-action 'none'` doğrulamada işe yaradı: JS yüklenmeden gönderilen form, verileri URL'ye koyamadı.

## Benchmark
| Ölçü | Değer |
|---|---|
| Süre (kod başlangıç → bitiş) | 13:12 → 13:20 ≈ 8 dk |
| Kod | ~1830 satır (js ~1000, test ~400, html/css ~430) |
| Test | 45/45, ~0,12 sn |
| Bulunan/düzeltilen hata | 7 (6'sı tarayıcı doğrulamasında, 1'i birim testte) |
