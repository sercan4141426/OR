# MOVEMENT_ACCURACY_REPORT – Hareket ölçümü doğruluğu (v1 → v2)

Betik: `scripts/compare-v1-v2.ts` (çıktı `test-results/compare.json`), senaryo testleri: `tests/unit/engine.test.ts`.

> **Önemli:** Aşağıdaki sonuçların büyük bölümü **sentetik** anatomik noktalarla (gerçekçi MediaPipe benzeri
> gürültü modeli ile) elde edilmiştir. Sentetik başarı gerçek insan üzerindeki doğruluğun kanıtı değildir.
> Gerçek model verisi yalnızca sabit bir kişi fotoğrafı üzerinde (titreşim) ölçülmüştür. Fiziksel testler §5'te listelenmiştir.

**v1** = canlı demodaki hat (ham noktalar + yalnızca açıya One Euro + genel tekrar sayacı).
**v2** = stabilizatör (adaptif Kalman, sağ-sol düzeltme, sabitlik, sızıntı kompanzasyonu) + egzersize özgü motor.

Gürültü modelleri (`NOISE_PRESETS`): `full` ≈ MediaPipe Full benzeri, `lite` ≈ Lite benzeri (2 kat gürültü, 2 kat sızıntı), `hard` = zorlayıcı (sıçramalar, sık sağ-sol karışması, %20 sızıntı).

## 1. Hasta tamamen sabit (TEST 01/18) – 15 koşu/model (3 egzersiz × 5 tohum, 8 sn)

| Gürültü | Titreşim v1 | Titreşim v2 | Azalma | Açı std v1 | Açı std v2 | Yanlış tekrar v1 | Yanlış tekrar v2 | "Hareket" algısı v1* | "Hareketli" durum v2 |
|---|---|---|---|---|---|---|---|---|---|
| full | %2.4 | %0.9 | **%63.6** | 1.80° | 0.25° | 0 | 0 | %83.2 | %0.0 |
| lite | %4.1 | %1.6 | **%59.4** | 2.93° | 0.45° | 0 | 0 | %98.6 | %2.2 |
| hard | %7.2 | %2.5 | **%65.0** | 5.16° | 1.21° | 3 | 0 | %99.8 | %5.6 |

\* v1'de sabitlik kavramı yoktu. Karşılaştırma için "kareler arası ayak bileği yer değiştirmesi > gövde uzunluğunun %1'i" naif ölçütü kullanıldı; v1 kullanıcıya her kareyi hareket olarak çiziyordu.

## 2. Tek ekstremite hareketi (TEST 02–07) – 30 koşu/model (6 egzersiz/taraf × 5 tohum, 4'er tekrar)

| Gürültü | Tekrar sayım MAE v1 | v2 | Sabit bacak yanlış hareket v1* | v2 | Sağ-sol karışma ham | v2 | Tepe açı MAE v1 | v2 | Hareket algılama gecikmesi v2 | Güvenilmez kare oranı v2 |
|---|---|---|---|---|---|---|---|---|---|---|
| full | 0.67 | 0.00 | %93.6 | %0.6 | %1.1 | %0.0 | 0.74° | 1.21° | 251 ms | %0.0 |
| lite | 0.57 | 0.00 | %99.8 | %17.3 | %2.4 | %0.3 | 4.15° | 1.35° | 258 ms | %2.5 |
| hard | 1.80 | 0.00 | %100.0 | %33.8 | %6.9 | %0.5 | 3.04° | 1.74° | 274 ms | %5.5 |

## 3. Gerçek MediaPipe kayıtları – sabit kişi, titreşim (1 sn ısınmadan sonra)

| Kayıt | Kare | Ham | v2 | Azalma |
|---|---|---|---|---|
| lite-static | 120 | %0.7 | %0.2 | **%65.8** |
| full-static | 120 | %0.5 | %0.1 | **%73.8** |
| lite-lowlight | 120 | %1.4 | %0.4 | **%71.2** |
| full-lowlight | 120 | %1.0 | %0.3 | **%67.0** |
| heavy-static | 45 | %0.3 | %0.1 | **%69.8** |
| heavy-lowlight | 45 | %1.1 | %0.2 | **%79.7** |

## 4. Hedeflerin değerlendirmesi

| Mühendislik hedefi | Sonuç | Durum |
|---|---|---|
| Sabit pozisyonda titreşimi ≥ %70 azaltmak | Gerçek kayıtlar: %66–80; 6 kaydın 3'ünde ≥ %70, 1'inde sınırda (%69,8), 2'sinde altında (Lite sabit %66, Full düşük ışık %67). Sentetik: %59–65 | ⚠️ **Kısmen** |
| Sabit ekstremitede yanlış hareket tespitini en aza indirmek | full: %93,6 → %0,6 · lite: %99,8 → %17,3 · hard: %100 → %33,8 | ✅ full / ⚠️ lite-hard |
| Sabit duruşta yanlış tekrar saymamak | 45 koşunun hiçbirinde v2 yanlış tekrar saymadı (v1: zorlayıcı gürültüde 3) | ✅ |
| Sağ-sol karışmasını önlemek | full %1,1 → %0 · lite %2,4 → %0,3 · hard %6,9 → %0,5 | ✅ |
| Filtreleme yüzünden gerçek hareketi kaybetmemek | Tekrar sayım hatası her gürültüde 0; hareket sırasında konum hatası ham verinin altında (motion RMSE oranı 0,73) | ✅ |
| Hareket başlangıcını gecikmesiz göstermek | Nokta gösterimi gecikmesiz; "hareketli" durumunun onayı ~250 ms (v1 açı eşiği ~165 ms) | ⚠️ durum etiketi daha geç |
| Tepe açısı doğruluğu | lite/hard gürültüde iyileşti (4,1° → 1,3°; 3,0° → 1,7°); **düşük gürültüde biraz kötüleşti (0,74° → 1,21°)** | ⚠️ |
| Ölçüm güvenilmezken yanlış sonuç üretmemek | Kadraj dışı ve görünmeyen eklemde açı gösterilmiyor, "Ölçüm güvenilir değil" raporlanıyor (TEST 08) | ✅ |

## 5. Fiziksel olarak test edilmesi gerekenler (bulutta yapılamadı)

1. Gerçek telefon kamerasıyla **sabit duruş** (TEST 01): geliştirici ekranında (`#/debug`, Kaynak: Kamera) ham ve filtreli titreşim değerlerini kaydedin; JSON dışa aktarıp `scripts/tune-filters.ts` ile yeniden ayarlayın.
2. **Tek bacak hareketi** (TEST 02–05): sabit bacağın "🔒 sabit" kalıp kalmadığı, hareketli bacağın gecikmesiz izlenip izlenmediği.
3. **Oturarak ekstansiyon ve yatarak SLR** (TEST 06–07): MediaPipe'ın yerde yatan kişiyi algılama başarısı, telefonun yer hizasına yerleştirilmesi.
4. **Kısmi kadraj, düşük ışık, kamera hareketi, telefon döndürme** (TEST 08, 10, 11, 13).
5. **Bacakların üst üste geldiği yandan çekim** (TEST 14).
6. **Ön kamerada aynalama**: hastanın sağ bacağının "sağ" olarak etiketlendiğinin doğrulanması (TEST 12).
7. Goniometre ile eş zamanlı ölçüm (CLINICAL_VALIDATION_PLAN.md).

## 6. Bilinen sınırlamalar
- Sızıntı modeli ve parametreler varsayımsaldır; gerçek kayıtlarla kalibre edilmelidir.
- `world3d` (z ekseni) küçük hareket açıklıklarında güvenilir değil; uygulama 2B görüntü düzleminde ölçer.
- Yatar pozisyonda Heavy model kimlik değiştirdi; varsayılan Full model aynı testte stabil kaldı.
