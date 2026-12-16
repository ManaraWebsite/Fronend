// مدة فيديو بالثواني كما تُعرض للزوار وفي لوحة التحكم: 84 ← «1:24»
export const formatDuration = (seconds) => {
  const total = Math.round(Number(seconds) || 0);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};
