# ÇER-ÇÖP FastAPI Servisi

Bu klasör, mobil uygulamanın fotoğraf gönderdiği yapay zeka tahmin servisidir. Servis gelen görseli TensorFlow/Keras modeliyle analiz eder, atık noktası sınıfını tahmin eder ve istenirse bu sonucu konum bilgisiyle birlikte marker olarak kaydeder.

## İçerik

- `app.py`: FastAPI uygulaması ve endpoint'ler
- `requirements.txt`: Python bağımlılıkları
- `models/garbage_classifier_inference.keras`: Eğitilmiş inference modeli
- `models/labels.json`: Model sınıf sırası
- `data/`: Marker kayıtlarının tutulacağı klasör
- `uploads/`: Mobil uygulamadan gelen fotoğrafların kaydedileceği klasör

`data` ve `uploads` klasörlerinde yalnızca `.gitkeep` dosyası tutulur. Gerçek marker kayıtları ve yüklenen fotoğraflar çalışma sırasında oluşur, repoya eklenmez.

## Kurulum

```bash
cd api/garbage-ai-api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8000
```

Servis çalıştıktan sonra dokümantasyon ekranı:

```text
http://localhost:8000/docs
```

## Endpoint'ler

- `GET /`: Servis bilgisi, sınıflar ve kullanılabilir endpoint listesi
- `GET /health`: Modelin yüklenip yüklenmediğini ve marker sayısını kontrol eder
- `POST /predict`: Sadece fotoğraf alır ve sınıf tahmini döndürür
- `POST /reports`: Fotoğraf, enlem, boylam ve not alır; tahmin yapıp marker oluşturur
- `GET /markers`: Kayıtlı markerları getirir
- `GET /markers?status=approved`: Mobil uygulamanın kullandığı onaylı marker listesi
- `GET /markers/{marker_id}`: Tek marker detayını getirir
- `DELETE /markers/{marker_id}`: Seçili markerı ve fotoğrafını siler
- `PATCH /markers/{marker_id}/status`: Marker durumunu `approved`, `pending` veya `rejected` yapar
- `DELETE /markers`: Test sırasında tüm markerları temizler

## Model Sınıfları

Model üç sınıf için tahmin üretir:

- `cam_geri_donusum`
- `cop_konteyniri`
- `cop_kutusu`

Model dosyası eğitim notebook'unda kaydedilen inference sürümüdür. Bu modelin içinde giriş ön işleme katmanı bulunduğu için API tarafında görseli ayrıca `/255` ile ölçeklendirmiyoruz; `app.py` içinde bu özellikle korunmuştur.

## Mobil Uygulama ile Bağlantı

Mobil uygulamadaki `API_BASE_URL` değeri bu servisi göstermelidir. Android emülatörde servis bilgisayarda çalışıyorsa genellikle şu adres kullanılır:

```ts
const API_BASE_URL = 'http://10.0.2.2:8000';
```

Fiziksel telefonda test ederken aynı ağdaki bilgisayar IP adresi veya yayın sunucusu adresi yazılmalıdır.

## Not

CORS ayarı geliştirme ve pilot test için açık bırakılmıştır. Gerçek yayında `allow_origins=["*"]` yerine yalnızca kullanılacak domain veya uygulama kaynakları tanımlanmalıdır.
