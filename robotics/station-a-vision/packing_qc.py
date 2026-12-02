"""Inspect Station A RGB images for the selected packing recipe."""

import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np


RECIPES = {"A": {"block": 3, "ring": 0}, "B": {"block": 2, "ring": 1}}
COLORS = {"block": "orange block", "ring": "blue ring"}


def capture_rgb(serial):
    import pyrealsense2 as rs

    if not serial:
        devices = rs.context().query_devices()
        if len(devices) != 1:
            raise RuntimeError(f"Found {len(devices)} RealSense devices. Connect one or use --serial.")
    camera = rs.pipeline()
    settings = rs.config()
    if serial:
        settings.enable_device(serial)
    settings.enable_stream(rs.stream.color, 640, 480, rs.format.bgr8, 30)
    camera.start(settings)
    try:
        for _ in range(15):
            frames = camera.wait_for_frames(2000)
        color_frame = frames.get_color_frame()
        if not color_frame:
            raise RuntimeError("No RGB frame received")
        return np.asanyarray(color_frame.get_data()).copy()
    finally:
        camera.stop()


def parse_thresholds(config):
    thresholds = {}
    hsv_limit = [179, 255, 255]
    for kind in COLORS:
        ranges = config[kind]
        lower = np.asarray(ranges["hsv_min"], dtype=float)
        upper = np.asarray(ranges["hsv_max"], dtype=float)
        minimum, maximum = map(float, ranges["area_px"])
        if (lower.shape != (3,) or upper.shape != (3,)
                or not np.all(np.isfinite([lower, upper]))
                or np.any(lower != np.floor(lower)) or np.any(upper != np.floor(upper))
                or np.any(lower < 0) or np.any(upper > hsv_limit) or np.any(lower > upper)
                or not np.isfinite(maximum) or not 0 < minimum <= maximum):
            raise ValueError(f"Invalid threshold for {kind}")
        thresholds[kind] = lower.astype(np.uint8), upper.astype(np.uint8), minimum, maximum
    block_low, block_high, *_ = thresholds["block"]
    ring_low, ring_high, *_ = thresholds["ring"]
    if np.all(np.maximum(block_low, ring_low) <= np.minimum(block_high, ring_high)):
        raise ValueError("Block and ring HSV ranges overlap")
    return thresholds


def resembles_single_piece(kind, contours, hierarchy, index, area):
    _, (width, height), _ = cv2.minAreaRect(contours[index])
    if min(width, height) <= 0 or min(width, height) / max(width, height) < 0.70:
        return False
    if kind == "block":
        return area / (width * height) >= 0.85

    perimeter = cv2.arcLength(contours[index], True)
    if perimeter <= 0 or 4 * np.pi * area / perimeter**2 < 0.82:
        return False

    # A ring should have one substantial hole. Ignore tiny holes from image noise.
    holes = []
    child = hierarchy[index][2]
    while child >= 0:
        fraction = cv2.contourArea(contours[child]) / area
        if fraction >= 0.12:
            holes.append(fraction)
        child = hierarchy[child][0]
    return len(holes) == 1 and holes[0] <= 0.75


def inspect(image, recipe, roi, config):
    x, y, width, height = roi
    if (min(x, y) < 0 or min(width, height) <= 0
            or x + width > image.shape[1] or y + height > image.shape[0]):
        raise ValueError("ROI must fit inside the input image")
    thresholds = parse_thresholds(config)
    hsv = cv2.cvtColor(image[y:y + height, x:x + width], cv2.COLOR_BGR2HSV)
    annotated = image.copy()
    counts = dict.fromkeys(COLORS, 0)
    ambiguous = []
    for kind, label in COLORS.items():
        lower, upper, minimum, maximum = thresholds[kind]
        mask = cv2.inRange(hsv, lower, upper)
        contours, tree = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
        if tree is None:
            continue
        hierarchy = tree[0]
        for index, contour in enumerate(contours):
            if hierarchy[index][3] >= 0:
                continue
            area = cv2.contourArea(contour)
            left, top, w, h = cv2.boundingRect(contour)
            touches_edge = left == 0 or top == 0 or left + w >= width or top + h >= height
            reason = None
            if touches_edge and max(w, h) >= 5:
                reason = "roi_edge"
            elif area < minimum:
                continue
            elif area > maximum:
                reason = "area"
            elif not resembles_single_piece(kind, contours, hierarchy, index, area):
                reason = "shape"
            if reason:
                ambiguous.append({"type": kind, "reason": reason, "area_px": round(area, 1)})
            else:
                counts[kind] += 1
            origin = (x + left, y + top)
            color = (0, 0, 255) if reason else (0, 210, 0)
            cv2.rectangle(annotated, origin, (origin[0] + w - 1, origin[1] + h - 1), color, 2)
            cv2.putText(annotated, label, (origin[0], max(14, origin[1] - 4)),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)
    cv2.rectangle(annotated, (x, y), (x + width - 1, y + height - 1), (255, 255, 255), 1)
    expected = RECIPES[recipe]
    status = "HOLD" if ambiguous else "PASS" if counts == expected else "FAIL"
    return {"status": status, "recipe": recipe, "expected": expected,
            "counts": counts, "roi": list(roi), "ambiguous": ambiguous}, annotated


def save_image(path, image):
    ok, encoded = cv2.imencode(path.suffix, image)
    if not ok:
        raise OSError(f"Could not encode image: {path}")
    encoded.tofile(str(path))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--image", type=Path)
    source.add_argument("--camera", action="store_true")
    parser.add_argument("--serial", help="RealSense hardware serial for camera capture")
    parser.add_argument("--capture-only", type=Path, metavar="IMAGE")
    parser.add_argument("--recipe", choices=RECIPES)
    parser.add_argument("--roi", type=int, nargs=4, metavar=("X", "Y", "W", "H"))
    parser.add_argument("--config", type=Path, default=Path(__file__).with_name("inspection.example.json"))
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if not args.camera and (args.serial or args.capture_only):
        parser.error("--serial and --capture-only require --camera")
    if args.capture_only and any((args.recipe, args.roi, args.output)):
        parser.error("--capture-only cannot be combined with --recipe, --roi or --output")
    if not args.capture_only and (not args.recipe or not args.roi):
        parser.error("inspection requires --recipe and --roi")
    try:
        if args.image and args.output and args.image.resolve() == args.output.resolve():
            raise ValueError("Output must not overwrite the source image")
        image = (capture_rgb(args.serial) if args.camera
                 else cv2.imdecode(np.fromfile(args.image, dtype=np.uint8), cv2.IMREAD_COLOR))
        if image is None:
            raise ValueError(f"Could not read image: {args.image}")
        if args.capture_only:
            save_image(args.capture_only, image)
            print(json.dumps({"status": "CAPTURED", "image": str(args.capture_only),
                              "width": image.shape[1], "height": image.shape[0]}))
            return 0
        config = json.loads(args.config.read_text(encoding="utf-8"))
        result, annotated = inspect(image, args.recipe, args.roi, config)
        if args.output:
            save_image(args.output, annotated)
        print(json.dumps(result))
        return 0 if result["status"] == "PASS" else 1
    except (OSError, ValueError, TypeError, KeyError, RuntimeError, ImportError, cv2.error) as error:
        print(json.dumps({"status": "ERROR", "reason": str(error)}))
        return 2


if __name__ == "__main__":
    sys.exit(main())
