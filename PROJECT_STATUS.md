# PROJECT_STATUS – OrthoRehab AI (ÖÇB)

Son güncelleme: 2026-12-16

## Durum

Uygulama yayında: **https://sercan4141426.github.io/OR/** (GitHub Pages, `claude/practical-ritchie-twk2vw`
dalından otomatik yayın; depo varsayılan dalı bu dal). Kamerasız önizleme Claude artifact olarak da mevcut.

Kapsam: **yalnızca ön çapraz bağ (ÖÇB) rekonstrüksiyonu sonrası hastalar** (kullanıcı isteği, 16.12.2026).

| Alan | Durum |
|---|---|
| ÖÇB protokolü: 5 faz, greft tipi + menisküs onarımı kısıtları, haftalık otomatik reçete | ✅ |
| Faz hedefleri (ekstansiyon, 90/120/130° fleksiyon, SLR ekstansiyon kaybı, ağrı, uyum) ölçümlerden | ✅ |
| 15 ÖÇB egzersizi: 8 kamera ile açı ölçümü, 7 sesli zamanlayıcı | ✅ |
| Anatomik bölgeler: bölge etiketleri, filtre çipleri, dokunulabilir ön/arka vücut haritası | ✅ |
| Sesli asistan: anlatım, günlük özet, tekrar/set/tutma sayımı, form uyarıları, sesli komutlar | ✅ |
| Egzersiz gösterimi: sentetik iskeletle animasyonlu manken önizlemesi | ✅ |
| Doktor paneli: ÖÇB hasta kaydı, protokol sekmesi, faz değişim uyarısı, program yeniden oluşturma | ✅ |
| Testler: 102 birim, 8 E2E, 2 gerçek görüntü MediaPipe – hepsi geçiyor | ✅ |
| Capacitor Android/iOS iskeleti | ✅ (derlenmedi: SDK yok) |

## Doğrulanamayanlar / bilinen sınırlamalar

- Gerçek telefon kamerasıyla canlı hareket testi (bulutta kamera yok). Sırtüstü egzersizlerde (topuk
  kaydırma, düz bacak kaldırma, köprü) MediaPipe'ın yatan kişiyi algılama başarısı sahada denenmeli.
- Topuk yükseltmede ayak noktaları (MediaPipe foot index/heel) gürültülü olabilir; eşik kalibrasyonu gerekebilir.
- Sesli komutlar tarayıcı desteğine bağlı (Android Chrome: var; iOS Safari: kısıtlı). Komut tanıma Google
  sunucularını kullanabilir (tarayıcı davranışı).
- Egzersiz gösterimleri video değil, sentetik manken animasyonudur.
- Protokol bir şablondur; klinik doğrulama ve hekim düzenlemesi gerekir.

## Sonraki adımlar

1. Gerçek hastalarla sahada deneme (özellikle yatarak egzersizler), eşik kalibrasyonu.
2. Gerçek egzersiz videoları / fizyoterapist ses kayıtları eklemek.
3. Arka uç (hasta-doktor senkronizasyonu), kimlik doğrulama, KVKK.
4. Ek ÖÇB içerikleri: yürüyüş eğitimi, koşu ve sıçrama testleri (Faz 4–5), LSI (bacaklar arası simetri) ölçümü.
5. Program bağlantısı için QR kod.

## Kaldığım nokta

ÖÇB odaklı sürüm tamamlandı, test edildi ve push edildi. Yeni oturumda:
`npm install && npm test && npm run build && npm run e2e`.
