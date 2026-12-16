# Mimari

```
src/
  core/        Saf TypeScript analiz motoru (DOM yok, Node'da test edilir, native'e taşınabilir)
    types.ts        PoseFrame, Point3 (MediaPipe 33 nokta topolojisi)
    landmarks.ts    Nokta indeksleri, iskelet bağlantıları
    geometry.ts     Vektör/açı matematiği, en-boy düzeltmeli 2B / 3B dönüşüm
    filters.ts      One-Euro filtre (düşük gecikmeli titreşim giderme)
    metrics.ts      Klinik açı ölçümleri (diz/dirsek fleksiyonu, omuz elevasyonu, pelvis-referanslı kalça abd.)
    exercises.ts    Egzersiz kütüphanesi: kamera açısı, hareket yönü, hedef, normal ROM, form kontrolleri
    repCounter.ts   Histerezisli durum makinesi (ilerleme uzayında; artan/azalan hareketler)
    analyzer.ts     ExerciseAnalyzer: görünürlük kapısı → ölçüm → filtre → form kontrolleri → tekrar → özet
    synthetic.ts    İleri kinematik iskelet + kamera projeksiyonu + gürültü/kayıp/kompansasyon üretimi
                    (ayakta, oturarak, sırtüstü; köprü için iki bağlantılı ters kinematik)
    regions.ts      Anatomik bölgeler (Diz & Kuadriseps, Hamstring, Kalça, Baldır, Core, Denge)
    guided.ts       Sesli rehberli (zamanlayıcılı) egzersiz adım planı ve özet
    acl/protocol.ts ÖÇB protokolü: fazlar, greft/menisküs kısıtları, haftalık reçete, kilometre taşları
  pose/        Poz kaynakları (PoseSource arayüzü)
    mediapipe.ts          PoseLandmarker yükleme (self-host WASM, paketli lite model, GPU→CPU geri dönüş)
    CameraPoseSource.ts   getUserMedia + detectForVideo döngüsü
    SyntheticPoseSource.ts Kamera olmadan gerçek zamanlı sentetik akış
  data/        Veri katmanı
    models.ts       Patient, Assignment, SessionRecord
    store.ts        DataStore (KeyValueBackend arayüzü: localStorage / bellek; ileride REST/SQLite)
    transfer.ts     Program bağlantısı (base64url) ve sonuç paketi (JSON) – sunucusuz veri alışverişi
    analytics.ts    Uyum, ROM/ağrı trendleri, CSV
    aclProgram.ts   Protokolü hastaya uygulama (faz değişiminde yenileme), faz durumu ve hedefler
    demo.ts         Sentetik geçmişle demo ÖÇB hastası
  platform/    Web API sarmalayıcıları (paylaşım, titreşim, wake lock, SHA-256) → Capacitor eklentileriyle değiştirilebilir
    voice.ts        Sesli asistan: TTS kuyruğu/anlatım, Türkçe sesli komut tanıma (kendi sesini yok sayar)
  ui/          React arayüzü (hash router, sayfalar, bileşenler)
```

## Katmanlar ve taşınabilirlik

| Katman | Web (bugün) | Android / iOS (Capacitor) | Tam native (ileride) |
|---|---|---|---|
| core | aynen | aynen | TS → Kotlin/Swift portu veya JS motoru (Hermes/JSC) |
| pose | MediaPipe Tasks Vision (WASM) | aynı (WebView, kamera izni eklendi) | MediaPipe Tasks Android/iOS SDK, aynı `PoseFrame` sözleşmesi |
| data | localStorage | `@capacitor/preferences` / SQLite | REST/FHIR sunucu |
| platform | Web Share, speechSynthesis | `@capacitor/share`, TTS eklentisi | native |

`PoseFrame` sözleşmesi (33 normalize nokta + isteğe bağlı dünya noktaları + en-boy oranı) kaynaktan
bağımsızdır; kamera, sentetik üreteç veya kayıtlı video aynı analizöre beslenir.

## Analiz hattı

1. **Görünürlük kapısı** – egzersize özgü gerekli noktaların `visibility ≥ 0.5` olması; aksi halde kare atlanır, durum korunur.
2. **Ölçüm** – varsayılan `image2d`: normalize x, en-boy oranıyla çarpılarak y ile aynı birime getirilir; açı 2B hesaplanır. Hareket düzlemi kameraya dik olacak şekilde her egzersiz için kamera açısı (önden/yandan) tanımlıdır ve omuz genişliği/gövde uzunluğu oranıyla denetlenir. `world3d` (MediaPipe dünya koordinatları) seçenek olarak mevcuttur; z gürültüsü nedeniyle daha az isabetlidir (bkz. test raporu).
3. **Filtre** – One-Euro (minCutoff 1.2 Hz, β 0.03).
4. **Form kontrolleri** – her kontrol hareketin belirli bir ilerleme eşiğinden sonra değerlendirilir ve ≥4 ardışık karede sürerse etkin sayılır (yanlış alarm bastırma).
5. **Tekrar sayımı** – ilerleme `p = (açı − başlangıç) / (hedef − başlangıç)`; p ≥ 0.30 başlar, p ≤ 0.15 biter; tepe p ≥ 0.50 ise sayılır, değilse “yarım tekrar”. Tepe açısı 9 karelik kayan medyanla kaydedilir (gürültülü maksimumun yukarı yanlılığını giderir). Hedef hastaya özgü ayarlandığından eşikler otomatik uyarlanır.
6. **Özet ve kalite skoru** – 0.40·ROM başarısı + 0.25·temiz form oranı + 0.15·tempo + 0.20·tamamlama.

## Sentetik test verisi

`synthetic.ts` 1.75 m'lik bir iskeleti eklem açılarından (omuz abd/fleks, dirsek, kalça fleks/abd, diz,
gövde eğimi, omuz kaldırma) ileri kinematikle kurar, ayak-zemin kısıtı uygular, önden/yandan ortografik
kamerayla 33 MediaPipe noktasına projekte eder. Gauss gürültüsü, takip kayıpları, tekrar başına tepe
değişkenliği ve kompansasyon desenleri tohumlu RNG ile tekrarlanabilir şekilde eklenir. Gerçek değer,
gürültüsüz 3B iskelet üzerinde aynı klinik ölçümle hesaplanır.

## Sunucusuz veri akışı

```
Doktor paneli ──(program bağlantısı #/import/<base64url>)──► Hasta telefonu
Hasta telefonu ──(orthorehab-results JSON: Web Share / indirme)──► Doktor paneli (içe aktar, id ile birleştir)
```

Bir arka uç eklendiğinde yalnızca `DataStore` arayüzünün uzak uygulaması yazılır; UI değişmez.

## Güvenlik notları

Doktor PIN'i cihaz düzeyinde basit bir kilittir (SHA-256 özeti localStorage'da). Gerçek klinik kullanım
için kimlik doğrulama, şifreli depolama, KVKK uyumlu sunucu ve denetim kaydı gerekir.

## ÖÇB protokolü

`acl/protocol.ts` saf bir modüldür: `programForWeek(info, week)` hafta ve greft/menisküs bilgisine göre
reçete listesi döndürür; `applyAclProgram` bunu hastanın aktif programına yazar (protokolden gelen
eski atamaları pasifleştirir, elle eklenenleri korur). Faz geçişleri zamana dayalıdır, ilerleme ise
ölçülen kriterlerle (`evaluateMilestone`) gösterilir; faz değiştiğinde doktor paneli uyarır ve yeni
program bir dokunuşla oluşturulur. Şablon klinisyen tarafından düzenlenmelidir.

## Sesli asistan

- Anlatım: egzersiz açıklaması + adımlar sırayla okunur, okunan satır vurgulanır.
- Takipli egzersiz: tekrar sayısı, set bitişi, son noktada tutma sayımı (`hold_start/tick/done` olayları), form uyarıları.
- Rehberli egzersiz: `buildGuidedPlan` adımlarını (hazırlan → tut → gevşe → set arası) sesli zamanlayıcı oynatır.
- Komutlar: `parseCommand` Türkçe ifadeleri komutlara çevirir; asistan konuşurken gelen sonuçlar yok sayılır.
