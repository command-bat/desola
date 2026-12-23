'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Award,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Film,
  Flame,
  RefreshCw,
  Trophy,
  Upload,
} from 'lucide-react';
import { DESOLA_MEMBERS, DesolaMember } from '@/lib/constants';
import { getDeviceHash } from '@/lib/device';
import {
  buildRankingCacheKey,
  getCachedMemberStats,
  getCachedRanking,
  invalidateVideosCache,
  patchScoresBatchInCache,
  patchVideoVoteInCache,
  setCachedMemberStats,
  setCachedRanking,
} from '@/lib/client-cache';
import { useRealtimeVotes } from '@/hooks/useRealtimeVotes';
import { VideoItem, VoteUpdate } from '@/types/video';
import { useCardView } from '@/components/CardViewProvider';
import { useUploadModal } from '@/components/UploadModalProvider';
import { AdminEditModal, EditableVideo } from '@/components/AdminEditModal';
import { VideoCard, VideoCardRankBadge } from '@/components/VideoCard';
import { VideoModal } from '@/components/VideoModal';
import { VideoVotersModal } from '@/components/VideoVotersModal';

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
  const { openUploadModal } = useUploadModal();
  const {
    isCompactDefault: compactCards,
    syncVersion: compactVersion,
    toggleCardViewMode: handleToggleCompactCards,
  } = useCardView();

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
  const [editingVideo, setEditingVideo] = useState<EditableVideo | null>(null);
  const [votersVideo, setVotersVideo] = useState<{ id: number; title: string } | null>(null);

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

  useEffect(() => {
    const onUploaded = () => {
      loadRanking(true);
    };
    window.addEventListener('desola:video-uploaded', onUploaded);
    return () => window.removeEventListener('desola:video-uploaded', onUploaded);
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

  const handleVideoEdited = (updated: {
    id: number;
    title: string;
    description: string | null;
    members: DesolaMember[];
  }) => {
    setVideos((prev) =>
      prev.map((v) =>
        v.id === updated.id
          ? {
              ...v,
              title: updated.title,
              description: updated.description,
              members: updated.members,
            }
          : v
      )
    );
    setSelectedVideo((prev) =>
      prev && prev.id === updated.id
        ? {
            ...prev,
            title: updated.title,
            description: updated.description,
            members: updated.members,
          }
        : prev
    );
    invalidateVideosCache();
  };

  const handleDeleteVideo = async (video: VideoItem) => {
    if (!window.confirm(`Excluir o clipe "${video.title}"?`)) return;
    const res = await fetch(`/api/videos/${video.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      window.alert(data.error || 'Não foi possível excluir o clipe.');
      return;
    }
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
    setSelectedVideo((prev) => (prev?.id === video.id ? null : prev));
    invalidateVideosCache();
    loadRanking(true);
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
  const leader = isFirstPage ? videos[0] ?? null : null;

  const podiumBadges: VideoCardRankBadge[] = [
    {
      rank: 1,
      label: '1º LUGAR',
      badgeClass: 'bg-[#FFD600] text-[#0D0D0D]',
      ringClass: 'ring-4 ring-[#FFD600]',
      isTop1: true,
    },
    {
      rank: 2,
      label: '2º LUGAR',
      badgeClass: 'bg-neutral-300 text-[#0D0D0D]',
    },
    {
      rank: 3,
      label: '3º LUGAR',
      badgeClass: 'bg-amber-700 text-white',
    },
  ];

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="space-y-8 pb-10">
      {/* Standardized Hero Section */}
      <section className="relative bg-halftone-yellow border-b-4 border-[#0D0D0D] overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
          style={{ backgroundImage: "url('/images/banner.jpg')" }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-1.5 bg-[#0D0D0D] text-[#FFD600] px-3 py-1 rounded-md font-display text-xs uppercase shadow-[3px_3px_0px_#FFFFFF]">
                <Trophy className="w-3.5 h-3.5" />
                Hall da Fama da Comunidade
              </div>
              <h1 className="font-anton text-4xl sm:text-5xl lg:text-6xl uppercase tracking-tight text-[#0D0D0D] leading-none">
                RANKING{' '}
                <span className="bg-white px-2.5 border-[3px] border-[#0D0D0D] inline-block shadow-[4px_4px_0px_#0D0D0D]">
                  DE SOLA
                </span>
              </h1>
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={openUploadModal}
                  className="btn-brutal bg-[#0D0D0D] text-[#FFD600] px-5 py-2.5 rounded-lg font-display text-sm uppercase inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Enviar Clipe
                </button>
                <Link
                  href="/"
                  className="btn-brutal bg-white text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase inline-flex items-center gap-2"
                >
                  <Film className="w-4 h-4 text-[#0D0D0D]" />
                  Ver Vídeos
                </Link>
              </div>
            </div>

            {/* Ranking Summary Card */}
            <div className="lg:col-span-4">
              <div
                role="link"
                tabIndex={0}
                title="Explorar todos os vídeos"
                onClick={() => router.push('/')}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    router.push('/');
                  }
                }}
                className="group cursor-pointer card-brutal bg-white rounded-xl p-4 space-y-3 transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[7px_7px_0px_#0D0D0D] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0D0D0D]"
              >
                <div className="flex items-center justify-between border-b-2 border-dashed border-[#0D0D0D]/30 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs uppercase text-neutral-600">
                      Resumo do Ranking
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-green-700 bg-green-100 border border-green-600 px-1.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-green-600 animate-pulse" />
                      Ao vivo
                    </span>
                  </div>
                  <Flame className="w-4 h-4 text-red-600" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-3">
                    <div className="font-anton text-2xl leading-none text-[#0D0D0D]">
                      {pagination.total}
                    </div>
                    <div className="text-[11px] font-bold uppercase text-neutral-600 truncate mt-1">
                      Clipes no Ranking
                    </div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-3">
                    <div className="font-anton text-2xl leading-none text-[#0D0D0D] truncate">
                      {memberFilter === 'all' ? 'Geral' : memberFilter}
                    </div>
                    <div className="text-[11px] font-bold uppercase text-neutral-600 truncate mt-1">
                      Filtro Atual
                    </div>
                  </div>
                </div>

                <div className="bg-[#0D0D0D] text-white rounded-lg p-2.5 text-xs min-h-[54px] flex flex-col justify-center">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#FFD600] font-display uppercase text-[10px] truncate">
                      {leader
                        ? `#1 Líder Atual (${leader.score > 0 ? `+${leader.score}` : leader.score} pts)`
                        : '#1 Líder Atual'}
                    </span>
                    {leader && (
                      <Link
                        href={`/usuario/${encodeURIComponent(leader.uploader.username)}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[10px] font-bold text-[#FFD600] hover:underline shrink-0"
                      >
                        @{leader.uploader.username}
                      </Link>
                    )}
                  </div>
                  <span className="font-bold line-clamp-1">
                    {leader ? leader.title : 'Nenhum clipe neste filtro'}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs font-display uppercase text-[#0D0D0D] group-hover:text-amber-700 transition-colors">
                  <span>Explorar todos os vídeos</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Filter & Card Display Bar */}
        <div className="card-brutal bg-white rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-[11px] font-display uppercase text-neutral-600 block">
              Filtrar ranking por integrante:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleMemberChange('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] transition-all ${
                  memberFilter === 'all'
                    ? 'bg-[#0D0D0D] text-[#FFD600] shadow-[2px_2px_0px_#FFD600]'
                    : 'bg-white text-[#0D0D0D] hover:bg-neutral-100'
                }`}
              >
                Geral
              </button>
              {DESOLA_MEMBERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleMemberChange(m)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] transition-all ${
                    memberFilter === m
                      ? 'bg-[#FFD600] text-[#0D0D0D] shadow-[2px_2px_0px_#0D0D0D]'
                      : 'bg-white text-[#0D0D0D] hover:bg-yellow-50'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleCompactCards}
              aria-pressed={compactCards}
              title={
                compactCards
                  ? 'Expandir todos os cards'
                  : 'Minimizar todos os cards (modo compacto)'
              }
              className={`btn-brutal inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-display uppercase transition-colors ${
                compactCards
                  ? 'bg-[#0D0D0D] text-[#FFD600]'
                  : 'bg-white text-[#0D0D0D] hover:bg-[#FFFDF2]'
              }`}
            >
              {compactCards ? (
                <>
                  <ChevronDown className="w-4 h-4" />
                  Expandir cards
                </>
              ) : (
                <>
                  <ChevronUp className="w-4 h-4" />
                  Compactar cards
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => loadRanking(true)}
              disabled={loading}
              title="Atualizar ranking do banco"
              className="btn-brutal bg-white p-2 rounded-lg text-[#0D0D0D] disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="card-brutal bg-white rounded-xl overflow-hidden h-96 animate-pulse"
              >
                <div className="aspect-video bg-neutral-200 border-b-[3px] border-[#0D0D0D]" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-6 bg-neutral-200 rounded w-5/6" />
                </div>
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="card-brutal bg-white rounded-xl p-10 text-center space-y-3">
            <Trophy className="w-12 h-12 mx-auto text-neutral-400" />
            <p className="font-display text-lg uppercase">Nenhum clipe neste filtro ainda.</p>
          </div>
        ) : (
          <>
            {/* Pódio Top 3 (Página 1) */}
            {top3.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base sm:text-lg uppercase flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-500" />
                    Pódio da Comunidade
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                  {top3.map((video, idx) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      defaultCompact={compactCards}
                      compactVersion={compactVersion}
                      rankBadge={podiumBadges[idx] || podiumBadges[2]}
                      onMemberClick={(m: DesolaMember) => handleMemberChange(m)}
                      onExpand={(v) => setSelectedVideo(v)}
                      onEdit={(v) => setEditingVideo(v)}
                      onDelete={handleDeleteVideo}
                      onViewVoters={(v) => setVotersVideo({ id: v.id, title: v.title })}
                      onVoteSuccess={handleVoteSuccess}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Classificação Geral (#4+ na página 1, todos nas demais páginas) */}
            {listVideos.length > 0 && (
              <section className="space-y-4">
                <div className="card-brutal bg-[#0D0D0D] text-white px-5 py-3 rounded-xl flex items-center justify-between">
                  <h2 className="font-display text-sm uppercase text-[#FFD600]">
                    Classificação Geral
                  </h2>
                  <span className="text-xs text-neutral-300">
                    Mostrando {startItem}–{endItem} de {pagination.total} clipes
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                  {listVideos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      defaultCompact={compactCards}
                      compactVersion={compactVersion}
                      rankBadge={{
                        rank: video.rank ?? 0,
                        label: `#${video.rank ?? '-'}`,
                        badgeClass: 'bg-white text-[#0D0D0D]',
                      }}
                      onMemberClick={(m: DesolaMember) => handleMemberChange(m)}
                      onExpand={(v) => setSelectedVideo(v)}
                      onEdit={(v) => setEditingVideo(v)}
                      onDelete={handleDeleteVideo}
                      onViewVoters={(v) => setVotersVideo({ id: v.id, title: v.title })}
                      onVoteSuccess={handleVoteSuccess}
                    />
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
      </div>

      <VideoModal
        video={selectedVideo}
        onClose={() => setSelectedVideo(null)}
        onVoteSuccess={handleVoteSuccess}
      />

      <AdminEditModal
        video={editingVideo}
        onClose={() => setEditingVideo(null)}
        onSaved={handleVideoEdited}
      />

      <VideoVotersModal
        video={votersVideo}
        onClose={() => setVotersVideo(null)}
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
