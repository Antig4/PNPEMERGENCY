/**
 * PNP EmergencyLink - Native Audio Stream Service
 * Re-exports the unified realtimeVoiceService for backward compatibility.
 */

import { realtimeVoiceService } from './realtimeVoiceService';

export const nativeAudioStreamService = {
  isSupported: () => true,
  start: (role: 'officer' | 'citizen') =>
    realtimeVoiceService.start(role === 'officer' ? 'PATROL' : 'CITIZEN'),
  stop: () => realtimeVoiceService.stop(),
};

export { realtimeVoiceService };
