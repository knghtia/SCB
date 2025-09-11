#!/usr/bin/env python3
# Quick test harness for the minimal CPython SH1107 driver port.

import argparse
import time
from sh1107_driver_port import SH1107_I2C


def parse_args():
    ap = argparse.ArgumentParser(description="Test SH1107_I2C minimal CPython port")
    ap.add_argument('--addr', type=lambda x: int(x, 0), default=0x3C, help='I2C address (0x3C or 0x3D)')
    ap.add_argument('--rotate', type=int, default=0, choices=[0, 180], help='Rotation (0 or 180)')
    ap.add_argument('--invert', action='store_true', help='Invert after init')
    ap.add_argument('--contrast', type=lambda x: int(x, 0), default=0x8F, help='Contrast 0-255 (e.g. 0xFF for max)')
    ap.add_argument('--demo', action='store_true', help='Run builtin pattern demo')
    ap.add_argument('--seq-variant', default='auto', choices=['default','alt','auto'], help='Init sequence variant')
    ap.add_argument('--cmd-delay', type=float, default=0.0, help='Delay (seconds) between command blocks (e.g. 0.002)')
    ap.add_argument('--verbose', action='store_true')
    return ap.parse_args()


def main():
    args = parse_args()
    print(f"Init SH1107 port addr=0x{args.addr:02X} rotate={args.rotate}")
    disp = SH1107_I2C(address=args.addr, rotate=args.rotate, seq_variant=args.seq_variant, cmd_delay=args.cmd_delay, verbose=args.verbose)
    disp.contrast(args.contrast)
    if args.invert:
        disp.invert(True)
    if args.demo:
        disp.demo_pattern()
    else:
        disp.fill(0)
        disp.text("HELLO", 0, 0)
        disp.text("SH1107", 0, 10)
        disp.text("PORT", 0, 20)
        disp.show()
    print("Displayed test pattern. Press Ctrl+C to exit (will power off).")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        pass
    finally:
        disp.close()
        print("Display powered off.")


if __name__ == '__main__':
    main()
