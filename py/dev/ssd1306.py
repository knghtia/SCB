#!/usr/bin/env python3
"""
Simple SSD1306 test derived from Adafruit example `stats.py`.
Draws a static test pattern and updates a dynamic status line (time) so you can
confirm the display is updating.

Usage examples:
  python3 ssd1306_from_stats_test.py
  python3 ssd1306_from_stats_test.py --size 128x32
  python3 ssd1306_from_stats_test.py --i2c-address 0x3C

This script uses the legacy Adafruit_Python_SSD1306 library (same API as the
example). That library provides classes `SSD1306_128_32` and `SSD1306_128_64`.
Make sure that library is installed and working on the Pi.
"""
from __future__ import annotations
import time
import argparse
import sys
from PIL import Image, ImageDraw, ImageFont

try:
    import Adafruit_GPIO.SPI as SPI  # noqa: F401
    import Adafruit_SSD1306
except Exception as e:
    print("Missing Adafruit SSD1306 library. Install with: pip3 install Adafruit-SSD1306 or use the packaged driver.")
    raise

# Default Raspberry Pi I2C reset pin (unused on many modules)
RST = None


def parse_args():
    p = argparse.ArgumentParser(description="SSD1306 quick test (derived from Adafruit stats example)")
    p.add_argument('--i2c-address', type=lambda x: int(x, 0), default=0x3C, help='I2C address (default 0x3C)')
    p.add_argument('--size', default='128x64', help='Display size: 128x64 or 128x32 (default 128x64)')
    p.add_argument('--interval', type=float, default=1.0, help='Update interval for the dynamic line (seconds)')
    p.add_argument('--count', type=int, default=0, help='Number of updates (0=infinite)')
    return p.parse_args()


def create_display(width: int, height: int, i2c_address: int):
    """Create and return an Adafruit_SSD1306 display instance for the requested size."""
    if width == 128 and height == 64:
        disp = Adafruit_SSD1306.SSD1306_128_64(rst=RST, i2c_address=i2c_address)
    elif width == 128 and height == 32:
        disp = Adafruit_SSD1306.SSD1306_128_32(rst=RST, i2c_address=i2c_address)
    else:
        raise ValueError("Unsupported display size: {}x{}".format(width, height))

    disp.begin()
    return disp


def main():
    args = parse_args()

    try:
        w, h = (int(x) for x in args.size.lower().split('x'))
    except Exception:
        print("Invalid --size. Use 128x64 or 128x32")
        sys.exit(2)

    print(f"Initializing SSD1306 {w}x{h} @ 0x{args.i2c_address:02X}")

    disp = create_display(w, h, args.i2c_address)

    # Clear display
    disp.clear()
    disp.display()

    # Create image and drawing context
    image = Image.new('1', (w, h))
    draw = ImageDraw.Draw(image)

    # Load default font
    font = ImageFont.load_default()

    # Static elements drawn once
    def draw_static():
        draw.rectangle((0, 0, w - 1, h - 1), outline=0, fill=0)  # clear
        # Outer border
        draw.rectangle((0, 0, w - 1, h - 1), outline=255, fill=0)
        # Diagonal cross
        draw.line((0, 0, w - 1, h - 1), fill=255)
        draw.line((0, h - 1, w - 1, 0), fill=255)
        # Title
        title = f"SSD1306 {w}x{h} Test"
        draw.text((4, 2), title, font=font, fill=255)
        # Small instructions
        draw.text((4, h - 10), "Press Ctrl-C to exit", font=font, fill=255)

    draw_static()

    # Dynamic line position
    dyn_y = 16 if h >= 32 else 12

    count = 0
    try:
        while True:
            # Clear dynamic area
            draw.rectangle((4, dyn_y, w - 5, dyn_y + 10), outline=0, fill=0)
            status = time.strftime("%Y-%m-%d %H:%M:%S")
            draw.text((4, dyn_y), status, font=font, fill=255)

            # Send to display
            disp.image(image)
            disp.display()

            count += 1
            if args.count and count >= args.count:
                break
            time.sleep(max(0.01, args.interval))
    except KeyboardInterrupt:
        print('\nExiting and clearing display...')
    finally:
        # Clear before exit
        disp.clear()
        disp.display()


if __name__ == '__main__':
    main()
