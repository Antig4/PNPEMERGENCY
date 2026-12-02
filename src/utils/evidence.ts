import { Platform } from 'react-native';
import { API_BASE_URL } from '../services/api';
import { IncidentAttachment } from '../types/incident';

const MAX_INLINE_VIDEO_BYTES = 15 * 1024 * 1024;
const EVIDENCE_PATH_REGEX = /(?:^|\/)(?:api\/evidence|storage\/evidence)\/(photos|videos)\/([^/?#]+)/i;

function inferMimeType(uri: string, kind: 'image' | 'video'): string {
  const clean = uri.split('?')[0].split('#')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.heic')) return 'image/heic';
  if (clean.endsWith('.heif')) return 'image/heif';
  if (clean.endsWith('.mov')) return 'video/quicktime';
  if (clean.endsWith('.webm')) return 'video/webm';
  if (clean.endsWith('.3gp')) return 'video/3gpp';
  if (clean.endsWith('.mp4') || clean.endsWith('.m4v')) return 'video/mp4';
  return kind === 'video' ? 'video/mp4' : 'image/jpeg';
}

export function isLocalDeviceUri(uri?: string | null): boolean {
  if (!uri) return false;
  return /^(file|content|ph):\/\//i.test(uri.trim());
}

export function isViewableRemoteEvidenceUri(uri?: string | null): boolean {
  if (!uri) return false;
  const trimmed = uri.trim();
  if (!trimmed || isLocalDeviceUri(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || /^data:/i.test(trimmed) || trimmed.startsWith('/');
}

/**
 * Rewrites /api/evidence/* or /storage/evidence/* paths to match the active mobile API host
 * so media uploaded from another IP or LAN host loads cleanly.
 */
export function resolveMobileEvidenceUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('data:') || isLocalDeviceUri(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(EVIDENCE_PATH_REGEX);
  if (match) {
    const apiOrigin = API_BASE_URL.replace(/\/api\/?$/i, '').replace(/\/+$/, '');
    return `${apiOrigin}/api/evidence/${match[1].toLowerCase()}/${match[2]}`;
  }

  return trimmed;
}

export function buildIncidentAttachments(
  photoUrl?: string,
  videoUrl?: string,
  createdAt?: string
): IncidentAttachment[] {
  const ts = createdAt || new Date().toISOString();
  const attachments: IncidentAttachment[] = [];

  if (photoUrl) {
    attachments.push({
      id: 'photo-1',
      type: 'image',
      uri: photoUrl,
      createdAt: ts,
    });
  }

  if (videoUrl) {
    attachments.push({
      id: 'video-1',
      type: 'video',
      uri: videoUrl,
      createdAt: ts,
    });
  }

  return attachments;
}

/**
 * Reads local mobile file:// / content:// or web blob: media into a data URI
 * so Laravel IncidentController persists actual bytes instead of an unreachable local path.
 */
export async function prepareMediaPayloadForUpload(
  uri: string | null | undefined,
  kind: 'image' | 'video'
): Promise<string | null> {
  if (!uri) return null;
  const trimmed = uri.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (Platform.OS === 'web') {
    if (!trimmed.startsWith('blob:')) {
      return trimmed;
    }
    try {
      const response = await fetch(trimmed);
      const blob = await response.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn(`[Evidence] Failed converting web blob ${kind} for upload:`, err);
      return null;
    }
  }

  try {
    // Lazy require keeps Web bundles independent of native expo-file-system modules.
    const FileSystem = require('expo-file-system/legacy');
    let info: any = null;
    try {
      info = await FileSystem.getInfoAsync(trimmed);
    } catch {
      // Some content:// URIs reject getInfoAsync even when readable
    }

    if (info && info.exists === false) {
      console.warn(`[Evidence] Local ${kind} file not found:`, trimmed);
      return null;
    }

    if (kind === 'video' && info?.size && info.size > MAX_INLINE_VIDEO_BYTES) {
      console.warn(`[Evidence] Video size ${info.size} exceeds 15MB inline limit, omitting payload`);
      return null;
    }

    const encoding = FileSystem.EncodingType?.Base64 || 'base64';
    const base64: string = await FileSystem.readAsStringAsync(trimmed, { encoding });
    if (!base64) return null;

    const mime = inferMimeType(trimmed, kind);
    return `data:${mime};base64,${base64}`;
  } catch (err) {
    console.warn(`[Evidence] Failed reading local ${kind} URI for upload:`, err);
    return null;
  }
}
