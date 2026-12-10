# Walkthrough video, as code

The video in release `submission-v1` is built from these files. Nothing in it is edited by hand.

| File | What it does |
|---|---|
| [`walkthrough.json`](walkthrough.json) | The script: one entry per narration line, with its on-screen step label and its words. |
| [`capture/frames.mjs`](capture/frames.mjs) | Captures the live app frame by frame. An init script takes over the page's clock (`requestAnimationFrame`, `performance.now`, `Date.now`, timers). For each video frame it sets the scroll and the cursor, advances the clock by exactly 1/30 s, waits until the images on screen have loaded, and takes a screenshot. Nothing is recorded in real time, so no frame can drop or stutter. Each narration line gets its own clip, exactly as long as the line, with the scrolls, cursor moves, clicks and drags written per scene. The signed-in film replays a recorded Netlify account through Playwright routes, so no live token is used. |
| [`compose2.py`](compose2.py) | Adds each line's voice and its step label, fades only where the page changes, and joins the clips. No captions. |
| [`capture/record.mjs`](capture/record.mjs), [`compose.py`](compose.py) | The first cut's real-time recorder and compositor, kept for reference. Real-time recording dropped frames on the film's 3D scenes, which is why `frames.mjs` replaced it. |

The voice is Kokoro `bf_emma`, generated locally (`npx hyperframes tts "<line>" -v bf_emma -o voice/<id>.wav`). The clips, voice files and renders aren't committed. Run `node capture/frames.mjs <fixture.json>`, then `python compose2.py`.
