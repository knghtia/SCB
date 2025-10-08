#!/bin/sh
# Smart Courier Box installer for Raspberry Pi (Debian-based)
# Runs as root. Usage: sudo sh install.sh

set -e

PREFIX="/opt/smart-courier-box"
SERVICE_NAME="smart-courier-box.service"
PYTHON_BIN="python3"
VENV_DIR="$PREFIX/venv"

echo "Installing system packages (apt)..."
# Update package lists and install common build deps for OpenCV/pyzbar
apt-get update
apt-get install -y --no-install-recommends \
    ${PYTHON_BIN} ${PYTHON_BIN}-venv ${PYTHON_BIN}-dev build-essential \
    libjpeg-dev libopenjp2-7-dev zlib1g-dev libzbar0 libzbar-dev \
    libatlas-base-dev libblas-dev liblapack-dev libavcodec-dev libavformat-dev libswscale-dev \
    libv4l-dev pkg-config poppler-utils

echo "Creating application directory: $PREFIX"
mkdir -p "$PREFIX"
chown -R root:root "$PREFIX"
chmod 755 "$PREFIX"

echo "Copying application files..."
# Copy the py/ directory contents into /opt/smart-courier-box
rsync -av --delete "$(dirname "$0")/.."/py/ "$PREFIX/" --exclude 'setup'

echo "Creating Python virtual environment..."
${PYTHON_BIN} -m venv "$VENV_DIR"
"$VENV_DIR/bin/pip" install --upgrade pip setuptools wheel

if [ -f "$PREFIX/setup/requirements.txt" ]; then
    echo "Installing Python requirements..."
    # Check for an offline wheelhouse bundled with the setup directory
    WHEELHOUSE_SRC_DIR="$(dirname "$0")/wheelhouse"
    WHEELHOUSE_PREFIX_DIR="$PREFIX/setup/wheelhouse"
    if [ -d "$WHEELHOUSE_PREFIX_DIR" ]; then
        echo "Found wheelhouse at $WHEELHOUSE_PREFIX_DIR — installing from local wheels"
        "$VENV_DIR/bin/pip" install --no-index --find-links "$WHEELHOUSE_PREFIX_DIR" -r "$PREFIX/setup/requirements.txt"
    elif [ -d "$WHEELHOUSE_SRC_DIR" ]; then
        echo "Found wheelhouse at $WHEELHOUSE_SRC_DIR — copying and installing from local wheels"
        mkdir -p "$WHEELHOUSE_PREFIX_DIR"
        cp -a "$WHEELHOUSE_SRC_DIR"/* "$WHEELHOUSE_PREFIX_DIR"/
        "$VENV_DIR/bin/pip" install --no-index --find-links "$WHEELHOUSE_PREFIX_DIR" -r "$PREFIX/setup/requirements.txt"
    else
        echo "No local wheelhouse found — installing from PyPI (network required)"
        "$VENV_DIR/bin/pip" install -r "$PREFIX/setup/requirements.txt"
    fi
else
    echo "Warning: requirements.txt not found in $PREFIX/setup"
fi

echo "Installing systemd service..."
SERVICE_PATH="/etc/systemd/system/$SERVICE_NAME"
cat > "$SERVICE_PATH" <<'SERVICE'
[Unit]
Description=Smart Courier Box (headless)
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=pi
Group=pi
WorkingDirectory=/home/pi
# Wait for /dev/video0 to appear (camera ready) before starting
ExecStartPre=/bin/sh -c 'i=0; while [ ! -e /dev/video0 ] && [ $i -lt 30 ]; do i=$((i+1)); sleep 1; done'
# Run from virtualenv; auto-press Enter to bypass prompt; run headless
ExecStart=/bin/sh -lc 'printf "\\n" | %s/venv/bin/python3 %s/app.py'
Restart=on-failure
RestartSec=2
Environment=HEADLESS=1
Environment=CAM_DEVICE=0
Environment=CAM_WIDTH=640
Environment=CAM_HEIGHT=480
Environment=CAM_CODEC=MJPG
Environment=CAM_FPS=30
Environment=QR_DECODE_EVERY=3
Environment=ACTIVE_LOW=0
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE

# Replace placeholders with actual prefix path
sed -i "s|%s|$PREFIX|g" "$SERVICE_PATH"
sed -i "s|%s|$PREFIX|g" "$SERVICE_PATH"

echo "Reloading systemd, enabling and starting service..."
systemctl daemon-reload
systemctl enable --now "$SERVICE_NAME"

echo "Installer finished. Service status:"
systemctl status --no-pager "$SERVICE_NAME" || true

echo "Done. The application is installed in $PREFIX and will start on boot as the 'pi' user."
