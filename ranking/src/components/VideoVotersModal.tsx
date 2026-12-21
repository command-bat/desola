'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, User, Users, X } from 'lucide-react';
import { VoteType } from '@/lib/constants';

interface VoterItem {
  id: number;
  isGuest: boolean;
  username: string | null;
  voteType: VoteType;
  points: number;
  createdAt: string;
  ipAddress?: string;
}

interface VotersSummary {
  total: number;
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  authenticatedCount: number;
  guestCount: number;
}

interface VideoVotersModalProps {
  video: { id: number; title: string } | null;
  onClose: () => void;
}

export function VideoVotersModal({ video, onClose }: VideoVotersModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [votes, setVotes] = useState<VoterItem[]>([]);
  const [summary, setSummary] = useState<VotersSummary | null>(null);
  const [filter, setFilter] = useState<'ALL' | VoteType>('ALL');

  useEffect(() => {
    if (!video) return;
    let active = true;
    setLoading(true);
    setError(null);
    setFilter('ALL');

    const loadVoters = async (silent: boolean) => {
      if (silent && typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      try {
        const res = await fetch(`/api/videos/${video.id}/votes`, { cache: 'no-store' });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          if (!silent) {
            setError(data.error || 'Erro ao carregar votantes.');
            setVotes([]);
            setSummary(null);
          }
          return;
        }
        setVotes(data.votes || []);
        setSummary(data.summary || null);
      } catch {
        if (active && !silent) setError('Erro de conexão ao buscar votantes.');
      } finally {
        if (active && !silent) setLoading(false);
      }
    };

    loadVoters(false);
    const timer = window.setInterval(() => loadVoters(true), 5000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [video]);

  if (!video) return null;

  const filteredVotes =
    filter === 'ALL' ? votes : votes.filter((v) => v.voteType === filter);

  const badgeClass = (type: VoteType) => {
    if (type === 'BOM') return 'bg-green-600 text-white';
    if (type === 'MEDIO') return 'bg-amber-400 text-[#0D0D0D]';
    return 'bg-red-600 text-white';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="card-brutal bg-white w-full max-w-2xl rounded-xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0D0D0D] text-white px-5 py-3.5 flex items-center justify-between border-b-4 border-[#FFD600] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-5 h-5 text-[#FFD600] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm uppercase">Quem Votou no Clipe</h3>
              <p className="text-xs text-neutral-300 truncate">{video.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-neutral-800 text-white"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {loading ? (
            <div className="py-10 text-center flex items-center justify-center gap-2 font-display text-xs uppercase">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando votos...
            </div>
          ) : error ? (
            <div className="bg-red-50 border-2 border-red-600 text-red-700 text-sm font-bold p-3 rounded-lg">
              {error}
            </div>
          ) : (
            <>
              {summary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl">{summary.score > 0 ? `+${summary.score}` : summary.score} pts</div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Pontos Gerais</div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl">{summary.total}</div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Total de Votos</div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl">{summary.authenticatedCount}</div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Logados</div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl">{summary.guestCount}</div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Visitantes</div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilter('ALL')}
                  className={`px-3 py-1 rounded text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                    filter === 'ALL' ? 'bg-[#0D0D0D] text-[#FFD600]' : 'bg-white text-[#0D0D0D]'
                  }`}
                >
                  Todos ({votes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('BOM')}
                  className={`px-3 py-1 rounded text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                    filter === 'BOM' ? 'bg-green-600 text-white' : 'bg-white text-green-800'
                  }`}
                >
                  Bom ({summary?.bomCount ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('MEDIO')}
                  className={`px-3 py-1 rounded text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                    filter === 'MEDIO' ? 'bg-amber-400 text-[#0D0D0D]' : 'bg-white text-amber-800'
                  }`}
                >
                  Médio ({summary?.medioCount ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('RUIM')}
                  className={`px-3 py-1 rounded text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                    filter === 'RUIM' ? 'bg-red-600 text-white' : 'bg-white text-red-800'
                  }`}
                >
                  Ruim ({summary?.ruimCount ?? 0})
                </button>
              </div>

              {filteredVotes.length === 0 ? (
                <div className="border-2 border-dashed border-[#0D0D0D]/30 rounded-lg p-8 text-center text-sm text-neutral-500">
                  Nenhum voto registrado neste filtro ainda.
                </div>
              ) : (
                <div className="border-2 border-[#0D0D0D] rounded-lg divide-y divide-neutral-200 overflow-hidden">
                  {filteredVotes.map((vt) => (
                    <div
                      key={vt.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-[#FFFDF2]"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <User className="w-4 h-4 text-neutral-600 shrink-0" />
                        {vt.isGuest ? (
                          <>
                            <span className="font-bold text-sm text-neutral-700">Visitante</span>
                            <span className="text-[10px] font-bold uppercase bg-neutral-200 text-neutral-700 px-1.5 py-0.5 rounded">
                              Deslogado
                            </span>
                          </>
                        ) : (
                          <>
                            {vt.username ? (
                              <Link
                                href={`/usuario/${encodeURIComponent(vt.username)}`}
                                onClick={onClose}
                                className="font-bold text-sm text-[#0D0D0D] hover:underline decoration-2 underline-offset-2"
                              >
                                @{vt.username}
                              </Link>
                            ) : (
                              <span className="font-bold text-sm text-[#0D0D0D]">@usuario</span>
                            )}
                            <span className="text-[10px] font-bold uppercase bg-[#FFD600] text-[#0D0D0D] border border-[#0D0D0D] px-1.5 py-0.5 rounded">
                              Logado
                            </span>
                          </>
                        )}
                        {vt.ipAddress && (
                          <code className="text-[11px] bg-neutral-100 border border-neutral-300 px-1.5 py-0.5 rounded">
                            {vt.ipAddress}
                          </code>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-[11px] text-neutral-500">
                          {new Date(vt.createdAt).toLocaleString('pt-BR')}
                        </span>
                        <span
                          className={`text-xs font-display uppercase px-2.5 py-0.5 rounded border-2 border-[#0D0D0D] ${badgeClass(
                            vt.voteType
                          )}`}
                        >
                          {vt.voteType === 'MEDIO' ? 'MÉDIO' : vt.voteType} (
                          {vt.points > 0 ? `+${vt.points}` : vt.points})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
