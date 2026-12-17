<div align="center">

<img src="assets/banner.png" alt="M5Burner Batch Downloader Banner" width="100%" />

# M5Burner Batch Downloader

**Select and batch-download `.bin` firmwares directly on `burner.m5stack.com` — as individual files or a single ZIP archive.**  
Built for **M5Stack Cardputer-Adv** & **M5Launcher** microSD multi-boot workflows.

[![Release](https://img.shields.io/github/v/release/Undefinedefity/m5burner-batch-downloader?style=flat-square&color=2563eb)](https://github.com/Undefinedefity/m5burner-batch-downloader/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![Chrome Extension](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-002fa7?style=flat-square&logo=googlechrome&logoColor=white)](extension/)
[![Userscript](https://img.shields.io/badge/Userscript-Tampermonkey%20%2F%20GreasyFork-059669?style=flat-square)](userscript/m5burner-batch-downloader.user.js)
[![Python CLI](https://img.shields.io/badge/Python-3.10%2B%20Zero%20Deps-3776ab?style=flat-square&logo=python&logoColor=white)](cli/download_firmwares.py)

[简体中文](README.md) · **English**

</div>

---

## ✨ Why This Project?

The legacy desktop M5Burner app is no longer maintained, and the web portal ([burner.m5stack.com](https://burner.m5stack.com/device/cardputer-adv)) only flashes one firmware at a time over WebSerial without a raw `.bin` download button.

If you run **[M5Launcher](https://github.com/bmorcelli/Launcher)** and want to stock your microSD card with multiple firmwares for offline switching, this repository gives you **three ready-to-use tools**:

* 🧩 **Userscript (Tampermonkey / Violentmonkey / GreasyFork)** — Single-file install across Chrome, Edge, Firefox, and Safari.
* 🌐 **Chrome / Edge Extension (Manifest V3)** — Native browser extension with background concurrent downloading.
* 💻 **Python 3 CLI** — Zero third-party dependencies; search, filter, or mirror the entire `cardputer-adv` catalog from the terminal.

---

## 📸 Preview

<div align="center">
  <img src="assets/preview-ui.png" alt="M5Burner Batch Downloader UI Preview" width="96%" />
  <br />
  <sub>Adds per-card selection checkboxes &amp; quick <code>↓ .bin</code> buttons, plus a floating bottom-right batch toolbar.</sub>
</div>

---

## 🚀 Key Features

* **Two Batch Modes**: Choose between **Pack as ZIP** (one clean `.zip` download) or **Download Individually** (separate `.bin` files).
* **One-Click Card Download**: Every firmware card gets a quick `↓ .bin` button in its top-right corner.
* **Virtualized Scroll Safe**: Works seamlessly with `burner.m5stack.com`'s virtualized React grid (`article.m5-card-flow`)—selections persist across scrolling without accidentally opening card modals.
* **Zero-Dependency ZIP Builder**: Spec-compliant Store-mode ZIP generator with CRC32 checksums and UTF-8 filename flags.
* **FAT32-Safe Filenames**: Automatically strips emojis and filesystem-unsafe characters so M5Launcher reads every file cleanly on microSD.

---

## 📦 Quick Start

### Option 1: Userscript (Recommended)
1. Install [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. One-click install: **[m5burner-batch-downloader.user.js](https://raw.githubusercontent.com/Undefinedefity/m5burner-batch-downloader/main/userscript/m5burner-batch-downloader.user.js)**
3. Open [burner.m5stack.com/device/cardputer-adv](https://burner.m5stack.com/device/cardputer-adv), check the firmwares you want, and click **打包 ZIP** or **逐个下载**.

### Option 2: Chrome / Edge Extension
1. Download `m5burner-batch-downloader-chrome-v1.0.0.zip` from **[Releases](https://github.com/Undefinedefity/m5burner-batch-downloader/releases/latest)** and unzip it (or use `extension/` from this repo).
2. Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, and click **Load unpacked**.
3. Reload [burner.m5stack.com/device/cardputer-adv](https://burner.m5stack.com/device/cardputer-adv).

### Option 3: Python CLI
```bash
# Interactive selection (e.g., 1,3,5-10 or all)
python3 cli/download_firmwares.py

# Filter by keyword
python3 cli/download_firmwares.py --search bruce

# Download all matching firmwares concurrently
python3 cli/download_firmwares.py --all --workers 6
```

---

## 📄 License

Released under the [MIT License](LICENSE). All firmware binaries remain the property of M5Stack and their respective community authors.
