import numpy as np, sounddevice as sd, sys
try:
    rec = sd.rec(int(2*16000), samplerate=16000, channels=1, dtype='float32')
    sd.wait()
    a = rec[:,0]
    peak = float(np.max(np.abs(a))) if a.size else 0.0
    rms = float(np.sqrt(np.mean(a**2))) if a.size else 0.0
    print(f"OK captured {a.size} samples | peak={peak:.4f} rms={rms:.6f}")
except Exception as e:
    print("FAIL:", type(e).__name__, e)
