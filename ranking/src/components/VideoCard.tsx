'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  Maximize2,
  Scissors,
  ShieldAlert,
  Trash2,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { DesolaMember } from '@/lib/constants';
import { VideoItem, VoteUpdate } from '@/types/video';
import { MemberBadge } from './MemberBadge';
import { VoteControls } from './VoteControls';
import { useAuth } from './AuthProvider';

interface VideoCardProps {
  video: VideoItem;
  defaultCompact?: boolean;
  compactVersion?: number;
  onMemberClick?: (member: DesolaMember) => void;
  onExpand?: (video: VideoItem) => void;
  onEdit?: (video: VideoItem) => void;
  onDelete?: (video: VideoItem) => void;
  onViewVoters?: (video: VideoItem) => void;
  onVoteSuccess?: (videoId: number, update: VoteUpdate) => void;
}

export function VideoCard({
  video,
  defaultCompact = false,
  compactVersion = 0,
  onMemberClick,
  onExpand,
  onEdit,
  onDelete,
  onViewVoters,
  onVoteSuccess,
}: VideoCardProps) {
  const { user } = useAuth();
  const [isCompact, setIsCompact] = useState(defaultCompact);

  useEffect(() => {
    setIsCompact(defaultCompact);
  }, [defaultCompact, compactVersion]);

  const isOwner = Boolean(user && user.id === video.uploader.id);
  const isAdmin = user?.role === 'ADMIN';
  const canManage = isOwner || isAdmin;

  const formattedDate = new Date(video.createdAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const scoreColor =
    video.score > 0
      ? 'bg-[#FFD600] text-[#0D0D0D]'
      : video.score < 0
      ? 'bg-red-600 text-white'
      : 'bg-neutral-200 text-[#0D0D0D]';

  return (
    <article className="card-brutal rounded-xl overflow-hidden flex flex-col justify-between bg-white">
      <div>
        {/* Video Player Wrapper */}
        <div className="relative aspect-video bg-[#0D0D0D] border-b-[3px] border-[#0D0D0D] overflow-hidden">
          <video
            src={video.videoUrl}
            poster={video.thumbnailUrl || undefined}
            controls
            preload="metadata"
            playsInline
            className="w-full h-full object-contain bg-black"
          />

          {isCompact ? (
            /* Compact Header Inside Video (Top) */
            <div className="absolute inset-x-0 top-0 z-10 pointer-events-none bg-gradient-to-b from-black/90 via-black/65 to-transparent px-3 pt-2.5 pb-6">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3
                    className="font-display text-xs sm:text-sm leading-snug text-white drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)] line-clamp-1"
                    title={video.title}
                  >
                    {video.title}
                  </h3>
                  <div
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border-[1.5px] border-[#0D0D0D] shadow-[1.5px_1.5px_0px_#0D0D0D] text-[11px] leading-none ${scoreColor}`}
                    title={`Pontos Gerais: ${video.score > 0 ? `+${video.score}` : video.score} pts (${video.totalVotes} ${video.totalVotes === 1 ? 'voto' : 'votos'})`}
                  >
                    <Trophy className="w-3 h-3 shrink-0" />
                    <span className="font-anton tracking-wide">
                      {video.score > 0 ? `+${video.score}` : video.score} pts
                    </span>
                    <span className="text-[10px] font-bold opacity-80">
                      &middot; {video.totalVotes} {video.totalVotes === 1 ? 'voto' : 'votos'}
                    </span>
                  </div>
                </div>

                <div className="pointer-events-auto inline-flex items-center gap-1 bg-[#0D0D0D]/85 backdrop-blur-md border-2 border-[#0D0D0D] ring-1 ring-white/25 rounded-lg p-1 shadow-[2px_2px_0px_#0D0D0D] shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCompact(false)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold uppercase text-[#FFD600] hover:bg-[#FFD600] hover:text-[#0D0D0D] active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                    title="Expandir card (mostrar detalhes)"
                    aria-label="Expandir card"
                  >
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Detalhes</span>
                  </button>
                  {onExpand && (
                    <>
                      <span className="w-px h-4 bg-white/20" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => onExpand(video)}
                        className="inline-flex items-center justify-center p-1 rounded text-white hover:bg-[#FFD600] hover:text-[#0D0D0D] active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                        title="Assistir em tela maior"
                        aria-label="Assistir em tela maior"
                      >
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Expanded Top Overlay Bar */
            <div className="absolute inset-x-0 top-0 z-10 pointer-events-none bg-gradient-to-b from-black/75 via-black/30 to-transparent p-2.5 flex items-start justify-between gap-2">
              <div className="pointer-events-auto inline-flex items-center gap-1 bg-[#0D0D0D]/85 backdrop-blur-md border-2 border-[#0D0D0D] ring-1 ring-white/25 rounded-lg p-1 shadow-[2px_2px_0px_#0D0D0D]">
                <button
                  type="button"
                  onClick={() => setIsCompact(true)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold uppercase text-white hover:bg-[#FFD600] hover:text-[#0D0D0D] active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                  title="Minimizar card (modo compacto)"
                  aria-label="Minimizar card"
                >
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Minimizar</span>
                </button>
                {onExpand && (
                  <>
                    <span className="w-px h-4 bg-white/20" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => onExpand(video)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold uppercase text-white hover:bg-[#FFD600] hover:text-[#0D0D0D] active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                      title="Assistir em tela maior"
                      aria-label="Assistir em tela maior"
                    >
                      <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">Ampliar</span>
                    </button>
                  </>
                )}
              </div>

              <div
                className={`pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md border-2 border-[#0D0D0D] shadow-[2px_2px_0px_#0D0D0D] font-anton text-sm sm:text-base leading-none ${scoreColor}`}
                title="Pontuação atual do vídeo"
              >
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                {video.score > 0 ? `+${video.score}` : video.score} pts
              </div>
            </div>
          )}
        </div>

        {/* Content (Expanded Only) */}
        {!isCompact && (
          <div className="p-4 space-y-3">
            {/* Members */}
            <div className="flex flex-wrap gap-1.5">
              {video.members.map((member) => (
                <MemberBadge
                  key={member}
                  member={member}
                  onClick={onMemberClick}
                  size="sm"
                />
              ))}
            </div>

            {/* Title & Description */}
            <div>
              <h3 className="font-display text-base sm:text-lg leading-snug text-[#0D0D0D]">
                {video.title}
              </h3>
              {video.description && (
                <p className="text-sm text-neutral-600 mt-1 line-clamp-2">
                  {video.description}
                </p>
              )}
            </div>

            {/* Uploader & Date */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-700 bg-neutral-100 border-2 border-[#0D0D0D]/15 rounded-md px-2.5 py-1.5">
              <span className="inline-flex items-center gap-1 font-bold text-[#0D0D0D]">
                <User className="w-3.5 h-3.5 text-neutral-700" />
                Enviado por @{video.uploader.username}
              </span>
              <span className="inline-flex items-center gap-1 text-neutral-500">
                <Calendar className="w-3 h-3" />
                {formattedDate}
              </span>
            </div>
          </div>
        )}
      </div>

      {isCompact ? (
        /* Compact Outside Area: Strictly Vote Controls */
        <div className="p-2.5 bg-white">
          <VoteControls
            videoId={video.id}
            score={video.score}
            bomCount={video.bomCount}
            medioCount={video.medioCount}
            ruimCount={video.ruimCount}
            userVote={video.userVote}
            compact
            onVoted={(upd) => onVoteSuccess?.(video.id, upd)}
          />
        </div>
      ) : (
        /* Scissor Dashed Divider + Pontos Gerais + Vote Controls */
        <div className="px-4 pb-4 pt-1 space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="w-full border-t-2 border-dashed border-[#0D0D0D]/40" />
            <span className="bg-white px-2 text-neutral-700">
              <Scissors className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="flex items-center justify-between bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg px-3 py-2">
            <div className="leading-tight">
              <span className="block text-[11px] font-display uppercase text-[#0D0D0D]">
                Pontos Gerais
              </span>
              <span className="text-[11px] font-bold text-neutral-600">
                {video.totalVotes} {video.totalVotes === 1 ? 'voto' : 'votos'}
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 font-anton text-base px-2.5 py-1 rounded border-2 border-[#0D0D0D] ${scoreColor}`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {video.score > 0 ? `+${video.score}` : video.score} pts
            </span>
          </div>

          <VoteControls
            videoId={video.id}
            score={video.score}
            bomCount={video.bomCount}
            medioCount={video.medioCount}
            ruimCount={video.ruimCount}
            userVote={video.userVote}
            onVoted={(upd) => onVoteSuccess?.(video.id, upd)}
          />

          {canManage && (
            <div className="pt-2 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {onViewVoters && (
                  <button
                    type="button"
                    onClick={() => onViewVoters(video)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[#0D0D0D] bg-white hover:bg-[#FFD600] text-[11px] font-bold uppercase transition-colors"
                  >
                    <Users className="w-3 h-3" />
                    Votos
                  </button>
                )}
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(video)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[#0D0D0D] bg-[#FFFDF2] hover:bg-[#FFD600] text-[11px] font-bold uppercase transition-colors"
                  >
                    <Edit3 className="w-3 h-3" />
                    Editar
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete(video)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border-2 border-[#0D0D0D] bg-red-50 hover:bg-red-600 text-red-700 hover:text-white text-[11px] font-bold uppercase transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir
                  </button>
                )}
              </div>

              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-neutral-600 hover:text-[#0D0D0D] underline"
                >
                  <ShieldAlert className="w-3 h-3" />
                  Painel Admin
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
