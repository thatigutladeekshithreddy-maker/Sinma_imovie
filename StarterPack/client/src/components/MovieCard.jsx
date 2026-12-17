import React from 'react';
import { Link } from 'react-router-dom';
import { Star, Clock, Bookmark, Ticket, Sparkles } from 'lucide-react';
import Badge from './Badge';
import PosterImage from './PosterImage';
import { formatINR } from '../utils/formatCurrency';

const formatDuration = (mins) => {
  if (!mins) return '2h 0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const TYPE_STYLES = {
  'Sci-Fi Epic': 'bg-cyan-500/20 text-cyan-300 border-cyan-400/30',
  'Action Thriller': 'bg-rose-500/20 text-rose-300 border-rose-400/30',
  Blockbuster: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  Animation: 'bg-violet-500/20 text-violet-300 border-violet-400/30',
  Indie: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  Classic: 'bg-slate-400/20 text-slate-200 border-slate-400/30',
  'Feature Film': 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30'
};

const FORMAT_STYLES = {
  IMAX: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  '4DX': 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
  '3D': 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  'Dolby Atmos': 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  '2D': 'bg-slate-700/70 text-slate-300 border-slate-600/60'
};

const MovieCard = ({
  movie,
  inWatchlist = false,
  onToggleWatchlist,
  onBookClick,
  recommendationReason
}) => {
  const year = movie.releaseDate ? new Date(movie.releaseDate).getFullYear() : '';
  const typeClass = TYPE_STYLES[movie.movieType] || TYPE_STYLES['Feature Film'];
  const isComingSoon = movie.status === 'coming_soon';
  const hasRating = Number(movie.rating) > 0;
  const theatrePrices = (movie.theatres || []).flatMap((t) =>
    (t?.theatre?.sections || []).map((s) => Number(s.price)).filter((p) => p > 0)
  );
  const lowestPrice = theatrePrices.length > 0 ? Math.min(...theatrePrices) : movie.ticketPrice || 150;

  return (
    <div className="group glass rounded-2xl overflow-hidden border border-slate-800/90 hover:border-indigo-500/50 shadow-lg hover:shadow-2xl hover:shadow-indigo-500/15 transition-all duration-300 flex flex-col animate-fade-in-up">
      {/* Poster & Cinematic Hover Overlay */}
      <div className="relative aspect-[2/3] overflow-hidden bg-slate-950 preserve-dark">
        <PosterImage
          src={movie.posterUrl}
          title={movie.title}
          language={movie.language}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/15 to-slate-950/55 pointer-events-none" />

        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-md ${typeClass}`}
            >
              {movie.movieType || 'Feature Film'}
            </span>
            {isComingSoon && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border backdrop-blur-md bg-amber-500/20 text-amber-200 border-amber-400/40">
                Advance Booking
              </span>
            )}
          </div>

          {hasRating && (
            <div className="flex items-center space-x-1 bg-slate-950/80 backdrop-blur-md border border-amber-500/30 px-2 py-1 rounded-full shrink-0">
              <Star size={12} className="text-amber-400 fill-amber-400" />
              <span className="text-xs font-bold text-slate-100">
                {Number(movie.rating).toFixed(1)}
              </span>
            </div>
          )}
        </div>

        {/* Bottom overlay: screening formats & quick actions */}
        <div className="absolute bottom-3 left-3 right-3 space-y-2.5">
          {movie.formats && movie.formats.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {movie.formats.slice(0, 3).map((fmt) => (
                <span
                  key={fmt}
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wide border backdrop-blur-sm ${
                    FORMAT_STYLES[fmt] || FORMAT_STYLES['2D']
                  }`}
                >
                  {fmt}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 opacity-95 sm:opacity-0 sm:translate-y-2 sm:group-hover:opacity-100 sm:group-hover:translate-y-0 transition-all duration-300">
            {onBookClick && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onBookClick(movie);
                }}
                className="btn-primary flex-1 inline-flex items-center justify-center space-x-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold py-2 px-3 rounded-lg shadow-lg shadow-indigo-600/30 transition-colors"
              >
                <Ticket size={13} />
                <span>{isComingSoon ? 'Advance Book' : 'Book Seats'}</span>
              </button>
            )}
            {onToggleWatchlist && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  onToggleWatchlist(movie);
                }}
                title={inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
                className={`p-2 rounded-lg border backdrop-blur-md transition-colors ${
                  inWatchlist
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:border-indigo-400 hover:text-indigo-300'
                }`}
              >
                <Bookmark size={14} className={inWatchlist ? 'fill-emerald-300' : ''} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Card Body — Full Movie Name Below Poster */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <Link
            to={`/movies/${movie._id}`}
            className="text-base font-bold text-slate-100 group-hover:text-indigo-300 transition-colors leading-snug break-words block"
          >
            {movie.title}
          </Link>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 mt-1.5">
            {movie.language && <span>{movie.language}</span>}
            {year && (
              <>
                <span>•</span>
                <span>{year}</span>
              </>
            )}
            <span>•</span>
            <span className="inline-flex items-center space-x-1">
              <Clock size={12} />
              <span>{formatDuration(movie.duration)}</span>
            </span>
            <span>•</span>
            <span className="text-indigo-300 font-semibold">
              From {formatINR(lowestPrice)}
            </span>
          </div>

          {recommendationReason && (
            <div className="mt-2 inline-flex items-center space-x-1 text-[11px] font-medium text-violet-300 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full">
              <Sparkles size={11} />
              <span>{recommendationReason}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {(movie.categories || []).slice(0, 3).map((cat) => (
            <Badge key={cat._id || cat} variant="secondary" className="text-[10px]">
              {cat.name || cat}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MovieCard;
