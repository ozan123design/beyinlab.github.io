# City Drive 3D — PlayTroop

Bağımsız oyun klasörü: `/city-drive/`

## Teknik yapı
- Three.js WebGL renderer (3D sahne ve takip kamerası)
- GLTFLoader ile harici gerçek GLB modeller
- cannon-es ile araç gövdesi fiziği ve şehir mesh çarpışmaları
- Dokunmatik direksiyon / gaz / fren; klavye WASD ve ok tuşları
- Başlangıç, duraklatma, kalite ayarı, 500 m sürüş görevi, skor ve sonuç ekranı
- Web Audio API ile motor sesi

## Gerçek 3D varlıklar ve lisans
- Araç: [Hot hatch — 3DAssets.dev](https://3dassets.dev/assets/car-park-and-road-vehicle-fleet-hot-hatch-6b2d198f)
  - GLB: https://cdn.3dassets.dev/assets/32494/v1/model.glb
  - 31.5k üçgen, 8 animasyon klibi, CC0 1.0.
- Şehir: [Corner Block Afternoon — 3DAssets.dev](https://3dassets.dev/assets/pixel-modern-city-street-corner-block-af-aa482fd8-starter-scene)
  - GLB: https://cdn.3dassets.dev/assets/29075/v1/model.glb
  - 18k üçgen, dokulu şehir bloğu, CC0 1.0.
- Her iki model CDN'den yüklenir; oyun kodunda sahte bina veya sahte araba modeli çizilmez.

## Çalıştırma
GitHub Pages etkinse:
`https://playtroop.github.io/city-drive/`

Bu klasörü başka statik web sunucusuna da doğrudan kopyalayabilirsin. Build adımı yoktur. İlk açılışta CDN modelleri indirilir; internet bağlantısı gerekir.

## Kontroller
- Mobil: ekrandaki sol / sağ, gaz ve fren düğmeleri.
- Bilgisayar: A-D veya ← → direksiyon; W / ↑ gaz; S / ↓ / Space fren; Esc duraklatma.

## Bilinen sınırlar / test durumu
- Bu teslimde oyun dosyası ve gerçek model bağlantıları depoya eklendi. Bu çalışma ortamında Android cihaz üzerinde fiziksel dokunmatik test veya gerçek tarayıcı WebGL oturum testi çalıştırılamadı; bu nedenle cihazda test edildiği iddia edilmez.
- Araç fiziği arcade sürüş fiziğidir; tam simülasyon lastik/teker süspansiyon modeli değildir.
- Şehir modelinin içindeki yaya ve trafik davranışları bu sürümde dinamik değildir. Trafik AI, görev çeşitliliği, minimap ve gelişmiş ses tasarımı sonraki sürüm işidir.
- Modeller 3DAssets.dev CDN'inden gelir. CDN erişimi kesilirse model yüklenmez; oyun hata ekranı gösterir.
- Üçüncü taraf model sayfaları ve CC0 lisans bilgileri kaynak bağlantılarında verilmiştir.
