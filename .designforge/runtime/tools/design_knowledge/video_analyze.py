"""Optional stdlib-only video reference analysis using FFmpeg/ffprobe.

Extracts metadata, scene-change timestamps, and bounded representative JPEG
frames so host agents can visually inspect motion references without claiming
unobserved scroll triggers or inferred easing curves.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

PTS_TIME_RE = re.compile(r"pts_time:([0-9]+(?:\.[0-9]+)?)")

DEFAULT_ANALYSIS_TEMPLATE = {
    "compositionAndFocalPoints": "",
    "typographyAndHierarchy": "",
    "colorRelationships": "",
    "motionAndTransitions": {
        "observedChanges": [],
        "textReveals": "",
        "parallaxOrScroll": "UNVERIFIED (cannot establish scroll trigger from sampled frames alone unless visible or developer-supplied)",
        "hoverOrPageTransitions": "",
        "circularGalleryOr3D": "",
    },
    "responsiveAndReducedMotion": "",
    "observedFacts": [],
    "inferredChoices": [],
}


def _resolve_tool(name: str, explicit_path: str | None) -> str | None:
    if explicit_path:
        p = Path(explicit_path)
        return str(p) if p.is_file() and os.access(p, os.X_OK) else None
    return shutil.which(name)


def _probe_video(ffprobe_bin: str, video_path: Path) -> dict[str, Any]:
    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=codec_name,width,height,r_frame_rate,avg_frame_rate,nb_frames,duration",
        "-show_entries",
        "format=duration,size",
        "-of",
        "json",
        str(video_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed: {proc.stderr.strip() or 'unknown error'}")
    raw = json.loads(proc.stdout or "{}")
    stream = (raw.get("streams") or [{}])[0]
    fmt = raw.get("format") or {}

    duration_str = stream.get("duration") or fmt.get("duration")
    duration_sec = round(float(duration_str), 3) if duration_str else None

    fps = None
    rate = stream.get("avg_frame_rate") or stream.get("r_frame_rate")
    if isinstance(rate, str) and "/" in rate:
        num_s, den_s = rate.split("/", 1)
        try:
            den = float(den_s)
            if den > 0:
                fps = round(float(num_s) / den, 2)
        except ValueError:
            fps = None

    return {
        "codec": stream.get("codec_name"),
        "width": stream.get("width"),
        "height": stream.get("height"),
        "fps": fps,
        "durationSec": duration_sec,
        "sizeBytes": int(fmt["size"]) if fmt.get("size") else None,
        "nbFrames": int(stream["nb_frames"]) if str(stream.get("nb_frames", "")).isdigit() else None,
    }


def _detect_scene_changes(ffmpeg_bin: str, video_path: Path, threshold: float) -> list[float]:
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-i",
        str(video_path),
        "-vf",
        f"select='gt(scene,{threshold})',showinfo",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    timestamps: list[float] = []
    for match in PTS_TIME_RE.finditer(proc.stderr or ""):
        ts = round(float(match.group(1)), 3)
        if not timestamps or abs(ts - timestamps[-1]) >= 0.05:
            timestamps.append(ts)
    return timestamps


def _pick_timestamps(duration_sec: float | None, scene_changes: list[float], max_frames: int) -> list[tuple[float, str]]:
    if max_frames <= 0:
        return []
    candidates: list[tuple[float, str]] = [(0.0, "start")]
    for ts in scene_changes:
        candidates.append((ts, "scene-change"))
    if duration_sec and duration_sec > 0.2:
        candidates.append((round(max(0.0, duration_sec - 0.1), 3), "end"))

    # Deduplicate close timestamps while keeping start / scene-change labels.
    deduped: list[tuple[float, str]] = []
    for ts, reason in sorted(candidates, key=lambda x: x[0]):
        if not deduped or abs(ts - deduped[-1][0]) >= 0.12:
            deduped.append((ts, reason))

    # Fill evenly across duration if we have room under max_frames.
    if duration_sec and duration_sec > 0.5 and len(deduped) < max_frames:
        needed = max_frames - len(deduped)
        for i in range(1, needed + 1):
            ts = round((duration_sec * i) / (needed + 1), 3)
            if all(abs(ts - existing[0]) >= 0.12 for existing in deduped):
                deduped.append((ts, "uniform-sample"))

    deduped.sort(key=lambda x: x[0])
    if len(deduped) <= max_frames:
        return deduped

    # Subsample evenly preserving first and last.
    idxs = [round(i * (len(deduped) - 1) / (max_frames - 1)) for i in range(max_frames)]
    return [deduped[i] for i in idxs]


def _extract_frame(ffmpeg_bin: str, video_path: Path, timestamp_sec: float, out_path: Path) -> bool:
    cmd = [
        ffmpeg_bin,
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        f"{timestamp_sec:.3f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-q:v",
        "4",
        "-y",
        str(out_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    return proc.returncode == 0 and out_path.is_file()


def analyze_video(request: dict[str, Any]) -> dict[str, Any]:
    video_raw = request.get("videoPath")
    if not isinstance(video_raw, str) or not video_raw.strip():
        raise ValueError("videoPath must be a non-empty string")
    video_path = Path(video_raw).expanduser().resolve()
    if not video_path.is_file():
        raise ValueError(f"Video file not found: {video_path}")

    max_frames = int(request.get("maxFrames", 8))
    if max_frames < 1 or max_frames > 24:
        raise ValueError("maxFrames must be between 1 and 24")

    scene_threshold = float(request.get("sceneThreshold", 0.28))
    if scene_threshold <= 0 or scene_threshold >= 1:
        raise ValueError("sceneThreshold must be between 0 and 1 (exclusive)")

    out_dir_raw = request.get("outDir")
    out_dir = Path(out_dir_raw).expanduser().resolve() if isinstance(out_dir_raw, str) and out_dir_raw.strip() else None

    ffmpeg_bin = _resolve_tool("ffmpeg", request.get("ffmpegPath"))
    ffprobe_bin = _resolve_tool("ffprobe", request.get("ffprobePath"))

    if not ffmpeg_bin or not ffprobe_bin:
        return {
            "schemaVersion": 1,
            "status": "UNVERIFIED",
            "videoPath": str(video_path),
            "toolAvailability": {
                "ffmpeg": bool(ffmpeg_bin),
                "ffprobe": bool(ffprobe_bin),
            },
            "reason": "Optional ffmpeg/ffprobe binaries are unavailable; frame extraction skipped.",
            "fallback": "Continue with developer-supplied notes or manually exported screenshots and mark motion timing as inferred-default.",
            "metadata": None,
            "sceneChangesSec": [],
            "frames": [],
            "limitations": [
                "A sampled video cannot establish a scroll trigger unless the interaction is visible or supplied by the developer.",
                "No frames were extracted because ffmpeg/ffprobe were not available.",
            ],
            "analysisTemplate": DEFAULT_ANALYSIS_TEMPLATE,
        }

    metadata = _probe_video(ffprobe_bin, video_path)
    scene_changes = _detect_scene_changes(ffmpeg_bin, video_path, scene_threshold)
    chosen = _pick_timestamps(metadata.get("durationSec"), scene_changes, max_frames)

    frames: list[dict[str, Any]] = []
    if out_dir is not None:
        out_dir.mkdir(parents=True, exist_ok=True)
        for idx, (ts, reason) in enumerate(chosen):
            frame_path = out_dir / f"frame-{idx:03d}-{ts:.2f}s.jpg"
            extracted = _extract_frame(ffmpeg_bin, video_path, ts, frame_path)
            if extracted:
                frames.append(
                    {
                        "index": idx,
                        "timestampSec": ts,
                        "reason": reason,
                        "path": str(frame_path),
                    }
                )
    else:
        for idx, (ts, reason) in enumerate(chosen):
            frames.append(
                {
                    "index": idx,
                    "timestampSec": ts,
                    "reason": reason,
                    "path": None,
                }
            )

    return {
        "schemaVersion": 1,
        "status": "READY_FOR_INSPECTION" if frames else "METADATA_ONLY",
        "videoPath": str(video_path),
        "toolAvailability": {
            "ffmpeg": True,
            "ffprobe": True,
        },
        "metadata": metadata,
        "sceneThreshold": scene_threshold,
        "sceneChangesSec": scene_changes,
        "frames": frames,
        "limitations": [
            "Observed facts must be recorded separately from inferred implementation choices.",
            "A sampled video cannot establish a scroll trigger or CSS easing curve unless the interaction is visible or supplied by the developer.",
        ],
        "analysisTemplate": DEFAULT_ANALYSIS_TEMPLATE,
    }


def main() -> int:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        if not isinstance(payload, dict):
            raise ValueError("Input JSON must be an object")
        result = analyze_video(payload)
        sys.stdout.write(json.dumps(result, indent=2) + "\n")
        return 0
    except Exception as exc:
        sys.stderr.write(f"Error: {exc}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
