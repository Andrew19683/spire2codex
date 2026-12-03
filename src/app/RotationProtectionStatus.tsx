import type { RotationProtection } from "@/domain/rotationProtection";

export function RotationProtectionStatus({ level, progress }: { level: number; progress: RotationProtection }) {
  const target = progress.floor >= level ? 5 : 3;
  const goal = target === 5 ? level + 1 : level;
  return <section className="panel">
    <strong>Несгораемый уровень · A{progress.floor}</strong>
    {progress.floor < 10 && <p>Ротации подряд на A{level}: {progress.streaks[level] ?? 0}/{target} · Цель — закрепить A{goal}.</p>}
    <details><summary>Как закрепить вознесение?</summary>
      <p>Три полные ротации подряд закрепляют текущее вознесение, пять — следующее. На A10 достаточно трёх.</p>
      <p>Поражение обнуляет серию этого уровня даже с феей. Закреплённая граница сохраняется. При изменении состава доступных героев серии и граница сбрасываются.</p>
    </details>
  </section>;
}
