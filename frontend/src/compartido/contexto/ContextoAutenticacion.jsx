import React, { createContext, useContext, useState } from 'react';
import { authService } from '../api/autenticacion';

const ContextoAutenticacion = createContext();

export const useAuth = () => {
  const context = useContext(ContextoAutenticacion);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  // Se lee al empezar, sin esperar a un efecto: así nadie ve un instante como si no tuviera sesión
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const loading = false;

  const login = async (email, password) => {
    const data = await authService.login({ email, password });
    if (data.user) setUser(data.user); // con dos pasos todavía no hay sesión
    return data;
  };

  // Abre la sesión que devuelven los dos pasos o Google
  const completeLogin = (data) => {
    authService.guardarSesion(data);
    setUser(data.user);
  };

  const register = async (userData) => {
    const data = await authService.register(userData);
    setUser(data.user);
    return data;
  };

  const logout = async () => {
    await authService.logout();
    setUser(null);
  };

  const updateUser = (userData) => {
    setUser(userData);
    localStorage.setItem('user', JSON.stringify(userData));
  };

  const value = {
    user,
    loading,
    login,
    completeLogin,
    register,
    logout,
    updateUser,
    isAuthenticated: !!user
  };

  return <ContextoAutenticacion.Provider value={value}>{children}</ContextoAutenticacion.Provider>;
};