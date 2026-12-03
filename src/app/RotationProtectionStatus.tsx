import type { RotationProtection } from "@/domain/rotationProtection";
import styles from "./rotationMap.module.css";

export function RotationProtectionStatus({ level, progress, master }: {
  level: number;
  progress: RotationProtection;
  master: boolean;
}) {
  const floor = master ? 10 : progress.floor;
  return <section className="panel">
    <div className="panelHead"><div>
      <p className="eyebrow">КАРТА ОСВОЕНИЯ</p>
      <h2>Путь A1–A10</h2>
    </div></div>
    <div className={styles.map}>
      {Array.from({ length: 10 }, (_, index) => {
        const ascension = index + 1;
        const streak = progress.streaks[ascension];
        const locked = ascension < floor;
        const boundary = ascension === floor && floor > 1;
        const current = ascension === level;
        const status = locked ? "Пройдено" : boundary ? "Несгораемое" : streak === 0 ? "Поражение"
          : streak ? "В серии" : current ? "В игре" : "Нет попыток";
        return <div key={ascension} className={styles.cell} data-state={status} aria-current={current ? "step" : undefined}>
          <strong>A{ascension}</strong>
          <span>{status}</span>
          {!locked && !master && !!streak &&
            <b aria-label={`Полных ротаций подряд: ${streak}`}>×{streak}</b>}
          {boundary && streak === 0 && !master && <span>Поражение</span>}
          {current && <small>Текущее</small>}
        </div>;
      })}
    </div>
    <details className={styles.help}><summary>Как закрепить вознесение?</summary>
      <p>Три полные ротации подряд закрепляют текущее вознесение, пять — следующее. На A10 достаточно трёх.</p>
      <p>Поражение обнуляет серию этого уровня даже с феей. Закреплённая граница сохраняется. При изменении состава доступных героев серии и граница сбрасываются.</p>
    </details>
  </section>;
}
