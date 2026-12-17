import React from 'react';
import { Lock, Sofa, Crown } from 'lucide-react';
import { formatINR } from '../utils/formatCurrency';

// Renders a theatre's dynamic Silver / Gold / Couple seat map (interactive or read-only for Admin)
const TheatreSeatMap = ({
  theatre,
  selectedFormat = '2D',
  occupiedSeats = [],
  bookedInfoMap = {},
  selectedSeats = [],
  onToggleSeat,
  readOnly = false,
  compact = false,
  legendPosition = 'bottom'
}) => {
  if (!theatre || !Array.isArray(theatre.sections) || theatre.sections.length === 0) {
    return (
      <div className="text-center py-8 text-sm text-slate-400">
        No seat layout configured for this theatre.
      </div>
    );
  }

  const imaxSurcharge = selectedFormat === 'IMAX' ? 100 : 0;

  const getSectionTheme = (sec) => {
    const lower = sec.name.toLowerCase();
    if (sec.type === 'couple' || lower.includes('couple')) {
      return {
        headerText: 'text-[#BE185D] dark:text-pink-300',
        availClass:
          'bg-[#FBCFE8] border-[#DB2777] text-[#831843] hover:bg-[#F9A8D4] dark:bg-pink-500/15 dark:border-pink-400/55 dark:text-pink-200 hover:scale-105 dark:hover:bg-pink-500/25 shadow-[0_0_8px_rgba(244,114,182,0.16)]',
        legendBox: 'bg-[#FBCFE8] border-[#DB2777] dark:bg-pink-500/25 dark:border-pink-400/70'
      };
    }
    if (lower.includes('gold') || lower.includes('vip') || lower.includes('premium')) {
      return {
        headerText: 'text-[#B45309] dark:text-yellow-300',
        availClass:
          'bg-[#FEF08A] border-[#D97706] text-[#78350F] hover:bg-[#FDE047] dark:bg-yellow-500/15 dark:border-yellow-400/55 dark:text-yellow-200 hover:scale-110 dark:hover:bg-yellow-500/25 shadow-[0_0_8px_rgba(250,204,21,0.14)]',
        legendBox: 'bg-[#FEF08A] border-[#D97706] dark:bg-yellow-500/25 dark:border-yellow-400/70'
      };
    }
    return {
      headerText: 'text-[#4B4A63] dark:text-slate-300',
      availClass:
        'bg-[#E5E7EB] border-[#9CA3AF] text-[#15132B] hover:bg-[#D1D5DB] hover:border-[#5B2FD1] dark:bg-slate-700/75 dark:border-slate-500/75 dark:text-slate-200 hover:scale-110 dark:hover:border-indigo-400 dark:hover:text-white',
      legendBox: 'bg-[#E5E7EB] border-[#9CA3AF] dark:bg-slate-700 dark:border-slate-400/80'
    };
  };

  const legendBlock = (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-300 ${
        legendPosition === 'top'
          ? 'pb-3 border-b border-slate-200 dark:border-slate-800/80'
          : 'pt-3 border-t border-slate-800/80'
      }`}
    >
      {theatre.sections.map((sec) => {
        const theme = getSectionTheme(sec);
        return (
          <span key={sec.name} className="flex items-center space-x-1.5">
            <span
              className={`${
                sec.type === 'couple' ? 'w-6' : 'w-4'
              } h-4 rounded-t border inline-block ${theme.legendBox}`}
            />
            <span className="font-medium">
              {sec.name} ({formatINR(sec.price + imaxSurcharge)}
              {sec.type === 'couple' ? '/sofa' : ''})
            </span>
          </span>
        );
      })}
      {!readOnly && (
        <span className="flex items-center space-x-1.5">
          <span className="w-4 h-4 rounded-t bg-indigo-500 border border-indigo-200 inline-block" />
          <span>Selected</span>
        </span>
      )}
      <span className="flex items-center space-x-1.5">
        <span className="w-4 h-4 rounded-t bg-[#DC2626] dark:bg-red-900/80 border border-[#B91C1C] dark:border-red-500/80 inline-flex items-center justify-center text-[#FFFBF7] dark:text-red-200">
          <Lock size={9} />
        </span>
        <span className="text-[#C62828] dark:text-red-300 font-medium">Booked</span>
      </span>
    </div>
  );

  return (
    <div className={compact ? 'space-y-3.5' : 'space-y-5'}>
      {/* Curved Cinema Screen */}
      <div className="max-w-md mx-auto pt-1 pb-1 text-center">
        <div className="h-2.5 w-full bg-gradient-to-r from-indigo-500 via-sky-400 to-indigo-500 cinema-screen-curve animate-screen-glow" />
        <p className="text-[10px] uppercase tracking-[0.26em] text-sky-600 dark:text-sky-300/85 font-semibold mt-1.5">
          Screen This Way {selectedFormat ? `• ${selectedFormat}` : ''}
        </p>
      </div>

      {legendPosition === 'top' && legendBlock}

      {/* Scrollable Sections Container for Mobile; Fits Desktop cleanly in compact mode */}
      <div className="overflow-x-auto pb-1.5">
        <div className={`${compact ? 'space-y-3 px-1' : 'space-y-5 px-2'} min-w-max mx-auto`}>
          {theatre.sections.map((sec) => {
            const theme = getSectionTheme(sec);
            const effectivePrice = sec.price + imaxSurcharge;
            const isCouple = sec.type === 'couple';
            const aisleAfter = Math.floor(sec.seatsPerRow / 2);

            const seatSizeClass = compact
              ? isCouple
                ? sec.seatsPerRow > 12
                  ? 'w-[36px] h-[25px] text-[8px] px-0.5'
                  : 'w-11 h-7 text-[9px] px-1'
                : 'w-[24px] h-[24px] text-[8.5px]'
              : isCouple
              ? 'w-12 sm:w-14 h-8 text-[10px]'
              : 'w-7 sm:w-8 h-7 sm:h-8 text-[10px]';

            return (
              <div key={sec.name} className={compact ? 'space-y-1.5' : 'space-y-2'}>
                <div className="flex items-center justify-center gap-2 text-[11px]">
                  <span className={`font-extrabold uppercase tracking-wider ${theme.headerText}`}>
                    {sec.name}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-300 font-semibold">
                    {formatINR(effectivePrice)} {isCouple ? 'per sofa (2 seats)' : 'per seat'}
                  </span>
                </div>

                <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
                  {(sec.rowLabels || []).map((rowLabel) => (
                    <div
                      key={rowLabel}
                      className={`flex items-center justify-center ${compact ? 'gap-1' : 'gap-1.5'}`}
                    >
                      <span
                        className={`${
                          compact ? 'w-5 text-[10px]' : 'w-6 text-[11px]'
                        } font-bold text-slate-500 text-right pr-0.5 flex items-center justify-end gap-0.5 shrink-0`}
                      >
                        {isCouple && <Crown size={9} className="text-pink-400" />}
                        {rowLabel}
                      </span>

                      <div className={`flex items-center ${compact ? 'gap-[3px]' : 'gap-1'}`}>
                        {Array.from({ length: sec.seatsPerRow }, (_, idx) => {
                          const seatNum = idx + 1;
                          const seatId = `${rowLabel}${seatNum}`;
                          const isBooked = occupiedSeats.includes(seatId);
                          const isSelected = selectedSeats.includes(seatId);
                          const bookingInfo = bookedInfoMap[seatId];

                          return (
                            <React.Fragment key={seatId}>
                              {idx === aisleAfter && (
                                <div className={compact ? 'w-3 sm:w-4' : 'w-4 sm:w-6'} />
                              )}
                              <button
                                type="button"
                                disabled={readOnly || isBooked}
                                onClick={() => !readOnly && onToggleSeat && onToggleSeat(seatId)}
                                title={
                                  isBooked
                                    ? bookingInfo
                                      ? `${seatId} (${sec.name}) — Booked by ${bookingInfo.userName} (${bookingInfo.bookingId})`
                                      : `${seatId} — Booked`
                                    : `${seatId} — ${sec.name} (${formatINR(effectivePrice)}${
                                        isCouple ? ', 2 seats' : ''
                                      })`
                                }
                                className={`${seatSizeClass} rounded-t-md rounded-b-sm font-bold border transition-all duration-150 flex items-center justify-center gap-0.5 shrink-0 ${
                                  isBooked
                                    ? 'bg-[#DC2626] border-[#B91C1C] text-[#FFFBF7] dark:bg-red-900/75 dark:border-red-500/80 dark:text-red-200 cursor-not-allowed shadow-[0_0_8px_rgba(239,68,68,0.22)]'
                                    : isSelected
                                    ? 'animate-seat-pop bg-[#5B2FD1] border-[#4320A8] dark:bg-indigo-500 dark:border-indigo-200 text-[#FFFBF7] shadow-lg shadow-indigo-500/40'
                                    : readOnly
                                    ? `${theme.availClass} cursor-default`
                                    : theme.availClass
                                }`}
                              >
                                {isBooked ? (
                                  <Lock size={compact ? 9 : 10} />
                                ) : isCouple ? (
                                  <>
                                    <Sofa size={compact ? 9 : 11} />
                                    <span>{seatId}</span>
                                  </>
                                ) : (
                                  seatId
                                )}
                              </button>
                            </React.Fragment>
                          );
                        })}
                      </div>

                      <span
                        className={`${
                          compact ? 'w-5 text-[10px]' : 'w-6 text-[11px]'
                        } font-bold text-slate-500 pl-0.5 shrink-0`}
                      >
                        {rowLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {legendPosition !== 'top' && legendBlock}
    </div>
  );
};

export default TheatreSeatMap;
