import { API_ORIGIN } from './apiUrl';

const EVIDENCE_PATH_REGEX = /(?:^|\/)(?:api\/evidence|storage\/evidence)\/(photos|videos)\/([^/?#]+)/i;

export function isLocalDeviceUri(uri?: string | null): boolean {
  if (!uri) return false;
  return /^(file|content|ph):\/\//i.test(uri.trim());
}

export function isViewableWebEvidenceUrl(uri?: string | null): boolean {
  if (!uri) return false;
  const trimmed = uri.trim();
  if (!trimmed || isLocalDeviceUri(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || /^data:/i.test(trimmed) || trimmed.startsWith('/');
}

/**
 * Normalizes Laravel /storage/evidence/* or cross-host /api/evidence/* URLs
 * to relative /api/evidence/* so Vite proxy and same-origin deployments load cleanly.
 */
export function normalizeWebEvidenceUrl(rawUrl?: string | null): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith('data:') || isLocalDeviceUri(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(EVIDENCE_PATH_REGEX);
  if (match) {
    return `${API_ORIGIN}/api/evidence/${match[1].toLowerCase()}/${match[2]}`;
  }

  return trimmed;
}
