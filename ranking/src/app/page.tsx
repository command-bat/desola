'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDownUp,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Film,
  Flame,
  Loader2,
  RefreshCw,
  Search,
  Trophy,
  Upload,
} from 'lucide-react';
import { DESOLA_MEMBERS, DesolaMember } from '@/lib/constants';
import { getDeviceHash } from '@/lib/device';
import {
  buildFeedCacheKey,
  getCachedFeed,
  invalidateVideosCache,
  patchScoresBatchInCache,
  patchVideoVoteInCache,
  setCachedFeed,
} from '@/lib/client-cache';
import { useRealtimeVotes } from '@/hooks/useRealtimeVotes';
import { VideoItem, VoteUpdate } from '@/types/video';
import { AdminEditModal, EditableVideo } from '@/components/AdminEditModal';
import { useCardView } from '@/components/CardViewProvider';
import { useUploadModal } from '@/components/UploadModalProvider';
import { VideoCard } from '@/components/VideoCard';
import { VideoModal } from '@/components/VideoModal';
import { VideoVotersModal } from '@/components/VideoVotersModal';

type SortOption = 'newest' | 'oldest' | 'most_points' | 'least_points';
const PAGE_SIZE = 9;

function HomeFeedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openUploadModal } = useUploadModal();

  const initialSort = (searchParams.get('sort') as SortOption) || 'newest';
  const initialMember = searchParams.get('member') || 'all';
  const initialQ = searchParams.get('q') || '';

  const [sort, setSort] = useState<SortOption>(initialSort);
  const [member, setMember] = useState<string>(initialMember);
  const [queryInput, setQueryInput] = useState<string>(initialQ);
  const [appliedQuery, setAppliedQuery] = useState<string>(initialQ);

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [stats, setStats] = useState<{
    totalVideos: number;
    totalVotes: number;
    topVideoTitle: string | null;
  }>({ totalVideos: 0, totalVotes: 0, topVideoTitle: null });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [editingVideo, setEditingVideo] = useState<EditableVideo | null>(null);
  const [votersVideo, setVotersVideo] = useState<{ id: number; title: string } | null>(null);
  const {
    isCompactDefault: compactCards,
    syncVersion: compactVersion,
    toggleCardViewMode: handleToggleCompactCards,
  } = useCardView();

  const requestIdRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const fetchPage = useCallback(
    async (targetPage: number, append: boolean, forceRefresh = false) => {
      const cacheKey = buildFeedCacheKey(sort, member, appliedQuery);

      if (!append && !forceRefresh && targetPage === 1) {
        const cached = getCachedFeed(cacheKey);
        if (cached) {
          setVideos(cached.videos);
          setPage(cached.page);
          setHasMore(cached.hasMore);
          setStats(cached.stats);
          setLoading(false);
          setLoadingMore(false);
          return;
        }
      }

      const currentRequestId = ++requestIdRef.current;
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const params = new URLSearchParams();
        params.set('sort', sort);
        params.set('page', String(targetPage));
        params.set('limit', String(PAGE_SIZE));
        if (append) params.set('includeStats', '0');
        if (member !== 'all') params.set('member', member);
        if (appliedQuery.trim()) params.set('q', appliedQuery.trim());

        const deviceHash = await getDeviceHash();
        const res = await fetch(`/api/videos?${params.toString()}`, {
          cache: 'no-store',
          headers: deviceHash ? { 'x-desola-device': deviceHash } : undefined,
        });
        if (!res.ok) return;

        const data = await res.json();
        if (currentRequestId !== requestIdRef.current) return;

        const incoming: VideoItem[] = data.videos || [];
        const nextHasMore = Boolean(data.pagination?.hasMore);
        const nextStats = data.stats ?? stats;

        if (append) {
          setVideos((prev) => {
            const seen = new Set(prev.map((v) => v.id));
            const uniqueNew = incoming.filter((v) => !seen.has(v.id));
            const merged = [...prev, ...uniqueNew];
            setCachedFeed(cacheKey, {
              videos: merged,
              page: targetPage,
              hasMore: nextHasMore,
              stats: nextStats,
            });
            return merged;
          });
        } else {
          setVideos(incoming);
          setCachedFeed(cacheKey, {
            videos: incoming,
            page: targetPage,
            hasMore: nextHasMore,
            stats: nextStats,
          });
        }

        setPage(targetPage);
        setHasMore(nextHasMore);
        if (data.stats) setStats(data.stats);
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [sort, member, appliedQuery, stats]
  );

  useEffect(() => {
    setHasMore(true);
    fetchPage(1, false);
  }, [fetchPage]);

  useEffect(() => {
    const onUploaded = () => {
      fetchPage(1, false, true);
    };
    window.addEventListener('desola:video-uploaded', onUploaded);
    return () => window.removeEventListener('desola:video-uploaded', onUploaded);
  }, [fetchPage]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || loadingMore || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading && !loadingMore && hasMore) {
          fetchPage(page + 1, true);
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchPage, page, hasMore, loading, loadingMore]);

  const syncUrl = useCallback(
    (nextSort: SortOption, nextMember: string, nextQ: string) => {
      const params = new URLSearchParams();
      if (nextSort !== 'newest') params.set('sort', nextSort);
      if (nextMember !== 'all') params.set('member', nextMember);
      if (nextQ.trim()) params.set('q', nextQ.trim());
      const qs = params.toString();
      router.replace(qs ? `/?${qs}` : '/', { scroll: false });
    },
    [router]
  );

  const handleSortChange = (nextSort: SortOption) => {
    setSort(nextSort);
    syncUrl(nextSort, member, appliedQuery);
  };

  const handleMemberChange = (nextMember: string) => {
    setMember(nextMember);
    syncUrl(sort, nextMember, appliedQuery);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(queryInput);
    syncUrl(sort, member, queryInput);
  };

  const handleVoteSuccess = (videoId: number, update: VoteUpdate) => {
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
    setStats((prev) => ({
      ...prev,
      totalVotes: Math.max(0, prev.totalVotes + (update.deltaTotalVotes ?? 0)),
    }));
    patchVideoVoteInCache(videoId, update);
  };

  const videoIdsKey = videos.map((v) => v.id).join(',');

  useRealtimeVotes({
    videoIdsKey,
    includeStats: true,
    onSync: (payload) => {
      const deletedSet = new Set(payload.deletedIds);
      setVideos((prev) =>
        prev
          .filter((v) => !deletedSet.has(v.id))
          .map((v) => {
            const snap = payload.scores[v.id];
            return snap ? { ...v, ...snap } : v;
          })
      );
      setSelectedVideo((prev) => {
        if (!prev) return null;
        if (deletedSet.has(prev.id)) return null;
        const snap = payload.scores[prev.id];
        return snap ? { ...prev, ...snap } : prev;
      });
      if (payload.stats) {
        setStats(payload.stats);
      }
      patchScoresBatchInCache(payload.scores, payload.deletedIds, payload.stats);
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
      setStats((prev) => ({
        ...prev,
        totalVotes: Math.max(0, prev.totalVotes + (update.deltaTotalVotes ?? 0)),
      }));
    },
  });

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
    setStats((prev) => ({
      ...prev,
      totalVideos: Math.max(0, prev.totalVideos - 1),
    }));
    invalidateVideosCache();
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Hero Section */}
      <section className="relative bg-halftone-yellow border-b-4 border-[#0D0D0D] overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
          style={{ backgroundImage: "url('/images/banner.jpg')" }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="inline-flex items-center gap-1.5 bg-[#0D0D0D] text-[#FFD600] px-3 py-1 rounded-md font-display text-xs uppercase shadow-[3px_3px_0px_#FFFFFF]">
                <Flame className="w-3.5 h-3.5" />
                Galeria de Clipes da Comunidade
              </div>
              <h1 className="font-anton text-4xl sm:text-5xl lg:text-6xl uppercase tracking-tight text-[#0D0D0D] leading-none">
                CORTES{' '}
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
                  href="/ranking"
                  className="btn-brutal bg-white text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase inline-flex items-center gap-2"
                >
                  <Trophy className="w-4 h-4 text-amber-500" />
                  Ver Ranking
                </Link>
              </div>
            </div>

            {/* Clickable Stats Card -> Ranking */}
            <div className="lg:col-span-4">
              <Link
                href="/ranking"
                title="Abrir Ranking da Comunidade"
                className="block group rounded-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-[#0D0D0D]"
              >
                <div className="card-brutal bg-white rounded-xl p-4 space-y-3 transition-all duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:shadow-[7px_7px_0px_#0D0D0D]">
                  <div className="flex items-center justify-between border-b-2 border-dashed border-[#0D0D0D]/30 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs uppercase text-neutral-600">
                        Placar da Comunidade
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
                        {stats.totalVideos}
                      </div>
                      <div className="text-[11px] font-bold uppercase text-neutral-600 truncate mt-1">
                        Clipes Enviados
                      </div>
                    </div>
                    <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-3">
                      <div className="font-anton text-2xl leading-none text-[#0D0D0D]">
                        {stats.totalVotes}
                      </div>
                      <div className="text-[11px] font-bold uppercase text-neutral-600 truncate mt-1">
                        Votos da Comunidade
                      </div>
                    </div>
                  </div>
                  <div className="bg-[#0D0D0D] text-white rounded-lg p-2.5 text-xs min-h-[54px] flex flex-col justify-center">
                    <span className="text-[#FFD600] font-display uppercase block text-[10px]">
                      Clipe #1 do Momento
                    </span>
                    <span className="font-bold line-clamp-1">
                      {stats.topVideoTitle || 'Nenhum clipe enviado ainda'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 text-xs font-display uppercase text-[#0D0D0D] group-hover:text-amber-700 transition-colors">
                    <span>Ver ranking completo</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Filters & Feed */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="card-brutal bg-white rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Search */}
            <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Buscar por título, descrição ou @usuário..."
                  className="w-full border-2 border-[#0D0D0D] rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                />
              </div>
              <button
                type="submit"
                className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-4 py-2 rounded-lg text-xs font-display uppercase"
              >
                Buscar
              </button>
            </form>

            {/* Sort Select + Compact Toggle + Refresh */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <ArrowDownUp className="w-4 h-4 text-[#0D0D0D]" />
              <label htmlFor="sort-select" className="text-xs font-bold uppercase">
                Ordenar:
              </label>
              <select
                id="sort-select"
                value={sort}
                onChange={(e) => handleSortChange(e.target.value as SortOption)}
                className="border-2 border-[#0D0D0D] rounded-lg px-3 py-2 text-sm font-bold bg-[#FFFDF2] focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
              >
                <option value="newest">Mais novos</option>
                <option value="oldest">Mais velhos</option>
                <option value="most_points">Com mais pontos</option>
                <option value="least_points">Com menos pontos</option>
              </select>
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
                onClick={() => fetchPage(1, false, true)}
                disabled={loading}
                title="Atualizar lista do banco"
                className="btn-brutal bg-white p-2 rounded-lg text-[#0D0D0D] disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Member Filter Chips */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-display uppercase text-neutral-600 block">
              Filtrar por integrante:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleMemberChange('all')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] transition-all ${
                  member === 'all'
                    ? 'bg-[#0D0D0D] text-[#FFD600] shadow-[2px_2px_0px_#FFD600]'
                    : 'bg-white text-[#0D0D0D] hover:bg-neutral-100'
                }`}
              >
                Todos
              </button>
              {DESOLA_MEMBERS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleMemberChange(m)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] transition-all ${
                    member === m
                      ? 'bg-[#FFD600] text-[#0D0D0D] shadow-[2px_2px_0px_#0D0D0D]'
                      : 'bg-white text-[#0D0D0D] hover:bg-yellow-50'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="card-brutal bg-white rounded-xl overflow-hidden h-96 animate-pulse"
              >
                <div className="aspect-video bg-neutral-200 border-b-[3px] border-[#0D0D0D]" />
                <div className="p-4 space-y-3">
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-6 bg-neutral-200 rounded w-5/6" />
                  <div className="h-4 bg-neutral-200 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="card-brutal bg-white rounded-xl p-10 text-center space-y-4">
            <Film className="w-12 h-12 mx-auto text-neutral-400" />
            <h2 className="font-display text-xl uppercase">Nenhum clipe encontrado</h2>
            <p className="text-sm text-neutral-600 max-w-md mx-auto">
              Não encontramos clipes com os filtros selecionados. Limpe os filtros ou seja o
              primeiro a enviar um momento!
            </p>
            <div className="flex justify-center gap-3">
              {(member !== 'all' || appliedQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setMember('all');
                    setQueryInput('');
                    setAppliedQuery('');
                    syncUrl(sort, 'all', '');
                  }}
                  className="btn-brutal bg-white px-4 py-2 rounded-lg text-xs font-display uppercase"
                >
                  Limpar Filtros
                </button>
              )}
              <button
                type="button"
                onClick={openUploadModal}
                className="btn-brutal bg-[#FFD600] px-4 py-2 rounded-lg text-xs font-display uppercase"
              >
                Enviar Clipe
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
              {videos.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  defaultCompact={compactCards}
                  compactVersion={compactVersion}
                  onMemberClick={(m: DesolaMember) => handleMemberChange(m)}
                  onExpand={(v) => setSelectedVideo(v)}
                  onEdit={(v) => setEditingVideo(v)}
                  onDelete={handleDeleteVideo}
                  onViewVoters={(v) => setVotersVideo({ id: v.id, title: v.title })}
                  onVoteSuccess={handleVoteSuccess}
                />
              ))}
            </div>

            {/* Sentinel / Infinite Scroll Status */}
            <div ref={sentinelRef} className="pt-4 flex flex-col items-center justify-center gap-3">
              {loadingMore && (
                <div className="inline-flex items-center gap-2 bg-white border-2 border-[#0D0D0D] px-4 py-2 rounded-lg font-display text-xs uppercase shadow-[3px_3px_0px_#0D0D0D]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Carregando mais clipes...
                </div>
              )}

              {!loadingMore && hasMore && (
                <button
                  type="button"
                  onClick={() => fetchPage(page + 1, true)}
                  className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-xs uppercase"
                >
                  Carregar mais clipes
                </button>
              )}

              {!hasMore && (
                <p className="text-xs font-bold uppercase text-neutral-500">
                  Você chegou ao fim! Todos os {videos.length} clipes foram carregados.
                </p>
              )}
            </div>
          </>
        )}
      </section>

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

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-12 text-center font-display uppercase">
          Carregando Cortes De Sola...
        </div>
      }
    >
      <HomeFeedContent />
    </Suspense>
  );
}
