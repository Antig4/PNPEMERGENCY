import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PhoneCall, Phone, PhoneOff, Mic, MicOff, ShieldAlert, Building2, Send, CheckCircle2, ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { agoraVoiceService } from '../services/agoraVoiceService';
import { stationService } from '../services/stationService';
import { PatrolOfficer } from '../types';

interface IncomingCallData {
  status: 'RINGING' | 'CONNECTED' | 'ENDED';
  callerName: string;
  callerNumber: string;
  role: string;
  initiatorRole?: string;
  incidentId?: string;
  channelName?: string;
}

export const StationIncomingCallModal: React.FC = () => {
  const navigate = useNavigate();
  const [callData, setCallData] = useState<IncomingCallData | null>(null);
  const [callState, setCallState] = useState<'RINGING' | 'CONNECTED' | 'IDLE'>('IDLE');
  const [duration, setDuration] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Dispatch section state
  const [patrols, setPatrols] = useState<PatrolOfficer[]>([]);
  const [selectedPatrolId, setSelectedPatrolId] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringIntervalRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const voicePollIntervalRef = useRef<any>(null);
  const recordLoopTimerRef = useRef<any>(null);
  const nullCounterRef = useRef<number>(0);
  // Ref always reflects the latest callState — avoids stale closures inside setInterval callbacks
  const callStateRef = useRef<'RINGING' | 'CONNECTED' | 'IDLE'>('IDLE');
  const isMutedRef = useRef<boolean>(false);
  const voiceSessionSeqRef = useRef<number>(0);
  const chunkSeqRef = useRef<number>(0);
  const lastReceivedChunkSeqRef = useRef<number>(0);
  const playbackQueueRef = useRef<string[]>([]);
  const isPlayingQueueRef = useRef<boolean>(false);
  const currentAudioElRef = useRef<HTMLAudioElement | null>(null);
  const chunkBridgeStartedRef = useRef<boolean>(false);

  // Play web audio ringtone
  const startRingtone = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const playBeep = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.8);
      };

      playBeep();
      ringIntervalRef.current = setInterval(playBeep, 2000);
    } catch (_) {}
  };

  const stopRingtone = () => {
    if (ringIntervalRef.current) clearInterval(ringIntervalRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  // Keep callStateRef in sync so interval callbacks never read stale closures
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Poll server call signal every 2 seconds (runs once; uses callStateRef to avoid stale reads)
  useEffect(() => {
    const pollInterval = setInterval(async () => {
      try {
        const res = await api.get('/call/signal');
        const currentState = callStateRef.current; // always fresh

        if (res.data?.success && res.data?.data) {
          const serverCall = res.data.data;
          nullCounterRef.current = 0;

          // Check if call is for STATION desk
          if (serverCall.role === 'STATION') {
            if (serverCall.status === 'RINGING') {
              // Only trigger ringing if currently IDLE — never overwrite CONNECTED
              if (currentState === 'IDLE') {
                setCallData(serverCall);
                setCallState('RINGING');
                setDuration(0);
                startRingtone();
              }
            } else if (serverCall.status === 'CONNECTED') {
              if (currentState !== 'CONNECTED') {
                stopRingtone();
                setCallState('CONNECTED');
              }
            } else if (serverCall.status === 'ENDED') {
              if (currentState !== 'IDLE') {
                cleanupCall();
              }
            }
          }
        } else if (res.data?.data === null && currentState !== 'IDLE') {
          // Require 2 consecutive null polls (4s) before cleaning up to avoid transient jitter
          nullCounterRef.current += 1;
          if (nullCounterRef.current >= 2) {
            cleanupCall();
          }
        }
      } catch (_) {}
    }, 2000);

    return () => {
      clearInterval(pollInterval);
      stopRingtone();
    };
  }, []); // Run once — callStateRef handles fresh reads

  // Load available patrols when call connects
  useEffect(() => {
    if (callState === 'CONNECTED') {
      stationService.getPatrols().then((list) => {
        setPatrols(list || []);
      }).catch(() => {});
    }
  }, [callState]);

  // Duration timer when connected
  useEffect(() => {
    if (callState !== 'CONNECTED') return;
    const t = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(t);
  }, [callState]);

  const cleanupCall = () => {
    voiceSessionSeqRef.current += 1;
    stopRingtone();
    agoraVoiceService.stop().catch(() => {});
    callStateRef.current = 'IDLE'; // Update ref immediately so in-flight poll ticks won't re-trigger
    isMutedRef.current = false;
    chunkBridgeStartedRef.current = false;
    chunkSeqRef.current = 0;
    lastReceivedChunkSeqRef.current = 0;
    playbackQueueRef.current = [];
    isPlayingQueueRef.current = false;
    if (voicePollIntervalRef.current) {
      clearInterval(voicePollIntervalRef.current);
      voicePollIntervalRef.current = null;
    }
    if (recordLoopTimerRef.current) {
      clearTimeout(recordLoopTimerRef.current);
      recordLoopTimerRef.current = null;
    }
    if (currentAudioElRef.current) {
      try {
        currentAudioElRef.current.pause();
        currentAudioElRef.current.src = '';
      } catch (_) {}
      currentAudioElRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch (_) {}
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setCallState('IDLE');
    setCallData(null);
    setDuration(0);
    setIsMuted(false);
    setSelectedPatrolId('');
    setIsDispatching(false);
    setDispatchSuccess(null);
    nullCounterRef.current = 0;
  };

  const unlockBrowserAudio = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        setTimeout(() => ctx.close().catch(() => {}), 300);
      }
    } catch (_) {}
  };

  const drainStationPlaybackQueue = async (mySession: number) => {
    if (isPlayingQueueRef.current || playbackQueueRef.current.length === 0) return;
    isPlayingQueueRef.current = true;

    while (playbackQueueRef.current.length > 0 && voiceSessionSeqRef.current === mySession && callStateRef.current === 'CONNECTED') {
      const soundUrl = playbackQueueRef.current.shift()!;
      if (!soundUrl) continue;

      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(guard);
          currentAudioElRef.current = null;
          resolve();
        };
        const guard = setTimeout(finish, 2500);

        try {
          const snd = new Audio(soundUrl);
          snd.volume = 1.0;
          snd.muted = false;
          currentAudioElRef.current = snd;
          snd.onended = finish;
          snd.onerror = finish;
          snd.play().catch(finish);
        } catch (_) {
          finish();
        }
      });
    }

    isPlayingQueueRef.current = false;
  };

  const activateStationChunkRelay = async (mySession: number) => {
    if (chunkBridgeStartedRef.current) return;
    if (voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED') return;

    chunkBridgeStartedRef.current = true;
    console.log('[StationIncomingCallModal] Activating two-way chunk audio bridge for caller compatibility.');

    // Release Agora mic/client before grabbing MediaRecorder so browser hardware mic isn't locked twice
    await agoraVoiceService.stop().catch(() => {});
    if (voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED') return;

    api.post('/call/transport', { role: 'STATION', transport: 'chunks' }).catch(() => {});

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      }).catch(() => null);

      if (!stream || voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED') {
        if (stream) stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !isMutedRef.current;
      });

      const recordSlice = () => {
        if (voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED' || !mediaStreamRef.current) {
          return;
        }
        try {
          const mimeType =
            MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? 'audio/webm;codecs=opus'
              : MediaRecorder.isTypeSupported('audio/webm')
              ? 'audio/webm'
              : MediaRecorder.isTypeSupported('audio/mp4')
              ? 'audio/mp4'
              : '';

          const recorder = mimeType
            ? new MediaRecorder(mediaStreamRef.current, { mimeType })
            : new MediaRecorder(mediaStreamRef.current);
          mediaRecorderRef.current = recorder;
          const parts: Blob[] = [];

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) parts.push(e.data);
          };

          recorder.onstop = () => {
            if (
              parts.length > 0 &&
              !isMutedRef.current &&
              voiceSessionSeqRef.current === mySession &&
              callStateRef.current === 'CONNECTED'
            ) {
              const blob = new Blob(parts, { type: mimeType || 'audio/webm' });
              const reader = new FileReader();
              reader.onloadend = () => {
                const base64data = reader.result as string;
                const nextSeq = ++chunkSeqRef.current;
                api.post('/call/voice-chunk', {
                  audio_base64: base64data,
                  chunk: base64data,
                  role: 'STATION',
                  seq: String(nextSeq),
                  timestamp: String(Date.now()),
                }).catch(() => {});
              };
              reader.readAsDataURL(blob);
            }

            if (voiceSessionSeqRef.current === mySession && callStateRef.current === 'CONNECTED') {
              recordLoopTimerRef.current = setTimeout(recordSlice, 30);
            }
          };

          recorder.start();
          recordLoopTimerRef.current = setTimeout(() => {
            try {
              if (recorder.state === 'recording') recorder.stop();
            } catch (_) {}
          }, 800);
        } catch (_) {
          if (voiceSessionSeqRef.current === mySession && callStateRef.current === 'CONNECTED') {
            recordLoopTimerRef.current = setTimeout(recordSlice, 1000);
          }
        }
      };

      recordSlice();
    }
  };

  const handleAnswerCall = async () => {
    stopRingtone();
    unlockBrowserAudio();
    const mySession = ++voiceSessionSeqRef.current;
    callStateRef.current = 'CONNECTED'; // Update ref before React commits state — prevents stale poll tick
    isMutedRef.current = false;
    chunkBridgeStartedRef.current = false;
    chunkSeqRef.current = 0;
    lastReceivedChunkSeqRef.current = 0;
    playbackQueueRef.current = [];
    isPlayingQueueRef.current = false;
    setIsMuted(false);
    setCallState('CONNECTED');
    setDuration(0);

    try {
      await api.post('/call/signal', {
        status: 'CONNECTED',
        role: 'STATION',
        initiator_role: callData?.initiatorRole || 'CITIZEN',
        caller_name: callData?.callerName || 'Citizen Informant',
        caller_number: callData?.callerNumber || '09171234567',
        incident_id: callData?.incidentId,
        channel_name: callData?.channelName,
      });

      if (voiceSessionSeqRef.current !== mySession) return;

      // Prefer real-time Agora RTC audio transport; fall back automatically if unconfigured or peer uses chunks
      const agoraStarted = await agoraVoiceService.start('STATION', callData?.channelName);
      if (voiceSessionSeqRef.current !== mySession) return;

      if (!agoraStarted) {
        await activateStationChunkRelay(mySession);
      }

      // Monitor /bridge incoming chunks whenever Agora doesn't already have an active remote peer
      // (ensures Expo Go / fallback mobile callers & Station Web always hear each other seamlessly).
      if (voicePollIntervalRef.current) clearInterval(voicePollIntervalRef.current);
      voicePollIntervalRef.current = setInterval(async () => {
        if (voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED') {
          if (voicePollIntervalRef.current) {
            clearInterval(voicePollIntervalRef.current);
            voicePollIntervalRef.current = null;
          }
          return;
        }

        // If pure Agora is connected both ways (remote Agora user joined) and chunk bridge wasn't triggered,
        // stop polling chunks to avoid unnecessary HTTP overhead.
        if (agoraStarted && agoraVoiceService.hasRemotePeer() && !chunkBridgeStartedRef.current) {
          clearInterval(voicePollIntervalRef.current);
          voicePollIntervalRef.current = null;
          return;
        }

        try {
          const res = await api.get(`/call/voice-chunks?role=STATION&after=${lastReceivedChunkSeqRef.current}`);
          if (voiceSessionSeqRef.current !== mySession || callStateRef.current !== 'CONNECTED') return;

          const incomingChunks = Array.isArray(res.data?.chunks) ? res.data.chunks : [];
          const peerUsesChunks = Boolean(res.data?.chunks_active) || incomingChunks.length > 0;

          if (peerUsesChunks) {
            if (!chunkBridgeStartedRef.current) {
              activateStationChunkRelay(mySession).catch(() => {});
            }
            for (const chunk of incomingChunks) {
              const seqNum = Number(chunk.seq || 0);
              if (seqNum > lastReceivedChunkSeqRef.current) {
                lastReceivedChunkSeqRef.current = seqNum;
                const soundUrl = chunk.audioUrl || chunk.dataUrl || chunk.fileUrl;
                if (soundUrl) playbackQueueRef.current.push(soundUrl);
              }
            }
            drainStationPlaybackQueue(mySession).catch(() => {});
          }
        } catch (_) {}
      }, 1200);

    } catch (err) {
      console.warn('[StationIncomingCallModal] Answer error:', err);
    }
  };

  const handleDispatchPatrol = async () => {
    if (!callData?.incidentId || !selectedPatrolId) return;
    setIsDispatching(true);
    try {
      await stationService.dispatchPatrol(callData.incidentId, selectedPatrolId);
      const assignedOfficer = patrols.find((p) => String(p.id) === String(selectedPatrolId));
      setDispatchSuccess(`✓ Dispatched ${assignedOfficer?.officerName || 'Patrol Unit'} (${assignedOfficer?.badgeNumber || 'Unit'})`);
    } catch (err: any) {
      console.error('Dispatch error:', err);
      alert(err?.response?.data?.message || 'Failed to dispatch patrol officer.');
    } finally {
      setIsDispatching(false);
    }
  };

  const handleOpenDispatchConsole = () => {
    if (callData?.incidentId) {
      navigate(`/station/incidents/${callData.incidentId}`);
    }
  };

  const handleEndCall = async () => {
    const targetIncidentId = callData?.incidentId;
    cleanupCall();
    try {
      await api.post('/call/end');
    } catch (_) {}

    // After call finishes, if an incident was attached, guide operator to incident dispatch page
    if (targetIncidentId) {
      navigate(`/station/incidents/${targetIncidentId}`);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    isMutedRef.current = next;
    setIsMuted(next);
    agoraVoiceService.setMute(next).catch(() => {});
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
    }
  };

  if (!callData || callState === 'IDLE') return null;

  const fmtDuration = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[10050] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-slate-900 border-2 border-red-500 rounded-3xl p-6 md:p-8 flex flex-col items-center shadow-2xl text-center">
        {/* Banner */}
        <div className="w-full flex items-center justify-center gap-2 mb-3">
          <ShieldAlert className="w-6 h-6 text-red-500 animate-pulse" />
          <span className="text-xs font-black uppercase tracking-widest text-red-400">
            {callState === 'CONNECTED' ? '● 911 CITIZEN AUDIO LINE CONNECTED' : '🚨 INCOMING CITIZEN 911 CALL'}
          </span>
        </div>

        {/* Station Badge */}
        <div className="inline-flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1 rounded-full text-xs font-extrabold text-slate-200 mb-3">
          <Building2 className="w-4 h-4 text-amber-400" />
          <span>POLICE STATION DESK HOTLINE</span>
        </div>

        {/* Caller Info */}
        <h3 className="text-2xl font-black text-white">{callData.callerName || 'Registered Citizen'}</h3>
        <p className="text-xl font-mono font-bold text-sky-400 mt-1">
          {callState === 'CONNECTED' ? fmtDuration(duration) : callData.callerNumber || '0917 123 4567'}
        </p>

        {callData.incidentId && (
          <div className="mt-2 bg-slate-800 px-3 py-1 rounded-full border border-slate-700 text-xs font-bold text-amber-400 font-mono">
            INCIDENT ID: #{callData.incidentId}
          </div>
        )}

        {/* Animated Pulse Icon */}
        <div
          className={`w-24 h-24 rounded-full border-4 flex items-center justify-center my-4 ${
            callState === 'CONNECTED'
              ? 'bg-emerald-950/50 border-emerald-500 animate-pulse'
              : 'bg-red-950/50 border-red-500 animate-bounce'
          }`}
        >
          <PhoneCall
            className={`w-10 h-10 ${callState === 'CONNECTED' ? 'text-emerald-400' : 'text-red-400'}`}
          />
        </div>

        <p className="text-xs text-slate-400 mb-4 max-w-sm">
          {callState === 'CONNECTED'
            ? 'Two-way emergency audio line active with citizen informant. Coordinate incident details and dispatch available patrol unit.'
            : 'Nearest responder routed to Station Desk. Citizen is calling to report critical incident details.'}
        </p>

        {/* Rapid Patrol Dispatch Panel — Available right during Connected call */}
        {callState === 'CONNECTED' && callData.incidentId && (
          <div className="w-full bg-slate-800/80 border border-amber-500/40 rounded-2xl p-4 mb-5 text-left">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-400">
                <Send className="w-3.5 h-3.5" />
                <span>Station Patrol Dispatch</span>
              </div>
              <button
                onClick={handleOpenDispatchConsole}
                className="text-[11px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1"
              >
                Full Console <ExternalLink className="w-3 h-3" />
              </button>
            </div>

            {dispatchSuccess ? (
              <div className="flex items-center gap-2 p-2.5 bg-emerald-950/60 border border-emerald-500/40 rounded-xl text-emerald-300 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{dispatchSuccess}</span>
              </div>
            ) : (
              <div className="flex gap-2">
                <select
                  value={selectedPatrolId}
                  onChange={(e) => setSelectedPatrolId(e.target.value)}
                  className="flex-1 bg-slate-900 border border-slate-700 text-white text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500"
                >
                  <option value="">— Select patrol officer to dispatch —</option>
                  {patrols.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.officerName} • {p.badgeNumber} • {p.unitName}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleDispatchPatrol}
                  disabled={!selectedPatrolId || isDispatching}
                  className="bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all"
                >
                  {isDispatching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>DISPATCH</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        {callState === 'RINGING' ? (
          <div className="flex items-center gap-4 w-full">
            <button
              onClick={handleEndCall}
              className="flex-1 py-3.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-black rounded-2xl flex items-center justify-center gap-2 transition-all"
            >
              <PhoneOff className="w-5 h-5 text-red-400" />
              <span>DECLINE</span>
            </button>

            <button
              onClick={handleAnswerCall}
              className="flex-1 py-3.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition-all animate-pulse"
            >
              <Phone className="w-5 h-5" />
              <span>ANSWER CALL</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 w-full">
            <button
              onClick={toggleMute}
              className={`flex-1 py-3 px-4 font-black rounded-2xl flex items-center justify-center gap-2 transition-all ${
                isMuted
                  ? 'bg-red-600/20 border-2 border-red-500 text-red-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{isMuted ? 'UNMUTE' : 'MUTE'}</span>
            </button>

            <button
              onClick={handleEndCall}
              className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-500 text-white font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg shadow-red-600/30 transition-all"
            >
              <PhoneOff className="w-4 h-4" />
              <span>END CALL</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
