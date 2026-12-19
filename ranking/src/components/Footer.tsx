import React from 'react';
import { ExternalLink, Scissors } from 'lucide-react';
import { OFFICIAL_LINKS } from '@/lib/constants';

export function Footer() {
  return (
    <footer className="bg-[#0D0D0D] text-white border-t-4 border-[#FFD600] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <img
                src="/images/logo.jpg"
                alt="De Sola"
                className="w-10 h-10 rounded border-2 border-[#FFD600]"
              />
              <div>
                <h3 className="font-display text-lg text-[#FFD600] uppercase">CORTES DE SOLA</h3>
                <p className="text-xs text-neutral-400">Votação da Comunidade &bull; Melhores Momentos</p>
              </div>
            </div>
            <p className="text-sm text-neutral-300 leading-relaxed">
              Envie seu clipe ou momento favorito dos vídeos do De Sola e vote nos melhores: logados
              valem <strong className="text-white">+2 / +1 / -2</strong> e visitantes valem{' '}
              <strong className="text-white">+1 / 0 / -1</strong>. A comunidade decide o ranking!
            </p>
          </div>

          <div>
            <h4 className="font-display text-xs uppercase tracking-wider text-[#FFD600] mb-3 flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5" /> Sistema de Pontuação
            </h4>
            <ul className="space-y-1.5 text-sm text-neutral-300">
              <li>
                <span className="inline-block w-16 font-bold text-green-400">BOM</span>
                <span>+2 pts (logado) / +1 pt (visitante)</span>
              </li>
              <li>
                <span className="inline-block w-16 font-bold text-amber-400">MÉDIO</span>
                <span>+1 pt (logado) / 0 pts (visitante)</span>
              </li>
              <li>
                <span className="inline-block w-16 font-bold text-red-400">RUIM</span>
                <span>-2 pts (logado) / -1 pt (visitante)</span>
              </li>
              <li className="text-xs text-neutral-400 pt-1">
                * Limite de 1 voto por pessoa/dispositivo em cada vídeo.
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-xs uppercase tracking-wider text-[#FFD600] mb-3">
              Canais Oficiais do De Sola
            </h4>
            <div className="flex flex-wrap gap-2">
              {OFFICIAL_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold bg-neutral-900 hover:bg-[#FFD600] text-neutral-200 hover:text-[#0D0D0D] border border-neutral-700 hover:border-[#FFD600] px-2.5 py-1.5 rounded transition-colors"
                >
                  {link.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-neutral-800 mt-8 pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-neutral-500">
          <span className="inline-flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
            <span>Cortes De Sola &bull; Site feito por</span>
            <a
              href="https://tiagonl.dev.br/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-[#FFD600] hover:underline"
            >
              TiagoNL
              <ExternalLink className="w-3 h-3" />
            </a>
          </span>
          <span>Gil &bull; Certezas &bull; Piero &bull; Walace &bull; Capita &bull; VSR &bull; Octavio</span>
        </div>
      </div>
    </footer>
  );
}
