import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Siren,
  Volume2,
  VolumeX,
  CheckCircle2,
  ArrowRight,
  Clock,
  Phone,
  User,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { stationService } from '../services/stationService';
import { alertAudioService } from '../services/alertAudioService';
import { useAuth } from '../context/AuthContext';
import { Incident } from '../types';

const EMERGENCY_LABELS: Record<string, string> = {
  CRIME_POLICE: 'Crime / Police Emergency',
  MEDICAL: 'Medical Emergency',
  FIRE_RESCUE: 'Fire & Rescue Emergency',
};

export const StationEmergencyAlertBanner: React.FC = () => {
  const navigate = useNavigate();
  const { isStationUser } = useAuth();

  const [newIncidents, setNewIncidents] = useState<Incident[]>([]);
  const [isReceiving, setIsReceiving] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioBlocked, setIsAudioBlocked] = useState(false);

  // Track IDs acknowledged this session (so dismiss doesn't re-alert immediately)
  const acknowledgedIdsRef = useRef<Set<string>>(new Set());
  const prevCountRef = useRef<number>(0);

  // ── Unlock audio on ANY user interaction ──────────────────────────────────
  useEffect(() => {
    const unlock = () => alertAudioService.unlockAudio();
    document.addEventListener('click', unlock, { capture: true });
    document.addEventListener('keydown', unlock, { capture: true });
    document.addEventListener('pointerdown', unlock, { capture: true });
    document.addEventListener('touchstart', unlock, { capture: true, passive: true });

    const unsubscribeBlocked = alertAudioService.subscribeBlocked((blocked) => {
      setIsAudioBlocked(blocked);
    });

    return () => {
      document.removeEventListener('click', unlock, { capture: true });
      document.removeEventListener('keydown', unlock, { capture: true });
      document.removeEventListener('pointerdown', unlock, { capture: true });
      document.removeEventListener('touchstart', unlock, { capture: true });
      unsubscribeBlocked();
    };
  }, []);

  // ── Poll for incoming unacknowledged incidents every 4 seconds ─────────────
  const pollNewIncidents = useCallback(async () => {
    try {
      const all = await stationService.getIncomingAlerts();
      const unack = all.filter(
        (inc) => (inc.status === 'NEW' || inc.status === 'NOTIFIED') && !acknowledgedIdsRef.current.has(inc.id)
      );

      setNewIncidents(unack);

      if (unack.length > 0) {
        // Start alert if not already playing, or if count just increased
        if (!alertAudioService.isAlertActive() || unack.length > prevCountRef.current) {
          alertAudioService.startAlert();
        }
      } else {
        alertAudioService.stopAlert();
      }

      prevCountRef.current = unack.length;
    } catch (err) {
      console.warn('[StationEmergencyAlertBanner] Poll error:', err);
    }
  }, []);

  useEffect(() => {
    pollNewIncidents();
    const interval = setInterval(pollNewIncidents, 4000);
    return () => {
      clearInterval(interval);
      alertAudioService.stopAlert();
    };
  }, [pollNewIncidents]);

  // ── Receive / Acknowledge ──────────────────────────────────────────────────
  const handleReceiveIncident = async (incident: Incident) => {
    setIsReceiving(true);
    alertAudioService.stopAlert();
    acknowledgedIdsRef.current.add(incident.id);

    try {
      await stationService.receiveIncident(incident.id);
    } catch (err) {
      console.error('[StationEmergencyAlertBanner] receiveIncident error:', err);
    }

    setNewIncidents((prev) => prev.filter((i) => i.id !== incident.id));
    setIsReceiving(false);
    navigate(isStationUser ? `/station/incidents/${incident.id}` : `/admin/incidents/${incident.id}`);
  };

  // ── Temporary local dismiss (will re-appear next poll if still unaccepted) ─
  const handleDismiss = (incident: Incident) => {
    alertAudioService.stopAlert();
    acknowledgedIdsRef.current.add(incident.id);
    setNewIncidents((prev) => {
      const next = prev.filter((i) => i.id !== incident.id);
      if (next.length === 0) alertAudioService.stopAlert();
      return next;
    });
  };

  // ── Mute toggle ────────────────────────────────────────────────────────────
  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const muted = alertAudioService.toggleMute();
    setIsMuted(muted);
  };

  // ── Nothing to show ────────────────────────────────────────────────────────
  if (newIncidents.length === 0) return null;

  const current = newIncidents[0];
  const extra = newIncidents.length - 1;
  const label = EMERGENCY_LABELS[current.emergencyType] ?? current.emergencyType.replace(/_/g, ' ');

  return (
    <>
      {/* ────────────── FULL-SCREEN BACKDROP ────────────── */}
      <div
        onClick={() => alertAudioService.unlockAudio()}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9000,
          backgroundColor: 'rgba(0, 0, 0, 0.80)',
          backdropFilter: 'blur(5px)',
          WebkitBackdropFilter: 'blur(5px)',
        }}
      />

      {/* ────────────── MODAL CARD ────────────── */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9001,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          pointerEvents: 'none',
        }}
      >
        <div
          onClick={() => alertAudioService.unlockAudio()}
          style={{
            pointerEvents: 'auto',
            width: '100%',
            maxWidth: '520px',
            borderRadius: '20px',
            overflow: 'hidden',
            border: '2px solid #ef4444',
            boxShadow: '0 0 0 0 rgba(239,68,68,0.8)',
            animation: 'emergencyPulse 1.4s ease-in-out infinite',
            background: 'linear-gradient(150deg, #7f1d1d 0%, #991b1b 50%, #7f1d1d 100%)',
          }}
        >
          {/* Animated top bar */}
          <div
            style={{
              height: '5px',
              background: 'linear-gradient(90deg, #fbbf24 0%, #ef4444 25%, #fbbf24 50%, #ef4444 75%, #fbbf24 100%)',
              backgroundSize: '300% 100%',
              animation: 'slide 1s linear infinite',
            }}
          />

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {/* Bouncing siren */}
              <div
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '14px',
                  background: 'rgba(255,255,255,0.15)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  animation: 'iconBounce 0.7s ease-in-out infinite',
                }}
              >
                <Siren style={{ width: 28, height: 28, color: 'white' }} />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 10px',
                      borderRadius: '6px',
                      fontSize: '10px',
                      fontWeight: 900,
                      letterSpacing: '2px',
                      textTransform: 'uppercase',
                      background: '#fbbf24',
                      color: '#7f1d1d',
                    }}
                  >
                    🚨 EMERGENCY ALERT
                  </span>
                  {extra > 0 && (
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '10px',
                        fontWeight: 900,
                        background: '#fef08a',
                        color: '#78350f',
                      }}
                    >
                      +{extra} MORE INCOMING
                    </span>
                  )}
                </div>
                <p style={{ color: 'white', fontWeight: 800, fontSize: '15px', margin: '4px 0 0' }}>
                  New Emergency Report Received
                </p>
              </div>
            </div>

            {/* Mute button */}
            <button
              onClick={handleToggleMute}
              title={isMuted ? 'Unmute sound' : 'Mute sound'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '10px',
                background: 'rgba(0,0,0,0.35)',
                border: '1px solid rgba(255,255,255,0.25)',
                color: 'white',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {isMuted
                ? <><VolumeX style={{ width: 15, height: 15, color: '#fde047' }} /> MUTED</>
                : <><Volume2 style={{ width: 15, height: 15, color: 'white' }} /> MUTE</>
              }
            </button>
          </div>

          {/* Autoplay blocked banner (if browser requires gesture) */}
          {isAudioBlocked && (
            <div style={{ padding: '0 24px 12px' }}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  alertAudioService.unlockAudio();
                }}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: '#fbbf24',
                  color: '#78350f',
                  fontWeight: 900,
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.3)',
                }}
              >
                <Volume2 style={{ width: 16, height: 16 }} />
                CLICK TO ACTIVATE THREE-BEEP ALERT SOUND
              </button>
            </div>
          )}

          {/* Incident details card */}
          <div
            style={{
              margin: '0 24px 20px',
              padding: '16px',
              borderRadius: '14px',
              background: 'rgba(0,0,0,0.35)',
              border: '1px solid rgba(255,255,255,0.15)',
            }}
          >
            {/* Reference + type */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <span style={{ fontFamily: 'monospace', fontWeight: 900, color: '#fde047', fontSize: '14px' }}>
                {current.referenceNumber}
              </span>
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  background: 'rgba(255,255,255,0.2)',
                  color: 'white',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <ShieldAlert style={{ width: 11, height: 11 }} />
                {label}
              </span>
            </div>

            {/* Meta rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {current.citizenName && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.9)', fontSize: '13px', fontWeight: 600 }}>
                  <User style={{ width: 14, height: 14, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }} />
                  {current.citizenName}
                </div>
              )}
              {current.citizenMobile && current.citizenMobile !== 'N/A' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.8)', fontSize: '12px', fontFamily: 'monospace' }}>
                  <Phone style={{ width: 13, height: 13, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }} />
                  {current.citizenMobile}
                </div>
              )}
              {current.latitude !== 0 && current.longitude !== 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.7)', fontSize: '11px', fontFamily: 'monospace' }}>
                  <MapPin style={{ width: 13, height: 13, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }} />
                  {current.latitude.toFixed(5)}, {current.longitude.toFixed(5)}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'rgba(255,255,255,0.55)', fontSize: '11px' }}>
                <Clock style={{ width: 12, height: 12, flexShrink: 0 }} />
                Reported at {new Date(current.reportedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
            </div>

            {current.description && (
              <p
                style={{
                  marginTop: '12px',
                  paddingTop: '12px',
                  borderTop: '1px solid rgba(255,255,255,0.1)',
                  fontSize: '12px',
                  color: 'rgba(255,255,255,0.65)',
                  lineHeight: 1.5,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {current.description}
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: '12px', padding: '0 24px 24px' }}>
            {/* PRIMARY — Receive Report */}
            <button
              onClick={() => handleReceiveIncident(current)}
              disabled={isReceiving}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '14px',
                borderRadius: '12px',
                background: isReceiving ? '#d1d5db' : 'white',
                color: '#7f1d1d',
                fontWeight: 900,
                fontSize: '13px',
                cursor: isReceiving ? 'not-allowed' : 'pointer',
                border: 'none',
                boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
                opacity: isReceiving ? 0.7 : 1,
                transition: 'transform 0.1s',
              }}
              onMouseDown={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(0.97)'; }}
              onMouseUp={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)'; }}
            >
              <CheckCircle2 style={{ width: 18, height: 18 }} />
              {isReceiving ? 'RECEIVING...' : 'RECEIVE REPORT'}
              {!isReceiving && <ArrowRight style={{ width: 15, height: 15 }} />}
            </button>

            {/* SECONDARY — Temporary dismiss */}
            <button
              onClick={() => handleDismiss(current)}
              style={{
                padding: '14px 16px',
                borderRadius: '12px',
                background: 'rgba(0,0,0,0.35)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: 'rgba(255,255,255,0.75)',
                fontWeight: 700,
                fontSize: '11px',
                cursor: 'pointer',
              }}
              title="Temporarily hide — will reappear next poll cycle if still unaccepted"
            >
              DISMISS
            </button>
          </div>

          {/* Animated bottom bar */}
          <div
            style={{
              height: '4px',
              background: 'linear-gradient(90deg, #ef4444 0%, #fbbf24 25%, #ef4444 50%, #fbbf24 75%, #ef4444 100%)',
              backgroundSize: '300% 100%',
              animation: 'slide 0.8s linear infinite reverse',
            }}
          />
        </div>
      </div>

      {/* ────────────── KEYFRAME STYLES ────────────── */}
      <style>{`
        @keyframes emergencyPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(239,68,68,0.85), 0 30px 80px rgba(0,0,0,0.5); }
          50%       { box-shadow: 0 0 0 20px rgba(239,68,68,0), 0 30px 80px rgba(0,0,0,0.5); }
        }
        @keyframes slide {
          0%   { background-position: 0% 0; }
          100% { background-position: 300% 0; }
        }
        @keyframes iconBounce {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50%       { transform: translateY(-5px) rotate(-8deg); }
        }
      `}</style>
    </>
  );
};
