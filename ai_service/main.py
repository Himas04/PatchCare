
from fastapi import FastAPI, UploadFile, File, HTTPException  # type: ignore
from ultralytics import YOLO
from PIL import Image, UnidentifiedImageError
from pathlib import Path
import io

app = FastAPI(title="PathCare AI Service")

MODEL_PATH = Path(__file__).parent / "models" / "best.pt"

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

model = YOLO(str(MODEL_PATH))


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "PathCare AI",
        "model_loaded": True
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload an image.")

    contents = await file.read()

    try:
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="Invalid image file.")

    results = model.predict(image, device="cpu", verbose=False)

    detections = []

    for result in results:
        for box in result.boxes:
            class_id = int(box.cls[0])
            confidence = float(box.conf[0])

            detections.append({
                "class_id": class_id,
                "class_name": model.names[class_id],
                "confidence": round(confidence, 4),
                "bbox": [
                    round(float(value), 2)
                    for value in box.xyxy[0].tolist()
                ]
            })

    return {
        "detections": detections,
        "detection_count": len(detections),
        "human_review_required": True
    }
