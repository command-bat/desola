'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { upload } from '@vercel/blob/client';
import { Check, Film, Lock, Scissors, Upload, Users } from 'lucide-react';
import { DESOLA_MEMBERS, DesolaMember, MEMBER_STYLES } from '@/lib/constants';
import { sanitizeUploadPathname } from '@/lib/blob';
import { invalidateVideosCache } from '@/lib/client-cache';
import { useAuth } from '@/components/AuthProvider';

export default function UploadPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<DesolaMember[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (file: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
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
        // Fallback para armazenamento local quando sem BLOB_READ_WRITE_TOKEN em dev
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
      router.push('/');
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg || 'Erro de conexão durante o upload.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center font-display uppercase">
        Verificando sessão...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="card-brutal bg-white rounded-xl p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FFD600] border-[3px] border-[#0D0D0D] flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#0D0D0D]" />
          </div>
          <h1 className="font-anton text-3xl uppercase">Entre para Enviar Vídeos</h1>
          <p className="text-sm text-neutral-600">
            Para manter os créditos corretos de quem enviou cada corte (ex: <strong>@seu_usuario</strong>),
            é necessário estar logado na sua conta.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/login?next=/upload"
              className="btn-brutal bg-[#FFD600] text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase"
            >
              Entrar na Conta
            </Link>
            <Link
              href="/login?tab=register&next=/upload"
              className="btn-brutal bg-white text-[#0D0D0D] px-5 py-2.5 rounded-lg font-display text-sm uppercase"
            >
              Criar Conta
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <div className="card-brutal bg-white rounded-xl overflow-hidden">
        <div className="bg-halftone-yellow border-b-[3px] border-[#0D0D0D] p-6">
          <div className="inline-flex items-center gap-1.5 bg-[#0D0D0D] text-[#FFD600] px-2.5 py-0.5 rounded font-display text-xs uppercase mb-2">
            <Scissors className="w-3.5 h-3.5" /> Novo Clipe
          </div>
          <h1 className="font-anton text-3xl uppercase text-[#0D0D0D]">
            Enviar Clipe / Momento do De Sola
          </h1>
          <p className="text-sm font-medium text-[#0D0D0D]/80 mt-1">
            Enviando como <strong>@{user.username}</strong> &bull; Aparecerá na tela inicial para a comunidade votar.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* File Dropzone */}
          <div className="space-y-2">
            <label className="block text-xs font-display uppercase">
              Arquivo de Vídeo * (MP4, WebM, MOV — máx. 150 MB)
            </label>
            <label className="block border-[3px] border-dashed border-[#0D0D0D] bg-[#FFFDF2] hover:bg-yellow-50 rounded-xl p-6 text-center cursor-pointer transition-colors">
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.webm,.mov,.m4v,.ogg"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
              <Film className="w-9 h-9 mx-auto mb-2 text-[#0D0D0D]" />
              {videoFile ? (
                <div className="space-y-1">
                  <p className="font-bold text-sm text-[#0D0D0D]">{videoFile.name}</p>
                  <p className="text-xs text-neutral-600">
                    {(videoFile.size / (1024 * 1024)).toFixed(2)} MB — Clique para trocar
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold text-sm text-[#0D0D0D]">
                    Clique aqui para selecionar o vídeo
                  </p>
                  <p className="text-xs text-neutral-600">Formatos aceitos: .mp4, .webm, .mov</p>
                </div>
              )}
            </label>

            {previewUrl && (
              <div className="aspect-video bg-black rounded-lg overflow-hidden border-2 border-[#0D0D0D] mt-3">
                <video src={previewUrl} controls className="w-full h-full object-contain" />
              </div>
            )}
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <label htmlFor="video-title" className="block text-xs font-display uppercase">
              Título do Vídeo * (obrigatório)
            </label>
            <input
              id="video-title"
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
            <label htmlFor="video-desc" className="block text-xs font-display uppercase">
              Descrição <span className="text-neutral-500 font-sans normal-case">(opcional)</span>
            </label>
            <textarea
              id="video-desc"
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Conte o contexto desse momento..."
              className="w-full border-2 border-[#0D0D0D] rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
            />
          </div>

          {/* Mandatory Members */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-display uppercase flex items-center gap-1.5">
                <Users className="w-4 h-4" />
                De quem é esse vídeo? * (obrigatório, pode marcar mais de um)
              </label>
              <span className="text-xs font-bold text-neutral-600">
                {selectedMembers.length} selecionado(s)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {DESOLA_MEMBERS.map((member) => {
                const selected = selectedMembers.includes(member);
                const style = MEMBER_STYLES[member];
                return (
                  <button
                    key={member}
                    type="button"
                    onClick={() => toggleMember(member)}
                    style={selected ? { backgroundColor: style.bg, color: style.text } : undefined}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-lg border-2 border-[#0D0D0D] text-xs font-bold uppercase transition-all ${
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

          <button
            type="submit"
            disabled={submitting}
            className="btn-brutal w-full bg-[#FFD600] text-[#0D0D0D] py-3 rounded-lg font-display text-sm uppercase inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {submitting ? 'Enviando vídeo...' : 'Publicar Vídeo'}
          </button>
        </form>
      </div>
    </div>
  );
}
