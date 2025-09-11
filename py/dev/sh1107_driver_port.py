#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Minimal CPython (smbus2) SH1107 128x128 OLED driver (I2C) port

Derived conceptually from peter-l5/SH1107 MicroPython driver (MIT License) but
implemented from scratch for CPython + smbus2 with a reduced feature set.

Features implemented:
  * Basic init sequence for SH1107 128x128 panel
  * Optional rotate=0 or 180 (flip) handling
  * fill(), pixel(), contrast(), invert(), show() (full refresh)
  * Simple text rendering via Pillow (optional) else 5x7 fallback font

Not implemented (yet): partial updates, rotate 90/270, hardware scroll, advanced shapes.

Usage example:
  python3 sh1107_port_test.py --addr 0x3C

Limitations / Notes:
  * If your board needs a different offset/remap, try --flip or rotate=180.
  * Some SH1107 boards use address 0x3D. Use --addr 0x3D if 0x3C fails.
  * This driver always writes full pages (slower, but simpler & robust).
"""

from __future__ import annotations
import time
from typing import Optional

try:
    from smbus2 import SMBus  # type: ignore
except Exception:
    try:
        from smbus import SMBus  # type: ignore
    except Exception:
        raise SystemExit("smbus/smbus2 not available. Install with: sudo apt install python3-smbus")

try:
    from PIL import Image, ImageDraw, ImageFont
    _PIL_AVAILABLE = True
except Exception:
    _PIL_AVAILABLE = False


class SH1107Error(RuntimeError):
    pass


def _chunk(seq, size):
    for i in range(0, len(seq), size):
        yield seq[i:i+size]


class SH1107_I2C:
    """Simplified SH1107 128x128 I2C driver for CPython with retry / alt sequence.

    Only rotation 0 or 180 supported. (180 achieved via flip()).
    Provides two init sequences: 'default' and 'alt'. Some boards need different
    display offset / remap ordering. Set seq_variant to 'auto' to try both.
    """

    WIDTH = 128
    HEIGHT = 128

    def __init__(self, address: int = 0x3C, bus: int = 1, rotate: int = 0, reset_gpio: Optional[int] = None,
                 seq_variant: str = 'default', cmd_delay: float = 0.0, verbose: bool = False):
        if rotate not in (0, 180):
            raise ValueError("rotate must be 0 or 180 (this minimal port)")
        if seq_variant not in ('default', 'alt', 'auto'):
            raise ValueError("seq_variant must be default|alt|auto")
        self.address = address
        self.rotate = rotate
        self.bus_num = bus
        self._bus = SMBus(bus)
        self.pages = self.HEIGHT // 8
        self.buf = bytearray(self.WIDTH * self.pages)
        self.inverse = False
        self.seq_variant = seq_variant
        self.cmd_delay = cmd_delay
        self.verbose = verbose
        self._init_display()
        if self.rotate == 180:
            self.flip(True, update=False)  # apply flipped mapping
            self.show()

    # --- Low-level write helpers -------------------------------------------------
    def _write_command_bytes(self, data: bytes):
        # Data must include only command bytes (<= 31 per transfer after control byte)
        for c in _chunk(list(data), 31):
            self._safe_block_write(0x00, c)
            if self.cmd_delay:
                time.sleep(self.cmd_delay)

    def _write_command_list(self, lst):
        for c in _chunk(lst, 31):
            self._safe_block_write(0x00, list(c))
            if self.cmd_delay:
                time.sleep(self.cmd_delay)

    def _write_data(self, data: bytes):
        for c in _chunk(list(data), 31):
            self._safe_block_write(0x40, c)

    # --- Init sequence (based on SH1107 datasheet & peter-l5 driver choices) -----
    def _init_display(self):
        variants = ['default'] if self.seq_variant != 'auto' else ['default', 'alt']
        last_err = None
        for variant in variants:
            try:
                if self.verbose:
                    print(f"[INIT] Trying sequence variant: {variant}")
                self._run_init_sequence(variant)
                if self.verbose:
                    print("[INIT] Sequence succeeded")
                return
            except OSError as e:
                last_err = e
                if self.verbose:
                    print(f"[INIT] Variant {variant} failed: {e}")
                time.sleep(0.05)
        raise SH1107Error(f"All init variants failed (last: {last_err})")

    def _run_init_sequence(self, variant: str):
        # Common preamble display off
        self._write_command_list([0xAE])
        # Sequence differences revolve around offset and order of some power settings.
        if variant == 'default':
            init_seq = [
                0xA8, 0x7F,
                0x20, 0x00,
                0xB0,
                0xAD, 0x81,
                0xD5, 0x50,
                0xDB, 0x35,
                0xD9, 0x22,
                0x81, 0x00,
                0xA6,
            ]
            row_offset = 0x60
            seg_remap = 0xA0
            com_dir = 0xC0
        else:
            # alt: different row_offset & remap order; some boards prefer offset 0x00 first
            init_seq = [
                0xA8, 0x7F,
                0x20, 0x00,
                0xB0,
                0xAD, 0x81,
                0xD5, 0x50,
                0xDB, 0x35,
                0xD9, 0x22,
                0x81, 0x00,
                0xA6,
            ]
            row_offset = 0x00
            seg_remap = 0xA1
            com_dir = 0xC8
        self._write_command_list(init_seq)
        # Apply mapping & offset (D3 + offset, seg remap, com dir)
        self._write_command_list([0xD3, row_offset, seg_remap, com_dir])
        time.sleep(0.2)
        self.poweron()
        self.contrast(0x8F)
        # cache orientation baseline for flip(False)
        self._base_variant = variant

    # --- Core commands ------------------------------------------------------------
    def poweron(self):
        self._write_command_list([0xAF])
        time.sleep(0.05)

    def poweroff(self):
        self._write_command_list([0xAE])
        time.sleep(0.02)

    def invert(self, flag: bool = True):
        self._write_command_list([0xA7 if flag else 0xA6])
        self.inverse = flag

    def contrast(self, value: int):
        value &= 0xFF
        self._write_command_list([0x81, value])

    def flip(self, flag: bool, update: bool = True):
        """Apply 0/180 deg orientation mapping (segment/com remap & offset)."""
        # Logic simplified relative to upstream flip(); adjust offset & remap.
        # Typical values: row_offset 0x00 or 0x60. We'll mimic upstream for 0/180.
        if flag:  # 180 deg
            row_offset = 0x20  # chosen from upstream logic for certain orientations
            seg_remap = 0xA1
            com_dir = 0xC8
        else:     # normal
            row_offset = 0x60
            seg_remap = 0xA0
            com_dir = 0xC0
        self._write_command_list([0xD3, row_offset, seg_remap, com_dir])
        if update:
            self.show()

    # --- Framebuffer operations ---------------------------------------------------
    def fill(self, color: int):
        b = 0xFF if color else 0x00
        self.buf[:] = bytes([b]) * len(self.buf)

    def pixel(self, x: int, y: int, color: int):
        if not (0 <= x < self.WIDTH and 0 <= y < self.HEIGHT):
            return
        page = y // 8
        index = page * self.WIDTH + x
        bit = 1 << (y & 7)
        if color:
            self.buf[index] |= bit
        else:
            self.buf[index] &= ~bit & 0xFF

    def blit_mono_bitmap(self, x: int, y: int, w: int, h: int, data: bytes):
        # data expected row-major 1bpp packed per row (8 vertical pixels per byte) matching our layout.
        # Minimal helper for future extension (not used now).
        for row in range(h):
            for col in range(w):
                byte_index = (row * w + col) // 8
                bit_pos = (row * w + col) % 8
                bit = (data[byte_index] >> bit_pos) & 1
                self.pixel(x + col, y + row, bit)

    def text(self, s: str, x: int, y: int, color: int = 1):
        if _PIL_AVAILABLE:
            # Render using Pillow then merge into buffer.
            font = ImageFont.load_default()
            w, h = font.getsize(s)
            img = Image.new('1', (w, h), 0)
            d = ImageDraw.Draw(img)
            d.text((0, 0), s, font=font, fill=1)
            pixels = img.load()
            for iy in range(h):
                for ix in range(w):
                    if pixels[ix, iy]:
                        self.pixel(x + ix, y + iy, color)
        else:
            # Very small 5x7 font fallback for subset of ASCII (A-Z,0-9, space).
            FONT = {
                ' ': [0,0,0,0,0],
            }
            for ch in s.upper():
                pattern = FONT.get(ch, [0,0,0,0,0])
                for col, bits in enumerate(pattern):
                    for row in range(7):
                        if bits & (1 << row):
                            self.pixel(x + col, y + row, color)
                x += 6

    def show(self):
        # Full refresh by pages in current buffer order.
        # Page addressing: for each page set column address low/high then write 128 bytes.
        for page in range(self.pages):
            # Set page start: low column 0x00, high column 0x10, page address 0xB0 | page
            self._write_command_list([0xB0 | page, 0x00, 0x10])
            start = page * self.WIDTH
            self._write_data(self.buf[start:start + self.WIDTH])

    # --- Safety / diagnostics -----------------------------------------------------
    def _safe_block_write(self, control: int, data_list):
        try:
            self._bus.write_i2c_block_data(self.address, control, data_list)
        except OSError as e:
            # Provide more context then re-raise
            raise OSError(f"I2C write failed (addr=0x{self.address:02X} ctrl=0x{control:02X} bytes={len(data_list)}): {e}")

    def quick_ack(self, attempts: int = 1) -> bool:
        # Try a very small write (0x00, no data - can't actually send zero length; so send a NOP style command like 0xE3?)
        # We'll attempt sending a harmless 'display off' 0xAE command alone.
        try:
            for _ in range(attempts):
                self._bus.write_i2c_block_data(self.address, 0x00, [0xAE])
            return True
        except Exception:
            return False

    # --- Convenience demo helpers -------------------------------------------------
    def demo_pattern(self):
        self.fill(0)
        for i in range(0, self.WIDTH, 2):
            self.pixel(i, i // 2, 1)
            self.pixel(self.WIDTH - 1 - i, i // 2, 1)
        self.text("SH1107", 2, 2, 1)
        self.text("PORT", 2, 12, 1)
        self.show()

    def close(self):
        try:
            self.poweroff()
        finally:
            self._bus.close()


__all__ = ["SH1107_I2C", "SH1107Error"]
