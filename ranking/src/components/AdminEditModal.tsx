'use client';

import React, { useEffect, useState } from 'react';
import { Save, X } from 'lucide-react';
import { DESOLA_MEMBERS, DesolaMember } from '@/lib/constants';

export interface EditableVideo {
  id: number;
  title: string;
  description: string | null;
  members: DesolaMember[];
}

export interface AdminVideoRow extends EditableVideo {
  videoUrl: string;
  thumbnailUrl?: string | null;
  uploader: {
    id: number;
    username: string;
    isBanned: boolean;
  };
  uploaderIp: string | null;
  score: number;
  bomCount: number;
  medioCount: number;
  ruimCount: number;
  createdAt: string;
  deletedAt: string | null;
  deletedByUsername: string | null;
}

interface AdminEditModalProps {
  video: EditableVideo | null;
  onClose: () => void;
  onSaved: (updated: {
    id: number;
    title: string;
    description: string | null;
    members: DesolaMember[];
  }) => void;
}

export function AdminEditModal({ video, onClose, onSaved }: AdminEditModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [members, setMembers] = useState<DesolaMember[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (video) {
      setTitle(video.title);
      setDescription(video.description || '');
      setMembers(video.members);
      setError(null);
    }
  }, [video]);

  if (!video) return null;

  const toggleMember = (m: DesolaMember) => {
    setMembers((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (members.length === 0) {
      setError('Selecione pelo menos 1 integrante.');
      return;
    }
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/videos/${video.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          members,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao salvar alterações.');
        return;
      }
      onSaved(data.video);
      onClose();
    } catch {
      setError('Erro de conexão ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="card-brutal bg-white w-full max-w-lg rounded-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0D0D0D] text-white px-5 py-3 flex items-center justify-between border-b-4 border-[#FFD600]">
          <h3 className="font-display text-sm uppercase">Editar Clipe #{video.id}</h3>
          <button type="button" onClick={onClose} className="p-1 hover:bg-neutral-800 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase mb-1">Título *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={120}
              className="w-full border-2 border-[#0D0D0D] rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase mb-1">Descrição (opcional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={1000}
              className="w-full border-2 border-[#0D0D0D] rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase mb-2">
              Integrantes no vídeo * (selecione 1 ou mais)
            </label>
            <div className="flex flex-wrap gap-2">
              {DESOLA_MEMBERS.map((m) => {
                const selected = members.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMember(m)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] transition-all ${
                      selected
                        ? 'bg-[#FFD600] text-[#0D0D0D] shadow-[2px_2px_0px_#0D0D0D]'
                        : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border-2 border-red-600 text-red-700 text-xs font-bold p-2.5 rounded">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold uppercase border-2 border-[#0D0D0D] rounded-md hover:bg-neutral-100"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-4 py-2 text-xs font-display uppercase rounded-md inline-flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
