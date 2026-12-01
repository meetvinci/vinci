"""Speech and video frames."""

from __future__ import annotations

from .extraction import THREADS, note, outcome, remaining
from .passages import Passages
from .profiles import worker_model

RATE = 16000
WINDOW_SECONDS = 600
PASSAGE_SECONDS = 20
MAX_PASSAGE_SECONDS = 40


def transcribe(path, kind):
    import av
    with av.open(str(path)) as container:
        facts = {"duration_ms": container.duration // 1000 if container.duration else None}
        if kind == "video":
            for _, image in frames(path, [0]):
                facts |= {"width": image.width, "height": image.height}
        phrases, complete = speech(container) if container.streams.audio else ([], True)
    passages, spoken = Passages(), []
    for phrase in [*phrases, None]:
        if spoken and (phrase is None or spoken[-1][1] - spoken[0][0] >= PASSAGE_SECONDS and spoken[-1][2].endswith((".", "?", "!", "…", "。", "？", "！"))
                       or phrase[1] - spoken[0][0] > MAX_PASSAGE_SECONDS):
            passages.add(" ".join(text for _, _, text in spoken), alone=True, kind="transcript",
                         time_start_ms=round(spoken[0][0] * 1000), time_end_ms=round(spoken[-1][1] * 1000))
            spoken = []
        spoken.append(phrase)
    return outcome(passages.done(), [] if complete else [note("time_limit")], **facts)


def speech(container):
    """Whisper's phrases as `(start, end, text)` in seconds, and whether they reach the end. One window at a time: a
    whole long recording does not fit in memory. A window's last phrase may be cut off, so the next one starts with it."""
    import numpy
    from faster_whisper import WhisperModel
    model = WhisperModel(str(worker_model("transcription")), device="cpu", compute_type="int8", cpu_threads=THREADS, local_files_only=True)
    phrases, language, start, audio = [], None, 0.0, numpy.empty(0, numpy.float32)
    blocks = samples(container)
    block = next(blocks, None)
    while block is not None:
        following = next(blocks, None)
        audio = numpy.concatenate([audio, block])
        found, info = model.transcribe(audio, language=language, vad_filter=True, condition_on_previous_text=False)
        kept = []
        for phrase in found:
            if remaining() < 20:
                return phrases + kept, False
            kept.append((start + phrase.start, start + phrase.end, phrase.text.strip()))
        if kept:
            language = info.language
        cut = kept.pop()[0] if following is not None and len(kept) > 1 else start + len(audio) / RATE
        audio, start = audio[round((cut - start) * RATE):], cut
        phrases += kept
        block = following
    return phrases, True


def samples(container):
    import av
    import numpy
    resampler = av.AudioResampler(format="flt", layout="mono", rate=RATE)
    parts, held = [], 0
    for frame in container.decode(audio=0):
        for part in resampler.resample(frame):
            parts.append(part.to_ndarray()[0])
            held += len(parts[-1])
        if held >= WINDOW_SECONDS * RATE:
            yield numpy.concatenate(parts)
            parts, held = [], 0
    parts += [part.to_ndarray()[0] for part in resampler.resample(None)]
    if parts:
        yield numpy.concatenate(parts)


def frames(path, times):
    """`(milliseconds, upright image)` of the frame shown at each time, one near the start when none is asked for."""
    import av
    with av.open(str(path)) as container:
        if not container.streams.video:
            return
        for time in times or [min(1000, (container.duration or 0) // 10_000)]:
            container.seek(time * 1000)
            shown = None
            for frame in container.decode(video=0):
                shown = frame
                if frame.time is None or frame.time * 1000 >= time:
                    break
            if shown is not None:
                yield time, shown.to_image().rotate(shown.rotation, expand=True)
