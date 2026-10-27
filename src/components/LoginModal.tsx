import React, { useState } from 'react';
import { X, Lock, Mail, User as UserIcon, ShieldCheck, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { db } from '../db';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (email: string, token: string) => void;
}

export const LoginModal: React.FC<Props> = ({ isOpen, onClose, onLoginSuccess }) => {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isBlocked, setIsBlocked] = useState(false);

  if (!isOpen) return null;

  const getPasswordStrength = (pass: string) => {
    if (!pass) return { label: 'Sin contraseña', color: '#9ca3af', percent: 0 };
    let score = 0;
    if (pass.length >= 8) score++;
    if (/[A-Z]/.test(pass)) score++;
    if (/[0-9]/.test(pass)) score++;
    if (/[^A-Za-z0-9]/.test(pass)) score++;

    if (score <= 1) return { label: 'Débil', color: '#ef4444', percent: 25 };
    if (score === 2) return { label: 'Media', color: '#f59e0b', percent: 50 };
    if (score === 3) return { label: 'Fuerte', color: '#10b981', percent: 75 };
    return { label: 'Muy Fuerte', color: '#059669', percent: 100 };
  };

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isBlocked) {
      alert('🔒 Cuenta bloqueada temporalmente por demasiados intentos fallidos.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail || !password) {
      alert('Por favor completa todos los campos.');
      return;
    }

    if (isRegistering) {
      // --- REGISTRO DE USUARIO ---
      const existingUser = await db.users.where('email').equals(cleanEmail).first();
      if (existingUser) {
        alert('⚠️ Este correo electrónico ya está registrado.');
        return;
      }

      await db.users.add({
        email: cleanEmail,
        name: name || cleanEmail.split('@')[0],
        passwordHash: password, // En NestJS usaremos Bcrypt
        createdAt: new Date().toISOString()
      });

      alert('✨ ¡Cuenta creada con éxito! Ahora puedes iniciar sesión.');
      setIsRegistering(false);
      setPassword('');
      return;
    }

    // --- INICIO DE SESIÓN ---
    const user = await db.users.where('email').equals(cleanEmail).first();

    if (!user || user.passwordHash !== password) {
      const attempts = failedAttempts + 1;
      setFailedAttempts(attempts);
      
      if (attempts >= 3) {
        setIsBlocked(true);
        alert('⚠️ Credenciales incorrectas. Se ha bloqueado el acceso por 3 intentos fallidos.');
      } else {
        alert(`❌ Usuario o contraseña incorrectos. Intento ${attempts} de 3.`);
      }
      return;
    }

    // Login Exitoso
    const fakeToken = `jwt-${btoa(user.email)}-${Date.now()}`;
    onLoginSuccess(user.email, fakeToken);
    onClose();
  };

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-main)',
    borderColor: 'var(--border-card)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div 
        className="rounded-3xl p-6 max-w-sm w-full relative shadow-2xl border space-y-4 my-auto"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        <div className="flex justify-between items-center border-b pb-3" style={{ borderColor: 'var(--border-card)' }}>
          <div>
            <h3 className="font-extrabold text-lg flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck size={20} style={{ color: 'var(--accent)' }} /> 
              {isRegistering ? 'Crear Cuenta' : 'Iniciar Sesión'}
            </h3>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isRegistering ? 'Registra una cuenta válida' : 'Accede a tu inventario'}
            </span>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:opacity-70 cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isRegistering && (
            <div>
              <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>Nombre Completo:</label>
              <div className="relative">
                <UserIcon size={16} className="absolute left-3 top-3" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Tu Nombre o Marca"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border outline-none font-medium"
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>Correo Electrónico:</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-3" style={{ color: 'var(--text-muted)' }} />
              <input
                type="email"
                placeholder="correo@ejemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border outline-none font-medium"
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold block mb-1" style={{ color: 'var(--text-muted)' }}>Contraseña:</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-3" style={{ color: 'var(--text-muted)' }} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border outline-none font-medium"
                style={inputStyle}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {isRegistering && password && (
              <div className="mt-2 space-y-1">
                <div className="flex justify-between items-center text-[10px]">
                  <span style={{ color: 'var(--text-muted)' }}>Fortaleza:</span>
                  <span className="font-bold" style={{ color: strength.color }}>{strength.label}</span>
                </div>
                <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div 
                    className="h-full transition-all duration-300" 
                    style={{ width: `${strength.percent}%`, backgroundColor: strength.color }}
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isBlocked}
            className="w-full py-3 text-white font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            {isRegistering ? 'Registrar Cuenta' : 'Entrar al Sistema'} <ArrowRight size={16} />
          </button>
        </form>

        <div className="text-center pt-2 border-t" style={{ borderColor: 'var(--border-card)' }}>
          <button
            type="button"
            onClick={() => {
              setIsRegistering(!isRegistering);
              setFailedAttempts(0);
              setIsBlocked(false);
            }}
            className="text-xs font-bold hover:underline cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            {isRegistering ? '¿Ya tienes cuenta? Inicia Sesión' : '¿No tienes cuenta? Regístrate aquí'}
          </button>
        </div>
      </div>
    </div>
  );
};