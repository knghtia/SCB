"""
Raspberry Pi Smart Courier Box app (OpenCV camera + solenoid)

Mimics sim/public/sim.js state machine using:
- OpenCV (V4L2) for live video frames
- pyzbar for QR decoding
- qrcode (Pillow) + OpenCV for showing the pickup QR to the recipient
- RPi.GPIO to control a solenoid/relay on BCM pin 18 (active LOW by default)

Flow:
- READY -> press Enter to start delivery
- SCANNING_EMAIL -> scan recipient email QR (base64 encoded email)
- CODE_GENERATED -> generate pickup code + QR URL; display QR and LOCK solenoid
- SCANNING_PICKUP_CODE -> scan pickup QR (base64 of 4-digit code or master code)
- OPENED -> UNLOCK, brief pause, reset to READY

Assumptions:
- Relay/solenoid is active-low like in py/dev/solenoid_test.py (GPIO 18: LOW=engaged/lock, HIGH=disengaged/unlock)
- A desktop/HDMI display is available to show camera preview and QR image. If headless, disable windows in code and use logs.
"""

import base64
import os
import random
import re
import sys
import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urlparse, parse_qs

import cv2
import numpy as np
from pyzbar.pyzbar import decode as zbar_decode

try:
    import RPi.GPIO as GPIO
except Exception:
    GPIO = None  # Allow import on non-Pi for development

try:
    import qrcode
except Exception:
    qrcode = None


class SystemState:
    READY = "ready"
    SCANNING_EMAIL = "scanning_email"
    CODE_GENERATED = "code_generated"
    SCANNING_PICKUP_CODE = "scanning_pickup_code"
    OPENED = "opened"


MASTER_CODE = "8080"
AREA_ID = "0000"
SER_ID = 2


def btoa(s: str) -> str:
    return base64.b64encode(s.encode("utf-8")).decode("utf-8")


def atob(s: str) -> str:
    return base64.b64decode(s).decode("utf-8")


def is_valid_email_b64(email_b64: str) -> bool:
    try:
        decoded = atob(email_b64)
    except Exception:
        return False
    # Basic email regex similar to sim.js
    return re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", decoded) is not None


def generate_pickup_code() -> str:
    return str(random.randint(1000, 9999))


def _extract_query_param(s: str, key: str) -> Optional[str]:
    try:
        if s.startswith("http://") or s.startswith("https://"):
            parsed = urlparse(s)
            qs = parse_qs(parsed.query)
            vals = qs.get(key)
            if vals:
                return vals[0]
    except Exception:
        return None
    return None


def extract_email_b64(s: str) -> Optional[str]:
    # Accept either raw base64 or URL containing e=<b64>
    if is_valid_email_b64(s):
        return s
    e = _extract_query_param(s, "e")
    if e and is_valid_email_b64(e):
        return e
    return None


def extract_pickup_code(s: str) -> Optional[str]:
    # Accept: raw base64 of code, raw 4-digit code, or URL c=<b64>
    # 1) raw base64
    try:
        decoded = atob(s)
        if re.fullmatch(r"\d{4}", decoded) or decoded == MASTER_CODE:
            return decoded
    except Exception:
        pass
    # 2) raw 4-digit
    if re.fullmatch(r"\d{4}", s) or s == MASTER_CODE:
        return s
    # 3) URL param c=
    c = _extract_query_param(s, "c")
    if c:
        try:
            decoded = atob(c)
            if re.fullmatch(r"\d{4}", decoded) or decoded == MASTER_CODE:
                return decoded
        except Exception:
            pass
    return None


@dataclass
class Solenoid:
    pin: int = 18
    active_low: bool = True

    def __post_init__(self):
        if GPIO is None:
            raise RuntimeError("RPi.GPIO not available. Run on Raspberry Pi with GPIO.")
        GPIO.setwarnings(False)
        GPIO.setmode(GPIO.BCM)
        GPIO.setup(self.pin, GPIO.OUT)
        # Default to unlocked (disengaged)
        self.unlock()

    def lock(self):
        # Engage relay/solenoid to lock
        value = GPIO.LOW if self.active_low else GPIO.HIGH
        GPIO.output(self.pin, value)

    def unlock(self):
        # Disengage relay/solenoid to unlock
        value = GPIO.HIGH if self.active_low else GPIO.LOW
        GPIO.output(self.pin, value)

    def cleanup(self):
        try:
            self.unlock()
        finally:
            GPIO.cleanup(self.pin)


class Camera:
    def __init__(self, device: int = 0, width: int = 1280, height: int = 720):
        self.cap = cv2.VideoCapture(device)
        if width:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        if height:
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        # Prefer MJPG for USB webcams to boost FPS
        codec = os.getenv("CAM_CODEC", "MJPG").upper()
        try:
            if codec:
                fourcc = cv2.VideoWriter_fourcc(*codec)
                self.cap.set(cv2.CAP_PROP_FOURCC, fourcc)
        except Exception:
            pass
        # Request target FPS only if explicitly provided (some drivers fail otherwise)
        try:
            cam_fps_env = os.getenv("CAM_FPS", "30")
            if cam_fps_env:
                target_fps = int(cam_fps_env)
                self.cap.set(cv2.CAP_PROP_FPS, target_fps)
        except Exception:
            pass
        if not self.cap.isOpened():
            raise RuntimeError("Failed to open camera device with OpenCV. Ensure a V4L2 camera is connected.")
        # Warm-up and report actual negotiated settings
        time.sleep(0.2)
        try:
            actual_w = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
            actual_h = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
            actual_fps = float(self.cap.get(cv2.CAP_PROP_FPS) or 0)
            print(f"Camera opened: device={device} {actual_w}x{actual_h} @ {actual_fps:.1f} fps (codec={codec})")
        except Exception:
            pass

        # Low-latency threaded reader that always keeps the latest frame
        import threading
        self._lock = threading.Lock()
        self._frame = None  # type: Optional[np.ndarray]
        self._running = True
        self._thread = threading.Thread(target=self._reader, name="CameraReader", daemon=True)
        self._thread.start()

    def _reader(self):
        while self._running:
            ok, frame = self.cap.read()
            if not ok:
                time.sleep(0.005)
                continue
            with self._lock:
                self._frame = frame

    def get_frame(self) -> np.ndarray:
        # Return the latest captured frame with minimal latency; do not read from main thread
        # Wait up to ~1s for first frame
        deadline = time.time() + 1.0
        while time.time() < deadline:
            with self._lock:
                if self._frame is not None:
                    return self._frame
            time.sleep(0.005)
        raise RuntimeError("Failed to read frame from camera")

    def stop(self):
        try:
            self._running = False
            if hasattr(self, "_thread") and self._thread.is_alive():
                self._thread.join(timeout=0.5)
        except Exception:
            pass
        try:
            self.cap.release()
        except Exception:
            pass


def decode_qr_from_frame(frame: np.ndarray) -> Optional[str]:
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    codes = zbar_decode(gray)
    if not codes:
        return None
    # Return the first decoded string
    try:
        return codes[0].data.decode("utf-8")
    except Exception:
        return None


def show_text_overlay(frame: np.ndarray, text: str) -> np.ndarray:
    out = frame.copy()
    cv2.rectangle(out, (0, 0), (out.shape[1], 40), (0, 0, 0), thickness=-1)
    cv2.putText(out, text, (10, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 255), 2, cv2.LINE_AA)
    return out


def pulse_solenoid_ready(solenoid: Solenoid, times: int = 2, on_ms: int = 150, off_ms: int = 150) -> None:
    """Actuate the solenoid in quick pulses to signal readiness.
    Final state will be UNLOCKED (disengaged).
    """
    if GPIO is None or solenoid is None:
        return
    try:
        # Ensure starting state is unlocked
        solenoid.unlock()
        for _ in range(max(1, times)):
            solenoid.lock()
            time.sleep(max(0, on_ms) / 1000.0)
            solenoid.unlock()
            time.sleep(max(0, off_ms) / 1000.0)
        # End unlocked
        solenoid.unlock()
    except Exception:
        # Non-fatal: continue even if pulsing fails
        pass


def show_qr_window(url: str, window_name: str = "Pickup QR"):
    """Generate a QR from URL, save it, and display it in its own window.
    Always saves a PNG so you can verify the content on disk.
    Set QR_FULLSCREEN=1 to display fullscreen.
    """
    if qrcode is None:
        print("[WARN] qrcode module not installed. URL:", url)
        return

    # Build a crisp QR image using qrcode library with explicit settings
    qr = qrcode.QRCode(version=None, box_size=8, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    pil_img = qr.make_image(fill_color="black", back_color="white").convert("RGB")

    qr_np = np.array(pil_img)
    qr_bgr = cv2.cvtColor(qr_np, cv2.COLOR_RGB2BGR)

    # Save to a predictable path for verification (default: ~/pickup_qr.png)
    out_path = os.path.abspath(os.path.expanduser(os.environ.get("QR_SAVE_PATH", "~/pickup_qr.png")))
    try:
        cv2.imwrite(out_path, qr_bgr)
        print(f"Saved pickup QR PNG to {out_path}")
    except Exception as e:
        print("[WARN] Failed to save QR PNG:", e)

    # If headless or QR_SHOW not enabled, do not open a window
    if os.environ.get("HEADLESS", "0") == "1":
        return
    if os.environ.get("QR_SHOW", "0").lower() not in ("1", "true", "yes", "on"):
        print("QR_SHOW not enabled; QR image saved only (no window opened)")
        return

    # Optionally display fullscreen to avoid confusion with other windows
    fullscreen = os.environ.get("QR_FULLSCREEN", "0").lower() in ("1", "true", "yes", "on")
    if fullscreen:
        cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)
        cv2.setWindowProperty(window_name, cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_FULLSCREEN)
    else:
        cv2.namedWindow(window_name, cv2.WINDOW_AUTOSIZE)

    # Read back the just-saved PNG and display that exact file
    img_to_show = cv2.imread(out_path)
    if img_to_show is None:
        # Fallback to in-memory QR if reading fails
        img_to_show = qr_bgr
    cv2.imshow(window_name, img_to_show)
    cv2.waitKey(1)


def scan_loop(camera: Camera, status_text: str, predicate):
    """
    Display camera, overlay status_text, and return decoded string when predicate(decoded) is True.
    Press 'q' to cancel (returns None).
    """
    last_decoded = None
    # Optionally decode every N frames to reduce CPU usage and increase UI FPS
    try:
        decode_every = max(1, int(os.getenv("QR_DECODE_EVERY", "3")))
    except Exception:
        decode_every = 3
    frame_idx = 0
    while True:
        frame = camera.get_frame()
        frame = show_text_overlay(frame, status_text)
        decoded = None
        if frame_idx % decode_every == 0:
            decoded = decode_qr_from_frame(frame)
        frame_idx += 1
        if decoded and decoded != last_decoded:
            last_decoded = decoded
            if predicate(decoded):
                return decoded
        if os.environ.get("HEADLESS", "0") == "1":
            time.sleep(0.03)
        else:
            cv2.imshow("Smart Courier Box", frame)
            key = cv2.waitKey(1) & 0xFF
            if key == ord('q') or key == 27:  # ESC
                return None


def main():
    print("Smart Courier Box - Raspberry Pi (OpenCV + Solenoid)")
    # Default to headless mode unless explicitly disabled via HEADLESS=0
    if os.environ.get("HEADLESS") is None:
        os.environ["HEADLESS"] = "1"
    print("Press Enter to start delivery (scan recipient email QR)...")
    headless = os.environ.get("HEADLESS", "0").lower() in ("1", "true", "yes", "on")
    if not headless:
        try:
            input()
        except KeyboardInterrupt:
            return
    else:
        # Small pause so logs are readable before proceeding automatically
        time.sleep(0.2)

    # Init hardware
    solenoid = None
    camera = None
    try:
        pin = int(os.getenv("SOLENOID_PIN", "18"))
        # Default reversed actuation: ACTIVE_LOW=0 unless explicitly set
        active_low = os.getenv("ACTIVE_LOW", "0").lower() in ("1", "true", "yes", "on")
        solenoid = Solenoid(pin=pin, active_low=active_low)
        print(f"Solenoid configured: pin={pin}, active_low={active_low}")
        cam_device = int(os.getenv("CAM_DEVICE", "0"))
        cam_width = int(os.getenv("CAM_WIDTH", "640"))
        cam_height = int(os.getenv("CAM_HEIGHT", "480"))
        camera = Camera(device=cam_device, width=cam_width, height=cam_height)

        state = SystemState.SCANNING_EMAIL
        print("State:", state, "(box UNLOCKED)")
        solenoid.unlock()
        # Signal readiness by actuating the solenoid twice
        pulse_solenoid_ready(solenoid, times=2, on_ms=150, off_ms=150)

        # Scan for recipient email (base64 encoded)
        scanned_email_raw = scan_loop(
            camera,
            status_text="Scan recipient EMAIL QR (base64)",
            predicate=lambda s: extract_email_b64(s) is not None,
        )
        if not scanned_email_raw:
            print("Canceled. Returning to READY.")
            return
        email_b64 = extract_email_b64(scanned_email_raw)
        if not email_b64:
            print("Could not extract email from scanned QR. Returning to READY.")
            return
        print("Email QR detected and validated.")

        # Generate pickup code and QR URL
        state = SystemState.CODE_GENERATED
        pickup_code = generate_pickup_code()
        # keep as base64
        code_b64 = btoa(pickup_code)
        area_b64 = btoa(AREA_ID)
        ser_b64 = btoa(str(SER_ID))
        pickup_url = f"https://smart-courier-box.vercel.app/p?e={email_b64}&c={code_b64}&a={area_b64}&s={ser_b64}"
        print("State:", state)
        print("Pickup code generated:", pickup_code)
        print("Pickup URL:", pickup_url)

        # LOCK the box now that parcel is inside
        solenoid.lock()
        print("Box LOCKED. Showing pickup QR to recipient.")

        # Close any previous preview windows so only the QR is visible
        if os.environ.get("HEADLESS", "0") != "1":
            try:
                cv2.destroyAllWindows()
            except Exception:
                pass

        show_qr_window(pickup_url)
        print("Press Enter to start verifying pickup code (or keep QR visible and wait)...")
        if not headless:
            try:
                input()
            except KeyboardInterrupt:
                return
        if os.environ.get("HEADLESS", "0") != "1":
            try:
                cv2.destroyWindow("Pickup QR")
            except Exception:
                pass

        # Scan for pickup code (base64 of 4-digit code). Accept MASTER_CODE too.
        state = SystemState.SCANNING_PICKUP_CODE
        print("State:", state)

        def pickup_predicate(s: str) -> bool:
            decoded = extract_pickup_code(s)
            ok = decoded is not None and (decoded == pickup_code or decoded == MASTER_CODE)
            if not ok and decoded is not None:
                print("Invalid pickup code scanned. Try again.")
            return ok

        scanned_pickup_raw = scan_loop(
            camera,
            status_text="Scan PICKUP QR (base64 of 4-digit code)",
            predicate=pickup_predicate,
        )
        if not scanned_pickup_raw:
            print("Canceled. Returning to READY.")
            return

        # OPENED
        state = SystemState.OPENED
        print("State:", state, "- Code verified! UNLOCKING box...")
        solenoid.unlock()
        time.sleep(3)
        print("Resetting system to READY and re-LOCKING.")
        solenoid.lock()
        time.sleep(0.5)

    except KeyboardInterrupt:
        print("\nInterrupted.")
    finally:
        if camera is not None:
            camera.stop()
        if os.environ.get("HEADLESS", "0") != "1":
            cv2.destroyAllWindows()
        if solenoid is not None and GPIO is not None:
            solenoid.cleanup()


if __name__ == "__main__":
    main()
