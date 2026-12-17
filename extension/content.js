(() => {
  const SELECTED = new Map(); // key (fid or title) -> { key, fid, title, category }
  const TITLE_TO_FID = new Map();
  let isDownloading = false;

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.type !== "M5B_FIRMWARES_DATA") return;
    const items = event.data.items || [];
    items.forEach((it) => {
      if (it?.name && it?.fid) {
        TITLE_TO_FID.set(it.name.trim().toLowerCase(), String(it.fid));
      }
    });
    injectCardControls();
  });

  function getCurrentCategory() {
    const m = window.location.pathname.match(/^\/device\/([^/?#]+)/);
    return m ? m[1] : "cardputer-adv";
  }

  function extractFidFromCard(card, title) {
    // 1. From intercepted /api/v1/firmwares JSON
    if (title) {
      const fromApi = TITLE_TO_FID.get(title.trim().toLowerCase());
      if (fromApi) return fromApi;
    }
    // 2. From cover image URL: .../community/<uid>/<fid>/<vid>/cover/...
    const imgs = card.querySelectorAll("img[src]");
    for (const img of imgs) {
      const src = img.getAttribute("src") || "";
      const m = src.match(/\/community\/[^/]+\/(\d+)\//);
      if (m) return m[1];
    }
    return "";
  }

  function extractTitle(card) {
    const aria = (card.getAttribute("aria-label") || "").trim();
    if (aria) return aria;
    const heading = card.querySelector("h1, h2, h3, h4, [class*='title'], [class*='name']");
    const text = (heading?.textContent || "").trim().replace(/\s+/g, " ");
    return text.slice(0, 100);
  }

  function createToolbar() {
    if (document.getElementById("m5b-toolbar")) return;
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
        <button id="m5b-download-each" type="button" class="m5b-btn m5b-btn-secondary" disabled>逐个下载 .bin</button>
        <button id="m5b-download-zip" type="button" class="m5b-btn m5b-btn-primary" disabled>打包下载 ZIP</button>
      </div>
      <div id="m5b-status" class="m5b-status"></div>
    `;
    document.body.appendChild(bar);

    document.getElementById("m5b-select-all").addEventListener("click", () => {
      document.querySelectorAll("[data-m5b-key]").forEach((el) => {
        const key = el.getAttribute("data-m5b-key");
        const fid = el.getAttribute("data-m5b-fid") || "";
        const title = el.getAttribute("data-m5b-title") || key;
        if (key) {
          SELECTED.set(key, { key, fid, title, category: getCurrentCategory() });
        }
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
      if (isDownloading || SELECTED.size === 0) return;
      startBatchDownload(Array.from(SELECTED.values()), "each");
    });

    document.getElementById("m5b-download-zip").addEventListener("click", () => {
      if (isDownloading || SELECTED.size === 0) return;
      startBatchDownload(Array.from(SELECTED.values()), "zip");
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

  function startBatchDownload(items, mode = "zip") {
    isDownloading = true;
    updateToolbar(`正在解析并下载 0/${items.length}...`);

    chrome.runtime.sendMessage({ action: "downloadFirmwares", items, mode }, (res) => {
      isDownloading = false;
      if (chrome.runtime.lastError) {
        updateToolbar(`扩展通信失败: ${chrome.runtime.lastError.message}`);
        return;
      }
      const ok = res?.ok || 0;
      const fail = res?.fail || 0;
      if (res?.mode === "zip" && res?.zipFilename) {
        updateToolbar(`打包完成：${res.zipFilename}（含 ${ok} 个固件，失败 ${fail}）`);
      } else {
        updateToolbar(`完成：成功 ${ok} 个，失败 ${fail} 个（保存在 下载/M5Burner_SD/）`);
      }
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

      const computedPos = window.getComputedStyle(card).position;
      if (computedPos === "static") {
        card.style.position = "relative";
      }

      const overlay = document.createElement("div");
      overlay.className = "m5b-card-overlay";
      overlay.setAttribute("data-m5b-key", key);
      overlay.setAttribute("data-m5b-fid", fid);
      overlay.setAttribute("data-m5b-title", title);

      const label = document.createElement("label");
      label.className = "m5b-check-pill";
      label.title = "勾选加入批量下载";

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
      quickBtn.title = "立即下载此固件 .bin";
      quickBtn.textContent = "↓ .bin";

      const stopBubble = (e) => {
        e.stopPropagation();
      };

      // Prevent React article[role="button"] modal from opening when clicking our overlay
      ["pointerdown", "mousedown", "mouseup"].forEach((evt) => {
        overlay.addEventListener(evt, stopBubble);
      });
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
        startBatchDownload([{ key, fid: curFid, title, category: getCurrentCategory() }], "each");
      });

      overlay.appendChild(label);
      overlay.appendChild(quickBtn);
      if (SELECTED.has(key)) {
        overlay.classList.add("m5b-selected");
      }
      card.appendChild(overlay);
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.action === "downloadProgress") {
      updateToolbar(
        msg.text ||
          `正在下载 ${msg.done}/${msg.total}（成功 ${msg.ok}，失败 ${msg.fail}）...`
      );
    }
  });

  createToolbar();
  injectCardControls();

  const observer = new MutationObserver(() => {
    createToolbar();
    injectCardControls();
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
