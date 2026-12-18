# PATIENT_AGENT_REPORT – Hasta deneyimi değerlendirmesi (AGENT 03)

**Tarih:** 2026-12-18 · **Test edilen sürüm:** `claude/v4-overnight` @ `39e4058` (ayrı bir worktree'de derlendi, `vite preview`)
**Yöntem:** Playwright + headless Chromium, telefon görünümü 390×844 (deviceScaleFactor 1, dokunmatik), sahte kamera akışı (`--use-fake-device-for-media-stream`), sahte konuşma tanıma (`window.SpeechRecognition` kuyruğu; gerçek mikrofon yok). Ekran görüntüleri: `/tmp/claude-0/s/399041218460/scratchpad/ux-shots/` (oturuma özel geçici klasör).

> Tüm süreler **headless ölçümdür**; gerçek telefonda (özellikle düşük donanımlı Android, iPhone Safari) farklı olacaktır. Ölçülmeyen hiçbir değer yazılmamıştır. Sahte kamera akışı bir test desenidir (yeşil ekran + sayaç); gerçek insan görüntüsünde landmark kalitesi bu raporda **ölçülmedi**.

---

## 1. Persona yürüyüşleri – özet

| Persona | Akış | Sonuç |
|---|---|---|
| 25 y. sporcu, ÖÇB, sol, 21. gün | kayıt → Dr. Sercan seç → doktor onayı + program → Topuk Kaydırma → kamera kalibrasyonu → sentetik egzersiz → bitir → kaydet | Akış tamamlandı. **"Koşuya ne zaman başlayabilirim?" sorusu egzersizi (kamerayı) başlattı** (bkz. K-1). |
| 45 y. postop, total kalça protezi, sağ, 14. gün | kayıt → Dr. Demo → onay → Köprü (Glute Bridge) → kalibrasyon → egzersiz → kaydet | Akış tamamlandı. "Kalçam çıkar mı?" → *"Bunu anlayamadım"* (THA hastasının en sık sorusu). |
| 70 y. TKA, sağ, 5. gün | boş form gönderme → hata mesajı → kayıt → onay → Topuk Kaydırma → kalibrasyon → hatalı hareket simülasyonu → özet → kaydet | Akış tamamlandı. **"Bacağım şişti ve kızardı" → "Bunu anlayamadım"** (kırmızı bayrak kaçtı, bkz. K-2). "Ne yapacağım anlamadım", "Telefonu nereye koyayım" → anlaşılmadı. |
| Teknolojiye yabancı yaşlı (kök yazı %150) | hasta ana sayfası, egzersiz ekranı | Yatay taşma yok; üst çubukta egzersiz adı "Topuk Kay…" diye kesiliyor; alt sayaç iki satıra kırılıyor (`elderly-150-running.png`). |
| İşitme engelli (ses kapalı) | hatalı hareket simülasyonu, yazılı soru | ⌨️ yazarak sorma egzersiz ekranında da var (iyi). Ses kapalıyken 17 sn boyunca kamera alanında görülen metinler yalnızca "✓ Hazır" ve kontrol düğmeleriydi; sesli koçun söylediği yönlendirmelerin yazılı karşılığı (altyazı) yok. |
| Hareket kısıtlı | dokunma hedefi ölçümü | Egzersiz ekranında 12, hazırlık ekranında 21 adet <44 px hedef (bkz. Y-2). Bitir/✕ tek dokunuşta onaysız bitiriyor. |
| Yavaş internet (400 kbps / 400 ms, service worker kapalı = ilk ziyaret) | ana sayfa → egzersiz → kamera | Ana sayfa 4,25 sn; egzersiz hazırlık ekranı (soğuk açılış) 4,2 sn; örnek animasyon ilk kare 7,4 sn; **kamera + model hazır 50,1 sn** – bu süre boyunca yalnızca "Kamera açılıyor…" yazıyor, ilerleme/kalan süre yok. |

## 2. Ölçümler (headless, 390×844)

| Ölçüm | Değer | Not |
|---|---|---|
| Ana sayfa ilk render (`role-patient` görünür) – yerel ağ | 90–134 ms | 2 çalıştırma |
| Ana sayfa ilk render – 400 kbps/400 ms, SW yok | 4 254 ms | |
| Hasta ana sayfası (program kartı görünür) | 91–109 ms | |
| Egzersiz kartı → hazırlık ekranı (`start-session` görünür) | 68–168 ms | |
| Soğuk açılış → örnek animasyon ilk kare (`.ref-canvas[data-ready=1]`) | 449 ms (yerel) / 7 440 ms (yavaş ağ) | |
| "Başla" → kalibrasyon paneli | 384–434 ms | sahte kamera, model önceden yüklenmiş |
| "Başla" → video `readyState≥2` | 386–436 ms | sahte kamera |
| Yavaş ağ: "Başla" → kalibrasyon mesajı (model indirildi) | 50 093 ms | ilk ziyaret, SW önbelleği yok |
| Sesli soru (sahte tanıma 300 ms dahil) → cevap balonu | ilk soru 2 870–3 156 ms; sonrakiler 340–357 ms | İlk sorudaki ~2,5 sn, ses çıkışını etkinleştirme (`assistant.activate`) beklemesi |
| Niyet çözümleme + cevap üretimi (`__orthorehabDialog.answerMs`) | 0–3 ms | |
| Hasta ana sayfası toplam yükseklik | 4 075–5 528 px (5–6,5 ekran) | |
| Hazırlık ekranı toplam yükseklik | 1 847–1 857 px ("Başla" 2. ekranın altında) | |

## 3. Sorulara cevaplar

- **Hasta ne yapacağını anlıyor mu?** Kısmen. Ana sayfada "Bugün sıradaki egzersiz" diye tek bir büyük eylem yok; ilk egzersiz kartı ~2 000 px aşağıda, mesajlar, program kartı, sesli asistan kartı, istatistikler ve vücut haritasının altında (`home-tiled.png`).
- **Doktor seçebiliyor mu?** Evet, kayıt formunda kart olarak seçim net. Ancak boş gönderimde tek genel hata ("Lütfen tüm alanları doldurun…") çıkıyor, hangi alanın eksik olduğu işaretlenmiyor. Kayıttan sonra **hastaya erişim kodu hiç gösterilmiyor**; başka bir hasta aynı cihazda kayıt olunca önceki hasta "Hasta girişi – erişim kodunu girin" ekranında kilitli kalıyor (`p1-athlete-acl-09-guard.png`).
- **Egzersizi anlıyor mu?** Talimatlar 4 madde, açık. 3B örnek 449 ms'de görünüyor. Ancak örnek panelinin kontrolleri kartın altında **kırpılıyor** (`p3-70y-tka-11-setup.png`), "Taslak · uzman onayı bekliyor" rozeti hastayı tedirgin ediyor, "Sentetik demo" ve "Hatalı hareket simülasyonu" geliştirici seçenekleri hastaya görünüyor.
- **Kameraya konumlanabiliyor mu?** Talimat 1 "2 metre", alt not "2–3 m" diyor (çelişki küçük). Kalibrasyon ilk mesajı yandan çekilen egzersizde de "Kameranın karşısına geçin" – "yan dönün" beklenirken kafa karıştırıcı. Telefonu yere/yatağa nasıl sabitleyeceğine dair görsel çizim yok.
- **Sesli asistana soru sorabiliyor mu?** Arayüz olarak evet: ana sayfada ve egzersiz ekranında 🎤 "Sor" + ⌨️ yazarak sorma var; egzersiz sırasında "kaç tekrarım kaldı" 340 ms'de doğru cevaplandı. Ancak niyet tanıma dar: 9 test sorusunun 4'ü "anlayamadım" ile döndü, 1'i yanlış komut olarak çalıştı.
- **Kendi görüntüsünü görüyor mu?** Evet: kamera alanı ekranın %87'si (390×737 / 844), PiP örnek 117×150 px sağ üstte. Yaşlı hasta için PiP içindeki avatar çok küçük (≈117 px genişlik).
- **Düzeltmeleri anlıyor mu?** Yalnızca sesle. Ses kapalıyken görsel geri bildirim çok az; üst çubuktaki açı ile iskelet üzerindeki açı etiketi zaman zaman farklı (ör. 45° vs 54°, `hearing-running-faults.png`).
- **Okunabilirlik:** Kök yazı 17 px (iyi). Ancak ana sayfada metnin %18–24'ü, özet ekranında %35'i, egzersiz ekranında %18–28'i 14 px'in altında (11–13,6 px: KPI etiketleri, bildirim tarihleri, PiP düğmeleri, grafik eksenleri).
- **Gereksiz durum mesajları:** Egzersiz ekranı v3'e göre temiz. Ana sayfada iki otomatik bildirim ("onaylandı", "programınız hazır") kalıcı kart olarak duruyor; "Sesli asistan" iki ayrı yerde iki ayrı kontrolle var (aşağıda Y-4).

---

## 4. Bulgular (önem sırasına göre)

### Kritik

**K-1 · Soru cümlesindeki "başla" kelimesi egzersizi/kamerayı başlatıyor**
- Gözlem: Hazırlık ekranında "koşuya ne zaman başlayabilirim" → niyet `start` → kamera açıldı, kalibrasyon başladı (`p1-athlete-acl-11b-assistant.png`). Aynı kural ana sayfada sıradaki egzersize gidiyor. Kod incelemesine göre (çalıştırılarak doğrulanmadı) benzer kalıplar da soru içinde tetiklenebilir: `atla` ("ip atlayabilir miyim" → sonraki egzersiz), `devam( et…)?\b` ("devam etmeli miyim" → devam), `rapor` (cümlede geçen her "rapor" → raporu göster / egzersizi bitir).
- Dosya: `src/core/dialog/intents.ts` (RULES sırası: komutlar sorulardan önce; `start: /\bbasla|.../`), tüketici: `src/ui/session/SessionV3.tsx` `onDialogAction`, `src/ui/pages/PatientHome.tsx`.
- Öneri: Komutları yalnızca kısa (≤3 kelime) ve emir kipindeki ifadelerde eşleştir (`^\s*(basla|baslat|hadi basla(yalim)?)\s*$`); cümlede soru eki/kelimesi (`mi/mı/ne zaman/nasıl/-ebilir`) varsa komut sayma. "Ne zaman koşabilirim/yürüyebilirim/araba kullanabilirim" için `return_to_activity` niyeti ekle → "Bunu doktorunuz belirler; programınızda şu an …" + doktora soru iletme önerisi. Kamera açma gibi geri dönüşü zor eylemlerde "Egzersizi başlatayım mı?" teyidi iste.

**K-2 · Yaygın kırmızı bayrak ifadeleri tanınmıyor ("bacağım şişti ve kızardı")**
- Gözlem: 70 y. TKA personası, 5. gün → "Bacağım şişti ve kızardı" → *"Bunu anlayamadım. 'Yardım' diyerek…"*. Kurallar yalnızca "baldır…" veya "çok/ani şişti" kalıplarını yakalıyor; "dizim şişti", "bacağım kızardı", "dizim sıcak", "yaram kızardı" (yara kalıbı "yaram … kızar" gerektiriyor) gibi doğal ifadeler kaçıyor. Tanınmayan cümlede güvenlik ağı yok.
- Dosya: `src/core/dialog/intents.ts` (`RED_FLAG`), `src/core/dialog/answers.ts` (unknown cevabı).
- Öneri: Kırmızı bayrak sözlüğünü organ+belirti çiftleriyle genişlet (`(bacag|diz|baldir|ayak|kol|omuz|kalca|yara)\w* .*(sis|kizar|sicak|morar|akinti)`), klinik ajanla birlikte gözden geçir. **Unknown cevabında** belirti kelimesi (şiş, kızar, ateş, kan, uyuş, nefes) geçiyorsa varsayılan olarak "Bu bir belirti olabilir; egzersizi durdurun, doktorunuza bildirilsin mi?" akışına düş. Ortopedi uzmanı onayı gerekir.

**K-3 · Hastaya erişim kodu gösterilmiyor; aynı cihazda ikinci kayıt ilk hastayı kilitliyor**
- Gözlem: Kayıt sonrası bekleme ekranında ve hasta ana sayfasında erişim kodu yok (`04-pending.png`, ölçüm: `pendingHasCode=false`). Aynı tarayıcıda 3 persona kayıt olunca ilk ikisi `PatientGuard` ekranına düştü ve kodu bilmedikleri için giremezler. Kodu yalnızca doktor panelinde görülebiliyor. Tarayıcı verisi silinirse hasta programına ulaşamaz.
- Dosya: `src/ui/pages/PatientRegister.tsx`, `src/ui/pages/PatientHome.tsx` (bekleme ve ana görünüm), `src/ui/pages/PatientGuard.tsx`.
- Öneri: Kayıt tamamlanınca "Erişim kodunuz: K7M2PQ – not alın / ekran görüntüsü alın / paylaş" kartı; ana sayfada "Profilim" altında kod; Guard ekranında "Kodumu bilmiyorum → doktorunuzdan isteyin" yardımı ve "Bu cihazdaki profiller" listesi (kodu bilinen).

### Yüksek

**Y-1 · Yavaş ağda kamera/model hazır olana kadar 50 sn geri bildirim yok**
- Gözlem: 400 kbps'de "Başla"ya basıldıktan sonra 50,1 sn yalnızca "Kamera açılıyor…" (`slow-04-camera-loading-1s.png`). Yaşlı hasta uygulamanın donduğunu düşünür.
- Dosya: `src/ui/session/SessionV3.tsx` (loading kutusu), `src/pose/mediapipe.ts` (indirme ilerlemesi).
- Öneri: İndirme yüzdesi ("Hareket analiz modeli indiriliyor %38 – yalnızca ilk seferde"), 10 sn sonra "Wi-Fi'ye bağlanmanız önerilir", ilk ziyarette ana sayfada model ön-indirme ("Çevrimdışı kullanıma hazırla" düğmesi / SW precache) ve hazırlık ekranında modelin hazır olup olmadığını gösteren rozet.

**Y-2 · Egzersiz ekranında çok sayıda küçük dokunma hedefi**
- Ölçüm (390×844): ✕ Çık 36×40, Tam ekran 34×40, PiP "+" ve "✕" 26×26, PiP ⏸ 19×26, 1× 26×26, Görünüm 35×26, Kalibrasyon "Atla" 34×25, 🔊 43×40, ⏸ 31×40, **Bitir 55×40**; hazırlık ekranında örnek kontrolleri 30–92×38, ağrı ölçeği 0–10 düğmeleri 26×42; özet "Tablo" 45×25.
- Dosya: `src/styles.css` (`.s3-top`, `.s3-bottom`, `.pip-btns`, `.ref-controls button {min-height:38px}`, `.pain-scale button {min-height:42px}`, `.linkish`), `src/ui/session/PipWindow.tsx`, `src/ui/components/PainScale.tsx`.
- Öneri: Tüm hasta tarafı hedefler ≥48×48 (görsel küçük olsa da `::before` ile genişletilmiş dokunma alanı); ağrı ölçeği 2 satır (0–5, 6–10) 52 px kareler ya da kaydırıcı + büyük sayı; "Bitir" ≥96×52.

**Y-3 · "Bitir" ve "✕" onaysız; 1/20 tekrarda bitirince özet "%100 hedefe ulaşan" diyor**
- Gözlem: Tek dokunuşla seans bitiyor; özet 1/20 tekrar için "%100 Hedefe ulaşan", "%100 Güvenilir ölçüm" gösteriyor (`p3-70y-tka-15-summary.png`) – hasta görevi tamamladığını sanabilir.
- Dosya: `src/ui/session/SessionV3.tsx` (`finish`, özet KPI'ları).
- Öneri: Tekrarların <%80'inde "19 tekrar kaldı. Bitirmek istiyor musunuz? [Devam et] [Bitir]" alt sayfası; özette ilk satır "1/20 tekrar tamamlandı – program tamamlanmadı" ve oran yerine "tamamlanan tekrarların hepsi hedefe ulaştı (1/1)".

**Y-4 · Sesli asistan iki/üç ayrı kontrolde; ilk soruda ~2,5 sn gecikme**
- Gözlem: Ana sayfada "🔊 Sesli asistan: bugünüm" + "Asistana sorun 🎤 Sor ⌨️ Eller serbest" + aşağıda ayrı "🔊 Sesli Asistanı Etkinleştir / Sesli asistan kapalı" kartı; hazırlık ekranında da "Sesli asistan" kartı + en altta "Asistana sorun" kartı. Hangisinin ne yaptığı belirsiz. İlk 🎤 dokunuşunda cevap 2,9–3,2 sn, sonrakiler ~0,35 sn (ses etkinleştirme beklemesi).
- Dosya: `src/ui/components/AssistantDock.tsx`, `src/ui/components/VoiceAssistantControl.tsx`, `src/ui/pages/PatientHome.tsx`, `src/ui/session/SessionV3.tsx`.
- Öneri: Tek "Asistan" bileşeni: büyük 🎤 Sor, yanında ⌨️, ses seviyesi/kapat tek menüde; etkinleştirme ilk dokunuşta arka planda yapılsın, dinleme hemen başlasın (activate ile listenOnce'ı paralel başlat). Örnek soruları dokunulabilir "öneri çipleri" olarak göster ("Nasıl yapılır?", "Kaç tekrar kaldı?", "Ağrım var").

**Y-5 · Ses kapalıyken (işitme engelli) yönlendirmelerin yazılı karşılığı yok**
- Gözlem: Hatalı hareket simülasyonunda 17 sn boyunca kamera alanında yazılı düzeltme görülmedi; sesli koç metinleri (`VoiceCoach`) ekranda altyazı olarak yok. Güvenlik durdurması dışında görsel uyarı (renk, titreşim) sınırlı.
- Dosya: `src/ui/session/SessionV3.tsx` (`.s3-feedback`, `speak()`), `src/core/coach.ts`.
- Öneri: "Altyazı" ayarı (varsayılan: ses kapalıysa açık): koçun son cümlesi alt bölgede tek satır, 3 sn; tekrar sayıldığında sayaç kısa yeşil parlama + titreşim; hata durumunda ilgili eklemde turuncu halka.

**Y-6 · Ana sayfa çok uzun; "bugün ne yapacağım" ilk ekranda yok**
- Gözlem: Ana sayfa 4 075–5 528 px; ilk egzersiz kartı ~2 000 px'te. Üstte "Çıkış" düğmesi adın hemen altında büyük ve kolay dokunuluyor.
- Dosya: `src/ui/pages/PatientHome.tsx`, `src/ui/components/ProgramCards.tsx`, `src/ui/components/PatientCards.tsx`, `src/ui/components/BodyMap.tsx`.
- Öneri: İlk ekran = "Bugün: 2/5 egzersiz · Sıradaki: Topuk Kaydırma [Başla]" büyük kart + asistan; program ayrıntısı, vücut haritası, hatırlatmalar, istatistikler "Programım" ve "İlerleme" sekmelerine. "Çıkış" profil menüsüne.

**Y-7 · Hasta arayüzünde geliştirici seçenekleri ve "taslak" uyarısı**
- Gözlem: Hazırlık ekranında "🧪 Sentetik demo" ve "Hatalı hareket / sınır aşımı simülasyonu" seçenekleri; özet ekranında "Sentetik demo" yazıyor; örnek panelinde "Taslak · uzman onayı bekliyor"; ana sayfa altında "Geliştirici test ekranı" bağlantısı.
- Dosya: `src/ui/session/SessionV3.tsx`, `src/ui/reference/ReferencePanel.tsx`, `src/ui/pages/Home.tsx`.
- Öneri: Sentetik/simülasyon seçeneklerini yalnızca `?debug=1` veya kütüphane (kayıtsız deneme) modunda göster; "taslak" bilgisini hasta yerine doktor panelinde ve "Hakkında" sayfasında göster.

### Orta

**O-1 · Açılış sayfası yalnızca ÖÇB hastasına hitap ediyor** – "Ön çapraz bağ ameliyatı sonrası", "ÖÇB ameliyatı oldum…" (`src/ui/pages/Home.tsx`). TKA/THA/omuz hastası yanlış yerde olduğunu düşünür. Öneri: "Ameliyat sonrası evde rehabilitasyon" + desteklenen ameliyat listesi.

**O-2 · Kayıt formu hata gösterimi genel** – boş gönderimde tek satır hata, alan vurgusu yok; "Yaş" sayısal klavye iyi, ancak tarih seçici yaşlı için zor (`src/ui/pages/PatientRegister.tsx`). Öneri: alan bazlı hata + `aria-invalid`, "Ameliyat tarihi" için "X gün önce" hızlı seçim çipleri.

**O-3 · Örnek panel kontrolleri kırpılıyor (hazırlık ekranı)** – 390 px'de "Hareket eden / Sabit kalacak" çiplerinin altındaki düğme satırı kartın dışında kalıyor (`src/ui/reference/ReferencePanel.tsx`, `.ref-controls`). Öneri: kontrolleri tek satır yatay kaydırma ya da "⚙ Görünüm" menüsü.

**O-4 · Kalibrasyon mesajı yan görünüm egzersizinde "Kameranın karşısına geçin"** (`SessionV3.tsx` `CHECKS.person`). Öneri: egzersizin `view` değerine göre "Kameranın görüş alanına girin, yan dönerek uzanın" + küçük yerleşim çizimi (telefon–hasta–mesafe).

**O-5 · Toplam tekrar "0 / 20" gösterimi, programda "10 × 2"** – hasta 20 tekrarı tek seferde yapması gerektiğini sanabilir (`.s3-bottom .cnt`). Öneri: "Set 1/2 · 0/10 tekrar" birincil, toplam ikincil.

**O-6 · Üst çubuktaki açı ile iskelet etiketi farklı değerler gösterebiliyor** (45° vs 54°, `hearing-running-faults.png`; HUD güncellemesi kısıtlı, overlay öngörücülü). Öneri: Tek kaynak – ya üst çubukta ya iskelette göster; ikisi aynı değeri kullanmalı.

**O-7 · Büyük yazı (%150) ile egzersiz adı kesiliyor, alt sayaç iki satıra kırılıyor** (`src/styles.css` `.s3-top .name`, `.s3-bottom`). Öneri: Ad yerine kısa ad + açı; alt bar `clamp()` ile ölçeklenen tek satır.

**O-8 · Asistan "Bunu anlayamadım" cevabı yönlendirmesiz** – Öneri: "Şunları sorabilirsiniz" + 3 dokunulabilir öneri çipi + "Doktoruma mesaj olarak gönder" seçeneği (`AssistantDock.tsx`, `answers.ts`).

### Düşük

- **D-1** "Araştırma prototipi" rozeti turuncu (#b26a00) beyaz üzerinde 4,24:1 (13 px metin için AA altı) – `src/styles.css` `.badge.warn`.
- **D-2** "Eller serbest" onay kutusu 44 px görünür kare, etiketi küçük; açıklaması yok (ne zaman dinler?).
- **D-3** Özet grafiğinde Y ekseni −20°'den başlıyor, 11 px eksen yazıları (`src/ui/components/LineChart.tsx`).
- **D-4** Talimat "2 metre" / alt not "2–3 m" tutarsızlığı (`src/core/exercises.ts` talimatları, `SessionV3.tsx`).
- **D-5** Otomatik bildirimler okunduktan sonra da ana sayfada kalıyor; "okundu" durumu yok (`src/ui/components/ProgramCards.tsx` `PatientMessages`).

---

## 5. Persona bazında kısa notlar

- **Sporcu (25):** Hızlı ilerliyor; "ne zaman koşarım / spora dönerim" sorusu en önemli motivasyon sorusu ve şu an yanlış komut tetikliyor (K-1). İlerleme grafiği ve faz hedefleri bu kullanıcıyı motive ediyor.
- **45 y. THA:** Kalça çıkığı önlemleri ("bacak bacak üstüne atma, 90°'den fazla eğilme") sorulamıyor; asistan tanımıyor. Program kartında yük verme bilgisi var, iyi.
- **70 y. TKA:** En zorlanan kullanıcı: uzun ana sayfa, küçük ağrı düğmeleri, onaysız Bitir, belirti cümlesinin anlaşılmaması, kodunu bilmemesi.
- **Teknolojiye yabancı:** "Sentetik demo / Ön kamera / Arka kamera / Eller serbest / Tam ekran / PiP" kavramları yük; tek "Başla" yolu olmalı (kamera varsayılan, ön kamera varsayılan).
- **İşitme engelli:** Yazılı soru mevcut (iyi); koç altyazısı eksik (Y-5).
- **Hareket kısıtlı:** Yerde uzanırken telefona uzanmak zor; sesli "dur/devam/bitir" mevcut, ancak K-1 nedeniyle komut/soru ayrımı güvenilir olmalı. Büyük hedefler (Y-2).
- **Yavaş internet:** İlk ziyarette 50 sn model bekleme (Y-1). İkinci ziyarette SW önbelleği ile hızlanması beklenir (bu raporda ölçülmedi).

## 6. Tekrarlanabilirlik
Betikler: `/tmp/claude-0/s/399041218460/scratchpad/uxscripts/walk.cjs` (persona akışları, dokunma hedefi/yazı boyutu denetimi, sahte konuşma tanıma) ve `ref.cjs` (örnek animasyon açılma süresi, normal/yavaş ağ). Ham sonuçlar: `/tmp/claude-0/s/399041218460/scratchpad/ux-shots/results.json`. (Geçici oturum klasörüdür; kalıcı değildir.)
