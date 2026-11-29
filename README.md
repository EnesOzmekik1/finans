# Finans

iPhone için kişisel **net servet (varlık/borç) ve aylık sabit ödeme** takip uygulaması. Saf HTML/CSS/JS ile yazıldı, harici kütüphane kullanmaz. Safari'de "Ana Ekrana Ekle" ile kurulur ve internetsiz çalışır.

**Gizlilik:** Veriler yalnızca telefonun içinde (`localStorage`) saklanır. Sayfanın güvenlik kuralı (Content-Security-Policy, `connect-src 'none'`) hiçbir sunucuya bağlantı kurulmasına izin vermez.

## iPhone'a kurulum
1. Uygulamayı HTTPS bir adrese yükleyin (ör. GitHub Pages).
2. iPhone'da **Safari** ile adresi açın.
3. Paylaş düğmesi → **Ana Ekrana Ekle** → Ekle.
4. Ana ekrandaki "Finans" simgesinden açın. İlk açılıştan sonra internet gerekmez.

Not: Ana ekrandan açılan uygulamanın verisi, Safari sekmesindeki sayfanın verisinden ayrıdır. Kayıtlarınızı ana ekran uygulamasına girin.

## Özellikler
- **Özet:** büyük net servet (varlıklar − borçlar), geçen ayın sonuna göre ₺ ve % değişim, türe göre halka grafik, son 12 ayın net serveti (çubuk), yaklaşan ödeme ve yedek hatırlatması.
- **Varlıklar:** Nakit, Banka, Altın, Döviz, Hisse/Fon, Kripto, Gayrimenkul, Araç, Diğer; borçlar (Kredi, Kredi kartı, Diğer borç) ayrı grupta.
  - Dokununca değer güncellenir; her güncelleme o günün kaydı olur (aynı gün tekrar güncellenirse üzerine yazılır), değer geçmişi panelde görünür.
  - Altın/döviz/hisse/kripto için isteğe bağlı **miktar × birim fiyat** (ör. 10 gr × 3.000 ₺ → 30.000 ₺). Fiyatlar elle girilir; uygulama internetten fiyat çekmez.
  - **Sola kaydırınca silme**, ardından "Geri al".
- **＋ paneli:** Varlık · Borç · Sabit ödeme seçimi, sayısal klavye. Tutar `1.234,56`, `1.000` veya `12,5` biçiminde yazılabilir.
- **Sabit:** aylık toplam, bu ay ödenen/kalan, sıradaki ödeme, ayın gününe göre liste, "bu ay ödendi" anahtarı (her ay sıfırlanır). 31 gibi günler kısa aylarda ayın son gününe kayar.
- **Ayarlar:** tema (Otomatik/Açık/Koyu), JSON yedek (iPhone paylaşım menüsüyle Dosyalar/iCloud/AirDrop), yedekten geri yükleme, örnek veri, tüm veriyi silme (geri alınabilir).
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
node --test tests/        # 31 test, bağımlılık yok (Node 18+)
node tools/icons.js       # ikonları yeniden üret
```
- Yerelde service worker kapalıdır; denemek için adrese `?sw=1` ekleyin.
- Yeni sürüm yayınlarken `sw.js` içindeki `VERSION` değerini artırın. Telefon güncellemeyi, uygulama bir sonraki açılışında alır.
- `app.js` ve canvas çizimi için otomatik test yok; bu kısımlar 393×852 (iPhone 14 Pro) boyutunda tarayıcıda denendi.

## Sınırlar
Tek para birimi (₺), otomatik kur/fiyat yok, cihazlar arası eşitleme yok, Face ID kilidi yok.
