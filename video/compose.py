"""Cuts the ANNALES walkthrough (DEXTRA style): renders/annales-walkthrough.mp4.

One segment per narration line: real 1x footage from capture/clips/<clip>.webm starting at a logged moment, a label
in the corner, the line's voice (voice/<id>.wav, Kokoro bf_emma). The voice is the clock: a segment lasts
LEAD + voice + TAIL, and if the footage runs out its last frame holds. Captions are burned in from the same lines,
at most 8 words per chunk. Usage: python compose.py
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLIPS = ROOT / "capture" / "clips"
R = ROOT / "renders"
WORK = R / "parts"
LEAD, TAIL = 0.5, 1.5
FONT = "C\\:/Windows/Fonts/segoeuib.ttf"
ENC = ["-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]


def dur(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return float(out.strip())


def resolve(clip: str, at) -> float:
    """A number of seconds, or '<logged label>[+-offset]' from the clip's click log."""
    if isinstance(at, (int, float)):
        return float(at)
    log = json.loads((CLIPS / f"{clip}.log.json").read_text(encoding="utf-8"))
    for sign in ("-", "+"):
        if sign in at:
            name, off = at.rsplit(sign, 1)
            base = next(e["atMs"] for e in log if e["label"] == name) / 1000
            return base + (float(off) if sign == "+" else -float(off))
    return next(e["atMs"] for e in log if e["label"] == at) / 1000


def segment(i: int, line: dict) -> tuple[Path, float]:
    voice = ROOT / "voice" / f"{line['id']}.wav"
    length = LEAD + dur(voice) + TAIL
    start = max(0.0, resolve(line["clip"], line["from"]))
    label_file = WORK / f"{i:02d}-label.txt"
    label_file.write_text(line["label"], encoding="utf-8")
    vf = (f"[0:v]fps=30,scale=1920:1080:flags=lanczos,tpad=stop_mode=clone:stop_duration={length:.3f},"
          f"trim=0:{length:.3f},setpts=PTS-STARTPTS,"
          f"drawtext=fontfile='{FONT}':textfile='{label_file.relative_to(ROOT).as_posix()}':fontsize=30:fontcolor=white:"
          f"box=1:boxcolor=0x15130f@0.92:boxborderw=14:x=40:y=40,"
          f"fade=t=in:st=0:d=0.25,fade=t=out:st={length - 0.3:.3f}:d=0.3[vout];"
          f"[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(LEAD * 1000)}:all=1,apad,atrim=0:{length:.3f}[aout]")
    out = WORK / f"{i:02d}-{line['id']}.mp4"
    script = WORK / f"{i:02d}.filter"
    script.write_text(vf, encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{start:.3f}", "-i", str(CLIPS / f"{line['clip']}.webm"),
                    "-i", str(voice), "-filter_complex_script", str(script.relative_to(ROOT)), "-map", "[vout]", "-map", "[aout]",
                    "-t", f"{length:.3f}", *ENC, str(out)], check=True, cwd=ROOT)
    return out, length


def chunks(text: str) -> list[str]:
    """At most 8 words per caption; a 1-2 word tail joins the chunk before."""
    words = text.split()
    parts = [words[k:k + 8] for k in range(0, len(words), 8)]
    if len(parts) > 1 and len(parts[-1]) <= 2:
        parts[-2] += parts.pop()
    return [" ".join(p) for p in parts]


def stamp(t: float) -> str:
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")


def captions(lines: list[dict], starts: list[float]) -> str:
    """Each line's chunks are timed by their share of its characters across the voice."""
    cues, n = [], 1
    for line, start in zip(lines, starts):
        voice = dur(ROOT / "voice" / f"{line['id']}.wav")
        parts = chunks(line["caption"] if "caption" in line else line["text"])
        total = sum(len(p) for p in parts)
        t = start + LEAD
        for p in parts:
            d = voice * len(p) / total
            cues.append(f"{n}\n{stamp(t)} --> {stamp(t + d)}\n{p}\n")
            n += 1
            t += d
    return "\n".join(cues)


def main() -> None:
    WORK.mkdir(parents=True, exist_ok=True)
    lines = json.loads((ROOT / "walkthrough.json").read_text(encoding="utf-8"))["lines"]
    parts, starts, clock = [], [], 0.0
    for i, line in enumerate(lines):
        out, length = segment(i, line)
        parts.append(out)
        starts.append(clock)
        clock += length
    (WORK / "list.txt").write_text("".join(f"file '{p.as_posix()}'\n" for p in parts), encoding="utf-8")
    joined = WORK / "joined.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(WORK / "list.txt"), "-c", "copy",
                    str(joined)], check=True)
    srt = R / "annales-walkthrough.srt"
    srt.write_text(captions(lines, starts), encoding="utf-8")
    style = "FontName=Segoe UI Semibold,FontSize=17,PrimaryColour=&H00FFFFFF,BackColour=&HC0100F0B,BorderStyle=4,Outline=6,Shadow=0,MarginV=34"
    final = R / "annales-walkthrough.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined.relative_to(ROOT)),
                    "-vf", f"subtitles={srt.relative_to(ROOT).as_posix()}:force_style='{style}'",
                    *ENC, "-movflags", "+faststart", str(final.relative_to(ROOT))], check=True, cwd=ROOT)
    print(final, f"{dur(final):.1f}s")


if __name__ == "__main__":
    main()
