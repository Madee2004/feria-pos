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
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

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

  const logout = () => {
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_email');

    setSession(null);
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
