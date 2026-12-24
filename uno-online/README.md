# PlayTroop UNO Online — Aşama 1

Node.js + Express + Socket.IO sunucusu ve Vanilla JS lobi arayüzü.

## Gereksinimler
- Node.js 18 veya üzeri
- npm

## Kurulum

Terminalde proje klasörüne gir:

```bash
cd uno-online
npm install
npm start
```

Tarayıcıdan `http://localhost:3000` adresini aç. Sağlık kontrolü: `http://localhost:3000/health`.

Geliştirme sırasında:
```bash
npm run dev
```

## Oda sistemi
- `createRoom`: Benzersiz 4 haneli oda kodu üretir ve kurucuyu odaya alır.
- `joinRoom`: Kod doğrulaması, oda varlığı, oyun durumu ve 4 oyuncu sınırını kontrol eder.
- `roomUpdate`: Oyuncu listesi ve kurucu bilgisini odadaki herkese gönderir.
- `startGame`: Yalnızca kurucu başlatabilir; en az 2 oyuncu gerekir.
- `leaveRoom` / `disconnect`: Oyuncuyu odadan çıkarır. Kurucu ayrılırsa kuruculuk kalan ilk oyuncuya geçer; oda boşalırsa silinir.

## Yayınlama notu — önemli
PlayTroop ana sitesi GitHub Pages üzerinde statik olarak yayınlanır. GitHub Pages Node.js/Socket.IO sunucusu çalıştırmaz. Bu klasörün gerçek online çalışması için Node.js destekleyen bir servis üzerinde yayınlanması gerekir. Servisin başlangıç komutu `npm start`, kök dizini `uno-online` olmalıdır. Yayına alındığında istemci sayfası da aynı Express sunucusundan sunulmalıdır.

Bu aşamada UNO kartları, oyun kuralları ve oyun masası özellikle eklenmemiştir.


## Aşama 2 — Görsel masa ve kart demosu

- Koyu zümrüt/lacivert radyal masa, cam efektli oyuncu panelleri ve neon sıra vurgusu.
- Kart yüzleri CSS ve inline SVG ile oluşturulur; harici görsel dosyası gerekmez.
- Örnek el, kapalı deste, atılan kart yığını ve diğer oyuncular gösterilir.
- Kart seçimi animasyonla atılan kart alanına taşır; deste örnek kart ekler.
- Joker seçildiğinde renk seçici açılır.
- Bu aşamadaki kart hareketleri yalnızca tarayıcıdaki görsel demodur. UNO kuralları, gerçek kart dağıtımı, sıra yönetimi ve hamle senkronizasyonu henüz uygulanmamıştır.
