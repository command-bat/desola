import { DESOLA_MEMBERS, DesolaMember, VOTE_POINTS, VoteType } from './constants';

export function validateUsername(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Usuário inválido.' };
  }
  const value = raw.trim();
  if (value.length < 3 || value.length > 24) {
    return { ok: false, error: 'O usuário deve ter entre 3 e 24 caracteres.' };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(value)) {
    return { ok: false, error: 'Use apenas letras, números, ".", "_" ou "-".' };
  }
  return { ok: true, value };
}

export function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length < 6) {
    return { ok: false, error: 'A senha deve ter pelo menos 6 caracteres.' };
  }
  if (raw.length > 100) {
    return { ok: false, error: 'Senha muito longa.' };
  }
  return { ok: true, value: raw };
}

export function validateTitle(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Título é obrigatório.' };
  }
  const value = raw.trim();
  if (value.length < 3) {
    return { ok: false, error: 'O título deve ter pelo menos 3 caracteres.' };
  }
  if (value.length > 120) {
    return { ok: false, error: 'O título deve ter no máximo 120 caracteres.' };
  }
  return { ok: true, value };
}

export function validateDescription(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Descrição inválida.' };
  }
  const value = raw.trim();
  if (!value) {
    return { ok: true, value: null };
  }
  if (value.length > 1000) {
    return { ok: false, error: 'A descrição deve ter no máximo 1000 caracteres.' };
  }
  return { ok: true, value };
}

export function validateMembers(raw: unknown): { ok: true; value: DesolaMember[] } | { ok: false; error: string } {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      } else {
        list = [raw];
      }
    } catch {
      list = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const validSet = new Set<string>(DESOLA_MEMBERS);
  const unique: DesolaMember[] = [];
  for (const item of list) {
    if (typeof item === 'string' && validSet.has(item)) {
      const member = item as DesolaMember;
      if (!unique.includes(member)) {
        unique.push(member);
      }
    } else {
      return { ok: false, error: `Integrante inválido: ${String(item)}.` };
    }
  }

  if (unique.length === 0) {
    return { ok: false, error: 'Selecione pelo menos 1 integrante do De Sola.' };
  }

  return { ok: true, value: unique };
}

export function validateVoteType(raw: unknown): { ok: true; value: VoteType } | { ok: false; error: string } {
  if (typeof raw === 'string' && raw in VOTE_POINTS) {
    return { ok: true, value: raw as VoteType };
  }
  return { ok: false, error: 'Tipo de voto inválido. Use BOM, MEDIO ou RUIM.' };
}

export function validateIpAddress(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Endereço IP inválido.' };
  }
  const ip = raw.trim();
  if (!ip) {
    return { ok: false, error: 'Endereço IP é obrigatório.' };
  }
  const ipv4Regex = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
  const ipv6Regex = /^[0-9a-fA-F:]{2,45}$/;
  if (!ipv4Regex.test(ip) && !ipv6Regex.test(ip)) {
    return { ok: false, error: 'Formato de IP inválido.' };
  }
  return { ok: true, value: ip };
}
