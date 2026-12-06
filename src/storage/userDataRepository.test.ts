import { createClient } from "@supabase/supabase-js";
import { afterEach, expect, it, vi } from "vitest";
import { emptyMasterRotation } from "../domain/masterRotation";
import type { UserData } from "../domain/types";
import { SaveConflict, SupabaseUserDataRepository } from "./userDataRepository";

const value: UserData = {
  history: [], activeRun: null, masterRotation: emptyMasterRotation(),
  preferences: { contentLocale: "en", interfaceLocale: "ru" },
};
const revision = "2026-12-01T16:00:00Z";
const pending = { id: "draft", revision, value };

function repository(fetch: typeof globalThis.fetch, user = "player") {
  const client = createClient("https://example.test", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
  return new SupabaseUserDataRepository(client, user);
}

afterEach(() => vi.unstubAllGlobals());

it("recovers the same draft after reopening, scoped to the player", () => {
  const items = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    get length() { return items.size; },
    key: (i: number) => [...items.keys()][i],
    getItem: (key: string) => items.get(key),
    setItem: (key: string, item: string) => items.set(key, item),
    removeItem: (key: string) => items.delete(key),
  });
  const first = repository(vi.fn());
  first.revision = revision;
  const draft = first.stage(value);
  expect(repository(vi.fn(), "other").pending()).toBeNull();
  const reopened = repository(vi.fn());
  expect(reopened.pending()).toEqual(draft);
  reopened.forget(draft);
  expect(first.pending()).toBeNull();
});

it.each([true, false])("reconciles a retry against server data (already applied = %s)", async (applied) => {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json([{
      updated_at: "2026-12-02T00:00:00Z",
      data: { preferences: value.preferences, 
        masterRotation: value.masterRotation, history: [], activeRun: applied ? null : { id: "another" },
      },
    }]));
  const repo = repository(fetch);
  if (applied) await repo.commit(pending);
  else await expect(repo.commit(pending)).rejects.toBeInstanceOf(SaveConflict);
  const [url, options] = fetch.mock.calls[0];
  expect(options?.method).toBe("PATCH");
  expect(new URL(String(url)).searchParams.get("updated_at")).toBe("eq." + revision);
  expect(fetch.mock.calls[1][1]?.method).toBe("GET");
});
