'use client';

import React from 'react';
import { DesolaMember, MEMBER_STYLES } from '@/lib/constants';

interface MemberBadgeProps {
  member: DesolaMember;
  onClick?: (member: DesolaMember) => void;
  size?: 'sm' | 'md';
}

export function MemberBadge({ member, onClick, size = 'sm' }: MemberBadgeProps) {
  const style = MEMBER_STYLES[member] || { bg: '#0D0D0D', text: '#FFD600', initials: member.slice(0, 2) };
  const classes =
    size === 'sm'
      ? 'text-[11px] px-2 py-0.5 gap-1'
      : 'text-xs px-2.5 py-1 gap-1.5';

  const content = (
    <>
      <span
        className="inline-block w-2 h-2 rounded-full border border-current shrink-0"
        style={{ backgroundColor: style.text }}
      />
      <span>{member}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={() => onClick(member)}
        style={{ backgroundColor: style.bg, color: style.text }}
        className={`inline-flex items-center font-bold uppercase tracking-wide border-2 border-[#0D0D0D] rounded shadow-[2px_2px_0px_#0D0D0D] hover:translate-y-[-1px] transition-transform ${classes}`}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      style={{ backgroundColor: style.bg, color: style.text }}
      className={`inline-flex items-center font-bold uppercase tracking-wide border-2 border-[#0D0D0D] rounded ${classes}`}
    >
      {content}
    </span>
  );
}
