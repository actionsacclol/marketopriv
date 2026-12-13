# Krypt Marketo "My voice": the user's own voice, on their own GPU, free.
# Chatterbox (MIT, Resemble AI) reads a line in a voice made from the user's recordings; the hub starts this
# server on demand with the Python that has Chatterbox installed and talks to it on 127.0.0.1 only.
#
#   GET  /health                    -> {"ready", "device", "error"?}
#   POST /speak {voice_dir, text, out, exaggeration?, cfg?, temperature?, seed?}
#        -> writes a 24 kHz mono 16-bit WAV to `out`; answers {"ok", "dur", "words": [start s, ...]}
#
# voice_dir holds conds.pt (the voice: speaker settings + sample) and optionally lora/ (trained on the user's
# speech). Word times come from faster-whisper when it is installed (captions), else they are left out.
import json, os, sys, threading, time, traceback, wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 47821
TOKEN = os.environ.get("MK_VOICE_TOKEN", "")
state = {"ready": False, "device": None, "error": None, "model": None, "voice": None, "whisper": None}
lock = threading.Lock()


def load():
    try:
        import torch
        from chatterbox.tts import ChatterboxTTS
        dev = "cuda" if torch.cuda.is_available() else "cpu"
        state["model"] = ChatterboxTTS.from_pretrained(device=dev)
        state["base_tfmr"] = state["model"].t3.tfmr
        state["device"] = dev
        try:
            from faster_whisper import WhisperModel
            state["whisper"] = WhisperModel("small.en", device=dev, compute_type="float16" if dev == "cuda" else "int8")
        except Exception:
            state["whisper"] = None
        state["ready"] = True
    except Exception as e:
        state["error"] = f"{type(e).__name__}: {e}"
        traceback.print_exc()


def use_voice(voice_dir):
    """The voice's settings, and its trained part when it has one (only one voice is loaded at a time)."""
    if state["voice"] == voice_dir:
        return
    import torch
    from chatterbox.tts import Conditionals
    m = state["model"]
    m.conds = Conditionals.load(os.path.join(voice_dir, "conds.pt"), map_location=state["device"]).to(state["device"])
    m.t3.tfmr = state["base_tfmr"]
    lora = os.path.join(voice_dir, "lora")
    if os.path.isdir(lora):
        import copy
        from peft import PeftModel
        m.t3.tfmr = PeftModel.from_pretrained(copy.deepcopy(state["base_tfmr"]), lora).merge_and_unload()
        m.t3.eval()
    state["voice"] = voice_dir


def align(text, heard, dur):
    """One start time per word of `text` (split on spaces, as the hub's captions split it): the heard words matched
    to the text, and the ones speech-to-text missed placed between their neighbours by their length."""
    import difflib, re
    norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
    words = text.split()
    if not words:
        return []
    a = [norm(x) for x in words]
    b = [norm(h[0]) for h in heard]
    times = [None] * len(words)
    for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            times[blk.a + k] = heard[blk.b + k][1]
    # A first word speech-to-text missed starts the line (the clip begins as the voice does).
    times[0] = times[0] if times[0] is not None else 0.0
    end = max(dur - 0.15, times[0])
    i = 0
    while i < len(words):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < len(words) and times[j] is None:
            j += 1
        t0 = times[i - 1]
        t1 = times[j] if j < len(words) else end
        span = [len(words[k]) + 1 for k in range(i - 1, j)]
        tot = sum(span) or 1
        acc = 0
        for k in range(i, j):
            acc += span[k - i]
            times[k] = t0 + (t1 - t0) * acc / tot
        i = j
    for k in range(1, len(times)):
        times[k] = max(times[k], times[k - 1])
    return [round(t, 3) for t in times]


def word_starts(path, text):
    w = state["whisper"]
    if w is None:
        return None
    try:
        segs, info = w.transcribe(path, word_timestamps=True, beam_size=3, initial_prompt=text[:200], condition_on_previous_text=False)
        heard = [(x.word.strip(), x.start) for s in segs for x in (s.words or [])]
        return align(text, heard, info.duration)
    except Exception:
        # The graphics-card build of the speech-to-text needs libraries a computer may lack: the CPU one always works.
        if getattr(w, "_mk_cpu", False):
            return None
        from faster_whisper import WhisperModel
        state["whisper"] = WhisperModel("base.en", device="cpu", compute_type="int8")
        state["whisper"]._mk_cpu = True
        return word_starts(path, text)


def speak(req):
    import numpy as np, torch
    m = state["model"]
    with lock:
        use_voice(req["voice_dir"])
        if req.get("seed") is not None:
            torch.manual_seed(int(req["seed"]))
        wav = m.generate(req["text"], exaggeration=float(req.get("exaggeration", 0.5)), cfg_weight=float(req.get("cfg", 0.5)),
                         temperature=float(req.get("temperature", 0.8)))
    x = wav.squeeze(0).numpy()
    x = np.clip(x, -1, 1)
    out = req["out"]
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with wave.open(out + ".part", "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(m.sr)
        f.writeframes((x * 32767).astype("<i2").tobytes())
    os.replace(out + ".part", out)
    res = {"ok": True, "dur": len(x) / m.sr}
    words = word_starts(out, req["text"])
    if words is not None:
        res["words"] = words
    return res


# ── Making a voice from the user's recordings ───────────────────────────────
# Every file (video or audio) is read for speech; the speech that is one person (the main speaker across the files)
# is kept; the 10 s stretch of it that gives the closest copy is picked by test and used as the voice's sample. Writes <voice_dir>/conds.pt + sample.wav + meta.json.
job = {"state": "idle", "step": "", "done": 0, "total": 0, "error": None, "voice_dir": None}


def enroll(req):
    import numpy as np, torch, librosa
    from faster_whisper.audio import decode_audio
    from chatterbox.models.t3.modules.cond_enc import T3Cond
    m = state["model"]
    w = state["whisper"]
    if w is None:
        raise RuntimeError("faster-whisper is missing from the voice install")
    files, out_dir, name = req["files"], req["voice_dir"], req.get("name") or "My voice"
    max_speech = float(req.get("max_minutes", 90)) * 60
    unit = lambda e: e / (np.linalg.norm(e) + 1e-9)
    with lock:
        # Made with the plain model, whatever voice was loaded before.
        m.t3.tfmr = state["base_tfmr"]
        state["voice"] = None
    clips = []  # (file index, start, end, embedding)
    job.update(total=len(files), done=0)
    speech = 0.0
    for i, f in enumerate(files):
        job.update(step=f"Listening to {os.path.basename(f)}", done=i)
        try:
            a = decode_audio(f, sampling_rate=16000)
        except Exception:
            continue
        segs, _ = w.transcribe(a, vad_filter=True, beam_size=1, condition_on_previous_text=False)
        for s in segs:
            if s.end - s.start < 2 or s.end - s.start > 20 or s.avg_logprob < -0.6 or s.no_speech_prob > 0.4:
                continue
            x = a[int(s.start * 16000): int(s.end * 16000)]
            if np.abs(x).max() < 0.02:
                continue
            with lock:
                e = unit(m.ve.embeds_from_wavs([x], sample_rate=16000)[0])
            clips.append((i, s.start, s.end, e))
            speech += s.end - s.start
        if speech > max_speech:
            break
    if len(clips) < 5:
        raise RuntimeError("Not enough clear talking found in those files (needs at least a minute of one person speaking).")
    # The main speaker: start from everything, then keep what sounds like the middle of it (twice).
    E = np.stack([c[3] for c in clips])
    center = unit(E.mean(0))
    for th in (0.70, 0.78):
        keep = E @ center >= th
        if keep.sum() >= 5:
            center = unit(E[keep].mean(0))
    sims = E @ center
    mine = [c for c, s in zip(clips, sims) if s >= 0.80]
    if len(mine) < 5:
        raise RuntimeError("The talking in those files is not mostly one person, so no voice was made.")
    # Candidate samples: runs of back-to-back clips of the main speaker, at least 10.5 s long.
    by_sim = {(c[0], c[1]): float(s) for c, s in zip(clips, sims)}
    mine.sort(key=lambda c: (c[0], c[1]))
    runs, cur = [], []
    for c in mine:
        if cur and (c[0] != cur[-1][0] or c[1] - cur[-1][2] > 0.5):
            runs.append(cur); cur = []
        cur.append(c)
    runs.append(cur)
    runs = [r for r in runs if r and r[-1][2] - r[0][1] >= 10.5]
    runs.sort(key=lambda r: -np.mean([by_sim[(c[0], c[1])] for c in r]))
    starts = [(r[0][0], r[0][1]) for r in runs[:8]] or [(mine[0][0], mine[0][1])]
    test_line = "In this town, nobody locks their doors. Then one night, every door on Maple Street was open."
    best = None
    job.update(step="Trying samples", total=len(starts), done=0)
    for k, (fi, st) in enumerate(starts):
        a24 = decode_audio(files[fi], sampling_rate=24000)[int(st * 24000): int((st + 11) * 24000)]
        os.makedirs(out_dir, exist_ok=True)
        cand = os.path.join(out_dir, f"cand{k}.wav")
        import soundfile as sf
        sf.write(cand, a24, 24000)
        with lock:
            # The sample as it is: averaging the voice over many clips sounded worse to the user (2026-12-11).
            m.prepare_conditionals(cand)
            state["voice"] = None
            wav = m.generate(test_line)
            x = librosa.resample(wav.squeeze(0).numpy(), orig_sr=m.sr, target_sr=16000)
            score = float(unit(m.ve.embeds_from_wavs([x], sample_rate=16000).mean(0)) @ center)
        if best is None or score > best[0]:
            best = (score, cand, m.conds)
        job.update(done=k + 1)
    score, cand, conds = best
    conds.t3.cond_prompt_speech_emb = None
    conds.save(os.path.join(out_dir, "conds.pt"))
    os.replace(cand, os.path.join(out_dir, "sample.wav"))
    for f in os.listdir(out_dir):
        if f.startswith("cand") and f.endswith(".wav"):
            os.remove(os.path.join(out_dir, f))
    meta = {"name": name, "made": time.strftime("%Y-%m-%d"), "minutes": round(sum(c[2] - c[1] for c in mine) / 60, 1), "score": round(score, 3)}
    json.dump(meta, open(os.path.join(out_dir, "meta.json"), "w"))
    state["voice"] = None
    return meta


def run_job(req):
    try:
        job.update(state="running", error=None, voice_dir=req["voice_dir"])
        meta = enroll(req)
        job.update(state="done", step="", result=meta)
    except Exception as e:
        traceback.print_exc()
        job.update(state="error", error=f"{e}")


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def authed(self):
        return not TOKEN or self.headers.get("X-Token") == TOKEN

    def do_GET(self):
        if not self.authed():
            return self.send(403, {"ok": False})
        if self.path == "/health":
            return self.send(200, {"ready": state["ready"], "device": state["device"], "error": state["error"]})
        if self.path == "/job":
            return self.send(200, job)
        self.send(404, {"ok": False})

    def do_POST(self):
        if not self.authed():
            return self.send(403, {"ok": False})
        if self.path not in ("/speak", "/enroll"):
            return self.send(404, {"ok": False})
        if not state["ready"]:
            return self.send(503, {"ok": False, "error": state["error"] or "loading"})
        if self.path == "/enroll":
            n = int(self.headers.get("Content-Length", "0"))
            req = json.loads(self.rfile.read(n) or b"{}")
            if job["state"] == "running":
                return self.send(409, {"ok": False, "error": "a voice is being made already"})
            threading.Thread(target=run_job, args=(req,), daemon=True).start()
            return self.send(200, {"ok": True})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            req = json.loads(self.rfile.read(n) or b"{}")
            t = time.time()
            res = speak(req)
            res["secs"] = round(time.time() - t, 2)
            self.send(200, res)
        except Exception as e:
            traceback.print_exc()
            self.send(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})


if __name__ == "__main__":
    threading.Thread(target=load, daemon=True).start()
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), H)
    print(f"listening {PORT}", flush=True)
    # The hub owns this process: when the hub goes, stdin closes and so does the server.
    # The hub owns this process: when the hub's process ends, so does the server. (Not by reading stdin: on Windows a
    # read waiting on the stdin pipe makes every DLL load wait behind it, and the model never loaded.)
    def watch_parent():
        pid = int(os.environ.get("MK_PARENT_PID", "0") or 0)
        if not pid:
            return
        if os.name == "nt":
            import ctypes
            k = ctypes.windll.kernel32
            h = k.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
            if not h:
                os._exit(0)
            k.WaitForSingleObject(h, 0xFFFFFFFF)
        else:
            while os.getppid() == pid:
                time.sleep(2)
        os._exit(0)
    threading.Thread(target=watch_parent, daemon=True).start()
    srv.serve_forever()
