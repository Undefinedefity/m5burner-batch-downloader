// ==UserScript==
// @name         M5Burner 固件批量下载器 (Cardputer-Adv / M5Launcher)
// @namespace    https://github.com/Undefinedefity/m5burner-batch-downloader
// @version      1.0.0
// @description  在 burner.m5stack.com 页面上勾选多个固件，支持「逐个下载 .bin」或「一键打包成 ZIP」下载到本地，方便拷入 M5Launcher SD 卡。
// @author       Undefinedefity
// @homepageURL  https://github.com/Undefinedefity/m5burner-batch-downloader
// @supportURL   https://github.com/Undefinedefity/m5burner-batch-downloader/issues
// @downloadURL  https://raw.githubusercontent.com/Undefinedefity/m5burner-batch-downloader/main/userscript/m5burner-batch-downloader.user.js
// @updateURL    https://raw.githubusercontent.com/Undefinedefity/m5burner-batch-downloader/main/userscript/m5burner-batch-downloader.user.js
// @match        https://burner.m5stack.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @grant        unsafeWindow
// @connect      api.launcherhub.net
// @connect      m5burner.oss-cn-shenzhen.aliyuncs.com
// @connect      *.aliyuncs.com
// @connect      *.m5stack.com
// @run-at       document-start
// @license      MIT
// ==/UserScript==

(function () {
  "use strict";

  const API_BASE = "https://api.launcherhub.net/firmwares";
  const SELECTED = new Map(); // key -> { key, fid, title, category }
  const TITLE_TO_FID = new Map();
  let cachedTitleMap = null;
  let isDownloading = false;

  // ---------------- 1. Hook page fetch for /api/v1/firmwares ----------------
  function hookPageFetch() {
    const win = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    const origFetch = win.fetch;
    if (typeof origFetch !== "function") return;

    const recordList = (payload) => {
      try {
        const list =
          payload?.data?.list ||
          payload?.data?.records ||
          payload?.data?.items ||
          payload?.list ||
          payload?.items ||
          (Array.isArray(payload?.data) ? payload.data : null);
        if (!Array.isArray(list)) return;
        for (const it of list) {
          const fid = it?.id ?? it?.fid ?? it?.firmwareId;
          const name = it?.name ?? it?.title;
          if (fid && name) {
            TITLE_TO_FID.set(String(name).trim().toLowerCase(), String(fid));
          }
        }
        if (document.body) injectCardControls();
      } catch {
        // ignore
      }
    };

    win.fetch = async function (...args) {
      const res = await origFetch.apply(this, args);
      try {
        const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
        if (url.includes("/api/v1/firmwares")) {
          res.clone().json().then(recordList).catch(() => {});
        }
      } catch {
        // ignore
      }
      return res;
    };
  }

  hookPageFetch();

  // ---------------- 2. Minimal Store-mode ZIP Builder (UTF-8) ----------------
  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function getDosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const dosTime =
      ((date.getHours() & 0x1f) << 11) |
      ((date.getMinutes() & 0x3f) << 5) |
      ((date.getSeconds() >> 1) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((date.getMonth() + 1) & 0x0f) << 5) |
      (date.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function buildZip(entries) {
    const encoder = new TextEncoder();
    const { dosTime, dosDate } = getDosDateTime();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
      const crc = crc32(data);
      const size = data.length;

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + size;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + eocd.length);
    let pos = 0;
    for (const part of localParts) {
      out.set(part, pos);
      pos += part.length;
    }
    for (const part of centralParts) {
      out.set(part, pos);
      pos += part.length;
    }
    out.set(eocd, pos);
    return out;
  }

  // ---------------- 3. Network & Download Helpers ----------------
  function gmRequest(url, responseType = "json") {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        responseType,
        onload: (res) => {
          if (res.status >= 200 && res.status < 300) {
            resolve(res.response);
          } else {
            reject(new Error(`HTTP ${res.status}`));
          }
        },
        onerror: () => reject(new Error("网络请求失败")),
        ontimeout: () => reject(new Error("请求超时"))
      });
    });
  }

  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function sanitizeFilename(name, maxLen = 72) {
    let cleaned = Array.from(String(name || "firmware"))
      .filter((ch) => ch.codePointAt(0) <= 0xffff)
      .join("");
    cleaned = cleaned.replace(/[\\/:*?"<>|\r\n\t]+/g, "_");
    cleaned = cleaned.replace(/\s+/g, " ").replace(/^[ ._-]+|[ ._-]+$/g, "");
    if (!cleaned) cleaned = "firmware";
    return cleaned.slice(0, maxLen).replace(/[ ._-]+$/g, "") || "firmware";
  }

  function pickLatestVersion(detail) {
    const versions = Array.isArray(detail?.versions) ? detail.versions : [];
    if (versions.length === 0) return null;
    let best = versions[0];
    let bestDate = best?.published_at || "";
    for (let i = 1; i < versions.length; i++) {
      const curDate = versions[i]?.published_at || "";
      if (curDate > bestDate) {
        best = versions[i];
        bestDate = curDate;
      }
    }
    return best;
  }

  async function getTitleToFidMap(category = "cardputer-adv") {
    if (cachedTitleMap) return cachedTitleMap;
    const map = new Map();
    const first = await gmRequest(`${API_BASE}?category=${encodeURIComponent(category)}&page=1`);
    const total = first?.total || 0;
    const pageSize = first?.page_size || 100;
    const items = [...(first?.items || [])];
    const pages = Math.ceil(total / pageSize);
    for (let p = 2; p <= pages; p++) {
      const d = await gmRequest(`${API_BASE}?category=${encodeURIComponent(category)}&page=${p}`);
      items.push(...(d?.items || []));
    }
    for (const it of items) {
      if (it?.name && it?.fid) {
        map.set(it.name.trim().toLowerCase(), String(it.fid));
      }
    }
    cachedTitleMap = map;
    return map;
  }

  async function resolveFirmwareMeta(item) {
    let fid = item.fid ? String(item.fid) : "";
    if (!fid && item.title) {
      const map = await getTitleToFidMap(item.category || "cardputer-adv");
      fid = map.get(item.title.trim().toLowerCase()) || "";
    }
    if (!fid) throw new Error("未匹配到固件 ID");

    const detail = await gmRequest(`${API_BASE}?fid=${encodeURIComponent(fid)}`);
    const ver = pickLatestVersion(detail);
    if (!ver || !ver.file) throw new Error("未找到 .bin 下载链接");

    const baseName = sanitizeFilename(detail.name || item.title || fid);
    const verStr = ver.version ? `_v${sanitizeFilename(ver.version, 20)}` : "";
    return { fid, fileUrl: ver.file, filename: `${baseName}${verStr}.bin` };
  }

  function makeUniqueNames(entries) {
    const seen = new Map();
    return entries.map((e) => {
      const count = seen.get(e.name) || 0;
      seen.set(e.name, count + 1);
      if (count === 0) return e;
      const dot = e.name.lastIndexOf(".");
      const stem = dot > 0 ? e.name.slice(0, dot) : e.name;
      const ext = dot > 0 ? e.name.slice(dot) : "";
      return { name: `${stem}_${count}${ext}`, data: e.data };
    });
  }

  function timestampTag() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  async function runDownload(items, mode) {
    isDownloading = true;
    const effectiveMode = mode === "each" || items.length === 1 ? "each" : "zip";
    updateToolbar(`正在准备下载 0/${items.length}...`);

    let ok = 0;
    let fail = 0;
    const entries = [];
    const concurrency = 4;
    let cursor = 0;

    async function worker() {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx];
        try {
          const meta = await resolveFirmwareMeta(item);
          const buf = await gmRequest(meta.fileUrl, "arraybuffer");
          const bytes = new Uint8Array(buf);
          if (effectiveMode === "each") {
            saveBlob(new Blob([bytes], { type: "application/octet-stream" }), meta.filename);
          } else {
            entries.push({ name: meta.filename, data: bytes });
          }
          ok++;
        } catch (err) {
          fail++;
          console.warn("[M5Burner Downloader]", item.title || item.fid, err);
        }
        updateToolbar(
          `${effectiveMode === "each" ? "正在逐个下载" : "正在拉取"} ${ok + fail}/${items.length}（成功 ${ok}，失败 ${fail}）...`
        );
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
    );

    if (effectiveMode === "zip" && entries.length > 0) {
      updateToolbar(`正在打包 ${entries.length} 个固件为 ZIP...`);
      const zipBytes = buildZip(makeUniqueNames(entries));
      const zipName = `M5Burner_Cardputer-Adv_${timestampTag()}.zip`;
      saveBlob(new Blob([zipBytes], { type: "application/zip" }), zipName);
      isDownloading = false;
      updateToolbar(`打包完成：${zipName}（含 ${ok} 个固件，失败 ${fail}）`);
    } else {
      isDownloading = false;
      updateToolbar(`下载完成：成功 ${ok} 个，失败 ${fail} 个`);
    }
  }

  // ---------------- 4. UI Injection ----------------
  function injectStyles() {
    const css = `
      .m5b-card-overlay {
        position: absolute; top: 8px; right: 8px; z-index: 30;
        display: flex; align-items: center; gap: 6px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .m5b-check-pill {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 4px 8px; border-radius: 999px;
        background: rgba(15, 23, 42, 0.86); color: #f8fafc;
        font-size: 12px; font-weight: 500; cursor: pointer;
        border: 1px solid rgba(255, 255, 255, 0.18);
        backdrop-filter: blur(6px); user-select: none;
      }
      .m5b-card-overlay.m5b-selected .m5b-check-pill {
        background: #002fa7; border-color: #60a5fa;
      }
      .m5b-checkbox { margin: 0; accent-color: #38bdf8; cursor: pointer; }
      .m5b-quick-dl {
        padding: 4px 8px; border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        background: rgba(16, 185, 129, 0.9); color: #fff;
        font-size: 12px; font-weight: 600; cursor: pointer;
        backdrop-filter: blur(6px);
      }
      .m5b-quick-dl:hover { background: #059669; }
      #m5b-toolbar {
        position: fixed; right: 20px; bottom: 20px; z-index: 99999;
        display: flex; flex-direction: column; gap: 8px; min-width: 320px;
        padding: 12px 14px; border-radius: 12px;
        background: rgba(15, 23, 42, 0.94); color: #f8fafc;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
        border: 1px solid rgba(255, 255, 255, 0.14);
        backdrop-filter: blur(10px);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .m5b-info { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; }
      .m5b-dot { width: 8px; height: 8px; border-radius: 50%; background: #38bdf8; }
      .m5b-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .m5b-btn {
        padding: 6px 10px; border-radius: 8px; font-size: 12px;
        font-weight: 600; cursor: pointer; border: none;
      }
      .m5b-btn-ghost { background: rgba(255, 255, 255, 0.1); color: #e2e8f0; }
      .m5b-btn-ghost:hover { background: rgba(255, 255, 255, 0.18); }
      .m5b-btn-secondary { background: rgba(16, 185, 129, 0.9); color: #fff; }
      .m5b-btn-secondary:hover:not(:disabled) { background: #059669; }
      .m5b-btn-primary { background: #2563eb; color: #fff; }
      .m5b-btn-primary:hover:not(:disabled) { background: #1d4ed8; }
      .m5b-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .m5b-status { display: none; font-size: 12px; color: #93c5fd; line-height: 1.4; }
    `;
    if (typeof GM_addStyle === "function") {
      GM_addStyle(css);
    } else {
      const style = document.createElement("style");
      style.textContent = css;
      document.head.appendChild(style);
    }
  }

  function getCurrentCategory() {
    const m = window.location.pathname.match(/^\/device\/([^/?#]+)/);
    return m ? m[1] : "cardputer-adv";
  }

  function extractTitle(card) {
    const aria = (card.getAttribute("aria-label") || "").trim();
    if (aria) return aria;
    const heading = card.querySelector("h1, h2, h3, h4, [class*='title'], [class*='name']");
    return (heading?.textContent || "").trim().replace(/\s+/g, " ").slice(0, 100);
  }

  function extractFidFromCard(card, title) {
    if (title) {
      const fromApi = TITLE_TO_FID.get(title.trim().toLowerCase());
      if (fromApi) return fromApi;
    }
    for (const img of card.querySelectorAll("img[src]")) {
      const m = (img.getAttribute("src") || "").match(/\/community\/[^/]+\/(\d+)\//);
      if (m) return m[1];
    }
    return "";
  }

  function createToolbar() {
    if (document.getElementById("m5b-toolbar") || !document.body) return;
    const bar = document.createElement("div");
    bar.id = "m5b-toolbar";
    bar.innerHTML = `
      <div class="m5b-info">
        <span class="m5b-dot"></span>
        <span id="m5b-count">已选 0 个固件</span>
      </div>
      <div class="m5b-actions">
        <button id="m5b-select-all" type="button" class="m5b-btn m5b-btn-ghost">全选当前显示</button>
        <button id="m5b-clear" type="button" class="m5b-btn m5b-btn-ghost">清空</button>
        <button id="m5b-download-each" type="button" class="m5b-btn m5b-btn-secondary" disabled>逐个下载 (0)</button>
        <button id="m5b-download-zip" type="button" class="m5b-btn m5b-btn-primary" disabled>打包 ZIP (0)</button>
      </div>
      <div id="m5b-status" class="m5b-status"></div>
    `;
    document.body.appendChild(bar);

    document.getElementById("m5b-select-all").addEventListener("click", () => {
      document.querySelectorAll("[data-m5b-key]").forEach((el) => {
        const key = el.getAttribute("data-m5b-key");
        const fid = el.getAttribute("data-m5b-fid") || "";
        const title = el.getAttribute("data-m5b-title") || key;
        if (key) SELECTED.set(key, { key, fid, title, category: getCurrentCategory() });
      });
      syncCardStates();
      updateToolbar();
    });

    document.getElementById("m5b-clear").addEventListener("click", () => {
      SELECTED.clear();
      syncCardStates();
      updateToolbar();
    });

    document.getElementById("m5b-download-each").addEventListener("click", () => {
      if (!isDownloading && SELECTED.size > 0) runDownload(Array.from(SELECTED.values()), "each");
    });

    document.getElementById("m5b-download-zip").addEventListener("click", () => {
      if (!isDownloading && SELECTED.size > 0) runDownload(Array.from(SELECTED.values()), "zip");
    });
  }

  function updateToolbar(statusText = "") {
    const countEl = document.getElementById("m5b-count");
    const eachBtn = document.getElementById("m5b-download-each");
    const zipBtn = document.getElementById("m5b-download-zip");
    const statusEl = document.getElementById("m5b-status");
    if (!countEl || !eachBtn || !zipBtn || !statusEl) return;

    countEl.textContent = `已选 ${SELECTED.size} 个固件`;
    const disabled = isDownloading || SELECTED.size === 0;
    eachBtn.disabled = disabled;
    zipBtn.disabled = disabled;
    eachBtn.textContent = isDownloading ? "处理中..." : `逐个下载 (${SELECTED.size})`;
    zipBtn.textContent = isDownloading ? "处理中..." : `打包 ZIP (${SELECTED.size})`;

    if (statusText) {
      statusEl.textContent = statusText;
      statusEl.style.display = "block";
    } else if (!isDownloading) {
      statusEl.style.display = "none";
    }
  }

  function syncCardStates() {
    document.querySelectorAll("[data-m5b-key]").forEach((overlay) => {
      const key = overlay.getAttribute("data-m5b-key");
      const checked = SELECTED.has(key);
      const cb = overlay.querySelector(".m5b-checkbox");
      if (cb) cb.checked = checked;
      overlay.classList.toggle("m5b-selected", checked);
    });
  }

  function injectCardControls() {
    const cards = document.querySelectorAll('article.m5-card-flow[role="button"], article[aria-haspopup="dialog"]');
    cards.forEach((card) => {
      const title = extractTitle(card);
      const fid = extractFidFromCard(card, title);
      const key = fid || title;
      if (!key) return;

      const existing = card.querySelector(".m5b-card-overlay");
      if (existing) {
        if (fid && !existing.getAttribute("data-m5b-fid")) {
          existing.setAttribute("data-m5b-fid", fid);
        }
        return;
      }

      if (window.getComputedStyle(card).position === "static") {
        card.style.position = "relative";
      }

      const overlay = document.createElement("div");
      overlay.className = "m5b-card-overlay";
      overlay.setAttribute("data-m5b-key", key);
      overlay.setAttribute("data-m5b-fid", fid);
      overlay.setAttribute("data-m5b-title", title);

      const label = document.createElement("label");
      label.className = "m5b-check-pill";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "m5b-checkbox";
      cb.checked = SELECTED.has(key);
      const span = document.createElement("span");
      span.textContent = "选择";
      label.appendChild(cb);
      label.appendChild(span);

      const quickBtn = document.createElement("button");
      quickBtn.type = "button";
      quickBtn.className = "m5b-quick-dl";
      quickBtn.textContent = "↓ .bin";

      const stopBubble = (e) => e.stopPropagation();
      ["pointerdown", "mousedown", "mouseup"].forEach((evt) => overlay.addEventListener(evt, stopBubble));
      overlay.addEventListener("click", (e) => {
        e.stopPropagation();
        if (e.target === overlay) e.preventDefault();
      });

      cb.addEventListener("change", (e) => {
        e.stopPropagation();
        const curFid = overlay.getAttribute("data-m5b-fid") || "";
        if (cb.checked) {
          SELECTED.set(key, { key, fid: curFid, title, category: getCurrentCategory() });
        } else {
          SELECTED.delete(key);
        }
        overlay.classList.toggle("m5b-selected", cb.checked);
        updateToolbar();
      });

      quickBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (isDownloading) return;
        const curFid = overlay.getAttribute("data-m5b-fid") || "";
        runDownload([{ key, fid: curFid, title, category: getCurrentCategory() }], "each");
      });

      overlay.appendChild(label);
      overlay.appendChild(quickBtn);
      if (SELECTED.has(key)) overlay.classList.add("m5b-selected");
      card.appendChild(overlay);
    });
  }

  function init() {
    injectStyles();
    createToolbar();
    injectCardControls();
    const observer = new MutationObserver(() => {
      createToolbar();
      injectCardControls();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
