/**
 * PNP EmergencyLink - Real-Time Two-Way Voice Service (Native / Mobile)
 *
 * Dual-mode audio transport:
 *   1. Primary (APK / Dev Build + AGORA_APP_ID configured):
 *      Real-time Agora RTC via react-native-agora with hardware AEC/ANS/AGC
 *      and speakerphone routing across Citizen <-> Station <-> Patrol.
 *   2. Automatic Fallback (Expo Go or AGORA_APP_ID not set yet):
 *      Records 800ms audio chunks via expo-audio and relays via Laravel.
 */

import { Platform, PermissionsAndroid } from 'react-native';
import AudioModule from 'expo-audio/build/AudioModule';
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  createAudioPlayer,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { API_BASE_URL } from './api';

function isNativeAgoraLinked(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    const rn = require('react-native');
    if (rn?.TurboModuleRegistry?.get?.('AgoraRtcNg')) return true;
    if (rn?.NativeModules?.AgoraRtcNg) return true;
    return false;
  } catch {
    return false;
  }
}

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

  // Agora RTC Native state
  private agoraEngine: any = null;
  private agoraHandler: any = null;
  private sessionSeq = 0;
  private hasRemoteAgoraUser = false;
  private peerWatchTimer: any = null;
  private activeTransport: 'agora' | 'chunks' | null = null;

  getActiveTransport(): 'agora' | 'chunks' | null {
    return this.activeTransport;
  }

  private reportTransport(role: 'PATROL' | 'CITIZEN', transport: 'agora' | 'chunks'): void {
    fetch(`${API_BASE_URL}/call/transport`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, transport }),
    }).catch(() => {});
  }

  private async ensureMicPermission(): Promise<boolean> {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (perm.status === 'granted') {
        if (Platform.OS === 'android') {
          try {
            const hasPerm = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
            if (!hasPerm) {
              const req = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
              return req === PermissionsAndroid.RESULTS.GRANTED;
            }
          } catch (_) {}
        }
        return true;
      }

      if (Platform.OS === 'android') {
        try {
          const req = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
          return req === PermissionsAndroid.RESULTS.GRANTED;
        } catch (_) {}
      }
      return false;
    } catch {
      return false;
    }
  }

  async start(myRole: 'PATROL' | 'CITIZEN', _isInitiator = true, channelName?: string): Promise<void> {
    await this.stop();

    const mySession = ++this.sessionSeq;
    this.isActive = true;
    this.myRole = myRole;
    this.isMuted = false;
    this.hasRemoteAgoraUser = false;
    this.nativeSeq = 0;         // Reset seq counter for fresh call session
    this.lastReceivedSeq = 0;
    this.playbackQueue = [];
    this.isPlayingQueue = false;

    console.log(`[RealtimeVoice] Starting native voice. Role: ${myRole}, channel=${channelName || 'auto'}`);

    if (Platform.OS === 'web') {
      console.warn('[RealtimeVoice] .ts loaded on web - use .web.ts instead!');
      return;
    }

    const granted = await this.ensureMicPermission();
    if (!granted) {
      console.warn('[RealtimeVoice] Mic permission denied');
      return;
    }

    if (!this.isActive || mySession !== this.sessionSeq) return;

    // 1. Try real-time Agora RTC when native SDK is compiled into the build (APK / Dev Client)
    const agoraStarted = await this.startAgoraNative(myRole, mySession, channelName);
    if (agoraStarted) {
      this.activeTransport = 'agora';
      this.startPeerTransportWatcher(myRole, mySession);
      return;
    }

    if (!this.isActive || mySession !== this.sessionSeq) {
      return;
    }

    // 2. Fallback to expo-audio chunk relay (Expo Go, unset AGORA_APP_ID, or peer uses chunks)
    this.activeTransport = 'chunks';
    this.reportTransport(myRole, 'chunks');
    await this.startNativeEngine(mySession);
    if (!this.isActive || mySession !== this.sessionSeq) return;
    this.startVoiceChunksPolling(mySession);
  }

  private teardownAgoraEngine(): void {
    if (this.peerWatchTimer) {
      clearInterval(this.peerWatchTimer);
      this.peerWatchTimer = null;
    }
    this.hasRemoteAgoraUser = false;
    if (this.agoraEngine) {
      const engine = this.agoraEngine;
      const handler = this.agoraHandler;
      this.agoraEngine = null;
      this.agoraHandler = null;
      try { engine.leaveChannel(); } catch (_) {}
      try { if (handler) engine.unregisterEventHandler?.(handler); } catch (_) {}
      try { engine.release?.(); } catch (_) {}
    }
  }

  private startPeerTransportWatcher(myRole: 'PATROL' | 'CITIZEN', mySession: number): void {
    if (this.peerWatchTimer) {
      clearInterval(this.peerWatchTimer);
      this.peerWatchTimer = null;
    }

    let checks = 0;
    this.peerWatchTimer = setInterval(async () => {
      if (!this.isActive || mySession !== this.sessionSeq) {
        if (this.peerWatchTimer) {
          clearInterval(this.peerWatchTimer);
          this.peerWatchTimer = null;
        }
        return;
      }

      if (this.hasRemoteAgoraUser) {
        clearInterval(this.peerWatchTimer);
        this.peerWatchTimer = null;
        return;
      }

      checks++;
      if (checks > 20) {
        clearInterval(this.peerWatchTimer);
        this.peerWatchTimer = null;
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/call/transport?role=${myRole}`);
        if (!res.ok) return;
        const json = await res.json();
        if (!this.isActive || mySession !== this.sessionSeq || this.hasRemoteAgoraUser) return;

        if (json?.peer_requires_chunks) {
          console.log('[RealtimeVoice] Remote peer uses chunk bridge — switching cleanly to chunk relay.');
          this.teardownAgoraEngine();
          if (!this.isActive || mySession !== this.sessionSeq) return;
          this.activeTransport = 'chunks';
          this.reportTransport(myRole, 'chunks');
          await this.startNativeEngine(mySession);
          if (this.isActive && mySession === this.sessionSeq) {
            this.startVoiceChunksPolling(mySession);
          }
        }
      } catch (_) {}
    }, 1500);
  }

  private async startAgoraNative(myRole: 'PATROL' | 'CITIZEN', mySession: number, channelName?: string): Promise<boolean> {
    if (!isNativeAgoraLinked()) {
      console.log('[RealtimeVoice] react-native-agora native module unavailable (Expo Go) - using chunk fallback.');
      return false;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const qs = new URLSearchParams({ role: myRole });
      if (channelName) qs.set('channel', channelName);

      const res = await fetch(`${API_BASE_URL}/call/agora-token?${qs.toString()}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) return false;
      const cfg = await res.json();
      if (!cfg?.enabled || !cfg?.appId || !cfg?.channel) {
        return false;
      }

      if (cfg.peerRequiresChunks) {
        console.log('[AgoraNative] Peer requires chunk relay — skipping Agora.');
        return false;
      }

      if (!this.isActive || mySession !== this.sessionSeq) return false;

      // Release any non-recording doNotMix audio session (e.g. dispatch alert player)
      // before react-native-agora acquires Android mic and speakerphone routing.
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: true,
          shouldRouteThroughEarpiece: false,
          allowsBackgroundRecording: false,
          interruptionMode: 'mixWithOthers',
        } as any);
      } catch (_) {}

      const Agora = require('react-native-agora');
      const engine = Agora.createAgoraRtcEngine();

      const initCode = engine.initialize({
        appId: cfg.appId,
        channelProfile: Agora.ChannelProfileType.ChannelProfileCommunication,
        audioScenario: Agora.AudioScenarioType.AudioScenarioDefault,
      });
      if (typeof initCode === 'number' && initCode < 0 && initCode !== -7) {
        console.warn('[AgoraNative] initialize failed with code:', initCode);
        return false;
      }

      engine.enableAudio();
      engine.enableLocalAudio(true);
      engine.setAudioProfile(
        Agora.AudioProfileType.AudioProfileDefault,
        Agora.AudioScenarioType.AudioScenarioDefault
      );
      engine.setClientRole(Agora.ClientRoleType.ClientRoleBroadcaster);
      engine.setDefaultAudioRouteToSpeakerphone(true);
      engine.setEnableSpeakerphone(true);
      engine.muteLocalAudioStream(this.isMuted);
      engine.muteAllRemoteAudioStreams(false);

      const handler = {
        onJoinChannelSuccess: (_connection: any, elapsed: number) => {
          console.log(`[AgoraNative] Joined channel="${cfg.channel}" uid=${cfg.uid} in ${elapsed}ms`);
          try {
            engine.setDefaultAudioRouteToSpeakerphone(true);
            engine.setEnableSpeakerphone(true);
            engine.enableLocalAudio(true);
            engine.muteLocalAudioStream(this.isMuted);
            engine.muteAllRemoteAudioStreams(false);
            engine.adjustRecordingSignalVolume(100);
            engine.adjustPlaybackSignalVolume(100);
          } catch (_) {}
        },
        onUserJoined: (_connection: any, remoteUid: number) => {
          console.log(`[AgoraNative] Remote peer joined uid=${remoteUid}`);
          this.hasRemoteAgoraUser = true;
          try {
            engine.muteRemoteAudioStream(remoteUid, false);
            engine.setEnableSpeakerphone(true);
          } catch (_) {}
        },
        onRemoteAudioStateChanged: (_connection: any, remoteUid: number, state: number, reason: number) => {
          if (state === 2) {
            this.hasRemoteAgoraUser = true;
          }
          console.log(`[AgoraNative] Remote audio uid=${remoteUid} state=${state} reason=${reason}`);
        },
        onAudioRoutingChanged: (routing: number) => {
          // 2 = Earpiece, 0 = Default; keep loudspeaker active unless wired/BT headset connected
          if (routing === 2 || routing === 0) {
            try {
              engine.setEnableSpeakerphone(true);
            } catch (_) {}
          }
        },
        onError: (err: any, msg: string) => {
          console.warn('[AgoraNative] SDK error:', err, msg);
        },
      };
      engine.registerEventHandler(handler);

      const code = engine.joinChannel(cfg.token || '', cfg.channel, cfg.uid || 0, {
        clientRoleType: Agora.ClientRoleType.ClientRoleBroadcaster,
        publishMicrophoneTrack: true,
        autoSubscribeAudio: true,
      });

      if (typeof code === 'number' && code < 0) {
        console.warn('[AgoraNative] joinChannel failed with code:', code);
        try { engine.unregisterEventHandler?.(handler); } catch (_) {}
        try { engine.release?.(); } catch (_) {}
        return false;
      }

      if (!this.isActive || mySession !== this.sessionSeq) {
        try { engine.leaveChannel(); } catch (_) {}
        try { engine.unregisterEventHandler?.(handler); } catch (_) {}
        try { engine.release?.(); } catch (_) {}
        return false;
      }

      this.agoraEngine = engine;
      this.agoraHandler = handler;
      this.reportTransport(myRole, 'agora');
      return true;
    } catch (err: any) {
      console.warn('[AgoraNative] Setup error, falling back to chunk bridge:', err?.message || err);
      return false;
    }
  }

  async stop(): Promise<void> {
    this.isActive = false;
    this.activeTransport = null;
    this.sessionSeq++;

    this.teardownAgoraEngine();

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

  private async startNativeEngine(mySession: number): Promise<void> {
    try {
      if (!this.isActive || mySession !== this.sessionSeq) return;

      // 1. Gracefully request notification permissions if available on Android
      try {
        if (typeof (AudioModule as any)?.requestNotificationPermissionsAsync === 'function') {
          await (AudioModule as any).requestNotificationPermissionsAsync();
        }
      } catch (_) {}

      // 2. Audio Session configuration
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

      if (!this.isActive || mySession !== this.sessionSeq) return;
      this.startNativeRecordLoop(mySession);
    } catch (e: any) {
      console.warn('[RealtimeVoice] Native engine start error:', e?.message || e);
    }
  }

  private startNativeRecordLoop(mySession: number): void {
    const AudioRecorderClass = AudioModule?.AudioRecorder;
    if (!this.isActive || mySession !== this.sessionSeq || !AudioRecorderClass) {
      console.warn('[RealtimeVoice] AudioRecorder not available');
      return;
    }

    const recordCycle = async () => {
      if (!this.isActive || mySession !== this.sessionSeq) return;

      let recorder: any = null;
      try {
        const opts = Platform.OS === 'android' ? RECORDING_OPTIONS_ANDROID : RECORDING_OPTIONS_IOS;
        recorder = new AudioRecorderClass(opts);
        this.currentRecorder = recorder;

        await recorder.prepareToRecordAsync();
        if (!this.isActive || mySession !== this.sessionSeq) {
          this.currentRecorder = null;
          return;
        }
        recorder.record();

        // Record 800ms slice
        await new Promise<void>((resolve) => {
          this.nativeRecordTimer = setTimeout(resolve, 800);
        });

        if (!this.isActive || mySession !== this.sessionSeq) {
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

        if (uri && this.isActive && mySession === this.sessionSeq && !this.isMuted) {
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
        if (this.isActive && mySession === this.sessionSeq) {
          await new Promise<void>((resolve) => { this.nativeRecordTimer = setTimeout(resolve, 800); });
        }
      }

      if (this.isActive && mySession === this.sessionSeq) {
        this.nativeRecordTimer = setTimeout(recordCycle, 50);
      }
    };

    recordCycle();
  }

  private startVoiceChunksPolling(mySession: number): void {
    if (this.pollVoiceTimer) clearInterval(this.pollVoiceTimer);

    this.pollVoiceTimer = setInterval(async () => {
      if (!this.isActive || mySession !== this.sessionSeq) {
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
        if (!this.isActive || mySession !== this.sessionSeq) return;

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
        this.drainPlaybackQueue(mySession);
      } catch (_) {}
    }, 1200);
  }

  private async drainPlaybackQueue(mySession: number): Promise<void> {
    if (this.isPlayingQueue || this.playbackQueue.length === 0 || !this.isActive || mySession !== this.sessionSeq) return;
    this.isPlayingQueue = true;

    const host = API_BASE_URL.replace(/\/api\/?$/, '');

    while (this.playbackQueue.length > 0 && this.isActive && mySession === this.sessionSeq) {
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
    if (this.agoraEngine) {
      try {
        this.agoraEngine.muteLocalAudioStream(muted);
      } catch (err) {
        console.warn('[AgoraNative] muteLocalAudioStream error:', err);
      }
    }
  }

  getMute(): boolean {
    return this.isMuted;
  }
}

export const realtimeVoiceService = new RealtimeVoiceService();
