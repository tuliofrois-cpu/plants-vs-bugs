import { atom } from "nanostores";

export type PlantType = "cactus" | "mushroom" | "sunflower";
export type BugType   = "formiga" | "besouro" | "mosquito" | "lagarta";

export const $selectedPlant = atom<PlantType>("cactus");
export const $devStartWave  = atom(1);
export const $devBugFilter  = atom<BugType | null>(null);

export interface PvbGameState {
  towerHp: number;
  maxTowerHp: number;
  gameOver: boolean;
  gameWon: boolean;
  wave: number;
  energy: number;
  score: number;
}

const INITIAL: PvbGameState = { towerHp: 5, maxTowerHp: 5, gameOver: false, gameWon: false, wave: 1, energy: 100, score: 0 };

export const $pvbGame = atom<PvbGameState>({ ...INITIAL });

export function pvbDamageTower() {
  const s = $pvbGame.get();
  const hp = Math.max(0, s.towerHp - 1);
  $pvbGame.set({ ...s, towerHp: hp, gameOver: hp <= 0 });
}

export function pvbNextWave() {
  const s = $pvbGame.get();
  $pvbGame.set({ ...s, wave: s.wave + 1 });
}

export function pvbWinGame() {
  const s = $pvbGame.get();
  if (!s.gameOver) $pvbGame.set({ ...s, gameWon: true });
}

export function pvbSpendEnergy(amount: number): boolean {
  const s = $pvbGame.get();
  if (s.energy < amount) return false;
  $pvbGame.set({ ...s, energy: s.energy - amount });
  return true;
}

export function pvbAddEnergy(amount: number) {
  const s = $pvbGame.get();
  $pvbGame.set({ ...s, energy: s.energy + amount });
}

export function pvbAddScore(points: number) {
  const s = $pvbGame.get();
  $pvbGame.set({ ...s, score: s.score + points });
}

export function pvbResetGame() {
  $pvbGame.set({ ...INITIAL });
  $selectedPlant.set("cactus");
}

