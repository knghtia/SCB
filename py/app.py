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
from typing import Optional, List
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


# --- Optional Adafruit SSD1306 OLED support (used for on-device messages) ---
try:
    import Adafruit_SSD1306
    from PIL import Image, ImageDraw, ImageFont
    HAVE_ADAFRUIT_OLED = True
except Exception:
    HAVE_ADAFRUIT_OLED = False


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
    if s is None:
        return None
    s = s.strip()
    try:
        decoded = atob(s).strip()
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
            decoded = atob(c).strip()
            if re.fullmatch(r"\d{4}", decoded) or decoded == MASTER_CODE:
                return decoded
        except Exception:
            pass
    return None


# --- Persistence helpers for a single 'code' file stored next to this script ---
def _persisted_code_path() -> str:
    return os.path.join(os.path.dirname(__file__), "code")


def read_persisted_code() -> Optional[str]:
    """Return the 4-digit code from the local `code` file if present and valid."""
    p = _persisted_code_path()
    try:
        if os.path.isfile(p):
            with open(p, "r", encoding="utf-8") as fh:
                s = fh.read().strip()
                if re.fullmatch(r"\d{4}", s):
                    return s
    except Exception:
        pass
    return None


def write_persisted_code(code: str) -> None:
    """Atomically write the 4-digit code to the local `code` file (overwrite).

    Returns True on success, False on failure.
    """
    p = _persisted_code_path()
    tmp = p + ".tmp"
    # Try a few times to avoid transient FS issues
    for attempt in range(3):
        try:
            # Write to a temp file in the same directory then atomically replace
            with open(tmp, "w", encoding="utf-8") as fh:
                fh.write(code)
                fh.flush()
                try:
                    os.fsync(fh.fileno())
                except Exception:
                    # fsync may not be available on all platforms/filesystems
                    pass
            try:
                os.replace(tmp, p)
            except Exception:
                # fallback to rename if replace fails on some platforms
                os.rename(tmp, p)
            return True
        except Exception as e:
            print(f"[ERROR] write_persisted_code attempt {attempt+1} failed: {e}")
            try:
                time.sleep(0.05)
            except Exception:
                pass
    # Cleanup temp file if present
    try:
        if os.path.exists(tmp):
            os.remove(tmp)
    except Exception:
        pass
    return False


def clear_persisted_code() -> None:
    """Remove the local `code` file if it exists."""
    p = _persisted_code_path()
    try:
        if os.path.exists(p):
            os.remove(p)
    except Exception:
        pass


@dataclass
class Solenoid:
    pin: int = 18
    active_low: bool = True
    # If provided, set this initial state during setup to avoid toggling
    # the hardware twice on startup. True -> locked, False -> unlocked,
    # None -> default to unlocked.
    initial_locked: Optional[bool] = None

    def __post_init__(self):
        if GPIO is None:
            raise RuntimeError("RPi.GPIO not available. Run on Raspberry Pi with GPIO.")
        GPIO.setwarnings(False)
        GPIO.setmode(GPIO.BCM)
        GPIO.setup(self.pin, GPIO.OUT)
        # Track logical state to avoid redundant GPIO writes which can
        # cause short mechanical pulses if lock/unlock are called repeatedly.
        # None => unknown, True => locked, False => unlocked
        self._is_locked = None
        # Set initial hardware state once according to initial_locked so we
        # don't perform an unlock then a lock (which would pulse the relay).
        try:
            if self.initial_locked is True:
                # Engage (locked)
                value = GPIO.LOW if self.active_low else GPIO.HIGH
                GPIO.output(self.pin, value)
                self._is_locked = True
            elif self.initial_locked is False:
                # Disengage (unlocked)
                value = GPIO.HIGH if self.active_low else GPIO.LOW
                GPIO.output(self.pin, value)
                self._is_locked = False
            else:
                # Default to unlocked (disengaged)
                value = GPIO.HIGH if self.active_low else GPIO.LOW
                GPIO.output(self.pin, value)
                self._is_locked = False
        except Exception:
            # If a single write fails, leave _is_locked as None so subsequent
            # lock()/unlock() will attempt to set the correct state.
            self._is_locked = None

    def lock(self):
        # Engage relay/solenoid to lock (idempotent)
        if self._is_locked is True:
            return
        value = GPIO.LOW if self.active_low else GPIO.HIGH
        GPIO.output(self.pin, value)
        self._is_locked = True

    def unlock(self):
        # Disengage relay/solenoid to unlock (idempotent)
        if self._is_locked is False:
            return
        value = GPIO.HIGH if self.active_low else GPIO.LOW
        GPIO.output(self.pin, value)
        self._is_locked = False

    def cleanup(self):
        try:
            self.unlock()
        finally:
            try:
                GPIO.cleanup(self.pin)
            finally:
                self._is_locked = None


class Camera:
    def __init__(self, device: int = 0, width: int = 1280, height: int = 720):
        self.cap = cv2.VideoCapture(device)
        if width:
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        if height:
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        # Prefer an explicit codec only when requested. For many cameras forcing
        # a fourcc (e.g. MJPG) causes negotiation failures on some drivers.
        # Leave empty by default to let the driver negotiate a supported format.
        codec = os.getenv("CAM_CODEC", "").upper()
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


# --- Minimal button waiter (inspired by py/dev/button_test.py) ---
BUTTON_PIN = 16
SAMPLE_INTERVAL_MS = 5
REQUIRED_STABLE_MS = 30
POST_PRESS_IGNORE_MS = 120

def setup_button(pin: int = BUTTON_PIN):
    if GPIO is None:
        return False
    GPIO.setup(pin, GPIO.IN, pull_up_down=GPIO.PUD_UP)
    return True

def wait_for_button_press(pin: int = BUTTON_PIN, timeout: float = None) -> bool:
    """Block until a stable button press is detected or timeout (seconds) elapses.
    Returns True if pressed, False on timeout or if GPIO not available.
    """
    if GPIO is None:
        # No GPIO available: treat as immediate press for development convenience
        return True
    deadline = time.time() + timeout if timeout and timeout > 0 else float('inf')
    last_press_time = 0.0
    try:
        init_level = GPIO.input(pin)
    except Exception:
        return True
    while time.time() < deadline:
        try:
            level = GPIO.input(pin)
        except Exception:
            return True
        now_ms = time.monotonic() * 1000.0
        # Detect either edge (press or release) relative to initial level
        if level != init_level and (now_ms - last_press_time) > POST_PRESS_IGNORE_MS:
            # confirm stability for REQUIRED_STABLE_MS
            stable_until = time.monotonic() * 1000.0 + REQUIRED_STABLE_MS
            stable = True
            while time.monotonic() * 1000.0 < stable_until:
                try:
                    if GPIO.input(pin) == init_level:
                        stable = False
                        break
                except Exception:
                    stable = False
                    break
                time.sleep(SAMPLE_INTERVAL_MS / 1000.0)
            if stable:
                # record last press time to avoid immediate retrigger
                last_press_time = time.monotonic() * 1000.0
                return True
        time.sleep(0.005)
    return False


def wait_for_button_edge(pin: int = BUTTON_PIN, timeout: float = None) -> bool:
    """Wait for either edge (press or release) relative to current level.
    Returns True when a stable edge is detected within timeout seconds.
    """
    if GPIO is None:
        return True
    deadline = time.time() + timeout if timeout and timeout > 0 else float('inf')
    try:
        init_level = GPIO.input(pin)
    except Exception:
        return True
    while time.time() < deadline:
        try:
            level = GPIO.input(pin)
        except Exception:
            return True
        if level != init_level:
            # confirm stability
            stable_until = time.time() + (REQUIRED_STABLE_MS / 1000.0)
            stable = True
            while time.time() < stable_until:
                if GPIO.input(pin) == init_level:
                    stable = False
                    break
                time.sleep(SAMPLE_INTERVAL_MS / 1000.0)
            if stable:
                # wait for release if the edge corresponds to press low? we accept either
                return True
        time.sleep(0.005)
    return False


# --- OLED helper functions (Adafruit SSD1306) ---
def init_oled(i2c_addr: int = 0x3C):
    if not HAVE_ADAFRUIT_OLED:
        return None
    # Default to 128x64 class; library autodetect uses explicit class
    try:
        disp = Adafruit_SSD1306.SSD1306_128_64(rst=None, i2c_address=i2c_addr)
        disp.begin()
        disp.clear()
        disp.display()
        return disp
    except Exception:
        try:
            # Fallback to 128x32 if 64 fails
            disp = Adafruit_SSD1306.SSD1306_128_32(rst=None, i2c_address=i2c_addr)
            disp.begin()
            disp.clear()
            disp.display()
            return disp
        except Exception:
            return None

def oled_show_text(disp, lines: List[str]):
    if disp is None:
        return
    width = disp.width
    height = disp.height
    image = Image.new('1', (width, height))
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default()
    # clear
    draw.rectangle((0, 0, width, height), outline=0, fill=0)
    y = 0
    for ln in lines:
        draw.text((0, y), ln, font=font, fill=255)
        y += 10
    disp.image(image)
    disp.display()

def oled_show_qr(disp, url: str):
    if disp is None:
        return
    # Generate QR image (PIL) and center onto OLED
    qr = qrcode.QRCode(box_size=2, border=1)
    qr.add_data(url)
    qr.make(fit=True)
    pil_qr = qr.make_image(fill_color='black', back_color='white').convert('1')
    # Resize QR to fit OLED while preserving aspect
    w, h = disp.width, disp.height
    qr_w, qr_h = pil_qr.size
    scale = min(w / qr_w, h / qr_h)
    new_size = (max(1, int(qr_w * scale)), max(1, int(qr_h * scale)))
    pil_qr = pil_qr.resize(new_size)
    # Paste centered
    image = Image.new('1', (w, h), color=0)
    x = (w - pil_qr.width) // 2
    y = (h - pil_qr.height) // 2
    image.paste(pil_qr, (x, y))
    disp.image(image)
    disp.display()

def oled_clear(disp):
    if disp is None:
        return
    disp.clear()
    disp.display()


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


def scan_loop(camera: Camera, status_text: str, predicate, oled=None, invalid_display_ms: float = 1.5):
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
            try:
                ok = predicate(decoded)
            except Exception:
                ok = False
            if ok:
                return decoded
            else:
                # Decoded a QR but predicate rejected it; notify on OLED
                print("Invalid QR detected while scanning.")
                if oled is not None:
                    try:
                        oled_show_text(oled, ["Invalid QR code", ""]) 
                        time.sleep(max(0.0, float(invalid_display_ms)))
                        # After showing invalid, restore the scanning overlay if not headless
                        if os.environ.get("HEADLESS", "0") != "1":
                            oled_show_text(oled, [status_text, ""]) 
                    except Exception:
                        pass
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
    # Try to initialize OLED and button
    oled = init_oled(i2c_addr=int(os.getenv("OLED_I2C_ADDR", "0x3C"), 0))
    if oled:
        oled_show_text(oled, ["Press Button to Scan", ""])    

    # Prepare button input
    if GPIO is not None:
        GPIO.setmode(GPIO.BCM)
        setup_button(BUTTON_PIN)

    headless = os.environ.get("HEADLESS", "0").lower() in ("1", "true", "yes", "on")
    if headless:
        # Small pause so logs are readable before proceeding automatically
        time.sleep(0.2)
    else:
        # In non-headless mode also wait for a keyboard Enter as fallback
        try:
            input("Press Enter to start delivery (or press hardware button)...\n")
        except KeyboardInterrupt:
            return

    # Init hardware
    solenoid = None
    camera = None
    try:
        pin = int(os.getenv("SOLENOID_PIN", "18"))
        # Default reversed actuation: ACTIVE_LOW=0 unless explicitly set
        active_low = os.getenv("ACTIVE_LOW", "0").lower() in ("1", "true", "yes", "on")
        # If there's a persisted code file, start the solenoid in locked
        # state to avoid toggling (which causes a pulse). Otherwise start
        # unlocked.
        try:
            persisted_on_start = read_persisted_code() is not None
        except Exception:
            persisted_on_start = False
        solenoid = Solenoid(pin=pin, active_low=active_low, initial_locked=persisted_on_start)
        print(f"Solenoid configured: pin={pin}, active_low={active_low}")
        cam_device = int(os.getenv("CAM_DEVICE", "0"))
        cam_width = int(os.getenv("CAM_WIDTH", "640"))
        cam_height = int(os.getenv("CAM_HEIGHT", "480"))
        camera = Camera(device=cam_device, width=cam_width, height=cam_height)

        while True:
            # Check for a persisted code file in the app directory. If present
            # we begin in the locked state and wait for that code to be scanned.
            persisted = read_persisted_code()
            if persisted:
                # Locked: wait for the pickup code to be presented
                state = SystemState.SCANNING_PICKUP_CODE
                print("State:", state, "(box LOCKED - waiting for pickup code)")
                solenoid.lock()
                if oled:
                    # Show the requested locked startup message, then start scanning
                    oled_show_text(oled, ["Press Button to Scan", "Waiting", "", "Locked"])
                    try:
                        time.sleep(0.2)
                    except Exception:
                        pass
                    oled_show_text(oled, ["Scanning...", "Hold QR to camera"]) 

                def pickup_predicate_locked(s: str) -> bool:
                    decoded = extract_pickup_code(s)
                    if decoded is not None:
                        decoded = decoded.strip()
                    p = persisted.strip() if persisted is not None else None
                    ok = decoded is not None and (decoded == p or decoded == MASTER_CODE)
                    if not ok and decoded is not None:
                        print("Invalid pickup code scanned. Try again.")
                    return ok

                scanned_pickup_raw = scan_loop(
                    camera,
                    status_text="Scan PICKUP QR (base64 of 4-digit code)",
                    predicate=pickup_predicate_locked,
                    oled=oled,
                )

                if not scanned_pickup_raw:
                    print("Canceled during pickup code scan. Returning to READY.")
                    oled_clear(oled)
                    continue

                # Verified: unlock and clear persisted code
                state = SystemState.OPENED
                print("State:", state, "- Code verified! UNLOCKING box...")
                solenoid.unlock()
                try:
                    clear_persisted_code()
                except Exception:
                    pass
                if oled:
                    oled_show_text(oled, ["Unlocked", ""]) 
                time.sleep(3)
                print("Resetting system to READY (box remains UNLOCKED until next cycle).")
                oled_clear(oled)
                continue

            # No persisted code: normal delivery start (box UNLOCKED)
            state = SystemState.SCANNING_EMAIL
            print("State:", state, "(box UNLOCKED)")
            solenoid.unlock()

            # Show message on OLED and wait for button to start scanning
            if oled:
                oled_show_text(oled, ["Press Button to Scan", "Waiting...", "", "Unlocked"])
            print("Waiting for button press to begin scanning...")
            pressed = wait_for_button_press(BUTTON_PIN, timeout=None)
            if not pressed:
                print("No button press detected; restarting loop.")
                continue

            # SCANNING_EMAIL: scan for recipient email QR
            if oled:
                oled_show_text(oled, ["Scanning...", "Hold QR to camera"])        
            scanned_email_raw = scan_loop(
                camera,
                status_text="Scan recipient EMAIL QR (base64)",
                predicate=lambda s: extract_email_b64(s) is not None,
                oled=oled,
            )
            if not scanned_email_raw:
                print("Canceled. Returning to READY.")
                continue
            email_b64 = extract_email_b64(scanned_email_raw)
            if not email_b64:
                print("Could not extract email from scanned QR. Returning to READY.")
                continue
            print("Email QR detected and validated.")

            # CODE_GENERATED: create pickup code, persist it, lock the box and show pickup QR
            state = SystemState.CODE_GENERATED
            pickup_code = generate_pickup_code()
            # Persist the code so device remains locked across restarts until
            # the recipient uses the code.
            saved = False
            try:
                saved = write_persisted_code(pickup_code)
            except Exception as e:
                print("[ERROR] write_persisted_code raised:", e)
                saved = False
            if not saved:
                print("[ERROR] Failed to persist pickup code to disk.")
                if oled:
                    try:
                        oled_show_text(oled, ["Failed to save code", "Please retry", "", ""]) 
                        time.sleep(2)
                    except Exception:
                        pass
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

            # Show QR on OLED (and optionally in window)
            oled_show_qr(oled, pickup_url)
            show_qr_window(pickup_url)
            print("Pickup QR shown. Press button to continue to verification (or wait)...")

            # Keep the QR visible for a minimum duration, then prompt for a button edge
            min_display = int(os.getenv("QR_DISPLAY_MIN_SEC", "30"))
            try:
                print(f"Keeping QR on screen for {min_display}s before waiting for button...")
                time.sleep(min_display)
            except Exception:
                pass

            # After minimum display time, show waiting prompt
            if oled:
                oled_show_text(oled, ["Press Button to Scan", "Waiting...", "", "Locked"]) 

            # Wait for either edge (press or release) to count as active
            if GPIO is not None:
                print("Waiting for button edge to start unlock scan...")
                button_seen = wait_for_button_edge(BUTTON_PIN, timeout=None)
            else:
                # In headless/no-GPIO mode, proceed immediately
                print("No GPIO available, proceeding to scan unlock code")
                button_seen = True

            if not button_seen:
                print("No button event detected; returning to READY.")
                oled_clear(oled)
                if os.environ.get("HEADLESS", "0") != "1":
                    try:
                        cv2.destroyWindow("Pickup QR")
                    except Exception:
                        pass
                continue

            # SCANNING_PICKUP_CODE: scan for the pickup code and verify
            if oled:
                oled_show_text(oled, ["Scanning unlock code", ""]) 
            state = SystemState.SCANNING_PICKUP_CODE
            print("State:", state)

            def pickup_predicate(s: str) -> bool:
                decoded = extract_pickup_code(s)
                if decoded is not None:
                    decoded = decoded.strip()
                pk = pickup_code.strip() if pickup_code is not None else None
                ok = decoded is not None and (decoded == pk or decoded == MASTER_CODE)
                if not ok and decoded is not None:
                    print("Invalid pickup code scanned. Try again.")
                return ok

            scanned_pickup_raw = scan_loop(
                camera,
                status_text="Scan PICKUP QR (base64 of 4-digit code)",
                predicate=pickup_predicate,
                oled=oled,
            )

            if not scanned_pickup_raw:
                print("Canceled during pickup code scan. Returning to READY.")
                oled_clear(oled)
                continue

            # OPENED: unlock and allow recipient to remove package
            state = SystemState.OPENED
            print("State:", state, "- Code verified! UNLOCKING box...")
            # Clear persisted code now that it's been used
            try:
                clear_persisted_code()
            except Exception:
                pass
            solenoid.unlock()
            if oled:
                oled_show_text(oled, ["Unlocked", ""]) 
            # Give recipient time to open and remove parcel
            time.sleep(3)
            print("Resetting system to READY (box remains UNLOCKED until next cycle).")
            oled_clear(oled)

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
