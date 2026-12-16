"""Flux caméra du digital twin : capture continue, segmentation en arrière-plan.

Avant : la boucle faisait capture -> YOLO (1,7 s) -> JPEG, donc l'image affichée
avait plusieurs secondes de retard.
Maintenant : un thread capture la caméra en continu et dessine les derniers
masques connus ; un autre thread relance YOLO sur l'image la plus récente.
Le flux reste fluide, les masques se rafraîchissent à leur propre rythme.
"""
import os
import threading
import time

import cv2
import numpy as np
import psutil
import torch
from flask import Flask, Response
from flask_cors import CORS
from ultralytics import YOLO

torch.set_num_threads(max(1, os.cpu_count() or 1))

app = Flask(__name__)
CORS(app)
model = YOLO("best.pt")

IMGSZ = 256          # 320 ~300 ms, 256 ~250 ms, 160 ~150 ms (8 threads CPU)
CONF = 0.5
JPEG_Q = 70

actif = False
_lock = threading.Lock()
_jpeg = None
_latest = None       # derniere image brute lue par la camera
_detect = None       # dernier resultat YOLO, dessine sur les images suivantes

COLORS = [(56, 56, 255), (0, 200, 255), (80, 255, 80), (255, 120, 0)]


def draw(img, det):
    """Dessine les masques et boites du dernier calcul sur l'image courante."""
    if not det:
        return img
    out = img.copy()
    names = det["names"]
    for poly, cls in zip(det["masks"], det["classes"]):
        color = COLORS[int(cls) % len(COLORS)]
        pts = np.asarray(poly, np.int32).reshape(-1, 2)
        if len(pts) >= 3:
            overlay = out.copy()
            cv2.fillPoly(overlay, [pts], color)
            out = cv2.addWeighted(overlay, 0.45, out, 0.55, 0)
    for box, cls, conf in zip(det["boxes"], det["classes"], det["confs"]):
        color = COLORS[int(cls) % len(COLORS)]
        x1, y1, x2, y2 = map(int, box)
        cv2.rectangle(out, (x1, y1), (x2, y2), color, 2)
        label = f"{names.get(int(cls), int(cls))} {conf:.2f}"
        cv2.putText(out, label, (x1, max(14, y1 - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 1, cv2.LINE_AA)
    return out


def capture_loop():
    """Thread 1 : lit la camera sans jamais attendre YOLO."""
    global _jpeg, _latest
    cap = None
    n = 0
    while True:
        if not actif:
            if cap is not None:
                cap.release()
                cap = None
            _jpeg = None
            time.sleep(0.1)
            continue
        try:
            if cap is None:
                cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
                cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            ok, img = cap.read()
            if not ok:
                cap.release()
                cap = None
                time.sleep(1)
                continue
            with _lock:
                _latest = img
                det = _detect
            out = draw(img, det)
            _jpeg = cv2.imencode(".jpg", out, [cv2.IMWRITE_JPEG_QUALITY, JPEG_Q])[1].tobytes()
            n += 1
            if n % 300 == 0:
                mo = psutil.Process(os.getpid()).memory_info().rss / 1e6
                print(f"Mémoire Python : {mo:.0f} Mo")
        except Exception as exc:
            print("Erreur capture :", exc)
            time.sleep(1)


def infer_loop():
    """Thread 2 : segmentation sur l'image la plus recente, a son rythme."""
    global _detect
    while True:
        if not actif:
            time.sleep(0.05)
            continue
        with _lock:
            frame = _latest
        if frame is None:
            time.sleep(0.02)
            continue
        try:
            res = model.predict(frame, imgsz=IMGSZ, conf=CONF, verbose=False)[0]
            masks = res.masks.xy if res.masks is not None else []
            boxes = res.boxes
            det = {
                "names": res.names,
                "masks": [np.asarray(m) for m in masks],
                "boxes": boxes.xyxy.tolist() if boxes is not None else [],
                "classes": boxes.cls.tolist() if boxes is not None else [],
                "confs": boxes.conf.tolist() if boxes is not None else [],
            }
            with _lock:
                _detect = det
        except Exception as exc:
            print("Erreur inference :", exc)
            time.sleep(0.5)


@app.route("/frame")
def frame():
    global actif
    actif = True
    if _jpeg is None:
        return "Caméra en démarrage", 503
    return Response(_jpeg, mimetype="image/jpeg")


@app.route("/stop")
def stop():
    global actif
    actif = False
    return "ok"


threading.Thread(target=capture_loop, daemon=True).start()
threading.Thread(target=infer_loop, daemon=True).start()
app.run(port=5000, threaded=True)
