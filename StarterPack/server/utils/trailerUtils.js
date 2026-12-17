// Server-side helper to validate YouTube or direct MP4 trailer URLs
export const extractYouTubeId = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let id = null;

    if (host === 'youtu.be') {
      id = parsed.pathname.split('/').filter(Boolean)[0] || null;
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (parsed.pathname === '/watch') {
        id = parsed.searchParams.get('v');
      } else if (parsed.pathname.startsWith('/shorts/')) {
        id = parsed.pathname.split('/')[2] || null;
      } else if (parsed.pathname.startsWith('/embed/')) {
        id = parsed.pathname.split('/')[2] || null;
      }
    }

    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
};

export const isValidTrailerUrl = (rawUrl) => {
  if (!rawUrl || !String(rawUrl).trim()) return true;
  const trimmed = String(rawUrl).trim();
  if (extractYouTubeId(trimmed)) return true;
  if (/^\/uploads\/.+\.(mp4|webm|ogg)$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:'].includes(parsed.protocol) && /\.(mp4|webm|ogg)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
};
