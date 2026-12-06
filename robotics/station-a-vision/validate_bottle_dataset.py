"""Validate the exported Station A YOLO detection dataset before training."""

import argparse
import json
import math
import re
from collections import Counter
from pathlib import Path

from PIL import Image
from yaml import YAMLError, safe_load


BOTTLE_NAMES = {"singha", "crystal"}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}
SESSION_NAME = re.compile(r"^(.+)_\d+$")


def class_names(config):
    names = config.get("names")
    if isinstance(names, list):
        names = dict(enumerate(names))
    if (not isinstance(names, dict) or set(names) != {0, 1}
            or any(type(class_id) is not int for class_id in names)
            or any(not isinstance(name, str) for name in names.values())
            or set(names.values()) != BOTTLE_NAMES):
        raise ValueError("names must map IDs 0 and 1 to singha and crystal")
    return names


def read_boxes(label, names, errors):
    classes = []
    for line_number, line in enumerate(label.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            class_id, x, y, width, height = line.split()
            class_id = int(class_id)
            x, y, width, height = map(float, (x, y, width, height))
            if class_id not in names:
                raise ValueError("unknown class ID")
            if not all(math.isfinite(value) and 0 <= value <= 1 for value in (x, y, width, height)):
                raise ValueError("coordinates must be finite and normalized to 0–1")
            if (min(width, height) <= 0 or x - width / 2 < -1e-6 or y - height / 2 < -1e-6
                    or x + width / 2 > 1 + 1e-6 or y + height / 2 > 1 + 1e-6):
                raise ValueError("box must have positive area and fit inside the image")
        except ValueError as error:
            errors.append(f"{label}:{line_number}: {error}")
            continue
        classes.append(names[class_id])
    return classes


def inspect_split(images, names, sessions, split, errors, warnings):
    if not images.is_dir():
        raise ValueError(f"{split} must point to an image directory: {images}")
    if "images" not in images.parts:
        raise ValueError(f"{split} must be under an images directory: {images}")
    parts = list(images.parts)
    image_dir_index = len(parts) - 1 - parts[::-1].index("images")
    parts[image_dir_index] = "labels"
    labels = Path(*parts)
    counts = Counter(dict.fromkeys(sorted(BOTTLE_NAMES), 0))
    expected_labels = set()
    missing_labels = []
    unnamed_sessions = []
    image_count = 0
    for image in sorted(images.rglob("*")):
        if not image.is_file() or image.suffix.lower() not in IMAGE_SUFFIXES:
            continue
        image_count += 1
        try:
            with Image.open(image) as opened_image:
                opened_image.load()
        except OSError as error:
            errors.append(f"{image}: unreadable image ({error})")
        session = SESSION_NAME.fullmatch(image.stem)
        if session:
            sessions.setdefault(session[1].casefold(), set()).add(split)
        else:
            unnamed_sessions.append(image.relative_to(images).as_posix())
        label = labels / image.relative_to(images).with_suffix(".txt")
        if label in expected_labels:
            errors.append(f"{image}: more than one image maps to the same label {label}")
            continue
        expected_labels.add(label)
        if label.is_file():
            counts.update(read_boxes(label, names, errors))
        else:
            missing_labels.append(image.relative_to(images).as_posix())
    for label in sorted(labels.rglob("*.txt")):
        if label.is_file() and label not in expected_labels:
            errors.append(f"{label}: label has no corresponding image")
    if not image_count:
        errors.append(f"{split}: no supported images found")
    if missing_labels:
        warnings.append(f"{split}: confirm {len(missing_labels)} image(s) without labels are background images")
    if unnamed_sessions:
        warnings.append(f"{split}: capture round could not be checked for {len(unnamed_sessions)} image(s)")
    for name, count in counts.items():
        if not count:
            warnings.append(f"{split}: no {name} boxes")
    return {"images": image_count, "boxes": dict(counts), "images_without_labels": missing_labels,
            "images_without_capture_round": unnamed_sessions}


def validate(config_path):
    config = safe_load(config_path.read_text(encoding="utf-8-sig"))
    if not isinstance(config, dict):
        raise ValueError("Expected a YAML mapping in data.yaml")
    names = class_names(config)
    root = config_path.resolve().parent / (config.get("path") or ".")
    errors, warnings = [], []
    sessions, splits, directories = {}, {}, {}
    for split in ("train", "val", "test"):
        location = config.get(split)
        if split == "test" and not location:
            continue
        if not isinstance(location, str) or not location.strip():
            raise ValueError(f"{split} must specify a directory in data.yaml")
        directory = (root / location).resolve()
        for other_split, other_directory in directories.items():
            if directory.is_relative_to(other_directory) or other_directory.is_relative_to(directory):
                errors.append(f"{split} and {other_split} image directories overlap")
        directories[split] = directory
        splits[split] = inspect_split(directory, names, sessions, split, errors, warnings)
    for session, used_splits in sorted(sessions.items()):
        if len(used_splits) > 1:
            errors.append(f"Capture round {session} appears in {', '.join(sorted(used_splits))}")
    status = "INVALID" if errors else "REVIEW" if warnings else "OK"
    return {"status": status, "names": names, "splits": splits, "errors": errors, "warnings": warnings}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path, help="Path to the exported data.yaml")
    args = parser.parse_args()
    try:
        result = validate(args.data)
    except (OSError, TypeError, ValueError, YAMLError) as error:
        print(json.dumps({"status": "ERROR", "reason": str(error)}))
        return 2
    print(json.dumps(result, indent=2))
    return int(result["status"] == "INVALID")


if __name__ == "__main__":
    raise SystemExit(main())
