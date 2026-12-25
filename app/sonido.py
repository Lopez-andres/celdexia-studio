"""Hace el sonido de los avisos: dos notas suaves y bajas. Uso: python3 sonido.py salida.wav"""
import math, struct, sys, wave
R, DUR, PICO = 48000, 0.9, 0.055  # PICO es el volumen: 0.055 = 25 dB por debajo del máximo
NOTAS = [(0.00, 587.33, 1.0), (0.13, 880.00, 0.7)]  # segundo, frecuencia, fuerza
def onda(t):
    s = 0
    for ini, f, k in NOTAS:
        x = t - ini
        if x > 0: s += k * min(1, x / 0.012) * math.exp(-x * 7) * (math.sin(2 * math.pi * f * x) + 0.12 * math.sin(4 * math.pi * f * x) * math.exp(-x * 14))
    return s * min(1, (DUR - t) / 0.08)
S = [onda(i / R) for i in range(int(R * DUR))]
m = max(map(abs, S))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
    w.writeframes(b''.join(struct.pack('<h', round(s / m * PICO * 32767)) for s in S))
