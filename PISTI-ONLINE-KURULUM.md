# Pişti Online — Kurulum

1. Supabase projesinde **SQL Editor** bölümünü aç.
2. Bu depodaki `pisti-online-schema.sql` dosyasının tamamını yeni bir sorguya yapıştırıp çalıştır.
3. Supabase **Database → Replication** bölümünde `pisti_rooms` tablosunun Realtime yayınına dahil olduğunu doğrula (SQL dosyası bunu da eklemeyi dener).
4. PlayTroop ana sayfasında hesabınla giriş yap, ardından Pişti'yi aç.
5. Hızlı eşleşme veya özel oda koduyla arkadaşını davet et.

## Bu sürümde
- Oda oluşturma, oda koduyla katılma ve hızlı eşleşme.
- Supabase Realtime üzerinden hamle olayları; deterministik deste sayesinde iki istemcide aynı masa durumu.
- Sayfa yenilendiğinde oda geçmişinden masayı yeniden kurma.
- Veritabanında oyuncu/ sıra/ hamle numarası/ eldeki kart doğrulaması.
- Süre dolunca sunucunun elindeki ilk kartı otomatik oynatması.
- Bağlantı kaybında masa etkileşimini dondurma; bağlantı dönünce yeniden bağlanma.
- Günlük görev, masa teması ve rozet ilerlemesi bu sürümde cihazın yerel depolamasında tutulur.

## Yayına almadan önce
Bu statik GitHub Pages uygulamasında veritabanı SQL'i henüz otomatik çalıştırılamaz; SQL Editor adımı zorunludur. Ayrıca online maçların çok elli hedef skorlu turnuva akışı, hesaplar arası kalıcı profil/rozet saklama ve kapsamlı kötüye kullanım izleme sonraki sertleştirme işidir. Bu yüzden SQL'i çalıştırıp iki ayrı hesapla test etmeden "tam üretim hazır" kabul etme.
