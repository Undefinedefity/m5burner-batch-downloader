importScripts("zip.js");

const API_BASE = "https://api.launcherhub.net/firmwares";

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

let cachedTitleMap = null;

async function getTitleToFidMap(category = "cardputer-adv") {
  if (cachedTitleMap) return cachedTitleMap;
  const map = new Map();
  const firstRes = await fetch(`${API_BASE}?category=${encodeURIComponent(category)}&page=1`);
  if (!firstRes.ok) return map;
  const first = await firstRes.json();
  const total = first.total || 0;
  const pageSize = first.page_size || 100;
  const items = [...(first.items || [])];
  const pages = Math.ceil(total / pageSize);

  for (let p = 2; p <= pages; p++) {
    const r = await fetch(`${API_BASE}?category=${encodeURIComponent(category)}&page=${p}`);
    if (r.ok) {
      const d = await r.json();
      items.push(...(d.items || []));
    }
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
  if (!fid) {
    throw new Error("未匹配到固件 ID");
  }

  const res = await fetch(`${API_BASE}?fid=${encodeURIComponent(fid)}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const detail = await res.json();
  const ver = pickLatestVersion(detail);
  if (!ver || !ver.file) {
    throw new Error("未找到可下载的 .bin 文件");
  }

  const rawName = detail.name || item.title || fid;
  const baseName = sanitizeFilename(rawName);
  const verStr = ver.version ? `_v${sanitizeFilename(ver.version, 20)}` : "";
  const filename = `${baseName}${verStr}.bin`;

  return { fid, fileUrl: ver.file, filename };
}

async function fetchBinBytes(fileUrl) {
  const res = await fetch(fileUrl);
  if (!res.ok) {
    throw new Error(`下载失败 HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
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

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action !== "downloadFirmwares") return false;

  const items = Array.isArray(msg.items) ? msg.items : [];
  const tabId = sender?.tab?.id;

  const notify = (payload) => {
    if (tabId) {
      chrome.tabs.sendMessage(tabId, payload).catch(() => {});
    }
  };

  (async () => {
    const mode = msg.mode === "each" || items.length === 1 ? "each" : "zip";

    // Download individually (.bin files into M5Burner_SD/)
    if (mode === "each") {
      let ok = 0;
      let fail = 0;
      const errors = [];
      const concurrency = 3;
      let cursor = 0;

      async function eachWorker() {
        while (cursor < items.length) {
          const idx = cursor++;
          const item = items[idx];
          try {
            const meta = await resolveFirmwareMeta(item);
            await chrome.downloads.download({
              url: meta.fileUrl,
              filename: `M5Burner_SD/${meta.filename}`,
              conflictAction: "uniquify",
              saveAs: false
            });
            ok++;
          } catch (err) {
            fail++;
            errors.push(`${item.title || item.fid}: ${err?.message || err}`);
          }
          notify({
            action: "downloadProgress",
            text: `正在逐个下载 ${ok + fail}/${items.length}（成功 ${ok}，失败 ${fail}）...`
          });
        }
      }

      await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, () => eachWorker())
      );

      sendResponse({ ok, fail, mode: "each", errors });
      return;
    }

    // Batch download: fetch all .bin files into memory and pack into a single ZIP
    let ok = 0;
    let fail = 0;
    const errors = [];
    const entries = [];
    const concurrency = 4;
    let cursor = 0;

    async function worker() {
      while (cursor < items.length) {
        const idx = cursor++;
        const item = items[idx];
        try {
          const meta = await resolveFirmwareMeta(item);
          const data = await fetchBinBytes(meta.fileUrl);
          entries.push({ name: meta.filename, data });
          ok++;
        } catch (err) {
          fail++;
          errors.push(`${item.title || item.fid}: ${err?.message || err}`);
        }
        notify({
          action: "downloadProgress",
          text: `正在拉取 ${ok + fail}/${items.length}（成功 ${ok}，失败 ${fail}）...`
        });
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
    );

    if (entries.length === 0) {
      sendResponse({ ok: 0, fail, mode: "zip", errors });
      return;
    }

    notify({
      action: "downloadProgress",
      text: `正在打包 ${entries.length} 个固件为 ZIP...`
    });

    const uniqueEntries = makeUniqueNames(entries);
    const zipBytes = buildZip(uniqueEntries);
    const b64 = uint8ToBase64(zipBytes);
    const zipFilename = `M5Burner_Cardputer-Adv_${timestampTag()}.zip`;

    await chrome.downloads.download({
      url: `data:application/zip;base64,${b64}`,
      filename: zipFilename,
      conflictAction: "uniquify",
      saveAs: false
    });

    sendResponse({ ok, fail, mode: "zip", zipFilename, errors });
  })();

  return true;
});
