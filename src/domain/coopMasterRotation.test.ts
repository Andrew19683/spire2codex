import { beforeAll, describe, expect, it } from "vitest";
import { CoopMasterGroup, coopMasterStats, randomCoopMasterAssignments } from "./coopMasterRotation";
import { replaceCharacters } from "./ladder";
import { testCharacters } from "./testCharacters";
beforeAll(() => replaceCharacters(testCharacters));

const group: CoopMasterGroup = {
  id: "g", name: "Team", ownerId: "alice", initialized: true, mode: "normal", currentAscension: 3, maxAscension: 4, fairies: 1, completedA10Once: false, activeAttempt: null, updatedAt: "2026-08-07",
  members: [
    { userId: "alice", username: "Alice", status: "accepted" },
    { userId: "bob", username: "Bob", status: "accepted" },
  ],
  history: [
    { id: "2", ascension: 4, completed: { alice: ["ironclad"], bob: ["silent", "defect"] }, lostAssignments: { alice: "silent", bob: "regent" }, fairyUsed: true, successful: false, startedAt: "2026-08-02", finishedAt: "2026-08-03" },
    { id: "1", ascension: 3, completed: { alice: ["ironclad", "silent", "regent", "necrobinder", "defect"], bob: ["ironclad", "silent", "regent", "necrobinder", "defect"] }, lostAssignments: null, fairyUsed: false, successful: true, startedAt: "2026-08-01", finishedAt: "2026-08-02" },
  ],
};

describe("co-op master rotation statistics", () => {
  it("counts only shared wins before a loss", () => {
    const stats = coopMasterStats(group);
    expect(stats).toMatchObject({ attempts: 2, completedRotations: 1, averageWinsBeforeLoss: 1 });
  });

  it("separates swapped heroes, includes active wins and excludes the pending run", () => {
    const attempt = group.history[0];
    const stats = coopMasterStats({ ...group, history: [attempt], activeAttempt: {
      ...attempt, completed: { alice: ["regent"], bob: ["silent"] },
      assignments: { alice: "defect", bob: "defect" },
    } });
    expect(stats.activeWinCount).toBe(1);
    expect(stats.archive[0].runs).toEqual([
      { heroes: ["ironclad", "silent"], won: true },
      { heroes: ["silent", "regent"], won: false },
    ]);
    expect(stats.lineups).toEqual([
      { heroes: ["ironclad", "silent"], played: 1, wins: 1 },
      { heroes: ["regent", "silent"], played: 1, wins: 1 },
      { heroes: ["silent", "regent"], played: 1, wins: 0 },
    ]);
    const success = coopMasterStats({ ...group, history: [group.history[1]] });
    expect(success.lineups).toContainEqual({ heroes: ["silent", "silent"], played: 1, wins: 1 });
    expect(success.averageWinsBeforeLoss).toBeNull();
  });

  it("keeps character statistics scoped to each player", () => {
    const stats = coopMasterStats(group);
    const aliceIronclad = stats.players[0].characterStats.find((item) => item.characterId === "ironclad");
    const bobDefect = stats.players[1].characterStats.find((item) => item.characterId === "defect");
    expect(aliceIronclad).toMatchObject({ attempts: 2, wins: 2, maxAscension: 4 });
    expect(bobDefect).toMatchObject({ attempts: 2, wins: 2, maxAscension: 4 });
  });
});

describe("co-op master rotation random assignments", () => {
  it("finds a duplicate-free lineup even when the first choices overlap", () => {
    expect(randomCoopMasterAssignments({
      alice: ["silent", "regent"],
      bob: ["defect", "silent"],
      carol: ["defect"],
    }, true, () => 0)).toEqual({ alice: "regent", bob: "silent", carol: "defect" });
  });

  it("allows all players to draw the same character when a duplicate is unavoidable", () => {
    const available = {
      alice: ["silent"],
      bob: ["silent"],
      carol: ["silent", "defect"],
    } satisfies Parameters<typeof randomCoopMasterAssignments>[0];
    expect(randomCoopMasterAssignments(available, true, () => 0)).toEqual({ alice: "silent", bob: "silent", carol: "silent" });
    expect(randomCoopMasterAssignments(available, true, () => 0.9)).toEqual({ alice: "silent", bob: "silent", carol: "defect" });
  });

  it("selects randomly among duplicate-free lineups", () => {
    const available = { alice: ["silent", "defect"], bob: ["silent", "defect"] } satisfies Parameters<typeof randomCoopMasterAssignments>[0];
    expect(randomCoopMasterAssignments(available, true, () => 0)).toEqual({ alice: "silent", bob: "defect" });
    expect(randomCoopMasterAssignments(available, true, () => 0.9)).toEqual({ alice: "defect", bob: "silent" });
  });

  it("allows duplicates when the option is off", () => {
    expect(randomCoopMasterAssignments({
      alice: ["silent", "regent"],
      bob: ["silent", "defect"],
    }, false, () => 0)).toEqual({ alice: "silent", bob: "silent" });
  });

  it("returns no lineup if a player has no available characters", () => {
    expect(randomCoopMasterAssignments({ alice: [], bob: ["silent"] }, true)).toBeNull();
  });
});
