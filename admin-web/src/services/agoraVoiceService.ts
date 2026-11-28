import AgoraRTC, { IAgoraRTCClient, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import { api } from './api';

export interface AgoraTokenResponse {
  success: boolean;
  enabled: boolean;
  mode: 'token' | 'app_id_only' | 'unconfigured';
  appId: string;
  channel: string;
  token: string | null;
  uid: number;
}

/**
 * Agora RTC Voice Service for Station Web (Admin Command Center).
 * Handles joining the shared call channel, publishing microphone audio with
 * built-in AEC/ANS/AGC, and subscribing to remote citizen/patrol audio tracks.
 */
class AgoraWebVoiceService {
  private client: IAgoraRTCClient | null = null;
  private localTrack: IMicrophoneAudioTrack | null = null;
  private isActive = false;
  private sessionSeq = 0;

  async start(role: 'STATION' | 'PATROL' | 'CITIZEN' = 'STATION', channelName?: string): Promise<boolean> {
    await this.stop();

    const mySeq = ++this.sessionSeq;
    this.isActive = true;

    try {
      const qs = new URLSearchParams({ role });
      if (channelName) qs.set('channel', channelName);

      const res = await api.get<AgoraTokenResponse>(`/call/agora-token?${qs.toString()}`);
      const cfg = res.data;

      if (!this.isActive || mySeq !== this.sessionSeq) return false;
      if (!cfg?.enabled || !cfg.appId || !cfg.channel) {
        return false;
      }

      AgoraRTC.setLogLevel(3); // Warning & error only
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      this.client = client;

      client.on('user-published', async (user, mediaType) => {
        if (mediaType === 'audio') {
          try {
            await client.subscribe(user, mediaType);
            user.audioTrack?.play();
          } catch (err) {
            console.warn('[AgoraWeb] Subscribe/play error:', err);
          }
        }
      });

      client.on('user-unpublished', (user, mediaType) => {
        if (mediaType === 'audio') {
          try {
            user.audioTrack?.stop();
          } catch (_) {}
        }
      });

      await client.join(cfg.appId, cfg.channel, cfg.token || null, cfg.uid || null);

      if (!this.isActive || mySeq !== this.sessionSeq) {
        await this.stop();
        return false;
      }

      const micTrack = await AgoraRTC.createMicrophoneAudioTrack({
        AEC: true,
        ANS: true,
        AGC: true,
      });

      if (!this.isActive || mySeq !== this.sessionSeq) {
        try { micTrack.stop(); micTrack.close(); } catch (_) {}
        await this.stop();
        return false;
      }

      this.localTrack = micTrack;
      await client.publish([micTrack]);
      console.log(`[AgoraWeb] Joined & publishing on channel="${cfg.channel}" uid=${cfg.uid}`);
      return true;
    } catch (err) {
      console.warn('[AgoraWeb] Failed to start Agora RTC, falling back if available:', err);
      await this.stop();
      return false;
    }
  }

  async setMute(muted: boolean): Promise<void> {
    if (this.localTrack) {
      try {
        await this.localTrack.setEnabled(!muted);
      } catch (err) {
        console.warn('[AgoraWeb] setMute error:', err);
      }
    }
  }

  async stop(): Promise<void> {
    this.isActive = false;
    this.sessionSeq++;

    const track = this.localTrack;
    this.localTrack = null;
    if (track) {
      try {
        await track.setEnabled(false);
      } catch (_) {}
      try {
        track.stop();
        track.close();
      } catch (_) {}
    }

    const client = this.client;
    this.client = null;
    if (client) {
      try {
        client.removeAllListeners();
        await client.leave();
      } catch (_) {}
    }
  }
}

export const agoraVoiceService = new AgoraWebVoiceService();
