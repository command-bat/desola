'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Crown, Play, Trophy, User } from 'lucide-react';
import { DESOLA_MEMBERS, VoteType } from '@/lib/constants';
import { VideoItem } from '@/types/video';
import { MemberBadge } from '@/components/MemberBadge';
import { VideoModal } from '@/components/VideoModal';

interface MemberStat {
  member: string;
  videoCount: number;
  totalScore: number;
}

export default function RankingPage() {
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [memberStats, setMemberStats] = useState<MemberStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);

  const loadRanking = useCallback(async () => {
    setLoading(true);
    try {
      const qs = memberFilter !== 'all' ? `?member=${encodeURIComponent(memberFilter)}` : '';
      const res = await fetch(`/api/ranking${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setVideos(data.videos || []);
        setMemberStats(data.memberStats || []);
      }
    } finally {
      setLoading(false);
    }
  }, [memberFilter]);

  useEffect(() => {
    loadRanking();
  }, [loadRanking]);

  const handleVoteSuccess = (
    videoId: number,
    update: {
      score: number;
      bomCount: number;
      medioCount: number;
      ruimCount: number;
      totalVotes: number;
      userVote: VoteType;
    }
  ) => {
    setVideos((prev) => {
      const updated = prev.map((v) => (v.id === videoId ? { ...v, ...update } : v));
      return [...updated]
        .sort((a, b) => b.score - a.score || b.bomCount - a.bomCount)
        .map((v, idx) => ({ ...v, rank: idx + 1 }));
    });
    setSelectedVideo((prev) =>
      prev && prev.id === videoId ? { ...prev, ...update } : prev
    );
  };

  const top3 = videos.slice(0, 3);
  const rest = videos.slice(3);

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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header */}
      <div className="card-brutal bg-halftone-yellow rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 bg-[#0D0D0D] text-[#FFD600] px-2.5 py-0.5 rounded font-display text-xs uppercase">
            <Trophy className="w-3.5 h-3.5" /> Hall da Fama De Sola
          </div>
          <h1 className="font-anton text-3xl sm:text-4xl uppercase text-[#0D0D0D]">
            Ranking dos Melhores Vídeos
          </h1>
          <p className="text-sm font-medium text-[#0D0D0D]/80">
            Pontuação em tempo real baseada nos votos da comunidade: Bom (+2), Médio (+1), Ruim (-2).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setMemberFilter('all')}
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
              onClick={() => setMemberFilter(m)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                memberFilter === m ? 'bg-[#0D0D0D] text-[#FFD600]' : 'bg-white text-[#0D0D0D]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card-brutal bg-white rounded-xl p-10 text-center font-display uppercase">
          Carregando ranking...
        </div>
      ) : videos.length === 0 ? (
        <div className="card-brutal bg-white rounded-xl p-10 text-center">
          <p className="font-display text-lg uppercase">Nenhum vídeo neste filtro ainda.</p>
        </div>
      ) : (
        <>
          {/* Pódio Top 3 */}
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

          {/* Tabela completa #4+ */}
          {rest.length > 0 && (
            <section className="card-brutal bg-white rounded-xl overflow-hidden">
              <div className="bg-[#0D0D0D] text-white px-5 py-3 border-b-[3px] border-[#0D0D0D]">
                <h2 className="font-display text-sm uppercase">Classificação Geral</h2>
              </div>
              <div className="divide-y-2 divide-[#0D0D0D]/15">
                {rest.map((video) => (
                  <div
                    key={video.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFFDF2] transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div className="font-anton text-2xl w-10 text-center text-[#0D0D0D] shrink-0">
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
              onClick={() => setMemberFilter(item.member)}
              className="btn-brutal bg-[#FFFDF2] hover:bg-[#FFD600] rounded-lg p-3 text-left transition-colors"
            >
              <div className="font-display text-sm uppercase">{item.member}</div>
              <div className="font-anton text-2xl mt-1">
                {item.totalScore > 0 ? `+${item.totalScore}` : item.totalScore} pts
              </div>
              <div className="text-[11px] font-bold text-neutral-600">
                {item.videoCount} {item.videoCount === 1 ? 'vídeo' : 'vídeos'}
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
