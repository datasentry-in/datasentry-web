"""
Makes the DPDP demo's guided-tour narration clips with Kokoro (Apache-2.0, runs locally) — after
firma.bz's tour narration (firm-bz/frontend/scripts/tour-narration/generate.py).

The voice is set once, as NARRATION_VOICE in src/modules/app/dpdp/tourNarration.ts: Kokoro's
`af_heart`, its best-rated American English female voice. So are the pauses
it leaves at punctuation (NARRATION_PAUSES), and any words pinned to a pronunciation (PRONOUNCE,
none at present). All come here with the text.

Reads what every card says aloud from the tour's steps (export-text.mjs), remakes only the clips
whose text, voice or pauses changed, removes clips no step uses, and writes the manifest
(src/modules/app/dpdp/tourNarration.manifest.json) with each clip's text hash and length. Beside
each clip in public/dpdp-tour/narration/, <key>.json holds when each word is spoken
([word, start, end] in seconds), for the card to fade its words in as they're read. A card whose
words changed plays no clip (the tour times itself) until this has been run again.

One-time setup (macOS; Kokoro needs Python 3.10–3.12), from the repo root:
    brew install espeak-ng ffmpeg
    python3.12 -m venv scripts/tour-narration/.venv
    scripts/tour-narration/.venv/bin/pip install -r scripts/tour-narration/requirements.txt

Then, from the repo root:
    scripts/tour-narration/.venv/bin/python scripts/tour-narration/generate.py          # changed clips only
    scripts/tour-narration/.venv/bin/python scripts/tour-narration/generate.py --force  # every clip

The first run downloads Kokoro's model (about 330 MB) and the voice (under 1 MB).
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import espeakng_loader

# The espeak-ng bundled with Kokoro's wheel looks for its data where it was built; Homebrew's finds its own.
espeakng_loader.get_library_path = lambda: os.environ.get("ESPEAK_NG_LIBRARY", "/opt/homebrew/lib/libespeak-ng.dylib")
espeakng_loader.get_data_path = lambda: os.environ.get("ESPEAK_NG_DATA", "/opt/homebrew/share/espeak-ng-data")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
from kokoro import KPipeline  # noqa: E402 (after the espeak paths are set)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "dpdp-tour" / "narration"
MANIFEST = ROOT / "src" / "modules" / "app" / "dpdp" / "tourNarration.manifest.json"
RATE = 24000  # Kokoro's sample rate


def spoken_text() -> dict:
    """{ voice, lang, pauses, clips } from the tour's steps, through export-text.mjs."""
    result = subprocess.run(
        ["node", "scripts/tour-narration/export-text.mjs"], cwd=ROOT, capture_output=True, text=True, check=True
    )
    return json.loads(result.stdout)


def encode(audio: np.ndarray, target: Path) -> None:
    """AAC at 64 kbps, evened to one speech loudness so no clip is louder than the next — with the index
    (moov) at the front ("faststart"), so a browser can start playing from the first bytes instead of
    fetching the end of the file first."""
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, audio, RATE)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav.name, "-af", "loudnorm=I=-18:TP=-1.5:LRA=11",
             "-ar", str(RATE), "-ac", "1", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", str(target)],
            check=True,
        )


_pipelines: dict = {}

# Which pause each punctuation mark gets; a token holding more than one mark gets the strongest.
MARKS = (("sentence", ".!?"), ("clause", ":;—–"), ("comma", ",()"))
# How far either side of a mark's own stretch to look for the quiet to put its pause in, in seconds.
REACH = 0.04
FADE = RATE // 200  # 5 ms


def quietest(audio: np.ndarray, start: float, end: float) -> int:
    """The quietest 5 ms between two times (seconds), as a sample: where a pause can go without cutting a sound."""
    a, b = max(0, int(start * RATE)), min(len(audio), int(end * RATE))
    if b - a <= FADE:
        return (a + b) // 2
    energy = np.convolve(np.square(audio[a:b]), np.ones(FADE), "valid")
    return a + int(np.argmin(energy)) + FADE // 2


def pinned(text: str, pronounce: dict) -> str:
    """The text with each pinned word marked with its phonemes ([data](/dˈɑːtə/)), which Kokoro reads as written."""
    for word, phonemes in pronounce.items():
        text = re.sub(rf"\b({re.escape(word)})\b", lambda m: f"[{m.group(1)}](/{phonemes}/)", text, flags=re.IGNORECASE)
    return text


def speak(text: str, voice, lang: str, pauses: dict, pronounce: dict | None = None) -> tuple[np.ndarray, list]:
    """The text in the voice, and when each word is spoken: [word, start, end] in seconds. More silence
    goes in at each punctuation mark with words after it, at the quietest moment around the mark —
    spoken a sentence at a time instead, Kokoro slows every sentence down."""
    pipeline = _pipelines.get(lang) or _pipelines.setdefault(lang, KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M"))
    chunks, words, marks, offset = [], [], [], 0.0
    for result in pipeline(pinned(text, pronounce or {}), voice=voice, speed=1.0):
        for token in result.tokens or []:
            if token.start_ts is None:
                continue
            if any(char.isalnum() for char in token.text):
                words.append([token.text, round(offset + token.start_ts, 2), round(offset + token.end_ts, 2)])
                continue
            kind = next((kind for kind, chars in MARKS if any(char in token.text for char in chars)), None)
            if pauses.get(kind):
                start, end = offset + token.start_ts - REACH, offset + token.end_ts + REACH
                marks.append((start, end, pauses[kind], len(words)))
        chunks.append(np.asarray(result.audio))
        offset += len(result.audio) / RATE
    audio = np.concatenate(chunks)
    marks = [mark for mark in marks if mark[3] < len(words)]  # none after the last word
    if not marks:
        return audio, words
    cuts = np.maximum.accumulate([quietest(audio, start, end) for start, end, _, _ in marks])
    edges = [0, *cuts, len(audio)]
    pieces = []
    for k in range(len(edges) - 1):
        # Faded in and out where it meets a pause, so no cut clicks.
        piece = audio[edges[k]:edges[k + 1]].copy()
        n = min(FADE, len(piece) // 2)
        if k > 0:
            piece[:n] *= np.linspace(0.0, 1.0, n, dtype=audio.dtype)
        pieces.append(piece)
        if k < len(marks):
            piece[len(piece) - n:] *= np.linspace(1.0, 0.0, n, dtype=audio.dtype)
            pieces.append(np.zeros(int(marks[k][2] * RATE), dtype=audio.dtype))
    for i, word in enumerate(words):
        later = sum(pause for _, _, pause, before in marks if before <= i)
        word[1], word[2] = round(word[1] + later, 2), round(word[2] + later, 2)
    return np.concatenate(pieces), words


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="remake every clip, not just the changed ones")
    args = parser.parse_args()

    wanted = spoken_text()
    voice, lang, pauses = wanted["voice"], wanted["lang"], wanted["pauses"]
    pronounce = wanted["pronounce"][lang]
    old = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"clips": {}}
    OUT.mkdir(parents=True, exist_ok=True)

    clips = {}
    made = 0
    for clip in wanted["clips"]:
        key, text, digest = clip["key"], clip["text"], clip["hash"]
        target, timings = OUT / f"{key}.m4a", OUT / f"{key}.json"
        previous = old["clips"].get(key)
        if not args.force and previous and previous["hash"] == digest and target.exists() and timings.exists():
            clips[key] = previous
            continue
        audio, words = speak(text, voice, lang, pauses, pronounce)
        encode(audio, target)
        timings.write_text(json.dumps({"words": words}, ensure_ascii=False, separators=(",", ":")) + "\n")
        clips[key] = {"hash": digest, "seconds": round(len(audio) / RATE, 2)}
        made += 1
        print(f"{key}: {clips[key]['seconds']}s, {len(words)} words", file=sys.stderr)

    removed = 0
    for stale in list(OUT.glob("*.m4a")) + list(OUT.glob("*.json")):
        if stale.stem not in clips:
            stale.unlink()
            removed += 1

    MANIFEST.write_text(json.dumps({"voice": f"{voice} ({lang})", "clips": dict(sorted(clips.items()))}, indent=2) + "\n")
    print(f"{made} made, {len(clips) - made} unchanged, {removed} removed", file=sys.stderr)


if __name__ == "__main__":
    main()
