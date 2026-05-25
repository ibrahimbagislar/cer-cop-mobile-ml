# CER-COP: Yapay Zeka Destekli Atik Noktasi Haritalama

CER-COP, cevredeki atik toplama noktalarini fotograf uzerinden siniflandiran ve bu noktalari harita uzerinde gosteren bir mobil uygulama projesidir. Projede amac, kullanicinin cektigi veya galeriden sectigi bir gorselden noktanin `cam_geri_donusum`, `cop_konteyniri` veya `cop_kutusu` siniflarindan hangisine ait oldugunu tahmin etmek ve sonucu konum bilgisiyle birlikte haritaya islemektir.

Bu repo, mobil uygulama kaynak kodunu ve model egitim surecini anlatan temizlenmis egitim notebook'unu icerir. Veri seti, egitilmis model dosyalari, build ciktilari, `node_modules` ve gelistirme sirasinda kullanilan baska uygulama klasorleri repoya eklenmemistir.

## Projenin Ozeti

Projede uc farkli atik noktasi sinifi icin yaklasik 1500'er gorsel toplandi:

- `cam_geri_donusum`: Cam geri donusum kumbaralari
- `cop_konteyniri`: Buyuk cop konteynirlari
- `cop_kutusu`: Park, sokak ve ic mekanlarda bulunan cop kutulari

Gorseller farkli aci, uzaklik, isik ve arka plan kosullarindan secilerek modelin yalnizca ezber yapmasi degil, gercek kullanimda da anlamli tahminler uretmesi hedeflendi. Test kumesinde basari degeri %100 olarak olculdu. Bu sonucun veri kumesinin siniflar acisindan belirgin olmasindan kaynaklanabilecegi dikkate alindi; bu yuzden model ayrica dogal fotograf denemeleriyle de kontrol edildi.

## Kullanilan Teknolojiler

- React Native CLI
- TypeScript
- React Native WebView
- React Native Image Picker
- React Native Geolocation Service
- OpenStreetMap ve Leaflet
- TensorFlow / Keras
- MobileNetV3Large tabanli transfer learning
- FastAPI tabanli tahmin ve marker servisi

## Mobil Uygulama

Mobil uygulamada kullanici once kamera veya galeriden bir fotograf secer. Uygulama mevcut konumu alir, fotografi ve istege bagli notu API'ye gonderir. Sunucu tarafinda model tahmini yapildiktan sonra sonuc bir marker olarak kaydedilir. Uygulama harita ekraninda onayli markerlari gosterir ve kategoriye gore filtreleme yapabilir.

Uygulamadaki ana ozellikler:

- Kamera veya galeriden fotograf secme
- Konum izniyle enlem ve boylam alma
- Fotograf, not ve konum bilgisini API'ye gonderme
- Harita uzerinde kategori ikonlariyla marker gosterme
- `cam_geri_donusum`, `cop_konteyniri`, `cop_kutusu` filtreleri
- Kullanici konumuna gore yakindaki noktalari listeleme
- Haversine formuluyle yaklasik mesafe hesaplama

## Model Egitimi

Model egitimi icin hazirlanan notebook `training/MakineOgrenmesiModelEgitimi_CodeOnly.ipynb` dosyasindadir. Notebook'ta ciktilar temizlenmistir; yalnizca egitim surecini tekrar kurmak icin gerekli kodlar ve kisa aciklamalar birakilmistir.

Egitim surecinin ana adimlari:

1. Ham veri klasorlerinin okunmasi ve sinif adlarinin standart hale getirilmesi
2. HEIC/JPEG/PNG gibi farkli formatlardaki gorsellerin RGB JPEG formatina donusturulmesi
3. Ayni gorsellerin hash kontroluyle tekrar etmesinin engellenmesi
4. Verinin stratified olarak egitim, dogrulama ve test kumelerine ayrilmasi
5. TensorFlow `tf.data` pipeline kurulumu
6. Veri artirma islemleri: cevirme, dondurme, zoom, kontrast ve parlaklik degisimi
7. ImageNet agirliklariyla MobileNetV3Large transfer learning modeli kurulumu
8. En iyi modelin checkpoint olarak kaydedilmesi
9. Test kumesinde accuracy, precision, recall, F1-score ve confusion matrix ile degerlendirme
10. Mobil/API kullanimina uygun inference modelinin kaydedilmesi

## API Baglantisi

Mobil uygulama API adresini [App.tsx](./App.tsx) icindeki `API_BASE_URL` sabitinden okur.

Varsayilan deger Android emulator icin ayarlanmistir:

```ts
const API_BASE_URL = 'http://10.0.2.2:8000';
```

Fiziksel telefonda test ederken bu adres bilgisayarin yerel ag IP adresiyle veya yayindaki FastAPI sunucu adresiyle degistirilmelidir.

Uygulamanin bekledigi temel endpoint'ler:

- `GET /markers?status=approved`
- `POST /reports`

`POST /reports` isteginde fotograf, enlem, boylam ve kullanici notu gonderilir. Sunucu yaniti kategori tahmini, guven skoru ve marker bilgisini icermelidir.

## Kurulum

Bu proje Expo degil, React Native CLI projesidir. Calistirmadan once Android Studio, Android SDK, Node.js ve JDK kurulu olmalidir.

```bash
npm install
npm run android
```

Metro sunucusunu ayri baslatmak gerekirse:

```bash
npm start
```

## Klasor Yapisi

```text
.
├── android/                         # Android native proje dosyalari
├── ios/                             # React Native iOS proje dosyalari
├── img/                             # Mobil uygulamada kullanilan ikon/gorseller
├── training/                        # Model egitim notebook'u
├── App.tsx                          # Ana mobil uygulama kodu
├── package.json                     # Bagimliliklar ve komutlar
└── README.md                        # Proje aciklamasi
```

## Repoya Eklenmeyenler

Bu repoda bilerek tutulmayan dosyalar:

- Ham veri seti gorselleri
- Egitilmis model dosyalari
- `node_modules`
- Android/iOS build ciktilari
- Gelistirme sirasinda ayni klasorde bulunan baska mobil uygulama klasorleri
- Yerel sunucu IP adresleri ve cihazlara ozel ayarlar

## Proje Notu

CER-COP'un asil fikri, yapay zeka modelini tek basina bir tahmin demosu olarak birakmamak; onu kamera, konum, harita ve raporlama akisi olan gercek bir mobil uygulamaya baglamaktir. Bu sayede modelin ciktisi kullanicinin sahadan topladigi veriyle birlesir ve atik noktalarinin dijital olarak izlenmesine yonelik uygulanabilir bir prototip ortaya cikar.
