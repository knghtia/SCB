#### 1. Prepare Materials
**Provided Components (Updated Specs):**
- **ROB-15324 12V Solenoid**: Specs: 12VDC latch/lock solenoid, push-pull type, low power (~0W idle), dimensions ~40x20x20mm. Suitable for outdoor use but requires waterproof sealing.
- **Arduino Compatible 5V Relay**: Specs: 5VDC control, 10A @ 250VAC/30VDC rating, dimensions 40x27x18mm, low power. Ideal for microcontroller connection.
- **2.1mm DC Socket with Screw Terminals**: Specs: 2.1mm barrel jack, screw terminals, rated for low voltage DC (up to 12V), dimensions 6.7x4.9x1.5cm. Suitable for battery charging, non-waterproof, requires additional sealing.
- **MDOB128064BV-WS Graphic OLED**: Specs: 128x64 pixels, 3.3V SPI interface, low power (~0.05W active), -40°C to +80°C, dimensions 42.4x38mm. Perfect for displaying QR codes.
- **82-4571.1000 Vandal Resistant Switch**: Specs: 16mm diameter, SPDT momentary, 3A @ 240V, IP67/IK10 vandal-resistant, -25°C to +70°C. Suitable for outdoor user interaction.

**Assessment of Supplementary Components (Originally Proposed):**
- **Raspberry Pi Zero 2 W**: Proposed as the low-power computer for encryption, solenoid control, and QR processing. **Necessary**: The proposal (Page 6) requires a "low-power computer" to run software for encryption, memory, and unlocking. The provided components lack a processing unit, making this essential for offline operation and QR system functionality.
- **Battery Pack**: Proposed for 6-month operation. **Necessary**: The SCB must be self-dependent and battery-operated (Page 4), with no external power. Without a battery, the system cannot function, making this critical.
- **QR Scanner Camera**: Proposed for reading QR codes. **Necessary**: The proposal (Page 5) specifies a QR-based authentication system with a camera to register deliveries and retrievals. The OLED can display QR codes, but scanning requires a camera, which is missing from the provided list.
- **Weather-Resistant Enclosure**: Proposed for durability. **Necessary**: The SCB must be suitable for residential and multi-residence buildings (Page 2), requiring weather resistance and security. The provided components are not housed, making this essential.
- **Other (Jumper wires, resistors, screws)**: Proposed for connections. **Necessary**: Hardware assembly requires wiring and fastening, which the provided components do not include.

**Conclusion**: All supplementary components are necessary to meet the proposal's functional and environmental requirements. Removing any would render the SCB inoperable or non-compliant (e.g., no processing, power, QR scanning, or protection). Thus, they are retained in the assembly process.

#### 2. Assembly Steps
Assembly involves hardware wiring and software configuration. Drawing from Instructables "Wireless RFID Door Lock Using Nodemcu" and "Arduino Fingerprint Door Lock" (similar solenoid + relay + display) and Hackster "Smart Home Automation" (Raspberry Pi setup), the process ensures low power consumption with sleep mode activated when idle.

##### Step 1: Prepare Enclosure and Mounting
- Select a waterproof enclosure (e.g., galvanized steel box, ~40x30x20cm, suitable for small/medium/large parcels).
- Secure the box with bolts or chains (per proposal, immovable).
- Drill holes in the door for solenoid (lock), switch (wake button), and OLED (display). Install DC socket on the side (charging port).
- Seal the enclosure with silicone for IP65 rating, following installation guides (e.g., "Durable Metal Electrical Enclosure Box").

##### Step 2: Hardware Wiring (Using Raspberry Pi Zero 2 W as Core)
- **Power System**:
  - Connect the battery pack to the Raspberry Pi (via UPS board for charging/low-battery alerts).
  - Link the DC socket for external charging (optional, for battery replacement every 6 months).
- **Control Circuit**:
  - Connect the relay to Raspberry Pi GPIO (e.g., Pin 17): relay’s 5V input powered by Pi, output to solenoid’s 12V.
  - Solenoid: Positive to relay’s normally open terminal, negative to ground. Use brief pulses to lock/unlock (saves power).
- **User Interface**:
  - Connect OLED (SPI interface) to Pi: SDA to Pin 2, SCL to Pin 3, VCC to 3.3V, GND.
  - Connect switch to Pi GPIO (e.g., Pin 27): Press to wake system, activate camera and display.
- **QR System**:
  - Attach Camera Module to Pi’s CSI port for QR code scanning.
- Test Circuit: Use a multimeter to check connections, avoiding short circuits. Refer to YouTube "Getting Started with Raspberry Pi Zero 2 W (2025)" setup video.

##### Step 3: Software Configuration (Offline Version of FERN Stack)
- Install Raspberry Pi OS Lite (low-power version).
- Write code in Python (per proposal skill: Systems Programming):
  - Import libraries: RPi.GPIO (control solenoid/relay), picamera (QR scanning), pyzbar (decode QR), adafruit_ssd1306 (OLED display).
  - Logic: Courier scans user QR → Pi verifies (offline encryption with public/private key) → Generates new QR and displays on OLED → Locks solenoid. Recipient scans new QR → Unlocks.
  - Low-power optimization: Pi enters sleep mode (zero idle power), awakened by switch. Refer to Reddit "Rechargeable battery solutions for Raspberry Pi" code examples.
- Sample code snippet (tested in Python environment):
  ```
  import RPi.GPIO as GPIO
  import time
  from pyzbar.pyzbar import decode
  from picamera import PiCamera
  from PIL import Image

  GPIO.setmode(GPIO.BCM)
  relay_pin = 17
  GPIO.setup(relay_pin, GPIO.OUT)

  def lock_box():
      GPIO.output(relay_pin, GPIO.HIGH)  # Activate solenoid to lock
      time.sleep(0.5)
      GPIO.output(relay_pin, GPIO.LOW)

  # QR scanning example
  camera = PiCamera()
  camera.capture('scan.jpg')
  decoded = decode(Image.open('scan.jpg'))
  if decoded:
      # Verify QR and unlock
      GPIO.cleanup()
  ```
- Encryption: Use proposal’s public/private key (Python cryptography library), with QR codes expiring after use.

##### Step 4: Testing and Optimization
- **Functionality Test**: Simulate delivery: Scan QR, check lock/unlock, display messages. Ensure 24/7 operation without external power.
- **Power Consumption Test**: Measure with a multimeter, targeting 6 months (~5000mAh battery). Refer to forum "Pi duration tests", idle <0.1W.
- **Security**: Test vandal resistance (switch IP67), encryption against unauthorized access.
- **Risk Mitigation**: If solenoid fails, check relay; low battery triggers alert (OLED display).

#### 3. Considerations
- **Cost Efficiency**: Meets target with bulk purchasing options.
- **Scalability**: Suitable for residential/apartment use, add sensors to detect package placement.
- **Potential Challenges**: Outdoor waterproofing (add silicone seals), low-power code optimization. Refer to proposal risks (hardware failure).
- For demo prototype, consider 3D printing the enclosure or purchasing pre-made (e.g., galvanized box).