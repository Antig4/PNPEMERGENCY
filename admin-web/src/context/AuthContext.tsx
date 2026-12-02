import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { StationInfo, User } from '../types';
import { authService } from '../services/authService';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isStationUser: boolean;
  isLoading: boolean;
  login: (emailOrBadge: string, pass: string) => Promise<User>;
  logout: () => Promise<void>;
  updateUserSession: (updatedUser: Partial<User>) => void;
  updateStationSession: (station: StationInfo, updatedUser?: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const saved = authService.getSavedUser();
    if (saved && (saved.role === 'ADMIN' || saved.role === 'STATION_USER')) {
      setUser(saved);
    } else {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
    }
    setIsLoading(false);
  }, []);

  const login = async (emailOrBadge: string, pass: string): Promise<User> => {
    setIsLoading(true);
    try {
      const res = await authService.login(emailOrBadge, pass);
      setUser(res.user);
      return res.user;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    setIsLoading(true);
    try {
      await authService.logout();
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const persistUser = useCallback((transform: (prev: User) => User) => {
    setUser((prev) => {
      if (!prev) return prev;
      const merged = transform(prev);
      try {
        localStorage.setItem('admin_user', JSON.stringify(merged));
      } catch (_) {}
      return merged;
    });
  }, []);

  const updateUserSession = useCallback((updatedUser: Partial<User>) => {
    persistUser((prev) => ({
      ...prev,
      ...updatedUser,
    }));
  }, [persistUser]);

  const updateStationSession = useCallback((station: StationInfo, updatedUser?: Partial<User>) => {
    persistUser((prev) => ({
      ...prev,
      ...updatedUser,
      station: {
        ...(prev.station || {}),
        ...station,
        name: station.station_name || station.name || prev.station?.name,
      },
    }));
  }, [persistUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user && (user.role === 'ADMIN' || user.role === 'STATION_USER'),
        isAdmin: !!user && user.role === 'ADMIN',
        isStationUser: !!user && user.role === 'STATION_USER',
        isLoading,
        login,
        logout,
        updateUserSession,
        updateStationSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
