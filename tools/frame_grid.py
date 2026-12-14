"""Six-frame contact sheet for a local clip.

Adapted from the platform evaluation utility by KoroLiu and contributors.
The standalone version removes machine-specific defaults, validates the destination,
and scales the sample timeline for both shorter and longer exports. See NOTICE.
"""

from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

DEFAULT_TIMESTAMPS: tuple[float, ...] = (0.3, 1.0, 2.0, 3.0, 4.0, 4.8)
_VIDEO_EXTS = {".mp4", ".mov", ".webm", ".mkv", ".avi", ".gif"}
_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}


def find_ffmpeg(explicit: str | None = None) -> str:
    """定位本机或服务器上的 ffmpeg 可执行文件。"""
    for cand in (
        explicit,
        os.environ.get("FFMPEG"),
        shutil.which("ffmpeg"),
    ):
        if cand and Path(cand).is_file():
            return str(cand)
        if cand and shutil.which(cand):
            return str(shutil.which(cand))
    raise FileNotFoundError("找不到 ffmpeg，请设置环境变量 FFMPEG 或将其加入 PATH")


def find_ffprobe(ffmpeg_bin: str) -> str | None:
    p = Path(ffmpeg_bin)
    sibling = p.with_name("ffprobe.exe" if p.suffix.lower() == ".exe" else "ffprobe")
    if sibling.is_file():
        return str(sibling)
    return shutil.which("ffprobe")


def probe_duration(media_path: Path, *, ffmpeg_bin: str) -> float | None:
    """读取视频时长（秒）；读不到返回 None。"""
    ffprobe = find_ffprobe(ffmpeg_bin)
    if not ffprobe:
        return None
    proc = subprocess.run(
        [
            ffprobe,
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(media_path),
        ],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if proc.returncode != 0:
        return None
    try:
        dur = float((proc.stdout or "").strip())
        return dur if dur > 0 else None
    except ValueError:
        return None


def resolve_timestamps(
    duration: float | None,
    timestamps: tuple[float, ...] = DEFAULT_TIMESTAMPS,
) -> list[float]:
    """根据真实视频时长调整 6 帧采样时刻，防止短视频越界。"""
    if duration is None or abs(duration - 5.0) < 0.05:
        return [round(t, 2) for t in timestamps]
    hi = max(0.05, duration - 0.05)
    lo = min(0.05, hi)
    max_ref = 5.0
    return [round(max(lo, min(hi, (t / max_ref) * hi)), 2) for t in timestamps]


def _run_ffmpeg(cmd: list[str], *, timeout: int = 30, retries: int = 0) -> None:
    """运行 ffmpeg 命令；瞬时失败可重试，最终失败时把完整 stderr 带进异常信息（避免 CalledProcessError 吞错）。"""
    last_proc: subprocess.CompletedProcess[str] | None = None
    for attempt in range(retries + 1):
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        if proc.returncode == 0:
            return
        last_proc = proc
        if attempt < retries:
            continue
    err_detail = ((last_proc.stderr if last_proc else "") or "").strip()
    rc = last_proc.returncode if last_proc else -1
    msg = f"ffmpeg 退出码 {rc}"
    if err_detail:
        msg += f"：{err_detail[-500:]}"
    raise RuntimeError(msg)


def extract_frame_grid(
    media_path: Path,
    out_jpg: Path,
    *,
    timestamps: tuple[float, ...] = DEFAULT_TIMESTAMPS,
    cell_long_edge: int = 540,
    jpeg_q: int = 5,
    ffmpeg_bin: str | None = None,
) -> dict[str, Any]:
    """把样片 MP4 抽成 3×2 JPEG 帧网格，或把静图原作缩放为轻量 JPEG。"""
    src = Path(media_path).resolve()
    dst = Path(out_jpg).resolve()
    if src == dst or dst.suffix.lower() not in (".jpg", ".jpeg"):
        raise ValueError("Choose a separate .jpg output")
    if not src.is_file():
        raise FileNotFoundError(f"找不到媒体文件：{src}")
    ff = find_ffmpeg(ffmpeg_bin)
    dst.parent.mkdir(parents=True, exist_ok=True)
    ext = src.suffix.lower()

    if ext in _IMAGE_EXTS:
        vf = f"scale='if(gte(iw,ih),min({cell_long_edge * 2},iw),-2)':'if(gte(iw,ih),-2,min({cell_long_edge * 2},ih))'"
        tmp = dst.with_name(dst.name + ".tmp.jpg")
        try:
            _run_ffmpeg(
                [ff, "-y", "-v", "error", "-i", str(src), "-vf", vf, "-frames:v", "1", "-q:v", str(jpeg_q), str(tmp)],
                timeout=30,
            )
            tmp.replace(dst)
        finally:
            tmp.unlink(missing_ok=True)
        return {
            "kind": "image",
            "path": str(dst),
            "bytes": dst.stat().st_size,
            "timestamps": [],
        }

    if ext not in _VIDEO_EXTS:
        raise ValueError(f"不支持抽帧网格的文件类型：{src.name}")

    dur = probe_duration(src, ffmpeg_bin=ff)
    if len(timestamps) != 6:
        raise ValueError("A 3 by 2 grid requires six timestamps")
    stamps = resolve_timestamps(dur, timestamps)
    scale_expr = f"scale='if(gte(iw,ih),min({cell_long_edge},iw),-2)':'if(gte(iw,ih),-2,min({cell_long_edge},ih))'"

    with tempfile.TemporaryDirectory(prefix="video-rsi-grid-") as td:
        tdir = Path(td)
        frames: list[Path] = []
        for idx, ts in enumerate(stamps):
            frame_p = tdir / f"f{idx:02d}.png"
            proc = subprocess.run(
                [
                    ff,
                    "-y",
                    "-v",
                    "error",
                    "-ss",
                    f"{ts:.2f}",
                    "-i",
                    str(src),
                    "-frames:v",
                    "1",
                    "-vf",
                    scale_expr,
                    str(frame_p),
                ],
                capture_output=True,
                text=True,
                timeout=30,
            )
            if proc.returncode != 0 or not frame_p.is_file() or frame_p.stat().st_size == 0:
                # 兜底：若尾帧精确 seek 空帧，退回抽首帧
                _run_ffmpeg(
                    [ff, "-y", "-v", "error", "-i", str(src), "-frames:v", "1", "-vf", scale_expr, str(frame_p)],
                    timeout=30,
                )
            frames.append(frame_p)

        cmd = [ff, "-y", "-v", "error"]
        for fp in frames:
            cmd.extend(["-i", str(fp)])
        inputs_tag = "".join(f"[{i}:v]" for i in range(len(frames)))
        filter_complex = (
            f"{inputs_tag}xstack=inputs={len(frames)}:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0:fill=0x11151d[out]"
        )
        tmp = dst.with_name(dst.name + ".tmp.jpg")
        try:
            cmd.extend(
                ["-filter_complex", filter_complex, "-map", "[out]", "-frames:v", "1", "-q:v", str(jpeg_q), str(tmp)]
            )
            _run_ffmpeg(cmd, timeout=30, retries=1)
            tmp.replace(dst)
        finally:
            tmp.unlink(missing_ok=True)

    return {
        "kind": "grid_3x2",
        "path": str(dst),
        "bytes": dst.stat().st_size,
        "duration": dur,
        "timestamps": stamps,
    }


if __name__ == "__main__":
    import argparse
    import json

    cli = argparse.ArgumentParser(description="Create a six-frame visual check for a local clip")
    cli.add_argument("source", type=Path)
    cli.add_argument("destination", type=Path)
    args = cli.parse_args()
    print(json.dumps(extract_frame_grid(args.source, args.destination), ensure_ascii=False))
