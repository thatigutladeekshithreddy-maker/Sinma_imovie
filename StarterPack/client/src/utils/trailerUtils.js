// Extract the 11-character YouTube video ID from watch, youtu.be, shorts, or embed URLs
export const extractYouTubeId = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let id = null;

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      id = seg || null;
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

    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return id;
    }
    return null;
  } catch {
    return null;
  }
};

// Check if URL is a direct MP4/WebM/Ogg video link
export const isDirectVideoUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  if (/^\/uploads\/.+\.(mp4|webm|ogg)$/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    return /\.(mp4|webm|ogg)$/i.test(parsed.pathname);
  } catch {
    return false;
  }
};

// Validate optional trailer URL field (accepts empty, valid YouTube link, or direct MP4/video URL)
export const validateTrailerUrl = (rawUrl) => {
  if (!rawUrl || !String(rawUrl).trim()) {
    return { valid: true, type: 'none', youtubeId: null };
  }

  const youtubeId = extractYouTubeId(rawUrl);
  if (youtubeId) {
    return { valid: true, type: 'youtube', youtubeId };
  }

  if (isDirectVideoUrl(rawUrl)) {
    return { valid: true, type: 'mp4', youtubeId: null };
  }

  return {
    valid: false,
    type: 'invalid',
    youtubeId: null,
    message:
      'Invalid trailer link. Use youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, youtube.com/embed/, or a direct .mp4 URL.'
  };
};

// Build YouTube embed URL with autoplay, mute toggle, loop, and playsinline
export const buildYouTubeEmbedUrl = (videoId, { muted = true } = {}) => {
  if (!videoId) return '';
  const muteFlag = muted ? 1 : 0;
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=${muteFlag}&loop=1&playlist=${videoId}&playsinline=1`;
};
