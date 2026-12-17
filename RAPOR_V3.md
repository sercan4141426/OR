# RAPOR_V3 – Demo düzeltmeleri ve doktor-hasta entegrasyonu

Tarih: 17.12.2026 · Dal: `claude/v3-doctor-integration` (v2 dalından) · Önizleme: https://sercan4141426.github.io/OR/v3/
Korunan sürümler: canlı demo https://sercan4141426.github.io/OR/ (değişmedi), v2 önizleme https://sercan4141426.github.io/OR/v2/

> Araştırma prototipidir. Tüm hastalar kurgusaldır. Program şablon değerleri **DEMO** olarak işaretlidir ve klinik öneri değildir.

## 1. Bildirilen sorunların kök nedenleri ve düzeltmeler

| Sorun | Kök neden | Düzeltme |
|---|---|---|
| Kendi kamera görüntümüz yeterince görünmüyor | (1) v2, `<video>` öğesini sayfaya hiç eklemiyordu; görüntüyü yalnızca **çıkarım yapılan karelerde** tuvale kopyalıyordu. Model yüklenirken (Full ~9 MB) ekran siyah kalıyor, yavaş cihazda görüntü 5–10 fps'e düşüyordu. (2) iOS Safari, DOM'a eklenmemiş video öğesinden çoğu zaman kare vermez (siyah görüntü). (3) Dikey düzende referans panel ekranın %34'ünü, hazırlık listesi ve bildirimler kamera alanının büyük kısmını kaplıyordu. | Canlı `<video>` doğrudan gösteriliyor (`playsinline`, `muted`, `autoplay`). İskelet saydam bir tuvalde, aynı karenin `requestVideoFrameCallback` geri çağrısında çiziliyor. Video ve tuval aynı `contain` dönüşümünü kullanıyor (TEST: gerçek fotoğrafta hizalı, `docs/screenshots/10b-real-mediapipe-v2.png`). |
| Örnek video çok yer kaplıyor | Bölünmüş ekran (v2) | Sağ üstte küçük resim içinde resim (PiP) penceresi. S/M/L boyut, gizle/göster, sürükle-bırak. İzlenen ekstremiteyle çakışırsa (son 6 sn'de elle taşınmadıysa) otomatik başka köşeye geçiyor. |
| Bildirimler ekranı kapatıyor | Hazırlık kontrol listesi kamera üzerinde büyük bir paneldi; teknik istatistikler hastaya gösteriliyordu | Hazırlık kontrolleri egzersiz öncesinde, altta tek satırda: başarılılar küçük simge (✓), yalnızca ilk eksik madde metin. Hepsi tamamlanınca 1,5 sn "✓ Hazır" notu kayboluyor. Egzersiz sırasında yalnızca hareket düzeltmeleri ve güvenlik uyarıları altta küçük ve şeffaf şeritte (en fazla 2). Teknik veriler yalnızca `?debug=1` ile görünür. |
| Sesli asistan çalışmıyor | (1) iOS ilk `speechSynthesis.speak` çağrısını kullanıcı dokunuşu içinde ister; v2 ilk konuşmayı kamera ve model yüklendikten sonra (dokunuş dışında) yapıyordu. (2) Chrome'da `cancel()` hemen ardından kuyruğa alınan konuşma düşüyor; v2 neredeyse her mesajda `cancel` çağırıyordu. (3) Türkçe ses listesi geç yükleniyor; Türkçe sesi olmayan cihazda anlaşılır konuşma yoktu. (4) Chrome uzun konuşmayı ~15 sn'de kesiyor. (5) Sesin gerçekten çaldığı doğrulanmıyordu. | "🔊 Sesli Asistanı Etkinleştir" düğmesi dokunuş içinde Türkçe test cümlesini ("Merhaba, sesli rehabilitasyon asistanınız hazır.") oynatıyor. `onstart` gelirse TTS, gelmezse aynı dokunuşta kilidi açılmış ses öğesiyle **özgün, önceden üretilmiş Türkçe ses dosyalarına** (espeak-ng ile üretilen 111 klip, `public/voice/`) geçiliyor. Doğrulanmadan "aktif" gösterilmiyor. Öncelikli kuyruk (güvenlik > güvenilirlik > düzeltme > bilgi) ve tek seferde tek mesaj var; `cancel` sonrası 120 ms bekleme, Chrome için pause/resume ile canlı tutma eklendi. Ses seviyesi ayarı ve aç/kapa var. Referans animasyonunda ses yok, bu yüzden çakışma olmuyor. |

## 2. Canlı egzersiz ekranı (SessionV3)
- **Kamera alanı:** telefon dikeyde ekran yüksekliğinin **%84**'ü, yatayda **%100**'ü (çubuklar görüntü üzerinde yarı saydam). Otomatik testte ölçüldü: iPhone 13 / Pixel 7 emülasyonu.
- **Üst ve alt çubuklar:** Üstte egzersiz adı, anlık açı / hedef açı ve tam ekran düğmesi var. Altta tekrar, doğru/hatalı sayısı, set, süre, ses, duraklat ve bitir bulunuyor.
- **Tam ekran:** Fullscreen API ile çalışıyor. iPhone Safari öğe düzeyinde tam ekranı desteklemiyor; orada oturum zaten tüm ekranı kaplıyor.
- **Kritik güvenlik:** doktorun sınırı 10°'den fazla aşılır ve bu sürerse egzersiz otomatik duraklıyor; "Hareket sınırı aşıldı" penceresi açılıyor.
- **Önceki işler korundu:** v2 stabilizatörü, sağ-sol takibi ve sabit ekstremite izleme aynen çalışıyor. 143 eski birim testinin hepsi geçiyor.

## 3. Doktor ve hasta entegrasyonu
- **İki demo doktor:** Dr. Sercan Oktar (Ortopedi ve Travmatoloji · total diz protezi ve diz cerrahisi) ve Dr. Demo (kurgusal · omuz ve kalça cerrahisi).
  - Tek dokunuşla demo girişi var.
  - Profil görselleri baş harflerden üretilmiş; gerçek fotoğraf yok.
- **Doktorlar arası ayrım:** Hasta listesi, talepler, bildirimler ve yedekleme doktora göre filtreleniyor. Başka doktorun hastası adresten açılınca "size kayıtlı değil" mesajı çıkıyor.
- **Hasta kaydı:** ad soyad, yaş, ameliyat türü, ameliyat tarihi, taraf ve doktor seçimi (kartlar).
  - Kayıt sonunda doktorun panelinde "Yeni hasta talebi" oluşuyor; doktor onaylıyor ya da reddediyor.
  - Onaylanmadan program başlatılamıyor (kodda zorunlu; testli).
- **Program:**
  - **Durumlar:** Taslak → Doktor onayı bekliyor → Onaylandı → Aktif → Duraklatıldı → Tamamlandı.
  - **Hafta başına alanlar:** hedef fleksiyon (min–maks), ekstansiyon, abdüksiyon; izin verilen min/maks açıklık (güvenlik, hedeften bağımsız); egzersiz türü, tekrar, set, günlük sıklık, hareket süresi, izometrik bekleme; izin verilen/yasaklanan hareketler, yük verme, doktor notu, geçiş kriteri.
  - **Total diz protezi DEMO şablonu:** 1–4. hafta fleksiyon hedefi 0–60 / 0–90 / 0–100 / 0–110°. "DEMO – klinik öneri değildir" etiketli; tüm değerler düzenlenebilir.
  - **Sürümleme:** Onaylı/aktif programı düzenlemek yeni bir sürüm (taslak) oluşturuyor. Eski sürüm, yenisi onaylanıp etkinleştirilene kadar geçerli kalıyor. Etkinleştirilince hastaya otomatik bildirim gidiyor.
  - **Haftaya geçiş:** takvim haftası **ve** doktorun "geçişi onayla" kararı birlikte gerekiyor.
  - **Yapay zekâ sınırı:** hedefleri, sınırları ve egzersizleri hiçbir zaman otomatik değiştirmiyor.
- **Sesli asistan programa bağlı:**
  - Hafta, ameliyat türü, taraf, doktor hedefi, güvenlik sınırı, set/tekrar, doktor notu ve egzersiz öncesi ağrı dikkate alınıyor.
  - Olaylar: başlangıç doğrulandı, hareket başladı, hedefe yaklaşıldı/ulaşıldı, sınıra yaklaşıldı/aşıldı, sabit ekstremite hareketi, kompansasyon, doğru/hatalı tekrar, set tamamlandı, ölçüm güvenilmez, duraklatma.
  - Mesaj başına tekrar önleme süreleri var.
  - Güvenilmez ölçümde açı söylenmiyor; açı yaklaşık ve 5°'ye yuvarlanmış söyleniyor.
  - Zorlayıcı ifade yok ("Hedefe ulaşamazsanız zorlamayın").
- **Doktor paneli:**
  - "Hedef / gerçekleşen" grafiği: doktor hedefi turuncu kesikli basamak, ölçülen mavi; ölçüm olmayan gün **boşluk**, sıfır değil.
  - Haftalık tablo: hedef, ölçülen en iyi değer, hedefe ulaşma, uyum, doğru/hatalı tekrar, ağrı, güvenilirlik, önceki haftaya göre değişim, son seans.
  - Bildirimler kutusu.
- **Mesajlaşma:**
  - Doktor hazır şablonlardan ya da serbest metinle mesaj gönderebiliyor.
  - Hasta tarafında "🩺 Doktorunuzdan" ve "🔔 Otomatik bildirim" ayrı görünüyor. Doktor mesajı "Sesli oku" ile dinlenebiliyor.

## 4. Test sonuçları

| # | Senaryo | Sonuç |
|---|---|---|
| 1 | Doktor 1 ile giriş | ✅ E2E |
| 2 | Doktor 2 ile giriş | ✅ E2E |
| 3 | Yeni hasta kaydı | ✅ E2E |
| 4 | Hastanın doktor seçmesi | ✅ E2E |
| 5 | Doktorun hastayı onaylaması | ✅ E2E + birim |
| 6 | Haftalık hedef oluşturma | ✅ E2E (şablon + düzenleme) |
| 7 | Doktorun programı onaylaması | ✅ E2E + birim |
| 8 | Hastanın güncel programı görmesi | ✅ E2E |
| 9 | Canlı kameranın tam ve doğru görünmesi | ✅ E2E (sahte kamera akışı + video DOM'da oynuyor; gerçek fotoğrafta hizalı overlay). ⚠️ Gerçek telefonda test edilmedi |
| 10 | Küçük örnek videonun eş zamanlı oynaması | ✅ E2E (analiz sürerken PiP animasyonu, video duraklatılınca sayım devam) |
| 11 | Teknik bildirimlerin kamerayı kapatmaması | ✅ E2E (hazırlık şeridi < %15, geri bildirim < %12 alan; teknik veri yok) |
| 12 | Türkçe sesli asistanın çalışması | ✅ E2E: başsız tarayıcıda Türkçe TTS sesi olmadığı için **yedek ses dosyaları** modu doğrulandı. ⚠️ Gerçek cihazda TTS ile duyulabilir ses test edilmedi |
| 13 | Asistanın doktor hedeflerini okuması | ✅ E2E ("birinci haftasındasınız", "hedefi 55 derece", "Sağ bacağınızı…") + birim |
| 14 | Hedefe ulaşıldığında geri bildirim | ✅ E2E ("Hedef açınıza ulaştınız") |
| 15 | Sınır aşımında güvenlik uyarısı | ✅ E2E (sesli uyarı + otomatik duraklatma penceresi) |
| 16 | Doktorun hedefi değiştirmesi | ✅ E2E (sürüm 2) |
| 17 | Yeni hedefin hastaya aktarılması | ✅ E2E (hedef 60°, bildirim) |
| 18 | Sonucun doktor panelinde görünmesi | ✅ E2E (haftalık tablo, grafik) |
| 19 | İki doktorun verilerinin ayrılması | ✅ E2E (liste + doğrudan adres) + birim |
| 20 | iPhone Safari ve Android Chrome uyumluluğu | ❌ **Yapılmadı.** Gerçek cihaz yok; yalnızca Chromium ile iPhone/Pixel ekran boyutu emülasyonu yapıldı (WebKit motoru değil). Başarılı olarak işaretlenmedi |

- **Toplam:** 159/159 birim testi, 14/14 uçtan uca test, gerçek fotoğrafta gerçek MediaPipe 2/2.
- **Kapsam uyarısı:** Tek bir cihazda (aynı tarayıcı depolaması) doktor ve hasta demo akışı test edildi. Farklı cihazlar arasında anlık eşitleme yok; sunucu olmadığı için veri aynı cihazda paylaşılıyor ya da dosya/bağlantı ile aktarılıyor.

## 5. Tamamlanamayan / sınırlı kalanlar
- **Cihazlar arası senkronizasyon:** Sunucu yok. Doktor ve hasta farklı telefonlardaysa talep, program ve mesajlar anlık gitmiyor. Mevcut dosya/bağlantı aktarımı yalnızca seans sonuçlarını ve eski program bağlantısını kapsıyor.
- **Gerçek cihaz testleri:** iPhone Safari ve Android Chrome'da kamera, ses ve tam ekran testleri yapılmadı.
- **Yedek ses kalitesi:** espeak-ng sesleri robotik. Profesyonel seslendirme ya da daha iyi bir açık lisanslı TTS ile değiştirilmeli. Yedek modda doktorun serbest metin mesajı sesli okunamıyor (önceden üretilmiş cümle yok).
- **Program düzenleyicisi:** Mobilde kullanılabilir ama yoğun. Hafta kopyalama ve şablon kaydetme yok.
- **Kişiselleştirilmiş otomatik program:** bilinçli olarak yok. Yapay zekâ önerisi üretilmiyor.

## 7. Genel kontrol: "net ölçmüyor, noktalar gecikmeli oynuyor, fleksiyonu ölçmedi" (17.12.2026)

Gerçek cihazda bildirilen sorunlar sentetik verilerle (bilinen doğru açılar, MediaPipe Full/Lite gürültü modelleri, 30/15/10 fps) yeniden üretildi. Bulunan kök nedenler ve düzeltmeler:

| # | Kök neden | Belirti | Düzeltme | Ölçüm (önce → sonra) |
|---|---|---|---|---|
| 1 | Sol/sağ kimlik düzeltmesi, iki bacak üst üste geldikten sonra **hareket eden bacağı diğer bacağa atayıp kilitleyebiliyordu** | Bacak 90°'ye giderken ekranda diz ~5°'de takılı; fleksiyon ölçülmüyor | Ham kareden ham kareye "iki bacak birbirinin yerine sıçradı mı" modeli; L/R ayrımı en yakın eklem yerine **ortalama** ayrımla; algılanan her çevirme son 1 sn'lik geçmişle oylanıyor (başlangıcı kaçırılmış bir karışmanın bitişi ters yöne kilitlemiyor) | 10 fps diz açısı RMSE 20,9° → 4,1°; bacak karışması (TEST 14) ham 15 kare → 0 kare |
| 2 | "Kamera hareketi" algısı, kalça hareketini kamera sallanması sanıyordu | Otur-kalk'ta karelerin %38'i "ölçüm güvenilir değil" | Kamera hareketi ancak ayaklar da kökle aynı yönde ve hızda kayıyorsa kabul ediliyor | %38 → %0–3 |
| 3 | Durağanlık/hareket onayı kare sayısına bağlıydı | Telefonda düşük fps'de (10–15) hareket geç onaylanıyor, noktalar donup sonra sıçrıyor | Zamana bağlı pencereler (250 ms durağanlık, 60 ms hareket onayı) | 10/15 fps'de gecikme 0 ms (sentetik) |
| 4 | Segment uzunluğu tutarsızlığı bir kez işaretlenince kalıcı kalabiliyordu | Uzun süre "ölçüm güvenilir değil" | 4 kare süren yeni uzunluk gerçek kabul ediliyor | – |
| 5 | Sabit ayak kontrolü **kalça merkezine göre** yapılıyordu | Squat ve otur-kalk'ta her tekrar "Hatalı tekrar: sabit bacak hareket etti" | Yerdeki ayak **kamera karesinde** (sabit kamera) değerlendiriliyor; hareketli bacağın yer değiştirmesinin %20'si model sızıntısı toleransı | Squat/otur-kalk hatalı tekrar 32/32 → 0–2/32; Lite gürültüde düz bacak kaldırma 18–21/32 → 1/32 |
| 6 | Sentetik üretici squat/otur-kalk'ta ayakları kaydırıyordu (test verisi gerçekçi değildi) | Yukarıdaki hatayı gizliyordu | Ayakta yapılan hareketlerde basan ayak yere sabitlendi | – |
| 7 | Uzak taraftaki bacağın model görünürlük puanı 0,5 altına düşünce ölçüm tamamen reddediliyordu | "Tam görünmeme rağmen ölçmedi" | Görünürlük eşiği 0,5 → 0,35 (düşük güvenle ölçüm); ölçülen bacak kameraya uzak taraftaysa ekranda ve sesli **"Ölçülen bacağınız kameraya yakın tarafta olsun"** uyarısı | – |
| 8 | İskelet, videonun ~inference süresi kadar gerisinde çiziliyor ve telefonda saniyede 10–20 kez yenileniyordu | "Hareketten sonra gecikmeyle oynuyor" | İskelet ekran tazeleme hızında yeniden çiziliyor; hareket eden noktalar son hızlarıyla "şu ana" (en çok 120 ms) taşınıyor. **Yalnızca çizim**: açı, tekrar ve güvenlik sınırları ölçülen noktalardan hesaplanıyor | Gerçek cihazda doğrulanmadı |
| 9 | Kalibrasyon ışık ve görüş açısında da bekliyordu; "sabit dur" kontrolü gürültülü hareket durumuna bağlıydı | Kalibrasyonda takılma, açı gösterilmemesi | Işık/açı yalnızca uyarı; sabitlik açının ±10° içinde kalmasıyla (1,5 sn); kalibrasyonda da canlı açı gösteriliyor; ölçüm güvenilmezse genel mesaj yerine nedeni yazılıyor | – |
| 10 | "Çok uzak" eşiği gövde yüksekliğinin %25'iydi | Yatay telefonda uzak duran hastada ölçüm yok | %20 | – |

Ek araçlar: `scripts/lag-check.ts` (gecikme/RMSE/ölçülebilirlik), `scripts/rep-sweep.ts` (tohum × gürültü × fps tekrar taraması). Yeni testler: `tests/unit/realdevice.test.ts` (9 test). Toplam 168 birim testi geçiyor.

**Gerçek cihazda doğrulanmadı:** Bu düzeltmeler sentetik veriyle ölçüldü. Gerçek telefonda gecikme telafisinin görsel etkisi, uzak taraf uyarısının eşiği ve düşük ışıkta davranış henüz denenmedi. Test için `?debug=1` ile açıldığında üst köşede fps, inference süresi, model ve güvenilmezlik nedeni görünür; bunların ekran görüntüsü sorunun kaynağını hızla gösterir.

## 6. Bağlantılar
- v3 önizleme: https://sercan4141426.github.io/OR/v3/
- v2 önizleme: https://sercan4141426.github.io/OR/v2/
- Canlı demo (v1-ÖÇB): https://sercan4141426.github.io/OR/
- Ekran görüntüleri: `docs/screenshots/20-…28-*.png`, `v3-portrait-*.png`, `v3-landscape-*.png`
