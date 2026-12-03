import { characters } from "./ladder";

export type RotationProtection = {
  roster: string;
  floor: number;
  streaks: Record<number, number>;
};

export function currentProtection(stored: RotationProtection | undefined, currentLevel: number): RotationProtection {
  const roster = characters.map(({ id }) => id).sort().join(",");
  if (stored?.roster === roster) return stored;
  const streaks: Record<number, number> = {};
  if (!stored) {
    for (let level = 1; level < currentLevel; level++) streaks[level] = 1;
  }
  return { roster, floor: 1, streaks };
}

export function recordRotation(stored: RotationProtection | undefined, level: number, won: boolean) {
  const progress = currentProtection(stored, level);
  const streak = won ? (progress.streaks[level] ?? 0) + 1 : 0;
  let floor = progress.floor;
  if (streak >= 3) floor = Math.max(floor, level);
  if (level < 10 && streak >= 5) floor = Math.max(floor, level + 1);
  return { ...progress, floor, streaks: { ...progress.streaks, [level]: streak } };
}
