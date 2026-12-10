"""Cuts walkthrough v2: renders/annales-walkthrough-v2.mp4. No captions.

Footage comes from capture/frames.mjs: renders/frames/<id>.mp4, one file per narration line, already exactly
LEAD + voice + TAIL long and continuous within a page. This adds the line's voice (starting at LEAD), a small step label
in the bottom-left corner, and a short fade only where the page changes. Usage: python compose2.py
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FRAMES = ROOT / "renders" / "frames"
WORK = ROOT / "renders" / "parts2"
OUT = ROOT / "renders" / "annales-walkthrough-v2.mp4"
LEAD = 0.5
FADE = 0.3
FONT = "C\\:/Windows/Fonts/seguisb.ttf"
# Lines that open or close a page; fades go only there, so each page plays as one continuous take.
STARTS = {"intro", "step2", "heavy", "database", "honest", "judges", "close"}
ENDS = {"step1", "step7", "heavy", "database", "honest", "judges", "close"}


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return float(out.strip())


def part(line: dict, index: int) -> Path:
    lid = line["id"]
    video = FRAMES / f"{lid}.mp4"
    length = duration(video)
    label = WORK / f"{lid}.txt"
    label.write_text(line["label"], encoding="utf-8")
    vf = [f"drawtext=fontfile='{FONT}':textfile='{label.relative_to(ROOT).as_posix()}':fontsize=28:fontcolor=white"
          ":box=1:boxcolor=0x15130f@0.88:boxborderw=16:x=40:y=h-th-56"]
    if lid in STARTS:
        vf.append(f"fade=t=in:st=0:d={FADE}")
    if lid in ENDS:
        vf.append(f"fade=t=out:st={length - FADE:.3f}:d={FADE}")
    af = f"adelay={int(LEAD * 1000)}|{int(LEAD * 1000)},apad,atrim=0:{length:.3f}"
    out = WORK / f"{index:02d}_{lid}.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-i", str(ROOT / "voice" / f"{lid}.wav"),
                    "-vf", ",".join(vf), "-af", af, "-map", "0:v", "-map", "1:a",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", "30",
                    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", "-t", f"{length:.3f}", str(out)], check=True, cwd=ROOT)
    return out


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    lines = json.loads((ROOT / "walkthrough.json").read_text(encoding="utf-8"))["lines"]
    parts = [part(line, i) for i, line in enumerate(lines)]
    listing = WORK / "list.txt"
    listing.write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(listing), "-c", "copy",
                    "-movflags", "+faststart", str(OUT)], check=True)
    print(OUT, f"{duration(OUT):.1f}s")


if __name__ == "__main__":
    main()
