# PROGRESS

## v2 — Varlık takibi (2026-11-29)
- [x] 1 `calc.js` yeniden: türler, değer kaydı (miktar × fiyat), aynı gün üzerine yazma, `valueAt`, `netWorthAt`, `monthlyNetWorth`, `byType`, `change`; sabit ödeme `monthTotal`, `dueDate` (31 → ay sonu), `upcoming`, `togglePaid`, `paidSummary`
- [x] 2 `store.js`: `ft.v2` şeması, sanitize, JSON yedek (`toBackup` / `parseBackup`); `csv.js` ve testi silindi
- [x] 3 Arayüz: Özet / Varlıklar / ＋ (Varlık · Borç · Sabit ödeme) / Sabit / Ayarlar; `charts.js` çubuk grafiği tek seri + negatif değer destekli
- [x] 4 393×852 açık/koyu doğrulandı: tüm sekmeler, ekleme/güncelleme/silme+geri al, gerçek sola kaydırma, ödendi anahtarı, yedek dışa→içe gidiş dönüşü (DataTransfer ile), yanlış dosya reddi, service worker 12 dosyayı `finans-v2` önbelleğine aldı, konsol hatası yok
- [x] 5 `sw.js` VERSION v2, README, yayın

## v3 — Otomatik güncelleme (2026-11-29)
- [x] Yeni sürüm devralınca sayfa bir kez yenilenir (ilk kurulumda değil); arka plandan dönüşte güncelleme sorulur. Yerelde denendi: yenileme 1 kez, döngü yok, konsol temiz. Yayın `43fbb7b`.

## v4 — Kartlar + kur (2026-11-29)
- [x] calc: ₺/$ (`toTry`, `parseRate`), kart (`validateCard`, `utilization`, `utilLevel`, `payDownTo`, `nextClose`, `onTimeStreak`, `avgAgeYears`), puan (`validateScore`); eski "Kredi kartı" borç türü gizli ama geçerli
- [x] store: `cards`, `scores`, `settings.rate/rateDate/rateSrc`; v2 verisi sorunsuz yüklenir; yedek kart+puan içerir
- [x] Arayüz: Kartlar sekmesi, ₺/$ seçimi, Ayarlar Özet'in sağ üstünde, kur satırı + "Kuru güncelle", puan çizgi grafiği
- [x] CSP `connect-src https://open.er-api.com`; başka site engelli (denendi)
- [x] 393×852 açık/koyu doğrulandı: kart ekleme/hata, ₺ kart, $ varlık, elle kur, internetten kur (50,79), ödendi anahtarı, konsol temiz; 45 test
- Düzeltilen: güneşe benzeyen dişli → "Ayarlar" yazısı; ABD kartları üstte; uzun tarih satırı kısaltıldı; ödenmiş kartta sonraki ayın son ödeme günü; puan grafiğinde son etiket kesiliyordu; koyu temada seçili segment görünmüyordu; kur 4 hane gösteriliyordu → 2.

## v5 — Piyasa (2026-11-29)
- [x] Piyasa sekmesi: USD, EUR, gram ve çeyrek altın, BIST 100 (finans.truncgil.com/v4/today.json, yalnızca düğmeyle); son fiyatlar saklanır; dolar kurunu da günceller. S&P500 yok (kullanıcı: "sadece BIST 100 yeterli").
- [x] Alt menü: Özet · Varlıklar · ＋ · Kartlar · Piyasa; Sabit ödemeler Kartlar'ın üstündeki bağlantıdan.
- [x] Canlı çekim tarayıcıda denendi (5 satır, kur 50,78), açık/koyu 393×852; 47 test. Düzeltilen: piyasa tutarları sağa yaslanmıyordu.

## v6 — Daha canlı arayüz (2026-11-29)
- [x] Kullanıcı telefonda denedi ("iyi"); "göze hitap eden" arayüz istedi.
- [x] Özet: renkli degrade net servet kartı (eksi ise kırmızı-turuncu), sayılar yumuşak sayarak değişir, Özet'te yatay piyasa şeridi (dolar, euro, gram altın, BIST).
- [x] Kredi kartları gerçek kart görünümünde (karta özel degrade, gölge); piyasada renkli ikonlar; sekme geçiş animasyonu, dokununca küçülme; çubuk grafikte degrade. Hareket azaltma ayarına uyar.
- [x] 393×852 açık/koyu doğrulandı, kartlarda kaydırarak silme çalışıyor, konsol temiz; 47 test. Düzeltilen: değişimde çift işaret (▲ +), şeritte dolar yuvarlanıyordu, kart önerisi iki satıra taşıyordu.

## v7 — Takvim hatırlatıcıları + ürün cilası (2026-11-29)
- [x] Bildirim: iOS web uygulaması kapalıyken zamanlı bildirim gönderemez (sunucu gerekir); kullanıcı "takvime aktar"ı seçti. `buildICS`: her ay tekrarlayan tüm gün etkinlikleri (RRULE, 29–31 için BYSETPOS=-1), bir gün önce ve o gün 09:00 uyarısı, RFC 5545 kaçış ve 75 bayt katlama. Sabit ödemeler + kart son ödeme + hesap kesim.
- [x] Göz düğmesi (tutarları bulanıklaştır, kalıcı), ilk açılış ekranı, Varlıklar dağılım özeti, son 12 ay grafiğinde dokunarak ay seçme.
- [x] 393×852 açık/koyu doğrulandı; takvim paylaşımı sahte `navigator.share` ile denendi (11 etkinlik, 22 uyarı); 51 test. Gerçek iPhone'da Takvim'e ekleme denenmedi.

## v8 — Yeni logo + küçük simgeler (2026-11-29)
- [x] Uygulama simgesi: net servet kartıyla aynı degrade (mavi→çivit→mor), ışık haleleri, yükselen üç çubuk + uçlu büyüme çizgisi (`tools/icons.js`, kütüphanesiz). Maskable güvenli alanda.
- [x] Tür simgeleri (24×24 çizgi SVG): nakit, banka, altın, döviz, hisse, kripto, ev, araba, diğer, kredi, kart, borç; piyasada altın/çeyrek/BIST, kart adlarında kart simgesi, ekleme panelinde tür çiplerinde.
- [x] Düzeltilen: SVG daire tanımında ilk rakam kesiliyordu (döviz/nakit simgesi bozuktu). 393×852 açık/koyu doğrulandı; 51 test.

## v9 — Kredi, hedef, aylık özet, harcamalar (2026-11-29)
- [x] Kredi: annüite ödeme planı (vergiler faize eklenir; KKDF/BSMV varsayılanı arama özetinden, değiştirilebilir), 3 teklif karşılaştırma, takip (vadesi gelen taksit ödenmiş sayılır), net servete ve takvime yansır.
- [x] Hedefler (net / varlık / borçsuz), aylık özet kartı, ＋ seçim ekranı.
- [x] Harcamalar sayfası (Sabit ödemeler altına): elle ekleme, CSV ekstre (Chase tarzı ve TR noktalı virgüllü denendi), yinelenen engeli, ay seçimi.
- [x] Düzeltilen: Türkçe küçültmede MIGROS → mıgros eşleşmiyordu (ı→i); hedef testinde yanlış beklenti; kredi sayfası başlığı taşıyordu.
- [x] 393×852 açık/koyu; tarayıcıda akışlar denendi; 62 test.
- Sınır: PDF/Excel ekstre okunmuyor (yalnızca CSV).

## v10 — Alacak + kullanılabilir limit (2026-11-29)
- [x] "Alacak" varlık türü (kişi simgesi). Kartta "Kullanılabilir limit" alanı: borç = limit − kullanılabilir, düzenlemede geri doldurulur, büyükse hata; kartta "Kullanılabilir" satırı. Tarayıcıda denendi (₺2.500 alacak, 50.000/42.300 → 7.700 borç, net −5.200); 63 test.

## v11 — Gelirler + aylık rapor (2026-11-29)
- [x] Düzenli gelir (validatePayment + para birimi; alındı ayları), ek gelir (INC_CATS), `monthReport` (gider = harcama + sabit + o ayın taksitleri; geçmiş ayda yalnızca alınan düzenli gelir), `reportCSV` (; ayraç, BOM).
- [x] Alt menü: Özet · Varlıklar · ＋ · Kartlar · Bütçe (Piyasa Özet şeridinden). ＋ seçimine Düzenli gelir / Ek gelir.
- [x] Tarayıcıda denendi: ek/düzenli gelir ekleme, rapor paylaşımı (sahte share), ay geçişi, açık/koyu; 66 test. Düzeltilen: "%-20" metni, gider tutarları hizası, geçmiş ayda alınmamış gelirin sayılması, aşırı oran metni.

## v12 — Borç kapatma planı (2026-11-29)
- [x] `payoffPlan`: aylık faiz → her karta asgari (faiz + %1) → kalan bütçe sıradaki hedefe; avalanche / snowball; yetersiz bütçede gereken tutar. Kart faizi (ABD APR/12, TR aylık) isteğe bağlı; ayarlar para birimi başına saklanır.
- [x] Tarayıcıda denendi ($1.340, $600/ay → 3 ay, $45 faiz; APR dönüşümü); 71 test. Düzeltilen: test beklentisi (asgari ödeme unutulmuştu), gereksiz firstMin satırı, yukarı yuvarlamadan $601 toplamı.

## v13 — Kartı puan için aktif tut (2026-11-29)
- [x] `cycleOf`, `cycleSpend`, `keepStatus` (ok / none / urgent ≤7 gün); kart `keep`, harcama `card`. Kart satırında dönem harcaması ve "＋ Harcama", Özet uyarısı, ekstre yüklemede kart seçimi, takvimde kesim−5 gün hatırlatması.
- [x] Tarayıcıda denendi (Discover kesime 3 gün: uyarı → harcama ekleyince kalktı); 72 test. Düzeltilen: ek gelir kaydına harcamanın `card` alanı sızıyordu.

## v14 — Tahmin, kategori limitleri, abonelikler (2026-11-30)
- [x] Araştırma (arama özeti): Rocket Money/Copilot abonelik takibi, Simplifi nakit akışı tahmini, BudgetCat7/YNAB kategori limiti, BudgetAlly deneme bitiş uyarısı.
- [x] calc + testler (75/75): `subsSummary` (abonelik, deneme ≤3 gün), `categoryBudgets` (ok/warn ≥%80/over), `forecast` (günlük harcanabilir, ay sonu tahmini); sabit ödemeye `sub`, `trial`.
- [x] Arayüz: Bütçe'de "Bugün harcayabileceğin" + ay sonu tahmini, kategori limitleri (satırda düzenlenir, prompt yok), Sabit'te abonelik özeti ve etiketi, formda Abonelik + Deneme bitişi, Özet uyarıları. Tarayıcıda açık/koyu doğrulandı; 76 test.
- Düzeltilen: ay sonu net iki satıra kırılıyordu; örnek deneme tarihi ay sonunda geçmişe düşüyordu (gerçek tarih aritmetiği); prompt() yerine satır içi giriş.

## v15 — İyileştirme turu 1 (2026-11-30)
- [x] Varlık "Fiyat kaynağı" (GRA/ÇEYREK/USD/EUR, yalnızca ₺ ve miktarlı): fiyat çekince `revalue` ile o günün kaydı (canlı veriyle denendi: 15 gr → ₺89.462,85).
- [x] Yedek tercihleri taşır (limitler, borç planı, kur) — uygulama silinip eklenince kaybolmasın.
- [x] Özet'te "Bugün harcayabileceğin". 78 test.

## v16 — İyileştirme turu 2 (2026-11-30)
- [x] Şifre kilidi (hashPin: SHA-256 × 1000, tuz; kilit ekranı tuş takımı; unutursa tüm veriyi silme yolu); net servet $ gösterimi. Tarayıcıda denendi; 80 test.

## v17 — İyileştirme turu 3 (2026-11-30)
- [x] Özet'te "Hızlı harcama" (tutar + kategoriye dokun; Enter → Diğer). Gizleme kapsamı: kart kullanılabilir satırı, limit kutuları, ödeme planı, teklif kartları, harcama lejantı. Tarayıcıda denendi; 80 test.

## v18 — İyileştirme turu 4: kod incelemesi (2026-11-30)
- [x] calc/app/store üzerinde doğruluk incelemesi → 8 bulgu, hepsi düzeltildi ve tarayıcıda denendi:
  1. Yeni harcama son düzenlenen kartın $ birimini devralıyordu (önemli). 2. Kart dönem harcaması ₺ ile $'ı topluyordu (önemli).
  3. Kilit, açıldıktan hemen sonra sahte görünürlük olayıyla yeniden kilitlenebiliyordu. 4. crypto.subtle yoksa şifre ekranı kilitli kalıyordu.
  5. Vadesi bugün olan taksit ödenmiş sayılıyordu. 6. Kesim ≤5. gün olan kartta takvim hatırlatması yanlış güne düşüyordu.
  7. Yedekten yükleme "geri al"ı tercihleri geri almıyordu. 8. "Tüm veriyi sil" limitleri ve planı bırakıyordu.
- 80 test.

## v19 — İyileştirme turu 5: puan karnesi (2026-11-30)
- [x] `creditReport` (active / util / ontime / age, good-warn-bad) + Kartlar'da ABD kartları için "Puan karnesi" (x/4, öneriler). Tarayıcıda denendi; 81 test. Düzeltilen: test beklentisi (yaş ortalaması), olumlu cümle başlıkları nötrleştirildi.

## v20 — İyileştirme turu 6 (2026-11-30)
- [x] Özet'te kredi taksiti 3 gün kala uyarı; `spendInsight` (geçen ayın aynı günlerine göre ≥₺100 ve ≥%20 değişen kategori) aylık özette. Tarayıcıda denendi; 82 test.

## v21 — Babamın kartı + Alacak kısayolu (2026-11-30)
- [x] Harcamada `dad: true` (yalnızca true saklanır); `monthExpenses(..., dad)` ile ayrı; rapor/limit/tahmin/içgörü yalnızca kendi harcamaları. Hızlı harcamada "Babamın kartı" anahtarı (kalıcı), formda anahtar, ekstre yüklemede seçenek; Bütçe'de Benim | Babamın kartı; raporda ve Özet'te bilgi satırı.
- [x] Kullanıcı alacağı bulamıyordu: tür Varlık → Alacak içinde gizliydi → ＋ ekranına "Alacak" kısayolu.
- [x] Tarayıcıda denendi; 83 test. Düzeltilen: rapor satırında fazla parantez (sözdizimi denetimi yakaladı).

## v22 — Harcama silme/düzenleme görünür (2026-11-30)
- [x] Kullanıcı "harcama silme düzenleme yok" dedi: özellik vardı (dokun/kaydır) ama Bütçe'nin dibindeydi ve ipucu yoktu. `expRow`: görünür çöp kutusu + dokun-düzenle; Özet'te "Son harcamalar" (son 3, Tümü); listede ipucu. Tarayıcıda denendi (düzenle, sil, geri al); 83 test.

## v23 — Gün/Hafta/Ay + ödeme kaynağı (2026-12-02, ana oturumdan gelen istek)
- [x] `weekStart` (Pzt), `periodRange`, `shiftPeriod`, `periodExpenses`; Bütçe'de Gün | Hafta | Ay + gezinme; Özet'te bugün/hafta, günlük ortalama, ay sonu tahmini.
- [x] Ödeme kaynağı: harcamada `from {k,id}` + `t`; bakiyeler `applyEffects` ile TÜRETİLİR (kayda yazılmaz); çizim sırasında `inView` ile data.items/cards etkin değerlerle değiştirilir. Kart ödemesi (`cardPays`), "Babam ödedi (borç)" → "Babama borç", Cüzdan otomatik, son kaynak varsayılan, hızlı eklemede kaynak seçici, "Aynısını tekrar ekle".
- [x] 95 test (+12: hafta, dönem, nakit/banka/kart/kişi, kur çevrimi, düzenle/sil/kaynak değiştir/geri al, aynı gün t sıralaması, geçmiş tarihli harcama, kart ödemesi). Tarayıcıda 393×852 açık/koyu; konsol temiz.
- Bilinen sınır: negatif nakit (Cüzdan) uyarı vermeden eksiye düşer; harcama ve elle değer güncellemesi aynı kalemde birlikte kullanılırsa elle değer "gerçek" sayılır (K-27).

## v24 (2026-12-03): ödendi/alındı bakiyeye yansır
- [x] Sabit ödemede kaynak (nakit/banka/kredi kartı), gelirde ve ek gelirde yatacağı hesap (nakit/banka). "Ödendi/alındı" bakiyeyi/kart borcunu günceller, tik kalkınca geri alınır. Hareketler `flows` listesinde; kayıt silinse de kalır. Ek gelir silinirse bakiye geri alınır.
- [x] 96 test; tarayıcıda banka, kart, burs, ek gelir denendi, konsol temiz.
- Bilinen sınır: karttan ödenen sabit ödeme "puan için kullanım" sayılmaz.

## v25 (2026-12-05): satışta/beklemede + yalnız net serveti gizleme
- [x] Varlıkta "Beklemede" anahtarı (Alacak ve Diğer varsayılan açık, mevcut kayıtlar dahil); toplam, dağılım ve grafiklere girmez. "✓ Satıldı / Yattı": tutar + nakit/banka seçilir, hesaba eklenir (`flows`), kalem kalkar; Geri al var.
- [x] Göz yalnız büyük toplamları gizler (`hideNet`); "Tüm tutarları gizle" Ayarlar'da.
- [x] 97 test; tarayıcıda 393×852 denendi, konsol temiz.

## v26 (2026-12-05): PDF ekstre
- [x] Bütçe → "PDF ekstre (seçili ay)": `js/pdf.js` (kütüphanesiz, canvas→JPEG→PDF). Özet, gelirler, sabit ödemeler, taksitler, harcama dökümü, kategoriler, babamın kartı ayrı. CSV duruyor.
- [x] 99 test; üretilen 2 sayfalık PDF gözle kontrol edildi. Gerçek iPhone paylaşım menüsü denenmedi.

## v27 (2026-12-05): hızlı harcama notu + koyu premium Özet (önizleme)
- [x] Not alanı, sık harcama önerileri (`calc.quickNotes`); öneriye dokun → tutar/not/kategori dolar.
- [x] Koyu premium görünüm yalnız Özet'te (`html[data-tab]`), net servet kartında 12 aylık çizgi. Onaylanırsa diğer sekmelere yayılacak.
- [x] 100 test; tarayıcıda 393×852 denendi, konsol temiz. iPhone'da durum çubuğu rengi denenmedi.

## v28 (2026-12-05): seçilebilir stil
- [x] Ayarlar → Görünüm: Koyu premium (varsayılan) · Renkli cüzdan · Klasik (otomatik/açık/koyu yalnız klasikte). Tüm sekmeler.
- [x] 101 test; tarayıcıda üç stil ve sekmeler denendi, konsol temiz.

## v29 (2026-12-05): yedek hatırlatması + yıl özeti
- [x] Özet'in en üstünde haftalık yedek uyarısı; dokununca doğrudan paylaşım menüsü (Dosyalara Kaydet → iCloud Drive). Otomatik yedek yok.
- [x] Bütçe sonunda "Yıl özeti" (`calc.yearReport`): yalnız gerçekleşenler, ilk kayıt ayından bugüne; en pahalı ay, ilk 3 kategori, ay ay net.
- [x] 102 test; tarayıcıda denendi, konsol temiz.

## v30 (2026-12-06): alt menü kayması
- [x] Sabit kabuk: sayfa kaymaz, `<main>` kayar; alt menü ayrı satır (`position: fixed` kaldırıldı). Klavye kapanınca pencere başa alınır.
- [x] 102 test; tarayıcıda 5 sekmede menü altta kaldı, konsol temiz. Hata iPhone'a özgü: tekrar üretilemedi, telefonda doğrulanacak.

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
