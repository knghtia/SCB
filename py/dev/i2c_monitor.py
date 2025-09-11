"""I2C Presence Monitor

Continuously watches for a target I2C address (default 0x3C) appearing / disappearing
and logs timestamped transitions. Helps diagnose intermittent OLED issues (e.g. SH1107
128x128 panel dropping off the bus).

Usage:
  python3 i2c_monitor.py                # monitor 0x3C on bus 1
  python3 i2c_monitor.py --addr 0x3C --interval 0.2 --log drops.log

Install dependency if needed:
  pip install smbus2

Stop with Ctrl+C.
"""

from __future__ import annotations
import argparse
import time
import datetime as dt
from typing import Optional

try:
    try:
        from smbus2 import SMBus
    except Exception:
        from smbus import SMBus  # type: ignore
    SMBUS_OK = True
except Exception:
    SMBUS_OK = False


def present(bus: SMBus, addr: int) -> bool:
    try:
        bus.write_quick(addr)
        return True
    except Exception:
        return False


def main():
    p = argparse.ArgumentParser(description="Monitor presence of an I2C address")
    p.add_argument('--bus', type=int, default=1, help='I2C bus number (default 1)')
    p.add_argument('--addr', type=lambda x: int(x, 0), default=0x3C, help='I2C address to watch (hex)')
    p.add_argument('--interval', type=float, default=0.5, help='Poll interval seconds')
    p.add_argument('--log', help='Optional file to append transition events')
    p.add_argument('--beep', action='store_true', help='Emit bell on disappearance')
    args = p.parse_args()

    if not SMBUS_OK:
        print('smbus/smbus2 not installed. Install with: pip install smbus2')
        return

    last_state: Optional[bool] = None
    miss_streak = 0
    hit_streak = 0

    def record(msg: str):
        stamp = dt.datetime.now().isoformat(timespec='seconds')
        line = f"{stamp} {msg}"
        print(line)
        if args.log:
            with open(args.log, 'a', encoding='utf-8') as f:
                f.write(line + '\n')

    with SMBus(args.bus) as bus:
        record(f"Monitoring I2C bus {args.bus} for address 0x{args.addr:02X} interval={args.interval}s")
        try:
            while True:
                state = present(bus, args.addr)
                if state:
                    hit_streak += 1
                    miss_streak = 0
                else:
                    miss_streak += 1
                    hit_streak = 0

                if last_state is None:
                    last_state = state
                elif state != last_state:
                    if state:
                        record(f"APPEARED (after {miss_streak} consecutive misses)")
                    else:
                        record(f"DISAPPEARED (after {hit_streak} consecutive hits)")
                        if args.beep:
                            print('\a', end='')  # terminal bell
                    last_state = state

                # Periodic heartbeat every 60s with current streak info
                if (time.time() % 60) < args.interval:
                    record(f"Heartbeat: state={'present' if state else 'absent'} hits={hit_streak} misses={miss_streak}")

                time.sleep(args.interval)
        except KeyboardInterrupt:
            record('Stopped.')


if __name__ == '__main__':
    main()
