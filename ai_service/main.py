
from fastapi import FastAPI, UploadFile, File, HTTPException
from ultralytics import YOLO
from transformers import AutoImageProcessor, AutoModelForImageClassification
from PIL import Image, UnidentifiedImageError
from pathlib import Path
import io
import torch

app = FastAPI(title="PathCare AI Service")

# Existing road damage detection model
MODEL_PATH = Path(__file__).parent / "models" / "best.pt"

if not MODEL_PATH.exists():
    raise FileNotFoundError(f"Model not found: {MODEL_PATH}")

model = YOLO(str(MODEL_PATH))

# New pretrained image suitability model
SUITABILITY_MODEL_NAME = "prithivMLmods/open-scene-detection"

image_processor = AutoImageProcessor.from_pretrained(
    SUITABILITY_MODEL_NAME
)

suitability_model = AutoModelForImageClassification.from_pretrained(
    SUITABILITY_MODEL_NAME
)

suitability_model.eval()

# Initial screening threshold; validate against your own test images.
ROAD_CONFIDENCE_THRESHOLD = 0.70
REJECT_CONFIDENCE_THRESHOLD = 0.70


def check_road_suitability(image):
    inputs = image_processor(images=image, return_tensors="pt")

    with torch.no_grad():
        outputs = suitability_model(**inputs)
        probabilities = torch.softmax(outputs.logits, dim=1)[0]

    class_id = int(torch.argmax(probabilities).item())
    confidence = float(probabilities[class_id])

    label = suitability_model.config.id2label.get(
        class_id,
        str(class_id)
    ).lower()

    result = {
        "label": label,
        "confidence": round(confidence, 4)
    }

    if label == "street" and confidence >= ROAD_CONFIDENCE_THRESHOLD:
        return "suitable", result

    if label != "street" and confidence >= REJECT_CONFIDENCE_THRESHOLD:
        return "unsuitable", result

    return "uncertain", result


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "PathCare AI",
        "model_loaded": True,
        "suitability_model_loaded": True
    }


@app.post("/predict")
async def predict(file: UploadFile = File(...)):

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Please upload an image."
        )

    contents = await file.read()

    try:
        image = Image.open(io.BytesIO(contents)).convert("RGB")

    except (UnidentifiedImageError, OSError):
        raise HTTPException(
            status_code=400,
            detail="Invalid image file."
        )

    # STEP 1: Check whether the image is suitable
    try:
        suitability_status, suitability_result = (
            check_road_suitability(image)
        )

    except Exception as error:
        print(f"Suitability check failed: {error}")

        return {
            "status": "review_required",
            "message": "Unable to verify whether this image shows a road.",
            "image_suitability": None,
            "detections": [],
            "detection_count": 0,
            "human_review_required": True
        }

    # STEP 2: Reject unrelated images
    if suitability_status == "unsuitable":
        return {
            "status": "unsuitable_image",
            "message": "This image does not appear suitable for road analysis. Please upload a clear road image.",
            "image_suitability": suitability_result,
            "detections": [],
            "detection_count": 0,
            "human_review_required": False
        }

    # STEP 3: Uncertain image - request manual review
    if suitability_status == "uncertain":
        return {
            "status": "review_required",
            "message": "Unable to confidently verify this as a road image. Please upload another image or request manual review.",
            "image_suitability": suitability_result,
            "detections": [],
            "detection_count": 0,
            "human_review_required": True
        }

    # STEP 4: Run existing YOLO model only on suitable images
    results = model.predict(
        image,
        device="cpu",
        verbose=False
    )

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

    has_damage = len(detections) > 0

    return {
        "status": (
            "damage_detected"
            if has_damage
            else "no_damage_detected"
        ),
        "message": (
            "Possible road damage detected. Officer review is required."
            if has_damage
            else "No supported road damage detected. The image appears to show a road, but this does not guarantee that it is damage-free."
        ),
        "image_suitability": suitability_result,
        "detections": detections,
        "detection_count": len(detections),
        "human_review_required": True
    }
