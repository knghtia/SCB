#!/usr/bin/env python3
"""
Simple camera preview using OpenCV only.

Features
- Pure OpenCV (V4L2) preview window
- Live FPS overlay and basic controls

Controls
- q or ESC: quit
- s: save snapshot (PNG)

Usage
    python3 py/dev/camera_preview.py
    python3 py/dev/camera_preview.py --device 0 --width 1280 --height 720 --rotate 0 --flip none

"""
from __future__ import annotations

import argparse
import datetime as _dt
import os
import sys
import time
from typing import Optional, Tuple

try:
    import cv2  # type: ignore
except Exception as e:
    print("Error: OpenCV (cv2) is required. Install with: pip install opencv-python", file=sys.stderr)
    raise


def _apply_transform(frame, rotate: int, flip: str):
    # rotate must be in {0,90,180,270}
    if rotate not in (0, 90, 180, 270):
        rotate = 0
    if rotate == 90:
        frame = cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
    elif rotate == 180:
        frame = cv2.rotate(frame, cv2.ROTATE_180)
    elif rotate == 270:
        frame = cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
    # flip in {none,h,v}
    if flip == 'h':
        frame = cv2.flip(frame, 1)
    elif flip == 'v':
        frame = cv2.flip(frame, 0)
    return frame


def _draw_overlay(frame, text: str):
    now = _dt.datetime.now().strftime('%H:%M:%S')
    label = f"{text}  {now}"
    # draw shadowed text
    org = (10, 24)
    cv2.putText(frame, label, org, cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 3, cv2.LINE_AA)
    cv2.putText(frame, label, org, cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)


def _save_snapshot(frame, out_dir: str = ".", prefix: str = "snapshot") -> str:
    ts = _dt.datetime.now().strftime('%Y%m%d_%H%M%S')
    path = os.path.join(out_dir, f"{prefix}_{ts}.png")
    cv2.imwrite(path, frame)
    return path


def preview_opencv(device: int, width: Optional[int], height: Optional[int], rotate: int, flip: str) -> int:
    cap = cv2.VideoCapture(device)
    if width:
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
    if height:
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
    # Prefer MJPG for higher FPS on many USB webcams
    try:
        fourcc = cv2.VideoWriter_fourcc(*os.getenv('CAM_CODEC', 'MJPG').upper())
        cap.set(cv2.CAP_PROP_FOURCC, fourcc)
    except Exception:
        pass
    # Request FPS and small buffer size
    try:
        cap.set(cv2.CAP_PROP_FPS, int(os.getenv('CAM_FPS', '30')))
    except Exception:
        pass
    try:
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    except Exception:
        pass
    if not cap.isOpened():
        print("Failed to open camera device with OpenCV", file=sys.stderr)
        return 2

    win = "Camera Preview"
    cv2.namedWindow(win, cv2.WINDOW_NORMAL)
    try:
        actual_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        actual_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        actual_fps = float(cap.get(cv2.CAP_PROP_FPS) or 0)
        print(f"Camera: device={device} {actual_w}x{actual_h} @ {actual_fps:.1f} fps")
    except Exception:
        pass
    import threading
    last = time.time()
    fps = 0.0
    latest = {"frame": None}

    def reader():
        while True:
            ok, f = cap.read()
            if not ok or f is None:
                time.sleep(0.005)
                continue
            latest["frame"] = f

    t = threading.Thread(target=reader, daemon=True)
    t.start()
    try:
        while True:
            frame = latest["frame"]
            if frame is None:
                continue
            frame = _apply_transform(frame, rotate, flip)
            now = time.time()
            dt = max(1e-6, now - last)
            fps = 0.9 * fps + 0.1 * (1.0 / dt)
            last = now
            _draw_overlay(frame, f"OpenCV {frame.shape[1]}x{frame.shape[0]}  {fps:4.1f} FPS")

            cv2.imshow(win, frame)
            key = cv2.waitKey(1) & 0xFF
            if key in (27, ord('q')):
                break
            if key in (ord('s'),):
                path = _save_snapshot(frame)
                print(f"Saved {path}")
    except KeyboardInterrupt:
        pass
    finally:
        try:
            cap.release()
        except Exception:
            pass
        try:
            cv2.destroyWindow(win)
        except Exception:
            pass
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description="Camera preview (OpenCV)")
    p.add_argument('--device', type=int, default=0, help='OpenCV device index (e.g., 0)')
    p.add_argument('--width', type=int, default=None, help='Capture width (e.g., 1280)')
    p.add_argument('--height', type=int, default=None, help='Capture height (e.g., 720)')
    p.add_argument('--rotate', type=int, default=0, choices=[0, 90, 180, 270], help='Rotate image by degrees')
    p.add_argument('--flip', default='none', choices=['none', 'h', 'v'], help='Flip horizontally (h) or vertically (v)')
    args = p.parse_args(argv)

    flip = 'none' if args.flip == 'none' else args.flip

    return preview_opencv(args.device, args.width, args.height, args.rotate, flip)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
