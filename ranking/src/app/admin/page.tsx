'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  Edit3,
  Film,
  Globe,
  Play,
  PlusCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { AdminEditModal, AdminVideoRow } from '@/components/AdminEditModal';
import { DesolaVideoPlayer } from '@/components/DesolaVideoPlayer';
import { MemberBadge } from '@/components/MemberBadge';
import { VideoVotersModal } from '@/components/VideoVotersModal';
import { invalidateVideosCache } from '@/lib/client-cache';

interface AdminUserRow {
  id: number;
  username: string;
  role: 'USER' | 'ADMIN';
  isBanned: boolean;
  banReason: string | null;
  bannedAt: string | null;
  lastIp: string | null;
  createdAt: string;
  videoCount: number;
}

interface BannedIpRow {
  id: number;
  ipAddress: string;
  reason: string | null;
  createdAt: string;
  bannedBy: string | null;
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<'videos' | 'users' | 'ips'>('videos');
  const [videoFilter, setVideoFilter] = useState<'all' | 'active' | 'deleted'>('all');
  const [previewVideo, setPreviewVideo] = useState<AdminVideoRow | null>(null);

  const [videos, setVideos] = useState<AdminVideoRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [bannedIps, setBannedIps] = useState<BannedIpRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingVideo, setEditingVideo] = useState<AdminVideoRow | null>(null);
  const [votersVideo, setVotersVideo] = useState<{ id: number; title: string } | null>(null);
  const [newIp, setNewIp] = useState('');
  const [newIpReason, setNewIpReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, uRes, ipRes] = await Promise.all([
        fetch('/api/admin/videos', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/banned-ips', { cache: 'no-store' }),
      ]);

      if (vRes.ok) {
        const d = await vRes.json();
        setVideos(d.videos || []);
      }
      if (uRes.ok) {
        const d = await uRes.json();
        setUsers(d.users || []);
      }
      if (ipRes.ok) {
        const d = await ipRes.json();
        setBannedIps(d.bannedIps || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'ADMIN') {
      loadAll();
    }
  }, [user, loadAll]);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleDeleteVideo = async (video: AdminVideoRow, permanent = false) => {
    const confirmMsg = permanent
      ? `EXCLUIR DEFINITIVAMENTE o vídeo "${video.title}"? O arquivo e os votos serão apagados para sempre.`
      : `Excluir o vídeo "${video.title}" da tela pública? (Ele continuará visível aqui no Admin.)`;
    if (!window.confirm(confirmMsg)) return;

    const url = permanent
      ? `/api/admin/videos/${video.id}?permanent=true`
      : `/api/admin/videos/${video.id}`;
    const res = await fetch(url, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      showMsg('err', data.error || 'Erro ao excluir vídeo.');
      return;
    }
    showMsg(
      'ok',
      permanent
        ? 'Vídeo apagado definitivamente.'
        : 'Vídeo excluído da tela pública (mantido no arquivo do Admin).'
    );
    invalidateVideosCache();
    loadAll();
  };

  const handleRestoreVideo = async (video: AdminVideoRow) => {
    const res = await fetch(`/api/admin/videos/${video.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ restore: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      showMsg('err', data.error || 'Erro ao restaurar vídeo.');
      return;
    }
    showMsg('ok', `Vídeo "${video.title}" restaurado para a tela pública.`);
    invalidateVideosCache();
    loadAll();
  };

  const handleBanUser = async (userId: number, username: string) => {
    const reason = window.prompt(`Motivo para banir o login @${username} (opcional):`) ?? '';
    const res = await fetch(`/api/admin/users/${userId}/ban`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      showMsg('err', data.error || 'Erro ao banir usuário.');
      return;
    }
    showMsg('ok', `Usuário @${username} banido por login.`);
    loadAll();
  };

  const handleUnbanUser = async (userId: number, username: string) => {
    const res = await fetch(`/api/admin/users/${userId}/ban`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      showMsg('err', data.error || 'Erro ao desbanir usuário.');
      return;
    }
    showMsg('ok', `Usuário @${username} desbanido.`);
    loadAll();
  };

  const handleBanIp = async (ipAddress: string, defaultReason = '') => {
    const reason =
      defaultReason ||
      (window.prompt(`Motivo para banir o IP ${ipAddress} (opcional):`) ?? '');
    const res = await fetch('/api/admin/banned-ips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ipAddress, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      showMsg('err', data.error || 'Erro ao banir IP.');
      return;
    }
    showMsg('ok', `IP ${ipAddress} banido com sucesso.`);
    loadAll();
  };

  const handleManualBanIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIp.trim()) return;
    await handleBanIp(newIp.trim(), newIpReason.trim());
    setNewIp('');
    setNewIpReason('');
  };

  const handleUnbanIp = async (banId: number, ipAddress: string) => {
    const res = await fetch(`/api/admin/banned-ips/${banId}`, { method: 'DELETE' });
    if (!res.ok) {
      showMsg('err', 'Erro ao desbanir IP.');
      return;
    }
    showMsg('ok', `IP ${ipAddress} removido da lista de banidos.`);
    loadAll();
  };

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 text-center font-display uppercase">
        Carregando...
      </div>
    );
  }

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="card-brutal bg-white rounded-xl p-8 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 mx-auto text-red-600" />
          <h1 className="font-anton text-3xl uppercase">Acesso Restrito</h1>
          <p className="text-sm text-neutral-600">
            Esta área é exclusiva para administradores do Cortes De Sola.
          </p>
          <Link
            href={user ? '/' : '/login?next=/admin'}
            className="btn-brutal inline-block bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-xs uppercase"
          >
            {user ? 'Voltar ao Início' : 'Entrar como Admin'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="card-brutal bg-[#0D0D0D] text-white rounded-xl p-6 border-[#0D0D0D] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 bg-[#FFD600] text-[#0D0D0D] px-2.5 py-0.5 rounded font-display text-xs uppercase mb-2">
            <ShieldAlert className="w-3.5 h-3.5" /> Painel Administrativo
          </span>
          <h1 className="font-anton text-3xl uppercase">Moderação De Sola</h1>
          <p className="text-xs text-neutral-300 mt-1">
            Edite ou remova vídeos, bana usuários por login ou bloqueie endereços IP.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('videos')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display uppercase inline-flex items-center gap-1.5 border-2 ${
              tab === 'videos'
                ? 'bg-[#FFD600] text-[#0D0D0D] border-[#FFD600]'
                : 'bg-neutral-900 text-white border-neutral-700 hover:border-[#FFD600]'
            }`}
          >
            <Film className="w-4 h-4" /> Vídeos ({videos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display uppercase inline-flex items-center gap-1.5 border-2 ${
              tab === 'users'
                ? 'bg-[#FFD600] text-[#0D0D0D] border-[#FFD600]'
                : 'bg-neutral-900 text-white border-neutral-700 hover:border-[#FFD600]'
            }`}
          >
            <Users className="w-4 h-4" /> Usuários ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ips')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display uppercase inline-flex items-center gap-1.5 border-2 ${
              tab === 'ips'
                ? 'bg-[#FFD600] text-[#0D0D0D] border-[#FFD600]'
                : 'bg-neutral-900 text-white border-neutral-700 hover:border-[#FFD600]'
            }`}
          >
            <Globe className="w-4 h-4" /> IPs Banidos ({bannedIps.length})
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`border-2 rounded-lg p-3 text-sm font-bold ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-600 text-green-800'
              : 'bg-red-50 border-red-600 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="card-brutal bg-white rounded-xl p-10 text-center font-display uppercase">
          Carregando dados administrativos...
        </div>
      ) : tab === 'videos' ? (
        <div className="space-y-4">
          {(() => {
            const deletedCount = videos.filter((v) => Boolean(v.deletedAt)).length;
            const activeCount = videos.length - deletedCount;
            const filteredVideos = videos.filter((v) => {
              if (videoFilter === 'active') return !v.deletedAt;
              if (videoFilter === 'deleted') return Boolean(v.deletedAt);
              return true;
            });

            return (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setVideoFilter('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                      videoFilter === 'all' ? 'bg-[#0D0D0D] text-[#FFD600]' : 'bg-white text-[#0D0D0D]'
                    }`}
                  >
                    Todos ({videos.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoFilter('active')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                      videoFilter === 'active' ? 'bg-[#FFD600] text-[#0D0D0D]' : 'bg-white text-[#0D0D0D]'
                    }`}
                  >
                    Ativos ({activeCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoFilter('deleted')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase border-2 border-[#0D0D0D] ${
                      videoFilter === 'deleted' ? 'bg-red-600 text-white' : 'bg-white text-red-700'
                    }`}
                  >
                    Excluídos ({deletedCount})
                  </button>
                </div>

                <div className="card-brutal bg-white rounded-xl overflow-hidden">
                  <div className="divide-y-2 divide-[#0D0D0D]/15">
                    {filteredVideos.length === 0 ? (
                      <div className="p-8 text-center text-sm text-neutral-500">
                        Nenhum vídeo nesta visualização.
                      </div>
                    ) : (
                      filteredVideos.map((v) => {
                        const isDeleted = Boolean(v.deletedAt);
                        return (
                          <div
                            key={v.id}
                            className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                              isDeleted ? 'bg-red-50/50 hover:bg-red-50' : 'hover:bg-[#FFFDF2]'
                            }`}
                          >
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-anton text-sm bg-[#FFD600] border-2 border-[#0D0D0D] px-2 py-0.5 rounded">
                                  {v.score > 0 ? `+${v.score}` : v.score} pts
                                </span>
                                {isDeleted && (
                                  <span className="font-display text-[10px] uppercase bg-red-600 text-white border-2 border-[#0D0D0D] px-2 py-0.5 rounded">
                                    EXCLUÍDO
                                  </span>
                                )}
                                <h3 className="font-display text-sm sm:text-base">{v.title}</h3>
                              </div>
                              {v.description && (
                                <p className="text-xs text-neutral-600 line-clamp-1">{v.description}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5">
                                {v.members.map((m) => (
                                  <MemberBadge key={m} member={m} size="sm" />
                                ))}
                              </div>
                              <div className="text-xs text-neutral-600 flex flex-wrap gap-3 pt-0.5">
                                <span>
                                  Enviado por{' '}
                                  <Link
                                    href={`/usuario/${encodeURIComponent(v.uploader.username)}`}
                                    className="font-bold text-[#0D0D0D] hover:underline"
                                  >
                                    @{v.uploader.username}
                                  </Link>
                                  {v.uploader.isBanned && (
                                    <span className="ml-1 text-red-600 font-bold">(BANIDO)</span>
                                  )}
                                </span>
                                {v.uploaderIp && (
                                  <span>
                                    IP: <code className="bg-neutral-200 px-1 rounded">{v.uploaderIp}</code>
                                  </span>
                                )}
                                <span>
                                  Votos: {v.bomCount} Bom / {v.medioCount} Médio / {v.ruimCount} Ruim
                                </span>
                                {isDeleted && v.deletedAt && (
                                  <span className="text-red-700 font-bold">
                                    Excluído {v.deletedByUsername ? `por @${v.deletedByUsername}` : ''} em{' '}
                                    {new Date(v.deletedAt).toLocaleString('pt-BR')}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewVideo(v)}
                                className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                              >
                                <Play className="w-3.5 h-3.5" /> Assistir
                              </button>
                              <button
                                type="button"
                                onClick={() => setVotersVideo({ id: v.id, title: v.title })}
                                className="btn-brutal bg-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                              >
                                <Users className="w-3.5 h-3.5" /> Votos
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingVideo(v)}
                                className="btn-brutal bg-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Editar
                              </button>
                              {isDeleted ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleRestoreVideo(v)}
                                    className="btn-brutal bg-green-600 text-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Restaurar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVideo(v, true)}
                                    className="btn-brutal bg-red-700 text-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" /> Apagar Definitivo
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVideo(v, false)}
                                  className="btn-brutal bg-red-600 text-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Excluir
                                </button>
                              )}
                              {v.uploader.id !== user.id && !v.uploader.isBanned && (
                                <button
                                  type="button"
                                  onClick={() => handleBanUser(v.uploader.id, v.uploader.username)}
                                  className="btn-brutal bg-amber-400 text-[#0D0D0D] px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                                >
                                  <Ban className="w-3.5 h-3.5" /> Banir Login
                                </button>
                              )}
                              {v.uploaderIp && (
                                <button
                                  type="button"
                                  onClick={() => handleBanIp(v.uploaderIp!)}
                                  className="btn-brutal bg-[#0D0D0D] text-white px-3 py-1.5 rounded-md text-xs font-bold uppercase inline-flex items-center gap-1"
                                >
                                  <Globe className="w-3.5 h-3.5" /> Banir IP
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      ) : tab === 'users' ? (
        <div className="card-brutal bg-white rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#0D0D0D] text-white text-xs font-display uppercase">
                <th className="p-3.5">ID</th>
                <th className="p-3.5">Usuário</th>
                <th className="p-3.5">Perfil</th>
                <th className="p-3.5">Vídeos</th>
                <th className="p-3.5">Último IP</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#FFFDF2]">
                  <td className="p-3.5 font-anton text-sm text-neutral-600">#{u.id}</td>
                  <td className="p-3.5 font-bold">
                    <Link
                      href={`/usuario/${encodeURIComponent(u.username)}`}
                      className="hover:underline"
                    >
                      @{u.username}
                    </Link>
                  </td>
                  <td className="p-3.5">
                    <span
                      className={`text-[10px] font-display px-2 py-0.5 rounded border border-[#0D0D0D] ${
                        u.role === 'ADMIN' ? 'bg-[#FFD600]' : 'bg-neutral-100'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="p-3.5">{u.videoCount}</td>
                  <td className="p-3.5">
                    {u.lastIp ? (
                      <code className="bg-neutral-100 px-1.5 py-0.5 rounded text-xs">
                        {u.lastIp}
                      </code>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="p-3.5">
                    {u.isBanned ? (
                      <div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded">
                          <Ban className="w-3 h-3" /> Banido
                        </span>
                        {u.banReason && (
                          <p className="text-[11px] text-neutral-500 mt-0.5">{u.banReason}</p>
                        )}
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded">
                        <ShieldCheck className="w-3 h-3" /> Ativo
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex flex-wrap gap-2 justify-end">
                      {u.role !== 'ADMIN' &&
                        (u.isBanned ? (
                          <button
                            type="button"
                            onClick={() => handleUnbanUser(u.id, u.username)}
                            className="btn-brutal bg-green-600 text-white px-2.5 py-1 rounded text-xs font-bold uppercase"
                          >
                            Desbanir
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBanUser(u.id, u.username)}
                            className="btn-brutal bg-red-600 text-white px-2.5 py-1 rounded text-xs font-bold uppercase"
                          >
                            Banir Login
                          </button>
                        ))}
                      {u.lastIp && u.role !== 'ADMIN' && (
                        <button
                          type="button"
                          onClick={() => handleBanIp(u.lastIp!)}
                          className="btn-brutal bg-[#0D0D0D] text-white px-2.5 py-1 rounded text-xs font-bold uppercase"
                        >
                          Banir IP
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Form Banir IP */}
          <form
            onSubmit={handleManualBanIp}
            className="card-brutal bg-white rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-end"
          >
            <div className="flex-1 w-full">
              <label className="block text-xs font-display uppercase mb-1">
                Endereço IP para banir *
              </label>
              <input
                type="text"
                required
                value={newIp}
                onChange={(e) => setNewIp(e.target.value)}
                placeholder="Ex: 192.168.1.50"
                className="w-full border-2 border-[#0D0D0D] rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1 w-full">
              <label className="block text-xs font-display uppercase mb-1">
                Motivo (opcional)
              </label>
              <input
                type="text"
                value={newIpReason}
                onChange={(e) => setNewIpReason(e.target.value)}
                placeholder="Ex: Spam de votos / upload impróprio"
                className="w-full border-2 border-[#0D0D0D] rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="btn-brutal bg-red-600 text-white px-4 py-2 rounded-lg text-xs font-display uppercase inline-flex items-center gap-1.5 shrink-0"
            >
              <PlusCircle className="w-4 h-4" /> Banir IP
            </button>
          </form>

          {/* Lista IPs Banidos */}
          <div className="card-brutal bg-white rounded-xl overflow-hidden">
            {bannedIps.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">
                Nenhum endereço IP banido no momento.
              </div>
            ) : (
              <div className="divide-y divide-neutral-200">
                {bannedIps.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono font-bold text-sm">{item.ipAddress}</div>
                      <div className="text-xs text-neutral-600">
                        {item.reason ? `Motivo: ${item.reason}` : 'Sem motivo informado'}
                        {item.bannedBy ? ` • Por @${item.bannedBy}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleUnbanIp(item.id, item.ipAddress)}
                      className="btn-brutal bg-green-600 text-white px-3 py-1.5 rounded text-xs font-bold uppercase"
                    >
                      Desbanir IP
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <AdminEditModal
        video={editingVideo}
        onClose={() => setEditingVideo(null)}
        onSaved={() => {
          showMsg('ok', 'Informações do vídeo atualizadas.');
          invalidateVideosCache();
          loadAll();
        }}
      />

      {previewVideo && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewVideo(null)}
        >
          <div
            className="card-brutal bg-white w-full max-w-2xl rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0D0D0D] text-white px-4 py-3 flex items-center justify-between border-b-4 border-[#FFD600]">
              <div className="flex items-center gap-2 min-w-0">
                {previewVideo.deletedAt && (
                  <span className="bg-red-600 text-white text-[10px] font-display px-2 py-0.5 rounded uppercase shrink-0">
                    EXCLUÍDO
                  </span>
                )}
                <h3 className="font-display text-sm truncate">{previewVideo.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="text-xs font-bold uppercase px-2 py-1 hover:bg-neutral-800 rounded"
              >
                Fechar
              </button>
            </div>
            <DesolaVideoPlayer
              src={previewVideo.videoUrl}
              poster={previewVideo.thumbnailUrl || undefined}
              autoPlay
            />
          </div>
        </div>
      )}

      <VideoVotersModal
        video={votersVideo}
        onClose={() => setVotersVideo(null)}
      />
    </div>
  );
}
