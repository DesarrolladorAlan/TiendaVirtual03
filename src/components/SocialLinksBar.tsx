import React from 'react';
import {
  safeExternalUrl,
  SOCIAL_NETWORK_FIELDS,
  type EmisorConfig,
  type SocialNetworkKey,
} from '../types';

interface SocialLinksBarProps {
  emisor: EmisorConfig | null;
}

const SocialIcon: React.FC<{ network: SocialNetworkKey }> = ({ network }) => {
  switch (network) {
    case 'facebookUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.2-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.5v3h2.8v8h3.2Z" />
        </svg>
      );
    case 'instagramUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
        </svg>
      );
    case 'tiktokUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M19.6 7.4a4.9 4.9 0 0 1-3.1-1.1 4.9 4.9 0 0 1-1.7-3.3h-3.1v12.5a2.6 2.6 0 1 1-1.8-2.5V9.9a5.7 5.7 0 1 0 4.9 5.6V9.2a8 8 0 0 0 4.8 1.6V7.4Z" />
        </svg>
      );
    case 'youtubeUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15.1V8.9l5.2 3.1L10 15.1Z" />
        </svg>
      );
    case 'xUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
          <path d="M18.2 2h3.1l-6.8 7.8 8 10.6h-6.3l-4.9-6.4-5.6 6.4H2.6l7.3-8.3L2.2 2h6.4l4.4 5.9L18.2 2Zm-1.1 16.5h1.7L7.6 3.8H5.8l11.3 14.7Z" />
        </svg>
      );
    case 'linkedinUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M6.5 8.5H3.3V20h3.2V8.5ZM4.9 3.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8ZM20.7 13.4c0-3.2-1.7-5.1-4.5-5.1a3.9 3.9 0 0 0-3.5 1.9V8.5H9.6V20h3.2v-6.1c0-1.6.8-2.6 2.2-2.6s2.1.9 2.1 2.6V20h3.6v-6.6Z" />
        </svg>
      );
    case 'pinterestUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M12.2 2a9.9 9.9 0 0 0-3.6 19.1c0-.8 0-1.8.2-2.6l1.3-5.4s-.3-.6-.3-1.6c0-1.5.9-2.6 1.9-2.6.9 0 1.4.7 1.4 1.5 0 .9-.6 2.3-.9 3.6-.3 1.1.5 2 1.6 2 1.9 0 3.2-2.4 3.2-5.3 0-2.2-1.5-3.8-4.2-3.8a4.7 4.7 0 0 0-4.9 4.7c0 .9.3 1.5.7 2 .2.2.2.3.1.6l-.2.9c-.1.3-.3.4-.6.3-1.6-.7-2.4-2.4-2.4-4.3 0-3.2 2.7-7 8-7 4.3 0 7.1 3.1 7.1 6.5 0 4.4-2.5 7.7-6.1 7.7-1.2 0-2.4-.7-2.8-1.4l-.8 3c-.3 1-.8 2-1.3 2.7.9.3 2 .4 3.1.4A10 10 0 1 0 12.2 2Z" />
        </svg>
      );
    case 'telegramUrl':
      return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
          <path d="M21.8 4.4a.9.9 0 0 0-.9-.1L3.1 11.4a.8.8 0 0 0 .1 1.5l4.4 1.4 1.7 5.2a.8.8 0 0 0 1.3.3l2.6-2.5 4.4 3.2a.9.9 0 0 0 1.4-.5l2.9-14.7a.9.9 0 0 0-.1-.9Zm-4.2 3.4-7.4 6.7-.3 3.2-1.1-3.4 8.8-6.5Z" />
        </svg>
      );
  }
};

export const SocialLinksBar: React.FC<SocialLinksBarProps> = ({ emisor }) => {
  if (!emisor) return null;

  const activeLinks = SOCIAL_NETWORK_FIELDS.map((field) => ({
    ...field,
    href: safeExternalUrl(emisor[field.key]),
  })).filter((item): item is { key: SocialNetworkKey; label: string; placeholder: string; href: string } =>
    Boolean(item.href)
  );

  if (activeLinks.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-2" aria-label="Redes sociales">
      {activeLinks.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          title={item.label}
          aria-label={`Visitar ${item.label}`}
          className="w-8 h-8 rounded-lg border border-slate-200 bg-[#FAF9F7] text-slate-600 hover:text-white hover:bg-slate-900 hover:border-slate-900 inline-flex items-center justify-center transition-colors"
        >
          <SocialIcon network={item.key} />
        </a>
      ))}
    </div>
  );
};
