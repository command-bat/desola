'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { upload } from '@vercel/blob/client';
import { Check, Film, Lock, Scissors, Trash2, Upload, Users, X } from 'lucide-react';
import { DESOLA_MEMBERS, DesolaMember, MEMBER_STYLES } from '@/lib/constants';
import { sanitizeUploadPathname } from '@/lib/blob';
import { invalidateVideosCache } from '@/lib/client-cache';
import { VideoItem } from '@/types/video';
import { useAuth } from './AuthProvider';
import { DesolaVideoPlayer } from './DesolaVideoPlayer';

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploaded?: (video: VideoItem) => void;
}

export function UploadModal({ isOpen, onClose, onUploaded }: UploadModalProps) {
  const { user, loading: authLoading } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<DesolaMember[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [maxVideoMb, setMaxVideoMb] = useState<number>(150);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    fetch('/api/blob/upload', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const limit = Number(data.maxVideoMb);
        if (Number.isFinite(limit) && limit > 0) {
          setMaxVideoMb(limit);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, user]);

  if (!isOpen) return null;

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setTitle('');
    setDescription('');
    setSelectedMembers([]);
    setVideoFile(null);
    setPreviewUrl(null);
    setUploadProgress(null);
    setError(null);
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleFileChange = (file: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file && file.size > maxVideoMb * 1024 * 1024) {
      setVideoFile(null);
      setPreviewUrl(null);
      setError(`O vídeo excede o limite máximo de ${maxVideoMb} MB.`);
      return;
    }
    setVideoFile(file);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
    setError(null);
  };

  const toggleMember = (m: DesolaMember) => {
    setSelectedMembers((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!videoFile) {
      setError('Selecione um arquivo de vídeo para enviar.');
      return;
    }
    if (title.trim().length < 3) {
      setError('O título é obrigatório e deve ter pelo menos 3 caracteres.');
      return;
    }
    if (selectedMembers.length === 0) {
      setError('Informe obrigatoriamente de quem é este vídeo (pelo menos 1 integrante).');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      let res: Response;

      const checkRes = await fetch('/api/blob/upload', { cache: 'no-store' });
      const checkData = await checkRes.json().catch(() => ({}));
      if (!checkRes.ok) {
        setError(checkData.error || 'Sem permissão para enviar clipes.');
        return;
      }

      const effectiveMaxMb =
        Number(checkData.maxVideoMb) > 0 ? Number(checkData.maxVideoMb) : maxVideoMb;
      setMaxVideoMb(effectiveMaxMb);
      if (videoFile.size > effectiveMaxMb * 1024 * 1024) {
        setError(`O vídeo excede o limite máximo de ${effectiveMaxMb} MB.`);
        return;
      }

      if (checkData.configured) {
        try {
          const blobAccess = checkData.access === 'public' ? 'public' : 'private';
          const safePathname = sanitizeUploadPathname(videoFile.name);

          const blob = await upload(safePathname, videoFile, {
            access: blobAccess,
            handleUploadUrl: '/api/blob/upload',
            multipart: videoFile.size > 5 * 1024 * 1024,
            onUploadProgress: (evt) => {
              setUploadProgress(Math.round(evt.percentage));
            },
          });

          res = await fetch('/api/videos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: title.trim(),
              description: description.trim() || null,
              members: selectedMembers,
              videoUrl: blob.url,
              mimeType: videoFile.type || 'video/mp4',
              fileSize: videoFile.size,
            }),
          });
        } catch (blobErr) {
          const rawMsg = blobErr instanceof Error ? blobErr.message : '';
          if (rawMsg.toLowerCase().includes('client token')) {
            setError(
              'Falha ao obter o token de upload do Vercel Blob. Verifique na Vercel se BLOB_READ_WRITE_TOKEN está ativo no ambiente de Produção, se BLOB_ACCESS corresponde ao tipo do Store (private/public) e se um redeploy foi feito.'
            );
            return;
          }
          throw blobErr;
        }
      } else if (checkData.isVercel) {
        setError(
          'Armazenamento Vercel Blob não configurado. Conecte um Blob Store ao projeto na Vercel e faça um redeploy.'
        );
        return;
      } else {
        const formData = new FormData();
        formData.append('video', videoFile);
        formData.append('title', title.trim());
        if (description.trim()) {
          formData.append('description', description.trim());
        }
        formData.append('members', JSON.stringify(selectedMembers));

        res = await fetch('/api/videos', {
          method: 'POST',
          body: formData,
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao enviar o vídeo.');
        return;
      }

      invalidateVideosCache();
      resetForm();
      window.dispatchEvent(
        new CustomEvent('desola:video-uploaded', { detail: { video: data.video } })
      );
      onUploaded?.(data.video);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'Erro de conexão durante o upload.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="card-brutal bg-white w-full max-w-2xl rounded-xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0D0D0D] text-white px-5 py-3.5 flex items-center justify-between border-b-4 border-[#FFD600] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-[#FFD600] text-[#0D0D0D] p-1.5 rounded border border-[#0D0D0D] shrink-0">
              <Scissors className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base uppercase truncate">
                Enviar Clipe / Momento do De Sola
              </h2>
              {user && (
                <p className="text-[11px] text-neutral-300 truncate">
                  Enviando como <strong className="text-[#FFD600]">@{user.username}</strong>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="p-1.5 rounded hover:bg-neutral-800 text-white disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 sm:p-6">
          {authLoading ? (
            <div className="py-10 text-center font-display text-sm uppercase">
              Verificando sessão...
            </div>
          ) : !user ? (
            <div className="py-6 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FFD600] border-[3px] border-[#0D0D0D] flex items-center justify-center shadow-[3px_3px_0px_#0D0D0D]">
                <Lock className="w-7 h-7 text-[#0D0D0D]" />
              </div>
              <h3 className="font-anton text-2xl uppercase">Entre para Enviar Vídeos</h3>
              <p className="text-sm text-neutral-600 max-w-md mx-auto">
                Para manter os créditos corretos de quem enviou cada corte (ex:{' '}
                <strong>@seu_usuario</strong>), é necessário estar logado na sua conta.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href="/login"
                  onClick={onClose}
                  className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase"
                >
                  Entrar na Conta
                </Link>
                <Link
                  href="/login?tab=register"
                  onClick={onClose}
                  className="btn-brutal bg-white text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase"
                >
                  Criar Conta
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* File Dropzone + Standardized Preview */}
              <div className="space-y-2">
                <label className="block text-xs font-display uppercase">
                  Arquivo de Vídeo * (MP4, WebM, MOV — máx. {maxVideoMb} MB)
                </label>

                {!previewUrl ? (
                  <label className="block border-[3px] border-dashed border-[#0D0D0D] bg-[#FFFDF2] hover:bg-yellow-50 rounded-xl p-6 text-center cursor-pointer transition-colors">
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v,.ogg"
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                    />
                    <Film className="w-9 h-9 mx-auto mb-2 text-[#0D0D0D]" />
                    <p className="font-bold text-sm text-[#0D0D0D]">
                      Clique aqui para selecionar o vídeo
                    </p>
                    <p className="text-xs text-neutral-600 mt-0.5">
                      Formatos aceitos: .mp4, .webm, .mov
                    </p>
                  </label>
                ) : (
                  <div className="space-y-2">
                    <DesolaVideoPlayer
                      src={previewUrl}
                      compactControls
                      className="rounded-lg border-[3px] border-[#0D0D0D]"
                      topOverlay={
                        <div className="bg-gradient-to-b from-black/85 via-black/45 to-transparent px-3 pt-2.5 pb-6 flex items-start justify-between gap-2">
                          <div className="bg-[#0D0D0D]/85 border-2 border-[#0D0D0D] ring-1 ring-white/25 text-white px-2.5 py-1 rounded-md text-[11px] font-bold truncate max-w-[65%]">
                            {videoFile?.name} (
                            {videoFile ? (videoFile.size / (1024 * 1024)).toFixed(2) : '0'} MB)
                          </div>

                          {/* Standardized Top-Right Action Pill */}
                          <div className="pointer-events-auto inline-flex items-center gap-1 bg-[#0D0D0D]/85 backdrop-blur-md border-2 border-[#0D0D0D] ring-1 ring-white/25 rounded-lg p-1 shadow-[2px_2px_0px_#0D0D0D] shrink-0">
                            <button
                              type="button"
                              onClick={() => handleFileChange(null)}
                              disabled={submitting}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold uppercase text-red-400 hover:bg-red-600 hover:text-white active:scale-95 transition-all disabled:opacity-50"
                              title="Remover vídeo selecionado"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Remover</span>
                            </button>
                          </div>
                        </div>
                      }
                    />
                  </div>
                )}
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label htmlFor="modal-video-title" className="block text-xs font-display uppercase">
                  Título do Vídeo * (obrigatório)
                </label>
                <input
                  id="modal-video-title"
                  type="text"
                  required
                  minLength={3}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Gil perdendo a linha na mesa redonda..."
                  className="w-full border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label htmlFor="modal-video-desc" className="block text-xs font-display uppercase">
                  Descrição <span className="text-neutral-500 font-sans normal-case">(opcional)</span>
                </label>
                <textarea
                  id="modal-video-desc"
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Conte o contexto desse momento..."
                  className="w-full border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
                />
              </div>

              {/* Mandatory Members */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-display uppercase flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    De quem é esse vídeo? *
                  </label>
                  <span className="text-xs font-bold text-neutral-600">
                    {selectedMembers.length} selecionado(s)
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DESOLA_MEMBERS.map((member) => {
                    const selected = selectedMembers.includes(member);
                    const style = MEMBER_STYLES[member];
                    return (
                      <button
                        key={member}
                        type="button"
                        onClick={() => toggleMember(member)}
                        style={selected ? { backgroundColor: style.bg, color: style.text } : undefined}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border-2 border-[#0D0D0D] text-xs font-bold uppercase transition-all ${
                          selected
                            ? 'shadow-[3px_3px_0px_#0D0D0D] -translate-y-0.5'
                            : 'bg-neutral-50 text-[#0D0D0D] hover:bg-neutral-100'
                        }`}
                      >
                        <span>{member}</span>
                        {selected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="bg-red-50 border-2 border-red-600 text-red-700 text-sm font-bold p-3 rounded-lg">
                  {error}
                </div>
              )}

              {submitting && uploadProgress !== null && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold uppercase">
                    <span>Enviando vídeo...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-3 bg-neutral-200 border-2 border-[#0D0D0D] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#FFD600] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Standardized Action Footer */}
              <div className="flex items-center justify-end gap-3 pt-2 border-t-2 border-dashed border-[#0D0D0D]/20">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={submitting}
                  className="btn-brutal bg-white text-[#0D0D0D] px-4 py-2.5 rounded-lg text-xs font-display uppercase disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg text-xs font-display uppercase inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  {submitting ? 'Enviando vídeo...' : 'Publicar Vídeo'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
