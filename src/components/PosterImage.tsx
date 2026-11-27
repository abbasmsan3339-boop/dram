import { Film } from 'lucide-react';
import { useState } from 'react';

interface PosterImageProps {
  src: string;
  alt: string;
  title: string;
  className?: string;
}

export function PosterImage({ src, alt, title, className = '' }: PosterImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-black p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Film className="mb-3 h-8 w-8 text-rose-500/80" aria-hidden="true" />
        <span className="font-display text-sm font-bold text-zinc-200">{title}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
      loading="lazy"
    />
  );
}
