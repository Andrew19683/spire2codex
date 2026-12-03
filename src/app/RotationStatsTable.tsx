import { useState, type ReactNode } from "react";
import { characterById } from "@/domain/ladder";
import { CharacterId } from "@/domain/types";
import { CharacterEmblem } from "./CharacterEmblem";
import styles from "./CoopStats.module.css";

type Column<T> = {
  label: string;
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
};

export function RotationStatsTable<T>({ rows, columns, rowKey, sortable = true }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; sortable?: boolean;
}) {
  const [sort, setSort] = useState<{ index: number; ascending: boolean } | null>(null);
  const ordered = sort ? [...rows].sort((a, b) => {
    const value = columns[sort.index].value;
    const left = value(a), right = value(b);
    const delta = typeof left === "number" && typeof right === "number"
      ? left - right : String(left).localeCompare(String(right), "ru");
    return sort.ascending ? delta : -delta;
  }) : rows;
  return <>
    {sortable && <button className="ghost" disabled={!sort} onClick={() => setSort(null)}>По умолчанию</button>}
    <table className={styles.ranking}><thead><tr>{columns.map((col, index) => {
      const active = sort?.index === index;
      return <th key={col.label} scope="col" aria-sort={active ? (sort.ascending ? "ascending" : "descending") : undefined}>
        {sortable ? <button className={styles.sortButton} onClick={() => setSort({
          index, ascending: active ? !sort.ascending : rows.length > 0 && typeof col.value(rows[0]) === "string",
        })}>{col.label} <span aria-hidden="true">{active ? (sort.ascending ? "↑" : "↓") : "↕"}</span></button> : col.label}
      </th>;
    })}</tr></thead><tbody>{ordered.map(row =>
      <tr key={rowKey(row)}>{columns.map(col => <td key={col.label}>{col.render ? col.render(row) : col.value(row)}</td>)}</tr>
    )}</tbody></table>
  </>;
}

type HeroStats = { characterId: CharacterId; wins: number; attempts: number; winRate: number; maxAscension: number };
export function CharacterStatsTable({ rows }: { rows: HeroStats[] }) {
  return <RotationStatsTable rows={rows} rowKey={row => row.characterId} columns={[
    { label: "Персонаж", value: row => characterById(row.characterId).name, render: row => {
      const hero = characterById(row.characterId);
      return <span className={styles.hero} style={{ color: hero.color }}><CharacterEmblem character={hero} />{hero.name}</span>;
    } },
    { label: "Забеги", value: row => row.attempts },
    { label: "Победы", value: row => row.wins },
    { label: "Винрейт", value: row => row.winRate, render: row => row.attempts ? Math.round(row.winRate * 100) + "%" : "—" },
    { label: "Макс.", value: row => row.maxAscension, render: row => row.maxAscension ? "A" + row.maxAscension : "—" },
  ]} />;
}
