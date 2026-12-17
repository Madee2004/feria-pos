import React, { useEffect, useState } from 'react';
import {
  Store,
  PlusCircle,
  PackageCheck,
  Palette,
  Tag,
  Sliders,
  Sparkles,
  User,
  LogOut,
  ShieldCheck,
  BarChart3,
  Settings,
} from 'lucide-react';
import { ThemeCustomizerModal } from './ThemeCustomizerModal';
import { LoginModal } from './LoginModal';
import { AccountSettingsModal } from './AccountSettingsModal';
import { useAuth } from '../context/AuthContext';
import type { AuthUser } from '../services/api';


type NavbarTab =
  | 'pos'
  | 'inventory'
  | 'add'
  | 'supplies'
  | 'categories'
  | 'reports'
  | 'bestsellers';

interface Props {
  activeTab: NavbarTab;
  setActiveTab: (tab: NavbarTab) => void;
}


export const Navbar: React.FC<Props> = ({ activeTab, setActiveTab }) => {
  // Estado para el modal de Login y usuario

  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const {
    user,
    profileReady,
    login,
    logout,
    updateProfile,
  } = useAuth();

  const currentUser = user?.email ?? null;

  const handleLoginSuccess = (
    authenticatedUser: AuthUser,
    token: string,
  ) => {
    login(authenticatedUser, token);
  };

  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    await logout();
  };


  // Estados para temas y personalización de marca
  const [theme, setTheme] = useState<string>(() => {
    return localStorage.getItem('app-theme') || 'sakura';
  });

  const [brandLogo, setBrandLogo] = useState<string | null>(() => {
    return localStorage.getItem('brand-logo') || null;
  });

  const [localBrandName, setLocalBrandName] = useState<string>(() => {
    return localStorage.getItem('brand-name') || 'FeriaPOS';
  });

  const brandName =
    user?.businessName || localBrandName || 'FeriaPOS';

  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] =
    useState(false);

  // Efecto de cambio de tema CSS
  useEffect(() => {
    if (theme === 'custom') {
      const saved = localStorage.getItem('custom-theme-colors');
      if (saved) {
        try {
          const colors = JSON.parse(saved);
          const root = document.documentElement;
          root.style.setProperty('--bg-main', colors.bgMain);
          root.style.setProperty('--bg-card', colors.bgCard);
          root.style.setProperty('--border-card', colors.borderCard);
          root.style.setProperty('--text-primary', colors.textPrimary);
          root.style.setProperty('--text-muted', colors.textMuted);
          root.style.setProperty('--accent', colors.accent);
          root.style.setProperty('--accent-soft', colors.accentSoft);
        } catch { }
      }
    } else {
      const root = document.documentElement;
      root.style.removeProperty('--bg-main');
      root.style.removeProperty('--bg-card');
      root.style.removeProperty('--border-card');
      root.style.removeProperty('--text-primary');
      root.style.removeProperty('--text-muted');
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-soft');
    }

    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('app-theme', theme);
  }, [theme]);

  const navItems = [
    { id: 'inventory' as const, label: 'Inventario', icon: PackageCheck },
    { id: 'pos' as const, label: 'Venta', icon: Store },
    { id: 'add' as const, label: 'Nuevo', icon: PlusCircle },
    { id: 'supplies' as const, label: 'Insumos', icon: Tag },
    { id: 'categories' as const, label: 'Ajustes', icon: Sliders },
    { id: 'reports' as const, label: 'Reportes', icon: BarChart3 },
    { id: 'bestsellers' as const, label: 'Best Sellers', icon: Sparkles },
  ];

  const optionStyle = {
    backgroundColor: 'var(--bg-card)',
    color: 'var(--text-primary)',
  };

  return (
    <>
      <header
        className="border-b sticky top-0 z-40 w-full transition-colors duration-200 backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        <div className="max-w-6xl mx-auto px-2 sm:px-4 flex justify-between items-center h-14 sm:h-16 w-full">

          {/* 1. Logo y Nombre de la Marca */}
          <div className="flex items-center gap-1 sm:gap-2 shrink min-w-0 pr-1 sm:pr-2">
            {brandLogo ? (
              <img
                src={brandLogo}
                alt="Logo"
                className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-xl border p-0.5 shadow-2xs shrink-0"
                style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-card)' }}
              />
            ) : (
              <span className="text-xl sm:text-2xl select-none shrink-0">🎨</span>
            )}
            <h1
              className="font-extrabold text-base sm:text-xl tracking-tight truncate max-w-[72px] sm:max-w-[200px]"
              style={{ color: 'var(--accent)' }}
              title={brandName || 'FeriaPOS'}
            >
              {brandName.trim() ? brandName : 'FeriaPOS'}
            </h1>
          </div>

          {/* 2. Selector de Temas + Menú Escritorio + Usuario / Login */}
          <div className="flex items-center gap-0.5 sm:gap-3 shrink-0">

            {/* Selector de Temas */}
            <div
              className="flex items-center gap-0.5 sm:gap-1 rounded-xl sm:rounded-2xl px-1 sm:px-2 py-1 border transition-colors"
              style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-main)' }}
            >
              <Palette size={13} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="text-[10px] sm:text-xs font-bold outline-none cursor-pointer max-w-[64px] sm:max-w-none transition-colors border-0"
                style={{ backgroundColor: 'transparent', color: 'var(--text-primary)' }}
              >
                <option value="sakura" style={optionStyle}>🌸 Sakura</option>
                <option value="cobalt" style={optionStyle}>💎 Cobalto</option>
                <option value="mint" style={optionStyle}>🌿 Menta</option>
                <option value="dark-cyber" style={optionStyle}>🌙 Noche</option>
                <option value="custom" style={optionStyle}>✨ Mi Marca</option>
              </select>

              <button
                type="button"
                onClick={() => setIsThemeModalOpen(true)}
                title="Personalizar colores y marca"
                className="p-1 rounded-md hover:opacity-75 cursor-pointer shrink-0"
                style={{ color: 'var(--accent)' }}
              >
                <Sparkles size={13} />
              </button>
            </div>

            {/* Menú de Escritorio */}
            <nav className="hidden md:flex gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer"
                    style={{
                      backgroundColor: isActive ? 'var(--accent)' : 'transparent',
                      color: isActive ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    <Icon size={15} /> {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Estado de Usuario / Botón de Iniciar Sesión */}
            <div className="border-l pl-2 sm:pl-3" style={{ borderColor: 'var(--border-card)' }}>
              {currentUser ? (
                <>
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsAccountSettingsOpen(true)}
                      title="Mi cuenta"
                      aria-label="Mi cuenta"
                      className="p-1.5 rounded-xl hover:opacity-75 cursor-pointer transition"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Settings size={15} />
                    </button>
                    <span
                      className="text-[11px] font-bold px-2 py-1 rounded-xl flex items-center gap-1 truncate max-w-[120px] lg:max-w-[160px]"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      title={currentUser}
                    >
                      <User size={13} /> {currentUser.split('@')[0]}
                    </span>
                    <button
                      type="button"
                      onClick={handleLogout}
                      title="Cerrar Sesión"
                      aria-label="Cerrar sesión"
                      className="p-1.5 rounded-xl text-red-500 hover:bg-red-500/10 cursor-pointer transition"
                    >
                      <LogOut size={15} />
                    </button>
                  </div>
                  <div className="relative sm:hidden">
                    <button
                      type="button"
                      onClick={() => setIsUserMenuOpen(open => !open)}
                      aria-label="Abrir menú de usuario"
                      aria-expanded={isUserMenuOpen}
                      aria-controls="mobile-user-menu"
                      title={currentUser}
                      className="flex items-center gap-1 max-w-[92px] rounded-xl px-1.5 py-1 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <User size={13} className="shrink-0" />
                      <span className="truncate">
                        {currentUser.split('@')[0]}
                      </span>
                    </button>
                    {isUserMenuOpen && (
                      <div
                        id="mobile-user-menu"
                        role="menu"
                        className="absolute right-0 top-full z-50 mt-2 w-56 max-w-[calc(100vw-1rem)] rounded-xl border p-2 shadow-xl"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-card)',
                        }}
                      >
                        <p
                          className="truncate px-2 py-2 text-xs"
                          title={currentUser}
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {currentUser}
                        </p>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            setIsAccountSettingsOpen(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          <Settings size={15} /> Mi cuenta
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-red-500"
                        >
                          <LogOut size={15} /> Cerrar sesión
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <button
                  onClick={() => setIsLoginOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm cursor-pointer transition"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <ShieldCheck size={15} /> <span className="hidden sm:inline">Iniciar Sesión</span>
                </button>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* Dock Inferior Móvil */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t backdrop-blur-lg px-1 py-1 flex justify-around items-center shadow-lg transition-colors w-full"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-card)' }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className="flex flex-col items-center justify-center py-1 px-2 rounded-xl transition cursor-pointer flex-1 min-w-0"
              style={{
                backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                color: isActive ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <Icon size={18} className={isActive ? 'scale-110 transition-transform' : ''} />
              <span className="text-[9px] font-bold mt-0.5 tracking-tight truncate w-full text-center">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Modales */}
      {isThemeModalOpen && (
        <ThemeCustomizerModal
          key={
            user
              ? `${user.id}:${profileReady}`
              : 'guest-theme'
          }
          isOpen
          onClose={() => setIsThemeModalOpen(false)}
          onApplyTheme={(t) => setTheme(t)}
          businessName={brandName}
          onSaveBusinessName={
            user
              ? async (name) => {
                  await updateProfile({ businessName: name });
                }
              : undefined
          }
          onLogoChange={(newLogo) => setBrandLogo(newLogo)}
          onBrandNameChange={setLocalBrandName}
        />
      )}

      {isAccountSettingsOpen && user && (
        <AccountSettingsModal
          key={`${user.id}:${profileReady}`}
          isOpen
          onClose={() => setIsAccountSettingsOpen(false)}
        />
      )}

      <LoginModal
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />
    </>
  );
};