"""Offline Station A checks. Lengths in mm. No controller or project writes."""
import argparse
import csv
import json
import math
import re
from pathlib import Path

import cv2
import numpy as np


def stereo(folder):
    path = folder / "Scanner_0" / "StereoCamCalibration.yaml"
    data = cv2.FileStorage(str(path), cv2.FILE_STORAGE_READ)
    if not data.isOpened():
        raise ValueError(f"Cannot open {path}")
    try:
        size = tuple(int(data.getNode("Corner" + axis).real()) for axis in ("Width", "Height"))
        pitch = tuple(data.getNode("Square" + axis).real() for axis in ("Width", "Height"))
        if size != (9, 6) or pitch != (20, 20):
            raise ValueError(f"Unexpected board: {size}, {pitch}")
        cameras = [
            tuple(data.getNode(key + i).mat() for key in ("intrinsicMat", "distortionCoeffs", "R", "P"))
            for i in ("1", "2")
        ]
        transform = data.getNode("V2RMat0").mat()
    finally:
        data.release()
    if transform is None or transform.shape != (4, 4) or not np.isfinite(transform).all():
        raise ValueError("Missing or invalid V2RMat0")
    print("V2RMat0:", "identity" if np.allclose(transform, np.eye(4)) else "non-identity")
    pairs = {}
    for file in (folder / "Stereo").glob("*.bmp"):
        match = re.fullmatch(r"(\d+)([LR])", file.stem)
        if match:
            number, side = match.groups()
            pair = pairs.setdefault(int(number), {})
            if side in pair:
                raise ValueError(f"Duplicate image for {number}{side}")
            pair[side] = file
    if not pairs:
        raise ValueError("No numbered stereo images")
    print("pair,vertical_rms_px,width_mean_mm,height_mean_mm,plane_rms_mm")
    errors = []
    for number, pair in sorted(pairs.items()):
        points = []
        for side, (k, d, r, p) in zip("LR", cameras):
            if side not in pair:
                raise ValueError(f"Incomplete pair {number}")
            image = cv2.imdecode(np.fromfile(pair[side], np.uint8), cv2.IMREAD_GRAYSCALE)
            if image is None or image.shape != (1200, 1920):
                raise ValueError(f"Invalid image {pair[side]}")
            small = cv2.resize(image, (960, 600), interpolation=cv2.INTER_AREA)
            found, corners = cv2.findChessboardCorners(
                small, size, cv2.CALIB_CB_FAST_CHECK | cv2.CALIB_CB_NORMALIZE_IMAGE)
            if not found:
                raise ValueError(f"Cannot find 54 corners: {pair[side]}")
            corners = corners * 2 + 0.5
            cv2.cornerSubPix(image, corners, (5, 5), (-1, -1),
                             (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.001))
            points.append(cv2.undistortPoints(corners, k, d, R=r, P=p).reshape(-1, 2))
        left, right = points
        # Resolve a possible 180-degree reversal by epipolar alignment.
        if np.linalg.norm(left[:, 1] - right[::-1, 1]) < np.linalg.norm(left[:, 1] - right[:, 1]):
            right = right[::-1]
        vertical = left[:, 1] - right[:, 1]
        h = cv2.triangulatePoints(cameras[0][3], cameras[1][3], left.T, right.T)
        xyz = (h[:3] / h[3]).T
        if not np.isfinite(xyz).all() or np.any(xyz[:, 2] <= 0):
            raise ValueError(f"Invalid depth in pair {number}")
        grid = xyz.reshape(6, 9, 3)
        widths = np.linalg.norm(grid[:, -1] - grid[:, 0], axis=1)
        heights = np.linalg.norm(grid[-1] - grid[0], axis=1)
        centered = xyz - xyz.mean(axis=0)
        normal = np.linalg.svd(centered, full_matrices=False)[2][-1]
        plane = centered @ normal
        row = [np.sqrt(np.mean(vertical**2)), widths.mean(), heights.mean(), np.sqrt(np.mean(plane**2))]
        print(number, *(f"{value:.4f}" for value in row), sep=",")
        errors.append(row)
    print("mean", *(f"{value:.4f}" for value in np.mean(errors, axis=0)), sep=",")


def read_points(path):
    columns = ["id", "camera_x_mm", "camera_y_mm", "camera_z_mm", "base_x_mm", "base_y_mm", "base_z_mm"]
    with path.open(encoding="utf-8-sig", newline="") as file:
        reader = csv.reader(file)
        if next(reader, None) != columns:
            raise ValueError(f"Expected header {columns}")
        rows = list(reader)
    if not rows or any(len(row) != 7 or not row[0].strip() for row in rows):
        raise ValueError(f"Missing or malformed points in {path}")
    ids = [row[0].strip() for row in rows]
    values = np.array([row[1:] for row in rows], dtype=float)
    if len(set(ids)) != len(ids) or not np.isfinite(values).all():
        raise ValueError("Duplicate IDs or invalid coordinates")
    return ids, values[:, :3], values[:, 3:]


def fit(camera, base):
    if len(camera) != 6:
        raise ValueError("Homogeneous_V2R requires six point pairs")
    for points in (camera, base):
        if np.linalg.matrix_rank(points - points.mean(axis=0)) < 3:
            raise ValueError("Points must span 3D space. Check the two height levels.")
    c, b = camera.mean(axis=0), base.mean(axis=0)
    u, _, vt = np.linalg.svd((camera - c).T @ (base - b))
    rotation = vt.T @ u.T
    if np.linalg.det(rotation) < 0:
        raise ValueError("Reflected correspondence: check point order and axes")
    return rotation, b - rotation @ c


def residuals(ids, camera, base, rotation, translation):
    delta = camera @ rotation.T + translation - base
    distances = np.linalg.norm(delta, axis=1)
    return {
        "points": [dict(id=key, delta_mm=d.tolist(), distance_mm=float(e))
                   for key, d, e in zip(ids, delta, distances)],
        "rms_mm": float(np.sqrt(np.mean(distances**2))),
        "max_mm": float(distances.max()),
    }


def v2r(training, validation, limit):
    ids, camera, base = read_points(training)
    rotation, translation = fit(camera, base)
    result = {"camera_to_base_R": rotation.tolist(), "translation_mm": translation.tolist(),
              "fit": residuals(ids, camera, base, rotation, translation), "status": "PENDING"}
    if validation:
        checks, other_camera, other_base = read_points(validation)
        if set(ids) & set(checks) or any(np.array_equal(point, other)
                                         for point in camera for other in other_camera):
            raise ValueError("Validation must use independent points")
        result["validation"] = residuals(checks, other_camera, other_base, rotation, translation)
        if limit is not None:
            result["limit_mm"] = limit
            result["status"] = "PASS" if result["validation"]["max_mm"] <= limit else "FAIL"
    print(json.dumps(result, indent=2, allow_nan=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("stereo").add_argument("folder", type=Path)
    points = commands.add_parser("v2r")
    points.add_argument("training", type=Path)
    points.add_argument("--check", type=Path)
    points.add_argument("--limit-mm", type=float)
    args = parser.parse_args()
    try:
        if args.command == "stereo":
            stereo(args.folder)
        else:
            if args.limit_mm is not None and (not args.check or not math.isfinite(args.limit_mm) or args.limit_mm <= 0):
                parser.error("--limit-mm requires --check and a positive finite value")
            v2r(args.training, args.check, args.limit_mm)
    except (OSError, ValueError, cv2.error, np.linalg.LinAlgError) as error:
        parser.error(str(error))
