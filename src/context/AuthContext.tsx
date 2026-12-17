
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  getUserProfile,
  updateUserProfile,
  type AuthUser,
  type ProfileUpdate,
} from '../services/api';

interface AuthSession {
  user: AuthUser;
  accessToken: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  profileReady: boolean;
  login: (user: AuthUser, token: string) => void;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: ProfileUpdate) => Promise<void>;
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

    const parsedUser = user as AuthUser;
    return {
      user: {
        ...parsedUser,
        username:
          typeof parsedUser.username === 'string'
            ? parsedUser.username
            : null,
        businessName:
          typeof parsedUser.businessName === 'string'
            ? parsedUser.businessName
            : parsedUser.name,
      },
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
  const [profileReady, setProfileReady] = useState(false);
  const skipProfileRefreshToken = useRef<string | null>(null);

  useEffect(() => {
    const accessToken = session?.accessToken;
    if (!accessToken) return;

    if (skipProfileRefreshToken.current === accessToken) {
      skipProfileRefreshToken.current = null;
      return;
    }

    let active = true;

    getUserProfile(accessToken)
      .then((profile) => {
        if (
          !active ||
          localStorage.getItem('auth_token') !== accessToken
        ) return;

        localStorage.setItem('auth_user', JSON.stringify(profile));
        setSession((current) =>
          current?.accessToken === accessToken
            ? { ...current, user: profile }
            : current,
        );
        setProfileReady(true);
      })
      .catch((error: unknown) => {
        if (active) {
          setProfileReady(false);
          console.error(
            'No se pudo actualizar el perfil de la cuenta:',
            error,
          );
        }
      });

    return () => {
      active = false;
    };
  }, [session?.accessToken]);

  const login = (user: AuthUser, token: string) => {
    skipProfileRefreshToken.current = token;
    localStorage.setItem('auth_user', JSON.stringify(user));
    localStorage.setItem('auth_token', token);
    localStorage.setItem('user_email', user.email);

    setSession({
      user,
      accessToken: token,
    });
    setProfileReady(true);
  };

  const refreshProfile = async (): Promise<void> => {
    const accessToken = session?.accessToken;
    if (!accessToken) {
      throw new Error('Inicia sesión para consultar tu perfil.');
    }

    const profile = await getUserProfile(accessToken);
    if (localStorage.getItem('auth_token') !== accessToken) return;

    localStorage.setItem('auth_user', JSON.stringify(profile));
    setSession((current) =>
      current?.accessToken === accessToken
        ? { ...current, user: profile }
        : current,
    );
    setProfileReady(true);
  };

  const updateProfile = async (
    updates: ProfileUpdate,
  ): Promise<void> => {
    const accessToken = session?.accessToken;
    if (!accessToken) {
      throw new Error('Inicia sesión para editar tu cuenta.');
    }
    if (!profileReady) {
      throw new Error(
        'No se pudo confirmar el perfil actual. Vuelve a cargarlo antes de guardar.',
      );
    }

    const profile = await updateUserProfile(accessToken, updates);
    if (localStorage.getItem('auth_token') !== accessToken) return;

    localStorage.setItem('auth_user', JSON.stringify(profile));
    setSession((current) =>
      current?.accessToken === accessToken
        ? { ...current, user: profile }
        : current,
    );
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
      setProfileReady(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        accessToken: session?.accessToken ?? null,
        profileReady,
        login,
        refreshProfile,
        updateProfile,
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
