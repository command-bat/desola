'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, ChevronLeft, ChevronRight, Crown, Play, RefreshCw, Trophy, User } from 'lucide-react';
import { DESOLA_MEMBERS } from '@/lib/constants';
import { getDeviceHash } from '@/lib/device';
import {
  buildRankingCacheKey,
  getCachedMemberStats,
  getCachedRanking,
  patchScoresBatchInCache,
  patchVideoVoteInCache,
  setCachedMemberStats,
  setCachedRanking,
} from '@/lib/client-cache';
import { useRealtimeVotes } from '@/hooks/useRealtimeVotes';
import { VideoItem, VoteUpdate } from '@/types/video';
import { MemberBadge } from '@/components/MemberBadge';
import { VideoModal } from '@/components/VideoModal';

interface MemberStat {
  member: string;
  videoCount: number;
  totalScore: number;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

const RANKING_PAGE_SIZE = 12;

function getPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function RankingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialMember = searchParams.get('member') || 'all';
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const initialPage = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const [memberFilter, setMemberFilter] = useState<string>(initialMember);
  const [page, setPage] = useState<number>(initialPage);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: initialPage,
    limit: RANKING_PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [memberStats, setMemberStats] = useState<MemberStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);

  const loadRanking = useCallback(
    async (forceRefresh = false) => {
      const cacheKey = buildRankingCacheKey(memberFilter, page);
      const cachedRank = !forceRefresh ? getCachedRanking(cacheKey) : null;
      const cachedStats = !forceRefresh ? getCachedMemberStats() : null;

      if (cachedRank && cachedStats) {
        setVideos(cachedRank.videos);
        setPagination(cachedRank.pagination);
        setMemberStats(cachedStats);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', String(RANKING_PAGE_SIZE));
        if (memberFilter !== 'all') params.set('member', memberFilter);
        if (cachedStats && !forceRefresh) params.set('includeMemberStats', '0');

        const deviceHash = await getDeviceHash();
        const res = await fetch(`/api/ranking?${params.toString()}`, {
          cache: 'no-store',
          headers: deviceHash ? { 'x-desola-device': deviceHash } : undefined,
        });
        if (res.ok) {
          const data = await res.json();
          const nextVideos = data.videos || [];
          const nextPagination = data.pagination || pagination;
          setVideos(nextVideos);
          if (data.pagination) setPagination(data.pagination);
          setCachedRanking(cacheKey, {
            videos: nextVideos,
            pagination: nextPagination,
          });

          if (data.memberStats) {
            setMemberStats(data.memberStats);
            setCachedMemberStats(data.memberStats);
          } else if (cachedStats) {
            setMemberStats(cachedStats);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memberFilter, page]
  );

  useEffect(() => {
    loadRanking();
  }, [loadRanking]);

  const syncUrl = useCallback(
    (nextMember: string, nextPage: number) => {
      const params = new URLSearchParams();
      if (nextMember !== 'all') params.set('member', nextMember);
      if (nextPage > 1) params.set('page', String(nextPage));
      const qs = params.toString();
      router.replace(qs ? `/ranking?${qs}` : '/ranking', { scroll: true });
    },
    [router]
  );

  const handleMemberChange = (nextMember: string) => {
    setMemberFilter(nextMember);
    setPage(1);
    syncUrl(nextMember, 1);
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > pagination.totalPages || nextPage === page) return;
    setPage(nextPage);
    syncUrl(memberFilter, nextPage);
  };

  const handleVoteSuccess = (videoId: number, update: VoteUpdate) => {
    const applyUpdate = (list: VideoItem[]) => {
      const mapped = list.map((v) =>
        v.id === videoId
          ? {
              ...v,
              score: update.score,
              bomCount: update.bomCount,
              medioCount: update.medioCount,
              ruimCount: update.ruimCount,
              totalVotes: update.totalVotes,
              userVote: update.userVote,
            }
          : v
      );
      if (page === 1) {
        return [...mapped]
          .sort((a, b) => b.score - a.score || b.bomCount - a.bomCount)
          .map((v, idx) => ({ ...v, rank: idx + 1 }));
      }
      return mapped;
    };

    setVideos(applyUpdate);
    setSelectedVideo((prev) =>
      prev && prev.id === videoId
        ? {
            ...prev,
            score: update.score,
            bomCount: update.bomCount,
            medioCount: update.medioCount,
            ruimCount: update.ruimCount,
            totalVotes: update.totalVotes,
            userVote: update.userVote,
          }
        : prev
    );
    patchVideoVoteInCache(videoId, update);
  };

  const videoIdsKey = videos.map((v) => v.id).join(',');

  useRealtimeVotes({
    videoIdsKey,
    includeMemberStats: true,
    onSync: (payload) => {
      const deletedSet = new Set(payload.deletedIds);
      setVideos((prev) => {
        const updated = prev
          .filter((v) => !deletedSet.has(v.id))
          .map((v) => {
            const snap = payload.scores[v.id];
            return snap ? { ...v, ...snap } : v;
          });
        if (page === 1) {
          return [...updated]
            .sort((a, b) => b.score - a.score || b.bomCount - a.bomCount)
            .map((v, idx) => ({ ...v, rank: idx + 1 }));
        }
        return updated;
      });
      setSelectedVideo((prev) => {
        if (!prev) return null;
        if (deletedSet.has(prev.id)) return null;
        const snap = payload.scores[prev.id];
        return snap ? { ...prev, ...snap } : prev;
      });
      if (payload.memberStats) {
        setMemberStats(payload.memberStats);
        setCachedMemberStats(payload.memberStats);
      }
      patchScoresBatchInCache(payload.scores, payload.deletedIds);
    },
    onBroadcastVote: (videoId, update) => {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? {
                ...v,
                score: update.score,
                bomCount: update.bomCount,
                medioCount: update.medioCount,
                ruimCount: update.ruimCount,
                totalVotes: update.totalVotes,
                userVote: update.userVote,
              }
            : v
        )
      );
    },
  });

  const isFirstPage = page === 1;
  const top3 = isFirstPage ? videos.slice(0, 3) : [];
  const listVideos = isFirstPage ? videos.slice(3) : videos;

  const podiumColors = [
    {
      badge: 'bg-[#FFD600] text-[#0D0D0D]',
      border: 'ring-4 ring-[#FFD600]',
      label: '1º LUGAR',
    },
    {
      badge: 'bg-neutral-300 text-[#0D0D0D]',
      border: '',
      label: '2º LUGAR',
    },
    {
      badge: 'bg-amber-700 text-white',
      border: '',
      label: '3º LUGAR',
    },
  ];

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="card-brutal bg-halftone-yellow rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 bg-[#0D0D0D] text-[#FFD600] px-2.5 py-0.5 rounded font-display text-xs uppercase">
            <Trophy className="w-3.5 h-3.5" /> Hall da Fama da Comunidade
          </div>
          <h1 className="font-anton text-3xl sm:text-4xl uppercase text-[#0D0D0D]">
            Ranking dos Melhores Clipes &amp; Momentos
          </h1>
          <p className="text-sm font-medium text-[#0D0D0D]/80">
            Pontuação em tempo real: usuários logados (+2 / +1 / -2) e visitantes (+1 / 0 / -1).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleMemberChange('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
              memberFilter === 'all' ? 'bg-[#0D0D0D] text-[#FFD600]' : 'bg-white text-[#0D0D0D]'
            }`}
          >
            Geral
          </button>
          {DESOLA_MEMBERS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => handleMemberChange(m)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                memberFilter === m ? 'bg-[#0D0D0D] text-[#FFD600]' : 'bg-white text-[#0D0D0D]'
              }`}
            >
              {m}
            </button>
          ))}
          <button
            type="button"
            onClick={() => loadRanking(true)}
            disabled={loading}
            title="Atualizar ranking do banco"
            className="btn-brutal bg-white p-1.5 rounded-md text-[#0D0D0D] disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card-brutal bg-white rounded-xl p-10 text-center font-display uppercase">
          Carregando ranking...
        </div>
      ) : videos.length === 0 ? (
        <div className="card-brutal bg-white rounded-xl p-10 text-center">
          <p className="font-display text-lg uppercase">Nenhum clipe neste filtro ainda.</p>
        </div>
      ) : (
        <>
          {/* Pódio Top 3 (Página 1) */}
          {top3.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {top3.map((video, idx) => {
                const style = podiumColors[idx] || podiumColors[2];
                return (
                  <div
                    key={video.id}
                    className={`card-brutal bg-white rounded-xl overflow-hidden flex flex-col justify-between ${style.border}`}
                  >
                    <div>
                      <div className="bg-[#0D0D0D] text-white px-4 py-2.5 flex items-center justify-between border-b-[3px] border-[#0D0D0D]">
                        <span
                          className={`px-2.5 py-0.5 rounded font-anton text-sm border border-[#0D0D0D] ${style.badge}`}
                        >
                          {idx === 0 && <Crown className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}
                          {style.label}
                        </span>
                        <span className="font-anton text-xl text-[#FFD600]">
                          {video.score > 0 ? `+${video.score}` : video.score} pts
                        </span>
                      </div>

                      <div className="aspect-video bg-black relative">
                        <video
                          src={video.videoUrl}
                          poster={video.thumbnailUrl || undefined}
                          controls
                          preload="metadata"
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <div className="p-4 space-y-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {video.members.map((m) => (
                            <MemberBadge key={m} member={m} size="sm" />
                          ))}
                        </div>
                        <h2 className="font-display text-base leading-snug">{video.title}</h2>
                        <div className="text-xs font-bold text-neutral-600 flex items-center gap-1">
                          <User className="w-3.5 h-3.5" />
                          Enviado por @{video.uploader.username}
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 space-y-2">
                      <div className="grid grid-cols-3 text-center text-[11px] font-bold bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg py-1.5">
                        <span className="text-green-700">Bom: {video.bomCount}</span>
                        <span className="text-amber-700">Médio: {video.medioCount}</span>
                        <span className="text-red-700">Ruim: {video.ruimCount}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(video)}
                        className="btn-brutal w-full bg-[#FFD600] text-[#0D0D0D] py-2 rounded-lg text-xs font-display uppercase inline-flex items-center justify-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Assistir &amp; Votar
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Lista / Classificação Geral */}
          {listVideos.length > 0 && (
            <section className="card-brutal bg-white rounded-xl overflow-hidden">
              <div className="bg-[#0D0D0D] text-white px-5 py-3 border-b-[3px] border-[#0D0D0D] flex items-center justify-between">
                <h2 className="font-display text-sm uppercase">
                  Classificação Geral
                </h2>
                <span className="text-xs text-neutral-300">
                  Mostrando {startItem}–{endItem} de {pagination.total} clipes
                </span>
              </div>
              <div className="divide-y-2 divide-[#0D0D0D]/15">
                {listVideos.map((video) => (
                  <div
                    key={video.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFFDF2] transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div className="font-anton text-2xl w-12 text-center text-[#0D0D0D] shrink-0">
                        #{video.rank}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap gap-1">
                          {video.members.map((m) => (
                            <MemberBadge key={m} member={m} size="sm" />
                          ))}
                        </div>
                        <h3 className="font-display text-sm sm:text-base truncate">
                          {video.title}
                        </h3>
                        <p className="text-xs text-neutral-600 font-medium">
                          Enviado por <strong>@{video.uploader.username}</strong> &bull; Bom:{' '}
                          {video.bomCount} | Médio: {video.medioCount} | Ruim: {video.ruimCount}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-anton text-lg px-3 py-1 rounded border-2 border-[#0D0D0D] ${
                          video.score >= 0
                            ? 'bg-[#FFD600] text-[#0D0D0D]'
                            : 'bg-red-600 text-white'
                        }`}
                      >
                        {video.score > 0 ? `+${video.score}` : video.score} pts
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(video)}
                        className="btn-brutal bg-white px-3 py-1.5 rounded-lg text-xs font-display uppercase inline-flex items-center gap-1"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Ver
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Paginação */}
          {pagination.totalPages > 1 && (
            <nav
              aria-label="Paginação do ranking"
              className="flex flex-col sm:flex-row items-center justify-between gap-3 card-brutal bg-white rounded-xl p-4"
            >
              <span className="text-xs font-bold uppercase text-neutral-600">
                Página {pagination.page} de {pagination.totalPages} ({pagination.total} clipes)
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => handlePageChange(pagination.page - 1)}
                  className="btn-brutal bg-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Anterior
                </button>

                {getPageNumbers(pagination.page, pagination.totalPages).map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`el-${idx}`} className="px-2 text-xs font-bold text-neutral-500">
                      ...
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handlePageChange(item)}
                      className={`px-3 py-1.5 rounded-md text-xs font-display border-2 border-[#0D0D0D] ${
                        item === pagination.page
                          ? 'bg-[#FFD600] text-[#0D0D0D] shadow-[2px_2px_0px_#0D0D0D]'
                          : 'bg-white text-[#0D0D0D] hover:bg-neutral-100'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={!pagination.hasNextPage}
                  onClick={() => handlePageChange(pagination.page + 1)}
                  className="btn-brutal bg-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Próxima
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </nav>
          )}
        </>
      )}

      {/* Placar dos Integrantes */}
      <section className="card-brutal bg-white rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-[#0D0D0D]" />
          <h2 className="font-display text-base uppercase">Placar por Integrante do De Sola</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {memberStats.map((item) => (
            <button
              key={item.member}
              type="button"
              onClick={() => handleMemberChange(item.member)}
              className="btn-brutal bg-[#FFFDF2] hover:bg-[#FFD600] rounded-lg p-3 text-left transition-colors"
            >
              <div className="font-display text-sm uppercase">{item.member}</div>
              <div className="font-anton text-2xl mt-1">
                {item.totalScore > 0 ? `+${item.totalScore}` : item.totalScore} pts
              </div>
              <div className="text-[11px] font-bold text-neutral-600">
                {item.videoCount} {item.videoCount === 1 ? 'clipe' : 'clipes'}
              </div>
            </button>
          ))}
        </div>
      </section>

      <VideoModal
        video={selectedVideo}
        onClose={() => setSelectedVideo(null)}
        onVoteSuccess={handleVoteSuccess}
      />
    </div>
  );
}

export default function RankingPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-12 text-center font-display uppercase">
          Carregando ranking...
        </div>
      }
    >
      <RankingContent />
    </Suspense>
  );
}
