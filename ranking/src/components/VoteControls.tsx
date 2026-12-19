'use client';

import React, { useState } from 'react';
import { MinusCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { VoteType } from '@/lib/constants';

interface VoteControlsProps {
  videoId: number;
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  userVote: VoteType | null;
  onVoted?: (update: {
    score: number;
    bomCount: number;
    medioCount: number;
    ruimCount: number;
    totalVotes: number;
    userVote: VoteType;
  }) => void;
}

export function VoteControls({
  videoId,
  bomCount,
  medioCount,
  ruimCount,
  userVote,
  onVoted,
}: VoteControlsProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleVote = async (voteType: VoteType) => {
    if (submitting || userVote) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/videos/${videoId}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voteType }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Não foi possível registrar o voto.');
        if (data.userVote && onVoted) {
          onVoted({
            score: data.score ?? 0,
            bomCount,
            medioCount,
            ruimCount,
            totalVotes: bomCount + medioCount + ruimCount,
            userVote: data.userVote,
          });
        }
        return;
      }

      if (onVoted) {
        onVoted({
          score: data.score,
          bomCount: data.bomCount,
          medioCount: data.medioCount,
          ruimCount: data.ruimCount,
          totalVotes: data.totalVotes,
          userVote: data.userVote,
        });
      }
    } catch {
      setErrorMsg('Erro de conexão ao votar.');
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = Boolean(userVote) || submitting;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleVote('BOM')}
          className={`btn-brutal flex flex-col items-center justify-center py-2 px-1.5 rounded-md text-xs font-bold ${
            userVote === 'BOM'
              ? 'bg-green-600 text-white ring-2 ring-[#0D0D0D]'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed shadow-none'
              : 'bg-green-50 hover:bg-green-500 hover:text-white text-green-900'
          }`}
          title="Bom (+2 pontos)"
        >
          <div className="flex items-center gap-1">
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>BOM</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">+2 pts ({bomCount})</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleVote('MEDIO')}
          className={`btn-brutal flex flex-col items-center justify-center py-2 px-1.5 rounded-md text-xs font-bold ${
            userVote === 'MEDIO'
              ? 'bg-amber-500 text-[#0D0D0D] ring-2 ring-[#0D0D0D]'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed shadow-none'
              : 'bg-amber-50 hover:bg-amber-400 text-amber-900'
          }`}
          title="Médio (+1 ponto)"
        >
          <div className="flex items-center gap-1">
            <MinusCircle className="w-3.5 h-3.5" />
            <span>MÉDIO</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">+1 pt ({medioCount})</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => handleVote('RUIM')}
          className={`btn-brutal flex flex-col items-center justify-center py-2 px-1.5 rounded-md text-xs font-bold ${
            userVote === 'RUIM'
              ? 'bg-red-600 text-white ring-2 ring-[#0D0D0D]'
              : userVote
              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed shadow-none'
              : 'bg-red-50 hover:bg-red-600 hover:text-white text-red-900'
          }`}
          title="Ruim (-2 pontos)"
        >
          <div className="flex items-center gap-1">
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>RUIM</span>
          </div>
          <span className="text-[10px] opacity-80 font-normal">-2 pts ({ruimCount})</span>
        </button>
      </div>

      {userVote && (
        <p className="text-[11px] font-bold text-neutral-600 text-center">
          Você votou: <span className="uppercase text-[#0D0D0D]">{userVote}</span>
        </p>
      )}
      {errorMsg && (
        <p className="text-[11px] font-bold text-red-600 text-center">{errorMsg}</p>
      )}
    </div>
  );
}
