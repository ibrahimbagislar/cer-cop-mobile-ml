# ÇER-ÇÖP: Yapay Zeka Destekli Atık Noktası Haritalama

ÇER-ÇÖP, çevredeki atık toplama noktalarını fotoğraf üzerinden sınıflandıran ve bu noktaları harita üzerinde gösteren bir mobil uygulama projesidir. Projede amaç, kullanıcının çektiği veya galeriden seçtiği bir görselden noktanın `cam_geri_donusum`, `cop_konteyniri` veya `cop_kutusu` sınıflarından hangisine ait olduğunu tahmin etmek ve sonucu konum bilgisiyle birlikte haritaya işlemektir.

Bu repo, mobil uygulama kaynak kodunu ve model eğitim sürecini anlatan temizlenmiş eğitim notebook'unu içerir. Veri seti, eğitilmiş model dosyaları, build çıktıları, `node_modules` ve geliştirme sırasında kullanılan başka uygulama klasörleri repoya eklenmemiştir.

## Projenin Özeti

Projede üç farklı atık noktası sınıfı için yaklaşık 1500'er görsel toplandı:

- `cam_geri_donusum`: Cam geri dönüşüm kumbaraları
- `cop_konteyniri`: Büyük çöp konteynırları
- `cop_kutusu`: Park, sokak ve iç mekanlarda bulunan çöp kutuları

Görseller farklı açı, uzaklık, ışık ve arka plan koşullarından seçilerek modelin yalnızca ezber yapması değil, gerçek kullanımda da anlamlı tahminler üretmesi hedeflendi. Test kümesinde başarı değeri %100 olarak ölçüldü. Bu sonucun veri kümesinin sınıflar açısından belirgin olmasından kaynaklanabileceği dikkate alındı; bu yüzden model ayrıca doğal fotoğraf denemeleriyle de kontrol edildi.

## Kullanılan Teknolojiler

- React Native CLI
- TypeScript
- React Native WebView
- React Native Image Picker
- React Native Geolocation Service
- OpenStreetMap ve Leaflet
- TensorFlow / Keras
- MobileNetV3Large tabanlı transfer learning
- FastAPI tabanlı tahmin ve marker servisi

## Mobil Uygulama

Mobil uygulamada kullanıcı önce kamera veya galeriden bir fotoğraf seçer. Uygulama mevcut konumu alır, fotoğrafı ve isteğe bağlı notu API'ye gönderir. Sunucu tarafında model tahmini yapıldıktan sonra sonuç bir marker olarak kaydedilir. Uygulama harita ekranında onaylı markerları gösterir ve kategoriye göre filtreleme yapabilir.

Uygulamadaki ana özellikler:

- Kamera veya galeriden fotoğraf seçme
- Konum izniyle enlem ve boylam alma
- Fotoğraf, not ve konum bilgisini API'ye gönderme
- Harita üzerinde kategori ikonlarıyla marker gösterme
- `cam_geri_donusum`, `cop_konteyniri`, `cop_kutusu` filtreleri
- Kullanıcı konumuna göre yakındaki noktaları listeleme
- Haversine formülüyle yaklaşık mesafe hesaplama

## Model Eğitimi

Model eğitimi için hazırlanan notebook `training/MakineOgrenmesiModelEgitimi_CodeOnly.ipynb` dosyasındadır. Notebook'ta çıktılar temizlenmiştir; yalnızca eğitim sürecini tekrar kurmak için gerekli kodlar ve kısa açıklamalar bırakılmıştır.

Eğitim sürecinin ana adımları:

1. Ham veri klasörlerinin okunması ve sınıf adlarının standart hale getirilmesi
2. HEIC/JPEG/PNG gibi farklı formatlardaki görsellerin RGB JPEG formatına dönüştürülmesi
3. Aynı görsellerin hash kontrolüyle tekrar etmesinin engellenmesi
4. Verinin stratified olarak eğitim, doğrulama ve test kümelerine ayrılması
5. TensorFlow `tf.data` pipeline kurulumu
6. Veri artırma işlemleri: çevirme, döndürme, zoom, kontrast ve parlaklık değişimi
7. ImageNet ağırlıklarıyla MobileNetV3Large transfer learning modeli kurulumu
8. En iyi modelin checkpoint olarak kaydedilmesi
9. Test kümesinde accuracy, precision, recall, F1-score ve confusion matrix ile değerlendirme
10. Mobil/API kullanımına uygun inference modelinin kaydedilmesi

## API Bağlantısı

Mobil uygulama API adresini [App.tsx](./App.tsx) içindeki `API_BASE_URL` sabitinden okur.

Varsayılan değer Android emülatör için ayarlanmıştır:

```ts
const API_BASE_URL = 'http://10.0.2.2:8000';
```

Fiziksel telefonda test ederken bu adres bilgisayarın yerel ağ IP adresiyle veya yayındaki FastAPI sunucu adresiyle değiştirilmelidir.

Uygulamanın beklediği temel endpoint'ler:

- `GET /markers?status=approved`
- `POST /reports`

`POST /reports` isteğinde fotoğraf, enlem, boylam ve kullanıcı notu gönderilir. Sunucu yanıtı kategori tahmini, güven skoru ve marker bilgisini içermelidir.

## Kurulum

Bu proje Expo değil, React Native CLI projesidir. Çalıştırmadan önce Android Studio, Android SDK, Node.js ve JDK kurulu olmalıdır.

```bash
npm install
npm run android
```

Metro sunucusunu ayrı başlatmak gerekirse:

```bash
npm start
```

## Klasör Yapısı

```text
.
├── android/                         # Android native proje dosyaları
├── ios/                             # React Native iOS proje dosyaları
├── img/                             # Mobil uygulamada kullanılan ikon/görseller
├── training/                        # Model eğitim notebook'u
├── App.tsx                          # Ana mobil uygulama kodu
├── package.json                     # Bağımlılıklar ve komutlar
└── README.md                        # Proje açıklaması
```

## Repoya Eklenmeyenler

Bu repoda bilerek tutulmayan dosyalar:

- Ham veri seti görselleri
- Eğitilmiş model dosyaları
- `node_modules`
- Android/iOS build çıktıları
- Geliştirme sırasında aynı klasörde bulunan başka mobil uygulama klasörleri
- Yerel sunucu IP adresleri ve cihazlara özel ayarlar

## Proje Notu

ÇER-ÇÖP'ün asıl fikri, yapay zeka modelini tek başına bir tahmin demosu olarak bırakmamak; onu kamera, konum, harita ve raporlama akışı olan gerçek bir mobil uygulamaya bağlamaktır. Bu sayede modelin çıktısı kullanıcının sahadan topladığı veriyle birleşir ve atık noktalarının dijital olarak izlenmesine yönelik uygulanabilir bir prototip ortaya çıkar.
