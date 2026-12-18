# DOCTOR_AGENT_REPORT – Ortopedi ve Travmatoloji Uzmanı Değerlendirmesi (AGENT 01)

> **Durum:** Bu rapordaki tüm klinik değerler, fazlar, açılar ve yük verme bilgileri **TASLAK – doktor onayı gerekir**.
> Hiçbir değer tedavi önerisi değildir; cerrahi teknik, tespit yöntemi, doku kalitesi, eşlik eden işlemler ve cerrah tercihine göre değişir.
> Kaynak adı verilen yerlerde yalnızca varlığından emin olunan kılavuz/yayın adları kullanılmıştır; künyeler yine de doğrulanmalıdır. Emin olunmayan yerlerde "kaynak doğrulanmalı" yazılmıştır.
> Gerçek hasta verisi kullanılmamıştır.

İncelenen dosyalar: `src/core/exercises.ts`, `src/core/engine/specs.ts`, `src/core/engine/engine.ts` (güvenlik sınırı kısmı), `src/core/analyzer.ts`, `src/core/acl/protocol.ts`, `src/core/programs/templates.ts`, `src/data/programs.ts`, `src/data/models.ts`, `src/data/doctors.ts`, `src/ui/pages/DoctorPatient.tsx`, `src/ui/pages/DoctorDashboard.tsx`, `src/ui/components/ProgramEditor.tsx`, `src/core/guided.ts`.

Yeni eklenen dosya: `src/core/protocols/drafts.ts` – 10 hasta grubu için (menisküs onarım/menisektomi ayrı olmak üzere 11 kayıt) tiplenmiş taslak protokol verisi. Hiçbir hasta akışına bağlı değildir; doktor paneline "şablon kaynağı" olarak bağlanması önerilir.

---

## 1. Genel klinik değerlendirme (özet)

**Güçlü yönler**
- Program onay durum makinesi (`draft → pending_approval → approved → active`) doğru kurgulanmış; `setStatus` onaysız etkinleştirmeyi engelliyor (`src/data/programs.ts`).
- Haftalar arası geçiş yalnız takvimle değil, doktor onayıyla (`approveAdvance`, `effectiveWeek`) oluyor – klinik açıdan doğru yaklaşım.
- Doktor tanımlı güvenlik sınırı (`limitMax/limitMin`) motor tarafından 3 kare üst üste aşımda uyarıya, 8 karede kritik duruşa dönüşüyor (`engine.ts`).
- ÖÇB şablonu greft tipi ve menisküs onarımı için ayrı kısıtlar içeriyor (`precautions`, `flexionTarget`).
- Şablonların "DEMO – klinik öneri değildir" olarak işaretlenmesi ve ekranda uyarı gösterilmesi doğru.
- Doktor yalnızca kendi hastasını görebiliyor (`DoctorPatient` izolasyonu).

**Temel zayıflıklar**
- Cerrahi türü modeli yalnız 5 değer içeriyor (`acl | tka | tha | shoulder | other`). Menisküs, kırıklar, omurga yok; `other` → **diz (TKA) şablonu** üretiyor.
- Omuz cerrahisi tek şablon: rotator cuff tamiri ile basit artroskopi ayrılmıyor; 1. haftadan **aktif** omuz elevasyonu veriliyor.
- Komplikasyon/kırmızı bayrak (DVT, enfeksiyon, nörovasküler, kauda ekina, çıkık) bildirimi ve doktora otomatik alarm yok.
- Doktorun girdiği bazı değerler (haftalık `romMin/romMax`, egzersiz `holdSec/durationSec`) hastaya hiç uygulanmıyor → doktor yanlış güven duygusuna kapılıyor.
- Kamera aktif ve pasif hareketi ayırt edemiyor; ancak uygulama tüm izlenen egzersizleri aktif hareket olarak tasarlıyor.

---

## 2. Bulgular (önem sırasına göre)

### KRİTİK

| # | Bulgu | Neden kritik | Somut öneri (dosya/fonksiyon) |
|---|---|---|---|
| K1 | **Menisküs onarımlı ÖÇB hastasında heel slide güvenlik sınırı 100°**. `templates.ts → acl()` `maxAngle = flex + 10` hesaplıyor; menisküs onarımında `flex = 90` olduğundan sınır 100° oluyor. Oysa `precautions()` hastaya "6. haftaya kadar fleksiyon 90° ile sınırlı" diyor. | Onarım koruma sınırı yazılım tarafından 10° gevşetiliyor; hasta 95°'de uyarı almıyor. | `acl()` içinde: `maxAngle: info.meniscusRepair && n <= 6 ? 90 : flex + 10`. Birim testi: `programs.test.ts` içine menisküs onarımlı ÖÇB için `maxAngle ≤ 90` doğrulaması. |
| K2 | **ÖÇB'de açık zincir diz ekstansiyonu 90°→45° kuralı uygulanmıyor.** `knee_extension_seated` reçetesinde not "yalnızca 90°→45°" diyor ama `minAngle` atanmıyor (`templates.ts → acl()`); motor `limitMin` olmadan tam ekstansiyonu doğru tekrar sayıyor. | Greft koruma kısıtı yalnız metinde; hasta 0°'ye kadar uzatırsa "doğru tekrar" alıyor. | `acl()` haritalamasında `knee_extension_seated` için hafta < 12 ise `minAngle: 45` atanmalı. `programForWeek` `Prescription` tipine `minAngle/maxAngle` eklenip kaynağında tanımlanmalı. |
| K3 | **Omuz şablonu 1. haftadan aktif omuz fleksiyonu (80°) ve abdüksiyonu (60°) reçete ediyor** (`templates.ts → shoulder()`). Rotator cuff tamiri sonrası ilk ~6 hafta genellikle yalnız pasif ROM ve askı uygulanır. | Onarım yetmezliği (re-tear) riski; uygulama yanlış klinik yönlendirme yapıyor. | `SurgeryType`'a `shoulder_rcr` ve `shoulder_scope` ekleyin; `shoulder()` şablonunda varsayılan olarak 1–6. haftalarda aktif elevasyon egzersizi olmasın (yalnız `elbow_flexion`). Doktor bir aktif omuz egzersizini erken haftaya eklerse `ProgramEditor` onay öncesi "Rotator cuff tamirinde ilk 6 hafta aktif elevasyon genellikle kontrendikedir – emin misiniz?" uyarısı göstersin. Taslak: `PROTOCOL_DRAFTS` `rotator_cuff_repair`. |
| K4 | **Kırmızı bayrak / komplikasyon bildirimi yok.** Seans sonunda yalnız ağrı (0–10) soruluyor; DVT, PE, enfeksiyon, nörovasküler bozukluk, çıkık, kauda ekina sorgulanmıyor. Yüksek ağrı yalnız hastaya gösteriliyor, doktora iletilmiyor (`PatientHome.tsx` satır ~133, `SessionV3.tsx` satır ~434). | Uzaktan takip platformunda komplikasyonların geç fark edilmesi en büyük klinik risk. | Yeni modül `src/core/safety/redFlags.ts`: cerrahi türüne göre soru listesi (`PROTOCOL_DRAFTS[].redFlags` kullanılabilir). Seans öncesi/sonrası "Evet" yanıtında: egzersizi durdur, hastaya "acil/112 veya doktorunuzu arayın" mesajı göster, `store.addMessage({ to: 'doctor', from: 'system', ... })` ile doktora öncelikli bildirim. `painAfter ≥ 7` veya `painAfter − painBefore ≥ 3` için de doktora otomatik bildirim. `DoctorDashboard` hasta listesinde kırmızı rozet. |
| K5 | **`other` cerrahi türü TKA diz şablonu üretiyor** (`templateWeeks` default dalı). Distal radius kırığı veya omurga hastasına "Şablondan taslak oluştur" basıldığında diz programı geliyor. | Yanlış ekstremite programının dikkatsiz onayla hastaya gitme riski. | `templateWeeks('other')` boş hafta listesi döndürsün (egzersizsiz, "Doktor tarafından doldurulmalı"). `SurgeryType`'a `meniscus_repair`, `meniscectomy`, `distal_radius`, `ankle_fracture`, `long_bone_fracture`, `spine` ekleyin; şablonları `PROTOCOL_DRAFTS`'tan türetin. |

### YÜKSEK

| # | Bulgu | Öneri |
|---|---|---|
| Y1 | **ÖÇB kaydında greft tipi `hamstring`, menisküs onarımı `false` olarak sabit kodlanıyor** (`registerPatient`, `programs.ts`). Doktor panelinde bu alanları düzenleyecek arayüz yok (`PatientInfo` yalnız ad/tanı/not). Böylece menisküs onarımı kısıtları ve patellar tendon greft uyarıları hiç devreye girmeyebilir. | `PatientInfo`'ya cerrahi türü, ameliyat tarihi, taraf, greft tipi, menisküs onarımı, (THA için) cerrahi yaklaşım alanları ekleyin; değişiklikte "program yeniden oluşturulmalı" uyarısı. Hasta kaydında greft "Bilinmiyor – doktor girecek" olmalı. |
| Y2 | **THA'da cerrahi yaklaşım (posterior/anterior/lateral) modelde yok**; tüm hastalara posterior önlemleri yazılıyor ve `hip_extension_standing` 2. haftadan veriliyor. Anterior yaklaşımda ekstansiyon+dış rotasyon kısıtı olabilir. | `Patient`'a `thaApproach` alanı; `tha()` şablonu yaklaşıma göre `forbidden` ve egzersiz listesi üretsin. `sit_to_stand` sırasında posterior yaklaşımda kalça fleksiyonu (gövde-uyluk açısı) da izlenip > 90° uyarısı verilsin (`specs.ts` + `engine.ts`). |
| Y3 | **Doktorun haftalık `romMin/romMax` "güvenlik" alanları hastaya uygulanmıyor.** `syncAssignments` yalnız egzersiz düzeyindeki `maxAngle/minAngle`'ı aktarıyor. | Ya `syncAssignments` içinde ilgili eklem egzersizlerine `maxAngle = e.maxAngle ?? plan.romMax` aktarın, ya da alanı kaldırın. Alan etiketi "hangi egzersizlere uygulanır" bilgisini göstermeli. |
| Y4 | **`ProgramEditor`'da `minAngle` giriş alanı yok** (yalnız görüntüleniyor); ekstansiyon yönlü egzersizlerde (K2) doktor sınır koyamıyor. | `ex-row` içine "Min°" alanı ekleyin. |
| Y5 | **`ProgramEditor` egzersiz değiştirildiğinde hedef açı sıfırlanmıyor ve doğrulanmıyor.** `heel_slide` (artan, hedef 90°) satırı `knee_extension_seated` (azalan, dinlenme 90°) yapılırsa hedef 90° kalır → tekrar sayılamaz veya anlamsız. `AssignmentForm`'daki yön/dinlenme açısı doğrulaması editörde yok. Ayrıca `maxAngle < targetAngle` kontrolü yok. | `updEx` içinde `exerciseId` değişince `targetAngle = def.defaultTarget`, `maxAngle/minAngle = undefined`. `save()` öncesi `validateProgramWeeks(weeks)` (yeni saf fonksiyon, `src/data/programs.ts`): yön uyumu, `|target − rest| ≥ 10`, `max ≥ target` (artan), `min ≤ target` (azalan), `normalRange` dışı değerlerde uyarı. |
| Y6 | **Doktorun girdiği `holdSec` ve `durationSec` kullanılmıyor.** Rehberli egzersizlerde `buildGuidedPlan` sabit `def.guided.holdSec` kullanıyor; izlenen egzersizlerde analizör `def.holdSec` kullanıyor. Ör. doktor heel prop'u 300 sn yaparsa hasta yine 60 sn yapıyor. | `buildGuidedPlan(def, reps, sets, setRestSec, holdOverride?)` ve `AnalyzerConfig.holdSec` ekleyip `Assignment.holdSec` aktarın. |
| Y7 | **Manuel egzersiz ekleme formu yalnız ÖÇB kütüphanesini listeliyor** (`AssignmentForm` → `ACL_EXERCISES`); omuz/dirsek egzersizleri seçilemiyor, güvenlik sınırı alanı yok. | `EXERCISE_LIST` kullanın, bölgeye göre gruplayın; `maxAngle/minAngle` alanları ekleyin. |
| Y8 | **TKA şablonunda heel slide'a fleksiyon üst sınırı konuyor** (`maxAngle = t + 10`, 1. hafta 70°). TKA'da fleksiyonu kısıtlamak yerine erken ROM kazanımı hedeflenir; sınır aşımı uyarısı ("doktorun belirlediği sınırı aşmayın") hastayı ROM kazanmaktan caydırır, artrofibrozis riskini artırabilir. | TKA şablonunda fleksiyon `maxAngle` kaldırılsın (doktor özellikle isterse eklesin). Hedefe ulaşıldığında "harika, ağrı izin veriyorsa biraz daha" türü olumlu geri bildirim. |
| Y9 | **Aktif / pasif / aktif-yardımlı ayrımı modelde yok.** `ExerciseDef`'te hareket türü alanı yok; kamera ayırt edemez. | `ExerciseDef.movementType: 'active' | 'active_assisted' | 'passive' | 'isometric'` ekleyin; doktor panelinde gösterin; pasif ROM egzersizlerinde açı yalnız "ölçüm" olarak kaydedilsin, tekrar kalitesi puanlanmasın. |

### ORTA

| # | Bulgu | Öneri |
|---|---|---|
| O1 | İki taraflı (`bilateral`) hastada `syncAssignments` tüm egzersizleri yalnız **sol** tarafa atıyor. Bilateral TKA'da sağ diz hiç izlenmez. | Unilateral egzersizler için iki ayrı assignment (sol + sağ) oluşturun. |
| O2 | ÖÇB şablonu 8 haftayla sınırlı (`acl()`); faz 3–5 doktor panelinde görünse de program editörüne gelmiyor. `forbidden` koşulu `n < 12` her zaman doğru (ölü dal). | Şablonu 24 haftaya kadar (haftalık veya faz bazlı blok) genişletin. |
| O3 | Ağrı yalnız seans başına tek sayı; ağrı yeri, türü (yara/eklem/baldır), gece ağrısı, şişlik ve ilaç kullanımı sorulmuyor. | Seans sonu kısa form: şişlik (yok/hafif/belirgin), ısı artışı, gece ağrısı. Doktor grafiğinde ağrı + ROM birlikte. |
| O4 | Rehberli (zamanlayıcı) egzersizler kamerayla doğrulanmadan "tamamlandı" sayılıyor; uyum (%) şişebilir. | Uyum hesabında rehberli seansları "hasta beyanı" olarak ayrı gösterin (`analytics.ts → adherence`). |
| O5 | Yük verme talimatı serbest metin; uygulama yük durumunu egzersiz seçiminde dikkate almıyor (ör. NWB hastaya `mini_squat`/`heel_raise` verilebiliyor). | `WeekPlan.weightBearingCode: 'NWB'|'TTWB'|'PWB'|'WBAT'|'FWB'`; `NWB/TTWB` iken ayakta yük gerektiren egzersizler (`mini_squat`, `sit_to_stand`, `heel_raise`, `step_up`, `wall_sit`, `single_leg_balance`) editörde engellensin/uyarılsın. |
| O6 | `normalRange` "AAOS/literatür" olarak etiketli ancak bazı değerler (ör. diz 0–135 / heel slide 0–140, ayak bileği plantar fleksiyon 0–50) kaynağa bağlanmamış. | Her değerin yanına kaynak alanı; doğrulanmamış değerler "kaynak doğrulanmalı". |
| O7 | Hasta hedefe ulaştığında ilerleme otomatik değil (doğru), fakat doktora "kriter karşılandı, onay bekliyor" bildirimi gitmiyor. | `effectiveWeek` waitingApproval + kriter karşılandığında doktor bildirim kutusuna mesaj. |

### DÜŞÜK

| # | Bulgu | Öneri |
|---|---|---|
| D1 | `DOCTORS` içinde gerçek kişi adına benzeyen bir demo profil var (`dr-sercan`). | Demo profilleri açıkça kurgusal adlarla tutun veya kullanıcıdan alın. |
| D2 | Kaynak gösterimi yalnız ÖÇB dosyasında; şablonlarda yok. | `PROTOCOL_DRAFTS[].sources` doktor panelinde gösterilsin. |
| D3 | Raporlarda (CSV) cerrahi türü, postop hafta ve program sürümü yok. | `sessionsToCsv` sütunları genişletilsin. |

---

## 3. Hasta grubu bazında değerlendirme

Her tablo: **TASLAK – doktor onayı gerekir.** Ayrıntılı tiplenmiş sürüm: `src/core/protocols/drafts.ts`.

### 3.1 Total diz protezi (TKA)
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–2 hf erken postop · 2–6 hf hareket/fonksiyon · 6–12 hf kuvvet |
| ROM hedefleri | Ekstansiyon 0° (öncelikli), fleksiyon ≥ 90° (2. hf), ≥ 110° (6. hf), ≥ 115–120° (12. hf) |
| Yük verme | Çoğunlukla tolere edildiği kadar tam yük (cerraha göre) |
| Aktif/pasif | Erken dönemde aktif + aktif-yardımlı ROM; pasif ekstansiyon (heel prop) |
| İzometrik | Quad set, gluteal set |
| Güçlendirme | SLR, kısa/uzun ark kuadriseps, oturup kalkma, mini squat, basamak |
| Kontrendikasyon / kaçınılacak | Diz altına yastık, ağrıya rağmen zorlama, erken diz çökme |
| Kırmızı bayraklar | DVT/PE, yara enfeksiyonu, ilerlemeyen fleksiyon (artrofibrozis), nörovasküler |
| Uygulama bugün | Şablon var (4 hafta); heel slide, SLR, LAQ/SAQ, sit-to-stand, mini squat izleniyor; ekstansiyon kaybı ölçümü var |
| Eksikler | Fleksiyon üst sınırı (Y8), 4 haftadan uzun plan yok, yürüme/merdiven değerlendirmesi yok, kırmızı bayrak yok |

### 3.2 Total kalça protezi (THA)
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf koruma (kalça önlemleri) · 6–12 hf kuvvet ve yürüme |
| ROM | Posterior yaklaşımda fleksiyon ≤ 90°, addüksiyon orta hattı geçmez, iç rotasyon yok; anterior yaklaşımda ekstansiyon + dış rotasyon kısıtı olabilir |
| Yük verme | Çoğu protezde WBAT; çimentosuz/revizyonda cerraha göre |
| İzometrik | Quad set, gluteal set, karın aktivasyonu |
| Güçlendirme | Kalça abdüksiyonu, köprü, oturup kalkma, basamak |
| Kırmızı bayraklar | Çıkık (ani kısalık, rotasyon, yük verememe), DVT/PE, enfeksiyon |
| Uygulama bugün | Şablon var; abdüksiyon (önden), fleksiyon (marş), ekstansiyon, köprü izleniyor |
| Eksikler | Yaklaşım alanı yok (Y2); addüksiyon/rotasyon ihlali algılanmıyor; oturup kalkmada kalça fleksiyonu izlenmiyor; supin kalça abdüksiyonu egzersizi yok |

### 3.3 ÖÇB rekonstrüksiyonu
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–2 · 2–6 · 6–12 · 12–24 · 24+ hafta (zaman + kriter temelli) |
| ROM | Ekstansiyon simetrik 0° (öncelik), fleksiyon 90° → 120° → ≥ 130° |
| Yük verme | İzole ÖÇB'de WBAT koltuk değneğiyle; menisküs onarımı varsa kısıtlı |
| Aktif/pasif | Heel prop (pasif ekst.), heel slide (aktif-yardımlı) |
| İzometrik | Quad set; hamstring greftinde erken dirençli hamstring yok |
| Güçlendirme | Kapalı zincir erken; açık zincir 90°→45° (yaklaşık 12. haftaya kadar) |
| Kontrendikasyon | Pivot, erken koşu/sıçrama; zaman tek başına spora dönüş kriteri değil |
| Kırmızı bayraklar | Efüzyon artışı, ekstansiyon kaybının geri gelmesi (siklops), DVT, enfeksiyon |
| Kaynak | MOON ACL rehabilitation guideline (Wright ve ark., Sports Health 2015 – künye doğrulanmalı); van Melick ve ark., Br J Sports Med 2016; Grindem ve ark. 2016 (Delaware-Oslo) – künye doğrulanmalı |
| Uygulama bugün | En olgun modül: faz, kilometre taşları, greft/menisküs uyarıları |
| Eksikler | K1, K2, Y1; kuvvet simetrisi ve sıçrama testleri kamerayla ölçülemiyor (manuel giriş alanı önerilir); dinamik valgus (önden step-down) değerlendirmesi yok |

### 3.4 Menisküs cerrahisi
| | Parsiyel menisektomi | Menisküs onarımı |
|---|---|---|
| Fazlar | 0–2 · 2–6 hf | 0–6 koruma · 6–12 kontrollü yükleme |
| ROM | Erken tam ROM | Genellikle 0–90° (ilk ~6 hf), sonra kademeli |
| Yük | WBAT | Cerraha göre kısmi yük / kilitli dizlik |
| Kaçınılacak | Efüzyon varken yüklenme | Yük altında derin fleksiyon, pivot, dirençli hamstring (posterior boynuz) |
| Kırmızı bayrak | Efüzyon, kilitlenme | Yeni kilitlenme/takılma (onarım yetmezliği) |
| Uygulama bugün | **Cerrahi türü olarak yok**; yalnız ÖÇB'ye eşlik eden onarım bayrağı | |
| Eksikler | `SurgeryType` ve şablon; fleksiyon sınırının tüm diz egzersizlerine (heel slide, standing curl, mini squat) uygulanması | |

### 3.5 Rotator cuff tamiri
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf koruma (askı, yalnız pasif ROM) · 6–12 hf AAROM → AROM · 12–26 hf kuvvet |
| ROM | Faz 1 pasif fleksiyon ve dış rotasyon için cerrahın belirlediği üst sınırlar |
| Aktif/pasif | **Kritik ayrım**: ilk fazda aktif elevasyon yok; dirsek/el bileği/el aktif serbest |
| Kaynak | ASSET konsensüsü (Thigpen ve ark., JSES 2016 – künye doğrulanmalı); AAOS Rotator Cuff CPG (sürüm doğrulanmalı) |
| Uygulama bugün | Tek "omuz cerrahisi" şablonu; 1. haftadan aktif elevasyon (K3) |
| Eksikler | Pendulum, pasif/masa kaydırma, skapular set, dış rotasyon (izometrik/bantlı) egzersizleri; kamera ile pasif hareketin doğrulanamaması |

### 3.6 Omuz artroskopisi (onarımsız: debridman/SAD)
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–3 hf erken aktif ROM · 3–12 hf tam ROM ve kuvvet |
| Not | Bankart/SLAP onarımı ayrı protokol gerektirir (dış rotasyon/abdüksiyon kısıtları) |
| Uygulama bugün | Omuz fleksiyon/abdüksiyon ve shrug kontrolü mevcut – bu grup için en uygun kullanım |
| Eksikler | Rotasyon egzersizleri, skapular diskinezi değerlendirmesi |

### 3.7 Distal radius kırığı
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf immobilizasyon (parmak/dirsek/omuz hareketi) · 6–12 hf el bileği ROM ve kavrama |
| Hedefler | El bileği ekstansiyon, ön kol supinasyon/pronasyon fonksiyonel aralık |
| Kaynak | AAOS CPG: Management of Distal Radius Fractures (sürüm doğrulanmalı) |
| Uygulama bugün | **El bileği / ön kol / parmak egzersizi ve ölçümü yok.** Yalnız dirsek fleksiyonu ve omuz fleksiyonu kullanılabilir. |
| Eksikler | MediaPipe Hands ile el bileği fleksiyon/ekstansiyon ve parmak yumruk; pronasyon/supinasyon tek kamerayla güvenilir değil (doğrulama gerekir) |

### 3.8 Ayak bileği kırığı
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf koruma (NWB/PWB/bot – tespite göre) · 6–12 hf yükleme ve ROM |
| ROM | Dorsifleksiyon kazanımı (ör. ≥ 10°), plantar fleksiyon |
| Kırmızı bayrak | Kompartman sendromu, yara sorunları (özellikle diyabetik/sigara içen hasta), DVT |
| Uygulama bugün | `ankle_pumps` yalnız zamanlayıcı; `heel_raise` iki taraflı ve yük altında |
| Eksikler | Ayak bileği dorsifleksiyon ölçümü (oturarak/yatarak, yansız), tek taraflı topuk yükseltme, yük verme koduna göre egzersiz engelleme (O5) |

### 3.9 Femur / tibia kırıkları
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf erken mobilizasyon · 6–16 hf yükleme ve kuvvet (radyolojik kaynamaya göre) |
| Yük | Stabil IM çivide çoğu zaman WBAT; plak/parçalı kırıkta kısıtlı – cerrah belirler |
| Kırmızı bayrak | Kompartman sendromu (tibia), yağ embolisi belirtileri (erken dönem), tespit yetmezliği, DVT |
| Uygulama bugün | Diz ROM ve kuadriseps egzersizleri kullanılabilir; cerrahi türü yok |
| Eksikler | Yük verme kodu, kırık tarafı ve tespit tipi alanları |

### 3.10 Omurga cerrahisi (lomber)
| Başlık | Taslak içerik |
|---|---|
| Fazlar | 0–6 hf koruma ve yürüme · 6–12 hf stabilizasyon |
| Kaçınılacak | Bükme, kaldırma, döndürme (füzyonda daha uzun), uzun süre oturma |
| Kırmızı bayrak | **Kauda ekina** (eyer anestezisi, idrar/gaita fonksiyon bozukluğu) – ACİL; ilerleyici nörolojik defisit; BOS kaçağı; enfeksiyon |
| Uygulama bugün | `abdominal_bracing` (zamanlayıcı), köprü; yürüme takibi yok |
| Eksikler | Günlük adım/yürüme süresi takibi, gövde fleksiyonu kısıtı ihlali algılama (ör. oturup kalkmada `trunkInclination`), nörolojik semptom sorgusu |
| Kaynak | Kaynak doğrulanmalı (işlem tipine özgü kurum protokolü) |

---

## 4. Doktor uzaktan takip ve protokol değiştirme akışı

| İhtiyaç | Bugün | Eksik / öneri |
|---|---|---|
| Hastaya özel reçete | `ProgramEditor` haftalık plan, hedef, maks açı, notlar | Min° alanı (Y4), doğrulama (Y5), hold/süre uygulanması (Y6) |
| Ameliyat tarihi ve postop hafta | `calendarWeek`, `effectiveWeek` | Ameliyat tarihi düzenleme arayüzü (Y1) |
| ROM hedefleri | Egzersiz `targetAngle` + hafta `targetFlexion` | `targetFlexion` ile egzersiz hedefi arasında tutarlılık kontrolü yok |
| Yük verme kısıtları | Serbest metin | Kodlu alan + egzersiz engelleme (O5) |
| Hedeflere ulaşma | Hedef/gerçekleşen tablosu, grafikler | Ekstansiyon kaybı yalnız ÖÇB'de; TKA için de gösterilmeli |
| Komplikasyon şüphesi | Yok | K4 |
| Protokol değiştirme | Sürümleme + hasta bildirimi – iyi | Değişiklik farkı (diff) görünümü önerilir |

---

## 5. Kod değişikliği için öncelikli iş listesi

1. **K1 + K2** – `src/core/programs/templates.ts → acl()`: menisküs onarımında `maxAngle = 90`; `knee_extension_seated` için hafta < 12 `minAngle = 45`. Testler `tests/unit/programs.test.ts`.
2. **K3** – `src/core/programs/templates.ts → shoulder()`: 1–4. haftalarda aktif omuz elevasyonunu varsayılan olarak çıkarın veya `SurgeryType` ayrımı yapın; `ProgramEditor`'da kontrendikasyon uyarısı.
3. **K5** – `templateWeeks('other')` → boş şablon.
4. **K4** – `src/core/safety/redFlags.ts` + seans ekranlarında sorgu + doktora sistem mesajı + `DoctorDashboard` rozeti.
5. **Y1, Y4, Y5, Y6** – doktor paneli düzenleme/doğrulama.
6. **Y8** – TKA heel slide `maxAngle` kaldırılması.
7. `src/core/protocols/drafts.ts` dosyasının `ProgramEditor`'da "Taslak protokolü göster" paneliyle (salt okunur, kaynaklarıyla) bağlanması.

Tüm klinik değerler: **TASLAK – doktor onayı gerekir.**
