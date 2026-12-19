import type { DesolaMember, VoteType } from '@/lib/constants';

export interface VoteUpdate {
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  totalVotes: number;
  userVote: VoteType | null;
  deltaTotalVotes?: number;
}

export interface VideoItem {
  id: number;
  title: string;
  description: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  members: DesolaMember[];
  uploader: {
    id: number;
    username: string;
  };
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  totalVotes: number;
  userVote: VoteType | null;
  createdAt: string;
  rank?: number;
}
