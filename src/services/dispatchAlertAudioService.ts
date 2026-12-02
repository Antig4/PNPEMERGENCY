/**
 * PNP EmergencyLink — Patrol Officer Emergency Dispatch Alert Audio Service (Native)
 *
 * Plays the exact same three-beep dispatch WAV alert as Station Desk
 * (`pnp_emergency_dispatch_alert.wav`) on repeat while the Patrol Officer
 * New Emergency Dispatch modal is active, stopping immediately on Accept / Decline.
 */

import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

const ALERT_SOUND = require('../../assets/audio/pnp_emergency_dispatch_alert.wav');

class DispatchAlertAudioService {
  private isPlaying = false;
  private sessionSeq = 0;
  private loopTimer: ReturnType<typeof setTimeout> | null = null;
  private activePlayer: any = null;
  private activeSub: any = null;

  public async startAlert(): Promise<void> {
    if (this.isPlaying) return;
    if (Platform.OS === 'web') return;

    this.isPlaying = true;
    const mySession = ++this.sessionSeq;

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
        allowsBackgroundRecording: false,
        interruptionMode: 'doNotMix',
      } as any);
    } catch (_) {}

    if (!this.isPlaying || mySession !== this.sessionSeq) return;
    this.runLoop(mySession);
  }

  private async runLoop(mySession: number): Promise<void> {
    while (this.isPlaying && mySession === this.sessionSeq) {
      await this.playOnePass(mySession);
      if (!this.isPlaying || mySession !== this.sessionSeq) break;

      await new Promise<void>((resolve) => {
        this.loopTimer = setTimeout(resolve, 700);
      });
    }
  }

  private playOnePass(mySession: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.isPlaying || mySession !== this.sessionSeq) {
        resolve();
        return;
      }

      let finished = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      let hasStarted = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        if (pollTimer) clearInterval(pollTimer);
        if (this.activeSub?.remove) {
          try { this.activeSub.remove(); } catch (_) {}
        }
        this.activeSub = null;
        if (this.activePlayer) {
          try { this.activePlayer.pause?.(); } catch (_) {}
          try { this.activePlayer.remove?.(); } catch (_) {}
          this.activePlayer = null;
        }
        resolve();
      };

      try {
        const player = createAudioPlayer(ALERT_SOUND);
        this.activePlayer = player;
        player.volume = 0.95;

        if (typeof player.addListener === 'function') {
          this.activeSub = player.addListener('playbackStatusUpdate', (status: any) => {
            if (status?.playing) hasStarted = true;
            if (status?.didJustFinish || (hasStarted && status?.playing === false)) {
              finish();
            }
          });
        }

        pollTimer = setInterval(() => {
          if (!this.isPlaying || mySession !== this.sessionSeq) {
            finish();
            return;
          }
          if (player.playing === true) {
            hasStarted = true;
          } else if (hasStarted && player.playing === false) {
            finish();
          }
        }, 60);

        fallbackTimer = setTimeout(finish, 2600);
        player.play();
      } catch (e) {
        console.warn('[dispatchAlertAudioService] Play error:', e);
        finish();
      }
    });
  }

  public stopAlert(): void {
    this.isPlaying = false;
    this.sessionSeq++;

    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.activeSub?.remove) {
      try { this.activeSub.remove(); } catch (_) {}
    }
    this.activeSub = null;

    if (this.activePlayer) {
      const p = this.activePlayer;
      this.activePlayer = null;
      try { p.pause?.(); } catch (_) {}
      try { p.remove?.(); } catch (_) {}
    }
  }
}

export const dispatchAlertAudioService = new DispatchAlertAudioService();
