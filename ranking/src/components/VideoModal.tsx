'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Trophy, User, Users, X } from 'lucide-react';
import { VideoItem, VoteUpdate } from '@/types/video';
import { useAuth } from './AuthProvider';
import { DesolaVideoPlayer } from './DesolaVideoPlayer';
import { MemberBadge } from './MemberBadge';
import { VoteControls } from './VoteControls';
import { VideoVotersModal } from './VideoVotersModal';

interface VideoModalProps {
  video: VideoItem | null;
  onClose: () => void;
  onVoteSuccess?: (videoId: number, update: VoteUpdate) => void;
}

export function VideoModal({ video, onClose, onVoteSuccess }: VideoModalProps) {
  const { user } = useAuth();
  const [showVoters, setShowVoters] = useState(false);

  if (!video) return null;

  const canViewVoters = Boolean(
    user && (user.role === 'ADMIN' || user.id === video.uploader.id)
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="card-brutal bg-white w-full max-w-3xl rounded-xl overflow-hidden max-h-[92vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-[#0D0D0D] text-white px-4 py-3 flex items-center justify-between border-b-4 border-[#FFD600]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="bg-[#FFD600] text-[#0D0D0D] font-anton px-2 py-0.5 rounded text-sm shrink-0">
                {video.score > 0 ? `+${video.score}` : video.score} pts
              </span>
              <h2 className="font-display text-sm sm:text-base truncate">{video.title}</h2>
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

          <DesolaVideoPlayer
            src={video.videoUrl}
            poster={video.thumbnailUrl || undefined}
            autoPlay
          />

          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {video.members.map((m) => (
                  <MemberBadge key={m} member={m} size="md" />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/usuario/${encodeURIComponent(video.uploader.username)}`}
                  onClick={onClose}
                  title={`Ver perfil de @${video.uploader.username}`}
                  className="inline-flex items-center gap-1.5 text-xs font-bold bg-neutral-100 hover:bg-[#FFD600] border-2 border-[#0D0D0D] px-2.5 py-1 rounded transition-colors"
                >
                  <User className="w-3.5 h-3.5" />
                  Enviado por @{video.uploader.username}
                </Link>
                {canViewVoters && (
                  <button
                    type="button"
                    onClick={() => setShowVoters(true)}
                    className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-2.5 py-1 rounded text-xs font-bold uppercase inline-flex items-center gap-1"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Ver quem votou
                  </button>
                )}
              </div>
            </div>

            {video.description && (
              <p className="text-sm text-neutral-700 bg-[#FFFDF2] border-2 border-[#0D0D0D]/20 p-3 rounded-lg">
                {video.description}
              </p>
            )}

            <div className="flex items-center justify-between bg-[#FFFDF2] border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2.5">
              <div className="leading-tight">
                <span className="block text-xs font-display uppercase text-[#0D0D0D]">
                  Pontos Gerais
                </span>
                <span className="text-xs font-bold text-neutral-600">
                  {video.totalVotes} {video.totalVotes === 1 ? 'voto' : 'votos'}
                </span>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 font-anton text-lg px-3 py-1 rounded border-2 border-[#0D0D0D] ${
                  video.score > 0
                    ? 'bg-[#FFD600] text-[#0D0D0D]'
                    : video.score < 0
                    ? 'bg-red-600 text-white'
                    : 'bg-neutral-200 text-[#0D0D0D]'
                }`}
              >
                <Trophy className="w-4 h-4" />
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
          </div>
        </div>
      </div>

      <VideoVotersModal
        video={showVoters ? { id: video.id, title: video.title } : null}
        onClose={() => setShowVoters(false)}
      />
    </>
  );
}
