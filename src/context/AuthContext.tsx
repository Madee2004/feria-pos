
import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser } from '../services/api';

interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  login: (user: AuthUser, token: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

function loadSession(): AuthSession | null {
  try {
    const storedUser = localStorage.getItem('auth_user');
    const token = localStorage.getItem('auth_token');

    if (!storedUser || !token) return null;

    const user: unknown = JSON.parse(storedUser);

    if (
      !user ||
      typeof user !== 'object' ||
      !('id' in user) ||
      !Number.isInteger(user.id) ||
      !('email' in user) ||
      typeof user.email !== 'string' ||
      !('name' in user) ||
      typeof user.name !== 'string'
    ) {
      return null;
    }

    return {
      user: user as AuthUser,
      accessToken: token,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [session, setSession] = useState<AuthSession | null>(
    loadSession,
  );

  const login = (user: AuthUser, token: string) => {
    localStorage.setItem('auth_user', JSON.stringify(user));
    localStorage.setItem('auth_token', token);
    localStorage.setItem('user_email', user.email);

    setSession({
      user,
      accessToken: token,
    });
  };

  const logout = async (): Promise<void> => {
    const token =
      session?.accessToken ??
      localStorage.getItem('auth_token');

    try {
      if (token) {
        const response = await fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          console.error(
            `No se pudo registrar la salida: HTTP ${response.status}`,
          );
        }
      }
    } catch (error) {
      console.error(
        'Error al registrar la salida en el servidor:',
        error,
      );
    } finally {
      localStorage.removeItem('auth_user');
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user_email');

      setSession(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        accessToken: session?.accessToken ?? null,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth debe utilizarse dentro de AuthProvider.',
    );
  }

  return context;
}
