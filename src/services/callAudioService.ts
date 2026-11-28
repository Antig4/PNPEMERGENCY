/**
 * PNP EmergencyLink - In-App Call Audio Service
 *
 * Provides telephone ringing and clean connection/disconnection audio cues.
 * Web: Web Audio API synthesized tones (safe, fully stoppable, no continuous buzzing).
 * Native: Built-in vibration patterns.
 */

import { Platform, Vibration } from 'react-native';

let _webCtx: any = null;
let _activeOscillators: Array<{ stop: () => void; gain: any }> = [];

function getWebCtx(): any {
  if (Platform.OS !== 'web') return null;
  if (typeof window === 'undefined') return null;
  if (!('AudioContext' in window) && !('webkitAudioContext' in window)) return null;
  try {
    if (!_webCtx || _webCtx.state === 'closed') {
      _webCtx = new ((window as any).AudioContext || (window as any).webkitAudioContext)();
    }
  } catch (_) {
    return null;
  }
  return _webCtx;
}

async function ensureCtxRunning(): Promise<any> {
  const ctx = getWebCtx();
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch (_) {}
  return ctx;
}

function stopAllWebAudio(): void {
  const list = [..._activeOscillators];
  _activeOscillators = [];
  list.forEach((item) => {
    try {
      if (item.gain) {
        item.gain.gain.setValueAtTime(0, 0);
        item.gain.disconnect();
      }
      item.stop();
    } catch (_) {}
  });
}

/**
 * Play a single frequency tone that automatically stops after durationMs.
 * Returns a cancel function.
 */
function playWebTone(frequency: number, gainValue: number, durationMs: number): () => void {
  let isCancelled = false;
  let oscRef: any = null;
  let gainRef: any = null;

  ensureCtxRunning().then((ctx) => {
    if (!ctx || isCancelled) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      oscRef = osc;
      gainRef = gain;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);

      // Smooth decay at the end of the tone
      if (durationMs > 50) {
        const stopTime = ctx.currentTime + durationMs / 1000;
        gain.gain.setValueAtTime(gainValue, stopTime - 0.04);
        gain.gain.linearRampToValueAtTime(0.001, stopTime);
        osc.stop(stopTime);
      } else {
        osc.stop(ctx.currentTime + durationMs / 1000);
      }

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      const tracker = {
        stop: () => {
          try { osc.stop(); } catch (_) {}
        },
        gain,
      };
      _activeOscillators.push(tracker);

      osc.onended = () => {
        _activeOscillators = _activeOscillators.filter((o) => o !== tracker);
        try { gain.disconnect(); } catch (_) {}
      };
    } catch (_) {}
  }).catch(() => {});

  return () => {
    isCancelled = true;
    try {
      if (gainRef) {
        gainRef.gain.setValueAtTime(0, 0);
        gainRef.disconnect();
      }
      if (oscRef) {
        oscRef.stop();
      }
    } catch (_) {}
  };
}

/**
 * Standard telephone ring cadence:
 * 1000ms tone, followed by 2000ms silence.
 */
function playWebRingback(isOutgoing: boolean): () => void {
  let isStopped = false;
  let currentToneStops: Array<() => void> = [];
  let ringTimer: any = null;

  const ringCycle = () => {
    if (isStopped) return;
    currentToneStops = [];

    // Outgoing = standard 440Hz US dial ringback; Incoming = 440+480 dual tone
    if (isOutgoing) {
      currentToneStops.push(playWebTone(440, 0.12, 1000));
    } else {
      currentToneStops.push(playWebTone(440, 0.10, 1000));
      currentToneStops.push(playWebTone(480, 0.10, 1000));
    }

    ringTimer = setTimeout(() => {
      if (!isStopped) {
        ringCycle();
      }
    }, 3000);
  };

  ringCycle();

  return () => {
    isStopped = true;
    if (ringTimer) clearTimeout(ringTimer);
    currentToneStops.forEach((stop) => {
      try { stop(); } catch (_) {}
    });
  };
}

/**
 * Short, pleasant 2-note connect chime (only 250ms total, then silence).
 */
function playWebConnectChime(): void {
  ensureCtxRunning().then((ctx) => {
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Note 1: 523Hz (C5) for 90ms
      const osc1 = ctx.createOscillator();
      const g1 = ctx.createGain();
      osc1.frequency.setValueAtTime(523, now);
      g1.gain.setValueAtTime(0.12, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc1.connect(g1);
      g1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.12);

      // Note 2: 659Hz (E5) for 130ms
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.frequency.setValueAtTime(659, now + 0.08);
      g2.gain.setValueAtTime(0.12, now + 0.08);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc2.connect(g2);
      g2.connect(ctx.destination);
      osc2.start(now + 0.08);
      osc2.stop(now + 0.22);
    } catch (_) {}
  }).catch(() => {});
}

/**
 * Short disconnect tone (2 quick beeps).
 */
function playWebDisconnectTone(): void {
  playWebTone(440, 0.12, 120);
  setTimeout(() => playWebTone(380, 0.12, 160), 160);
}

class CallAudioService {
  private webRingStop: (() => void) | null = null;
  private _nativeRingInterval: ReturnType<typeof setInterval> | null = null;
  private isRinging: boolean = false;

  startRinging(isOutgoing: boolean = true) {
    if (this.isRinging) return; // Prevent multiple overlapping ringings
    this.stopAll();
    this.isRinging = true;

    if (Platform.OS === 'web') {
      this.webRingStop = playWebRingback(isOutgoing);
    } else {
      const pattern = isOutgoing ? [0, 300, 700] : [0, 500, 200, 500];
      try {
        Vibration.vibrate(pattern);
        this._nativeRingInterval = setInterval(() => Vibration.vibrate(pattern), 3000);
      } catch (_) {}
    }
  }

  /**
   * Play connect chime only - NO continuous tone, completely quiet afterwards.
   */
  startConnected() {
    this.stopAll();
    if (Platform.OS === 'web') {
      playWebConnectChime();
    } else {
      try {
        Vibration.vibrate([0, 100, 80, 100]);
      } catch (_) {}
    }
  }

  playEnded() {
    this.stopAll();
    if (Platform.OS === 'web') {
      playWebDisconnectTone();
    } else {
      try {
        Vibration.vibrate([0, 80, 60, 80]);
      } catch (_) {}
    }
  }

  stopAll() {
    this.isRinging = false;
    try {
      this.webRingStop?.();
    } catch (_) {}
    this.webRingStop = null;

    stopAllWebAudio();

    if (this._nativeRingInterval) {
      clearInterval(this._nativeRingInterval);
      this._nativeRingInterval = null;
    }
    if (Platform.OS !== 'web') {
      try {
        Vibration.cancel();
      } catch (_) {}
    }
  }
}

export const callAudioService = new CallAudioService();
