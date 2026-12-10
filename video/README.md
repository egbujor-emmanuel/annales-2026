# Walkthrough video, as code

The video in release `submission-v1` is cut from these three files. Nothing in it is typed into an editor by hand.

| File | What it does |
|---|---|
| [`capture/record.mjs`](capture/record.mjs) | Records the live app at 1920×1080 with Playwright, at 1x speed, with a visible cursor. Each segment (home, film, judges, heavy, record, how) is saved as `capture/clips/<name>.webm` with a log of named moments (`clips/<name>.log.json`). The signed-in film replays a recorded Netlify account through Playwright routes, so no live token is used. |
| [`walkthrough.json`](walkthrough.json) | The script: one entry per narration line, with its clip, the logged moment it starts on (`"redesigns-0.5"` means half a second before that mark), the on-screen step label and the words. |
| [`compose.py`](compose.py) | Cuts the video with ffmpeg. Each line becomes one segment that lasts 0.5 s + its voice + 1.5 s, so the voice sets the pace and the footage holds its last frame if it runs out. Captions are burned in from the same lines, at most 8 words per chunk. |

The voice is Kokoro `bf_emma`, generated locally (`npx hyperframes tts "<line>" -v bf_emma -o voice/<id>.wav`). The clips, voice files and renders aren't committed; `record.mjs` and the `tts` command regenerate them.
