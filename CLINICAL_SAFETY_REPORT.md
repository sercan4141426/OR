# OrthoRehab – Klinik Güvenlik ve Veri Güvenliği Raporu (AGENT 09)

**Tarih:** 2026-12-17
**İncelenen sürüm:** `2c74bc3` (main, çalışma ağacı)
**Hazırlayan:** AGENT 09 – Klinik güvenlik ve veri güvenliği ajanı

> **Önemli uyarı:** Bu belge bir **mühendislik risk değerlendirmesidir, hukuki görüş değildir.** KVKK, GDPR, EU MDR, TİTCK ve FDA konusundaki tespitler genel bilgiye dayanır ve kodun okunmasıyla elde edilmiştir. Ürün ticarileştirilmeden veya gerçek hastayla kullanılmadan önce bir veri koruma hukukçusu, düzenleyici işler (regulatory affairs) uzmanı ve klinik sorumlu hekim tarafından gözden geçirilmelidir.
>
> Bu raporda gerçek hasta verisi kullanılmamıştır; örnekler `src/data/demo.ts` içindeki kurgusal profillere dayanır.

---

## 1. Kapsam ve yöntem

İncelenen dosyalar (yalnızca okuma; bu raporun dışında hiçbir dosya değiştirilmemiştir):

- Veri katmanı: `src/data/store.ts`, `models.ts`, `transfer.ts`, `programs.ts`, `analytics.ts`, `demo.ts`, `doctors.ts`
- Kimlik/oturum: `src/ui/appStore.ts`, `src/ui/pages/DoctorGate.tsx`, `PatientLogin.tsx`, `PatientRegister.tsx`, `src/App.tsx`, `src/ui/router.ts`
- Doktor/hasta sayfaları: `DoctorDashboard.tsx`, `DoctorPatient.tsx`, `PatientHome.tsx`, `PatientExercise.tsx`, `ImportProgram.tsx`, `components/ProgramEditor.tsx`
- Kamera ve poz: `src/pose/CameraPoseSource.ts`, `src/pose/mediapipe.ts`, `src/ui/session/SessionV3.tsx`, `drawEngine.ts`, `src/ui/pages/IsometricLab.tsx`
- Ses: `src/platform/assistant.ts`, `src/platform/voice.ts`, `src/core/coach.ts`
- Platform/ağ: `src/platform/index.ts`, `public/sw.js`, `vite.config.ts`, `capacitor.config.json`, `index.html`

Yöntem: statik kod okuma, `fetch`/`http`/`getImageData`/`MediaRecorder`/`localStorage` vb. aramaları. Tarayıcıda dinamik ağ trafiği yakalaması yapılmamıştır; aşağıdaki "cihazdan çıkmıyor" tespitleri kod okumasına dayanır ve bir ağ izleme testiyle (ör. Playwright `page.on('request')`) doğrulanmalıdır.

---

## 2. Veri envanteri ve KVKK/GDPR değerlendirmesi

### 2.1 İşlenen veri kategorileri

| Kategori | Alanlar (kaynak: `src/data/models.ts`) | KVKK/GDPR niteliği |
|---|---|---|
| Kimlik | `Patient.name`, `age`/`birthYear`, `accessCode`, `id` | Kişisel veri |
| Sağlık | `diagnosis`, `surgeryType`, `surgeryDate`, `affectedSide`, `acl` (greft, menisküs vb.), `notes` | **Özel nitelikli kişisel veri** (KVKK m.6, GDPR m.9) |
| Klinik ölçüm | `SessionRecord.summary` (açılar, tekrar, kalite, form hataları), `painBefore/painAfter`, `patientNote` | **Özel nitelikli (sağlık)** |
| Tedavi planı | `RehabProgram.weeks` (hedef açı, yük verme, yasaklar, doktor notları), `Assignment` | **Özel nitelikli (sağlık)** |
| İletişim | `Message.text` (doktor ↔ hasta, sistem bildirimleri – hasta adı, yaş, ameliyat türü içerir) | Sağlık verisi içerebilir |
| Ses (geçici) | Web Speech API ile mikrofondan alınan konuşma | Kişisel veri; tarayıcıya göre buluta gidebilir (bkz. 3.2) |
| Görüntü (geçici) | Kamera akışı | Kişisel veri; kodda kaydedilmiyor (bkz. 3.1) |

### 2.2 Verinin saklandığı yer

- Tüm uygulama verisi **tek bir anahtar altında, düz JSON olarak, şifresiz** `localStorage['orthorehab.v1']` içinde tutulur (`src/data/store.ts` → `DataStore.commit()`, `src/ui/appStore.ts` → `backend()`).
- Ek anahtarlar: `orthorehab.patient` (son hasta id'si, localStorage), `orthorehab.session` (doktor oturumu, sessionStorage), `orthorehab.voice` (ses düzeyi), hatırlatıcı saatleri (`PatientCards.tsx`).
- Sunucu, bulut veritabanı veya analitik yoktur. Veri **yalnızca cihazdadır**; ancak:
  - Aynı tarayıcı profilini kullanan herkes DevTools/uzantı/XSS ile tüm hastaların verisini okuyabilir.
  - Hasta ve doktor paneli **aynı origin'i ve aynı localStorage'ı paylaşır**; aynı cihazda kayıtlı tüm doktorların tüm hastaları tek blokta durur.
  - Capacitor (Android/iOS) paketinde WebView localStorage'ı da şifresizdir; cihaz yedeklerine (Android auto-backup, iCloud) dahil olabilir – `android/app/src/main/AndroidManifest.xml` içinde `allowBackup` ayarı kontrol edilmelidir.

### 2.3 Aydınlatma ve açık rıza

- Kodda KVKK aydınlatma metni, açık rıza onay kutusu veya gizlilik politikası **bulunmuyor** (`grep KVKK|rıza|aydınlatma|consent` → sonuç yok).
- `PatientRegister.tsx` yalnızca "Bu bir demo uygulamadır; gerçek kişisel sağlık bilgilerinizi girmeyin." uyarısı içeriyor. Demo için makul; gerçek kullanım için yetersiz. Sağlık verisi için KVKK m.6 kapsamında açık rıza veya kanuni istisna (hekimlik/tedavi hizmeti, sır saklama yükümlülüğü altındaki kişilerce) gerekir; kamera ve mikrofon kullanımı için ayrıca katmanlı bilgilendirme önerilir.

### 2.4 Saklama süresi (retention)

- Süre sınırı yok; veri süresiz kalır. Otomatik silme, arşivleme veya "X gün sonra temizle" mekanizması yok.

### 2.5 Silme (unutulma hakkı)

- Doktor tarafında `DoctorPatient.tsx` → "Hastayı sil" → `DataStore.deletePatient()` çağrılır.
- **Eksik silme (kod hatası):** `deletePatient()` yalnızca `patients`, `assignments`, `sessions` dizilerini temizler; **`programs` ve `messages` dizilerini silmez** (`src/data/store.ts`, `deletePatient`). Sistem mesajı "Yeni hasta talebi: <ad> (<ameliyat>, <yaş> yaş)" (`src/data/programs.ts` `registerPatient`) ve tüm program sürümleri silinen hastadan sonra da localStorage'da kalır. Bu, silme talebinin eksik yerine getirilmesi anlamına gelir.
- Hasta tarafında "verilerimi sil", "bu cihazdan çıkış yap" veya "profilimi unut" seçeneği yok. `rememberPatient(null)` fonksiyonu var ama UI'da bağlanmamış.
- Kopyalar: Paylaşılan program bağlantıları, indirilen JSON/CSV dosyaları ve tarayıcı geçmişindeki URL'ler uygulama dışında kalır; uygulama içinden silinemez.

### 2.6 Dışa aktarma (taşınabilirlik)

- Hasta: `PatientHome.tsx` → `makeResults()` → şifresiz JSON (hasta nesnesinin tamamı + tüm seanslar) Web Share veya indirme ile.
- Doktor: `DoctorDashboard.tsx` → "Hastalarımı yedekle" (yalnızca kendi hastaları filtreleniyor – olumlu), `DoctorPatient.tsx` → CSV (ad ve serbest metin not dahil).
- **CSV formül enjeksiyonu:** `src/data/analytics.ts` `sessionsToCsv` yalnızca `",;\n` karakterlerini kaçırır; `=`, `+`, `-`, `@` ile başlayan hücreler (ör. hastanın yazdığı `patientNote`) Excel'de formül olarak çalışabilir.

### 2.7 Cihazlar arası paylaşım bağlantıları (program link)

`src/data/transfer.ts` → `programLink()`:

- Bağlantı `…#/import/<base64url(JSON)>` biçimindedir. JSON, **`Patient` nesnesinin tamamını** (ad, yaş, tanı, ameliyat tarihi, taraf, `notes`, ÖÇB ayrıntıları, `accessCode`, `doctorId`, `status`) ve tüm `assignments` dizisini içerir.
- **Şifreleme yok:** base64 yalnızca kodlamadır; bağlantıyı gören herkes sağlık verisini okuyabilir.
- **İmza/bütünlük yok:** Herkes bu JSON'u elle üretip geçerli bir bağlantı oluşturabilir.
- Hash (`#`) sunucuya gönderilmez (olumlu), ancak bağlantı WhatsApp/SMS/e-posta sunucularında, pano geçmişinde, tarayıcı geçmişinde ve senkronize tarayıcı profillerinde düz metin olarak kalır.
- `ImportProgram.tsx` → `store.merge({ patients: [patient], assignments })` gelen `status`, `doctorId` ve atamaları **doğrulamadan** yazar. Sonuçları:
  - Sahte/değiştirilmiş bir bağlantı `status: 'approved'` ile doktor onayı akışını atlayabilir.
  - `programId` içermeyen atamalar `syncAssignments()` tarafından devre dışı bırakılmaz (`src/data/programs.ts`, yalnızca `a.programId` olanları kapatıyor). Dolayısıyla elle üretilmiş bir bağlantı keyfi `targetAngle`/`maxAngle` değerli egzersizleri **doktor onayı olmadan aktif** hale getirebilir.
  - Aynı `patient.id` ile içe aktarma, cihazdaki mevcut hasta kaydının alanlarını üzerine yazar.
- **Olası işlevsel hata (kod okumasıyla tespit, test ile doğrulanmalı):** Bağlantı `RehabProgram` nesnelerini taşımıyor, ama v3'te atamalar `programId` taşıyor. Hastanın cihazında `activeProgram()` boş döneceği için `PatientHome` açılışında çağrılan `syncAssignments()` bu atamaların hepsini `active: false` yapar. Yani v3 doktor programı başka cihaza bağlantıyla gönderildiğinde hasta egzersiz listesini boş görebilir. Bu, "doktorun reçetesi hastaya ulaşmıyor" türünden klinik bir risktir.

---

## 3. Kamera ve ses verisinin işlenmesi

### 3.1 Kamera görüntüsü cihazdan çıkıyor mu?

Kod okumasına göre **hayır**:

- `CameraPoseSource.ts`: `getUserMedia({ audio: false, video: … })`; kareler yalnızca `PoseLandmarker.detectForVideo()` ile **cihaz üzerinde** (WASM/WebGL) işlenir. WASM ve lite/full modeller uygulamayla birlikte gelir (`public/mediapipe`, `public/models`).
- Projede `MediaRecorder`, `toDataURL`, `toBlob`, `fetch(...POST)`, `XMLHttpRequest`, `WebSocket` veya `sendBeacon` kullanımı yok.
- `getImageData` yalnızca iki yerde: `drawEngine.ts` `meanLuma()` (32×18 piksel parlaklık ortalaması, saklanmıyor) ve `IsometricLab.tsx` (dizüstü küçük yama, yalnızca bellekte karşılaştırma). Hiçbiri kalıcı depoya yazılmıyor.
- Seansa kaydedilen şey `SessionRecord.summary` (sayısal özet) – görüntü veya ham landmark akışı değil.
- Tek dış ağ çağrısı: `heavy` model seçilirse `storage.googleapis.com` adresinden model dosyası **indirilir** (yalnızca GET; görüntü gönderilmez, ancak kullanıcının IP adresi Google'a görünür). `public/sw.js` bu modeli önbelleğe alır.
- Kamera durdurulduğunda `stop()` çağrılıyor (`SessionV3.tsx` useEffect temizleme). Akış izlerinin (`track.stop()`) her çıkış yolunda kapandığı ayrıca test edilmelidir.

**Öneri:** Bu tespiti otomatik bir E2E testine dönüştürün (kamera seansı sırasında aynı origin dışına giden istek sayısı = 0, heavy model hariç) ve kullanıcıya "Görüntünüz cihazınızdan çıkmaz" bilgisini bu testle destekleyerek gösterin.

### 3.2 Ses (konuşma tanıma) – cihazdan çıkabilir

- `src/platform/voice.ts` `listenForCommands()` tarayıcının `SpeechRecognition / webkitSpeechRecognition` API'sini kullanıyor. **Chrome (masaüstü ve Android) bu API'de sesi Google sunucularına göndererek tanıma yapar**; yani mikrofon sesi cihazdan çıkar ve yurt dışına aktarılır (KVKK m.9 yurt dışı aktarım sorusu). Safari'de cihaz üstü/Apple sunucusu davranışı sürüme göre değişir. Kullanıcıya bu bilgi verilmiyor.
- Konuşma sentezi (`speechSynthesis`) metni, kullanılan sese göre bulut tabanlı olabilir; `assistant.ts` `localService` olan Türkçe sesi tercih ediyor (olumlu).
- `assistant.ts` konuşulan son 50 mesajı `window.__orthorehabVoice` global değişkenine açıyor (test amaçlı). Sağlık bağlamında hassas değil ama üretimde kaldırılmalı veya bir debug bayrağına bağlanmalı.

---

## 4. Kimlik doğrulama ve yetkilendirme

**Açıkça belirtmek gerekir: Uygulamada gerçek bir kimlik doğrulama yoktur.**

- **Doktor girişi** (`DoctorGate.tsx`): İki demo doktor kartından birine dokunmak yeterli; parola, PIN, OTP veya sunucu doğrulaması yok. `models.ts` içinde `ClinicSettings.doctorPinHash` alanı ve `platform/index.ts` içinde `sha256()` var, ama **hiçbir yerde kullanılmıyor**. Cihazı eline alan herkes herhangi bir doktor olarak giriş yapabilir.
- **Doktor oturumu** `sessionStorage['orthorehab.session']` içinde `{doctorId}` olarak tutuluyor; konsoldan elle yazılarak da değiştirilebilir.
- **Doktorlar arası izolasyon** yalnızca arayüz düzeyinde:
  - `DoctorPatient.tsx`: `found.doctorId === currentDoctorId()` kontrolü var – başka doktorun hastası `#/doctor/patient/<id>` ile açılmaya çalışılırsa "Hasta bulunamadı veya bu hasta size kayıtlı değil" gösteriliyor (olumlu, doğru uygulanmış).
  - `DoctorDashboard.tsx`: liste, içe aktarma ve yedekleme `patientsOf(store, doctorId)` ile filtreleniyor (olumlu).
  - Ancak tüm veriler aynı localStorage blokunda olduğundan, bu izolasyon bir güvenlik sınırı değildir; yalnızca demo davranışıdır. Doktor bir dokunuşla diğer demo hesaba geçebilir.
- **Hasta tarafı rota koruması yok:** `App.tsx` → `#/patient/<id>` ve `#/patient/<id>/exercise/<aid>` hiçbir oturum veya erişim kodu kontrolü yapmadan `PatientHome`/`PatientExercise`'ı açar. Aynı cihazda hasta id'sini bilen (geçmişte, ekran görüntüsünde, bağlantıda görünür) herkes o hastanın sağlık verisini ve geçmişini görür. Hasta id'si `p_` + 12 hex karakter; tahmini zor ama gizli değil.
- **Erişim kodu** (`store.ts` `makeAccessCode`): 6 karakter, `Math.random()` (kriptografik değil), deneme sınırı yok. Şu an yalnızca yerel veride arandığı için etkisi düşük; bir sunucu eklendiğinde kaba kuvvet ve tahmin riski doğar.
- **Debug yüzeyleri:** `#/debug`, `#/lab`, `#/isometric` herkese açık; `?debug` veya `localStorage['orthorehab.dev']='1'` ile seans içi geliştirici görünümü açılıyor (`SessionV3.tsx`). Klinik kullanıcıya teknik/ham açı göstermek yanlış yorum riski taşır.
- **Demo doktor profili** (`src/data/doctors.ts`): Profillerden biri gerçek bir kişi adı izlenimi veriyor, `demo: true` işaretli. Uygulama herkese açık yayımlanacaksa, gerçek bir hekimin adıyla "hasta takip ediyor" izlenimi doğmaması için ilgili kişinin yazılı onayı alınmalı veya açıkça kurgusal bir adla değiştirilmeli.

---

## 5. Doktor onayına bağlı işlemler

Olumlu yönler (`src/data/programs.ts`, `ProgramEditor.tsx`):

- Hasta kaydı `status: 'pending'` ile başlıyor; doktor onaylamadan program etkinleştirilemiyor (`setStatus` → "Hasta onaylanmadan program başlatılamaz").
- Program `approvedAt` olmadan `active` yapılamıyor.
- Aktif/onaylı programı düzenlemek yeni sürüm (draft) oluşturuyor; eski sürüm korunuyor (sürümleme var).
- Hafta ilerlemesi takvimle değil, doktorun `advanceApproved` onayıyla açılıyor (`effectiveWeek`).
- Demo şablonlar açıkça "DEMO – klinik öneri değildir" olarak etiketlenmiş.

Eksikler:

- Onay "kimin onayladığı" (doktor kimliği, zaman damgası dışında) ve gerekçe ile değişmez bir denetim kaydına (audit log) yazılmıyor; localStorage'daki her alan elle değiştirilebilir.
- `ProgramEditor.tsx` `targetAngle > maxAngle` veya `minAngle > maxAngle` gibi tutarsızlıkları, egzersize göre anatomik/klinik sınır dışı değerleri (ör. diz fleksiyonu 170°) engellemiyor. `maxAngle` zorunlu değil; sınır yoksa motor yalnızca hedefe göre yönlendiriyor.
- Program bağlantısı yolunda (2.7) onay akışı tamamen atlanabiliyor.
- Hasta cihazında, doktor programı yerine eski ÖÇB faz şablonundan üretilmiş atamalar (`aclProgram.ts` → `applyAclProgram`) doktorun tıklamasıyla oluşturuluyor; bu yol v3 onay durum makinesinin dışında (onay/sürüm yok).

---

## 6. Yapay zekâ / sesli koçun yanlış tıbbi yönlendirme riski

- `src/core/coach.ts` deterministik ve kural tabanlı; serbest metin üreten bir dil modeli **yok**. Bu, halüsinasyon riskini büyük ölçüde azaltır (olumlu).
- Koç; güvenilmeyen ölçümde açı söylemiyor (`angleCallout`: `reliable && confidence ≥ 0.7`), açıları 5°'ye yuvarlayıp "yaklaşık" diyor, doktor sınırı aşıldığında öncelik 0 ile "Durun" diyor, "zorlamayın" mesajı veriyor (olumlu).
- Riskler:
  - **Yanlış pozitif "hedefe ulaştınız" / doğru tekrar:** Poz tahmini doğrulanmamış ölçüm cihazıdır; hasta gerçekte hedefi aşarken veya kompanse ederken onay alabilir. Kamera açısı (2B projeksiyon) diz/kalça açısını sistematik olarak hatalı ölçebilir.
  - **Güvenlik sınırı yalnızca güvenilir ölçümde devreye giriyor** (`engine.ts` ~satır 257). Ölçüm güvenilmez olduğunda hasta sınırı aşsa da uyarı gelmez; bu durumda "ölçüm güvenilir değil" mesajı veriliyor ama hareket durdurulmuyor.
  - `partial` mesajı "Ağrınız yoksa devam edebilirsiniz" diyor – kısmi hareketin nedeni ağrı/şişlik/kilitlenme olabilir; nötr ifade önerilir.
  - `doctorNote` serbest metni hastaya sesli okunuyor; doktorun yazım hatası doğrudan talimat olur (doğal ama denetim kaydı gerekli).
  - Sesli asistanın serbest soru-cevap yeteneği geliştirilirse (P0 hedefi), cevapların **yalnızca onaylı içerikten** (sabit SSS, doktor programı) üretilmesi, tanı/ilaç/doz sorularında "doktorunuza danışın / acil durumda 112" yönlendirmesi zorunlu tutulmalıdır. Serbest LLM kullanımı, ürünü kesin olarak tıbbi cihaz kapsamına iter ve ayrı bir risk analizi gerektirir.
- `GuidedSession` (kamerasız rehberli egzersizler) ölçüm yapmıyor; hastanın kendi beyanına dayanıyor – raporlarda "ölçülmedi" olarak ayrıştırılmalı (compare.ts bunu kısmen yapıyor: "ölçüm yok").

---

## 7. Acil durum / kırmızı bayrak akışı

Mevcut:

- Seans öncesi ağrı ≥ 7 → ekranda uyarı (`SessionV3.tsx` ~satır 434) ve koç önceliği 0 sesli uyarı (`coach.ts` `intro`). **Egzersiz engellenmiyor.**
- Hasta ana sayfasında son ağrı ≥ 6 → uyarı kutusu (`PatientHome.tsx`).
- Doktor panelinde son ağrı KPI olarak gösteriliyor (`DoctorPatient.tsx`).

Eksik:

- **Kırmızı bayrak semptom sorgusu yok:** ateş/titreme, yara akıntısı/kızarıklık, baldırda ağrı-şişlik (DVT), ani nefes darlığı/göğüs ağrısı (PE), ani artan şişlik, uyuşma/güç kaybı, protezde "çıkma" hissi (kalça), düşme, alçı/atel sorunu gibi postoperatif komplikasyon belirtileri sorulmuyor.
- **112 / acil yönlendirmesi yok** (`grep 112|acil` → sonuç yok). Göğüs ağrısı/nefes darlığı gibi belirtilerde "egzersizi bırakın, 112'yi arayın" ekranı bulunmalı.
- **Doktora otomatik uyarı yok:** Yüksek ağrı, ağrıda ani artış, ardışık sınır aşımı veya `patientNote` içindeki endişe verici ifade doktor gelen kutusuna (`Message to: 'doctor'`) düşmüyor. Hasta doktora mesaj yazamıyor (`Message.from` yalnızca `'doctor' | 'system'`). Farklı cihazlarda ise veri yalnızca hastanın elle JSON dosyası göndermesiyle doktora ulaşıyor – yani gerçek zamanlı uzaktan takip yok.
- Seans sırasında "Ağrı arttı / Durdur" büyük acil butonu ve sesli "dur" komutunun her zaman çalıştığı doğrulanmalı.

---

## 8. Klinik validasyon gereksinimleri

Uygulamada "Araştırma prototipi – Klinik validasyon tamamlanmamıştır" rozeti var (`App.tsx`) – olumlu. Ticari/klinik kullanım için en az şunlar gerekir (ayrıntılı plan: `CLINICAL_VALIDATION_PLAN.md`):

1. **Açı ölçüm doğruluğu:** Gonyometre / IMU / optik hareket yakalama ile karşılaştırma; Bland-Altman, ICC, MAE; eklem, düzlem, kamera açısı, mesafe, ışık, kıyafet, BMI, yaş, yardımcı cihaz (yürüteç, atel) alt grupları.
2. **Tekrar sayımı ve form hatası tespiti:** Fizyoterapist etiketli videolara karşı duyarlılık/özgüllük; özellikle "hatalı tekrar"ın yanlış negatif oranı (güvenlik açısından kritik).
3. **Sabit ekstremite / kompansasyon tespiti** doğrulaması.
4. **Kullanılabilirlik (IEC 62366-1):** Yaşlı TKA/THA hastalarıyla özetleyici (summative) kullanılabilirlik testi, kritik görevler (sınır uyarısını anlamak, durmak, ağrıyı bildirmek).
5. **Klinik sonuç çalışması:** Standart bakım + uygulama vs. standart bakım; ROM, PROM (KOOS, WOMAC, HOOS, DASH), komplikasyon ve tekrar başvuru oranları. Etik kurul onayı gerekir.
6. **Protokol içeriği:** Demo şablonların her ameliyat türü için kaynaklı ve hekim imzalı sürümlerle değiştirilmesi.

---

## 9. Tıbbi cihaz yazılımı sınıflandırması (genel değerlendirme, belirsizlik yüksek)

> Kesin sınıflandırma, ürünün **beyan edilen kullanım amacına (intended purpose)** bağlıdır ve düzenleyici uzman tarafından yapılmalıdır.

- **EU MDR 2017/745, Kural 11:** Tanı veya tedavi amaçlı karar vermek için bilgi sağlayan yazılım en az **Sınıf IIa**'dır; fizyolojik süreçleri izleyen yazılım genelde IIa'dır. OrthoRehab; postoperatif ROM ölçen, hedefe ulaşma/hatalı tekrar değerlendirmesi yapan, doktorun reçeteyi değiştirmesi için veri sağlayan ve hastaya canlı "dur / sınırı aşmayın" yönlendirmesi veren bir yazılım olarak **büyük olasılıkla tıbbi cihaz yazılımı (MDSW) kapsamındadır ve Sınıf IIa olasılığı yüksektir** (MDCG 2019-11 rehberi). Yalnızca "genel sağlıklı yaşam/egzersiz videosu" olarak konumlansaydı kapsam dışı kalabilirdi; ancak hasta bazlı ölçüm, doktor hedefleri ve güvenlik sınırları bu konumlamayı zorlaştırır.
- **Türkiye (TİTCK):** Türkiye Tıbbi Cihaz Yönetmeliği MDR ile uyumlu olduğundan benzer sınıflandırma beklenir; ÜTS kaydı, onaylanmış kuruluş değerlendirmesi, Türkçe etiketleme/kullanım kılavuzu ve piyasa sonrası gözetim gerekir.
- **FDA (ABD):** IMDRF SaMD çerçevesine göre "tedaviye yön veren / klinik yönetimi bilgilendiren" ve "ciddi olmayan durum" kombinasyonu orta-düşük risk kategorisine düşebilir; benzer ürünler (uzaktan terapötik izleme / hareket analiz yazılımları) çoğunlukla **Class II, 510(k)** veya muafiyet yolunu izlemiştir. Kesinlik yok; ön başvuru (Pre-Sub) önerilir.
- Gerekli süreçler (hangi yol seçilirse seçilsin): ISO 13485 kalite yönetim sistemi, **IEC 62304** yazılım yaşam döngüsü (yazılım güvenlik sınıfı muhtemelen B), **ISO 14971** risk yönetimi, IEC 62366-1 kullanılabilirlik, IEC 81001-5-1 siber güvenlik, klinik değerlendirme raporu (MDR Ek XIV).

---

## 10. Önceliklendirilmiş risk tablosu

| # | Risk | Seviye | Kanıt (dosya) | Kod düzeyinde azaltım | Yalnız istemci (demo) mümkün mü? |
|---|---|---|---|---|---|
| R1 | Gerçek kimlik doğrulama yok; herkes tek dokunuşla doktor olabilir | **Kritik** (gerçek veriyle kullanımda) | `src/ui/pages/DoctorGate.tsx`, `src/ui/appStore.ts` | Demo: kullanılmayan `doctorPinHash` + `sha256` ile cihaz PIN'i; açılış ekranında "Demo – gerçek hasta verisi girmeyin" kalıcı uyarısı. Üretim: sunucu tarafı kimlik doğrulama (OIDC, e-Devlet/ e-imza ile hekim doğrulama), MFA, oturum süresi | PIN: evet (kısmi). Gerçek auth: **backend gerekir** |
| R2 | Program bağlantısı imzasız; sahte/değiştirilmiş bağlantı onay akışını atlayıp keyfi hedef/sınır içeren egzersizi aktif edebilir | **Kritik** | `src/data/transfer.ts` `decodeProgram`, `src/ui/pages/ImportProgram.tsx` `accept`, `src/data/programs.ts` `syncAssignments` | `decodeProgram`: şema doğrulaması (açı aralıkları, egzersiz id listesi, sayılar); içe aktarırken `status`/`doctorId`'yi bağlantıdan alma (mevcut kaydı koru); `programId`'siz atamaları reddet veya "doğrulanmamış" işaretle; ImportProgram'da hedef/sınırları gösterip hastaya "doktorunuzdan geldiğinden emin misiniz" onayı. Üretim: sunucu imzalı (Ed25519/JWS) paket veya sunucudan çekilen program | Şema doğrulama: evet. Kriptografik güven: **backend (anahtar yönetimi) gerekir** |
| R3 | Program bağlantısı sağlık verisini (ad, tanı, ameliyat tarihi, notlar) düz base64 olarak taşır; mesajlaşma/pano/geçmişte kalır | **Yüksek** | `src/data/transfer.ts` `encodeProgram` | Bağlantıdan `name`, `notes`, `acl`, `diagnosis` alanlarını çıkar (yalnızca id, taraf, ameliyat türü, atamalar); isteğe bağlı parola ile AES-GCM şifreleme (Web Crypto, parola ayrı kanaldan); içe aktarmadan sonra `history.replaceState` ile hash'i temizle | Evet |
| R4 | v3 programı bağlantıyla başka cihaza gidince atamalar devre dışı kalabilir (reçete hastaya ulaşmıyor) – kod okumasıyla tespit, test edilmeli | **Yüksek** | `src/data/transfer.ts` (programs taşınmıyor), `src/data/programs.ts` `syncAssignments`, `PatientHome.tsx` useEffect | `ProgramPackage`'a aktif `RehabProgram`'ı ekle veya `syncAssignments` program yoksa import edilmiş atamaları kapatmasın; E2E: iki ayrı tarayıcı bağlamında doktor→hasta bağlantı testi | Evet |
| R5 | Kırmızı bayrak / acil durum akışı yok; ağrı ≥7'de egzersiz engellenmiyor; doktora otomatik uyarı yok | **Yüksek** | `SessionV3.tsx` ~434, `coach.ts` `intro`, `PatientHome.tsx`, `models.ts` `Message` | Seans öncesi kısa kırmızı bayrak kontrol listesi (ateş, yara, baldır ağrısı/şişlik, nefes darlığı/göğüs ağrısı, ani uyuşma, düşme); "evet" → egzersizi kilitle + "112'yi arayın / doktorunuza ulaşın" ekranı; ağrı ≥7 veya önceki seansa göre +3 artış → `store.addMessage({from:'system', to:'doctor', …})`; hasta→doktor mesaj tipi ekle. Hekim onaylı eşikler gerekir | Yerel uyarı/kilit: evet. Doktora gerçek zamanlı iletim: **backend gerekir** |
| R6 | Sağlık verisi localStorage'da şifresiz; aynı cihazdaki tüm doktor/hasta verisi tek blokta | **Yüksek** | `src/data/store.ts`, `src/ui/appStore.ts` | Demo: PIN'den türetilen anahtar (PBKDF2 → AES-GCM) ile `KeyValueBackend` şifreleyen sarmalayıcı; Capacitor'da Keychain/Keystore tabanlı güvenli depolama, `android:allowBackup="false"`. Üretim: sunucu tarafı şifreli DB, cihazda minimum veri | Evet (kısmi; XSS'e karşı tam koruma değil) |
| R7 | Hasta rotaları korumasız (`#/patient/<id>`) | **Yüksek** | `src/App.tsx` `case 'patient'`, `PatientHome.tsx`, `PatientExercise.tsx` | `rememberedPatient()`/oturum ile eşleşmeyen id'de erişim kodunu yeniden iste; hasta için "çıkış yap" ve isteğe bağlı cihaz PIN'i | Evet |
| R8 | KVKK aydınlatma/açık rıza ekranı yok; kamera, mikrofon ve bulut konuşma tanıma için bilgilendirme yok | **Yüksek** (gerçek kullanımda) | `PatientRegister.tsx`, `voice.ts` | Kayıtta aydınlatma metni + ayrı açık rıza onay kutuları (sağlık verisi, kamera, mikrofon/bulut tanıma), rıza sürümü ve tarihini `Patient` modeline kaydet; konuşma tanıma açılmadan önce "sesiniz tarayıcı sağlayıcısına gönderilebilir" bilgisi | Arayüz: evet. Hukuken geçerli metin: **hukukçu gerekir** |
| R9 | Silme eksik: `deletePatient` programs ve messages'ı silmiyor; hasta tarafında "verilerimi sil" yok | **Orta** | `src/data/store.ts` `deletePatient` | `programs` ve `messages` dizilerini de `patientId` ile filtrele; `orthorehab.patient` anahtarını temizle; hasta ekranına "Bu cihazdaki verilerimi sil" butonu; birim testi | Evet |
| R10 | Mikrofon sesi Chrome'da Google sunucularına gider (yurt dışı aktarım) | **Orta** | `src/platform/voice.ts` `listenForCommands` | Varsayılan kapalı + açık onay; mümkünse cihaz üstü tanıma (`SpeechRecognition` `processLocally` desteklenen tarayıcılarda veya Vosk/Whisper-wasm gibi yerel model) | Evet (yerel model: performans maliyeti) |
| R11 | Güvenlik sınırı yalnızca güvenilir ölçümde uyarıyor; ölçüm güvenilmezken sınır aşımı sessiz | **Orta** | `src/core/engine/engine.ts` ~257 | Güvenilmez ölçüm X saniye sürerse sayımı durdur ve "kamerayı ayarlayın" diye seansı duraklat; sınıra yakın + güvenilmez durumda temkinli uyarı | Evet |
| R12 | Program editöründe tutarlılık/aralık doğrulaması yok (hedef > sınır, anatomik olmayan değer) | **Orta** | `src/ui/components/ProgramEditor.tsx`, `src/data/programs.ts` `editProgram`/`setStatus` | `setStatus('approved')` öncesi doğrulama: `min ≤ target ≤ max`, egzersiz `spec.limits` içinde, kalça protezinde 90° üstü fleksiyon uyarısı vb.; hata varsa onayı engelle | Evet |
| R13 | Değişmez denetim kaydı yok (kim, ne zaman, neyi onayladı/değiştirdi) | **Orta** | `src/data/programs.ts`, `store.ts` | Demo: `auditLog` dizisi (append-only) – onay, etkinleştirme, silme, dışa aktarma. Üretim: sunucu tarafı imzalı/zincirli log | Demo kaydı: evet. Kurcalanamaz kayıt: **backend gerekir** |
| R14 | CSV formül enjeksiyonu | **Orta** | `src/data/analytics.ts` `sessionsToCsv` `esc` | `=`, `+`, `-`, `@`, tab, CR ile başlayan hücrelerin başına `'` ekle | Evet |
| R15 | Koçun "Ağrınız yoksa devam edebilirsiniz" ifadesi ve sabit metinlerin hekim onayı yok | **Orta** | `src/core/coach.ts` `partial` | Metni "Hareket yarıda kaldı. Zorlamayın; ağrı veya takılma varsa durun." yap; tüm hasta metinlerini bir hekim onaylı metin kataloğuna taşı (sürüm numaralı) | Evet |
| R16 | Debug/lab ekranları ve ham açı görünümü herkese açık | **Düşük** | `src/App.tsx` (`debug`, `lab`, `isometric`), `SessionV3.tsx` `?debug` | Üretim derlemesinde `import.meta.env.PROD` ile rotaları kapat | Evet |
| R17 | Erişim kodu `Math.random` ile, deneme sınırı yok | **Düşük** (şu an yerel) | `src/data/store.ts` `makeAccessCode` | `crypto.getRandomValues`; sunucu eklendiğinde hız sınırlama ve kilitleme | Evet / backend |
| R18 | `window.__orthorehabVoice` global'i ve konsol logları | **Düşük** | `src/platform/assistant.ts` | Yalnızca test/dev modunda tanımla | Evet |
| R19 | Service worker sabit `VERSION`; statik, hash'siz dosyalar (ses klipleri, modeller) cache-first – güvenlik/klinik metin güncellemeleri gecikebilir | **Düşük** | `public/sw.js` | Derleme hash'inden VERSION üret; hash'siz kaynaklar için stale-while-revalidate. SW yalnızca GET önbelleğe alıyor ve hash rotaları sunucuya gitmiyor – hasta verisi önbelleğe girmiyor (olumlu) | Evet |
| R20 | Gerçek kişi adı izlenimi veren demo doktor profili | **Düşük** (hukuki/itibar) | `src/data/doctors.ts` | Kişinin yazılı onayı veya açıkça kurgusal ad | Evet |

---

## 11. İstemci-tarafı demo ile gerçekçi olanlar vs. backend gerektirenler

**Yalnız istemci (bu gece/bu sürümde yapılabilir):**

- `deletePatient`'in programs/messages'ı da silmesi + hasta "verilerimi sil" (R9)
- Program bağlantısında şema doğrulama, `status`/`doctorId`'nin bağlantıdan alınmaması, veri minimizasyonu, import sonrası hash temizliği (R2 kısmi, R3)
- v3 programının bağlantıyla taşınması / `syncAssignments` hatasının giderilmesi (R4)
- Kırmızı bayrak kontrol listesi, 112 yönlendirme ekranı, ağrı eşiğinde egzersiz kilidi, yerel sistem mesajı (R5 kısmi)
- Hasta rotası koruması ve "çıkış" (R7)
- Aydınlatma/rıza arayüz iskeleti ve rıza kaydı (R8 kısmi)
- Mikrofon için açık onay ve bulut tanıma bilgilendirmesi (R10 kısmi)
- Güvenilmez ölçümde duraklatma, program doğrulama, CSV kaçışı, koç metni düzeltmesi, debug rotalarının üretimde kapatılması (R11, R12, R14, R15, R16)
- Cihaz PIN'i + PIN türevli localStorage şifrelemesi (R1, R6 kısmi; XSS'e karşı tam koruma sağlamaz)
- Kamera verisinin cihazdan çıkmadığını doğrulayan otomatik ağ testi

**Backend gerektirir:**

- Gerçek kimlik doğrulama, hekim kimliği doğrulaması, rol tabanlı yetkilendirme, MFA (R1)
- Hekimler arası gerçek veri izolasyonu ve çok merkezli yönetim
- İmzalı program paketleri / sunucudan program çekme (R2 tam çözüm)
- Doktora gerçek zamanlı uyarı, hasta→doktor güvenli mesajlaşma (R5 tam çözüm)
- Değiştirilemez denetim kaydı, saklama süresi politikası ve otomatik imha (R13, 2.4)
- Şifreli sunucu veritabanı, yedekleme, erişim logları, KVKK VERBİS kaydı, veri işleme sözleşmeleri, yurt içi barındırma (sağlık verisi için)
- Hız sınırlama ve erişim kodu kilitleme (R17)

---

## 12. Sonuç

Uygulama bir **araştırma/demo prototipi** olarak tasarım tercihleri açısından bilinçli: veri cihazda kalıyor, kamera görüntüsü kod okumasına göre cihazdan çıkmıyor, koç kural tabanlı ve doktor onay durum makinesi mevcut. Ancak **gerçek hasta verisiyle kullanıma uygun değildir**: kimlik doğrulama yok, sağlık verisi şifresiz saklanıyor ve imzasız/şifresiz bağlantılarla taşınıyor, bağlantı yolu doktor onayını atlatabiliyor, acil durum/kırmızı bayrak akışı yok ve rıza/silme süreçleri eksik. Ürün büyük olasılıkla tıbbi cihaz yazılımı kapsamındadır; ticarileşme öncesinde IEC 62304 / ISO 14971 / ISO 13485 süreçleri ve klinik validasyon zorunlu görünmektedir.

*Bu rapor yalnızca kod okumasına dayanır; ölçülmemiş değer içermez. Hukuki görüş değildir.*

---

## Ek: 18.12.2026 gece çalışmasında uygulanan önlemler

| Risk | Durum | Uygulama |
|---|---|---|
| R1 kimlik doğrulama | 🟡 | Cihazda yerel doktor kaydı + PIN (SHA-256 hash). Demo hesaplar açıkça "demo". Gerçek kimlik doğrulaması için hâlâ sunucu gerekiyor. |
| R5 kırmızı bayrak / acil | ✅ | Asistan güvenlik katmanı her cümlede önce çalışıyor. Acil durumda 112 yönlendirmesi ve arama düğmesi var. Kırmızı bayrakta egzersiz durduruluyor. Tedavi eden doktora vurgulu uyarı gidiyor. Seans sonu ağrı ≥ 7 ya da 3 puan artış da doktora bildiriliyor. Sese bağlı olmayan "⚠ Bir sorun var" listesi eklendi. **Belirti listesi ve metinler doktor onayı gerektirir.** |
| R7 hasta rotaları | 🟡 | `PatientGuard`: başka hastanın sayfası erişim kodu ister. Veri hâlâ aynı tarayıcı deposunda. |
| R8 / R10 aydınlatma ve rıza | ✅ | Kayıtta aydınlatma metni (yerel saklama, kameranın kayıt yapmaması, Chrome'da sesin Google'a gitmesi) ve zorunlu açık rıza kutusu var. Yazılı soru alternatifi her zaman mevcut. |
| R9 silme | ✅ | `deletePatient` program ve mesajları da siliyor (test var). Hasta tarafında "verilerimi sil" düğmesi hâlâ yok. |
| R12 program doğrulama | ✅ | `validateWeeks`: çelişkili değer kaydı engelleniyor, kontrendikasyon uyarıları gösteriliyor. |
| R14 CSV | ✅ | Formül enjeksiyonu kaçışı eklendi. |
| R15 koç metni | ✅ | "Zorlamayın; ağrı varsa durun ve dinlenin." |
| R17 erişim kodu | ✅ | `crypto.getRandomValues` kullanılıyor. |
| R2, R3, R4, R6, R11, R13, R16, R18, R19, R20 | ⬜ | Açık. Ayrıntı ve öncelik: BUG_TRACKER.md. |

**Yapay zekâ cevap güvenliği:** Asistan kural tabanlıdır, üretken model kullanmaz. Cevapları yalnızca doktorun onayladığı programdan ve canlı ölçümden okur. İlaç, tanı ve yeni egzersiz sorularını reddeder. Güvenilmez ölçümde açı söylemez. Bu kurallar birim testleriyle güvence altındadır (`tests/unit/dialog.test.ts`).
