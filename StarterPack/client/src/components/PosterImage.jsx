import React, { useState, useEffect } from 'react';
import { Film } from 'lucide-react';

// Renders a movie poster/banner or a clean dark placeholder showing the full movie name if missing
const PosterImage = ({
  src,
  title,
  language,
  className = 'w-full h-full object-cover',
  compact = false
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!hasError && src) {
    return (
      <img
        src={src}
        alt={title || 'Movie poster'}
        onError={() => setHasError(true)}
        className={className}
      />
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-slate-900 via-indigo-950/80 to-slate-950 text-center border border-slate-800/60 select-none preserve-dark">
      <div className={`rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 mb-2 ${compact ? 'p-1.5' : 'p-2.5'}`}>
        <Film size={compact ? 16 : 24} />
      </div>
      <span
        className={`font-extrabold text-slate-100 leading-snug break-words max-w-full ${
          compact ? 'text-[11px]' : 'text-sm sm:text-base px-2'
        }`}
      >
        {title || 'Untitled Movie'}
      </span>
      {!compact && language && (
        <span className="text-[11px] uppercase tracking-widest text-indigo-300/80 mt-1.5 font-semibold">
          {language}
        </span>
      )}
    </div>
  );
};

export default PosterImage;
