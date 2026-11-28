/**
 * PNP EmergencyLink - Real-Time Two-Way Voice Service (Native / Mobile)
 *
 * Architecture:
 *   - Records 800ms audio chunks via expo-audio AudioRecorder
 *   - Uploads raw file to Laravel server relay
 *   - Polls server for opposite party chunks (every 300ms)
 *   - Writes received base64 audio to temp files, then plays via createAudioPlayer
 */

import { Platform } from 'react-native';
import AudioModule from 'expo-audio/build/AudioModule';
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { API_BASE_URL } from './api';

const RECORDING_OPTIONS_ANDROID = {
  extension: '.m4a',
  outputFormat: 'mpeg4' as const,
  audioEncoder: 'aac' as const,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
};

const RECORDING_OPTIONS_IOS = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
};

class RealtimeVoiceService {
  private isActive = false;
  private myRole: 'PATROL' | 'CITIZEN' = 'PATROL';
  private isMuted = false;

  private currentRecorder: any = null;
  private nativeRecordTimer: any = null;
  private nativeSeq = 0;

  private pollVoiceTimer: any = null;
  private lastReceivedSeq = 0;
  private playbackQueue: Array<{ seq: number; fileUrl: string | null; dataUrl: string | null; relativeUrl?: string }> = [];
  private isPlayingQueue = false;
  private activePlayers: any[] = [];

  async start(myRole: 'PATROL' | 'CITIZEN', _isInitiator = true): Promise<void> {
    await this.stop();

    this.isActive = true;
    this.myRole = myRole;
    this.isMuted = false;
    this.nativeSeq = 0;         // Reset seq counter for fresh call session
    this.lastReceivedSeq = 0;
    this.playbackQueue = [];
    this.isPlayingQueue = false;

    console.log(`[RealtimeVoice] Starting native voice. Role: ${myRole}`);

    if (Platform.OS === 'web') {
      console.warn('[RealtimeVoice] .ts loaded on web - use .web.ts instead!');
      return;
    }

    await this.startNativeEngine();
    this.startVoiceChunksPolling();
  }

  async stop(): Promise<void> {
    this.isActive = false;

    if (this.nativeRecordTimer) { clearTimeout(this.nativeRecordTimer); this.nativeRecordTimer = null; }
    if (this.pollVoiceTimer) { clearInterval(this.pollVoiceTimer); this.pollVoiceTimer = null; }

    if (this.currentRecorder) {
      try { await this.currentRecorder.stop(); } catch (_) {}
      this.currentRecorder = null;
    }

    for (const p of this.activePlayers) {
      try { p.pause?.(); } catch (_) {}
      try { p.remove?.(); } catch (_) {}
    }
    this.activePlayers = [];
    this.playbackQueue = [];
    this.isPlayingQueue = false;

    console.log('[RealtimeVoice] Native voice stopped.');
  }

  private async startNativeEngine(): Promise<void> {
    try {
      // 1. Microphone permission
      const perm = await requestRecordingPermissionsAsync();
      if (perm.status !== 'granted') {
        console.warn('[RealtimeVoice] Mic permission denied:', perm.status);
        return;
      }

      // 2. Gracefully request notification permissions if available on Android
      try {
        if (typeof (AudioModule as any)?.requestNotificationPermissionsAsync === 'function') {
          await (AudioModule as any).requestNotificationPermissionsAsync();
        }
      } catch (_) {}

      // 3. Audio Session configuration
      // CRITICAL: allowsBackgroundRecording MUST be false!
      // Setting allowsBackgroundRecording to true triggers an Android Foreground Service
      // which requires POST_NOTIFICATIONS permission and native AndroidManifest foreground service setup.
      // With allowsBackgroundRecording: false, in-app recording operates cleanly with standard MediaRecorder.
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true,
          shouldRouteThroughEarpiece: false, // Ensure audio routes to loudspeaker/speakerphone
          allowsBackgroundRecording: false,
          interruptionMode: 'mixWithOthers',
        } as any);
      } catch (e) {
        console.warn('[RealtimeVoice] setAudioModeAsync (non-fatal):', e);
      }

      this.startNativeRecordLoop();
    } catch (e: any) {
      console.warn('[RealtimeVoice] Native engine start error:', e?.message || e);
    }
  }

  private startNativeRecordLoop(): void {
    const AudioRecorderClass = AudioModule?.AudioRecorder;
    if (!this.isActive || !AudioRecorderClass) {
      console.warn('[RealtimeVoice] AudioRecorder not available');
      return;
    }

    const recordCycle = async () => {
      if (!this.isActive) return;

      let recorder: any = null;
      try {
        const opts = Platform.OS === 'android' ? RECORDING_OPTIONS_ANDROID : RECORDING_OPTIONS_IOS;
        recorder = new AudioRecorderClass(opts);
        this.currentRecorder = recorder;

        await recorder.prepareToRecordAsync();
        recorder.record();

        // Record 800ms slice
        await new Promise<void>((resolve) => {
          this.nativeRecordTimer = setTimeout(resolve, 800);
        });

        if (!this.isActive) {
          try { await recorder.stop(); } catch (_) {}
          this.currentRecorder = null;
          return;
        }

        const stopResult = await recorder.stop();
        // expo-audio 57.x may return { uri }, { url }, a plain string, or void
        const uri: string | null =
          (typeof stopResult === 'string' ? stopResult : null) ||
          stopResult?.uri ||
          stopResult?.url ||
          recorder.uri ||
          null;
        this.currentRecorder = null;

        if (uri && this.isActive && !this.isMuted) {
          this.nativeSeq++;
          const seq = this.nativeSeq;

          // Upload as base64 JSON — avoids "Unsupported FormDataPart implementation"
          // error on Android which breaks multipart file uploads via FormData.
          // The backend supports audio_base64 natively in uploadVoiceChunk().
          try {
            const base64 = await FileSystem.readAsStringAsync(uri, {
              encoding: FileSystem.EncodingType.Base64,
            });
            const dataUrl = `data:audio/m4a;base64,${base64}`;

            fetch(`${API_BASE_URL}/call/voice-chunk`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audio_base64: dataUrl,
                role: this.myRole,
                seq: String(seq),
                timestamp: String(Date.now()),
              }),
            }).catch((err) => console.warn('[RealtimeVoice] Upload err:', err?.message));
          } catch (readErr: any) {
            console.warn('[RealtimeVoice] File read error:', readErr?.message || readErr);
          }
        }
      } catch (e: any) {
        console.warn('[RealtimeVoice] Record cycle error:', e?.message || e);
        this.currentRecorder = null;
        if (this.isActive) {
          await new Promise<void>((resolve) => { this.nativeRecordTimer = setTimeout(resolve, 800); });
        }
      }

      if (this.isActive) {
        this.nativeRecordTimer = setTimeout(recordCycle, 50);
      }
    };

    recordCycle();
  }

  private startVoiceChunksPolling(): void {
    if (this.pollVoiceTimer) clearInterval(this.pollVoiceTimer);

    this.pollVoiceTimer = setInterval(async () => {
      if (!this.isActive) {
        clearInterval(this.pollVoiceTimer);
        this.pollVoiceTimer = null;
        return;
      }
      try {
        const res = await fetch(
          `${API_BASE_URL}/call/voice-chunks?role=${this.myRole}&after=${this.lastReceivedSeq}`
        );
        if (!res.ok) return;
        const json = await res.json();

        // If server reports no active call, auto-terminate this voice session
        if (json?.call_active === false) {
          this.stop();
          return;
        }

        if (!json?.success || !Array.isArray(json.chunks) || json.chunks.length === 0) return;

        for (const chunk of json.chunks) {
          if (chunk.seq > this.lastReceivedSeq) {
            this.lastReceivedSeq = chunk.seq;
            this.playbackQueue.push(chunk);
          }
        }
        this.drainPlaybackQueue();
      } catch (_) {}
    }, 1500);
  }

  private async drainPlaybackQueue(): Promise<void> {
    if (this.isPlayingQueue || this.playbackQueue.length === 0 || !this.isActive) return;
    this.isPlayingQueue = true;

    const host = API_BASE_URL.replace(/\/api\/?$/, '');

    while (this.playbackQueue.length > 0 && this.isActive) {
      const chunk = this.playbackQueue.shift()!;
      try {
        let audioUri: string | null = null;

        // 1. If base64 dataUrl is present, write to a local temp file for smooth ExoPlayer playback
        if (chunk.dataUrl) {
          audioUri = await this.writeBase64ToTempFile(chunk.dataUrl, chunk.seq);
        }

        // 2. Fallback to direct HTTP stream URL from server
        if (!audioUri) {
          if (chunk.relativeUrl) {
            audioUri = `${host}${chunk.relativeUrl}`;
          } else if (chunk.fileUrl) {
            audioUri = chunk.fileUrl;
          }
        }

        if (!audioUri || !this.isActive) continue;

        console.log(`[RealtimeVoice] Playing chunk seq=${chunk.seq}`);

        const player = createAudioPlayer(audioUri);
        this.activePlayers.push(player);
        player.volume = 1.0;
        player.play();

        // Wait for actual playback completion without prematurely pausing at 50ms
        await this.waitForPlayerDone(player, 2500);

        try { player.pause?.(); } catch (_) {}
        try { player.remove?.(); } catch (_) {}
        this.activePlayers = this.activePlayers.filter((p) => p !== player);
      } catch (e) {
        console.warn('[RealtimeVoice] Playback error:', e);
      }
    }

    this.isPlayingQueue = false;
  }

  private waitForPlayerDone(player: any, maxMs = 2500): Promise<void> {
    return new Promise((resolve) => {
      let resolved = false;
      let hasStarted = false;
      let sub: any = null;
      let pollTimer: any = null;
      let maxTimeout: any = null;

      const finish = () => {
        if (resolved) return;
        resolved = true;
        if (pollTimer) clearInterval(pollTimer);
        if (maxTimeout) clearTimeout(maxTimeout);
        if (sub?.remove) {
          try { sub.remove(); } catch (_) {}
        }
        resolve();
      };

      // 1. Subscribe to playback status updates if supported
      try {
        if (typeof player.addListener === 'function') {
          sub = player.addListener('playbackStatusUpdate', (status: any) => {
            if (status?.playing) {
              hasStarted = true;
            }
            if (status?.didJustFinish || (hasStarted && status?.playing === false)) {
              finish();
            }
          });
        }
      } catch (_) {}

      // 2. Polling safety check (waits until playback has started before completing)
      pollTimer = setInterval(() => {
        if (!this.isActive) {
          finish();
          return;
        }
        if (player.playing === true) {
          hasStarted = true;
        } else if (hasStarted && player.playing === false) {
          finish();
        }
      }, 50);

      // 3. Absolute timeout guard to avoid stuck queue
      maxTimeout = setTimeout(() => {
        finish();
      }, maxMs);
    });
  }

  private async writeBase64ToTempFile(dataUrl: string, seq: number): Promise<string | null> {
    try {
      const base64Data = dataUrl.split(',')[1] || dataUrl;
      if (!base64Data) return null;

      const mimeMatch = dataUrl.match(/data:([^;]+);/);
      const mime = mimeMatch?.[1] || 'audio/mp4';
      const ext = mime.includes('webm') ? '.webm' : mime.includes('3gp') ? '.3gp' : '.m4a';

      const cacheDir = FileSystem.cacheDirectory || `${FileSystem.documentDirectory || ''}cache/`;
      const fileUri = `${cacheDir}vc_${seq}${ext}`;
      await FileSystem.writeAsStringAsync(fileUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return fileUri;
    } catch (e: any) {
      console.warn('[RealtimeVoice] writeBase64 error:', e?.message || e);
      return null;
    }
  }

  setMute(muted: boolean): void {
    this.isMuted = muted;
  }

  getMute(): boolean {
    return this.isMuted;
  }
}

export const realtimeVoiceService = new RealtimeVoiceService();
