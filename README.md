# TDT Lledoner - LG webOS TV Hello World

A starter application tailored for LG webOS Smart TVs with 10-foot UI styling, remote control (D-pad & Magic Remote) navigation, and lifecycle handling.

---

## 📁 Project Structure

```text
tdt_lledoner/
├── appinfo.json      # webOS app metadata (ID, version, icons, resolution)
├── index.html        # Main TV UI layout
├── css/
│   └── style.css     # 1080p Smart TV styles & focus indicators
├── js/
│   └── app.js        # Controller & remote key listeners (Back, D-Pad, OK)
├── icon.png          # App launcher icon (80x80)
├── largeIcon.png     # App store / banner icon (130x130)
└── README.md         # Setup and deployment instructions
```

---

## 🛠️ Step 1: Install webOS CLI on Windows

Open your terminal (PowerShell or Command Prompt) and install the official webOS CLI globally:

```powershell
npm install -g @webos-tools/cli
```

Verify that the CLI is available:

```powershell
ares -V
```

---

## 📺 Step 2: Set Up Developer Mode on your LG TV

1. **Connect both devices to the same network**: Make sure your PC and your LG TV are on the same Wi-Fi or wired local network.
2. **Install Developer Mode App**:
   - On your LG TV, open the **Apps / LG Content Store**.
   - Search for **Developer Mode** and install the app.
3. **Log in**:
   - Open the Developer Mode app and log in using your LG Developer account (free to create at [developer.lge.com](https://developer.lge.com)).
4. **Enable Developer Mode**:
   - Switch **Dev Mode Status** to **ON**.
   - Switch **Key Server** to **ON** (this enables SSH key exchange).
5. **Take note of TV info**:
   - **IP Address** (e.g. `192.168.1.150`)
   - **Passphrase** (6-character code shown on screen)
   - Port is `9922` by default.

---

## 🔗 Step 3: Register your TV in webOS CLI

On your PC terminal, add your TV to the CLI target list:

### Option A: Interactive setup
Run:
```powershell
ares-setup-device
```
Follow the prompts:
- **Device Name**: `lgtv` (or any nickname)
- **IP Address**: Enter your TV's IP address
- **Port**: `9922`
- **Username**: `prisoner`
- Enter the 6-character **Passphrase** shown on the TV screen.

### Option B: Quick CLI setup
```powershell
# 1. Fetch TV SSH key
curl.exe -o "$HOME\.ssh\webos_rsa" http://<TV_IP>:9991/webos_rsa

# 2. Add device
ares-setup-device -a lgtv -i "username=prisoner" -i "privatekey=$HOME\.ssh\webos_rsa" -i "passphrase=<TV_PASSPHRASE>" -i "host=<TV_IP>" -i "port=9922"
```

Verify the connection:
```powershell
ares-device-info -d lgtv
```

---

## 🚀 Step 4: Package, Install, and Launch

From this directory (`C:\CSDrive\Documentos\Desarrollo\tdt_lledoner`):

### 1. Package the App
```powershell
ares-package .
```
This produces an installer package: `com.tdt.lledoner_1.0.0_all.ipk`.

### 2. Install on the TV
```powershell
ares-install com.tdt.lledoner_1.0.0_all.ipk -d lgtv
```

### 3. Launch the App
```powershell
ares-launch com.tdt.lledoner -d lgtv
```

### 4. Live Inspector / Debugger (Chrome DevTools)
To debug or view console logs from your TV live on your PC browser:
```powershell
ares-inspect -a com.tdt.lledoner -d lgtv -o
```
This opens Chrome DevTools attached directly to the webOS WebKit engine on your TV!

---

## 🎮 Remote Control Support

| Remote Button | Action | KeyCode |
|---|---|---|
| **Arrow Left / Right** | Move focus between buttons | `37`, `39` |
| **OK / Wheel Click** | Activate focused button | `13` |
| **Back Button** | Exit or dismiss panel | `461` |
| **Magic Remote Pointer** | Hover and click directly | Mouse events |
