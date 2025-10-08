# Smart Courier Box — setup

This folder contains an installer for deploying the Python `py/` application to a Raspberry Pi (Debian-based).

Prerequisites
- A Raspberry Pi running a Debian-based OS (Raspberry Pi OS / Debian) with network access.
- Root access (use sudo) to install apt packages and enable systemd services.
- A camera available as `/dev/video0` (the systemd unit waits for this device before starting).

Quick install
1. Copy the /py folder to your Raspberry Pi.
2. Open a terminal and run:

```bash
cd /path/to/py/setup
sudo sh install.sh
```

The script will:
- install required system packages via apt
- create `/opt/smart-courier-box` and copy `py/` contents there
- create a Python virtualenv and install packages from `setup/requirements.txt`
- install and enable a `systemd` service named `smart-courier-box` which runs the app on boot

Verify
- Check service status: `sudo systemctl status smart-courier-box`
- View logs: `sudo journalctl -u smart-courier-box -f`

Uninstall (manual)
- Disable and stop the service: `sudo systemctl disable --now smart-courier-box`
- Remove service file: `sudo rm /etc/systemd/system/smart-courier-box.service && sudo systemctl daemon-reload`
- Remove installed files: `sudo rm -rf /opt/smart-courier-box`

Notes
- The service runs as the `pi` user by default. Edit `/etc/systemd/system/smart-courier-box.service` if you need a different user.
- If you want GUI preview windows, set `HEADLESS=0` in the service or run the app manually from the venv.

Offline installation (no network on Pi)

If your Raspberry Pi will be offline during installation, you can bundle pre-built Python wheels in a "wheelhouse". The installer checks for a `wheelhouse` directory and, if present, installs Python packages from it without contacting PyPI.

How to create a wheelhouse on a machine with network access:

```bash
# on a machine (preferably ARM/Raspberry Pi) with internet access and the same Python version
python3 -m venv /tmp/wenv && /tmp/wenv/bin/pip install --upgrade pip
mkdir /tmp/wheelhouse
/tmp/wenv/bin/pip wheel -r requirements.txt -w /tmp/wheelhouse
# Copy the wheelhouse directory to the repository's py/setup/wheelhouse
rsync -av /tmp/wheelhouse/ /path/to/Smart-Courier-Box/py/setup/wheelhouse/
```

Important notes about wheelhouses and platform compatibility:
- Wheels for many packages (numpy, opencv-python, RPi.GPIO) are platform-specific. Build the wheelhouse on a machine with the same CPU/ABI as the target Pi (ARMv7/ARM64). If you cannot build on ARM, consider using an ARM chroot, QEMU, or a Raspberry Pi to produce compatible wheels.
- Some packages (e.g., RPi.GPIO) are provided via the OS package manager; the installer still installs system packages via `apt` for those native dependencies.
- Do NOT add large binary wheels into the repository history. Copy the `wheelhouse` folder onto the device at installation time (USB drive, rsync over local network, or include it in your deployment image).

Using the wheelhouse during install
- Place the wheelhouse at `py/setup/wheelhouse` before running `install.sh`, or put a `wheelhouse` next to `install.sh` (the installer will copy it to the install location). The installer will detect it and run `pip install --no-index --find-links wheelhouse -r requirements.txt`.

