"""Detect a foreground object in a fixed box ROI using an empty reference frame."""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np

from packing_qc import capture_rgb, save_image


def read_image(path):
    image = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"Could not read image: {path}")
    return image


def detect(baseline, image, roi, difference_threshold, min_area_fraction):
    if baseline.shape != image.shape:
        raise ValueError("Empty and test images must have the same dimensions")
    x, y, width, height = roi
    if (min(x, y) < 0 or min(width, height) <= 0
            or x + width > image.shape[1] or y + height > image.shape[0]):
        raise ValueError("ROI must fit inside both images")

    reference = baseline[y:y + height, x:x + width]
    current = image[y:y + height, x:x + width]
    difference = cv2.absdiff(cv2.GaussianBlur(reference, (5, 5), 0),
                             cv2.GaussianBlur(current, (5, 5), 0))
    mask = (difference.max(axis=2) >= difference_threshold).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), dtype=np.uint8))
    _, _, regions, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    foreground = regions[1:]
    roi_area = width * height
    found = foreground[foreground[:, cv2.CC_STAT_AREA] >= roi_area * min_area_fraction]
    boxes = [[int(x + left), int(y + top), int(w), int(h)] for left, top, w, h, _ in found]
    result = {
        "status": "PRESENT" if boxes else "EMPTY",
        "roi": list(roi),
        "changed_fraction": round(float(mask.mean()), 4),
        "regions_xywh": boxes,
    }
    annotated = image.copy()
    cv2.rectangle(annotated, (x, y), (x + width - 1, y + height - 1), (255, 255, 255), 1)
    for left, top, w, h in boxes:
        cv2.rectangle(annotated, (left, top), (left + w - 1, top + h - 1), (0, 210, 0), 2)
    return result, annotated


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--image", type=Path)
    source.add_argument("--camera", action="store_true")
    parser.add_argument("--serial", help="RealSense hardware serial")
    parser.add_argument("--roi", nargs=4, type=int, metavar=("X", "Y", "W", "H"), required=True)
    parser.add_argument("--difference-threshold", type=int, default=25)
    parser.add_argument("--min-area-fraction", type=float, default=0.02)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.serial and not args.camera:
        parser.error("--serial requires --camera")
    if not 1 <= args.difference_threshold <= 255 or not 0 < args.min_area_fraction <= 1:
        parser.error("difference threshold must be 1-255 and minimum area fraction must be in (0, 1]")
    try:
        inputs = [path.resolve() for path in (args.baseline, args.image) if path]
        if args.output and args.output.resolve() in inputs:
            raise ValueError("Output must not overwrite the source images")
        baseline = read_image(args.baseline)
        image = capture_rgb(args.serial) if args.camera else read_image(args.image)
        result, annotated = detect(baseline, image, args.roi,
                                   args.difference_threshold, args.min_area_fraction)
        if args.output:
            save_image(args.output, annotated)
        print(json.dumps(result))
        return 0
    except (OSError, ValueError, RuntimeError, ImportError, cv2.error) as error:
        print(json.dumps({"status": "ERROR", "reason": str(error)}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
