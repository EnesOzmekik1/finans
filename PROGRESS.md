# PROGRESS

## v2 — Varlık takibi (2026-11-29)
- [x] 1 `calc.js` yeniden: türler, değer kaydı (miktar × fiyat), aynı gün üzerine yazma, `valueAt`, `netWorthAt`, `monthlyNetWorth`, `byType`, `change`; sabit ödeme `monthTotal`, `dueDate` (31 → ay sonu), `upcoming`, `togglePaid`, `paidSummary`
- [x] 2 `store.js`: `ft.v2` şeması, sanitize, JSON yedek (`toBackup` / `parseBackup`); `csv.js` ve testi silindi
- [x] 3 Arayüz: Özet / Varlıklar / ＋ (Varlık · Borç · Sabit ödeme) / Sabit / Ayarlar; `charts.js` çubuk grafiği tek seri + negatif değer destekli
- [x] 4 393×852 açık/koyu doğrulandı: tüm sekmeler, ekleme/güncelleme/silme+geri al, gerçek sola kaydırma, ödendi anahtarı, yedek dışa→içe gidiş dönüşü (DataTransfer ile), yanlış dosya reddi, service worker 12 dosyayı `finans-v2` önbelleğine aldı, konsol hatası yok
- [x] 5 `sw.js` VERSION v2, README, yayın

## v3 — Otomatik güncelleme (2026-11-29)
- [x] Yeni sürüm devralınca sayfa bir kez yenilenir (ilk kurulumda değil); arka plandan dönüşte güncelleme sorulur. Yerelde denendi: yenileme 1 kez, döngü yok, konsol temiz. Yayın `43fbb7b`.

## Sıradaki
- iPhone'da Safari → Paylaş → Ana Ekrana Ekle; gerçek cihazda JSON paylaşım menüsü ve kaydırmayı denemek.
- Not: Eski uygulama ana ekrana eklendiyse güncelleme bir sonraki açılışta gelir; eski gelir/gider verisi görünmez (taşınmıyor, karar).

## v2 doğrulamasında bulunup düzeltilen hatalar
1. `form.name` formun adını döndürüyor, "Ad" alanını değil → tüm alanlar `form.elements` üzerinden (kod incelemesinde, çalıştırmadan önce).
2. Araç rengi (#ff2d55) borç kırmızısıyla karışıyordu → camgöbeği #30b0c7.
3. Varlık/ödeme alt satırları kesiliyordu → "güncelleme …" ve "Her ayın N. günü" kaldırıldı (gün ikonda).
4. Değer geçmişi satırı iki satıra taşıyordu → miktar × fiyat alta küçük yazı.
5. Düzenlemede tutar `48900` görünüyordu → `48.900` (parseAmount geri okuyabiliyor).

## Notlar
- Node: `export PATH=/opt/homebrew/bin:$PATH`; testler `node --test tests/`.
- Önizleme: scratchpad'de küçük Node statik sunucu + `.claude/launch.json` (iş sonunda silindi). Tarayıcı paneli gizliyken ekran görüntüsü 400×300 geliyor; yeniden `resize_window` gerekiyor.

## Benchmark (v2)
| Ölçü | Değer |
|---|---|
| Süre | 15:45 → 15:55 (saat) |
| Kod | ~1430 satır (js+css+html+test; v1: ~1830) |
| Test | 31/31, ~0,12 sn |
| Bulunan/düzeltilen hata | 5 |
| Kullanım (5 saatlik limit) | %9 → ~%27 |

---
## v1 — Gelir/gider (2026-11-27, kullanıcı istemedi, kaldırıldı)
45 test, 7 hata düzeltildi; ayrıntı git geçmişinde (`fb75e24`).
