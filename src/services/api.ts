const API_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000';

export interface ApiProduct {
  id: number;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  salePrice: number;
  stock: number;
  minStockAlert: number;
  imageUrl?: string | null;
  attributes: {
    name: string;
    value: string;
  }[];
  productionOrigin?: 'in_house' | 'outsourced' | null;
}

export async function getCloudProducts(
  accessToken: string,
): Promise<ApiProduct[]> {
  const response = await fetch(`${API_URL}/products`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error(
        'La sesión ha vencido o el token no es válido.',
      );
    }

    throw new Error(
      `Error al consultar productos: ${response.status}`,
    );
  }

  return (await response.json()) as ApiProduct[];
}

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  username: string | null;
  businessName: string;
}

export interface ProfileUpdate {
  username?: string;
  businessName?: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface RegisterResponse {
  message: string;
  requiresVerification: boolean;
  email: string;
}

export class AuthApiError extends Error {
  readonly status: number;

  constructor(
    status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
  }
}

async function authRequest<T>(
  endpoint: string,
  body: Record<string, string>,
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/auth/${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con el servidor. Verifica que NestJS esté ejecutándose.',
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorData = data as {
      message?: string | string[];
    } | null;

    const message = errorData?.message;

    throw new AuthApiError(
      response.status,
      Array.isArray(message)
        ? message.join(', ')
        : message || `Error HTTP ${response.status}`,
    );
  }

  return data as T;
}

export function loginUser(
  identifier: string,
  password: string,
  turnstileToken: string,
): Promise<LoginResponse> {
  return authRequest<LoginResponse>('login', {
    identifier: identifier.trim(),
    password,
    turnstileToken,
  });
}

export function registerUser(
  email: string,
  name: string,
  username: string,
  password: string,
  turnstileToken: string,
): Promise<RegisterResponse> {
  return authRequest<RegisterResponse>('register', {
    email,
    name,
    username,
    password,
    turnstileToken,
  });
}

export function getUserProfile(
  accessToken: string,
): Promise<AuthUser> {
  return authenticatedAuthRequest<AuthUser>(
    'GET',
    accessToken,
  );
}

export function updateUserProfile(
  accessToken: string,
  updates: ProfileUpdate,
): Promise<AuthUser> {
  return authenticatedAuthRequest<AuthUser>(
    'PATCH',
    accessToken,
    updates,
  );
}

async function authenticatedAuthRequest<T>(
  method: 'GET' | 'PATCH',
  accessToken: string,
  body?: ProfileUpdate,
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/auth/profile`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con el servidor. Verifica que NestJS esté ejecutándose.',
    );
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorData = data as {
      message?: string | string[];
    } | null;
    const message = errorData?.message;

    throw new Error(
      Array.isArray(message)
        ? message.join(', ')
        : message || `Error HTTP ${response.status}`,
    );
  }

  return data as T;
}

export function requestVerificationCode(
  email: string,
): Promise<{ message: string }> {
  return authRequest('resend-verification', { email });
}

export function verifyEmail(
  email: string,
  code: string,
): Promise<{ message: string }> {
  return authRequest('verify-email', { email, code });
}

export function forgotPassword(
  email: string,
): Promise<{ message: string }> {
  return authRequest('forgot-password', { email });
}

export function resetPassword(
  email: string,
  code: string,
  newPassword: string,
): Promise<{ message: string }> {
  return authRequest('reset-password', {
    email,
    code,
    newPassword,
  });
}
