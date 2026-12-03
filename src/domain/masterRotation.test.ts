import {beforeAll,describe,expect,it} from "vitest";
import {enableMasterMode,initializeMasterRotation,loseMasterCharacter,startMasterCharacter,winMasterCharacter} from "./masterRotation";
import {CharacterId} from "./types";
import {replaceCharacters} from "./ladder";
import {testCharacters} from "./testCharacters";
beforeAll(()=>replaceCharacters(testCharacters));

const ids:CharacterId[]=["ironclad","silent","regent","necrobinder","defect"];
describe("master rotation",()=>{
  it("completes a rotation, raises ascension and awards a fairy",()=>{let data=initializeMasterRotation("normal");for(const id of ids){data=startMasterCharacter(data,id);data=winMasterCharacter(data);}expect(data.currentAscension).toBe(2);expect(data.fairies).toBe(1);expect(data.history[0].successful).toBe(true)});
  it("resets progress and lowers ascension after a loss",()=>{let data={...initializeMasterRotation("normal"),currentAscension:4,maxAscension:4};data=startMasterCharacter(data,"ironclad");data=winMasterCharacter(data);data=startMasterCharacter(data,"silent");data=loseMasterCharacter(data,false);expect(data.currentAscension).toBe(3);expect(data.activeAttempt).toBeNull();expect(data.history[0].completedCharacters).toEqual(["ironclad"])});
  it("spends a fairy to preserve ascension",()=>{let data={...initializeMasterRotation("normal"),currentAscension:4,maxAscension:4,fairies:1};data=startMasterCharacter(data,"silent");data=loseMasterCharacter(data,true);expect(data.currentAscension).toBe(4);expect(data.fairies).toBe(0);expect(data.history[0].fairyUsed).toBe(true)});
  it("keeps master mode at A10",()=>{let data=enableMasterMode(initializeMasterRotation("normal"));for(const id of ids){data=startMasterCharacter(data,id);data=winMasterCharacter(data);}expect(data.currentAscension).toBe(10);expect(data.completedA10Once).toBe(true)});
});

function winRotation(data: ReturnType<typeof initializeMasterRotation>) {
  for (const id of ids) data = winMasterCharacter(startMasterCharacter(data, id));
  return data;
}
function loss(data: ReturnType<typeof initializeMasterRotation>, fairy = false) {
  return loseMasterCharacter(startMasterCharacter(data, ids[0]), fairy);
}
it("keeps streaks across visits and raises the floor on the third and fifth rotation", () => {
  let data = { ...initializeMasterRotation("normal"), currentAscension: 5 };
  for (let streak = 1; streak <= 5; streak++) {
    data = winRotation(data);
    expect(data.protection?.streaks[5]).toBe(streak);
    expect(data.protection?.floor).toBe(streak < 3 ? 1 : streak < 5 ? 5 : 6);
    data = loss(data);
  }
  expect(data.currentAscension).toBe(6);
  expect(data.protection?.streaks[5]).toBe(5);
});
it("resets the losing level even with a fairy and preserves an earned floor", () => {
  let data = { ...initializeMasterRotation("normal"), currentAscension: 5 };
  for (let i = 0; i < 3; i++) data = loss(winRotation(data));
  data = winRotation(data);
  data = winRotation(data);
  data = loss(data);
  data = loss(data, true);
  expect(data.currentAscension).toBe(6);
  expect(data.protection?.streaks).toMatchObject({ 5: 4, 6: 0 });
  expect(data.history[0].fairyUsed).toBe(true);
  data = loss(loss(data), true);
  expect(data.currentAscension).toBe(5);
  expect(data.protection?.floor).toBe(5);
  expect(data.protection?.streaks[5]).toBe(0);
  expect(data.history[0].fairyUsed).toBe(false);
});
it("locks A10 after three wins and starts a fresh series when a hero joins", () => {
  let data = { ...initializeMasterRotation("normal"), currentAscension: 10 };
  for (let i = 0; i < 5; i++) {
    data = winRotation(data);
    expect(data.protection?.floor).toBe(i < 2 ? 1 : 10);
  }
  data = loss(data, true);
  expect(data.currentAscension).toBe(10);
  expect(data.fairies).toBe(5);
  try {
    replaceCharacters([...testCharacters, { ...testCharacters[0], id: "fool" }]);
    data = winRotation(data);
    expect(data.activeAttempt?.completedCharacters).toHaveLength(5);
    data = loseMasterCharacter(startMasterCharacter(data, "fool"), false);
    expect(data.currentAscension).toBe(9);
    expect(data.protection).toMatchObject({floor: 1, streaks: {10: 0}});
  } finally { replaceCharacters(testCharacters); }
});

it("seeds legacy levels below the current one and keeps losses at zero", () => {
  let data = { ...initializeMasterRotation("normal"), currentAscension: 4 };
  data = loss(data);
  expect(data.protection?.streaks).toEqual({ 1: 1, 2: 1, 3: 1, 4: 0 });
  data = winRotation(data);
  expect(data.protection?.streaks).toEqual({ 1: 1, 2: 1, 3: 2, 4: 0 });
});
