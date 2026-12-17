<div align="center">

<img src="assets/banner.png" alt="M5Burner Batch Downloader Banner" width="100%" />

# M5Burner Batch Downloader

**在 `burner.m5stack.com` 网页上勾选并批量下载 `.bin` 固件（支持逐个下载或一键打包 ZIP）**  
专为 **M5Stack Cardputer-Adv** 与 **M5Launcher** 多固件 SD 卡玩家打造

[![Release](https://img.shields.io/github/v/release/Undefinedefity/m5burner-batch-downloader?style=flat-square&color=2563eb)](https://github.com/Undefinedefity/m5burner-batch-downloader/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![Chrome Extension](https://img.shields.io/badge/Chrome%20%2F%20Edge-Manifest%20V3-002fa7?style=flat-square&logo=googlechrome&logoColor=white)](extension/)
[![Userscript](https://img.shields.io/badge/Userscript-Tampermonkey%20%2F%20GreasyFork-059669?style=flat-square)](userscript/m5burner-batch-downloader.user.js)
[![Python CLI](https://img.shields.io/badge/Python-3.10%2B%20Zero%20Deps-3776ab?style=flat-square&logo=python&logoColor=white)](cli/download_firmwares.py)

**简体中文** · [English](README_EN.md)

</div>

---

## ✨ 为什么做这个工具？

桌面端 M5Burner 已停止维护，新的网页版 [burner.m5stack.com](https://burner.m5stack.com/device/cardputer-adv) 仅支持 WebSerial 单次直刷，**不提供直接下载 `.bin` 文件的入口**。

对于已经刷入 **[M5Launcher](https://github.com/bmorcelli/Launcher)**、习惯在 MicroSD 卡里囤放多个固件随时切换的玩家，本项目提供 **三种零门槛方案**：

* 🧩 **油猴脚本（Userscript / GreasyFork）**：单文件即装即用，支持 Chrome / Edge / Firefox / Safari。
* 🌐 **Chrome / Edge 浏览器扩展（Manifest V3）**：原生浏览器扩展，后台并发拉取与下载管理。
* 💻 **Python 命令行工具（CLI）**：零第三方依赖，支持关键词搜索与一键全量拉取 `cardputer-adv` 固件库。

---

## 📸 效果预览

<div align="center">
  <img src="assets/preview-ui.png" alt="M5Burner 网页注入效果预览" width="96%" />
  <br />
  <sub>在 <code>burner.m5stack.com/device/cardputer-adv</code> 上为每个固件卡片注入「选择」与「↓ .bin」控件，并在右下角提供悬浮批量操作栏</sub>
</div>

---

## 🚀 核心特性

| 特性 | 说明 |
| :--- | :--- |
| **双模式批量下载** | 多选后可自由选择 **「打包 ZIP」**（合并成单个压缩包，避免浏览器下载弹窗刷屏）或 **「逐个下载」**（直接保存为独立 `.bin`） |
| **卡片快捷下载** | 每个固件卡片右上角附带 `↓ .bin` 按钮，一键直下最新版本 |
| **虚拟滚动状态保持** | 适配 `burner.m5stack.com` 的 React 虚拟滚动列表，翻页/上下滚动后已勾选状态不丢失，且勾选不会误触弹窗 |
| **零依赖纯 JS ZIP 打包** | 内置标准 Store 模式 ZIP 生成器（含 CRC32 校验与 UTF-8 文件名标记），解压即用 |
| **FAT32 文件名清理** | 自动去除 Emoji 与文件系统非法字符，避免拷入 MicroSD 卡后在 ESP32 / M5Launcher 中乱码或报错 |
| **多端设备通用** | 不仅支持 `cardputer-adv`，也兼容 `burner.m5stack.com` 上的其他 M5Stack 设备分类 |

---

## 📦 方案对比与快速安装

| 方式 | 适用场景 | 依赖 | 推荐度 |
| :--- | :--- | :--- | :---: |
| **1. 油猴脚本（推荐）** | 网页可视化挑选 + 打包 ZIP / 逐个下载 | Tampermonkey / Violentmonkey | ⭐⭐⭐⭐⭐ |
| **2. Chrome / Edge 扩展** | 不想装油猴、偏好独立浏览器扩展 | Chrome / Edge（开发者模式） | ⭐⭐⭐⭐ |
| **3. Python CLI 脚本** | 终端关键词筛选 / 一键全量同步几百个固件 | Python 3.10+（无第三方库） | ⭐⭐⭐⭐ |

### 方式一：安装油猴脚本（最省事，推荐）

1. 在浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 点击下方链接一键安装（或前往 [Releases](https://github.com/Undefinedefity/m5burner-batch-downloader/releases/latest) 下载）：
   * 👉 **[点击安装 m5burner-batch-downloader.user.js](https://raw.githubusercontent.com/Undefinedefity/m5burner-batch-downloader/main/userscript/m5burner-batch-downloader.user.js)**
3. 打开 [burner.m5stack.com/device/cardputer-adv](https://burner.m5stack.com/device/cardputer-adv)，勾选喜欢的固件后点击右下角 **「打包 ZIP」** 或 **「逐个下载」** 即可。

### 方式二：安装 Chrome / Edge 浏览器扩展

1. 前往 **[Releases 页面](https://github.com/Undefinedefity/m5burner-batch-downloader/releases/latest)** 下载 `m5burner-batch-downloader-chrome-v1.0.0.zip` 并解压（或直接克隆本仓库使用 `extension/` 目录）。
2. 在浏览器地址栏打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
3. 开启右上角 **「开发者模式」**，点击 **「加载已解压的扩展程序」**，选择解压后的文件夹。
4. 刷新 [burner.m5stack.com/device/cardputer-adv](https://burner.m5stack.com/device/cardputer-adv) 即可使用。

> ⚠️ **注意**：油猴脚本与 Chrome 扩展请**二选一启用**，避免同一页面出现重复按钮。

### 方式三：使用 Python 命令行批量下载

无需安装任何 `pip` 依赖，直接使用标准库运行：

```bash
# 1. 交互式编号挑选下载（输入 1,3,5-10 或 all）
python3 cli/download_firmwares.py

# 2. 按关键词筛选并下载（例如 bruce / game / radio）
python3 cli/download_firmwares.py --search bruce

# 3. 仅查看完整固件列表
python3 cli/download_firmwares.py --list

# 4. 一口气全量下载到 ./firmwares（自动跳过已存在文件）
python3 cli/download_firmwares.py --all --workers 6
```

---

## 🔄 使用流程（配合 M5Launcher）

```mermaid
flowchart LR
    A["🌐 浏览 burner.m5stack.com"] --> B["☑️ 勾选心仪固件"]
    B --> C{"选择下载方式"}
    C -->|打包| D["📦 单个 .zip 压缩包"]
    C -->|逐个| E["📄 多个 .bin 文件"]
    D --> F["💾 解压并拷入 MicroSD 卡 /apps"]
    E --> F
    F --> G["🚀 Cardputer-Adv 开机进 M5Launcher → SD 随时切换"]
```

---

## 📁 目录结构

```text
m5burner-batch-downloader/
├── README.md                                  # 中文说明文档
├── README_EN.md                               # 英文说明文档
├── LICENSE                                    # MIT 开源协议
├── assets/
│   ├── banner.png                             # 项目 Banner 图
│   └── preview-ui.png                         # 页面实景效果图
├── extension/                                 # Chrome / Edge 扩展 (Manifest V3)
│   ├── manifest.json
│   ├── background.js                          # 后台解析与下载 / ZIP 打包
│   ├── content.js                             # 卡片控件与悬浮栏注入
│   ├── page_hook.js                           # MAIN world 监听固件列表接口
│   ├── styles.css                             # 暗色玻璃态 UI 样式
│   ├── zip.js                                 # 零依赖 Store 模式 ZIP 打包器
│   └── icons/                                 # 16 / 48 / 128px 扩展图标
├── userscript/
│   └── m5burner-batch-downloader.user.js      # 单文件油猴脚本（可直接发布 GreasyFork）
├── cli/
│   └── download_firmwares.py                  # Python 命令行批量下载工具
└── scripts/
    └── package_release.sh                     # Release 产物打包与 SHA256 生成脚本
```

---

## ❓ 常见问题

* **下载后的 `.bin` 放 SD 卡哪里？**  
  MicroSD 卡格式化为 **FAT32**，将 `.bin` 放在根目录或 `/apps`、`/downloads` 文件夹下，插入 Cardputer-Adv 后进入 **M5Launcher → SD** 即可选择安装运行。
* **如何从其他固件切回 M5Launcher？**  
  重启设备，在开机亮屏的 1–2 秒内按一下 `Enter` 或机身 `G0` 按键即可返回 M5Launcher 主界面。
* **为什么 ZIP 打包很快？**  
  ESP32 固件 `.bin` 本身多为高熵二进制数据，本工具采用标准无压缩 Store 模式打包（含完整 CRC32 校验），几乎零 CPU 耗时且兼容 macOS / Windows 原生解压。

---

## 📄 开源协议

本项目基于 [MIT License](LICENSE) 开源。固件版权归 M5Stack 及各社区作者所有，本工具仅用于便捷获取公开固件包供离线 SD 卡管理。
