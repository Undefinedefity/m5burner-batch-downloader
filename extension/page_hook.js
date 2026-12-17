(() => {
  const origFetch = window.fetch;
  if (typeof origFetch !== "function") return;

  function emitFirmwares(payload) {
    try {
      const list =
        payload?.data?.list ||
        payload?.data?.records ||
        payload?.data?.items ||
        payload?.list ||
        payload?.items ||
        (Array.isArray(payload?.data) ? payload.data : null);
      if (!Array.isArray(list) || list.length === 0) return;

      const mapped = list
        .map((it) => ({
          fid: it?.id ?? it?.fid ?? it?.firmwareId ?? null,
          name: it?.name ?? it?.title ?? ""
        }))
        .filter((it) => it.fid && it.name);

      if (mapped.length > 0) {
        window.postMessage({ type: "M5B_FIRMWARES_DATA", items: mapped }, "*");
      }
    } catch {
      // ignore parse errors
    }
  }

  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
      if (url.includes("/api/v1/firmwares")) {
        res
          .clone()
          .json()
          .then(emitFirmwares)
          .catch(() => {});
      }
    } catch {
      // ignore
    }
    return res;
  };
})();
