"""Run local YOLO + ByteTrack inference for the Station A Vision QC browser."""

import argparse
import json
import logging
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from threading import Lock
from time import monotonic, perf_counter

import torch
from PIL import Image
from ultralytics import YOLO


HOST, PORT = "127.0.0.1", 1887
ORIGINS = {"http://127.0.0.1:1881", "http://localhost:1881"}
CLASSES = {0: "singha", 1: "crystal"}
MAX_FRAME_BYTES = 512 * 1024
SESSION_TIMEOUT = 4
SESSION_ID = re.compile(r"[0-9a-f-]{36}")


class Tracker:
    def __init__(self, weights, confidence):
        self.model = YOLO(str(weights))
        if self.model.task != "detect" or self.model.names != CLASSES:
            raise ValueError("Expected Station A detection weights with 0=singha and 1=crystal")
        self.confidence = confidence
        self.lock = Lock()
        self.session = None
        self.last_request = 0
        self.track(Image.new("RGB", (960, 540)))

    def track(self, image):
        return self.model.track(
            image, persist=True, tracker="bytetrack.yaml", imgsz=416, device="cpu",
            conf=self.confidence, iou=0.50, agnostic_nms=True, max_det=8, verbose=False,
        )[0].boxes.cpu()

    def frame(self, session, image):
        with self.lock:
            now = monotonic()
            expired = now - self.last_request > SESSION_TIMEOUT
            if self.session not in (None, session) and not expired:
                return None
            if self.session != session or expired:
                for tracker in self.model.predictor.trackers:
                    tracker.reset()
            self.session = session
            started = perf_counter()
            boxes = self.track(image)
            self.last_request = monotonic()
        tracks = []
        if boxes.is_track:
            for track_id, class_id, confidence, box in zip(
                boxes.id.tolist(), boxes.cls.tolist(), boxes.conf.tolist(), boxes.xyxyn.tolist(), strict=True,
            ):
                tracks.append({
                    "id": int(track_id), "label": CLASSES[int(class_id)], "confidence": round(confidence, 3),
                    "box": [round(max(0, min(1, coordinate)), 5) for coordinate in box],
                })
        return {"tracks": tracks, "inference_ms": round((perf_counter() - started) * 1000)}

    def release(self, session):
        with self.lock:
            if self.session == session:
                self.session = None


class VisionHandler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(5)
        super().setup()

    def log_message(self, format, *args):
        # Frame requests are frequent. Report errors without logging each JPEG request.
        return

    def reply(self, status, data=None):
        payload = json.dumps(data).encode() if data is not None else b""
        self.send_response(status)
        origin = self.headers.get("Origin")
        if origin in ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "POST, DELETE, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Tracking-Session")
            self.send_header("Access-Control-Max-Age", "600")
            self.send_header("Vary", "Origin")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if payload:
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def valid_route(self):
        if self.path != "/track":
            self.reply(404, {"error": "Unknown path"})
            return False
        if self.headers.get("Origin") not in ORIGINS:
            self.reply(403, {"error": "Vision QC origin required"})
            return False
        return True

    def get_session(self):
        session = self.headers.get("X-Tracking-Session", "")
        if not SESSION_ID.fullmatch(session):
            self.reply(400, {"error": "Invalid tracking session"})
            return None
        return session

    def do_OPTIONS(self):
        if self.valid_route():
            self.reply(204)

    def do_GET(self):
        if self.path == "/health":
            self.reply(200, {"status": "ready", "tracker": "ByteTrack", "classes": CLASSES})
        else:
            self.reply(404, {"error": "Unknown path"})

    def do_DELETE(self):
        if self.valid_route() and (session := self.get_session()):
            self.server.tracker.release(session)
            self.reply(204)

    def do_POST(self):
        if not self.valid_route() or not (session := self.get_session()):
            return
        if self.headers.get_content_type() != "image/jpeg":
            self.reply(415, {"error": "Expected image/jpeg"})
            return
        length = self.headers.get("Content-Length", "")
        if not length.isascii() or not length.isdecimal() or len(length) > 7 or not 0 < int(length) <= MAX_FRAME_BYTES:
            self.reply(413, {"error": "Invalid JPEG size"})
            return
        try:
            with Image.open(BytesIO(self.rfile.read(int(length))), formats=["JPEG"]) as opened:
                if opened.width * opened.height > 1280 * 960:
                    raise ValueError("Frame resolution is too large")
                image = opened.convert("RGB")
        except (OSError, ValueError, Image.DecompressionBombError):
            self.reply(400, {"error": "Invalid JPEG frame"})
            return
        try:
            result = self.server.tracker.frame(session, image)
        except Exception:
            logging.exception("Bottle tracking failed")
            self.reply(500, {"error": "Bottle tracking failed"})
            return
        if result is None:
            self.reply(409, {"error": "Another Vision QC tab is tracking"})
        else:
            self.reply(200, result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, type=Path)
    parser.add_argument("--confidence", type=float, default=0.35)
    args = parser.parse_args()
    if not args.model.is_file() or not 0 < args.confidence <= 1:
        parser.error("Provide a local model and a confidence in (0, 1]")
    torch.set_num_threads(4)
    torch.set_num_interop_threads(1)
    with ThreadingHTTPServer((HOST, PORT), VisionHandler) as server:
        server.tracker = Tracker(args.model, args.confidence)
        print(f"RealSense bottle tracking ready at http://{HOST}:{PORT} using {args.model.name}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
