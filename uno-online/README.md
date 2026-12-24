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


## Aşama 3 — Sunucu kontrollü UNO oyun motoru

- Standart 108 kartlık deste sunucuda oluşturulur ve karıştırılır; her oyuncuya 7 kart dağıtılır.
- İlk atılan kart sayı kartı olacak şekilde seçilir.
- Kartlar yalnızca sırası gelen oyuncu tarafından ve geçerli renk/sembol eşleşmesiyle oynanabilir. Joker kartlarında renk seçimi sunucuda doğrulanır.
- +2 ve +4 sonraki oyuncuya kart çektirip sırasını geçirir; Engelle sıradaki oyuncuyu atlar; Yön Değiştir yönü tersine çevirir (iki oyuncuda rakibin sırasını atlar).
- Oyuncunun elinde oynanabilir kart yoksa bir kart çekebilir. Çektiği kart oynanabiliyorsa oynayabilir veya sırasını geçebilir; oynanamıyorsa sıra otomatik geçer.
- Deste tükenince en üstteki atık kart korunur, diğer atıklar karıştırılarak yeni deste yapılır.
- Kazanan sunucu tarafından belirlenir. Kazanan veya oda kurucusu yeni eli başlatabilir.
- Her oyuncuya yalnızca kendi kartları ve rakiplerin kart sayıları gönderilir; hamle doğrulaması istemcide değil sunucudadır.

### Oyun kuralları notları
Bu sürümde UNO'daki +4 kartı joker gibi her renkte oynanabilir; +4 itirazı, kart biriktirme/stacking, UNO demeyi unutma cezası ve bağlantı kopması sonrası oyuna geri bağlanma henüz kapsamda değildir. Oda sunucusu yeniden başlatılırsa bellekte tutulan odalar ve oyunlar sıfırlanır.


## Aşama 4 — Ses, UNO çağrısı ve oyun hissiyatı

- Web Audio API ile harici ses dosyası kullanmadan kart atma/çekme, sıra, özel kart, UNO ve kazanma sesleri üretilebilir. Ses tercihi cihazda saklanır.
- 2 karta sahipken birini atan oyuncunun UNO çağrısı için penceresi açılır. Sıradaki oyuncu geçerli bir hamle yapmadan önce oyuncu UNO diyebilir; diğer oyuncular UNO demedi çağrısı yaparak +2 ceza uygulatabilir. Sıradaki oyuncunun geçerli hamlesi önce gelirse ceza otomatik uygulanır.
- Masada son hareketleri gösteren canlı aktivite akışı bulunur.
- +2, +4, UNO, ceza ve kazanma olayları kısa görsel bildirim ve ses efekti üretir.
- Socket.IO bağlantı kurtarma 90 saniyeye kadar etkinleştirildi; kısa ağ kopmalarında oyuncu koltuğu korunur. Uzun süreli kopmalarda oyuncu odadan temizlenir.
- Bağlantı hataları ve yeniden bağlanma durumu kullanıcıya bildirilir.

Not: Tarayıcılar ses oynatımını kullanıcı etkileşimine kadar kısıtlayabilir; ilk dokunuş/ses butonu sonrasında sesler açılır. Bağlantı kurtarma için sunucunun aynı süreçte çalışmaya devam etmesi gerekir. Bu oyun sunucusu oda ve oyun verisini bellekte tuttuğundan sunucu yeniden başlatılırsa aktif odalar korunmaz.
