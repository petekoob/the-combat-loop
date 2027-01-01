"""Generate layered, crisp .wav sound effects for The Combat Loop."""
import math
import os
import wave
import numpy as np

SAMPLE_RATE = 44100
OUT_DIR = "/workspace/assets/audio"
os.makedirs(OUT_DIR, exist_ok=True)


def save_wav(name: str, samples: np.ndarray) -> None:
    path = os.path.join(OUT_DIR, name)
    peak = float(np.max(np.abs(samples))) if len(samples) > 0 else 1.0
    if peak > 0.95:
        samples = samples * (0.92 / peak)
    pcm = np.clip(samples * 32767.0, -32767, 32767).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())


def env_exp(t: np.ndarray, attack: float, decay: float) -> np.ndarray:
    a = np.clip(t / max(attack, 1e-5), 0.0, 1.0)
    d = np.exp(-np.maximum(t - attack, 0.0) / max(decay, 1e-5))
    return a * d


def gen_laser() -> np.ndarray:
    dur = 0.16
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    freq = 980.0 * np.exp(-t * 14.0) + 210.0
    phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    body = 0.6 * np.sin(phase) + 0.25 * np.sign(np.sin(phase * 1.5)) * 0.4
    chirp = 0.3 * np.sin(2 * np.pi * (1600.0 * np.exp(-t * 25.0)) * t)
    noise = np.random.default_rng(1).normal(0, 0.08, len(t)) * np.exp(-t * 35.0)
    return (body + chirp + noise) * env_exp(t, 0.004, 0.055)


def gen_enemy_shot() -> np.ndarray:
    dur = 0.22
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    freq = 540.0 * np.exp(-t * 6.5) + 170.0
    phase = 2 * np.pi * np.cumsum(freq) / SAMPLE_RATE
    wobble = 1.0 + 0.15 * np.sin(2 * np.pi * 38.0 * t)
    sig = (0.55 * np.sin(phase) + 0.3 * np.sin(phase * 2.02)) * wobble
    return sig * env_exp(t, 0.012, 0.085)


def gen_hit() -> np.ndarray:
    dur = 0.18
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    rng = np.random.default_rng(2)
    noise = rng.normal(0, 0.5, len(t))
    # Simple low-pass via rolling average
    kernel = np.ones(8) / 8.0
    noise = np.convolve(noise, kernel, mode="same")
    thump = np.sin(2 * np.pi * (190.0 * np.exp(-t * 16.0) + 55.0) * t)
    ping = 0.3 * np.sin(2 * np.pi * 880.0 * t) * np.exp(-t * 28.0)
    return (0.55 * thump + 0.5 * noise + ping) * env_exp(t, 0.003, 0.06)


def gen_explosion() -> np.ndarray:
    dur = 0.62
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    rng = np.random.default_rng(3)
    noise = rng.normal(0, 1.0, len(t))
    low = np.convolve(noise, np.ones(24) / 24.0, mode="same")
    mid = np.convolve(noise, np.ones(6) / 6.0, mode="same") * np.exp(-t * 8.0)
    boom = np.sin(2 * np.pi * np.cumsum(135.0 * np.exp(-t * 5.5) + 32.0) / SAMPLE_RATE)
    sparkle = 0.18 * np.sin(2 * np.pi * (720.0 + 240.0 * np.sin(45 * t)) * t) * np.exp(-t * 9.0)
    return (0.65 * boom + 0.7 * low + 0.35 * mid + sparkle) * env_exp(t, 0.006, 0.22)


def gen_crystal_keronoid() -> np.ndarray:
    dur = 0.38
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    notes = [(0.0, 880.0), (0.065, 1174.66), (0.13, 1567.98)]
    sig = np.zeros_like(t)
    for start, f in notes:
        mask = t >= start
        dt = np.maximum(t - start, 0.0)
        tone = np.sin(2 * np.pi * f * dt) + 0.35 * np.sin(2 * np.pi * f * 2.0 * dt)
        sig += np.where(mask, tone * env_exp(dt, 0.005, 0.095), 0.0)
    return sig * 0.55


def gen_crystal_energy() -> np.ndarray:
    dur = 0.55
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    notes = [(0.0, 587.33), (0.07, 783.99), (0.14, 1046.5), (0.21, 1396.91)]
    sig = np.zeros_like(t)
    for start, f in notes:
        mask = t >= start
        dt = np.maximum(t - start, 0.0)
        tone = (
            np.sin(2 * np.pi * f * dt)
            + 0.4 * np.sin(2 * np.pi * f * 1.5 * dt)
            + 0.2 * np.sin(2 * np.pi * f * 3.0 * dt)
        )
        sig += np.where(mask, tone * env_exp(dt, 0.008, 0.14), 0.0)
    return sig * 0.5


def gen_lockon_blast() -> np.ndarray:
    dur = 0.68
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    sweep_up = np.sin(2 * np.pi * np.cumsum(320.0 + 1100.0 * np.exp(-np.abs(t - 0.12) * 14.0)) / SAMPLE_RATE)
    beam_freq = 440.0 * np.exp(-t * 2.8) + 120.0
    beam = np.sin(2 * np.pi * np.cumsum(beam_freq) / SAMPLE_RATE)
    harm = 0.45 * np.sin(2 * np.pi * np.cumsum(beam_freq * 2.01) / SAMPLE_RATE)
    rng = np.random.default_rng(7)
    whoosh = np.convolve(rng.normal(0, 0.5, len(t)), np.ones(10) / 10.0, mode="same")
    return (0.45 * sweep_up * np.exp(-t * 8.0) + 0.6 * beam + harm + 0.35 * whoosh) * env_exp(t, 0.015, 0.24)


def gen_shield_pulse() -> np.ndarray:
    dur = 0.45
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    f = 260.0 + 420.0 * np.sin(np.pi * np.clip(t / dur, 0, 1))
    phase = 2 * np.pi * np.cumsum(f) / SAMPLE_RATE
    shimmer = np.sin(phase) + 0.4 * np.sin(phase * 1.5) + 0.2 * np.sin(2 * np.pi * 1240.0 * t) * np.exp(-t * 7.0)
    return shimmer * env_exp(t, 0.02, 0.16) * 0.65


def gen_player_damage() -> np.ndarray:
    dur = 0.32
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    f = 240.0 * np.exp(-t * 6.0) + 75.0
    buzz = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SAMPLE_RATE)) * 0.45
    sub = np.sin(2 * np.pi * np.cumsum(f * 0.5) / SAMPLE_RATE) * 0.55
    rng = np.random.default_rng(9)
    grit = np.convolve(rng.normal(0, 0.4, len(t)), np.ones(8) / 8.0, mode="same")
    return (buzz + sub + grit) * env_exp(t, 0.005, 0.11)


def gen_victory() -> np.ndarray:
    dur = 1.35
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    chords = [
        (0.00, [523.25, 659.25, 783.99], 0.22),
        (0.18, [587.33, 739.99, 880.00], 0.22),
        (0.36, [659.25, 830.61, 987.77], 0.24),
        (0.56, [523.25, 659.25, 783.99, 1046.50], 0.65),
    ]
    sig = np.zeros_like(t)
    for start, freqs, dec in chords:
        mask = t >= start
        dt = np.maximum(t - start, 0.0)
        env = env_exp(dt, 0.012, dec)
        chord_sig = np.zeros_like(t)
        for f in freqs:
            chord_sig += np.sin(2 * np.pi * f * dt) + 0.25 * np.sin(2 * np.pi * f * 2.0 * dt)
        sig += np.where(mask, (chord_sig / len(freqs)) * env, 0.0)
    return sig * 0.7


def gen_engine_ignition() -> np.ndarray:
    """Starship engine ignition: turbine spool-up, sub-bass rumble, and afterburner flare."""
    dur = 1.15
    t = np.linspace(0, dur, int(SAMPLE_RATE * dur), endpoint=False)
    rng = np.random.default_rng(42)

    # Turbine spool-up rising pitch
    spool_freq = 75.0 + 380.0 * (1.0 - np.exp(-t * 3.4)) + 160.0 * (t / dur) ** 2
    spool_phase = 2 * np.pi * np.cumsum(spool_freq) / SAMPLE_RATE
    turbine = (
        0.48 * np.sin(spool_phase)
        + 0.28 * np.sin(spool_phase * 2.0)
        + 0.14 * np.sin(spool_phase * 3.01)
    ) * np.clip(t / 0.14, 0.0, 1.0) * np.exp(-np.maximum(t - 0.55, 0.0) * 2.4)

    # Deep sub-bass thrust rumble
    sub_freq = 44.0 + 48.0 * np.clip(t / 0.45, 0.0, 1.0)
    sub = 0.62 * np.sin(2 * np.pi * np.cumsum(sub_freq) / SAMPLE_RATE) * env_exp(t, 0.08, 0.55)

    # Afterburner ignition whoosh (bursts at t ~ 0.22s)
    noise = rng.normal(0, 1.0, len(t))
    low_roar = np.convolve(noise, np.ones(28) / 28.0, mode="same")
    mid_jet = np.convolve(noise, np.ones(9) / 9.0, mode="same")
    dt_ign = np.maximum(t - 0.18, 0.0)
    ign_mask = (t >= 0.18).astype(float)
    roar_env = ign_mask * env_exp(dt_ign, 0.06, 0.42)
    jet_env = ign_mask * env_exp(dt_ign, 0.03, 0.26)

    # Metallic ignition click/lock at start
    click = 0.45 * np.sin(2 * np.pi * 620.0 * t) * np.exp(-t * 48.0)

    sig = turbine + sub + 0.72 * low_roar * roar_env + 0.38 * mid_jet * jet_env + click
    fade_out = np.clip((dur - t) / 0.18, 0.0, 1.0)
    return sig * fade_out


if __name__ == "__main__":
    save_wav("sfx_laser.wav", gen_laser())
    save_wav("sfx_enemy_shot.wav", gen_enemy_shot())
    save_wav("sfx_hit.wav", gen_hit())
    save_wav("sfx_explosion.wav", gen_explosion())
    save_wav("sfx_keronoid.wav", gen_crystal_keronoid())
    save_wav("sfx_energy_crystal.wav", gen_crystal_energy())
    save_wav("sfx_lockon_blast.wav", gen_lockon_blast())
    save_wav("sfx_shield.wav", gen_shield_pulse())
    save_wav("sfx_damage.wav", gen_player_damage())
    save_wav("sfx_victory.wav", gen_victory())
    save_wav("sfx_engine_ignition.wav", gen_engine_ignition())
    print("Generated 11 layered WAV SFX in", OUT_DIR)

