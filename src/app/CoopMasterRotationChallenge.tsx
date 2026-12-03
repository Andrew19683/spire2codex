"use client";
import styles from "./CoopStats.module.css";
import { adjustedWinRate } from "@/domain/rotationRanking";
import { CharacterStatsTable, RotationStatsTable } from "./RotationStatsTable";
import { currentProtection } from "@/domain/rotationProtection";
import { RotationProtectionStatus } from "./RotationProtectionStatus";
import { CharacterEmblem } from "./CharacterEmblem";
import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CoopMasterGroup, coopMasterStats, randomCoopMasterAssignments } from "@/domain/coopMasterRotation";
import { characterById, characters } from "@/domain/ladder";
import { CharacterId, MasterRotationMode } from "@/domain/types";
import { CoopMasterRepository } from "@/storage/coopMasterRepository";

const getCharacter=(id:CharacterId)=>characterById(id);
const fmt=new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"short",year:"numeric"});

export default function CoopMasterRotationChallenge({repository,userId,onBack}:{repository:CoopMasterRepository|null;userId:string;onBack:()=>void}){
  const [groups,setGroups]=useState<CoopMasterGroup[]>([]),[profiles,setProfiles]=useState<{id:string;username:string}[]>([]),[openId,setOpenId]=useState<string|null>(null),[creating,setCreating]=useState(false),[name,setName]=useState(""),[invited,setInvited]=useState<string[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const load=useCallback(async()=>{if(!repository)return;try{const [nextGroups,nextProfiles]=await Promise.all([repository.groups(),repository.profiles()]);setGroups(nextGroups);setProfiles(nextProfiles);setError("")}catch(caught){setError(caught instanceof Error?caught.message:"Не удалось загрузить группы.")}},[repository]);
  useEffect(()=>{void load()},[load]);
  const act=async(action:()=>Promise<void>)=>{setBusy(true);setError("");try{await action();await load()}catch(caught){const message=caught instanceof Error?caught.message:"Не удалось выполнить действие.";setError(message.includes("STALE_")?"Данные уже изменил другой участник. Обновите страницу.":message)}finally{setBusy(false)}};
  if(!repository)return <main className="ladder"><button className="back" onClick={onBack}>← Все челленджи</button><section className="panel coopUnavailable"><p className="eyebrow">CO-OP MASTER ROTATION</p><h1>Нужен аккаунт</h1><p className="muted">Группы и приглашения доступны после входа в аккаунт.</p></section></main>;
  const pending=groups.filter(group=>group.members.find(member=>member.userId===userId)?.status==="pending");
  const active=groups.filter(group=>group.members.every(member=>member.status==="accepted"));
  const waiting=groups.filter(group=>!pending.includes(group)&&!active.includes(group));
  const open=active.find(group=>group.id===openId);
  if(open)return <Details group={open} repository={repository} busy={busy} error={error} act={act} reload={load} onBack={()=>setOpenId(null)}/>;
  return <main className="ladder"><button className="back" onClick={onBack}>← Все челленджи</button><div className="ladderHead"><div><p className="eyebrow">КОМАНДНОЕ ИСПЫТАНИЕ</p><h1>Co-op Master Rotation</h1><p>Освойте каждое Вознесение всеми персонажами каждого участника. Поражение сбрасывает общую ротацию.</p></div><button className="primary" onClick={()=>setCreating(true)}>+ Создать группу</button></div>
  {error&&<div className="errorBanner inlineError">{error} <button onClick={()=>void load()}>Обновить</button></div>}
  {pending.length>0&&<GroupSection title="Вас зовут в группу" eyebrow="ПРИГЛАШЕНИЯ">{pending.map(group=><div className="groupRow" key={group.id}><GroupName group={group}/><div><button className="ghost" disabled={busy} onClick={()=>void act(()=>repository.answer(group.id,false))}>Отклонить</button><button className="primary" disabled={busy} onClick={()=>void act(()=>repository.answer(group.id,true))}>Принять</button></div></div>)}</GroupSection>}
  <GroupSection title="Активные группы" eyebrow="ВАШИ ГРУППЫ">{active.length?active.map(group=><button className="groupCard" key={group.id} onClick={()=>setOpenId(group.id)}><div><h3>{group.name}</h3><p>{group.members.map(member=>`@${member.username}`).join(" · ")}</p></div><span>{group.initialized?`A${group.currentAscension} · 🧚 ${group.fairies}`:"Выбрать режим"}</span><button className="iconDanger" aria-label="Удалить группу" onClick={event=>{event.stopPropagation();if(confirm(`Удалить группу «${group.name}»?`))void act(()=>repository.remove(group.id))}}>×</button></button>):<div className="empty">Активных групп пока нет.</div>}</GroupSection>
  {waiting.length>0&&<GroupSection title="Ждём участников" eyebrow="ОЖИДАНИЕ">{waiting.map(group=><div className="groupRow" key={group.id}><GroupName group={group}/><button className="iconDanger" onClick={()=>{if(confirm(`Удалить группу «${group.name}»?`))void act(()=>repository.remove(group.id))}}>×</button></div>)}</GroupSection>}
  {creating&&<div className="modalShade" onClick={()=>setCreating(false)}><div className="modal createGroupModal" onClick={event=>event.stopPropagation()}><p className="eyebrow">НОВАЯ ГРУППА</p><h2>Соберите команду</h2><label>Название группы<input autoFocus maxLength={60} value={name} onChange={event=>setName(event.target.value)} placeholder="Например, Мастера Шпиля"/></label><p className="fieldLabel">Участники · выберите от 1 до 3</p><div className="profilePicker">{profiles.map(profile=><label key={profile.id}><input type="checkbox" checked={invited.includes(profile.id)} disabled={!invited.includes(profile.id)&&invited.length===3} onChange={()=>setInvited(current=>current.includes(profile.id)?current.filter(id=>id!==profile.id):[...current,profile.id])}/><span>@{profile.username}</span></label>)}</div><div><button className="ghost" onClick={()=>setCreating(false)}>Отмена</button><button className="primary" disabled={busy||!name.trim()||!invited.length} onClick={()=>void act(async()=>{await repository.create(name,invited);setCreating(false);setName("");setInvited([])})}>Создать и пригласить</button></div></div></div>}</main>;
}

function Details({group,repository,busy,error,act,reload,onBack}:{group:CoopMasterGroup;repository:CoopMasterRepository;busy:boolean;error:string;act:(fn:()=>Promise<void>)=>Promise<void>;reload:()=>Promise<void>;onBack:()=>void}){
  const [assignments,setAssignments]=useState<Record<string,CharacterId>>({}),[lossOpen,setLossOpen]=useState(false),[masterOpen,setMasterOpen]=useState(false),[historyPage,setHistoryPage]=useState(1);
  const [avoidDuplicates, setAvoidDuplicates] = useState(true);
  const stats=useMemo(()=>coopMasterStats(group),[group]);
  const completed=group.activeAttempt?.completed??{};
  const activeAssignments=group.activeAttempt?.assignments;
  const availableByPlayer = Object.fromEntries(group.members.map(({ userId }) => [
    userId,
    characters.map(({ id }) => id).filter((id) => !completed[userId]?.includes(id)),
  ]));
  const canRandomize = group.members.length > 0 && Object.values(availableByPlayer).every((available) => available.length > 0);
  const allAssigned = canRandomize && group.members.every(({ userId }) => availableByPlayer[userId].includes(assignments[userId]));
  const randomFor = (userId: string) => {
    const available = availableByPlayer[userId];
    if (!available.length) return;
    const chosen = available[Math.floor(Math.random() * available.length)];
    setAssignments((current) => ({ ...current, [userId]: chosen }));
  };
  const randomForEveryone = () => {
    const chosen = randomCoopMasterAssignments(availableByPlayer, avoidDuplicates);
    if (chosen) setAssignments(chosen);
  };
  if(!group.initialized)return <main className="ladder masterRotation"><button className="back" onClick={onBack}>← Мои группы</button><div className="ladderHead"><div><p className="eyebrow">CO-OP MASTER ROTATION</p><h1>{group.name}</h1><p>{group.members.map(member=>`@${member.username}`).join(" · ")}</p></div></div>{error&&<ErrorBanner error={error} reload={reload}/>}<section className="modeChoice"><ModeCard mode="normal" action={()=>void act(()=>repository.initialize(group.id,"normal",group.updatedAt))}/><ModeCard mode="master" action={()=>setMasterOpen(true)}/></section>{masterOpen&&<ConfirmMaster cancel={()=>setMasterOpen(false)} confirm={()=>void act(async()=>{await repository.initialize(group.id,"master",group.updatedAt);setMasterOpen(false)})}/>}</main>;
  const protection = currentProtection(group.protection, group.currentAscension);
  const lossLevel = group.mode === "master" ? 10 : Math.max(protection.floor, group.currentAscension - 1);
  const canUseFairy = group.fairies > 0 && lossLevel < group.currentAscension;
  const finish=(result:"win"|"lose",fairy=false)=>void act(async()=>{await repository.finish(group.id,result,fairy,group.updatedAt);setLossOpen(false);setAssignments({})});
  return <main className="ladder masterRotation coopMaster"><button className="back" onClick={onBack}>← Мои группы</button><div className="ladderHead masterHead"><div><p className="eyebrow">CO-OP MASTER ROTATION · {group.members.length} ИГРОКА</p><h1>{group.name}</h1><p>{group.members.map(member=>`@${member.username}`).join(" · ")}</p></div><div className="masterScore"><span>A{group.currentAscension}</span><small>🧚 {group.fairies} Fairy in a Bottle</small></div></div>{error&&<ErrorBanner error={error} reload={reload}/>} 
  {group.completedA10Once&&group.mode==="normal"&&<section className="panel masteryOffer"><div><p className="eyebrow">ПОЗДРАВЛЯЕМ!</p><h2>A10 освоено всей группой</h2><p>Можно навсегда перейти в Master Mode.</p></div><button className="primary" disabled={!!group.activeAttempt} onClick={()=>setMasterOpen(true)}>Включить Master Mode</button></section>}
  {activeAssignments?<section className="activeRun"><div className="runTop"><div><p className="eyebrow">АКТИВНЫЙ КООПЕРАТИВНЫЙ ЗАБЕГ</p><h2>A{group.currentAscension}</h2><p className="muted">Одна победа засчитывает выбранного персонажа каждому игроку.</p></div><strong>{stats.activeWinCount}/{characters.length}</strong></div><div className="activeRoster">{group.members.map(member=>{const character=getCharacter(activeAssignments[member.userId]);return <article className="activePlayerCard" key={member.userId} style={{"--character-color":character.color} as CSSProperties}><span className="activeCharacterIcon"><CharacterEmblem character={character} /></span><div><small>ИГРОК</small><h3>@{member.username}</h3><p>{character.name}</p></div></article>})}</div><div className="runActions"><button className="danger" disabled={busy} onClick={()=>setLossOpen(true)}>Поражение</button><button className="primary" disabled={busy} onClick={()=>finish("win")}>Победа</button></div></section>:(
    <section className="panel characterSelection">
      <div className="panelHead coopMasterSelectionHead">
        <div>
          <p className="eyebrow">{group.activeAttempt ? "ПРОДОЛЖИТЬ РОТАЦИЮ" : "НОВАЯ ПОПЫТКА"}</p>
          <h2>Выберите персонажей</h2>
        </div>
        <div className="coopMasterRandomControls">
          <button className="random" disabled={busy || !canRandomize} onClick={randomForEveryone}>
            ⚄ Случайные для всех
          </button>
          <label>
            <input type="checkbox" checked={avoidDuplicates} onChange={(event) => setAvoidDuplicates(event.target.checked)} />
            Без дублей по возможности
          </label>
        </div>
      </div>
      <Progress group={group} done={stats.activeWinCount} />
      <div className="playerChoices">
        {group.members.map((member) => (
          <article className="playerChoiceCard" key={member.userId}>
            <header className="playerIdentity">
              <span className="playerAvatar">{member.username.slice(0, 2).toUpperCase()}</span>
              <div>
                <h3>@{member.username}</h3>
                <p>{(completed[member.userId] ?? []).length} из {characters.length} пройдено</p>
              </div>
              <button className="random" disabled={busy || !availableByPlayer[member.userId].length} onClick={() => randomFor(member.userId)}>
                ⚄ Случайный
              </button>
            </header>
            <div className="characterPicker">
              {characters.map((character) => {
                const used = !availableByPlayer[member.userId].includes(character.id);
                const selected = assignments[member.userId] === character.id;
                return (
                  <button
                    key={character.id}
                    disabled={used}
                    className={`characterOption ${selected ? "selected" : ""} ${used ? "used" : ""}`}
                    style={{ "--character-color": character.color } as CSSProperties}
                    onClick={() => setAssignments((current) => ({ ...current, [member.userId]: character.id }))}
                  >
                    <span className="characterIcon"><CharacterEmblem character={character} />{used && <i className="emblemCheck">✓</i>}</span>
                    <span className="characterName">{character.name}</span>
                    <span className="selectionState">{used ? "ПРОЙДЕН" : selected ? "ВЫБРАН" : "ВЫБРАТЬ"}</span>
                  </button>
                );
              })}
            </div>
          </article>
        ))}
      </div>
      <button className="primary start" disabled={busy || !allAssigned} onClick={() => void act(async () => {
        await repository.start(group.id, assignments, group.updatedAt);
        setAssignments({});
      })}>
        Начать общий забег →
      </button>
    </section>
  )}
  <RotationProtectionStatus level={group.currentAscension} progress={protection} master={group.mode==="master"} />
  <section className="panel statCards coopMasterStats"><div><small>Максимум</small><b>A{group.maxAscension}</b></div><div><small>Fairy</small><b>{group.fairies}</b></div><div><small>Полных ротаций</small><b>{stats.completedRotations}</b></div><div><small>Завершённых попыток</small><b>{stats.attempts}</b></div><div><small>Побед A10</small><b>{stats.successfulA10}</b></div><div><small>Серия A10</small><b>{stats.a10Streak}</b></div><div><small>В среднем побед до поражения</small><b>{stats.averageWinsBeforeLoss?.toLocaleString("ru-RU", { maximumFractionDigits: 1 }) ?? "—"}</b></div></section>
  <LineupRanking lineups={stats.lineups} members={group.members} />
  <section className="playerStatGrid">{stats.players.map(player=><article className="panel" key={player.member.userId}><p className="eyebrow">ИГРОК</p><h2>@{player.member.username}</h2><p className="muted">Лучший: {player.best?<HeroLabel id={player.best.characterId} />:"—"} · Сложный: {player.hardest?<HeroLabel id={player.hardest.characterId} />:"—"}</p><CharacterStatsTable rows={player.characterStats} /></article>)}</section>
  <section className="panel history masterHistory"><div className="panelHead"><div><p className="eyebrow">АРХИВ</p><h2>История попыток</h2></div></div>{stats.archive.length ? stats.archive.slice((historyPage-1)*5,historyPage*5).map(({ attempt, runs }) =>
    <details key={attempt.id}>
      <summary className={`historyRow ${styles.summary} ${attempt.successful ? "success" : ""}`}>
        <div><b>A{attempt.ascension} · Победы {runs.filter(run => run.won).length} / {characters.length}</b>
          <small>{fmt.format(new Date(attempt.startedAt))} — {fmt.format(new Date(attempt.finishedAt))}</small></div>
        <span>{attempt.successful ? "Полная ротация" : attempt.fairyUsed ? "Поражение · 🧚 Fairy" : "Поражение"}</span><i className={styles.chevron} aria-hidden="true">⌄</i>
      </summary>
      <ol className={styles.runList}>{runs.map((run, index) => <li key={index}>
        <div className={styles.runHead}><span>Забег {index + 1}</span>
          <strong className={run.won ? styles.win : styles.loss}>{run.won ? "Победа" : "Поражение"}</strong>
        </div>
        <Roster members={group.members} heroes={run.heroes} />
      </li>)}</ol>
    </details>):<div className="empty">Завершённых попыток пока нет.</div>}<div className="pager"><button disabled={historyPage===1} onClick={()=>setHistoryPage(historyPage-1)}>←</button><span>{historyPage} / {Math.max(1,Math.ceil(group.history.length/5))}</span><button disabled={historyPage>=Math.ceil(group.history.length/5)} onClick={()=>setHistoryPage(historyPage+1)}>→</button></div></section>
  {lossOpen&&<div className="modalShade" onClick={()=>setLossOpen(false)}><div className="modal" onClick={event=>event.stopPropagation()}><span className="modalIcon">!</span><h2>{canUseFairy?"Использовать Fairy?":"Завершить попытку?"}</h2><p>{canUseFairy?"Зелье сохранит Вознесение, но прогресс всех игроков будет сброшен.":`Прогресс группы сбросится, следующая попытка начнётся на A${lossLevel}.`}</p><div>{canUseFairy?<><button className="ghost" onClick={()=>finish("lose",false)}>Не использовать</button><button className="primary" onClick={()=>finish("lose",true)}>Использовать</button></>:<><button className="ghost" onClick={()=>setLossOpen(false)}>Отмена</button><button className="danger" onClick={()=>finish("lose")}>Подтвердить</button></>}</div></div></div>}{masterOpen&&<ConfirmMaster cancel={()=>setMasterOpen(false)} confirm={()=>void act(async()=>{await repository.enableMaster(group.id,group.updatedAt);setMasterOpen(false)})}/>}</main>;
}

function HeroLabel({ id }: { id: CharacterId }) {
  const character = getCharacter(id);
  return <span className={styles.hero} style={{ color: character.color }}>
    <CharacterEmblem character={character} />{character.name}
  </span>;
}

type Members = CoopMasterGroup["members"];
type Lineups = ReturnType<typeof coopMasterStats>["lineups"];

function Roster({ members, heroes }: { members: Members; heroes: CharacterId[] }) {
  return <div className={styles.roster}>{members.map((member, index) =>
    <div key={member.userId}><span className={styles.username}>@{member.username}</span>
      <HeroLabel id={heroes[index]} /></div>
  )}</div>;
}

function LineupTable({ members, rows, sortable = false }: { members: Members; rows: Lineups; sortable?: boolean }) {
  return <RotationStatsTable rows={rows} sortable={sortable} rowKey={row => row.heroes.join("|")} columns={[
    { label: "Состав", value: row => row.heroes.map(id => getCharacter(id).name).join(" / "),
      render: row => <Roster members={members} heroes={row.heroes} /> },
    { label: "Победы", value: row => row.wins },
    { label: "Забеги", value: row => row.played },
    { label: "Винрейт", value: row => row.wins / row.played, render: row => Math.round(100 * row.wins / row.played) + "%" },
  ]} />;
}

function LineupRanking({ members, lineups }: { members: Members; lineups: Lineups }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const first = lineups[0], last = lineups.at(-1);
  const tied = first && last && adjustedWinRate(first.wins, first.played) === adjustedWinRate(last.wins, last.played);
  const best = lineups.slice(0, tied ? 3 : Math.min(3, Math.ceil(lineups.length / 2)));
  const worst = tied ? [] : lineups.slice(best.length).slice(-3).reverse();
  return <section className="panel">
    <div className={styles.heading}><h2>Составы по винрейту</h2>
      {lineups.length > 0 &&
        <button className="ghost" onClick={() => dialog.current?.showModal()}>Все составы ({lineups.length})</button>}
    </div>
    {best.length ? <div className={styles.groups}>
      <div>{!tied && <h3>Лучшие</h3>}<LineupTable members={members} rows={best} /></div>
      {worst.length > 0 && <div><h3>Худшие</h3><LineupTable members={members} rows={worst} /></div>}
    </div> : <p className="empty">Группа пока не завершила ни одного забега.</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="all-lineups-title"
      onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }}>
      <div className={styles.dialogBody}><div className={styles.heading}>
        <h2 id="all-lineups-title">Все составы ({lineups.length})</h2>
        <button className="ghost" onClick={() => dialog.current?.close()}>Закрыть</button>
      </div>
      {lineups.length > 0 && <LineupTable members={members} rows={lineups} sortable />}</div>
    </dialog>
  </section>;
}

function Progress({ group, done }: { group: CoopMasterGroup; done: number }) {
  return <div className="teamProgress">
    <div><b>Прогресс A{group.currentAscension}</b><span>{done} / {characters.length} забегов</span></div>
    <progress max={characters.length} value={done} aria-label="Выиграно забегов"/>
  </div>;
}
function ModeCard({mode,action}:{mode:MasterRotationMode;action:()=>void}){const master=mode==="master";return <article className={master?"masterModeCard":""}><span className="modeRune">{master?"Ⅹ":"Ⅰ"}</span><p className="eyebrow">{master?"MASTER MODE":"ОБЫЧНЫЙ РЕЖИМ"}</p><h2>{master?"Сразу на A10":"Начать с A1"}</h2><p>{master?"Постоянное испытание на максимальном Вознесении. Выбор необратим.":"Постепенно освойте все Вознесения всей группой."}</p><button className={master?"danger":"primary"} onClick={action}>{master?"Выбрать Master Mode":"Начать освоение"}</button></article>}
function ConfirmMaster({cancel,confirm}:{cancel:()=>void;confirm:()=>void}){return <div className="modalShade" onClick={cancel}><div className="modal" onClick={event=>event.stopPropagation()}><span className="modalIcon">Ⅹ</span><h2>Включить Master Mode?</h2><p>Группа сразу перейдёт на A10. Выбор необратим.</p><div><button className="ghost" onClick={cancel}>Отмена</button><button className="danger" onClick={confirm}>Включить навсегда</button></div></div></div>}
function GroupSection({title,eyebrow,children}:{title:string;eyebrow:string;children:React.ReactNode}){return <section className="panel"><div className="panelHead"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div></div>{children}</section>}
function GroupName({group}:{group:CoopMasterGroup}){return <div><b>{group.name}</b><small>{group.members.map(member=>`@${member.username} — ${member.status==="accepted"?"принял":"ожидает"}`).join(" · ")}</small></div>}
function ErrorBanner({error,reload}:{error:string;reload:()=>Promise<void>}){return <div className="errorBanner inlineError">{error} <button onClick={()=>void reload()}>Обновить</button></div>}
