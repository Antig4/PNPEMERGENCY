import { User, LoginDTO, RegisterDTO, UpdateCitizenProfileDTO, AuthResponse } from '../types/auth';
import { PatrolOfficer } from '../types/patrol';
import { storage } from '../utils/storage';
import { api } from './api';

const TOKEN_KEY = 'auth_token';
const USER_KEY = 'auth_user';

function mapApiUser(u: any): User {
  const fullName = u?.full_name || 'Citizen User';
  return {
    id: String(u?.id || ''),
    fullName,
    firstName: fullName.split(' ')[0] || fullName,
    mobileNumber: u?.mobile_number || '',
    email: u?.email || '',
    role: u?.role || 'CITIZEN',
    createdAt: u?.created_at || new Date().toISOString(),
  };
}

export const authService = {
  /**
   * Retrieves stored session if present so citizen stays logged in
   */
  async getSavedSession(): Promise<AuthResponse | null> {
    try {
      const token = await storage.getItem(TOKEN_KEY);
      const userJson = await storage.getItem(USER_KEY);

      if (token && userJson) {
        const user: User = JSON.parse(userJson);
        return { token, user };
      }
      return null;
    } catch (e) {
      console.warn('[authService] Error fetching saved session:', e);
      return null;
    }
  },

  /**
   * Register a new Citizen Account
   */
  async register(data: RegisterDTO): Promise<AuthResponse> {
    try {
      const res = await api.request<{
        success: boolean;
        data: {
          token: string;
          user: any;
        };
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: data.fullName,
          email: data.email,
          mobile_number: data.mobileNumber,
          password: data.password,
        }),
      });

      if (!res.success || !res.data?.token) {
        throw new Error('Registration failed.');
      }

      const { token, user: u } = res.data;
      const user = mapApiUser(u);

      await this.saveSession(token, user);
      return { token, user };
    } catch (error) {
      throw error;
    }
  },

  /**
   * Unified login for Citizen and Patrol Officer.
   * The role field in the response determines which dashboard to show.
   */
  async login(credentials: LoginDTO): Promise<AuthResponse> {
    try {
      const res = await api.request<{
        success: boolean;
        data: {
          token: string;
          user: any;
          patrol_officer: any;
        };
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email_or_badge: credentials.email,
          password: credentials.password,
        }),
      });

      if (!res.success || !res.data?.token) {
        throw new Error('Invalid login credentials.');
      }

      const { token, user: u, patrol_officer } = res.data;
      const user = mapApiUser(u);

      // Store unified auth token under both keys so API calls work for both roles
      await this.saveSession(token, user);

      // If patrol officer, map and save the patrol-specific data
      if (patrol_officer && user.role === 'PATROL_OFFICER') {
        const officer: PatrolOfficer = {
          id: String(patrol_officer.id),
          badgeNumber: patrol_officer.badge_number,
          name: patrol_officer.patrol_unit_name || u.full_name || 'Patrol Unit',
          rank: 'Police Officer',
          unitName: patrol_officer.patrol_unit_name,
          patrol_unit_name: patrol_officer.patrol_unit_name,
          stationName: patrol_officer.police_station?.station_name || 'Police Station 1',
          contactNumber: u.mobile_number || patrol_officer.contact_number || '',
          role: 'PATROL_OFFICER',
          status: patrol_officer.availability_status || 'AVAILABLE',
          latitude: Number(patrol_officer.current_latitude || 8.9482),
          longitude: Number(patrol_officer.current_longitude || 125.5412),
          updatedAt: new Date().toISOString(),
        };
        await storage.setItem('patrol_auth_token', token);
        await storage.setItem('patrol_auth_user', JSON.stringify(officer));
      }

      return { token, user };
    } catch (error) {
      throw error;
    }
  },

  async saveSession(token: string, user: User): Promise<void> {
    await storage.setItem(TOKEN_KEY, token);
    await storage.setItem(USER_KEY, JSON.stringify(user));
  },

  async updateCitizenProfile(data: UpdateCitizenProfileDTO): Promise<User> {
    const cleanPhone = data.mobileNumber.replace(/[\s-]+/g, '');
    const res = await api.request<{
      success: boolean;
      data: any;
    }>('/citizen/profile', {
      method: 'PUT',
      body: JSON.stringify({
        full_name: data.fullName.trim(),
        email: data.email.trim(),
        mobile_number: cleanPhone,
        ...(data.password && data.password.trim() ? { password: data.password.trim() } : {}),
      }),
    });

    if (!res.success || !res.data) {
      throw new Error('Failed to update profile.');
    }

    const updatedUser = mapApiUser(res.data);
    await storage.setItem(USER_KEY, JSON.stringify(updatedUser));
    return updatedUser;
  },

  async logout(): Promise<void> {
    // Call server logout endpoint to revoke the Sanctum token
    try {
      await api.request('/auth/logout', { method: 'POST' });
    } catch (_) {
      // Ignore server errors during logout — local session will still be cleared
    }
    await storage.removeItem(TOKEN_KEY);
    await storage.removeItem(USER_KEY);
    await storage.removeItem('patrol_auth_token');
    await storage.removeItem('patrol_auth_user');
  }
};
