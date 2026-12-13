import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  Kanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { NavSection, useApp } from '../context/AppContext';
import { AstroformLogo } from './AstroformLogo';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agent', label: 'AI Agent', icon: Bot },
  { id: 'prospeccion', label: 'Prospección', icon: Compass },
  { id: 'crm', label: 'CRM comercial', icon: Kanban },
  { id: 'conversaciones', label: 'Conversaciones', icon: MessageSquare },
  { id: 'conocimiento', label: 'Base de conocimiento', icon: BookOpen },
  { id: 'campanas', label: 'Campañas', icon: Megaphone },
  { id: 'analitica', label: 'Analítica', icon: BarChart3 },
  { id: 'configuracion', label: 'Configuración', icon: Settings },
];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activeSection,
    setActiveSection,
    darkMode,
    toggleDarkMode,
    firebaseUser,
    storageMode,
    signInWithGoogle,
    signOutUser,
    integrations,
    demoMode,
    enableDemoMode,
    disableDemoMode,
    gmpQuotaExceeded,
    toast,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const activeIntegrationsCount = integrations.filter((i) => i.status === 'configurado').length;
  const currentSectionTitle = NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  const handleSelectNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0B0F0E] text-[#101514] dark:text-[#F1F6F4]">
      {/* Google Maps Platform Quota Notice (Case A) */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50">
          <span>
            Se alcanzó la cuota de Google Maps Platform. Si administrás la app, visitá{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              el sitio para desarrolladores de Maps
            </a>{' '}
            para actualizar tu cuenta.
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden md:flex flex-col border-r border-[#E3EBE8] dark:border-[#1F2B28] bg-[#F8FBFA] dark:bg-[#101615] transition-all duration-200 shrink-0 ${
            collapsed ? 'w-[72px]' : 'w-[248px]'
          }`}
        >
          <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3EBE8] dark:border-[#1F2B28]">
            <AstroformLogo collapsed={collapsed} />
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
              className="p-1.5 rounded-md text-[#52605D] dark:text-[#93A39F] hover:bg-[#E5FAF2] dark:hover:bg-[#182923] transition-colors"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto" aria-label="Navegación principal">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#E5FAF2] dark:bg-[#132821] text-[#101514] dark:text-[#B5F5D8]'
                      : 'text-[#52605D] dark:text-[#93A39F] hover:bg-white dark:hover:bg-[#151D1B] hover:text-[#101514] dark:hover:text-[#F1F6F4]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Integrations & Storage summary */}
          <div className="p-3 border-t border-[#E3EBE8] dark:border-[#1F2B28]">
            <button
              type="button"
              onClick={() => handleSelectNav('configuracion')}
              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white dark:hover:bg-[#151D1B] transition-colors"
            >
              {!collapsed ? (
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-[#101514] dark:text-[#F1F6F4]">
                    Integraciones · {activeIntegrationsCount}/{integrations.length || 9} activas
                  </div>
                  <div className="text-xs text-[#52605D] dark:text-[#93A39F]">
                    {storageMode === 'firestore' ? 'Firestore sincronizado' : 'Almacenamiento local'}
                  </div>
                </div>
              ) : (
                <div className="text-center font-mono text-xs text-[#52605D] dark:text-[#93A39F]">
                  {activeIntegrationsCount}/{integrations.length || 9}
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Sidebar Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative w-64 max-w-[80vw] bg-[#F8FBFA] dark:bg-[#101615] border-r border-[#E3EBE8] dark:border-[#1F2B28] flex flex-col z-10">
              <div className="h-14 px-4 flex items-center justify-between border-b border-[#E3EBE8] dark:border-[#1F2B28]">
                <AstroformLogo />
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Cerrar menú"
                  className="p-1.5 rounded-md text-[#52605D] dark:text-[#93A39F]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive
                          ? 'bg-[#E5FAF2] dark:bg-[#132821] text-[#101514] dark:text-[#B5F5D8]'
                          : 'text-[#52605D] dark:text-[#93A39F]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="h-14 px-4 md:px-6 border-b border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#0B0F0E] flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menú"
                className="md:hidden p-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28]"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="text-[#52605D] dark:text-[#93A39F] hidden sm:inline whitespace-nowrap">
                  Sales Agent
                </span>
                <span className="text-[#52605D] dark:text-[#93A39F] hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <h1 className="font-display font-semibold text-[#101514] dark:text-[#F1F6F4] truncate">
                  {currentSectionTitle}
                </h1>
                {demoMode && (
                  <span className="text-xs text-amber-700 dark:text-amber-300 font-medium whitespace-nowrap">
                    · Modo demostración activo
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectNav('prospeccion')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Nueva búsqueda</span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                className="p-2 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] text-[#52605D] dark:text-[#93A39F] hover:text-[#101514] dark:hover:text-[#F1F6F4] transition-colors"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* User Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((o) => !o)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#E3EBE8] dark:border-[#1F2B28] text-xs sm:text-sm hover:bg-[#F8FBFA] dark:hover:bg-[#121817] transition-colors whitespace-nowrap"
                >
                  <UserIcon className="w-4 h-4 text-[#52605D] dark:text-[#93A39F]" />
                  <span className="hidden sm:inline max-w-[130px] truncate">
                    {firebaseUser ? firebaseUser.displayName || firebaseUser.email : 'Modo local'}
                  </span>
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[#E3EBE8] dark:border-[#1F2B28] bg-white dark:bg-[#121817] shadow-lg p-3 z-40 space-y-3">
                    <div className="pb-2 border-b border-[#E3EBE8] dark:border-[#1F2B28]">
                      <div className="text-xs font-medium text-[#101514] dark:text-[#F1F6F4] truncate">
                        {firebaseUser ? firebaseUser.email : 'Sin sesión de Google'}
                      </div>
                      <div className="text-xs text-[#52605D] dark:text-[#93A39F] mt-0.5">
                        {firebaseUser
                          ? 'Datos sincronizados con Firebase Firestore'
                          : 'Guardado localmente en este navegador'}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          demoMode ? disableDemoMode() : enableDemoMode();
                          setUserMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium border border-[#E3EBE8] dark:border-[#1F2B28] hover:bg-[#F8FBFA] dark:hover:bg-[#18211F] transition-colors"
                      >
                        {demoMode ? 'Ocultar datos de demostración' : 'Cargar modo demostración (ficticio)'}
                      </button>

                      {firebaseUser ? (
                        <button
                          type="button"
                          onClick={() => {
                            signOutUser();
                            setUserMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Cerrar sesión</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            signInWithGoogle();
                            setUserMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-[#B5F5D8] text-[#101514] hover:opacity-90 transition-opacity"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>Iniciar sesión con Google (Firestore)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main Workspace Viewport */}
          <main className="flex-1 overflow-y-auto p-4 md:p-6">
            <div className="max-w-[1360px] mx-auto">{children}</div>
          </main>
        </div>
      </div>

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-xl border text-sm shadow-md ${
            toast.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/90 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
              : toast.type === 'ok'
                ? 'bg-[#E5FAF2] dark:bg-[#132821] border-[#B5F5D8] dark:border-[#2A5344] text-[#101514] dark:text-[#F1F6F4]'
                : 'bg-white dark:bg-[#121817] border-[#E3EBE8] dark:border-[#1F2B28] text-[#101514] dark:text-[#F1F6F4]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
