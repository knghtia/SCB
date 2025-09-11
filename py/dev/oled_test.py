#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Dedicated SH1107 128x128 OLED Test (enhanced)

Assumes the display is now stably visible at I2C address (default 0x3C) on bus 1.
Provides adjustable display offset and segment/com scan remap options because
different SH1107 boards use varying defaults (some need offset 0x60, others 0x00).

Usage examples:
  python3 oled_sh1107_test.py
  python3 oled_sh1107_test.py --addr 0x3C --offset 0x60
  python3 oled_sh1107_test.py --invert
  python3 oled_sh1107_test.py --contrast 0xFF --scroll

If you see only a partial image or nothing, try toggling --seg-remap / --com-remap
and adjusting --offset between 0x00 and 0x60.
"""

from __future__ import annotations
import argparse
import sys
import time
from typing import Tuple, Optional

try:
    # Prefer smbus2 for pre-checks; fall back silently.
    from smbus2 import SMBus  # type: ignore
    _SMBUS_AVAILABLE = True
except Exception:
    try:
        from smbus import SMBus  # type: ignore
        _SMBUS_AVAILABLE = True
    except Exception:
        _SMBUS_AVAILABLE = False

try:
    from luma.core.interface.serial import i2c
    from luma.oled.device import sh1107
    from luma.core.render import canvas
except Exception as e:
    print("Missing luma.oled. Install with: pip install luma.oled")
    raise SystemExit(1)

try:
    from PIL import ImageFont
    FONT = ImageFont.load_default()
except Exception:
    FONT = None


def _ack_present(addr: int, attempts: int = 3, delay: float = 0.01, verbose: bool = False) -> bool:
    """Quick address ACK probe before full driver init."""
    if not _SMBUS_AVAILABLE:
        return True  # cannot pre-check, assume true
    try:
        with SMBus(1) as bus:
            for i in range(attempts):
                try:
                    bus.write_quick(addr)
                    return True
                except Exception as e:
                    if verbose:
                        print(f"Pre-check attempt {i+1} failed: {e}")
                    time.sleep(delay)
    except Exception as e:
        if verbose:
            print("SMBus open failed for pre-check:", e)
    return False


def init_device(addr: int, offset: int, seg_remap: bool, com_remap: bool, contrast: int, verbose: bool, bus_speed: Optional[int]):
    serial_kwargs = dict(port=1, address=addr)
    serial = None
    if bus_speed:
        # Try newer luma signature first
        try:
            serial = i2c(bus_speed_hz=bus_speed, **serial_kwargs)
            if verbose:
                print(f"Opened I2C with custom speed {bus_speed}Hz")
        except TypeError:
            if verbose:
                print("bus_speed_hz not supported by installed luma; falling back to default speed")
        except Exception as e:
            if verbose:
                print("Failed to open I2C with custom speed:", e)
    if serial is None:
        serial = i2c(**serial_kwargs)
    dev = sh1107(serial)  # luma sets up defaults; we'll override with raw commands if needed

    # Build a small sequence to adjust mapping & offset.
    # Control bytes: luma handles them internally via command() method.
    # SH1107 relevant commands:
    #  0xA0/0xA1 Segment remap
    #  0xC0/0xC8 COM scan direction
    #  0xD3 Display offset (value)
    #  Contrast: 0x81 <val>
    cmds = []
    cmds.append(0xAE)  # display off while configuring
    cmds.extend([0x81, contrast & 0xFF])
    cmds.append(0xA1 if seg_remap else 0xA0)
    cmds.append(0xC8 if com_remap else 0xC0)
    cmds.extend([0xD3, offset & 0x7F])
    cmds.append(0xA6)  # normal display
    cmds.append(0xAF)  # display on

    if verbose:
        print("Sending config commands:", ' '.join(f"0x{x:02X}" for x in cmds))
    for c in cmds:
        try:
            dev._device.command(c)  # type: ignore (access underlying luma device)
        except Exception:
            # Fallback if protected; luma's sh1107 typically exposes .command
            if hasattr(dev, 'command'):
                dev.command(c)  # type: ignore
            else:
                raise

    return dev


def draw_test(dev, invert: bool, label: str):
    with canvas(dev) as draw:
        w, h = dev.width, dev.height
        draw.rectangle((0, 0, w - 1, h - 1), outline=255, fill=0)
        draw.line((0, 0, w - 1, h - 1), fill=255)
        draw.line((0, h - 1, w - 1, 0), fill=255)
        if FONT:
            draw.text((4, 4), "SH1107", font=FONT, fill=255)
            draw.text((4, 18), label, font=FONT, fill=255)
            draw.text((4, h - 12), f"{w}x{h}", font=FONT, fill=255)
    if invert:
        # Inversion: simplest by issuing 0xA7 (invert) or 0xA6 (normal)
        try:
            dev.command(0xA7)
        except Exception:
            dev._device.command(0xA7)  # type: ignore


def scroll_demo(dev, seconds: int = 6):
    # Simple vertical scroll by changing offset register 0xD3
    start = time.time()
    pos = 0
    while time.time() - start < seconds:
        try:
            dev.command(0xD3)
            dev.command(pos & 0x7F)
        except Exception:
            dev._device.command(0xD3)  # type: ignore
            dev._device.command(pos & 0x7F)  # type: ignore
        pos = (pos + 1) % 128
        time.sleep(0.05)
        

# ===== Raw I2C direct sequences (bypass luma) =====
def raw_i2c_sequence(controller: str, addr: int, variant: str, verbose: bool, rst_pin: Optional[int] = None):
    if not _SMBUS_AVAILABLE:
        print("smbus/smbus2 not available; cannot use --raw mode")
        return 2
    try:
        import RPi.GPIO as GPIO  # optional reset control
        gpio_ok = True
    except Exception:
        gpio_ok = False

    if rst_pin is not None and gpio_ok:
        try:
            GPIO.setmode(GPIO.BCM)
            GPIO.setup(rst_pin, GPIO.OUT, initial=GPIO.HIGH)
            if verbose: print(f"[RAW] Pulsing RST GPIO{rst_pin}")
            GPIO.output(rst_pin, GPIO.LOW); time.sleep(0.02)
            GPIO.output(rst_pin, GPIO.HIGH); time.sleep(0.05)
        except Exception as e:
            print("[RAW] Reset pin control failed:", e)

    def seq_sh1107(style: str):
        if style == 'alt':
            return [0xAE,0xA1,0xC0,0xA8,0x7F,0xD3,0x00,0xDC,0x00,0x81,0xFF,0xAD,0x8B,0xD9,0x3F,0xDB,0x35,0xA4,0xA6,0xAF]
        # default
        return [0xAE,0xA0,0xC8,0xA8,0x7F,0xD3,0x60,0xDC,0x00,0x81,0x8F,0xAD,0x8A,0xD9,0x1F,0xDB,0x35,0xA4,0xA6,0xAF]

    def seq_ssd1327():
        return [0xAE,0x15,0x00,0x7F,0x75,0x00,0x7F,0x81,0x80,0xA0,0x46,0xA1,0x00,0xA2,0x00,0xA4,0xAF]

    def seq_ssd1306():
        return [0xAE,0x20,0x00,0xD5,0x80,0xA8,0x3F,0xD3,0x00,0x40,0x8D,0x14,0xA1,0xC8,0xDA,0x12,0x81,0x8F,0xD9,0xF1,0xDB,0x40,0xA4,0xA6,0xAF]

    with SMBus(1) as bus:  # type: ignore
        def send(seq):
            for c in seq:
                bus.write_i2c_block_data(addr,0x00,[c])
        def fill_sh1107():
            for page in range(16):
                bus.write_i2c_block_data(addr,0x00,[0xB0+page,0x00,0x10])
                pattern=[0xAA if page%2==0 else 0x55]*16
                for _ in range(0,128,16):
                    bus.write_i2c_block_data(addr,0x40,pattern)
        def fill_ssd1327():
            for row in range(128):
                line=[0xF0 if row%2==0 else 0x0F]*64
                for i in range(0,len(line),16):
                    bus.write_i2c_block_data(addr,0x40,line[i:i+16])
        def fill_ssd1306():
            for page in range(8):
                bus.write_i2c_block_data(addr,0x00,[0xB0+page,0x00,0x10])
                pattern=[0xFF if page%2==0 else 0x00]*16
                for _ in range(0,128,16):
                    bus.write_i2c_block_data(addr,0x40,pattern)

        try:
            if controller == 'sh1107':
                if variant == 'auto':
                    print('[RAW] SH1107 default sequence...')
                    send(seq_sh1107('default')); fill_sh1107(); time.sleep(0.4)
                    print('[RAW] SH1107 alt sequence...')
                    send(seq_sh1107('alt')); fill_sh1107()
                else:
                    send(seq_sh1107('alt' if variant=='alt' else 'default')); fill_sh1107()
            elif controller == 'ssd1327':
                send(seq_ssd1327()); fill_ssd1327()
            elif controller == 'ssd1306':
                send(seq_ssd1306()); fill_ssd1306()
            else:
                print('Unsupported controller in raw mode')
                return 2
            print('[RAW] Pattern sent; check display.')
            return 0
        except OSError as e:
            print('[RAW] I/O error:', e)
            return 1
        except Exception as e:
            print('[RAW] Unexpected failure:', e)
            return 1


def parse_args():
    ap = argparse.ArgumentParser(description="SH1107 128x128 OLED test (with pre-check & speed control)")
    ap.add_argument('--addr', type=lambda x: int(x, 0), default=0x3C, help='I2C address (default 0x3C)')
    ap.add_argument('--offset', type=lambda x: int(x, 0), default=0x60, help='Display offset (0x00 or 0x60 common)')
    ap.add_argument('--seg-remap', action='store_true', help='Use segment remap (A1) vs default A0')
    ap.add_argument('--com-remap', action='store_true', help='Use COM remap (C8) vs default C0')
    ap.add_argument('--contrast', type=lambda x: int(x, 0), default=0x7F, help='Contrast 0x00-0xFF')
    ap.add_argument('--invert', action='store_true', help='Invert after drawing test screen')
    ap.add_argument('--scroll', action='store_true', help='Run simple vertical scroll demo')
    ap.add_argument('--verbose', action='store_true', help='Verbose output')
    ap.add_argument('--precheck', action='store_true', help='Perform SMBus ACK test before init')
    ap.add_argument('--slow', action='store_true', help='Alias for --bus-speed 10000 (10kHz)')
    ap.add_argument('--bus-speed', type=int, help='Custom I2C bus speed in Hz (e.g. 10000, 50000, 400000)')
    ap.add_argument('--retry-alt', action='store_true', help='On failure retry with offset flipped (0x00<->0x60) and remaps toggled')
    ap.add_argument('--raw', choices=['sh1107','ssd1306','ssd1327'], help='Bypass luma and send raw init/data')
    ap.add_argument('--raw-variant', default='default', choices=['default','alt','auto'], help='Variant for --raw (auto tries both for sh1107)')
    ap.add_argument('--rst-pin', type=int, help='Optional GPIO for hardware reset in raw mode')
    return ap.parse_args()


def main():
    args = parse_args()
    bus_speed = 10000 if args.slow and not args.bus_speed else args.bus_speed
    print(f"Init SH1107 @0x{args.addr:02X} offset=0x{args.offset:02X} seg_remap={args.seg_remap} com_remap={args.com_remap} contrast=0x{args.contrast:02X} bus_speed={bus_speed or 'default'}")

    if args.precheck:
        if not _ack_present(args.addr, verbose=args.verbose):
            print(f"Address 0x{args.addr:02X} not ACKing (pre-check). Re-scan wiring / power.")
            sys.exit(2)
        elif args.verbose:
            print("Pre-check ACK succeeded.")

    # Raw mode early exit (after optional pre-check)
    if args.raw:
        rc = raw_i2c_sequence(args.raw, args.addr, args.raw_variant, args.verbose, args.rst_pin)
        sys.exit(rc)

    try:
        dev = init_device(args.addr, args.offset, args.seg_remap, args.com_remap, args.contrast, args.verbose, bus_speed)
    except Exception as e:
        print("Primary init failed:", e)
        if args.verbose and bus_speed:
            print("(Hint: your luma.oled version may not support bus_speed_hz; it was auto-fallback)")
        if args.retry_alt:
            alt_offset = 0x00 if args.offset != 0x00 else 0x60
            alt_seg = not args.seg_remap
            alt_com = not args.com_remap
            print(f"Retrying with alt settings offset=0x{alt_offset:02X} seg_remap={alt_seg} com_remap={alt_com}")
            try:
                dev = init_device(args.addr, alt_offset, alt_seg, alt_com, args.contrast, args.verbose, bus_speed)
                args.offset, args.seg_remap, args.com_remap = alt_offset, alt_seg, alt_com
            except Exception as e2:
                print("Alt init failed:", e2)
                # Raw quick probe to confirm device still ACKs
                if _ack_present(args.addr, verbose=args.verbose):
                    print("Device still ACKs address but init failed. Likely unsupported controller variant or hardware fault.")
                else:
                    print("Device no longer ACKs; check power/wiring.")
                sys.exit(1)
        else:
            if _ack_present(args.addr, verbose=args.verbose):
                print("Address ACKs but init failed. Try --retry-alt or raw test script.")
            else:
                print("Address no longer ACKs after failure; check wiring.")
            sys.exit(1)

    label = f"ofs={args.offset:02X}" + (" SR" if args.seg_remap else "") + (" CR" if args.com_remap else "")
    draw_test(dev, args.invert, label)
    if args.scroll:
        scroll_demo(dev)
    print("Done.")


if __name__ == '__main__':
    main()
