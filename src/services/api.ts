import { storage } from '../utils/storage';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * PNP EmergencyLink — Platform-Aware API Base URL Resolution
 *
 * Priority order:
 *  1. EXPO_PUBLIC_API_URL environment variable
 *  2. Constants.expoConfig.extra.EXPO_PUBLIC_API_URL from app.json
 *  3. Platform.OS === 'web'     → http://localhost:8000/api
 *  4. Platform.OS === 'android' → http://10.0.2.2:8000/api  (emulator loopback)
 *  5. Platform.OS === 'ios'     → http://localhost:8000/api  (iOS simulator)
 */
function resolveApiBaseUrl(): string {
  // 1. Expo Web — running inside browser
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:8000/api`;
    }
    return 'http://localhost:8000/api';
  }

  // 2. Dynamic host IP from Expo debugger host — LAN mode only.
  //    Only used if hostUri is a real local IPv4 (e.g. 192.168.x.x).
  //    Ignored in tunnel mode where hostUri is an ngrok/exp.direct domain.
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest?.debuggerHost ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    // IPv4 check: only use if it looks like a local network address
    if (host && /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) && host !== '127.0.0.1') {
      return `http://${host}:8000/api`;
    }
  }

  // 3. Explicit override via environment variable
  //    In tunnel mode, set EXPO_PUBLIC_API_URL to the backend ngrok URL.
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }

  // 4. Extra field in app.json (embedded into standalone APK build)
  const extraApiUrl = Constants.expoConfig?.extra?.EXPO_PUBLIC_API_URL;
  if (extraApiUrl) {
    return extraApiUrl;
  }

  // 5. Mobile Devices fallback
  return 'http://192.168.137.1:8000/api';
}

export const API_BASE_URL = resolveApiBaseUrl();

// ---------------------------------------------------------------------------

export class ApiError extends Error {
  status: number;
  data: any;
  isApiError: boolean = true;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.isApiError = true;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export const api = {
  baseUrl: API_BASE_URL,

  /**
   * Build request headers, attaching the Sanctum Bearer token if present.
   */
  async getHeaders(customHeaders: Record<string, string> = {}, endpoint: string = ''): Promise<Record<string, string>> {
    let token: string | null = null;
    const patrolToken = await storage.getItem('patrol_auth_token');
    const citizenToken = await storage.getItem('auth_token');

    const isPatrolEndpoint = endpoint.startsWith('/patrol') || endpoint.includes('heartbeat');
    const isCitizenEndpoint = endpoint.startsWith('/citizen');
    const isPatrolPage = typeof window !== 'undefined' && window.location?.pathname?.includes('/patrol');

    if (isPatrolEndpoint || (isPatrolPage && !isCitizenEndpoint)) {
      token = patrolToken || citizenToken;
    } else {
      token = citizenToken || patrolToken;
    }

    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...customHeaders,
    };
  },

  /**
   * Generic typed HTTP request.
   * Throws ApiError on non-2xx responses or network failures.
   */
  async request<T>(endpoint: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const { timeoutMs = 15000, ...fetchOptions } = options;
    const headers = await this.getHeaders(fetchOptions.headers as Record<string, string>, endpoint);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...fetchOptions,
        signal: controller.signal,
        headers,
      });
      clearTimeout(timeoutId);

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401) {
          // Clear stale tokens if server returns 401 Unauthenticated
          try {
            await storage.removeItem('auth_token');
            await storage.removeItem('auth_user');
            await storage.removeItem('patrol_auth_token');
            await storage.removeItem('patrol_auth_user');
          } catch (_) {}
        }
        throw new ApiError(
          data.message || `HTTP ${response.status} — API request failed`,
          response.status,
          data
        );
      }

      return data as T;
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (error instanceof ApiError || error?.name === 'ApiError' || error?.isApiError || error?.status !== undefined) {
        throw error;
      }
      if (error?.name === 'AbortError') {
        throw new ApiError('Request timed out — check that your phone is on the same Wi-Fi and server is running', 0, error);
      }
      throw new ApiError(error?.message || 'Network request failed — check server is running and API URL is correct', 0, error);
    }
  },
};
