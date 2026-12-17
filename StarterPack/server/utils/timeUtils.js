export const CLEANING_GAP_MINUTES = 20;

// Parse "10:30 AM", "02:15 PM", or "14:15" into minutes from midnight (0 - 1439)
export const parseTimeToMinutes = (rawTime) => {
  if (!rawTime || typeof rawTime !== 'string') return null;
  const clean = rawTime.trim().toUpperCase();

  const amPmMatch = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (amPmMatch) {
    let hours = parseInt(amPmMatch[1], 10);
    const mins = parseInt(amPmMatch[2], 10);
    const period = amPmMatch[3];
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    if (period === 'AM') {
      hours = hours === 12 ? 0 : hours;
    } else {
      hours = hours === 12 ? 12 : hours + 12;
    }
    return hours * 60 + mins;
  }

  const h24Match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const hours = parseInt(h24Match[1], 10);
    const mins = parseInt(h24Match[2], 10);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }

  return null;
};

// Format minutes from midnight to canonical 12-hour format like "02:15 PM"
export const formatMinutesTo12h = (totalMinutes) => {
  const normalized = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(normalized / 60);
  const mins = normalized % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
};

// Normalize user-entered showtime string to canonical "hh:mm AM/PM"
export const normalizeShowtime = (rawTime) => {
  const mins = parseTimeToMinutes(rawTime);
  if (mins === null) return String(rawTime || '').trim();
  return formatMinutesTo12h(mins);
};

// Expand inclusive YYYY-MM-DD date range (capped to 60 days for safety)
export const expandDateRange = (startDate, endDate) => {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${(endDate || startDate)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }

  const dates = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 60) {
    const yyyy = cursor.getFullYear();
    const mm = String(cursor.getMonth() + 1).padStart(2, '0');
    const dd = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${yyyy}-${mm}-${dd}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return dates;
};

// Check whether [startA, endA) overlaps [startB, endB)
export const intervalsOverlap = (startA, endA, startB, endB) => {
  return startA < endB && endA > startB;
};

// Get current local YYYY-MM-DD date string
export const getLocalTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

// True once local date/time is at or past show start time + movie duration
export const hasShowEnded = (showDate, showtime, durationMinutes = 120) => {
  if (!showDate) return false;
  const todayStr = getLocalTodayStr();
  if (showDate < todayStr) return true;
  if (showDate > todayStr) return false;

  const startMins = parseTimeToMinutes(showtime);
  if (startMins === null) return false;

  const dur = Math.max(Number(durationMinutes) || 120, 1);
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return nowMins >= startMins + dur;
};
