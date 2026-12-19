'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { MinusCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { AUTH_VOTE_POINTS, GUEST_VOTE_POINTS, VoteType } from '@/lib/constants';
import { broadcastVoteUpdate, clearVotePending, markVotePending } from '@/lib/client-cache';
import { getDeviceHash } from '@/lib/device';
import { useAuth } from './AuthProvider';
import { VoteUpdate } from '@/types/video';

interface VoteControlsProps {
  videoId: number;
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  userVote: VoteType | null;
  compact?: boolean;
  onVoted?: (update: VoteUpdate) => void;
}

export function VoteControls({
  videoId,
  score,
  bomCount,
  medioCount,
  ruimCount,
  userVote,
  compact = false,
  onVoted,
}: VoteControlsProps) {
  const { user } = useAuth();
  const isLogged = Boolean(user);
  const weights = isLogged ? AUTH_VOTE_POINTS : GUEST_VOTE_POINTS;

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const buildOptimisticUpdate = (nextType: VoteType): VoteUpdate => {
    const prevScore = score;
    let nextBom = bomCount;
    let nextMedio = medioCount;
    let nextRuim = ruimCount;
    let nextScore = prevScore;
    let nextUserVote: VoteType | null = nextType;
    let deltaTotalVotes = 0;

    const decPrev = (t: VoteType) => {
      if (t === 'BOM') nextBom = Math.max(0, nextBom - 1);
      else if (t === 'MEDIO') nextMedio = Math.max(0, nextMedio - 1);
      else nextRuim = Math.max(0, nextRuim - 1);
    };

    const incNext = (t: VoteType) => {
      if (t === 'BOM') nextBom++;
      else if (t === 'MEDIO') nextMedio++;
      else nextRuim++;
    };

    if (!userVote) {
      incNext(nextType);
      nextScore += weights[nextType];
      deltaTotalVotes = 1;
    } else if (userVote === nextType) {
      decPrev(userVote);
      nextScore -= weights[userVote];
      nextUserVote = null;
      deltaTotalVotes = -1;
    } else {
      decPrev(userVote);
      incNext(nextType);
      nextScore += weights[nextType] - weights[userVote];
      deltaTotalVotes = 0;
    }

    return {
      score: nextScore,
      bomCount: nextBom,
      medioCount: nextMedio,
      ruimCount: nextRuim,
      totalVotes: nextBom + nextMedio + nextRuim,
      userVote: nextUserVote,
      deltaTotalVotes,
    };
  };

  const handleVote = async (voteType: VoteType) => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    markVotePending(videoId);

    const snapshot: VoteUpdate = {
      score,
      bomCount,
      medioCount,
      ruimCount,
      totalVotes: bomCount + medioCount + ruimCount,
      userVote,
      deltaTotalVotes: 0,
    };

    const optimistic = buildOptimisticUpdate(voteType);
    onVoted?.(optimistic);

    try {
      const deviceHash = await getDeviceHash();
      const res = await fetch(`/api/videos/${videoId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voteType, deviceHash }),
      });

      const data = await res.json();
      if (!res.ok) {
        onVoted?.({ ...snapshot, deltaTotalVotes: -(optimistic.deltaTotalVotes ?? 0) });
        setErrorMsg(data.error || 'Não foi possível registrar o voto.');
        return;
      }

      const serverUpdate: VoteUpdate = {
        score: data.score,
        bomCount: data.bomCount,
        medioCount: data.medioCount,
        ruimCount: data.ruimCount,
        totalVotes: data.totalVotes,
        userVote: data.userVote ?? null,
        deltaTotalVotes: (data.deltaTotalVotes ?? 0) - (optimistic.deltaTotalVotes ?? 0),
      };
      onVoted?.(serverUpdate);

      broadcastVoteUpdate(videoId, {
        ...serverUpdate,
        deltaTotalVotes: data.deltaTotalVotes ?? 0,
      });
    } catch {
      onVoted?.({ ...snapshot, deltaTotalVotes: -(optimistic.deltaTotalVotes ?? 0) });
      setErrorMsg('Erro de conexão ao votar.');
    } finally {
      clearVotePending(videoId);
      setSubmitting(false);
    }
  };

  return (
    <div>
      <div
        className={`grid grid-cols-3 transition-all duration-300 ease-out ${
          compact ? 'gap-1.5' : 'gap-2'
        }`}
      >
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleVote('BOM')}
          className={`btn-brutal flex flex-col items-center justify-center transition-[padding] duration-300 ease-out ${
            compact ? 'py-1.5 px-1' : 'py-2 px-1.5'
          } rounded-md text-xs font-bold cursor-pointer ${
            userVote === 'BOM'
              ? 'bg-green-600 text-white ring-2 ring-[#0D0D0D] hover:bg-green-700'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 hover:bg-green-500 hover:text-white'
              : 'bg-green-50 hover:bg-green-500 hover:text-white text-green-900'
          }`}
          title={
            userVote === 'BOM'
              ? 'Clique para remover seu voto'
              : `Bom (+${weights.BOM} ${weights.BOM === 1 ? 'ponto' : 'pontos'})`
          }
        >
          <div className="flex items-center gap-1">
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>BOM</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">
            +{weights.BOM} {weights.BOM === 1 ? 'pt' : 'pts'} ({bomCount})
          </span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleVote('MEDIO')}
          className={`btn-brutal flex flex-col items-center justify-center ${
            compact ? 'py-1.5 px-1' : 'py-2 px-1.5'
          } rounded-md text-xs font-bold cursor-pointer ${
            userVote === 'MEDIO'
              ? 'bg-amber-500 text-[#0D0D0D] ring-2 ring-[#0D0D0D] hover:bg-amber-600'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 hover:bg-amber-400 hover:text-amber-900'
              : 'bg-amber-50 hover:bg-amber-400 text-amber-900'
          }`}
          title={
            userVote === 'MEDIO'
              ? 'Clique para remover seu voto'
              : `Médio (${weights.MEDIO > 0 ? `+${weights.MEDIO} ponto` : '0 pontos'})`
          }
        >
          <div className="flex items-center gap-1">
            <MinusCircle className="w-3.5 h-3.5" />
            <span>MÉDIO</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">
            {weights.MEDIO > 0 ? `+${weights.MEDIO} pt` : '0 pts'} ({medioCount})
          </span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleVote('RUIM')}
          className={`btn-brutal flex flex-col items-center justify-center ${
            compact ? 'py-1.5 px-1' : 'py-2 px-1.5'
          } rounded-md text-xs font-bold cursor-pointer ${
            userVote === 'RUIM'
              ? 'bg-red-600 text-white ring-2 ring-[#0D0D0D] hover:bg-red-700'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 hover:bg-red-600 hover:text-white'
              : 'bg-red-50 hover:bg-red-600 hover:text-white text-red-900'
          }`}
          title={
            userVote === 'RUIM'
              ? 'Clique para remover seu voto'
              : `Ruim (${weights.RUIM} ${weights.RUIM === -1 ? 'ponto' : 'pontos'})`
          }
        >
          <div className="flex items-center gap-1">
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>RUIM</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">
            {weights.RUIM} {weights.RUIM === -1 ? 'pt' : 'pts'} ({ruimCount})
          </span>
        </button>
      </div>

      <div
        aria-hidden={compact}
        className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${
          compact ? 'grid-rows-[0fr] opacity-0 mt-0 pointer-events-none' : 'grid-rows-[1fr] opacity-100 mt-2'
        }`}
      >
        <div className="overflow-hidden space-y-1">
          {userVote && (
            <p className="text-[11px] font-bold text-neutral-600 text-center">
              Você votou: <span className="uppercase text-[#0D0D0D]">{userVote}</span>{' '}
              <span className="font-normal">(clique novamente para remover)</span>
            </p>
          )}
          {!isLogged && (
            <p className="text-[10px] text-neutral-500 text-center">
              Visitante (+1 / 0 / -1) &middot;{' '}
              <Link href="/login" className="font-bold underline hover:text-[#0D0D0D]">
                Entre na conta
              </Link>{' '}
              para valer +2 / +1 / -2
            </p>
          )}
        </div>
      </div>
      {errorMsg && (
        <p className="text-[11px] font-bold text-red-600 text-center mt-1.5">{errorMsg}</p>
      )}
    </div>
  );
}
