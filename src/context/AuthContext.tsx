// context/AuthContext.tsx
'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Uzytkownik, NazwaRoli } from '../types/models';

interface AuthContextType {
  user: Uzytkownik | null;
  zaloguj: (uzytkownik: Uzytkownik) => void;
  wyloguj: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Uzytkownik | null>(null);

  useEffect(() => {
    const zapisany = localStorage.getItem('zalogowany_uzytkownik');
    if (zapisany) {
      setUser(JSON.parse(zapisany));
    }
  }, []);

  const zaloguj = (uzytkownik: Uzytkownik) => {
    setUser(uzytkownik);
    localStorage.setItem('zalogowany_uzytkownik', JSON.stringify(uzytkownik));
  };

  const wyloguj = () => {
    setUser(null);
    localStorage.removeItem('zalogowany_uzytkownik');
  };

  return (
    <AuthContext.Provider value={{ user, zaloguj, wyloguj }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth musi być użyty wewnątrz AuthProvider');
  }
  return context;
}