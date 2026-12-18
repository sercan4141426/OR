# PHYSIOTHERAPIST_REPORT – Fizyoterapist Değerlendirmesi (AGENT 02)

> Tüm tekrar/set/tempo/bekleme/ROM değerleri **TASLAK – doktor/fizyoterapist onayı gerekir**. Değerler kod içindeki varsayılanları ve yaygın klinik uygulamayı yansıtır; hastaya özel reçete doktor panelinden belirlenir.
> Gerçek hasta verisi kullanılmamıştır.

İncelenen kod: `src/core/exercises.ts` (23 egzersiz), `src/core/engine/specs.ts`, `src/core/engine/engine.ts` (sabit uzuv ve güvenlik sınırı), `src/core/analyzer.ts`, `src/core/repCounter.ts` (davranış analizörden), `src/core/guided.ts`, `src/core/metrics.ts`, `src/core/programs/validate.ts`.

Kısaltmalar: **Alg.** = şu anki kodda algılanıyor mu · **Kamera** = tek 2B kamerayla algılanabilir mi (✔ güvenilir, ~ kısmen/kurulum bağımlı, ✘ hayır) · OKC/CKC = açık/kapalı kinetik zincir.

---

## 1. Genel bulgular (özet)

1. **15 egzersiz kamerayla açı ölçülerek (tracked), 8 egzersiz sesli zamanlayıcıyla (guided) yürütülüyor.** Zamanlayıcılı egzersizler (quad set, hamstring set, heel prop, ayak pompası, karın aktivasyonu, tek ayak denge, wall sit, step-up) hiç doğrulanmadan "tamamlandı" sayılıyor. Wall sit, step-up, tek ayak denge ve ayak pompası **kamerayla ölçülebilir** hareketler olduğu hâlde ölçülmüyor.
2. **Tempo yalnızca alt sınırla (minRepMs) denetleniyor.** Konsantrik/eksantrik faz süresi ayrı ölçülmüyor; "3 sn kaldır – 2 sn tut – 3 sn indir" gibi reçete girilemiyor. İndirme fazının kontrolsüz (düşürme) olması algılanmıyor.
3. **Uç pozisyonda bekleme süresi sabit** (`def.holdSec`); doktorun `Assignment.holdSec` / `durationSec` alanları analizöre ve `buildGuidedPlan`'a iletilmiyor (DOCTOR_AGENT_REPORT Y6 – hâlâ açık).
4. **Set arası dinlenme** yalnız rehberli egzersizlerde (30 sn sabit, `buildGuidedPlan(setRestSec=30)`). İzlenen egzersizlerde setler tek akışta sayılıyor (`totalReps = reps × sets`), set arası mola yok.
5. **Kompansasyon kontrolleri sınırlı**: 15 izlenen egzersizin 5'inde hiç form kontrolü yok (heel slide, long arc quad, short arc quad, glute bridge… ayrıntı tabloda). Sabit uzuv (karşı ayak) hareketi tüm alt ekstremite egzersizlerinde motor düzeyinde izleniyor (kamera çerçevesinde, aktif uzuv sızıntı toleransıyla – `STABLE_LIMIT 0.12`, `LEAK_TOLERANCE 0.2` vücut ölçeği).
6. **Yan görünüm (side view) gerektiren egzersizlerde frontal düzlem kompansasyonları (dinamik valgus, kalça düşmesi) görülemez**; squat/step-up için önden ikinci bir değerlendirme modu gerekir.
7. **İki taraflı egzersizlerde yalnız kameraya bakan bacak ölçülüyor** (`resolveSide('bilateral') = 'left'`); diğer bacağın açısı yalnız `asymmetry` kontrolünde (mini squat, sit-to-stand) kullanılıyor ve yan görünümde uzak bacak sık örtülüyor (güvenilirliği düşük).
8. **İzometrik egzersizlerde kamera kuvvet/kasılma ölçemez** – yalnız pozisyon ve süre. `src/core/isometric.ts` patella mikro-hareket denemesi deneysel ve EMG doğrulaması olmadan klinik yorumlanmamalı (bkz. bölüm 5).

---

## 2. Egzersiz bazında tablolar – kamerayla izlenen (tracked) egzersizler

### 2.1 Ayakta Diz Fleksiyonu – `knee_flexion_standing`
| Alan | İçerik |
|---|---|
| Başlangıç pozisyonu | Ayakta, sandalyeye tutunarak dik; kamera yandan, bel hizası, 2–3 m |
| Doğru hareket | Uyluk dikey kalırken topuk kalçaya doğru, kontrollü dönüş |
| Hedef eklem / kas | Diz fleksiyonu / hamstring (semitendinozus, semimembranozus, biseps femoris), gastroknemius yardımcı |
| ROM | Dinlenme 5°, varsayılan hedef 90°, normal 0–135° |
| Tekrar/set | Program: 10×2 (erken), 12×3 (ileri) – TASLAK |
| Tempo | minRepMs 1500 ms; önerilen 2 sn yukarı – 1 sn tut – 2 sn aşağı |
| Bekleme | Kodda `holdSec` yok (talimat "1 sn bekleyin" diyor → **tutarsız**) |
| Dinlenme | Set arası tanımlı değil |
| Kompansasyonlar | (a) Kalça fleksiyonu – uyluğun öne gelmesi (açıyı şişirmeden "kısa yol"); (b) gövdenin öne eğilmesi; (c) bel hiperekstansiyonu; (d) destek dizinin bükülmesi |
| Kamera / Alg. | (a) ✔ omuz-kalça-diz açısıyla ölçülebilir – **algılanmıyor**; (b) ✔ `trunkForwardLean` (>45°) – **algılanıyor ama eşik çok gevşek**, 15–20° önerilir; (c) ~ ✘; (d) ✔ sabit ayak sapması – algılanıyor (karşı ayak/topuk) |
| Sağ/sol | Unilateral; seçilen taraf ölçülür, karşı ayak sabit izlenir |
| Tamamlanma | Hedefin ≥%95'i ve dinlenmeye dönüş = tekrar; hedef sayıya ulaşınca `complete` |
| Öneri | `holdSec: 1` ekleyin; `hipFlexionDrift` kontrolü: tekrar başı uyluk açısına göre >15° değişim → yeni `FormIssueId` `thigh_forward` |

### 2.2 Oturarak Diz Ekstansiyonu (Long Arc Quad) – `knee_extension_seated`
| Alan | İçerik |
|---|---|
| Başlangıç | Sandalyede dik oturma, diz 90°; kamera yandan diz hizası |
| Doğru hareket | Uyluk sandalyede sabit, diz düzleşir, 2 sn tutulur, kontrollü iner |
| Hedef | Diz ekstansiyonu / kuadriseps (OKC) |
| ROM | Azalan yönlü: dinlenme 90°, hedef 10° (TKA/genel); **ÖÇB < 12 hf: 90°→45°**, şablon artık `minAngle: 45` atıyor (K2 düzeltildi), validator 45° altını uyarıyor |
| Tekrar/set | 10×2 – 12×3 |
| Tempo / bekleme | minRepMs 1500; `holdSec 2` (✔ sesli sayım) |
| Kompansasyonlar | (a) Gövdenin geriye yaslanması (hamstring gerginliğini azaltır); (b) uyluğun sandalyeden kalkması (kalça fleksiyonu); (c) hızlı "tekme"; (d) son 10–15°'de ekstansiyon kaybı (lag) |
| Kamera / Alg. | (a) ✔ gövde eğimi – **algılanmıyor**; (b) ✔ kalça-diz dikey farkı – **algılanmıyor**; (c) ✔ `too_fast` (yalnız toplam süre); (d) ✔ tepe açı ile ölçülüyor (hedefe ulaşılamadıysa yarım tekrar) |
| Sağ/sol | Unilateral; karşı ayak yerde sabit (ayak noktaları) |
| Tamamlanma | Hedefe ulaş + 2 sn tut + dönüş |
| Öneri | `formChecks: [trunkBackLean(15), thighLift]` ekleyin |

### 2.3 Mini Squat – `mini_squat`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayaklar omuz genişliğinde, tüm vücut görünür, kamera yandan |
| Doğru hareket | Kalça geriye, diz ayak ucu hizasında, ağırlık iki bacağa eşit, 0–45/60° |
| Hedef | Diz/kalça fleksiyonu – kuadriseps, gluteus maksimus (CKC) |
| ROM | Dinlenme 5°, hedef 60° (program 45–90°), normal 0–135° |
| Tekrar/set | 10×2 – 12×3 |
| Tempo | minRepMs 2000; önerilen 2-1-2 |
| Kompansasyonlar | (a) Dinamik diz valgusu; (b) ağırlığın sağlam bacağa kayması; (c) gövde aşırı öne eğilme; (d) topuk kalkması; (e) dizin ayak ucunu çok geçmesi |
| Kamera / Alg. | (a) ✘ yandan görülemez (önden ~) – **algılanmıyor**; (b) ~ `asymmetry` (iki diz açısı farkı >15°) – uzak bacak örtülüyse güvenilmez, frontal düzlemde yük kayması ölçülemez; (c) ✔ `trunkForwardLean` >45°; (d) ✔ sabit ayak noktaları (topuk dahil) – algılanıyor; (e) ✔ diz-ayak ucu yatay mesafe – algılanmıyor |
| Sağ/sol | Bilateral; kameraya bakan bacak ölçülür |
| Tamamlanma | Hedef derinlik + doğrulma |
| Öneri | Önden çekim seçeneği + diz-ayak bileği frontal açı (`kneeValgus`) kontrolü; ağırlık kaydırma için kalça orta noktasının yatay kayması |

### 2.4 Omuz Abdüksiyonu – `shoulder_abduction`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayakta, kollar yanda, avuç öne; kamera önden göğüs hizası |
| Doğru hareket | Dirsek düz, skapular düzlemde/frontal düzlemde kaldırma, omuz kulağa yaklaşmadan |
| Hedef | Glenohumeral abdüksiyon + skapulotorasik ritim / deltoid, supraspinatus, trapez-serratus |
| ROM | Dinlenme 10°, hedef 150°, normal 0–180° |
| Tempo | minRepMs 1800 |
| Kompansasyonlar | (a) Omuz elevasyonu (shrug); (b) gövdenin karşı tarafa eğilmesi; (c) dirsek bükme; (d) öne kaçış (fleksiyona dönme); (e) iç rotasyonla kaldırma (sıkışma riski) |
| Kamera / Alg. | (a) ✔ `shoulderHike` – algılanıyor; (b) ✔ `trunkLean` >12° – algılanıyor; (c) ✔ `elbowBent` >35° – algılanıyor; (d) ~ z-derinliği güvenilmez – algılanmıyor; (e) ✘ |
| Sağ/sol | Unilateral; kol egzersizlerinde sabit uzuv izlenmiyor (`stableLandmarks: []`) |
| Tamamlanma | Hedef açı + dönüş |
| Klinik not | Rotator cuff tamirinde ilk 6 hafta aktif elevasyon verilmemeli – şablon düzeltildi (K3), validator uyarıyor. **Kamera aktif/pasif ayırt edemez.** |

### 2.5 Omuz Fleksiyonu – `shoulder_flexion`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayakta, kamera yandan |
| Doğru hareket | Dirsek düz, önden yukarı, bel çukurlaşmadan |
| Hedef | Omuz fleksiyonu / anterior deltoid, pektoralis majör klaviküler baş |
| ROM | 10° → 150°, normal 0–180° |
| Kompansasyonlar | (a) Lomber hiperekstansiyon/geriye yaslanma; (b) dirsek bükme; (c) shrug; (d) abdüksiyon düzlemine kaçma |
| Kamera / Alg. | (a) ✔ gövde eğimi >15° – algılanıyor; (b) ✔ algılanıyor; (c) ~ yan görünümde kulak-omuz mesafesi zayıf – algılanmıyor; (d) ✘ yan görünümde |
| Sağ/sol | Unilateral, kameraya yakın kol ölçülmeli (uzak kol örtülür) |

### 2.6 Dirsek Fleksiyonu – `elbow_flexion`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayakta, üst kol gövde yanında, kamera yandan |
| Hareket / hedef | Dirsek fleksiyonu / biseps, brakiyalis, brakioradialis |
| ROM | 10° → 130°, normal 0–150° |
| Kompansasyonlar | (a) Üst kol salınımı/omuz fleksiyonu; (b) gövde salınımı; (c) bilek fleksiyonu |
| Kamera / Alg. | (a) ✔ `upperArmSwing` (>35°) – algılanıyor; (b) ✔ – algılanmıyor; (c) ~ el noktaları gerekir – algılanmıyor |
| Not | Distal radius kırığında ön kol supinasyon/pronasyonu bu egzersizle **ölçülemez** |

### 2.7 Ayakta Kalça Abdüksiyonu – `hip_abduction_standing`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayakta, sandalyeye tutunarak; kamera önden, tüm vücut |
| Hareket / hedef | Diz düz bacak yana / gluteus medius-minimus, TFL |
| ROM | 3° → 30°, normal 0–45°; pelvis çizgisine göre ölçülüyor (gövde eğimi açıyı şişirmiyor – iyi tasarım) |
| Kompansasyonlar | (a) Gövdenin karşı tarafa eğilmesi; (b) kalça hike (pelvis yükselmesi); (c) dış rotasyon (ayak ucu yukarı – TFL/iliopsoas devreye girer); (d) kalça fleksiyonu (bacağın öne gelmesi); (e) destek dizinin bükülmesi |
| Kamera / Alg. | (a) ✔ `trunkLean` – algılanıyor; (b) ✔ iki kalça dikey farkı – **algılanmıyor** (ölçüm pelvis-referanslı olduğundan açıya etkisi azaltılmış ama uyarı yok); (c) ~ ayak ucu yönü önden – algılanmıyor; (d) ✘ önden derinlik; (e) ✔ – sabit ayak izleniyor, diz açısı izlenmiyor |
| Sağ/sol | Unilateral; destek ayağı sabit |

### 2.8 Topuk Kaydırma – `heel_slide`
| Alan | İçerik |
|---|---|
| Başlangıç | Sırtüstü, bacak düz; kamera yandan yer hizasına yakın |
| Hareket / hedef | Topuk yerde kayarak diz fleksiyonu / aktif-yardımlı diz ROM |
| ROM | 5° → 90° (programda faz hedefi), normal 0–140°; menisküs onarımında sınır 90° (K1 düzeltildi) |
| Tempo / bekleme | minRepMs 2500; `holdSec 3` |
| Kompansasyonlar | (a) Topuğun yerden kalkması; (b) kalça dış rotasyonu/abdüksiyonu (diz dışa düşer); (c) karşı bacağın hareketi; (d) pelvis/gövde kayması |
| Kamera / Alg. | (a) ✔ topuk dikey konumu – algılanmıyor; (b) ✘ yandan; (c) ✔ – sabit bacak izleniyor; (d) ~ – algılanmıyor; **form kontrolü listesi boş** |
| Not | Pasif/yardımlı (havlu ile çekme) yapılabilir; kamera ayıramaz – açı "ROM ölçümü" olarak değerlidir |

### 2.9 Düz Bacak Kaldırma (SLR) – `straight_leg_raise`
| Alan | İçerik |
|---|---|
| Başlangıç | Sırtüstü, karşı diz bükük, ameliyatlı bacak düz; kamera yandan |
| Hareket | Önce quad set, diz kilitli, karşı diz hizasına (≈45°) kaldır, 2 sn tut |
| Hedef | Kalça fleksiyonu (iliopsoas, rektus femoris), kuadriseps kilidi |
| ROM | 3° → 45° (program 40–45°), normal 0–90° |
| Kompansasyonlar | (a) **Ekstansiyon kaybı (quad lag)**; (b) pelvis rotasyonu/hike; (c) bel çukurlaşması; (d) hızlı savurma |
| Kamera / Alg. | (a) ✔ `kneeLag(10)` – algılanıyor ve ÖÇB kilometre taşına bağlı (iyi); (b) ✘; (c) ✘; (d) ✔ `too_fast` |
| Not | Ölçüm omuz-kalça-diz açısı → gövde hareketi açıya karışır (kabul edilebilir) |

### 2.10 Köprü – `glute_bridge`
| Alan | İçerik |
|---|---|
| Başlangıç | Sırtüstü, dizler bükük, ayak tabanı yerde |
| Hareket / hedef | Kalça ekstansiyonu / gluteus maksimus, hamstring |
| ROM | Omuz-kalça-diz açısı 125° → 170° (180° = düz çizgi) |
| Bekleme | 3 sn |
| Kompansasyonlar | (a) **Lomber hiperekstansiyon** (180°'yi geçme); (b) pelvis düşmesi (bir taraf); (c) dizlerin açılması/kapanması; (d) hamstring kramp (hamstring baskın) |
| Kamera / Alg. | (a) ~ ölçülebilir ama `jointAngle` işaretsiz (≤180°) olduğundan **hiperekstansiyon ölçülemiyor** – işaretli açı gerekir; (b) ✘ yandan; (c) ✘; ayaklar sabit izleniyor (✔) |
| Öneri | `hipExtensionSigned` benzeri işaretli ölçüm + `> 185°` için `lumbar_hyperextension` uyarısı |

### 2.11 Topuk Yükseltme – `heel_raise`
| Alan | İçerik |
|---|---|
| Başlangıç | Ayakta, tutunarak; ayaklar görünür |
| Hareket / hedef | Ayak bileği plantar fleksiyonu / gastroknemius-soleus |
| ROM | 0° → 30° (anatomik nötre göre sabit `ANKLE_NEUTRAL = 110°` kalibrasyonu – kişiye göre değişebilir) |
| Kompansasyonlar | (a) Diz bükme (soleus/hile); (b) gövdenin öne eğilmesi; (c) ağırlığın sağlam ayağa kayması; (d) ayak bileği inversiyonu (lateral kayma) |
| Kamera / Alg. | (a) ✔ `kneeLag(20)` – algılanıyor; (b) ✔ – algılanmıyor; (c) ✘ yandan (iki ayak plantar fleksiyon farkı ~); (d) ✘ |
| Sağ/sol | Bilateral; **tek taraflı varyant yok** (ayak bileği kırığı/Aşil sonrası gerekli) |
| Öneri | Başlangıçta kişisel nötr açı kalibrasyonu (ilk 1 sn ortalaması) |

### 2.12 Kısa Arkta Kuadriseps – `short_arc_quad`
| Alan | İçerik |
|---|---|
| Başlangıç | Sırtüstü, diz altında rulo (≈30° fleksiyon) |
| Hareket | Diz arkası rulodayken topuğu kaldırıp tam ekstansiyon, 3 sn tut |
| ROM | Azalan: 30° → 3°, normal 0–30° |
| Kompansasyonlar | (a) Uyluğun rulodan kalkması (kalça fleksiyonu); (b) son derecelerde lag |
| Kamera / Alg. | (a) ✔ kalça açısı / diz dikey konumu – algılanmıyor; (b) ✔ hedefe ulaşma ile; form listesi boş |

### 2.13 Oturup Kalkma – `sit_to_stand`
| Alan | İçerik |
|---|---|
| Başlangıç | Sandalye önünde oturma, ayaklar kalça genişliğinde |
| Hareket | Gövde öne, ağırlık eşit, ellersiz kalkış, kontrollü oturuş |
| ROM | Azalan: diz 90° → 8° |
| Kompansasyonlar | (a) Kollarla itme; (b) ağırlığı sağlam bacağa verme; (c) diz valgusu; (d) "düşerek" oturma; (e) THA posterior: kalça fleksiyonu > 90° |
| Kamera / Alg. | (a) ✔ bilek noktası diz/uyluk üzerinde – algılanmıyor; (b) ~ `asymmetry`; (c) ✘ yandan; (d) ✔ eksantrik faz hızı – algılanmıyor (yalnız toplam süre); (e) ✔ omuz-kalça-diz açısı – algılanmıyor |
| Öneri | `handsOnThighs`, `eccentricTooFast`, posterior THA için `hipFlexionLimit` |

### 2.14 Ayakta Kalça Fleksiyonu (Marş) – `hip_flexion_standing`
| Alan | İçerik |
|---|---|
| Hareket / hedef | Diz bükülü uyluğu öne kaldırma / iliopsoas, rektus femoris |
| ROM | 3° → 70° (program), normal 0–120°; THA şablonunda maks 90° |
| Kompansasyonlar | (a) Gövdenin geriye yatması; (b) pelvis posterior tilt; (c) destek bacakta Trendelenburg |
| Kamera / Alg. | (a) ✔ – `trunkForwardLean` yalnız >45° eğimi yakalıyor; geriye 15–40° yatış **kaçıyor** (eşik 15° önerilir); (b) ✘; (c) ✘ yandan |

### 2.15 Ayakta Kalça Ekstansiyonu – `hip_extension_standing`
| Alan | İçerik |
|---|---|
| Hareket / hedef | Diz düz bacak geriye / gluteus maksimus, hamstring |
| ROM | 0° → 15°, normal 0–30°; işaretli ölçüm (yön destek ayağından) – iyi |
| Kompansasyonlar | (a) Lomber hiperekstansiyon; (b) gövdenin öne eğilmesi; (c) diz bükme; (d) pelvis rotasyonu |
| Kamera / Alg. | (a) ~ dolaylı; (b) ✔ >15° – algılanıyor; (c) ✔ `kneeLag(15)` – algılanıyor; (d) ✘ |

---

## 3. Sesli zamanlayıcılı (guided) egzersizler

Bu egzersizlerin hiçbirinde kamera ölçümü, form kontrolü, sağ/sol ayrımı (`sideMode: unilateral` sabit, görünüm `side` sabit) veya tamamlanma doğrulaması yoktur. Tamamlanma = zamanlayıcının bitmesi.

| Egzersiz | Başlangıç / hareket | Hedef kas | Tutma / dinlenme (kod) | Kompansasyon | Kamerayla ölçülebilir mi? | Öneri |
|---|---|---|---|---|---|---|
| `ankle_pumps` Ayak pompası | Sırtüstü, ayak ucu çek–uzat | Tibialis anterior, triseps surae; dolaşım | 1 / 1 sn | Yetersiz açıklık | ✔ Diz-ayak bileği-ayak ucu açısı ile tekrar sayımı mümkün (`anklePlantarflexion` var) | **Tracked moda geçirilmeli** (dorsifleksiyon da ölçülsün – ayak bileği kırığı için temel ölçüm) |
| `quad_set` | Sırtüstü, diz arkasını yere bastırma | Kuadriseps (izometrik) | 5 / 3 sn | Kalçayı kaldırma, nefes tutma | ~ Diz ekstansiyon açısı (tam ekstansiyon) + patella mikro-hareketi (deneysel); **kasılma şiddeti ölçülemez** | Pozisyon doğrulaması (diz ≤ 5°) + sEMG |
| `hamstring_set` | Diz hafif bükük, topuğu yere bastırma | Hamstring (izometrik) | 5 / 3 sn | Bacağın kayması (izotonik hale gelmesi) | ~ Diz açısının **değişmemesi** doğrulanabilir; kasılma ölçülemez | Hamstring grefti erken dönemde dikkat (doktor kararı) |
| `heel_prop` | Topuk rulo üzerinde, pasif ekstansiyon | Pasif germe (posterior kapsül) | 60 / 10 sn | Diz altına destek koyma, kalça ER | ✔ Diz ekstansiyon açısı süre boyunca ölçülebilir → **ekstansiyon kaybı takibi için en değerli ölçüm** | Tracked ölçüm + doktorun `durationSec` (ör. 5–10 dk) uygulanması |
| `abdominal_bracing` | Dizler bükük, göbeği içe çekme | Transversus abdominis | 8 / 4 sn | Nefes tutma, bel düzleştirme | ✘ (karın duvarı hareketi tek kamerayla güvenilir değil) | sEMG veya biyofeedback (basınç ünitesi) |
| `single_leg_balance` | Ameliyatlı bacak üzerinde, diz hafif bükük | Propriosepsiyon, kalça abdüktörleri | 30 / 15 sn | Kalça düşmesi, gövde eğilmesi, ayak temas | ✔ Kaldırılan ayağın yere teması, gövde salınımı (kalça orta noktası sapması), Trendelenburg (önden) | Tracked: denge süresi = ayak havada kalma süresi; salınım genliği raporu |
| `wall_sit` | Sırt duvarda, diz 45–60° | Kuadriseps (izometrik dayanıklılık) | 30 / 30 sn | Derinliğin azalması, asimetri | ✔ Diz açısı süre boyunca | Tracked: açı hedef bandında kalınan süre; derinlik kaybında sesli uyarı |
| `step_up` | 10–15 cm basamağa çık, kontrollü in | Kuadriseps, gluteus (CKC) | 2 / 2 sn | Dinamik valgus, pelvis düşmesi, karşı ayakla itme | ✔ Önden: diz valgus açısı; yandan: tekrar sayımı (kalça dikey hareketi) | Önden tracked mod; valgus için ÖÇB faz 3 geçiş kriteri olarak kullanılabilir |

---

## 4. Çapraz konular

### 4.1 Sağ/sol (L/R) yönetimi
- Unilateral egzersizde seçilen taraf ölçülür; `specs.ts` karşı bacak ayak noktalarını sabit uzuv olarak izler. Motor bunu kamera çerçevesinde, vücut ölçeğine göre normalize eder ve aktif ayak bileğinin yer değiştirmesinin %20'si kadar tolerans ekler (model sızıntısı). Bu, "bir bacak hareket ederken diğeri de hareket ediyor görünüyor" sorununa doğru yaklaşım.
- Kol egzersizlerinde karşı kol izlenmiyor (kabul edilebilir; ancak iki kolla birlikte kaldırma hilesi fark edilmez).
- Yan görünümde ölçülen uzuv kameradan uzakta ise örtülme olur; motor `far_side` ipucu veriyor (iyi). Talimatlarda "ameliyatlı tarafınız kameraya baksın" açıkça söylenmeli.
- Bilateral hastada (iki taraflı TKA) yalnız bir taraf atanıyor (DOCTOR_AGENT_REPORT O1).

### 4.2 Tekrar tamamlama kriterleri (mevcut)
- Tekrar = dinlenme bandından çıkış → hedefe yaklaşma → dinlenmeye dönüş; `minRepMs` altında `too_fast` işareti.
- Hedefe ulaşmayan hareket "yarım tekrar" (partial) – sayılmıyor (doğru; ancak hastaya "hedefe %80 ulaştınız" gibi olumlu geri bildirim motivasyon için önerilir).
- Kritik form hatası veya sabit uzuv hareketi olan tekrar "hatalı" sayılıyor, toplam tekrara yine dahil. Fizyoterapist açısından: **hatalı tekrarlar hedef sayıya dahil edilmemeli veya ayrı raporlanmalı** (şu an ayrı raporlanıyor: ✔ doğru / ✖ hatalı).
- Kalite skoru: %40 ROM, %25 temiz form, %15 tempo, %20 tamamlama – makul; ancak uç pozisyonda tutma süresi (hold) skora dahil değil.

### 4.3 Eşik önerileri (TASLAK)
| Kontrol | Mevcut | Öneri |
|---|---|---|
| `trunkForwardLean` (diz fleksiyonu, marş) | >45° | Egzersize özel: marş/diz fleksiyonu 15–20°, mini squat 45° |
| `trunkLean` lateral | >12° | Uygun; kalça abdüksiyonunda 10° düşünülebilir |
| `kneeLag` SLR | >10° | Uygun (ÖÇB kilometre taşıyla uyumlu) |
| `asymmetry` | iki diz farkı >15° | Uzak bacak görünürlüğü < 0.7 ise devre dışı bırakılmalı |
| `minRepMs` | 1500–2500 | Ayrı konsantrik/eksantrik minimumları (ör. eksantrik ≥ 1.5 sn) |

### 4.4 Eksik egzersizler (kütüphane)
El bileği fleksiyon/ekstansiyon, ön kol pronasyon/supinasyon, parmak yumruk (distal radius); pendulum, masa kaydırma (pasif omuz), skapular retraksiyon, bantlı dış/iç rotasyon (omuz); ayak bileği dorsifleksiyon ROM (oturarak), tek taraflı topuk yükseltme, tandem duruş (ayak bileği kırığı); yan yatış kalça abdüksiyonu, clamshell (THA); yürüme/adım takibi (tüm gruplar, omurga).

---

## 5. İzometrik egzersizlerin sınırları ve yüzeyel EMG (sEMG) arayüz önerisi

**Kameranın yapabildiği:** Eklem pozisyonunu (ör. diz tam ekstansiyonda mı), pozisyonun korunma süresini ve istenmeyen hareketi (izometriğin izotoniğe dönüşmesi) ölçmek.
**Kameranın yapamadığı:** Kas kasılmasının varlığını, şiddetini (%MVC), başlama/bitiş zamanını, yorgunluğu ve kuvveti ölçmek. Quad set'te "patella yukarı kayıyor" görsel ipucu (`src/core/isometric.ts`) yalnız deneysel bir vekil değişkendir; EMG ile doğrulanmadan hasta geri bildirimi veya klinik karar için kullanılmamalıdır.

Önerilen arayüz (P3 – donanım entegrasyonu; tarayıcıda Web Bluetooth üzerinden):

```ts
/** Surface EMG integration – DRAFT interface (TASLAK). No hardware vendor is assumed. */
export type EmgMuscle =
  | 'vastus_medialis' | 'vastus_lateralis' | 'rectus_femoris'
  | 'biceps_femoris' | 'semitendinosus'
  | 'gluteus_medius' | 'gluteus_maximus'
  | 'gastrocnemius_medial' | 'tibialis_anterior'
  | 'deltoid_middle' | 'infraspinatus' | 'upper_trapezius'
  | 'transversus_abdominis';

export interface EmgChannelConfig {
  channel: number;
  muscle: EmgMuscle;
  side: 'left' | 'right';
  sampleRateHz: number;          // ham sinyal, ör. 1000 Hz
}

/** Processed envelope sample (RMS or rectified + low-pass), time-aligned with pose frames. */
export interface EmgSample {
  /** ms on the same clock as PoseFrame.t (performance.now()). */
  t: number;
  channel: number;
  /** Envelope amplitude in µV. */
  envelopeUv: number;
  /** Normalised to the session's calibrated MVC (0..1+), null before calibration. */
  pctMvc: number | null;
}

export interface EmgCalibration {
  channel: number;
  restUv: number;                // istirahat taban gürültüsü
  mvcUv: number;                 // maksimum istemli kasılma (ağrı izin veriyorsa; postop dönemde submaksimal referans)
  method: 'mvc' | 'submaximal_reference';
  at: string;                    // ISO tarih
}

export interface EmgSource {
  readonly id: string;
  readonly channels: EmgChannelConfig[];
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  calibrate(channel: number, kind: 'rest' | 'mvc', durationMs: number): Promise<EmgCalibration>;
  /** Returns an unsubscribe function. */
  subscribe(onSample: (s: EmgSample) => void): () => void;
  /** Signal quality per channel (electrode contact, noise). */
  quality(): Record<number, 'good' | 'poor' | 'no_contact'>;
}

/** Per-hold isometric result combining camera (position/time) and EMG (activation). */
export interface IsometricHoldResult {
  exerciseId: 'quad_set' | 'hamstring_set' | 'abdominal_bracing' | 'wall_sit';
  holdIndex: number;
  /** Camera: position kept within tolerance for this many ms. */
  positionHeldMs: number;
  /** Camera: joint angle mean/SD during the hold (e.g. knee extension deficit). */
  angleMean: number | null;
  angleSd: number | null;
  /** EMG: activation onset latency after the cue (ms). */
  onsetMs: number | null;
  /** EMG: mean %MVC and time above the prescribed threshold. */
  meanPctMvc: number | null;
  msAboveThreshold: number | null;
  /** Ratio injured/healthy side when both sides are recorded (quadriceps inhibition / AMI). */
  limbSymmetry: number | null;
  /** Only EMG may decide that a contraction happened; camera-only results stay 'not_measured'. */
  contraction: 'confirmed' | 'insufficient' | 'not_measured';
}
```

Kullanım ilkeleri (TASLAK):
- EMG yokken izometrik egzersizlerde `contraction = 'not_measured'` gösterilsin; hasta beyanı ayrı alan olsun.
- Hedef eşik (ör. %MVC) doktor/fizyoterapist tarafından belirlenir; postop dönemde MVC ağrılı olabileceği için submaksimal referans seçeneği gerekli.
- Zaman eşleme `performance.timeOrigin + t` ile (isometric.ts'deki not ile uyumlu); kayıt verisi cihazda kalmalı, ham EMG sunucuya gönderilmemeli (KVKK).
- Validasyon: `CLINICAL_VALIDATION_PLAN.md` kapsamında kamera vekil değişkeni ile EMG arasında uyum çalışması yapılmadan klinik yorum yapılmamalı.

---

## 6. Önceliklendirilmiş kod önerileri

| Öncelik | Öneri | Dosya |
|---|---|---|
| Yüksek | Doktorun `holdSec`/`durationSec` değerlerini analizöre ve rehberli plana aktarmak | `analyzer.ts` (`AnalyzerConfig.holdSec`), `guided.ts` (`buildGuidedPlan` parametresi), `SessionV3.tsx`, `GuidedSession.tsx` |
| Yüksek | `heel_prop`, `ankle_pumps`, `wall_sit`, `single_leg_balance` için kamera ölçümü (pozisyon + süre) | `exercises.ts`, yeni süre-temelli analizör (`HoldAnalyzer`) |
| Yüksek | Form kontrolü olmayan egzersizlere kontrol eklemek: long arc quad (gövde geriye/uyluk kalkması), short arc quad (uyluk kalkması), heel slide (topuk kalkması), sit-to-stand (ellerle itme, posterior THA kalça fleksiyonu) | `exercises.ts` `formChecks` |
| Yüksek | `trunkForwardLean` eşiğini egzersize özel yapmak (marş/diz fleksiyonu 15–20°) | `exercises.ts` |
| Orta | Köprüde işaretli kalça açısı ve lomber hiperekstansiyon uyarısı | `metrics.ts`, `exercises.ts` |
| Orta | Ayrı konsantrik/eksantrik tempo ölçümü ve reçetede tempo alanı | `repCounter.ts`, `models.ts` (`ProgramExercise.tempo`) |
| Orta | İzlenen egzersizlerde set arası dinlenme ekranı | `SessionV3.tsx` |
| Orta | `asymmetry` kontrolünü uzak bacak görünürlüğüne göre devre dışı bırakmak | `exercises.ts` |
| Orta | `knee_flexion_standing` talimatı ile `holdSec` tutarlılığı (1 sn) | `exercises.ts` |
| Düşük | Önden çekimli squat/step-up varyantı ve diz valgus metriği | `metrics.ts`, `exercises.ts` |
| P3 | sEMG arayüzü (bölüm 5) | yeni `src/core/emg/` |

Tüm değerler: **TASLAK – doktor onayı gerekir.**
