# PLAN — Finans (iPhone PWA)

Saf HTML/CSS/JS, harici kütüphane yok. iPhone 14 Pro'da "Ana Ekrana Ekle" ile kurulan, çevrimdışı çalışan uygulama. Tasarım: iOS yerli (gruplanmış listeler, sistem yazı tipi, emoji/gradyan/cam efekti yok).
Mantık `js/` modüllerinde, DOM'dan bağımsız olanlar Node ile test edilir: `node --test tests/`.

## Adımlar
1. Plan, ilerleme, wiki proje dosyaları
2. Mantık: `calc.js` (doğrulama, özet, filtre, sıralama, bütçe, güne göre gruplama), `csv.js`, `store.js` (son yedek tarihi dahil), `charts.js` yardımcıları + testler
3. PWA kabuğu: `index.html` (CSP: dış bağlantı yasak), `manifest.webmanifest`, `sw.js` (çevrimdışı önbellek), ikonlar (Node ile kütüphanesiz PNG üretimi, `tools/icons.js`)
4. iOS tarzı CSS: safe-area, alt sekme çubuğu, alttan panel, gruplanmış liste, açık/koyu tema, ≥16px girdiler, ≥44pt dokunma
5. `app.js`: sekmeler (Özet, İşlemler, ＋, Bütçe, Ayarlar), ekleme/düzenleme paneli, güne göre liste, sola kaydırıp silme + geri al, bütçe limiti, kategori yönetimi, tema, CSV paylaş/geri yükle
6. 393×852 boyutunda açık/koyu doğrulama, konsol hatası, akış testleri
7. README, git, wiki DURUM/KARARLAR, benchmark; yayın (GitHub Pages) kullanıcı girişi gerektirir
