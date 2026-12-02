/**
 * Resolves the Laravel REST API base URL and origin for both local Vite dev (/api proxy)
 * and separate-domain cloud deployments (e.g., Railway / Vercel via VITE_API_URL).
 */
const rawApiUrl = ((import.meta as any)?.env?.VITE_API_URL as string | undefined)?.trim() || '';

const cleaned = rawApiUrl.replace(/\/+$/, '');

export const API_ORIGIN: string = cleaned
  ? cleaned.replace(/\/api$/i, '')
  : '';

export const API_BASE_URL: string = cleaned
  ? (cleaned.toLowerCase().endsWith('/api') ? cleaned : `${cleaned}/api`)
  : '/api';
