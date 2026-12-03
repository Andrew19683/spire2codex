import { characters } from "./ladder";

export type RotationProtection = {
  roster: string;
  floor: number;
  streaks: Record<number, number>;
};

export function currentProtection(stored?: RotationProtection): RotationProtection {
  const roster = characters.map(({ id }) => id).sort().join(",");
  return stored?.roster === roster ? stored : { roster, floor: 1, streaks: {} };
}

export function recordRotation(stored: RotationProtection | undefined, level: number, won: boolean) {
  const progress = currentProtection(stored);
  const streak = won ? (progress.streaks[level] ?? 0) + 1 : 0;
  let floor = progress.floor;
  if (streak >= 3) floor = Math.max(floor, level);
  if (level < 10 && streak >= 5) floor = Math.max(floor, level + 1);
  return { ...progress, floor, streaks: { ...progress.streaks, [level]: streak } };
}
