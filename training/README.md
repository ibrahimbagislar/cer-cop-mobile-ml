# Model Egitim Kodu

Bu klasorde CER-COP projesinde kullanilan siniflandirma modelinin egitim akisi bulunur.

`MakineOgrenmesiModelEgitimi_CodeOnly.ipynb` dosyasi ciktilari temizlenmis bir notebook'tur. Ham veri seti ve egitilmis model dosyalari repoya eklenmedigi icin notebook'u calistirmadan once veri yolu ayarlari kendi bilgisayariniza veya Google Drive yapiniza gore guncellenmelidir.

Notebook'un kapsadigi ana bolumler:

- Sinif klasorlerini okuma ve etiketleri standartlastirma
- Gorsel formatlarini RGB JPEG'e donusturme
- Tekrar eden gorselleri hash ile eleme
- Train/validation/test ayrimi
- TensorFlow veri pipeline kurulumu
- MobileNetV3Large ile transfer learning
- Test metrikleri ve confusion matrix
- API tarafinda kullanilacak inference modelini kaydetme

Veri seti yaklasik olarak her siniftan 1500 gorsel olacak sekilde hazirlanmistir. Siniflar `cam_geri_donusum`, `cop_konteyniri` ve `cop_kutusu` olarak kullanilmistir.
