'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Flame, LayoutGrid, LogOut, Menu, Rows3, Scissors, ShieldAlert, Trophy, Upload, User, X } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { useCardView } from './CardViewProvider';
import { useUploadModal } from './UploadModalProvider';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { isCompactDefault, setCardViewMode } = useCardView();
  const { isOpen: isUploadOpen, openUploadModal } = useUploadModal();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.refresh();
  };

  const navLinks = [
    { href: '/', label: 'Vídeos', icon: Flame },
    { href: '/ranking', label: 'Ranking', icon: Trophy },
  ];

  if (user?.role === 'ADMIN') {
    navLinks.push({ href: '/admin', label: 'Admin', icon: ShieldAlert });
  }

  return (
    <header className="sticky top-0 z-40 bg-[#0D0D0D] text-white border-b-4 border-[#FFD600]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          {/* Brand */}
          <Link
            href="/"
            className="flex items-center gap-3 group"
            onClick={() => setMobileOpen(false)}
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden border-2 border-[#FFD600] bg-[#FFD600] shrink-0 group-hover:scale-105 transition-transform">
              <img
                src="/images/logo.jpg"
                alt="Logo De Sola"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="leading-none">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-lg sm:text-xl tracking-tight text-white uppercase">
                  CORTES
                </span>
                <span className="bg-[#FFD600] text-[#0D0D0D] font-display text-xs sm:text-sm px-1.5 py-0.5 uppercase -rotate-2 inline-block">
                  DE SOLA
                </span>
              </div>
              <p className="text-[10px] sm:text-xs text-neutral-400 flex items-center gap-1 mt-0.5">
                <Scissors className="w-3 h-3 text-[#FFD600]" />
                Melhores Clipes &amp; Momentos
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-2">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold uppercase tracking-wide rounded-md border-2 transition-all ${
                    active
                      ? 'bg-[#FFD600] text-[#0D0D0D] border-[#FFD600] shadow-[3px_3px_0px_#FFFFFF]'
                      : 'bg-transparent text-white border-transparent hover:border-[#FFD600] hover:text-[#FFD600]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={openUploadModal}
              className={`flex items-center gap-2 px-3.5 py-2 text-sm font-bold uppercase tracking-wide rounded-md border-2 transition-all ${
                isUploadOpen
                  ? 'bg-[#FFD600] text-[#0D0D0D] border-[#FFD600] shadow-[3px_3px_0px_#FFFFFF]'
                  : 'bg-transparent text-white border-transparent hover:border-[#FFD600] hover:text-[#FFD600]'
              }`}
            >
              <Upload className="w-4 h-4" />
              Enviar Vídeo
            </button>
          </nav>

          {/* Card View Mode + Auth Desktop */}
          <div className="hidden md:flex items-center gap-3">
            <div
              role="group"
              aria-label="Exibição dos cards"
              className="inline-flex items-center bg-neutral-900 border-2 border-[#FFD600]/70 rounded-md p-0.5"
            >
              <button
                type="button"
                onClick={() => setCardViewMode('expanded')}
                aria-pressed={!isCompactDefault}
                title="Exibir cards maximizados (completos)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] uppercase transition-colors ${
                  !isCompactDefault
                    ? 'bg-[#FFD600] text-[#0D0D0D] font-display'
                    : 'text-neutral-300 hover:text-[#FFD600] font-bold'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Max</span>
              </button>
              <button
                type="button"
                onClick={() => setCardViewMode('compact')}
                aria-pressed={isCompactDefault}
                title="Exibir cards minimizados (compactos)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] uppercase transition-colors ${
                  isCompactDefault
                    ? 'bg-[#FFD600] text-[#0D0D0D] font-display'
                    : 'text-neutral-300 hover:text-[#FFD600] font-bold'
                }`}
              >
                <Rows3 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Min</span>
              </button>
            </div>

            {loading ? (
              <div className="h-9 w-28 bg-neutral-800 animate-pulse rounded-md" />
            ) : user ? (
              <div className="flex items-center gap-2.5">
                <Link
                  href={`/usuario/${encodeURIComponent(user.username)}`}
                  title={`Ver perfil de @${user.username}`}
                  className="flex items-center gap-2 bg-neutral-900 hover:bg-neutral-800 border-2 border-[#FFD600] px-3 py-1.5 rounded-md transition-colors"
                >
                  <User className="w-4 h-4 text-[#FFD600]" />
                  <span className="text-sm font-bold text-white hover:underline">@{user.username}</span>
                  {user.role === 'ADMIN' && (
                    <span className="bg-[#FFD600] text-[#0D0D0D] text-[10px] font-display px-1.5 py-0.5 rounded uppercase">
                      ADMIN
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase bg-neutral-800 hover:bg-red-600 text-white border-2 border-neutral-700 hover:border-red-500 rounded-md transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="px-3.5 py-1.5 text-sm font-bold uppercase text-white border-2 border-white hover:border-[#FFD600] hover:text-[#FFD600] rounded-md transition-colors"
                >
                  Entrar
                </Link>
                <Link
                  href="/login?tab=register"
                  className="px-3.5 py-1.5 text-sm font-display uppercase bg-[#FFD600] text-[#0D0D0D] border-2 border-[#FFD600] hover:bg-yellow-300 rounded-md transition-colors"
                >
                  Cadastrar
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-md border-2 border-[#FFD600] text-[#FFD600]"
            aria-label="Abrir menu"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="md:hidden pb-4 pt-2 border-t border-neutral-800 space-y-2">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md font-bold uppercase text-sm ${
                    active ? 'bg-[#FFD600] text-[#0D0D0D]' : 'text-white hover:bg-neutral-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openUploadModal();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md font-bold uppercase text-sm text-left ${
                isUploadOpen ? 'bg-[#FFD600] text-[#0D0D0D]' : 'text-white hover:bg-neutral-900'
              }`}
            >
              <Upload className="w-4 h-4" />
              Enviar Vídeo
            </button>

            <div className="pt-2 border-t border-neutral-800 flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold uppercase text-neutral-400">Cards:</span>
              <div
                role="group"
                aria-label="Exibição dos cards"
                className="inline-flex items-center bg-neutral-900 border-2 border-[#FFD600]/70 rounded-md p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setCardViewMode('expanded')}
                  aria-pressed={!isCompactDefault}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs uppercase transition-colors ${
                    !isCompactDefault
                      ? 'bg-[#FFD600] text-[#0D0D0D] font-display'
                      : 'text-neutral-300 hover:text-[#FFD600] font-bold'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Maximizado
                </button>
                <button
                  type="button"
                  onClick={() => setCardViewMode('compact')}
                  aria-pressed={isCompactDefault}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs uppercase transition-colors ${
                    isCompactDefault
                      ? 'bg-[#FFD600] text-[#0D0D0D] font-display'
                      : 'text-neutral-300 hover:text-[#FFD600] font-bold'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                  Minimizado
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-neutral-800">
              {user ? (
                <div className="flex items-center justify-between px-3 py-2">
                  <Link
                    href={`/usuario/${encodeURIComponent(user.username)}`}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 hover:underline"
                  >
                    <User className="w-4 h-4 text-[#FFD600]" />
                    <span className="font-bold text-sm">@{user.username}</span>
                    {user.role === 'ADMIN' && (
                      <span className="bg-[#FFD600] text-[#0D0D0D] text-[10px] font-display px-1.5 py-0.5 rounded">
                        ADMIN
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-1.5 text-xs font-bold uppercase bg-red-600 text-white rounded"
                  >
                    Sair
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 px-1">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="text-center py-2 text-sm font-bold uppercase border-2 border-white rounded-md"
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/login?tab=register"
                    onClick={() => setMobileOpen(false)}
                    className="text-center py-2 text-sm font-display uppercase bg-[#FFD600] text-[#0D0D0D] rounded-md"
                  >
                    Cadastrar
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
