"""Enhanced momentary button test on GPIO16 with stronger noise filtering.

Use when you see phantom/false presses. Adds:
 - Internal pull-up (active LOW wiring expected: button -> GPIO16 & GND)
 - Multi-sample software debounce + minimum stable time
 - Optional secondary verification after initial edge
 - Simple press-length classification (short / long)

Hardware recommendations (apply as needed):
 1. Keep wires short; twist with a ground wire if the run is long.
 2. Add a 0.1uF ceramic capacitor from GPIO16 to GND (close to the pin) for RC filtering.
 3. If still noisy, add an external 10k pull-up to 3.3V to strengthen the line.
 4. Avoid routing alongside motor / relay / high-current lines.

Run:
    python3 button_test.py
Press Ctrl+C to exit.
"""

from __future__ import annotations
import time
import sys
from typing import Deque

try:
    import RPi.GPIO as GPIO  # type: ignore
except ImportError:
    print("ERROR: RPi.GPIO not available. Run on a Raspberry Pi.")
    sys.exit(1)

BUTTON_PIN = 16

# Debounce / filtering parameters (tune these):
SAMPLE_INTERVAL_MS = 5          # Interval between samples during filtering
REQUIRED_STABLE_MS = 30         # Must remain LOW this long to count as a press
POST_PRESS_IGNORE_MS = 120      # Ignore any new press attempts for this cooldown
LONG_PRESS_MS = 600             # Threshold for long press classification


class ButtonFilter:
    def __init__(self, pin: int):
        self.pin = pin
        self._last_press_time = 0.0
        self._press_active = False
        self._press_start_time = 0.0

    def sample_pin(self) -> int:
        return GPIO.input(self.pin)

    def check(self):
        now = time.monotonic() * 1000.0
        level = self.sample_pin()  # 1 = HIGH (idle), 0 = LOW (pressed)

        if not self._press_active:
            # Look for start of potential press (transition to LOW)
            if level == 0 and (now - self._last_press_time) > POST_PRESS_IGNORE_MS:
                if self._confirm_stable_low(now):
                    self._press_active = True
                    self._press_start_time = now
                    self.on_press()
        else:
            # We are in an active press; detect release
            if level == 1:  # went HIGH again => release
                duration = now - self._press_start_time
                self._press_active = False
                self._last_press_time = now
                self.on_release(duration)

    def _confirm_stable_low(self, start_time_ms: float) -> bool:
        """Actively sample for REQUIRED_STABLE_MS to ensure the line stays LOW."""
        end_time = start_time_ms + REQUIRED_STABLE_MS
        while (time.monotonic() * 1000.0) < end_time:
            if self.sample_pin() == 1:
                return False  # Bounced back high
            time.sleep(SAMPLE_INTERVAL_MS / 1000.0)
        # Optional secondary verification pause
        time.sleep(0.002)  # 2ms settle
        return self.sample_pin() == 0

    # Event hooks ---------------------------------------------------------
    def on_press(self):
        print("Button press detected (stable)")

    def on_release(self, duration_ms: float):
        kind = "long" if duration_ms >= LONG_PRESS_MS else "short"
        print(f"Button released ({kind} press ~{int(duration_ms)}ms)")


def setup():
    GPIO.setmode(GPIO.BCM)
    GPIO.setup(BUTTON_PIN, GPIO.IN, pull_up_down=GPIO.PUD_UP)
    print(f"Monitoring GPIO{BUTTON_PIN} with enhanced filtering. Ctrl+C to exit.")


def loop():
    filt = ButtonFilter(BUTTON_PIN)
    try:
        while True:
            filt.check()
            # Base polling interval (fast enough for responsiveness)
            time.sleep(0.005)  # 5ms
    except KeyboardInterrupt:
        pass
    finally:
        GPIO.cleanup()
        print("Clean exit.")


if __name__ == "__main__":
    setup()
    loop()
