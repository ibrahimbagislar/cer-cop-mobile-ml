from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from tensorflow import keras
from PIL import Image
import numpy as np
import tensorflow as tf
import json
import io
import shutil
import uuid
from pathlib import Path
from datetime import datetime, timezone
from threading import Lock


# =========================================================
# APP AYARLARI
# =========================================================

app = FastAPI(title="Garbage Classifier & Marker API")

BASE_DIR = Path(__file__).resolve().parent

MODEL_PATH = BASE_DIR / "models" / "garbage_classifier_inference.keras"
LABELS_PATH = BASE_DIR / "models" / "labels.json"

DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = BASE_DIR / "uploads"
MARKERS_FILE = DATA_DIR / "markers.json"

DATA_DIR.mkdir(exist_ok=True)
UPLOADS_DIR.mkdir(exist_ok=True)

if not MARKERS_FILE.exists():
    MARKERS_FILE.write_text("[]", encoding="utf-8")

json_lock = Lock()

model = None
CLASS_NAMES = []
IMG_WIDTH = None
IMG_HEIGHT = None


# =========================================================
# CORS
# Mobil uygulama ve .NET API rahat bağlansın diye açık bıraktık.
# Production'da istersen sadece kendi IP/domainlerini yazarsın.
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# uploads klasöründeki görselleri dışarıdan açılabilir yapar
# Örnek: http://localhost:8000/uploads/abc.jpg
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


# =========================================================
# YARDIMCI FONKSİYONLAR
# =========================================================

def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def load_labels(labels_path: Path):
    with open(labels_path, "r", encoding="utf-8") as f:
        labels_data = json.load(f)

    if isinstance(labels_data, list):
        return labels_data

    if isinstance(labels_data, dict):
        # {"0": "cam_geri_donusum", "1": "cop_konteyniri", "2": "cop_kutusu"}
        if all(str(k).isdigit() for k in labels_data.keys()):
            return [labels_data[str(i)] for i in range(len(labels_data))]

        # {"cam_geri_donusum": 0, "cop_konteyniri": 1, "cop_kutusu": 2}
        if all(isinstance(v, int) for v in labels_data.values()):
            class_names = [None] * len(labels_data)

            for class_name, idx in labels_data.items():
                class_names[idx] = class_name

            return class_names

    raise ValueError("labels.json formatı anlaşılamadı.")


def read_markers():
    with json_lock:
        if not MARKERS_FILE.exists():
            return []

        content = MARKERS_FILE.read_text(encoding="utf-8").strip()

        if not content:
            return []

        return json.loads(content)


def write_markers(markers):
    with json_lock:
        MARKERS_FILE.write_text(
            json.dumps(markers, ensure_ascii=False, indent=4),
            encoding="utf-8"
        )


def append_marker(marker):
    with json_lock:
        if MARKERS_FILE.exists():
            content = MARKERS_FILE.read_text(encoding="utf-8").strip()
            markers = json.loads(content) if content else []
        else:
            markers = []

        markers.append(marker)

        MARKERS_FILE.write_text(
            json.dumps(markers, ensure_ascii=False, indent=4),
            encoding="utf-8"
        )


def validate_lat_lng(latitude: float, longitude: float):
    if latitude < -90 or latitude > 90:
        raise HTTPException(status_code=400, detail="latitude -90 ile 90 arasında olmalı.")

    if longitude < -180 or longitude > 180:
        raise HTTPException(status_code=400, detail="longitude -180 ile 180 arasında olmalı.")


def save_upload_file(file: UploadFile, marker_id: str):
    original_name = file.filename or "image.jpg"
    suffix = Path(original_name).suffix.lower()

    if suffix not in [".jpg", ".jpeg", ".png", ".webp", ".bmp"]:
        suffix = ".jpg"

    saved_filename = f"{marker_id}{suffix}"
    saved_path = UPLOADS_DIR / saved_filename

    file.file.seek(0)

    with open(saved_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return saved_filename, saved_path


def predict_from_image_bytes(image_bytes: bytes):
    global model, CLASS_NAMES, IMG_WIDTH, IMG_HEIGHT

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_resized = img.resize((IMG_WIDTH, IMG_HEIGHT))

    img_array = np.array(img_resized).astype("float32")

    # ÖNEMLİ:
    # /255 YOK.
    # Çünkü modelin içinde Rescaling katmanı var.
    img_batch = np.expand_dims(img_array, axis=0)

    preds = model.predict(img_batch, verbose=0)[0]

    if preds.max() > 1 or abs(preds.sum() - 1.0) > 0.05:
        probs = tf.nn.softmax(preds).numpy()
    else:
        probs = preds

    pred_idx = int(np.argmax(probs))
    confidence = float(probs[pred_idx])
    class_name = CLASS_NAMES[pred_idx]

    return {
        "class_id": pred_idx,
        "class_name": class_name,
        "confidence": confidence,
        "all_probs": {
            CLASS_NAMES[i]: float(probs[i])
            for i in range(len(CLASS_NAMES))
        }
    }


# =========================================================
# STARTUP
# =========================================================

@app.on_event("startup")
def startup_event():
    global model, CLASS_NAMES, IMG_WIDTH, IMG_HEIGHT

    if not MODEL_PATH.exists():
        raise FileNotFoundError(f"Model dosyası bulunamadı: {MODEL_PATH}")

    if not LABELS_PATH.exists():
        raise FileNotFoundError(f"Labels dosyası bulunamadı: {LABELS_PATH}")

    model = keras.models.load_model(MODEL_PATH)
    CLASS_NAMES = load_labels(LABELS_PATH)

    input_shape = model.input_shape

    if isinstance(input_shape, list):
        input_shape = input_shape[0]

    IMG_HEIGHT = input_shape[1]
    IMG_WIDTH = input_shape[2]

    print("Model yüklendi:", MODEL_PATH)
    print("Sınıflar:", CLASS_NAMES)
    print("Input size:", IMG_WIDTH, IMG_HEIGHT)
    print("Markers file:", MARKERS_FILE)
    print("Uploads dir:", UPLOADS_DIR)


# =========================================================
# BASIC ENDPOINTS
# =========================================================

@app.get("/")
def home():
    return {
        "message": "Garbage Classifier & Marker API çalışıyor.",
        "classes": CLASS_NAMES,
        "input_size": {
            "width": IMG_WIDTH,
            "height": IMG_HEIGHT
        },
        "endpoints": {
            "predict_only": "POST /predict",
            "create_marker": "POST /reports",
            "get_markers": "GET /markers",
            "get_marker_by_id": "GET /markers/{marker_id}",
            "delete_marker": "DELETE /markers/{marker_id}",
            "health": "GET /health",
            "docs": "GET /docs"
        }
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "model_loaded": model is not None,
        "class_count": len(CLASS_NAMES),
        "marker_count": len(read_markers())
    }


# =========================================================
# SADECE TAHMİN ENDPOINTİ
# Fotoğraf gönderir, sadece kategori döner.
# DB/JSON kaydı yapmaz.
# =========================================================

@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    if model is None:
        raise HTTPException(status_code=500, detail="Model yüklenmedi.")

    if file.content_type is None or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Lütfen bir görsel dosyası gönderin.")

    try:
        image_bytes = await file.read()
        prediction = predict_from_image_bytes(image_bytes)

        return {
            "success": True,
            "prediction": prediction
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# =========================================================
# REPORT / MARKER OLUŞTURMA ENDPOINTİ
# Mobil uygulama bunu kullanacak.
#
# Form-data:
# file       = fotoğraf
# latitude   = kullanıcının anlık enlemi
# longitude  = kullanıcının anlık boylamı
# user_id    = opsiyonel
# note       = opsiyonel
#
# Çalışma:
# 1. Fotoğrafı alır.
# 2. Modelle kategori tahmini yapar.
# 3. Fotoğrafı uploads klasörüne kaydeder.
# 4. Marker bilgisini data/markers.json içine yazar.
# 5. Oluşan markerı JSON olarak döner.
# =========================================================

@app.post("/reports")
async def create_report(
    file: UploadFile = File(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    user_id: str | None = Form(None),
    note: str | None = Form(None)
):
    if model is None:
        raise HTTPException(status_code=500, detail="Model yüklenmedi.")

    if file.content_type is None or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Lütfen bir görsel dosyası gönderin.")

    validate_lat_lng(latitude, longitude)

    try:
        marker_id = str(uuid.uuid4())

        image_bytes = await file.read()

        prediction = predict_from_image_bytes(image_bytes)

        # Dosyayı kaydetmek için UploadFile pointer'ını başa alıyoruz
        file.file.seek(0)
        saved_filename, saved_path = save_upload_file(file, marker_id)

        image_url = f"/uploads/{saved_filename}"

        marker = {
            "id": marker_id,
            "latitude": latitude,
            "longitude": longitude,
            "category_id": prediction["class_id"],
            "category_name": prediction["class_name"],
            "confidence": prediction["confidence"],
            "all_probs": prediction["all_probs"],
            "image_url": image_url,
            "image_filename": saved_filename,
            "user_id": user_id,
            "note": note,
            "status": "approved",
            "created_at": utc_now_iso()
        }

        append_marker(marker)

        return {
            "success": True,
            "message": "Marker oluşturuldu.",
            "marker": marker
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# =========================================================
# MARKERLARI GETİRME
# Mobil uygulama açılınca bunu çağırır.
#
# GET /markers
# GET /markers?category_name=cop_konteyniri
# GET /markers?status=approved
# =========================================================

@app.get("/markers")
def get_markers(
    category_name: str | None = None,
    status: str | None = None
):
    markers = read_markers()

    if category_name:
        markers = [
            m for m in markers
            if m.get("category_name") == category_name
        ]

    if status:
        markers = [
            m for m in markers
            if m.get("status") == status
        ]

    return {
        "success": True,
        "count": len(markers),
        "markers": markers
    }


# =========================================================
# TEK MARKER GETİRME
# =========================================================

@app.get("/markers/{marker_id}")
def get_marker_by_id(marker_id: str):
    markers = read_markers()

    for marker in markers:
        if marker.get("id") == marker_id:
            return {
                "success": True,
                "marker": marker
            }

    raise HTTPException(status_code=404, detail="Marker bulunamadı.")


# =========================================================
# MARKER SİLME
# Basit admin/test için.
# İstersen mobilde kullanmazsın.
# =========================================================

@app.delete("/markers/{marker_id}")
def delete_marker(marker_id: str):
    markers = read_markers()

    marker_to_delete = None
    new_markers = []

    for marker in markers:
        if marker.get("id") == marker_id:
            marker_to_delete = marker
        else:
            new_markers.append(marker)

    if marker_to_delete is None:
        raise HTTPException(status_code=404, detail="Marker bulunamadı.")

    write_markers(new_markers)

    image_filename = marker_to_delete.get("image_filename")

    if image_filename:
        image_path = UPLOADS_DIR / image_filename

        if image_path.exists():
            image_path.unlink()

    return {
        "success": True,
        "message": "Marker silindi.",
        "deleted_marker_id": marker_id
    }


# =========================================================
# MARKER STATUS GÜNCELLEME
# Sonra admin panel yaparsan işine yarar.
#
# status:
# approved
# pending
# rejected
# =========================================================

@app.patch("/markers/{marker_id}/status")
def update_marker_status(
    marker_id: str,
    status: str = Form(...)
):
    allowed_statuses = ["approved", "pending", "rejected"]

    if status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail=f"status şunlardan biri olmalı: {allowed_statuses}"
        )

    markers = read_markers()
    updated_marker = None

    for marker in markers:
        if marker.get("id") == marker_id:
            marker["status"] = status
            marker["updated_at"] = utc_now_iso()
            updated_marker = marker
            break

    if updated_marker is None:
        raise HTTPException(status_code=404, detail="Marker bulunamadı.")

    write_markers(markers)

    return {
        "success": True,
        "message": "Marker status güncellendi.",
        "marker": updated_marker
    }


# =========================================================
# TÜM MARKERLARI TEMİZLEME
# DİKKAT: Test için koydum.
# Gerçek projede kapatabilirsin.
# =========================================================

@app.delete("/markers")
def delete_all_markers():
    markers = read_markers()

    for marker in markers:
        image_filename = marker.get("image_filename")

        if image_filename:
            image_path = UPLOADS_DIR / image_filename

            if image_path.exists():
                image_path.unlink()

    write_markers([])

    return {
        "success": True,
        "message": "Tüm markerlar silindi.",
        "deleted_count": len(markers)
    }
