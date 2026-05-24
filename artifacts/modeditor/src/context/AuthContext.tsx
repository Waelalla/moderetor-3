import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api';

interface User {
  id: number;
  username: string;
  role: 'admin' | 'employee';
  display_name: string;
  permissions: Record<string, boolean>;
  employee_id?: string | null;
}

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  hasPermission: (key: string) => boolean;
}

const AuthContext = createContext<AuthContextType>(null!);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('mod_auth_token');
    const savedUser = localStorage.getItem('mod_auth_user');
    if (token && savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem('mod_auth_token');
        localStorage.removeItem('mod_auth_user');
      }
    }
  }, []);

  const login = async (username: string, password: string) => {
    const data = await api.login(username, password);
    localStorage.setItem('mod_auth_token', data.token);
    localStorage.setItem('mod_auth_user', JSON.stringify(data.user));
    setUser(data.user);
  };

  const logout = () => {
    localStorage.removeItem('mod_auth_token');
    localStorage.removeItem('mod_auth_user');
    setUser(null);
    window.location.href = '/';
  };

  const isAdmin = user?.role === 'admin';

  const hasPermission = (key: string): boolean => {
    if (!user) return false;
    if (isAdmin || user.permissions.all) return true;
    return !!user.permissions[key];
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isAdmin, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
