# VOICE_ASSISTANT_REPORT – Sesli asistan (AGENT 05)

Tarih: 18.12.2026 · Dal: `claude/v4-overnight`

## 1. "Soru sorulduğunda cevap vermiyor" – kök nedenler

Zincirin her halkası ayrı incelendi:

| Halka | Önceki durum | Kök neden |
|---|---|---|
| Konuşma → metin (STT) | `webkitSpeechRecognition` sürekli dinleme, `tr-TR` | Çalışıyordu; ama asistan konuşurken gelen sonuçlar atılıyor, sonra mikrofon geç açılıyordu |
| Soruyu anlama | `parseCommand()` yalnız 7 komut kelimesi (başla, dur, devam, bitir, tekrar, sonraki, yardım) | **Soru anlama katmanı yoktu.** Komut kelimesi içermeyen her cümle sessizce yok sayılıyordu. "Kaç tekrarım kaldı?" hiçbir yere gitmiyordu. |
| Cevap üretme | Yok | Hasta programına, ölçüme, hedeflere dayalı cevap üreten bir modül yoktu |
| Metin → konuşma (TTS) | `assistant.say()` | **Asistan "etkinleştir"e dokunulmadan susuyordu.** `say()` etkin değilse hiçbir şey yapmadan dönüyordu, ekranda da yazı yoktu. Cevap üretilse bile kaybolurdu. |
| Kendi sesini duyma | Konuşurken gelen sonuçlar atılıyordu | Tanıyıcı açık kalıyordu. Asistanın cümlesinin sonu, susma süresi bittikten sonra komut gibi algılanabiliyordu. |

## 2. Yeni mimari

```
🎤 dokunma (bas-konuş) ─┐               ┌─ ⌨️ yazılı soru (mikrofon yoksa / işitme engelli)
"Eller serbest" modu ───┤               │
                        ▼               ▼
  src/platform/voice.ts  listenOnce / listenContinuous (yarı çift yönlü, yankı filtresi)
                        ▼
  src/core/dialog/intents.ts   detectIntent()  — önce GÜVENLİK, sonra ret, komut, soru
                        ▼
  src/core/dialog/answers.ts   answer(text, DialogContext)  — protokole bağlı cevap + eylem
                        ▼
  src/ui/components/AssistantDock.tsx  — cevabı HER ZAMAN yazılı gösterir, sesli okur,
                        ▼                eylemi uygular (duraklat, durdur, göster…)
  src/platform/assistant.ts  TTS (tr-TR) / yedek Türkçe ses dosyaları, öncelik kuyruğu
```

- **Bas-konuş (🎤 Sor):** Tek dokunuş asistan sesini etkinleştirir (iOS jest kuralı). Asistan susturulur (barge-in) ve bir cümle dinlenir. Ara metin canlı gösterilir; 9 sn sessizlikte kapanır.
- **Eller serbest:** Sürekli dinleme. **Yarı çift yönlü:** asistan konuşurken tanıyıcı durdurulur, konuşma bitince 250 ms sonra yeniden açılır. Asistanın son 12 sn'deki cümlelerine %60'tan fazla benzeyen sonuçlar atılır (`isEcho`).
- **Yazılı soru:** Mikrofon yoksa, izin reddedildiyse, ağ hatası varsa ya da hasta işitme engelliyse kutu otomatik açılır. Aynı zincir kullanılır.
- **Bağlam (`DialogContext`):** doktor adı, ameliyat türü, program haftası, ameliyat sonrası gün, bugünkü egzersizler ve tamamlanma durumu, aktif egzersizin talimatları, hedef/maksimum/minimum açı, tekrar/set, canlı tekrar sayısı, doğru/hatalı tekrar, ölçülen açı ve güvenilirliği, son düzeltme uyarısı, haftalık yük verme ve izin/yasak metinleri. Hepsi doktorun onayladığı veriden **okunur, asla değiştirilmez**.

### Tanınan niyetler
- **Komutlar:** başlat, durdur, devam et, tekrar göster (örnek pencereyi büyütüp açar), sonraki/önceki egzersiz, dinlenmek istiyorum, sesi kapat/aç, raporumu göster, bitir, yardım.
- **Sorular:** nasıl yapılır, kaç tekrar, kaç tekrar kaldı, kaç derece bükmeliyim, şu an kaç derece, doğru yapıyor muyum, ayağımı kaldırmalı mıyım, bugünkü hedef, doktorumun verdiği egzersizler, bugün tamamladım mı, sınırlarım, yük verebilir miyim, kaçıncı hafta, dinlenebilir miyim, ağrı.
- **Reddedilenler:** ilaç, tanı, yeni egzersiz isteği. Cevap: "tanı koyamam, ilaç ya da yeni egzersiz öneremem; doktorunuza sorun".
- **Güvenlik (her zaman ilk kontrol edilir):**
  - **Acil durum (112 yönlendirmesi):** nefes darlığı, göğüs ağrısı, bayılma, yoğun kanama.
  - **Kırmızı bayrak:** düşme, baldır ağrısı/şişliği (DVT şüphesi), ani artan şişlik, yara akıntısı/açılması, ateş, uyuşma/his kaybı, kopma/boşalma hissi, şiddetli ağrı, ağrı ≥ 7/10.
  - Bu durumlarda egzersiz **durdurulur**. Güvenlik penceresi açılır (acil durumda "📞 112'yi ara" düğmesiyle), tedavi eden doktora **vurgulu uyarı** gider (`reportSymptom`) ve hastanın sözleri olduğu gibi aktarılır.
  - Ağrı puanı verilmeyen ağrıda 0–10 puan istenir ve egzersiz duraklatılır. 4–6 puanda egzersiz duraklatılır ve doktora ağrı bildirimi gider.

### Cevap kuralları (birim testli)
- Açı yalnız ölçüm güvenilirse söylenir ve "kamera tahminidir, gonyometre ölçümü değildir" eklenir. Güvenilmezse nedeni söylenir.
- Bilinmeyen bilgi uydurulmaz: "Yük verme durumunuz programda kayıtlı değil… emin değilseniz yük vermeyin."
- Anlaşılmayan cümleye tahmin yürütülmez: "Bunu anlayamadım. 'Yardım' diyebilirsiniz."

## 3. Test sonuçları

| Test | Sonuç | Not |
|---|---|---|
| `tests/unit/dialog.test.ts` (59 test) | ✅ | Şartnamedeki 12 örnek soru (Türkçe karakterli ve karaktersiz STT çıktısı), 10 komut, 9 kırmızı bayrak, 3 acil, ret kuralları, protokole bağlı cevaplar |
| E2E TEST 06, 14–18, 22 (`tests/e2e/run-v4.mjs`) | ✅ | **Sahte konuşma tanıyıcı** (betikli Türkçe metin) → niyet → cevap → TTS kuyruğu → uygulama eylemi. Durdur/devam sayımı gerçekten durdurup başlatıyor. Kırmızı bayrak doktor paneline ulaşıyor. Mikrofon reddinde yazılı kutu açılıyor. |
| Gerçek mikrofon + gerçek Türkçe tanıma | ⚠️ MANUAL VALIDATION REQUIRED | Headless ortamda mikrofon yok |
| Gerçek hoparlör sesi | ⚠️ MANUAL VALIDATION REQUIRED | |

### Ölçülen gecikmeler (headless, sahte tanıyıcı)
- **Cevap hazırlama** (son tanıma sonucu → cevap metni ve eylem hazır): **0–3 ms**. Kural tabanlı ve yerel çalışır; ağ yok.
- **Sesli cevabın başlaması:** headless Chromium'da Türkçe ses yok; konuşma motoru `onstart` bildirmediği için **ölçülemedi**. Gerçek cihazda `window.__orthorehabDialog[].speechStartMs` alanı bu süreyi kaydeder.
- **Konuşma algılama süresi** (konuşma bitişi → tanıma sonucu): tarayıcının bulut tanıma hizmetine bağlıdır, **ölçülmedi**.

## 4. Bilinen sınırlar ve riskler
- **Tarayıcı desteği:**
  - Chrome (Android/masaüstü) `webkitSpeechRecognition` ile sesi Google sunucularına gönderir. Bu KVKK açısından hastaya bildirilmeli (bkz. CLINICAL_SAFETY_REPORT).
  - iOS Safari'de destek sürüme göre değişir.
  - Firefox'ta yok; bu durumda yalnız yazılı soru kullanılabilir.
- **HTTPS zorunlu.** GitHub Pages HTTPS'tir.
- **Kural tabanlı anlama:** Eşanlamlı ve beklenmedik cümle yapıları kaçabilir. Kaçan cümleler "anlayamadım" cevabı alır, yanlış eylem yapılmaz. Gelecekte yerel küçük bir dil modeli ya da sunucu tarafı LLM eklenebilir. Bu durumda da cevaplar aynı `DialogContext` ile sınırlanmalı ve güvenlik katmanı önce çalışmalıdır.
- **Yedek ses dosyası modu:** Cihazda Türkçe TTS yoksa serbest metin cevaplar seslendirilemez, yalnız ekranda yazılı görünür.

## 5. Değişen dosyalar
`src/core/dialog/intents.ts`, `src/core/dialog/answers.ts`, `src/platform/voice.ts` (listenOnce, listenContinuous, isEcho), `src/platform/assistant.ts` (hush, mute, gecikme alanları), `src/ui/components/AssistantDock.tsx`, `src/ui/dialogContext.ts`, `src/ui/session/SessionV3.tsx`, `src/ui/pages/PatientHome.tsx`, `src/data/programs.ts` (`reportSymptom`), `src/data/models.ts` (`Message.alert`), `src/ui/pages/DoctorDashboard.tsx` (uyarı kartı).
