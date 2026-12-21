'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowDownUp,
  ArrowLeft,
  Ban,
  Calendar,
  ChevronDown,
  ChevronUp,
  Film,
  Hash,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trophy,
  Upload,
  User,
} from 'lucide-react';
import { DesolaMember } from '@/lib/constants';
import { getDeviceHash } from '@/lib/device';
import { invalidateVideosCache } from '@/lib/client-cache';
import { useRealtimeVotes } from '@/hooks/useRealtimeVotes';
import { VideoItem, VoteUpdate } from '@/types/video';
import { useAuth } from '@/components/AuthProvider';
import { useCardView } from '@/components/CardViewProvider';
import { useUploadModal } from '@/components/UploadModalProvider';
import { AdminEditModal, EditableVideo } from '@/components/AdminEditModal';
import { VideoCard } from '@/components/VideoCard';
import { VideoModal } from '@/components/VideoModal';
import { VideoVotersModal } from '@/components/VideoVotersModal';

type SortOption = 'newest' | 'oldest' | 'most_points' | 'least_points';
const PAGE_SIZE = 9;

interface ProfileData {
  id: number;
  username: string;
  role: string;
  isBanned: boolean;
  createdAt: string;
  stats?: {
    totalVideos: number;
    totalScore: number;
    totalVotes: number;
    totalBom: number;
    totalMedio: number;
    totalRuim: number;
  };
}

export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { openUploadModal } = useUploadModal();
  const {
    isCompactDefault: compactCards,
    syncVersion: compactVersion,
    toggleCardViewMode: handleToggleCompactCards,
  } = useCardView();

  const rawUsername = params?.username ? decodeURIComponent(params.username) : '';

  const [sort, setSort] = useState<SortOption>('newest');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [editingVideo, setEditingVideo] = useState<EditableVideo | null>(null);
  const [votersVideo, setVotersVideo] = useState<{ id: number; title: string } | null>(null);

  const requestIdRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const fetchProfilePage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!rawUsername) return;
      const currentReqId = ++requestIdRef.current;

      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const qs = new URLSearchParams();
        qs.set('sort', sort);
        qs.set('page', String(targetPage));
        qs.set('limit', String(PAGE_SIZE));
        if (append) qs.set('includeStats', '0');

        const deviceHash = await getDeviceHash();
        const res = await fetch(
          `/api/users/${encodeURIComponent(rawUsername)}?${qs.toString()}`,
          {
            cache: 'no-store',
            headers: deviceHash ? { 'x-desola-device': deviceHash } : undefined,
          }
        );

        if (currentReqId !== requestIdRef.current) return;

        if (res.status === 404) {
          setNotFound(true);
          setProfile(null);
          setVideos([]);
          setHasMore(false);
          return;
        }

        if (!res.ok) return;
        const data = await res.json();
        if (currentReqId !== requestIdRef.current) return;

        setNotFound(false);
        if (data.profile) {
          setProfile((prev) => ({
            ...data.profile,
            stats: data.profile.stats ?? prev?.stats,
          }));
        }

        const incoming: VideoItem[] = data.videos || [];
        if (append) {
          setVideos((prev) => {
            const seen = new Set(prev.map((v) => v.id));
            return [...prev, ...incoming.filter((v) => !seen.has(v.id))];
          });
        } else {
          setVideos(incoming);
        }

        setPage(targetPage);
        setHasMore(Boolean(data.pagination?.hasMore));
      } finally {
        if (currentReqId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [rawUsername, sort]
  );

  useEffect(() => {
    setHasMore(true);
    fetchProfilePage(1, false);
  }, [fetchProfilePage]);

  useEffect(() => {
    const onUploaded = () => {
      if (profile && currentUser && profile.id === currentUser.id) {
        fetchProfilePage(1, false);
      }
    };
    window.addEventListener('desola:video-uploaded', onUploaded);
    return () => window.removeEventListener('desola:video-uploaded', onUploaded);
  }, [profile, currentUser, fetchProfilePage]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || loadingMore || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading && !loadingMore && hasMore) {
          fetchProfilePage(page + 1, true);
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchProfilePage, page, hasMore, loading, loadingMore]);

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
  };

  const videoIdsKey = videos.map((v) => v.id).join(',');

  useRealtimeVotes({
    videoIdsKey,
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
  };

  if (!loading && notFound) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="card-brutal bg-white rounded-xl p-10 text-center space-y-4">
          <User className="w-12 h-12 mx-auto text-neutral-400" />
          <h1 className="font-anton text-3xl uppercase">Usuário não encontrado</h1>
          <p className="text-sm text-neutral-600">
            Não encontramos nenhum perfil com <strong>@{rawUsername}</strong>.
          </p>
          <Link
            href="/"
            className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-xs uppercase inline-flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar para Vídeos
          </Link>
        </div>
      </div>
    );
  }

  const isOwnProfile = Boolean(currentUser && profile && currentUser.id === profile.id);
  const memberSince = profile
    ? new Date(profile.createdAt).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <div className="space-y-8 pb-10">
      {/* Hero Profile Banner */}
      <section className="relative bg-halftone-yellow border-b-4 border-[#0D0D0D] overflow-hidden">
        <div
          className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
          style={{ backgroundImage: "url('/images/banner.jpg')" }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-display uppercase bg-white border-2 border-[#0D0D0D] px-3 py-1 rounded-md shadow-[2px_2px_0px_#0D0D0D] hover:bg-[#0D0D0D] hover:text-[#FFD600] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar para Vídeos
              </Link>

              <div className="flex flex-wrap items-center gap-4">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#0D0D0D] text-[#FFD600] border-[3px] border-[#0D0D0D] shadow-[4px_4px_0px_#FFFFFF] flex items-center justify-center font-anton text-3xl uppercase shrink-0">
                  {profile?.username?.[0] || rawUsername[0] || '?'}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-anton text-3xl sm:text-5xl text-[#0D0D0D] leading-none break-all">
                      @{profile?.username || rawUsername}
                    </h1>
                    {profile && (
                      <span className="inline-flex items-center gap-1 bg-white text-[#0D0D0D] border-2 border-[#0D0D0D] px-2.5 py-0.5 rounded-md font-anton text-sm shadow-[2px_2px_0px_#0D0D0D]">
                        <Hash className="w-3.5 h-3.5" />
                        ID {profile.id}
                      </span>
                    )}
                    {profile?.role === 'ADMIN' && (
                      <span className="inline-flex items-center gap-1 bg-[#0D0D0D] text-[#FFD600] border-2 border-[#0D0D0D] px-2 py-0.5 rounded font-display text-[11px] uppercase">
                        <ShieldAlert className="w-3 h-3" />
                        Admin
                      </span>
                    )}
                    {profile?.isBanned && (
                      <span className="inline-flex items-center gap-1 bg-red-600 text-white border-2 border-[#0D0D0D] px-2 py-0.5 rounded font-display text-[11px] uppercase">
                        <Ban className="w-3 h-3" />
                        Banido
                      </span>
                    )}
                  </div>

                  {profile && (
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D0D0D] bg-white/85 border border-[#0D0D0D]/40 px-2.5 py-1 rounded">
                      <Calendar className="w-3.5 h-3.5" />
                      Membro desde {memberSince}
                    </p>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={openUploadModal}
                    className="btn-brutal bg-[#0D0D0D] text-[#FFD600] px-5 py-2.5 rounded-lg font-display text-sm uppercase inline-flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" />
                    Enviar Novo Clipe
                  </button>
                </div>
              )}
            </div>

            {/* User Stats Card */}
            <div className="lg:col-span-4">
              <div className="card-brutal bg-white rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b-2 border-dashed border-[#0D0D0D]/30 pb-2">
                  <span className="font-display text-xs uppercase text-neutral-600">
                    Estatísticas do Perfil
                  </span>
                  <Trophy className="w-4 h-4 text-amber-500" />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl text-[#0D0D0D]">
                      {profile?.stats?.totalVideos ?? 0}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Clipes</div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl text-[#0D0D0D]">
                      {(profile?.stats?.totalScore ?? 0) > 0
                        ? `+${profile?.stats?.totalScore}`
                        : profile?.stats?.totalScore ?? 0}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Pontos</div>
                  </div>
                  <div className="bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg p-2.5">
                    <div className="font-anton text-xl text-[#0D0D0D]">
                      {profile?.stats?.totalVotes ?? 0}
                    </div>
                    <div className="text-[10px] font-bold uppercase text-neutral-600">Votos</div>
                  </div>
                </div>

                {profile?.stats && (
                  <div className="grid grid-cols-3 text-center text-[11px] font-bold bg-neutral-100 border-2 border-[#0D0D0D]/15 rounded-lg py-1.5">
                    <span className="text-green-700">Bom: {profile.stats.totalBom}</span>
                    <span className="text-amber-700">Médio: {profile.stats.totalMedio}</span>
                    <span className="text-red-700">Ruim: {profile.stats.totalRuim}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Controls + Videos Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="card-brutal bg-white rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-[#0D0D0D]" />
            <h2 className="font-display text-sm sm:text-base uppercase">
              Vídeos enviados por @{profile?.username || rawUsername}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ArrowDownUp className="w-4 h-4 text-[#0D0D0D]" />
            <label htmlFor="profile-sort" className="text-xs font-bold uppercase">
              Ordenar:
            </label>
            <select
              id="profile-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              className="border-2 border-[#0D0D0D] rounded-lg px-3 py-1.5 text-sm font-bold bg-[#FFFDF2] focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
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
              className={`btn-brutal inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-display uppercase transition-colors ${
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
              onClick={() => fetchProfilePage(1, false)}
              disabled={loading}
              title="Atualizar lista"
              className="btn-brutal bg-white p-2 rounded-lg text-[#0D0D0D] disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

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
                </div>
              </div>
            ))}
          </div>
        ) : videos.length === 0 ? (
          <div className="card-brutal bg-white rounded-xl p-10 text-center space-y-4">
            <Film className="w-12 h-12 mx-auto text-neutral-400" />
            <h3 className="font-display text-lg uppercase">Nenhum clipe enviado ainda</h3>
            <p className="text-sm text-neutral-600">
              @{profile?.username || rawUsername} ainda não publicou nenhum corte.
            </p>
            {isOwnProfile && (
              <button
                type="button"
                onClick={openUploadModal}
                className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg text-xs font-display uppercase inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Enviar Primeiro Clipe
              </button>
            )}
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
                  onMemberClick={(m) => router.push(`/?member=${encodeURIComponent(m)}`)}
                  onExpand={(v) => setSelectedVideo(v)}
                  onEdit={(v) => setEditingVideo(v)}
                  onDelete={handleDeleteVideo}
                  onViewVoters={(v) => setVotersVideo({ id: v.id, title: v.title })}
                  onVoteSuccess={handleVoteSuccess}
                />
              ))}
            </div>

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
                  onClick={() => fetchProfilePage(page + 1, true)}
                  className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-xs uppercase"
                >
                  Carregar mais clipes
                </button>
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
