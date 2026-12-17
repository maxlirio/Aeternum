"""Rebuild the mouth motion tracks after adding or editing a resident recording."""
import json
from pathlib import Path
import subprocess

import numpy as np

root = Path(__file__).resolve().parents[2]
voices = root / 'assets/voices'
rate, fps = 16000, 50

def track(path):
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path),
        '-ar', str(rate), '-ac', '1', '-f', 'f32le', '-'])
    wave = np.frombuffer(raw, dtype='<f4')
    # A 40 ms Hann window every 20 ms. Separate vowel energy from breaths,
    # sibilants and hard consonants. Low formants favour a rounded opening.
    hop = rate // fps
    samples = np.lib.stride_tricks.sliding_window_view(np.pad(wave,hop),2*hop)[::hop]
    bins = np.abs(np.fft.rfft(samples * np.hanning(2*hop))) ** 2
    freq = np.fft.rfftfreq(2*hop, 1/rate)
    def energy(lo,hi):
        return np.sqrt(bins[:,(freq>=lo)&(freq<hi)].sum(axis=1))
    low,mid,high,hiss = [energy(a,b) for a,b in [(95,500),(500,1050),(1050,3000),(3000,7600)]]
    strength = low*.54 + mid + high*.63
    level = np.clip(strength / max(.001,np.percentile(strength,94)),0,1)**.65
    aperture = level*(.52+.62*mid/(strength+.001)) + .11*hiss/(hiss+strength+.25)
    rounding = level*(low-high*1.8)/(low+high+.001)
    # Smooth attacks and anticipate the sound by one sample.
    def pack(values):
        smooth=np.convolve(values,[.16,.32,.34,.18],mode='same')
        return np.clip(np.rint(smooth*15),0,15).astype(int)
    return ''.join('%x%x'%(a,b) for a,b in zip(pack(aperture),pack(.5+.5*rounding)))

tracks = {f.name:track(f) for f in sorted(voices.iterdir()) if f.suffix in ('.mp3','.ogg')}
(voices/'speech.json').write_text(json.dumps({'fps':fps,'tracks':tracks},indent=1)+'\n')
print(len(tracks), 'speech tracks')
