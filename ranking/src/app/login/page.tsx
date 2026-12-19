'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setUser } = useAuth();

  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'login';
  const nextPath = searchParams.get('next') || '/';

  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTab(searchParams.get('tab') === 'register' ? 'register' : 'login');
  }, [searchParams]);

  useEffect(() => {
    if (user) {
      router.replace(nextPath);
    }
  }, [user, router, nextPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint = tab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha na autenticação.');
        return;
      }

      setUser(data.user);
      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Erro de conexão com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card-brutal bg-white rounded-xl overflow-hidden">
        <div className="bg-[#0D0D0D] text-white p-5 border-b-4 border-[#FFD600] text-center space-y-1">
          <h1 className="font-anton text-3xl uppercase text-[#FFD600]">
            {tab === 'login' ? 'Entrar no De Sola' : 'Criar Conta'}
          </h1>
          <p className="text-xs text-neutral-300">
            Envie vídeos e acompanhe seus cortes na comunidade
          </p>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 border-b-[3px] border-[#0D0D0D]">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`py-3 text-xs font-display uppercase ${
              tab === 'login' ? 'bg-[#FFD600] text-[#0D0D0D]' : 'bg-neutral-100 text-neutral-600'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`py-3 text-xs font-display uppercase border-l-[3px] border-[#0D0D0D] ${
              tab === 'register'
                ? 'bg-[#FFD600] text-[#0D0D0D]'
                : 'bg-neutral-100 text-neutral-600'
            }`}
          >
            Cadastrar
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="auth-username" className="block text-xs font-display uppercase mb-1">
              Usuário
            </label>
            <input
              id="auth-username"
              type="text"
              required
              minLength={3}
              maxLength={24}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ex: desoler_raiz"
              className="w-full border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-display uppercase mb-1">
              Senha
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
            />
          </div>

          {error && (
            <div className="bg-red-50 border-2 border-red-600 text-red-700 text-xs font-bold p-3 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-brutal w-full bg-[#0D0D0D] text-[#FFD600] py-3 rounded-lg font-display text-sm uppercase inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {tab === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {loading
              ? 'Processando...'
              : tab === 'login'
              ? 'Entrar'
              : 'Criar Conta'}
          </button>

          <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D]/20 rounded-lg p-3 text-[11px] text-neutral-600 space-y-1">
            <p className="font-bold text-[#0D0D0D]">Contas de demonstração:</p>
            <p>Admin: <code className="bg-neutral-200 px-1 rounded">admin</code> / <code className="bg-neutral-200 px-1 rounded">desola123</code></p>
            <p>Usuário: <code className="bg-neutral-200 px-1 rounded">desoler_raiz</code> / <code className="bg-neutral-200 px-1 rounded">123456</code></p>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-4 py-12 text-center font-display uppercase">
          Carregando...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
