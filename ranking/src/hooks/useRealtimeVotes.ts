'use client';

import { useEffect, useRef } from 'react';
import { isVotePending, type ScoreSnapshot } from '@/lib/client-cache';
import { getDeviceHash } from '@/lib/device';
import type { VoteUpdate } from '@/types/video';

export interface RealtimeScoresPayload {
  scores: Record<number, ScoreSnapshot>;
  deletedIds: number[];
  stats?: {
    totalVideos: number;
    totalVotes: number;
    topVideoTitle: string | null;
  };
  memberStats?: Array<{
    member: string;
    videoCount: number;
    totalScore: number;
  }>;
}

interface UseRealtimeVotesOptions {
  videoIdsKey: string;
  includeStats?: boolean;
  includeMemberStats?: boolean;
  intervalMs?: number;
  onSync: (payload: RealtimeScoresPayload) => void;
  onBroadcastVote?: (videoId: number, update: VoteUpdate) => void;
}

export function useRealtimeVotes({
  videoIdsKey,
  includeStats = false,
  includeMemberStats = false,
  intervalMs = 5000,
  onSync,
  onBroadcastVote,
}: UseRealtimeVotesOptions) {
  const onSyncRef = useRef(onSync);
  const onBroadcastRef = useRef(onBroadcastVote);
  const inFlightRef = useRef(false);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    onBroadcastRef.current = onBroadcastVote;
  }, [onBroadcastVote]);

  useEffect(() => {
    if (!videoIdsKey && !includeStats && !includeMemberStats) return;

    let cancelled = false;

    const syncNow = async () => {
      if (cancelled || inFlightRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }

      inFlightRef.current = true;
      try {
        const params = new URLSearchParams();
        if (videoIdsKey) params.set('ids', videoIdsKey);
        if (includeStats) params.set('includeStats', '1');
        if (includeMemberStats) params.set('includeMemberStats', '1');

        const deviceHash = await getDeviceHash();
        const res = await fetch(`/api/videos/scores?${params.toString()}`, {
          cache: 'no-store',
          headers: deviceHash ? { 'x-desola-device': deviceHash } : undefined,
        });
        if (!res.ok || cancelled) return;

        const data = (await res.json()) as RealtimeScoresPayload;
        if (!cancelled) {
          const filteredScores: Record<number, ScoreSnapshot> = {};
          for (const [idStr, snap] of Object.entries(data.scores || {})) {
            const id = Number(idStr);
            if (!isVotePending(id)) {
              filteredScores[id] = snap;
            }
          }
          onSyncRef.current({ ...data, scores: filteredScores });
        }
      } catch {
        // Falha silenciosa de polling; tenta novamente no próximo ciclo
      } finally {
        inFlightRef.current = false;
      }
    };

    // Sync imediato ao montar ou mudar os IDs visíveis (revalida cache local)
    syncNow();

    const timer = window.setInterval(syncNow, intervalMs);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('desola-votes');
        channel.onmessage = (event) => {
          const msg = event.data;
          if (msg?.type === 'vote-updated' && typeof msg.videoId === 'number' && msg.update) {
            onBroadcastRef.current?.(msg.videoId, msg.update as VoteUpdate);
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      channel?.close();
    };
  }, [videoIdsKey, includeStats, includeMemberStats, intervalMs]);
}
