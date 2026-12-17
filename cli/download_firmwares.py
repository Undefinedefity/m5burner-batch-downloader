#!/usr/bin/env python3
"""Batch downloader for M5Stack Cardputer-Adv firmwares (M5Burner / LauncherHub)."""

import argparse
import concurrent.futures
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API_BASE = "https://api.launcherhub.net/firmwares"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"


def fetch_json(url: str, timeout: int = 15) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_catalog(category: str = "cardputer-adv") -> list[dict]:
    """Fetch all firmware entries for the given category across all pages."""
    first = fetch_json(f"{API_BASE}?category={urllib.parse.quote(category)}&page=1")
    total = first.get("total", 0)
    page_size = first.get("page_size", 100) or 100
    items = list(first.get("items", []))

    total_pages = math.ceil(total / page_size)
    if total_pages > 1:
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            urls = [
                f"{API_BASE}?category={urllib.parse.quote(category)}&page={p}"
                for p in range(2, total_pages + 1)
            ]
            for page_data in pool.map(fetch_json, urls):
                items.extend(page_data.get("items", []))
    return items


def sanitize_filename(name: str, max_len: int = 72) -> str:
    """Make firmware name safe for macOS and FAT32 SD cards."""
    # Remove emojis / non-BMP chars and filesystem-unsafe symbols
    cleaned = "".join(ch for ch in name if ord(ch) <= 0xFFFF)
    cleaned = re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" ._-")
    if not cleaned:
        cleaned = "firmware"
    return cleaned[:max_len].rstrip(" ._-")


def pick_latest_version(detail: dict) -> dict | None:
    versions = detail.get("versions") or []
    if not versions:
        return None
    # Sort by published_at descending when available, preserving API order as tie-breaker
    return max(
        enumerate(versions),
        key=lambda pair: (pair[1].get("published_at") or "", -pair[0]),
    )[1]


def download_one(item: dict, out_dir: Path, overwrite: bool = False) -> tuple[str, str]:
    """Resolve download URL by fid and save .bin into out_dir."""
    fid = item["fid"]
    name = item.get("name", fid)
    try:
        detail = fetch_json(f"{API_BASE}?fid={urllib.parse.quote(str(fid))}")
        ver = pick_latest_version(detail)
        if not ver or not ver.get("file"):
            return name, "SKIP (no downloadable .bin)"

        file_url = ver["file"]
        version_str = sanitize_filename(str(ver.get("version", "")), max_len=20)
        base_name = sanitize_filename(name)
        suffix = f"_v{version_str}" if version_str else ""
        filename = f"{base_name}{suffix}.bin"
        dest = out_dir / filename

        if dest.exists() and not overwrite and dest.stat().st_size > 0:
            return filename, "EXISTS (skipped)"

        tmp_dest = out_dir / f".{filename}.part"
        req = urllib.request.Request(file_url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as resp, open(tmp_dest, "wb") as f:
            while True:
                chunk = resp.read(65536)
                if not chunk:
                    break
                f.write(chunk)
        tmp_dest.replace(dest)
        size_mb = dest.stat().st_size / (1024 * 1024)
        return filename, f"OK ({size_mb:.2f} MB)"
    except Exception as exc:
        return name, f"FAIL ({exc})"


def parse_selection(expr: str, max_idx: int) -> list[int]:
    """Parse user selection like '1,3,5-10' or 'all' into 0-based indices."""
    expr = expr.strip().lower()
    if expr in ("all", "a", "*"):
        return list(range(max_idx))
    indices: list[int] = []
    seen: set[int] = set()
    for part in expr.split(","):
        part = part.strip()
        if not part:
            continue
        if "-" in part:
            a_str, b_str = part.split("-", 1)
            start, end = int(a_str), int(b_str)
            for idx in range(min(start, end) - 1, max(start, end)):
                if 0 <= idx < max_idx and idx not in seen:
                    seen.add(idx)
                    indices.append(idx)
        else:
            idx = int(part) - 1
            if 0 <= idx < max_idx and idx not in seen:
                seen.add(idx)
                indices.append(idx)
    return indices


def print_items(items: list[dict]) -> None:
    for i, item in enumerate(items, 1):
        star = item.get("star", 0)
        star_str = f" ★{star}" if star else ""
        author = item.get("author", "unknown")
        print(f"[{i:>3}] {item.get('name', '')}  (by {author}{star_str})")


def batch_download(items: list[dict], out_dir: Path, workers: int, overwrite: bool) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    total = len(items)
    print(f"\n准备下载 {total} 个固件到: {out_dir.resolve()} (并发数: {workers})\n")
    ok = skip = fail = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [pool.submit(download_one, item, out_dir, overwrite) for item in items]
        for done_count, fut in enumerate(concurrent.futures.as_completed(futures), 1):
            fname, status = fut.result()
            print(f"[{done_count}/{total}] {fname} -> {status}")
            if status.startswith("OK"):
                ok += 1
            elif status.startswith("EXISTS") or status.startswith("SKIP"):
                skip += 1
            else:
                fail += 1
    print(f"\n完成: 成功 {ok}, 跳过 {skip}, 失败 {fail}。可直接把文件夹里的 .bin 拷入 SD 卡。")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="批量下载 M5Stack Cardputer-Adv 固件 (.bin) 到本地，供 M5Launcher SD 卡使用"
    )
    parser.add_argument("--category", default="cardputer-adv", help="设备分类 (默认: cardputer-adv)")
    parser.add_argument("--out", default="./firmwares", help="保存目录 (默认: ./firmwares)")
    parser.add_argument("--search", "-s", default="", help="按关键词过滤固件名或作者")
    parser.add_argument("--list", "-l", action="store_true", help="仅列出固件，不下载")
    parser.add_argument("--all", action="store_true", help="直接下载全部匹配固件")
    parser.add_argument("--workers", "-w", type=int, default=4, help="并发下载线程数 (默认: 4)")
    parser.add_argument("--overwrite", action="store_true", help="覆盖已存在的同名 .bin 文件")
    args = parser.parse_args()

    print(f"正在获取 {args.category} 固件列表...")
    items = fetch_catalog(args.category)

    if args.search:
        kw = args.search.lower()
        items = [
            it for it in items
            if kw in (it.get("name") or "").lower() or kw in (it.get("author") or "").lower()
        ]

    print(f"共找到 {len(items)} 个固件。")
    if not items:
        return 0

    if args.list:
        print_items(items)
        return 0

    out_dir = Path(args.out)
    if args.all:
        batch_download(items, out_dir, args.workers, args.overwrite)
        return 0

    # Interactive selection mode
    print_items(items)
    print("\n输入要下载的编号（例如: 1,3,5-10），输入 all 下载全部，或按 q 退出：")
    try:
        choice = input("> ").strip()
    except (EOFError, KeyboardInterrupt):
        print("\n已取消。")
        return 0

    if not choice or choice.lower() in ("q", "quit", "exit"):
        return 0

    selected_indices = parse_selection(choice, len(items))
    if not selected_indices:
        print("未匹配到有效编号。")
        return 1

    selected = [items[i] for i in selected_indices]
    batch_download(selected, out_dir, args.workers, args.overwrite)
    return 0


if __name__ == "__main__":
    sys.exit(main())
