import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountSettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
}) => {
  const { user, profileReady, refreshProfile, updateProfile } =
    useAuth();
  const [username, setUsername] = useState(user?.username ?? '');
  const [businessName, setBusinessName] = useState(
    user?.businessName ?? '',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  if (!isOpen || !user) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{2,39}$/.test(cleanUsername)) {
      setError(
        'El nombre de usuario debe tener 3–40 caracteres, comenzar con una letra y contener solo letras, números o guion bajo.',
      );
      return;
    }

    const cleanBusinessName = businessName.trim();
    if (!cleanBusinessName || cleanBusinessName.length > 255) {
      setError(
        'El nombre del emprendimiento es obligatorio y no puede superar 255 caracteres.',
      );
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');

    try {
      await updateProfile({
        username: cleanUsername,
        businessName: cleanBusinessName,
      });
      setMessage('Los datos de tu cuenta se actualizaron.');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'No se pudieron guardar los cambios.',
      );
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    backgroundColor: 'var(--bg-main)',
    borderColor: 'var(--border-card)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 bg-black/60">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-settings-title"
        className="w-full max-w-md rounded-2xl border p-5 shadow-xl"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
        }}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h2
              id="account-settings-title"
              className="font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              Mi cuenta
            </h2>
            <p
              className="text-xs mt-1"
              style={{ color: 'var(--text-muted)' }}
            >
              {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
            className="p-1 rounded-full cursor-pointer disabled:opacity-50"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} />
          </button>
        </div>

        {!profileReady && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-amber-500/10 text-amber-700 text-xs"
          >
            No se pudo confirmar el perfil guardado. Vuelve a cargarlo
            antes de editar para evitar sobrescribir datos recientes.
            <button
              type="button"
              onClick={() =>
                refreshProfile().catch((refreshError: unknown) =>
                  setError(
                    refreshError instanceof Error
                      ? refreshError.message
                      : 'No se pudo cargar el perfil.',
                  ),
                )
              }
              className="block mt-2 underline font-bold cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Volver a cargar el perfil
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="account-username"
              className="block text-xs font-bold mb-1"
              style={{ color: 'var(--text-primary)' }}
            >
              Nombre de usuario
            </label>
            <input
              id="account-username"
              type="text"
              required
              minLength={3}
              maxLength={40}
              pattern="[A-Za-z][A-Za-z0-9_]{2,39}"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
              style={inputStyle}
            />
            <p
              className="text-[10px] mt-1"
              style={{ color: 'var(--text-muted)' }}
            >
              3–40 caracteres; comienza con letra y usa letras, números o _.
            </p>
          </div>

          <div>
            <label
              htmlFor="account-business-name"
              className="block text-xs font-bold mb-1"
              style={{ color: 'var(--text-primary)' }}
            >
              Nombre del emprendimiento
            </label>
            <input
              id="account-business-name"
              type="text"
              required
              maxLength={255}
              value={businessName}
              onChange={(event) =>
                setBusinessName(event.target.value)
              }
              className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
              style={inputStyle}
            />
          </div>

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
            disabled={loading || !profileReady}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Guardando…
              </>
            ) : (
              'Guardar cambios'
            )}
          </button>
        </form>
      </section>
    </div>
  );
};
