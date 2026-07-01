import { atom } from "nanostores";

export type PlantType = "cactus" | "mushroom" | "sunflower" | "pimenta" | "trepadeira";
export type BugType     = "formiga" | "besouro" | "mosquito" | "lagarta";
export type WeatherType = "sol" | "tempestade" | "geada";

export const $selectedPlant = atom<PlantType>("cactus");
export const $devStartWave  = atom(1);
export const $devBugFilter  = atom<BugType | null>(null);
export const $waveTimer          = atom(0);    // segundos decorridos na wave atual
export const $weatherRemainingS  = atom(0);    // segundos restantes no evento ativo
export const $nextWeatherEvent   = atom<{ type: WeatherType; inSeconds: number } | null>(null);

export interface PvbGameState {
  towerHp: number;
  maxTowerHp: number;
  gameOver: boolean;
  gameWon: boolean;
  wave: number;
  energy: number;
  score: number;
  shopPhase: boolean;
  shopOffers: PlantType[];
  plantsInField: Partial<Record<PlantType, number>>;
  weather: WeatherType | null;
}

const INITIAL: PvbGameState = {
  towerHp: 5, maxTowerHp: 5,
  gameOver: false, gameWon: false,
  wave: 1, energy: 100, score: 0,
  shopPhase: false, shopOffers: [],
  plantsInField: {}, weather: null,
};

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

export function pvbPlantPlaced(type: PlantType) {
  const s = $pvbGame.get();
  const count = (s.plantsInField[type] ?? 0) + 1;
  $pvbGame.set({ ...s, plantsInField: { ...s.plantsInField, [type]: count } });
}

export function pvbOpenShop(offers: PlantType[]) {
  const s = $pvbGame.get();
  $pvbGame.set({ ...s, shopPhase: true, shopOffers: offers });
}

export function pvbCloseShop() {
  const s = $pvbGame.get();
  $pvbGame.set({ ...s, shopPhase: false });
}

export function pvbSetWeather(w: WeatherType | null) {
  const s = $pvbGame.get();
  if (s.weather === w) return;
  $pvbGame.set({ ...s, weather: w });
}

export const ALL_PLANT_TYPES: PlantType[] = ["cactus", "mushroom", "sunflower", "pimenta", "trepadeira"];

export function pvbRandomOffers(count = 3): PlantType[] {
  const shuffled = [...ALL_PLANT_TYPES].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export function pvbResetGame() {
  $pvbGame.set({ ...INITIAL });
  $selectedPlant.set("cactus");
}

