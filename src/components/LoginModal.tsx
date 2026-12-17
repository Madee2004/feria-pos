import React, { useRef, useState } from 'react';
import {
  X, Lock, Mail, User as UserIcon, ShieldCheck,
  ArrowRight, Eye, EyeOff, AlertCircle, Loader2,
  KeyRound, RefreshCw, CheckCircle2,
} from 'lucide-react';
import {
  Turnstile,
  type TurnstileInstance,
} from '@marsidev/react-turnstile';
import {
  loginUser,
  registerUser,
  requestVerificationCode,
  verifyEmail,
  forgotPassword,
  resetPassword,
  AuthApiError,
} from '../services/api';
import type { AuthUser } from '../services/api';

type AuthView = 'login' | 'register' | 'verify' | 'forgot' | 'reset';


interface Props {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: AuthUser, token: string) => void;
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as
  | string
  | undefined;

export const LoginModal: React.FC<Props> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [view, setView] = useState<AuthView>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [loginFailures, setLoginFailures] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const turnstileRef = useRef<TurnstileInstance>(null);

  const passwordStrength = [
    password.length >= 8,
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length * 20;

  const strengthLabel =
    passwordStrength <= 20 ? 'Muy débil' :
      passwordStrength <= 40 ? 'Débil' :
        passwordStrength <= 60 ? 'Regular' :
          passwordStrength <= 80 ? 'Buena' :
            'Segura';

  const strengthColor =
    passwordStrength <= 20 ? '#ef4444' :
      passwordStrength <= 40 ? '#f97316' :
        passwordStrength <= 60 ? '#eab308' :
          passwordStrength <= 80 ? '#84cc16' :
            '#22c55e';

  const titles: Record<AuthView, string> = {
    login: 'Iniciar Sesión',
    register: 'Crear Cuenta',
    verify: 'Verificar Correo',
    forgot: 'Recuperar Contraseña',
    reset: 'Nueva Contraseña',
  };

  const changeView = (next: AuthView) => {
    setView(next);
    setError('');
    setMessage('');
    setPassword('');
    setCode('');
    setCaptchaToken('');
    setShowPassword(false);
  };

  const validatePassword = () => {
    if (password.length > 128 || passwordStrength < 100) {
      throw new Error(
        'La contraseña debe tener entre 8 y 128 caracteres, ' +
        'incluyendo mayúscula, minúscula, número y símbolo.',
      );
    }
  };

  const validateUsername = () => {
    const cleanUsername = username.trim();

    if (cleanUsername.length < 3 || cleanUsername.length > 40) {
      throw new Error(
        'El nombre de usuario debe tener entre 3 y 40 caracteres.',
      );
    }

    if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(cleanUsername)) {
      throw new Error(
        'El nombre de usuario debe comenzar con una letra y contener solo letras, números o guion bajo.',
      );
    }

    return cleanUsername;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError('');
    setMessage('');

    const cleanEmail = email.trim().toLowerCase();

    try {
      switch (view) {
        case 'login': {
          if (!captchaToken) {
            throw new Error('Completa la verificación CAPTCHA.');
          }

          const result = await loginUser(
            cleanEmail,
            password,
            captchaToken,
          );

          if (
            !result.accessToken ||
            !Number.isInteger(result.user?.id) ||
            !result.user?.email
          ) {
            throw new Error('Respuesta de autenticación inválida.');
          }

          onLoginSuccess(result.user, result.accessToken);
          setLoginFailures(0);
          setPassword('');
          onClose();
          break;
        }

        case 'register': {
          if (!SITE_KEY || !captchaToken) {
            throw new Error('Completa el CAPTCHA.');
          }

          if (!name.trim()) {
            throw new Error('Ingresa tu nombre o marca.');
          }

          const cleanUsername = validateUsername();
          validatePassword();

          const result = await registerUser(
            cleanEmail,
            name.trim(),
            cleanUsername,
            password,
            captchaToken,
          );

          setEmail(result.email || cleanEmail);
          setPassword('');
          setCode('');
          setView('verify');
          setMessage(
            'Cuenta creada. Revisa tu correo e introduce el código recibido.',
          );
          break;
        }

        case 'verify': {
          if (!/^\d{6}$/.test(code)) {
            throw new Error('Introduce un código de seis dígitos.');
          }

          await verifyEmail(cleanEmail, code);
          setCode('');
          setPassword('');
          setView('login');
          setMessage('Correo verificado. Ya puedes iniciar sesión.');
          break;
        }

        case 'forgot': {
          await forgotPassword(cleanEmail);
          setView('reset');
          setCode('');
          setPassword('');
          setMessage(
            'Si existe una cuenta verificada con ese correo, ' +
            'recibirás un código de recuperación.',
          );
          break;
        }

        case 'reset': {
          if (!/^\d{6}$/.test(code)) {
            throw new Error('Introduce un código de seis dígitos.');
          }

          validatePassword();

          await resetPassword(cleanEmail, code, password);

          setCode('');
          setPassword('');
          setView('login');
          setMessage(
            'Contraseña actualizada correctamente. Inicia sesión.',
          );
          break;
        }
      }
    } catch (err) {
      if (
        view === 'login' &&
        err instanceof AuthApiError &&
        err.status === 401
      ) {
        const failures = Math.min(loginFailures + 1, 3);
        const remaining = Math.max(0, 3 - failures);
        setLoginFailures(failures);
        setError(
          failures >= 3
            ? 'No se pudo iniciar sesión. Si la cuenta existe, puede estar bloqueada durante 15 minutos. Verifica los datos y vuelve a intentar después.'
            : `No se pudo iniciar sesión. Si la cuenta existe, te quedan hasta ${remaining} intentos en este formulario antes del bloqueo de 15 minutos. El servidor también considera los intentos anteriores.`,
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Ocurrió un error inesperado.',
        );
      }

      if (view === 'register' || view === 'login') {
        setCaptchaToken('');
        turnstileRef.current?.reset();
      }
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    if (loading) return;

    setLoading(true);
    setError('');
    setMessage('');

    try {
      if (view === 'verify') {
        const result = await requestVerificationCode(
          email.trim().toLowerCase(),
        );
        setMessage(result.message);
      } else if (view === 'reset') {
        const result = await forgotPassword(
          email.trim().toLowerCase(),
        );
        setMessage(result.message);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo solicitar otro código.',
      );
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-main)',
    borderColor: 'var(--border-card)',
    color: 'var(--text-primary)',
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div
        className="rounded-3xl p-6 max-w-sm w-full relative shadow-2xl border space-y-4 my-auto"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
        }}
      >
        <div
          className="flex justify-between items-center border-b pb-3"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <div>
            <h3
              className="font-extrabold text-lg flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <ShieldCheck
                size={20}
                style={{ color: 'var(--accent)' }}
              />
              {titles[view]}
            </h3>

            <span
              className="text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              {view === 'login' && 'Accede a tu inventario'}
              {view === 'register' && 'Registra tu cuenta de Feria POS'}
              {view === 'verify' && 'Activa tu cuenta por correo'}
              {view === 'forgot' && 'Solicita un código de recuperación'}
              {view === 'reset' && 'Establece una contraseña nueva'}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1 rounded-full cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {view === 'register' && (
            <div>
              <label className="text-xs font-bold block mb-1">
                Nombre o Marca:
              </label>
              <div className="relative">
                <UserIcon
                  size={16}
                  className="absolute left-3 top-3"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Tu nombre o marca"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border outline-none"
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {view === 'register' && (
            <div>
              <label
                htmlFor="register-username"
                className="text-xs font-bold block mb-1"
              >
                Nombre de usuario:
              </label>
              <div className="relative">
                <UserIcon
                  size={16}
                  className="absolute left-3 top-3"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  id="register-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={40}
                  autoComplete="username"
                  pattern="[A-Za-z][A-Za-z0-9_]{2,39}"
                  title="Comienza con una letra y usa solo letras, números o guion bajo."
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ejemplo_123"
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border outline-none"
                  style={inputStyle}
                />
              </div>
              <p
                className="text-[10px] mt-1"
                style={{ color: 'var(--text-muted)' }}
              >
                3–40 caracteres; comienza con letra y usa letras, números o _.
              </p>
            </div>
          )}

          <div>
            <label className="text-xs font-bold block mb-1">
              Correo Electrónico:
            </label>
            <div className="relative">
              <Mail
                size={16}
                className="absolute left-3 top-3"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border outline-none"
                style={inputStyle}
              />
            </div>
          </div>

          {(view === 'verify' || view === 'reset') && (
            <div>
              <label className="text-xs font-bold block mb-1">
                Código de Verificación:
              </label>
              <div className="relative">
                <KeyRound
                  size={16}
                  className="absolute left-3 top-3"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={code}
                  onChange={(e) =>
                    setCode(
                      e.target.value.replace(/\D/g, '').slice(0, 6),
                    )
                  }
                  placeholder="000000"
                  className="w-full pl-9 pr-3 py-2.5 text-center tracking-[0.35em] font-bold rounded-xl border outline-none"
                  style={inputStyle}
                />
              </div>
              <p
                className="text-[10px] mt-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Utiliza el código más reciente recibido por correo.
              </p>
            </div>
          )}

          {(view === 'login' ||
            view === 'register' ||
            view === 'reset') && (
              <div>
                <label className="text-xs font-bold block mb-1">
                  {view === 'reset'
                    ? 'Nueva Contraseña:'
                    : 'Contraseña:'}
                </label>

                <div className="relative">
                  <Lock
                    size={16}
                    className="absolute left-3 top-3"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={view === 'login' ? undefined : 8}
                    maxLength={128}
                    autoComplete={
                      view === 'login'
                        ? 'current-password'
                        : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border outline-none"
                    style={inputStyle}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? (
                      <EyeOff size={16} />
                    ) : (
                      <Eye size={16} />
                    )}
                  </button>
                </div>

                {(view === 'register' || view === 'reset') && (
                  <div className="mt-2 space-y-2">
                    <div
                      className="w-full h-2 rounded-full overflow-hidden"
                      style={{
                        backgroundColor: 'var(--border-card)',
                      }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${passwordStrength}%`,
                          backgroundColor: strengthColor,
                        }}
                      />
                    </div>

                    <div className="flex justify-between items-center">
                      <span
                        className="text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        8 caracteres, mayúscula, minúscula, número y símbolo.
                      </span>

                      {password.length > 0 && (
                        <span
                          className="text-[10px] font-bold whitespace-nowrap ml-2"
                          style={{ color: strengthColor }}
                        >
                          {strengthLabel} ({passwordStrength}%)
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

          {(view === 'login' || view === 'register') && (
            <div className="flex flex-col items-center gap-2">
              {SITE_KEY ? (
                <Turnstile
                  key={view}
                  ref={turnstileRef}
                  siteKey={SITE_KEY}
                  options={{
                    theme: 'auto',
                    size: 'flexible',
                    action: view,
                  }}
                  onSuccess={setCaptchaToken}
                  onExpire={() => {
                    setCaptchaToken('');
                    setError(
                      'La verificación CAPTCHA venció. Regénérala para continuar.',
                    );
                  }}
                  onError={() => {
                    setCaptchaToken('');
                    setError('No se pudo completar el CAPTCHA.');
                  }}
                />
              ) : (
                <p className="text-xs text-red-500">
                  Falta configurar VITE_TURNSTILE_SITE_KEY.
                </p>
              )}
              {SITE_KEY && (
                <button
                  type="button"
                  aria-label="Regenerar verificación CAPTCHA"
                  onClick={() => {
                    setCaptchaToken('');
                    setError('');
                    turnstileRef.current?.reset();
                  }}
                  disabled={loading}
                  className="ml-2 inline-flex items-center gap-1 text-[10px] font-bold disabled:opacity-50"
                  style={{ color: 'var(--accent)' }}
                >
                  <RefreshCw size={12} />
                  Regenerar
                </button>
              )}
            </div>
          )}

          {view === 'login' && (
            <p
              className="text-[10px]"
              role="note"
              style={{ color: 'var(--text-muted)' }}
            >
              El servidor bloquea temporalmente tras 3 fallos consecutivos.
              Este aviso no confirma si el correo está registrado.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-xl bg-red-500/10 text-red-500 text-xs"
            >
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div
              role="status"
              className="flex items-start gap-2 p-3 rounded-xl bg-green-500/10 text-green-600 text-xs"
            >
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              loading ||
              ((view === 'register' || view === 'login') &&
                !captchaToken)
            }
            className="w-full py-3 text-white font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Procesando...
              </>
            ) : (
              <>
                {view === 'login' && 'Entrar al Sistema'}
                {view === 'register' && 'Registrar Cuenta'}
                {view === 'verify' && 'Verificar Correo'}
                {view === 'forgot' && 'Enviar Código'}
                {view === 'reset' && 'Cambiar Contraseña'}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        {(view === 'verify' || view === 'reset') && (
          <button
            type="button"
            onClick={resendCode}
            disabled={loading}
            className="w-full flex justify-center items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--accent)' }}
          >
            <RefreshCw size={14} />
            Solicitar otro código
          </button>
        )}

        <div
          className="text-center pt-3 border-t space-y-2"
          style={{ borderColor: 'var(--border-card)' }}
        >
          {view === 'login' && (
            <>
              <button
                type="button"
                onClick={() => changeView('forgot')}
                className="block mx-auto text-xs hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                ¿Olvidaste tu contraseña?
              </button>

              <button
                type="button"
                onClick={() => changeView('register')}
                className="block mx-auto text-xs font-bold hover:underline cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                ¿No tienes cuenta? Regístrate aquí
              </button>

              <button
                type="button"
                onClick={() => changeView('verify')}
                className="block mx-auto text-xs hover:underline cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Mail size={12} className="inline mr-1" />
                Tengo un código de verificación
              </button>
            </>
          )}

          {view !== 'login' && (
            <button
              type="button"
              onClick={() => changeView('login')}
              className="text-xs font-bold hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Volver a Iniciar Sesión
            </button>
          )}

          {view === 'reset' && (
            <button
              type="button"
              onClick={() => changeView('forgot')}
              className="block mx-auto text-xs hover:underline cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <KeyRound size={12} className="inline mr-1" />
              Usar otro correo
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
