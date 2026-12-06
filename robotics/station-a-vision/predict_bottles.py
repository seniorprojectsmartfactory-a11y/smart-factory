"""Run Station A bottle detection with local Ultralytics weights and one image."""

import argparse
import json
import os
import sys
from contextlib import redirect_stdout
from pathlib import Path
from pickle import UnpicklingError

from PIL import Image, ImageOps

from validate_bottle_dataset import BOTTLE_NAMES


def predict(image_path, model_path, confidence, device, output):
    with Image.open(image_path) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
    if not model_path.is_file() or model_path.suffix.lower() != ".pt":
        raise ValueError("Provide an existing local Ultralytics .pt detection model")
    if output.exists() and (os.path.samefile(image_path, output) or os.path.samefile(model_path, output)):
        raise ValueError("Output must not overwrite the source image or model")

    # Keep stdout available for the JSON response even if the runtime logs setup messages.
    with redirect_stdout(sys.stderr):
        from ultralytics import YOLO

        model = YOLO(str(model_path))
        names = model.names
        if model.task != "detect" or set(names) != {0, 1} or set(names.values()) != BOTTLE_NAMES:
            raise ValueError("Expected a detection model with exactly the singha and crystal classes")
        result, = model.predict(image, conf=confidence, device=device, verbose=False, save=False)
        boxes = result.boxes.cpu()
        detections = [
            {"class_id": int(class_id), "class_name": names[int(class_id)],
             "confidence": round(score, 6), "box_xyxy": [round(value, 3) for value in bounds]}
            for class_id, score, bounds in zip(boxes.cls.tolist(), boxes.conf.tolist(), boxes.xyxy.tolist(), strict=True)
        ]
        annotated = Image.fromarray(result.plot()[:, :, ::-1])
        annotated.save(output)
    return {"status": "OK", "image": str(image_path), "output": str(output),
            "image_size_wh": list(image.size), "detections": detections}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--confidence", type=float, default=0.25)
    parser.add_argument("--device", default="cpu")
    args = parser.parse_args()
    try:
        if not 0 < args.confidence <= 1:
            raise ValueError("confidence must be greater than 0 and at most 1")
        result = predict(args.image, args.model, args.confidence, args.device, args.output)
    except (OSError, EOFError, ImportError, KeyError, RuntimeError, TypeError, UnpicklingError, ValueError) as error:
        print(json.dumps({"status": "ERROR", "reason": str(error)}))
        return 2
    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
