import { UserData } from "@/domain/types";
import { SupabaseClient } from "@supabase/supabase-js";
import { emptyMasterRotation } from "../domain/masterRotation";

export interface UserDataRepository {
  load(): Promise<UserData | null>;
  save(data: UserData): Promise<void>;
}

const STORAGE_KEY = "spire2codex.demo.v1";
const LEGACY_STORAGE_KEY = "spirebound.demo.v1";

type LegacyStoredSession = { logged?: boolean; data?: UserData };
const normalize = (data:UserData):UserData => ({...data,masterRotation:data.masterRotation??emptyMasterRotation()});

export class LocalStorageUserDataRepository implements UserDataRepository {
  async load(): Promise<UserData | null> {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as UserData | LegacyStoredSession;
      if ("activeRun" in parsed && "history" in parsed && "preferences" in parsed) {
        return normalize(parsed as UserData);
      }
      return parsed.data ? normalize(parsed.data) : null;
    } catch {
      return null;
    }
  }

  async save(data: UserData): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  }
}

export type PendingSave = { id: string; revision: string | null; value: UserData };

export class SaveConflict extends Error {}

// PostgreSQL jsonb can return object keys in a different order.
function canonicalJson(value: UserData) {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    : item);
}

export class SupabaseUserDataRepository {
  revision: string | null = null;

  private get draftPrefix() {
    return `spire2codex.pending.v1.${this.userId}.`;
  }

  stage(value: UserData): PendingSave {
    const draft = { id: crypto.randomUUID(), revision: this.revision, value };
    localStorage.setItem(this.draftPrefix + draft.id, JSON.stringify(draft));
    return draft;
  }

  pending(): PendingSave | null {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(this.draftPrefix)) continue;
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as PendingSave;
    }
    return null;
  }

  forget(draft: PendingSave) {
    localStorage.removeItem(this.draftPrefix + draft.id);
  }

  constructor(
    private readonly client: SupabaseClient,
    private readonly userId: string,
  ) {}

  async load(): Promise<UserData | null> {
    const { data, error } = await this.client
      .from("user_data")
      .select("data, updated_at")
      .eq("user_id", this.userId)
      .maybeSingle();
    if (error) throw error;
    this.revision = data?.updated_at ?? null;
    return data?.data ? normalize(data.data as UserData) : null;
  }

  async commit({ revision, value }: PendingSave): Promise<void> {
    const table = this.client.from("user_data");
    const updatedAt = new Date(Math.max(Date.now(), revision ? Date.parse(revision) + 1 : 0)).toISOString();
    const changes = { data: value, updated_at: updatedAt };
    const query = revision === null
      ? table.insert({ user_id: this.userId, ...changes })
      : table.update(changes).eq("user_id", this.userId).eq("updated_at", revision);
    const { data, error } = await query.select("updated_at");
    if (error && error.code !== "23505") throw error;
    if (data?.length) {
      this.revision = data[0].updated_at;
      return;
    }

    // A previous request may have committed even when its response was lost.
    const current = await this.load();
    if (current && canonicalJson(current) === canonicalJson(value)) return;
    throw new SaveConflict("Прогресс в аккаунте уже изменился.");
  }
}
