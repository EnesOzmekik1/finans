# Finans

iPhone için kişisel gelir-gider takip uygulaması. Saf HTML/CSS/JS ile yazıldı, harici kütüphane kullanmaz. Safari'de "Ana Ekrana Ekle" ile kurulur ve internetsiz çalışır.

**Gizlilik:** Veriler yalnızca telefonun içinde (`localStorage`) saklanır. Sayfanın güvenlik kuralı (Content-Security-Policy, `connect-src 'none'`) hiçbir sunucuya bağlantı kurulmasına izin vermez.

## iPhone'a kurulum
1. Uygulamayı HTTPS bir adrese yükleyin (ör. GitHub Pages).
2. iPhone'da **Safari** ile adresi açın.
3. Paylaş düğmesi → **Ana Ekrana Ekle** → Ekle.
4. Ana ekrandaki "Finans" simgesinden açın. İlk açılıştan sonra internet gerekmez.

Not: Ana ekrandan açılan uygulamanın verisi, Safari sekmesindeki sayfanın verisinden ayrıdır. Kayıtlarınızı ana ekran uygulamasına girin.

## Özellikler
- **Özet:** ayın neti, gelir/gider, bütçe uyarıları, yedek hatırlatması, kategori halka grafiği, son 6 ay çubuk grafiği.
- **İşlemler:**
  - Arama, tür ve kategori filtresi; "bu ay" ya da "tüm zamanlar".
  - Güne göre gruplu liste.
  - Dokununca düzenleme; **sola kaydırınca silme**, ardından "Geri al".
- **＋ paneli:** gider/gelir seçimi, sayısal klavye, tek dokunuşla kategori seçimi, tarih ve not. Tutar `1.234,56`, `1.000` veya `12,5` biçiminde yazılabilir.
- **Bütçe:** gider kategorisi başına aylık limit. %80'de turuncu, aşınca kırmızı; gider eklerken bildirim de çıkar.
- **Ayarlar:**
  - Tema: Otomatik / Açık / Koyu.
  - Kategoriler: ekle, adını değiştir, rengini seç, sil (işlemleri "Diğer"e taşınır).
  - CSV yedek: iPhone paylaşım menüsüyle Dosyalar'a, iCloud'a ya da AirDrop'a.
  - CSV'den geri yükleme, örnek veri, tüm veriyi silme.
- **iPhone uyumu:** Dynamic Island ve ev çizgisi için güvenli alan boşlukları, en az 44pt dokunma alanları, yakınlaştırmayı önlemek için ≥16px girdiler, karanlık mod.

CSV biçimi (`;` ayraçlı, UTF-8 BOM'lu, Türkçe Excel ile uyumlu):
```
tarih;tür;kategori;tutar;not
2026-11-01;gelir;Maaş;32000;
2026-11-03;gider;Kira;12000;
```
İçe aktarırken ayraç (`;` `,` sekme) ve tarih biçimi (`YYYY-AA-GG` / `GG.AA.YYYY`) otomatik tanınır. Aynı kayıtlar atlanır, bilinmeyen kategoriler oluşturulur, hatalı satırlar satır numarasıyla bildirilir.

## Yapı
```
index.html             ekranlar, CSP
manifest.webmanifest   ana ekran ayarları
sw.js                  çevrimdışı önbellek (güncellemede VERSION artırılır)
css/style.css          iOS görünümü, açık/koyu tema
js/calc.js             hesaplama: doğrulama, özet, filtre, bütçe, gruplama
js/csv.js              CSV üret/ayrıştır/içe aktar
js/store.js            localStorage, varsayılanlar, bozuk veri temizliği
js/charts.js           canvas halka ve çubuk grafik
js/app.js              arayüz: sekmeler, paneller, kaydırma
tools/icons.js         ikon PNG'lerini kütüphanesiz üretir
tests/*.test.js        Node testleri
```

## Geliştirme
```bash
node --test tests/        # 45 test, bağımlılık yok (Node 18+)
node tools/icons.js       # ikonları yeniden üret
```
- Yerelde service worker kapalıdır; denemek için adrese `?sw=1` ekleyin.
- Yeni sürüm yayınlarken `sw.js` içindeki `VERSION` değerini artırın. Telefon güncellemeyi, uygulama bir sonraki açılışında alır.
- `app.js` ve canvas çizimi için otomatik test yok; bu kısımlar 393×852 (iPhone 14 Pro) boyutunda tarayıcıda denendi.

## Sınırlar
Tek para birimi (TRY), cihazlar arası eşitleme yok, Face ID kilidi yok, tekrarlayan işlem yok.
