// Tells the app the date and time: the real ones, or pretend ones in test mode.
export function realDay(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function createClock() {
  let pretendDay = null;
  let pretendMinutes = null; // minutes after midnight
  const today = () => pretendDay ?? realDay();
  return {
    today,
    now() {
      const real = new Date();
      const [year, month, date] = today().split('-').map(Number);
      const minutes = pretendMinutes ?? real.getHours() * 60 + real.getMinutes();
      return new Date(year, month - 1, date, 0, minutes);
    },
    pretendToBe(day) { pretendDay = day; },
    pretendTime(minutes) { pretendMinutes = minutes; }, // null means the real time
  };
}
