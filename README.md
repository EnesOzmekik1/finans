# Finans

iPhone için kişisel **net servet (varlık/borç), kredi kartı (borç oranı, kredi puanı) ve aylık sabit ödeme** takip uygulaması. Saf HTML/CSS/JS ile yazıldı, harici kütüphane kullanmaz. Safari'de "Ana Ekrana Ekle" ile kurulur ve internetsiz çalışır.

**Gizlilik:** Veriler yalnızca telefonun içinde (`localStorage`) saklanır. Sayfanın güvenlik kuralı (Content-Security-Policy) yalnızca kur/piyasa sitelerine (`open.er-api.com`, `finans.truncgil.com`) bağlanmaya izin verir; bu bağlantı yalnızca "Kuru güncelle" / "Fiyatları güncelle" düğmesine basınca kurulur ve hiçbir kullanıcı verisi göndermez.

## iPhone'a kurulum
1. Uygulamayı HTTPS bir adrese yükleyin (ör. GitHub Pages).
2. iPhone'da **Safari** ile adresi açın.
3. Paylaş düğmesi → **Ana Ekrana Ekle** → Ekle.
4. Ana ekrandaki "Finans" simgesinden açın. İlk açılıştan sonra internet gerekmez.

Not: Ana ekrandan açılan uygulamanın verisi, Safari sekmesindeki sayfanın verisinden ayrıdır. Kayıtlarınızı ana ekran uygulamasına girin.

## Özellikler
- **Özet:** büyük net servet (₺; $ kalemler kurla çevrilir), dolar kuru ve "Kuru güncelle" düğmesi, (varlıklar − borçlar), geçen ayın sonuna göre ₺ ve % değişim, türe göre halka grafik, son 12 ayın net serveti (çubuk), yaklaşan ödeme ve yedek hatırlatması.
- **Varlıklar:** Nakit, Banka, Altın, Döviz, Hisse/Fon, Kripto, Gayrimenkul, Araç, Diğer; borçlar (Kredi, Kredi kartı, Diğer borç) ayrı grupta.
  - Dokununca değer güncellenir; her güncelleme o günün kaydı olur (aynı gün tekrar güncellenirse üzerine yazılır), değer geçmişi panelde görünür.
  - Altın/döviz için **Fiyat kaynağı** (gram altın, çeyrek, dolar, euro): "Fiyatları güncelle"de değer güncel fiyatla otomatik yenilenir.
  - Altın/döviz/hisse/kripto için isteğe bağlı **miktar × birim fiyat** (ör. 10 gr × 3.000 ₺ → 30.000 ₺). Fiyatlar elle girilir; uygulama internetten fiyat çekmez.
  - **Sola kaydırınca silme**, ardından "Geri al".
- **Alacaklar:** başkasının size borcu; ＋ → Alacak (Varlık türü "Alacak").
- **Kartlar:** ABD ($) ve Türkiye (₺) kartları ayrı gruplarda, her biri kendi para biriminde.
  - Kart başına ve toplam borç oranı (borç ÷ limit): %10 altı çok iyi, %30 altı iyi, %50 altı dikkat, üstü yüksek.
  - Toplam limit + kullanılabilir limit girilirse borç otomatik (limit − kullanılabilir); hesap kesim ve son ödeme günü; kesimden önce "şu kadar öde → %9 bildirilsin" önerisi; "bu ay ödendi" anahtarı ve ardışık zamanında ödeme sayısı; ortalama hesap yaşı.
  - **Puan için aktif tut:** karta "Puan için her ay kullan" işareti (ABD kartında varsayılan açık); ekstre dönemindeki harcama kartta görünür, kesime 7 gün kala harcama yoksa Özet'te ve kartta uyarı; kartta "＋ Harcama"; harcama ve ekstre yüklemede kart seçimi; takvimde kesimden 5 gün önce hatırlatma.
  - **Puan karnesi (ABD kartları):** her ay kullanım, borç oranı (%10 hedef), zamanında ödeme, hesap yaşı; her maddede yapılacak öneri.
  - **Borç kapatma planı** (para birimi başına): "ayda şu kadar ödeyebilirim" + yöntem (yüksek faiz önce / küçük borç önce) → borçsuz kalma tarihi, toplam faiz, bu ay hangi karta ne kadar, kapanma sırası. Kartlara isteğe bağlı faiz (ABD: yıllık APR, TR: aylık).
  - Kredi puanı: ayda bir elle girilir (Credit Karma / banka), çizgi grafik.
- **＋ paneli:** Varlık · Borç · Kart · Sabit seçimi, ₺/$ seçimi, sayısal klavye. Tutar `1.234,56`, `1.000` veya `12,5` biçiminde yazılabilir.
- **Piyasa** (Özet'teki fiyat şeridinden): dolar, euro, gram altın, çeyrek altın ve BIST 100; "Fiyatları güncelle" ile anlık (satış fiyatı, günlük % değişim). Güncelleme dolar kurunu da yeniler.
- **Sabit** (Kartlar sekmesinin üstünden): aylık toplam, bu ay ödenen/kalan, sıradaki ödeme, ayın gününe göre liste, "bu ay ödendi" anahtarı (her ay sıfırlanır). 31 gibi günler kısa aylarda ayın son gününe kayar.
- **Krediler:** Kredi hesaplama (tutar, vade, aylık faiz, KKDF/BSMV) ve 3 banka teklifini karşılaştırma; ay ay ödeme planı; "Bu krediyi çektim" ile takip: ödenen taksit, kalan anapara, bitiş tarihi, net servete otomatik yansır.
- **Hedefler:** net servet, bir varlık ya da borçsuz kalma hedefi; ilerleme ve tarih varsa ayda gereken tutar.
- **Aylık özet:** bugün harcayabileceğin, harcama içgörüsü (geçen ayın aynı günlerine göre en çok değişen kategori), net servet değişimi, en çok artan varlık, harcama (geçen ayla), kart oranları, bu ayki taksitler.
- **Bütçe sekmesi:** ay seçimi; aylık rapor (gelir, gider = harcama + sabit ödeme + kredi taksiti, net, tasarruf oranı) ve CSV olarak paylaşma; düzenli gelirler (burs, maaş; ₺/$, "alındı" anahtarı; geçmiş aylarda yalnızca alınanlar sayılır) ve ek gelirler (günlük iş vb.).
- **Bugün ne kadar harcayabilirim:** bu ayın beklenen geliri − sabit ödemeler − taksitler − harcamalar, kalan güne bölünür; ay sonu harcama ve net tahmini.
- **Kategori limitleri:** kategori başına aylık limit; %80'de ve aşınca Bütçe'de ve Özet'te uyarı.
- **Abonelikler:** sabit ödemeyi "abonelik" işaretle; aylık/yıllık toplam, ücretsiz deneme bitmeden 3 gün önce uyarı.
- **Harcamalar:** elle ekleme ve kart ekstresi CSV aktarma (sütunları tanır, otomatik kategori, ödeme/iade atlanır, tekrar yükleme çift saymaz); aylık toplam ve kategori halkası.
- **＋:** Varlık, Borç, Kart, Kredi, Harcama, Sabit ödeme, Hedef seçim ekranı.
- **Takvim hatırlatıcıları:** Sabit ödemeler ile kartların son ödeme ve hesap kesim günleri tek dokunuşla iPhone Takvimi'ne (`.ics`, her ay tekrarlayan, bir gün önce ve o sabah 09:00 uyarılı) aktarılır. Sunucu yok; bildirimi Takvim gönderir.
- **Gün | Hafta | Ay (Bütçe → Harcamalar):** dönem seçici ve ‹ › gezinme (hafta Pazartesi başlar); her dönem için toplam, kategori halkası ve liste. Özet'te "bugün · bu hafta", günlük ortalama ve ay sonu harcama tahmini.
- **Ödeme kaynağı:** her harcamada tek dokunuşla seçilir (son kullanılan varsayılan): Nakit (yoksa "Cüzdan" oluşur) ve banka bakiyesi azalır, kredi kartı borcu artar, "Babam ödedi" (bütçem dışı) ya da "Babam ödedi (borç yaz)" ("Babama borç" kalemi). Düzenle/sil/geri al kendiliğinden doğru; hızlı harcamada kaynak seçici var; "Aynısını bugün tekrar ekle".
- **Karta ödeme:** kartta "Öde" → bankadan öde; banka ve kart birlikte güncellenir, borç kapanırsa "bu ay ödendi" işaretlenir.
- **Babamın kartı:** başkasının ödediği karttan yapılan harcamalar ayrı takip edilir (hızlı harcamada anahtar, harcama formunda ve ekstre yüklemede seçenek); Bütçe → Harcamalar'da "Benim | Babamın kartı"; bütçeye, rapora, limitlere ve tahmine girmez.
- **Hızlı harcama (Özet):** tutarı yaz, kategoriye dokun; bugünün tarihiyle ₺ harcama olarak kaydedilir.
- **Şifre kilidi:** 4 haneli şifre (tuzlu SHA-256 özeti saklanır, şifrenin kendisi değil); açılışta ve 1 dakikadan uzun arka planda kalınca sorar; 5 yanlışta 30 sn bekleme. Verileri şifrelemez.
- **Net servet $:** Özet kartına dokununca ₺ ↔ $.
- **Gizlilik düğmesi:** Özet'teki göz simgesi tutarları bulanıklaştırır.
- **İlk açılış ekranı**, Varlıklar'da dağılım özeti, son 12 ay grafiğinde dokunarak ay seçme.
- **Ayarlar** (Özet'in sağ üstünden): dolar kuru (internetten veya elle), tema (Otomatik/Açık/Koyu), JSON yedek (iPhone paylaşım menüsüyle Dosyalar/iCloud/AirDrop), yedekten geri yükleme, örnek veri, tüm veriyi silme (geri alınabilir).
- **iPhone uyumu:** güvenli alan boşlukları, en az 44pt dokunma alanları, ≥16px girdiler, karanlık mod.

Veriler `localStorage`'da `ft.v2` anahtarındadır. Eski gelir/gider sürümünün (`ft.data.v1`) verisi taşınmaz.

## Yapı
```
index.html             ekranlar, CSP
manifest.webmanifest   ana ekran ayarları
sw.js                  çevrimdışı önbellek (güncellemede VERSION artırılır)
css/style.css          iOS görünümü, açık/koyu tema
js/calc.js             hesaplama: türler, değer geçmişi, net servet, dağılım, sabit ödemeler
js/store.js            localStorage (ft.v2), bozuk veri temizliği, JSON yedek
js/charts.js           canvas halka ve çubuk grafik
js/app.js              arayüz: sekmeler, paneller, kaydırma
tools/icons.js         ikon PNG'lerini kütüphanesiz üretir
tests/*.test.js        Node testleri
```

## Geliştirme
```bash
node --test tests/        # 95 test, bağımlılık yok (Node 18+)
node tools/icons.js       # ikonları yeniden üret
```
- Yerelde service worker kapalıdır; denemek için adrese `?sw=1` ekleyin.
- Yeni sürüm yayınlarken `sw.js` içindeki `VERSION` değerini artırın. Telefon güncellemeyi, uygulama bir sonraki açılışında alır.
- `app.js` ve canvas çizimi için otomatik test yok; bu kısımlar 393×852 (iPhone 14 Pro) boyutunda tarayıcıda denendi.

## Sınırlar
Para birimi ₺ ve $ (kur günde bir güncellenen kaynaktan), altın/hisse fiyatı elle, cihazlar arası eşitleme yok, Face ID kilidi yok.
