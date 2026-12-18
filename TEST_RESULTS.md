# TEST_RESULTS – Test sonuçları (AGENT 08)

Tarih: 18.12.2026 · Dal: `claude/v4-overnight`

## Özet
| Paket | Komut | Sonuç |
|---|---|---|
| Birim testleri | `npm test` | **243 / 243 geçti** (v3 sonunda 168) |
| Eski E2E (v1–v3 senaryoları) | `npm run e2e` | **14 / 14 geçti** |
| Gerçek fotoğrafta MediaPipe | `npm run e2e:real` | 2 / 2 (omuz abdüksiyonu 98° / 103°, beklenen ~90°; v3'te çalıştırıldı, v4'te model kodu değişmedi) |
| **TEST 01–25 senaryo paketi** | `npm run build && node tests/e2e/run-v4.mjs` | **25 / 25 otomatik PASS**; 12'si gerçek cihazda ayrıca doğrulanmalı |

### Test ortamı
- Headless Chromium (Playwright 1.63), Pixel 7 görünümü (390×844) ve 1280×900 masaüstü.
- **Sahte kamera:** Chromium test deseni; insan görüntüsü yok.
- **Sahte konuşma tanıyıcı:** Sayfaya enjekte edilen `SpeechRecognition` betikli Türkçe metin döndürür. Böylece STT sonucu → niyet → cevap → TTS kuyruğu → uygulama eylemi zinciri otomatik test edilir.
- **Sentetik hasta:** Doğru açısı bilinen hareket ve gürültü modelleri.
- **Gerçek hasta verisi, gerçek mikrofon, gerçek kamera, gerçek telefon kullanılmadı.** Bu yüzden "PASS (otomatik)" sonuçları gerçek cihaz doğrulamasının yerine geçmez.
- Konsol hataları, sayfa hataları ve başarısız ağ istekleri her senaryoda kaydedildi. Hiçbir senaryoda beklenmeyen konsol veya sayfa hatası yok.

## TEST 01–25
| # | Senaryo | Sonuç | Kanıt / not | Gerçek cihazda doğrulanmalı |
|---|---|---|---|---|
| TEST 01 | Yeni doktor kaydı | PASS (otomatik) + MANUAL VALIDATION REQUIRED | kayıt + yanlış PIN reddi + doğru PIN girişi | gerçek kimlik/diploma doğrulaması yok (sunucu gerekir) |
| TEST 02 | Yeni hasta kaydı ve doktor seçimi | PASS | aydınlatma onayı olmadan kayıt engellendi; yeni kayıtlı doktor seçilebildi; durum: onay bekliyor | – |
| TEST 03 | Doktorun hastayı onaylayıp egzersiz ataması | PASS |  | – |
| TEST 04 | Haftalık hareket açıklığı hedefinin belirlenmesi (doğrulama dahil) | PASS | hedef>sınır kaydı engellendi; 1. hafta 70°/≤80° onaylandı | – |
| TEST 05 | Hastanın egzersizi açması (örnek hareket hızlı görünür) | PASS | örnek hareketin ilk karesi 125 ms (headless) | – |
| TEST 06 | Kamera ve mikrofon izinleri (izin verildi) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | kamera açıldı; sahte mikrofon/tanıma ile cevap: "Siz: kaç tekrarım kaldıBu sette 10 tekrar kaldı, sonra 1 set…" | gerçek iPhone Safari / Android Chrome izin diyalogları |
| TEST 07 | Anatomik noktaların algılanması (gerçek MediaPipe, sahte kamera akışı) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | model çalışıyor: 7 fps · 141.9 ms · full/GPU · no_person. Gerçek insan görüntüsünde doğruluk: npm run e2e:real (fotoğraf testi) | gerçek kişide ve gerçek telefonda landmark kalitesi |
| TEST 08 | Sağ bacak sabitken sol bacağın hareketi (sentetik) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | 10 sentetik birim testi geçti | gerçek kişide sabit bacakta yapay açı değişimi ölçümü |
| TEST 09 | Sol bacak sabitken sağ bacağın hareketi (sentetik) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | 4 sentetik birim testi geçti | gerçek kişide |
| TEST 10 | Hastanın doğru egzersiz yapması (sentetik hasta) | PASS | 2 / 20 tekrar ✔ 2 · ✖ 0 · doğruluk %100Set 1/2 · kalan 18 tekrar · ⏱ 0:13 | – |
| TEST 11 | Hastanın yanlış egzersiz yapması (sentetik: sınır aşımı) | PASS | güvenlik durdurması gösterildi | – |
| TEST 12 | Eksik tekrar tam sayılmaz (sentetik) | PASS | 5 sentetik birim testi geçti | – |
| TEST 13 | Hasta kameradan çıkınca ölçüm durur (sentetik) | PASS | 2 sentetik birim testi geçti | – |
| TEST 14 | Hastanın sesli asistana soru sorması (sahte konuşma tanıma) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | 6/6 soru doğru cevaplandı ("koşuya ne zaman başlayabilirim" oturumu başlatmadı); cevap hazırlama süresi 0–3 ms | gerçek Türkçe konuşma tanıma doğruluğu (gürültü, aksan, yaşlı ses) |
| TEST 15 | Sesli asistanın cevap vermesi (ses çıkışı kuyruğa giriyor) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | cevap seslendirme kuyruğuna girdi (headless ses motoru başlama zamanı bildirmedi) | hoparlörden gerçek Türkçe ses ve anlaşılırlık |
| TEST 16 | Sesli komutla egzersizin durdurulması | PASS | duraklatıldı, sayım durdu; "devam et" ile sayım sürdü (TEST 17 dahil) | – |
| TEST 17 | Sesli komutla egzersizin devam ettirilmesi | PASS | TEST 16 ile aynı oturumda doğrulandı | – |
| TEST 18 | Hastanın ağrı / kırmızı bayrak bildirmesi | PASS | ağrı → puan istendi + duraklatıldı; kırmızı bayrak (ses ve ⚠ düğmesi) → durdurma + yalnız tedavi eden doktora uyarı | – |
| TEST 19 | Egzersiz raporunun doktor paneline ulaşması | PASS (otomatik) + MANUAL VALIDATION REQUIRED | aynı cihazda kaydedilen seans doktor sayfasında | farklı cihazlar arası aktarım sunucu gerektirir (bkz. CLINICAL_SAFETY_REPORT R4) |
| TEST 20 | Yavaş internet bağlantısı (~400 kbps, 400 ms) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | ana sayfa 4.3 sn, örnek hareket +3.4 sn (ilk ziyaret, önbellek yok) | gerçek mobil ağ; ikinci ziyarette SW önbelleği |
| TEST 21 | Mobil cihaz kullanımı (Pixel 7 görünümü, dokunma hedefleri) | PASS (otomatik) + MANUAL VALIDATION REQUIRED | tüm dokunma hedefleri ≥ 44 px | gerçek iPhone/Android, yaşlı kullanıcı testi |
| TEST 22 | Mikrofon izninin reddedilmesi → yazılı soru alternatifi | PASS | hata mesajı + yazılı soru kutusu açıldı, cevap geldi | – |
| TEST 23 | Kamera izninin reddedilmesi | PASS | Kamera izni verilmedi. Tarayıcı ayarlarından kamera iznini açın. | – |
| TEST 24 | Yanlış doktor hesabından / yetkisiz hasta erişimi | PASS (otomatik) + MANUAL VALIDATION REQUIRED | başka doktor engellendi; kod bilmeyen cihaz hasta sayfasını açamadı | istemci tarafı koruma; gerçek yetkilendirme sunucu gerektirir |
| TEST 25 | Egzersiz sırasında bağlantının kesilmesi | PASS (otomatik) + MANUAL VALIDATION REQUIRED | çevrimdışıyken sayım sürdü ve seans cihaza kaydedildi | gerçek kamera ile çevrimdışı (model önbellekteyse) ve sunucu senkronu |

## Bu gece testlerle bulunup düzeltilen hatalar
- **Doktor çıkışından sonra boş sayfa:** Giriş ekranı eski oturum kimliğini bileşen durumunda tutuyordu; panel doktorsuz açılıp çöküyordu. v3 E2E'deki "aralıklı" hatanın nedeni buydu. → `DoctorGate.tsx`
- **Kayıt ekranının çıkıştan sonra da açık kalması.** → `DoctorGate.tsx`
- Bölge çiplerinin 44 px'ten küçük olması (TEST 21). → `styles.css`
- UX ajanının bulduğu: "Koşuya ne zaman başlayabilirim?" sorusu oturumu başlatıyordu → komut kapısı + yeni niyet; TEST 14'e eklendi.
- "⚠ Bir sorun var" düğmesiyle sese bağlı olmayan belirti bildirimi ve hastaya erişim kodunun gösterilmesi; TEST 02 ve TEST 18'e eklendi.
- Kalibrasyon hızlandığı için eski V3-09 testinin kalibrasyon panelini bulamaması (test toleranslı hale getirildi).

## Gerçek cihazda yapılması gereken kontrol listesi
1. iPhone Safari ve Android Chrome: kamera ve mikrofon izin diyalogları, "🎤 Sor" ile 12 örnek soru, gürültülü ortam.
2. Gerçek kişide topuk kaydırma ve ayakta diz fleksiyonu (sağ ve sol): sabit bacak açısındaki oynama ve gonyometreyle karşılaştırma.
3. `?debug=1` ile fps, çıkarım ms, model/delege; `window.__orthorehabDialog` ile sesli cevap gecikmesi.
4. Yaşlı kullanıcıyla kullanılabilirlik (büyük yazı, tek elle kullanım).
