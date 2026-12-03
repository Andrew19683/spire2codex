export function adjustedWinRate(wins: number, runs: number) {
  return (wins + 1) / (runs + 2);
}

export function rankCharacters<T extends { wins: number; attempts: number }>(rows: T[]) {
  const ranked = [...rows].sort((a, b) =>
    Number(b.attempts > 0) - Number(a.attempts > 0) ||
    adjustedWinRate(b.wins, b.attempts) - adjustedWinRate(a.wins, a.attempts) ||
    b.attempts - a.attempts);
  const played = ranked.filter(row => row.attempts > 0);
  return { characterStats: ranked, best: played[0] ?? null, hardest: played.at(-1) ?? null };
}
