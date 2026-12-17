import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Calendar, Ticket, UserCheck, Loader2 } from 'lucide-react';
import { movieService } from '../services/movieService';
import SearchBar from './SearchBar';
import PosterImage from './PosterImage';
import Badge from './Badge';

const MovieSearchDropdown = ({
  value,
  onChange,
  onSearch,
  onBookMovie,
  placeholder = 'Search movies, actors, directors, genres, keywords...',
  className = '',
  align = 'right'
}) => {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const itemRefs = useRef([]);
  const requestSeqRef = useRef(0);

  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmed = String(value || '').trim();

  // Debounced live search: waits 300ms after typing before querying the API
  useEffect(() => {
    if (!trimmed) {
      requestSeqRef.current += 1;
      setResults([]);
      setSearching(false);
      setHasSearched(false);
      setIsOpen(false);
      setActiveIndex(-1);
      return undefined;
    }

    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setSearching(true);
    setIsOpen(true);

    const timer = setTimeout(async () => {
      try {
        const res = await movieService.getMovies({ search: trimmed, limit: 6 });
        if (requestSeqRef.current !== seq) return;
        const items = (res.data?.items || []).slice(0, 6);
        setResults(items);
        setHasSearched(true);
        setActiveIndex(-1);
      } catch {
        if (requestSeqRef.current !== seq) return;
        setResults([]);
        setHasSearched(true);
      } finally {
        if (requestSeqRef.current === seq) {
          setSearching(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [trimmed]);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handleMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleGlobalKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, []);

  // Scroll highlighted result into view on arrow navigation
  useEffect(() => {
    if (activeIndex >= 0 && itemRefs.current[activeIndex]) {
      itemRefs.current[activeIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const handleOpenDetails = (movie) => {
    setIsOpen(false);
    navigate(`/movies/${movie._id}`);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      return;
    }

    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handleOpenDetails(results[activeIndex]);
    }
  };

  const getMatchingActor = (movie) => {
    if (!trimmed || !Array.isArray(movie.cast)) return '';
    const q = trimmed.toLowerCase();
    const matched = movie.cast
      .map((c) => c?.name)
      .filter((name) => name && name.toLowerCase().includes(q));
    return matched.slice(0, 2).join(', ');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <SearchBar
        value={value}
        onChange={onChange}
        onSearch={(val) => {
          setIsOpen(false);
          if (onSearch) onSearch(val);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (trimmed) setIsOpen(true);
        }}
        placeholder={placeholder}
        className="w-full"
        inputProps={{
          'aria-expanded': isOpen,
          'aria-autocomplete': 'list',
          role: 'combobox'
        }}
      />

      {isOpen && trimmed && (
        <div
          className={`absolute top-full mt-2 z-50 w-full sm:w-[460px] max-w-[calc(100vw-2rem)] ${
            align === 'left' ? 'left-0' : 'right-0'
          } rounded-2xl border border-[#EFE3D6] dark:border-slate-700 bg-[#FFFBF7] dark:bg-slate-900 shadow-2xl overflow-hidden animate-fade-in-up`}
        >
          <div className="max-h-[420px] overflow-y-auto divide-y divide-[#EFE3D6] dark:divide-slate-800">
            {searching ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Loader2 size={15} className="animate-spin text-indigo-500" />
                <span>Searching Sinma...</span>
              </div>
            ) : hasSearched && results.length === 0 ? (
              <div className="py-8 px-4 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
                No movies found
              </div>
            ) : (
              results.map((movie, idx) => {
                const isActive = idx === activeIndex;
                const matchedActor = getMatchingActor(movie);
                const isComingSoon = movie.status === 'coming_soon';
                const formattedRelease = movie.releaseDate
                  ? new Date(movie.releaseDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })
                  : '';

                return (
                  <div
                    key={movie._id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isActive}
                    onClick={() => handleOpenDetails(movie)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`p-3 flex items-center gap-3 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#EFE3FA]/80 dark:bg-indigo-600/20'
                        : 'hover:bg-[#FBF5EF] dark:hover:bg-slate-800/70'
                    }`}
                  >
                    {/* Small Poster */}
                    <div className="w-12 h-16 rounded-lg overflow-hidden bg-slate-950 border border-[#EFE3D6] dark:border-slate-700 shrink-0 preserve-dark">
                      <PosterImage
                        src={movie.posterUrl}
                        title={movie.title}
                        language={movie.language}
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {/* Metadata */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-bold text-[#15132B] dark:text-slate-100 truncate">
                          {movie.title}
                        </h4>
                        <Badge
                          variant={isComingSoon ? 'warning' : 'success'}
                          className="text-[9px] px-1.5 py-0"
                        >
                          {isComingSoon ? 'Coming Soon' : 'Now Showing'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#4B4A63] dark:text-slate-400">
                        {movie.language && <span className="font-semibold">{movie.language}</span>}
                        {movie.duration && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={10} />
                            {movie.duration} min
                          </span>
                        )}
                        {formattedRelease && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={10} />
                            {formattedRelease}
                          </span>
                        )}
                      </div>

                      {movie.categories?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {movie.categories.slice(0, 3).map((cat) => (
                            <span
                              key={cat._id || cat.name || cat}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-[#FBF5EF] dark:bg-slate-800 border border-[#EFE3D6] dark:border-slate-700 text-[#4B4A63] dark:text-slate-300"
                            >
                              {cat.name || cat}
                            </span>
                          ))}
                        </div>
                      )}

                      {matchedActor && (
                        <p className="text-[11px] text-indigo-600 dark:text-indigo-300 font-semibold flex items-center gap-1 truncate">
                          <UserCheck size={11} className="shrink-0" />
                          <span className="truncate">Actor: {matchedActor}</span>
                        </p>
                      )}
                    </div>

                    {/* Book Action */}
                    {onBookMovie && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsOpen(false);
                          onBookMovie(movie);
                        }}
                        className="btn-primary shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm transition-colors"
                      >
                        <Ticket size={12} />
                        <span>Book</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default MovieSearchDropdown;
