# BUG_TRACKER – Ortak hata listesi (AGENT 10)

Güncelleme: 18.12.2026 · Dal: `claude/v4-overnight`
Durum: ✅ düzeltildi (test var) · 🟡 kısmen · ⬜ açık · 🔒 sunucu gerektirir

Kaynak kısaltmaları: **K** = kullanıcı bildirimi · **DR** = DOCTOR_AGENT_REPORT · **FT** = PHYSIOTHERAPIST_REPORT · **CS** = CLINICAL_SAFETY_REPORT · **QA** = test sırasında bulundu · **CV** = COMPUTER_VISION_REPORT · **UX** = PATIENT_AGENT_REPORT / UI_UX_REPORT

## P0 – Kritik
| # | Sorun | Kaynak | Durum | Çözüm / kanıt |
|---|---|---|---|---|
| B01 | Sesli asistana soru sorulunca cevap yok | K | ✅ | Soru anlama katmanı hiç yoktu. Asistan etkinleştirilmeden susuyordu. Yeni diyalog motoru + AssistantDock; cevap her zaman yazılı da gösteriliyor. `dialog.test.ts` (59), E2E TEST 14–15 |
| B02 | Karşılıklı konuşma yok | K | ✅ | Bas-konuş, eller serbest (yarı çift yönlü, yankı filtresi), yazılı soru. E2E TEST 06, 14, 22 |
| B03 | Kamera/anatomik nokta gecikmesi | K | 🟡 | İlk poz 5,8 sn → 1,9 sn; 640×480; GPU ısınması; ekran hızında çizim + 120 ms kestirim. **Açık:** Web Worker çıkarımı, gerçek cihaz ölçümü |
| B04 | Sabit ekstremiteye hareket yansıması / titreme | K | 🟡 | Sabit diz açısı sapması Full 7,1° → 1,3–1,8°, Lite 10,8–14° → 2,1–4,9° RMS. **Açık:** Lite'ta kısa 16–27° anlık sapmalar (CV §5) |
| B05 | Sol/sağ kimlik karışınca hareketli bacak donuyor | K (v3) | ✅ | Ham kareden ham kareye parite modeli + 1 sn geçmiş oylaması. `realdevice.test.ts`, engine TEST 14 |
| B06 | Yanlış klinik yönlendirme: menisküs onarımında 100° sınır | DR K1 | ✅ | `templates.ts` acl(): ilk 6 hafta ≤ 90°. Test |
| B07 | ÖÇB'de açık zincir 90°→45° kuralı uygulanmıyor | DR K2 | ✅ | `minAngle: 45`. Test |
| B08 | Rotator cuff'ta 1. haftadan aktif omuz elevasyonu | DR K3 | ✅ | Şablonda yok + editörde kontrendikasyon uyarısı. Test |
| B09 | "Diğer" cerrahi türü diz şablonu alıyor | DR K4/K5 | ✅ | Boş şablon. Test |
| B10 | Kırmızı bayrak / acil durum akışı yok, doktora uyarı yok | DR K4, CS R5 | ✅ | Asistan güvenlik katmanı (112, durdurma), doktor panelinde uyarı kartı, seans sonu ağrı ≥7 veya +3 → uyarı. E2E TEST 18, `safety.test.ts` |
| B11 | Örnek egzersiz videosu geç açılıyor | K | ✅ | three.js parçası boşta önceden indiriliyor; ilk kare 160 ms (headless, sayfa içi işaret); hazırlanıyor göstergesi |
| B12 | Doktor çıkışından sonra boş sayfa (çökme) | QA | ✅ | `DoctorGate` eski durumu tutuyordu. E2E V3-01, TEST 01 |

## P1 – Yüksek
| # | Sorun | Kaynak | Durum | Çözüm |
|---|---|---|---|---|
| B13 | Doktorun bekleme/süre değerleri egzersize ulaşmıyor | FT 1, DR Y6 | ✅ | `holdSec` analyzer, guided plan ve oturum ekranlarına iletildi. Test |
| B14 | Programda hedef > sınır gibi çelişkiler kaydedilebiliyor | CS R12 | ✅ | `validateWeeks` + Min° alanı; hata varsa kayıt engelleniyor. E2E TEST 04 |
| B15 | Hasta rotaları korumasız | CS R7 | 🟡 | Erişim kodu kapısı (`PatientGuard`). Gerçek koruma 🔒 |
| B16 | Doktor kimlik doğrulaması yok | CS R1 | 🟡 | Cihazda yerel doktor kaydı + PIN (hash). Demo hesaplar tek dokunuş. Gerçek kimlik 🔒 |
| B17 | KVKK aydınlatma / açık rıza yok | CS R8, R10 | ✅ | Kayıtta aydınlatma metni + zorunlu onay (bulut konuşma tanıma bilgisi dahil). E2E TEST 02 |
| B18 | Program bağlantısı imzasız; onay akışını atlayabilir | CS R2 | ⬜ 🔒 | İmza için sunucu anahtarı gerekir. Kısa vadede: içe aktarılan atamalar "doktor onayı bekliyor" olmalı |
| B19 | Bağlantı sağlık verisini düz base64 taşıyor | CS R3 | ⬜ | Bağlantıdan ad/tanı çıkarılmalı ya da şifrelenmeli |
| B20 | Program başka cihaza gidince atamalar düşebilir | CS R4 | ⬜ | Kod okumasıyla tespit; iki bağlamlı E2E yazılmalı |
| B21 | Sağlık verisi localStorage'da şifresiz | CS R6 | ⬜ 🔒 | PIN'den anahtar türetme (WebCrypto) ya da sunucu |
| B22 | 5 izlenen egzersizde form kontrolü yok; tek 45° öne eğilme eşiği | FT 3–4 | ⬜ | Egzersize özel eşikler (diz fleksiyonu için 15–20°), elle itme ve geriye yaslanma kontrolleri |
| B23 | Frontal düzlem hataları (dinamik valgus, pelvik düşme) görülemiyor | FT 5 | ⬜ | Önden çekim modu + valgus ölçüsü |
| B24 | 8 zamanlayıcılı egzersiz kontrolsüz "tamamlandı" sayılıyor | FT 2 | ⬜ | Heel prop (ekstansiyon kaybı), ankle pump, wall sit, tek ayak denge kamerayla ölçülebilir |
| B25 | Asistan sesli cevabının başlama süresi ölçülmedi | QA | ⬜ | Gerçek cihazda `__orthorehabDialog.speechStartMs` |

## P2 – Orta
| # | Sorun | Kaynak | Durum |
|---|---|---|---|
| B26 | `deletePatient` program ve mesajları silmiyordu | CS R9 | ✅ test |
| B27 | CSV formül enjeksiyonu | CS R14 | ✅ |
| B28 | Erişim kodu `Math.random` | CS R17 | ✅ `crypto.getRandomValues` |
| B29 | Koç cümlesi "Ağrınız yoksa devam edebilirsiniz" | CS R15 | ✅ "Zorlamayın; ağrı varsa durun ve dinlenin." |
| B30 | Bölge çipleri 44 px'ten küçük | QA TEST 21 | ✅ |
| B31 | Güvenilmez ölçümde sınır aşımı sessiz | CS R11 | ⬜ |
| B32 | Denetim kaydı (kim neyi onayladı) yok | CS R13 | ⬜ |
| B33 | Glute bridge'de bel hiperekstansiyonu ölçülemiyor (işaretsiz açı) | FT 7 | ⬜ |
| B34 | Yandan çekimde asimetri kontrolü uzak bacağı kullanıyor | FT 6 | ⬜ |
| B35 | İki taraflı ameliyatlı hastaya yalnız sol taraf atanıyor | DR O1 | ⬜ |
| B36 | Eski E2E "TEST 19" bir kez zaman aşımı (tekrarda geçti) | QA | ⬜ aralıklı |

## P3 – Gelecek
Yüzeyel EMG (arayüz taslağı FT raporunda), wrist/forearm, ayak bileği ve kalça egzersiz modülleri, yürüyüş/adım takibi, çok merkezli doktor yönetimi, sunucu ve senkronizasyon, klinik validasyon çalışması.

## UX bulguları (PATIENT_AGENT_REPORT / UI_UX_REPORT)
| # | Sorun | Önem | Durum | Çözüm |
|---|---|---|---|---|
| U01 | "Koşuya ne zaman başlayabilirim" `start` olarak yorumlanıp kamera açılıyordu ("rapor" içeren soru oturumu bitirebiliyordu) | Kritik | ✅ | Oturumu başlatan/bitiren komutlar yalnız kısa emir cümlelerinde; soru ekli cümleler komut sayılmaz; "aktiviteye dönüş" niyeti. Birim testi + E2E TEST 14 |
| U02 | "Bacağım şişti ve kızardı" anlaşılmıyordu | Kritik | ✅ | Uzuv + şişlik/kızarıklık/morarma kırmızı bayrağı; tanınmayan belirti cümlesinde güvenli geri dönüş (duraklat + doktora başvur). Klinik ifade listesi **doktor onayı gerektirir** |
| U03 | Erişim kodu hastaya hiç gösterilmiyordu | Kritik | ✅ | Kayıt sonrası ve ana ekranda gösteriliyor. E2E TEST 02 |
| U04 | Belirti bildirimi yalnız konuşmaya bağlıydı | Kritik | ✅ | "⚠ Bir sorun var" listesi (ana ekran + egzersiz üst çubuğu), aynı güvenlik akışı. E2E TEST 18 |
| U05 | Yavaş ağda 50 sn ilerleme göstergesi yok | Yüksek | ⬜ | İndirme yüzdesi, aşamalı durum, Wi-Fi önerisi, modeli önceden indirme |
| U06 | Egzersiz ekranında 44 px altı hedefler (Bitir 40 px, PiP 26 px) | Yüksek | 🟡 | Üst/alt çubuk 48 px, PiP 40 px. **Açık:** ağrı ölçeği, referans kontrolleri |
| U07 | Bitir/✕ onaysız; 1/20 tekrarda özet "%100 hedefe ulaşan" | Yüksek | 🟡 | Eksik tekrarda onay penceresi ✅. **Açık:** özette önce tamamlanma oranı |
| U08 | Asistanın 2–3 ayrı kontrolü; ilk soru ~2,5 sn gecikmeli (etkinleştirme) | Yüksek | ⬜ | Tek asistan bileşeni; etkinleştirmeyi dinlemeyle paralel yapmak |
| U09 | Ses kapalıyken sesli koçluğun yazılı karşılığı yok (işitme engelli) | Yüksek | ⬜ | Altyazı şeridi, sayaç parlaması, titreşim |
| U10 | Hasta ana sayfası 5–6,5 ekran uzunluğunda | Yüksek | ⬜ | Üstte tek "Bugün · Sıradaki [Başla]" kartı, geri kalanı sekmelerde |
| U11 | Hastaya geliştirici seçenekleri görünüyordu (sentetik demo, hata simülasyonu) | Yüksek | ✅ | Hasta oturumunda yalnız `?debug=1` ile görünür. **Açık:** "Taslak" rozeti metni |
| U12 | Giriş sayfası yalnız ÖÇB'ye hitap ediyor; `--warn` kontrastı 4,24:1; üst çubuk açısı ile iskelet etiketi farklı (45° / 54°); %150 yazıda kesilme | Orta | ⬜ | UI_UX_REPORT "Dinginlik DS v1" tasarım sistemi |

## Gerçek cihaz geri bildirimi (18.12.2026)
| # | Sorun | Durum | Kök neden / çözüm |
|---|---|---|---|
| D01 | "Tekrar saymıyor" (açı ekranda görünüyor) | ✅ sentetik testte | 1) Ölçüm katmanı görünürlük ≥ 0,35'i kabul ederken tekrar sayan analiz ≥ 0,5 istiyordu: açı görünüyor, sayım hiç yapılmıyordu (v3 genel kontrolünde eşik indirilirken analiz unutulmuştu). Analiz artık aynı eşiği kullanıyor. 2) Başlangıç ve dönüş eşikleri teorik dinlenme açısına göreydi (ör. topuk kaydırmada 5°). Dinlenme açısı 20–25° olan hastada (TKA ekstansiyon kaybı, 2B perspektif) "hazır" onayı hiç gelmiyor ve dönüş tamamlanmıyordu. Artık hasta ~1 sn sabit durunca kendi dinlenme açısı başlangıç kabul ediliyor (aralığın en fazla %45'i). Kalibrasyon da aynı kuralı kullanıyor. Test: `tests/unit/counting.test.ts`. Gerçek cihazda yeniden denenmeli. |
