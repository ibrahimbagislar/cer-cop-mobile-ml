# Model Eğitim Kodu

Bu klasörde ÇER-ÇÖP projesinde kullanılan sınıflandırma modelinin eğitim akışı bulunur.

`MakineOgrenmesiModelEgitimi_CodeOnly.ipynb` dosyası çıktıları temizlenmiş bir notebook'tur. Ham veri seti repoya eklenmediği için notebook'u çalıştırmadan önce veri yolu ayarları kendi bilgisayarınıza veya Google Drive yapınıza göre güncellenmelidir. Mobil uygulamanın kullandığı hazır inference modeli ise `api/garbage-ai-api/models` klasöründe yer alır.

Notebook'un kapsadığı ana bölümler:

- Sınıf klasörlerini okuma ve etiketleri standartlaştırma
- Görsel formatlarını RGB JPEG'e dönüştürme
- Tekrar eden görselleri hash ile eleme
- Train/validation/test ayrımı
- TensorFlow veri pipeline kurulumu
- MobileNetV3Large ile transfer learning
- Test metrikleri ve confusion matrix
- API tarafında kullanılacak inference modelini kaydetme

Veri seti yaklaşık olarak her sınıftan 1500 görsel olacak şekilde hazırlanmıştır. Sınıflar `cam_geri_donusum`, `cop_konteyniri` ve `cop_kutusu` olarak kullanılmıştır.
