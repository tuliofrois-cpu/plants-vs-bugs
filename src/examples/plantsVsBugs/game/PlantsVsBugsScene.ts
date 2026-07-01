import Phaser from "phaser";
import { FLOOR_1_MAP, type MapLayout } from "./maps/floor1";
import { Bug, BUG_CONFIGS, type BugConfig } from "./Bug";
import { Plant, PLANT_CONFIGS, getScaledCost } from "./Plant";
import { Projectile } from "./Projectile";
import { $devBugFilter, $devStartWave, $nextWeatherEvent, $pvbGame, $selectedPlant, $waveTimer, $weatherRemainingS, pvbAddEnergy, pvbAddScore, pvbCloseShop, pvbDamageTower, pvbNextWave, pvbOpenShop, pvbPlantPlaced, pvbRandomOffers, pvbSetWeather, pvbSpendEnergy, pvbWinGame, type BugType, type PlantType, type WeatherType } from "../lib/plantsVsBugsStore";
import { playBugDeath, playGameOver, playPlantPlaced, playTowerDamage, playWaveStart, playWeatherStart, playWin } from "../lib/pvbAudio";

// Visual palette
const C_PATH           = 0x8b7355;
const C_SLOT_EMPTY     = 0x1a5c1a;
const C_SLOT_HOVER     = 0x2a7a2a;
const C_SLOT_NO_ENERGY = 0x5c1a1a;
const C_SLOT_BORDER    = 0x44cc44;
const C_TOWER       = 0xd4a017;
const C_ENTRY       = 0x3a7ebf;
const FONT = { fontSize: "11px", color: "#ffffff", fontFamily: "monospace" };

const SPAWN_INTERVAL = 2000;
const BETWEEN_WAVES  = 3000;
const MAX_WAVES      = 5;

// Bug types cycled per wave (cycling through the list for each spawn slot)
const WAVE_BUG_TYPES: BugType[][] = [
  ["formiga"],                                          // wave 1
  ["formiga", "besouro"],                              // wave 2
  ["mosquito", "formiga", "mosquito"],                 // wave 3
  ["formiga", "besouro", "mosquito"],                  // wave 4
  ["formiga", "lagarta", "besouro", "mosquito"],       // wave 5
];

// Wave 1 → 5 bugs, wave 2 → 7, wave 3 → 9, ...
function bugsForWave(wave: number) { return 3 + wave * 2; }

interface SlotObject {
  fill: Phaser.GameObjects.Rectangle;
  worldX: number;
  worldY: number;
  occupied: boolean;
}


export class PlantsVsBugsScene extends Phaser.Scene {
  private bugs: Bug[] = [];
  private plants: Plant[] = [];
  private projectiles: Projectile[] = [];
  private slotObjects: SlotObject[] = [];
  private spawnTimer?: Phaser.Time.TimerEvent;
  private storeUnsub?: () => void;
  private allBugsSpawned = false;
  private waitingNextWave = false;
  private pendingWave: number | null = null;
  private prevShopPhase    = false;
  private waveElapsedMs    = 0;
  private weatherRemaining = 0;
  private waveEvents: Array<{ type: WeatherType; startAt: number }> = [];

  constructor() {
    super("PlantsVsBugsScene");
  }

  create() {
    const map = FLOOR_1_MAP;
    this.cameras.main.setBounds(0, 0, map.worldW, map.worldH);

    const zoom = Math.min(
      this.scale.width  / map.worldW,
      this.scale.height / map.worldH,
    ) * 0.95;
    this.cameras.main.setZoom(zoom);
    this.cameras.main.centerOn(map.worldW / 2, map.worldH / 2);

    this.drawPath(map);
    this.drawPathDashes(map);
    this.drawSlots(map);
    this.drawEntrance(map);
    this.drawTower(map);

    if ($pvbGame.get().shopPhase) {
      // Loja já aberta pelo React (restart/jumpToWave): usa o wave já definido no store
      this.pendingWave = $pvbGame.get().wave;
    } else {
      // Primeira carga: usa devStartWave e abre a loja
      const startWave = $devStartWave.get();
      $pvbGame.set({ ...$pvbGame.get(), wave: startWave });
      this.pendingWave = startWave;
      pvbOpenShop(pvbRandomOffers());
    }

    this.storeUnsub = $pvbGame.subscribe((state) => {
      if (state.gameOver) {
        playGameOver();
        this.spawnTimer?.remove();
        this.bugs.forEach((b) => b.destroy());
        this.bugs = [];
      }

      // Shop closed → start the pending wave
      if (this.prevShopPhase && !state.shopPhase && this.pendingWave !== null) {
        const wave = this.pendingWave;
        this.pendingWave    = null;
        this.waitingNextWave = false;
        this.startWave(wave);
      }
      this.prevShopPhase = state.shopPhase;
    });

    this.events.once("shutdown", () => {
      this.storeUnsub?.();
    });
  }

  update(_time: number, delta: number) {
    const state = $pvbGame.get();
    if (state.gameOver || state.gameWon) return;

    // Bugs
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const bug = this.bugs[i];
      if (!bug.active) {
        this.bugs.splice(i, 1);
      } else {
        bug.update(delta);
      }
    }

    // Plants scan for targets
    for (const plant of this.plants) {
      if (plant.active) plant.update(delta, this.bugs);
    }

    // Projectiles move toward their target
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
      } else {
        proj.update(delta);
      }
    }

    // Wave complete: all bugs gone and tower still alive
    if (this.allBugsSpawned && this.bugs.length === 0 && !this.waitingNextWave) {
      this.waitingNextWave  = true;
      this.weatherRemaining = 0;
      this.waveEvents       = [];
      pvbSetWeather(null);
      $weatherRemainingS.set(0);
      $nextWeatherEvent.set(null);
      const currentWave = $pvbGame.get().wave;
      if (currentWave >= MAX_WAVES) {
        playWin();
        pvbWinGame();
      } else {
        pvbNextWave();
        this.pendingWave = $pvbGame.get().wave;
        pvbOpenShop(pvbRandomOffers());
      }
    }

    this.tickWeather(delta);
  }

  private showFloatingScore(x: number, y: number, points: number) {
    const text = this.add
      .text(x, y - 10, `+${points}`, {
        fontSize: "13px", color: "#ffee00",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(20);

    this.tweens.add({
      targets: text,
      y: y - 40,
      alpha: 0,
      duration: 1500,
      ease: "Power1",
      onComplete: () => text.destroy(),
    });
  }

  private tickWeather(delta: number) {
    const state = $pvbGame.get();
    if (state.shopPhase) return;

    // Cronômetro da wave
    this.waveElapsedMs += delta;
    const elapsedSec = Math.floor(this.waveElapsedMs / 1000);
    if (elapsedSec !== $waveTimer.get()) $waveTimer.set(elapsedSec);

    // Dispara eventos agendados
    for (let i = this.waveEvents.length - 1; i >= 0; i--) {
      if (this.waveElapsedMs >= this.waveEvents[i].startAt) {
        const { type } = this.waveEvents.splice(i, 1)[0];
        this.startWeatherEvent(type);
      }
    }

    // Toca o evento ativo
    if (state.weather) {
      this.weatherRemaining -= delta;
      if (this.weatherRemaining <= 0) {
        if (state.weather === "tempestade") {
          this.bugs.forEach(b => { if (b.active) b.weatherMult = 1; });
        }
        pvbSetWeather(null);
      }
    }

    // Atualiza atoms de display (só muda quando o valor em segundos muda)
    const remS = state.weather ? Math.max(0, Math.ceil(this.weatherRemaining / 1000)) : 0;
    if (remS !== $weatherRemainingS.get()) $weatherRemainingS.set(remS);

    const nextEv = this.waveEvents.length > 0
      ? this.waveEvents.reduce((a, b) => a.startAt < b.startAt ? a : b)
      : null;
    const nextInS = nextEv ? Math.max(0, Math.ceil((nextEv.startAt - this.waveElapsedMs) / 1000)) : null;
    const curNext = $nextWeatherEvent.get();
    if (nextInS === null) {
      if (curNext !== null) $nextWeatherEvent.set(null);
    } else if (!curNext || curNext.type !== nextEv!.type || curNext.inSeconds !== nextInS) {
      $nextWeatherEvent.set({ type: nextEv!.type, inSeconds: nextInS });
    }
  }

  private startWeatherEvent(type: WeatherType) {
    const duration = Phaser.Math.Between(15000, 20000);
    this.weatherRemaining = duration;

    if (type === "tempestade") {
      this.bugs.forEach(b => { if (b.active) b.weatherMult = 1.3; });
    }
    // "sol"   → buff no Girassol, tratado em Plant.ts
    // "geada" → buff na Pimenta (slow +50%), tratado em Plant.ts

    pvbSetWeather(type);
    this.showWeatherBanner(type);
    playWeatherStart(type);
  }

  private showWeatherBanner(type: WeatherType) {
    const labels: Record<WeatherType, string> = {
      sol:        "☀️ Sol Forte!",
      tempestade: "🌪️ Tempestade!",
      geada:      "❄️ Geada!",
    };
    const text = this.add
      .text(this.scale.width / 2, this.scale.height / 3, labels[type], {
        fontSize: "36px", color: "#ffffff",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 5,
      })
      .setOrigin(0.5).setDepth(50).setScrollFactor(0);
    this.time.delayedCall(2000, () => { if (text.active) text.destroy(); });
  }

  private showWaveAnnouncement(wave: number) {
    const cx = this.scale.width  / 2;
    const cy = this.scale.height / 2;
    const text = this.add
      .text(cx, cy, `Wave ${wave}!`, {
        fontSize: "42px", color: "#ffffff",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setScrollFactor(0);

    this.time.delayedCall(1500, () => { if (text.active) text.destroy(); });
  }

  private spawnBug(
    config: BugConfig,
    waypointIndex = 1,
    startX?: number,
    startY?: number,
  ) {
    const bug = new Bug(
      this,
      config,
      FLOOR_1_MAP.waypoints,
      () => { pvbDamageTower(); playTowerDamage(); },
      (x, y, wpIdx) => {
        pvbAddEnergy(config.energyDrop);
        pvbAddScore(config.points);
        this.showFloatingScore(x, y, config.points);
        playBugDeath();
        if (config.spawnOnDeath) {
          const count = config.spawnOnDeath.length;
          config.spawnOnDeath.forEach((type, i) => {
            const offset = (i - (count - 1) / 2) * 16;
            this.spawnBug(BUG_CONFIGS[type], wpIdx, x + offset, y + offset);
          });
        }
      },
      waypointIndex,
      startX,
      startY,
    );
    this.bugs.push(bug);
    // Aplica efeito climático ativo a bugs recém-spawnados
    // (sol e geada afetam apenas plantas — só tempestade afeta bugs)
    if ($pvbGame.get().weather === "tempestade") bug.weatherMult = 1.3;
  }

  private startWave(wave: number) {
    this.allBugsSpawned  = false;
    this.waitingNextWave = false;
    this.waveElapsedMs   = 0;
    $waveTimer.set(0);

    // 1 evento pró-jogador (sol ou geada) + 1 evento pró-bug (tempestade) por wave
    const playerType: WeatherType = Math.random() < 0.5 ? "sol" : "geada";
    const bugType:    WeatherType = "tempestade";
    const firstIsBug  = Math.random() < 0.5;
    this.waveEvents = [
      { type: firstIsBug ? bugType : playerType,    startAt: 20000 },
      { type: firstIsBug ? playerType : bugType,    startAt: 60000 },
    ];

    this.showWaveAnnouncement(wave);
    playWaveStart(wave);

    const filter = $devBugFilter.get();
    const types: BugType[] = filter
      ? [filter]
      : WAVE_BUG_TYPES[Math.min(wave - 1, WAVE_BUG_TYPES.length - 1)];
    const total = bugsForWave(wave);
    let spawnCount = 0;

    this.spawnTimer = this.time.addEvent({
      delay: SPAWN_INTERVAL,
      repeat: total - 1,
      callback: () => {
        if ($pvbGame.get().gameOver) return;
        const type = types[spawnCount % types.length];
        this.spawnBug(BUG_CONFIGS[type]);
        spawnCount++;
        if (this.spawnTimer && this.spawnTimer.repeatCount === 0) {
          this.allBugsSpawned = true;
        }
      },
    });
  }

  // ── Slot click ─────────────────────────────────────────────────────────

  private onSlotClick(slot: SlotObject) {
    const state = $pvbGame.get();
    if (slot.occupied || state.gameOver || state.shopPhase) return;
    const type   = $selectedPlant.get();
    const config = PLANT_CONFIGS[type];
    const inField = state.plantsInField[type] ?? 0;
    const cost   = getScaledCost(config, inField);
    if (!pvbSpendEnergy(cost)) return;

    pvbPlantPlaced(type);
    slot.occupied = true;
    slot.fill.setFillStyle(C_SLOT_EMPTY);
    playPlantPlaced();
    this.plants.push(new Plant(this, slot.worldX, slot.worldY, config, this.projectiles));
  }

  // ── Map drawing ────────────────────────────────────────────────────────

  private drawPath(map: MapLayout) {
    const g  = this.add.graphics();
    const hw = map.pathHalfWidth;
    g.fillStyle(C_PATH, 1);

    const pts = map.waypoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];

      if (a.y === b.y) {
        const x1 = Math.min(a.x, b.x) - hw;
        const w  = Math.abs(b.x - a.x) + hw * 2;
        g.fillRect(x1, a.y - hw, w, hw * 2);
      } else {
        const y1 = Math.min(a.y, b.y) - hw;
        const h  = Math.abs(b.y - a.y) + hw * 2;
        g.fillRect(a.x - hw, y1, hw * 2, h);
      }
    }
  }

  private drawPathDashes(map: MapLayout) {
    const g = this.add.graphics();
    g.fillStyle(0xa08855, 0.45);
    const STEP = 22;
    const DS   = 5;
    const pts  = map.waypoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const steps = Math.floor(len / STEP);
      for (let j = 1; j < steps; j++) {
        const t  = j / steps;
        const cx = a.x + dx * t;
        const cy = a.y + dy * t;
        g.fillRect(cx - DS / 2, cy - DS / 2, DS, DS);
      }
    }
  }

  private drawSlots(map: MapLayout) {
    const s = map.slotSize;
    this.slotObjects = [];

    for (const slotPos of map.plantSlots) {
      // Bright green border (not interactive)
      this.add.rectangle(slotPos.x, slotPos.y, s + 6, s + 6, C_SLOT_BORDER);

      // Dark green fill — this one listens for clicks
      const fill = this.add
        .rectangle(slotPos.x, slotPos.y, s, s, C_SLOT_EMPTY)
        .setInteractive({ useHandCursor: true });

      const slot: SlotObject = {
        fill,
        worldX: slotPos.x,
        worldY: slotPos.y,
        occupied: false,
      };

      fill.on("pointerdown", () => this.onSlotClick(slot));
      fill.on("pointerover", () => {
        if (slot.occupied) return;
        const state   = $pvbGame.get();
        const cfg     = PLANT_CONFIGS[$selectedPlant.get()];
        const inField = state.plantsInField[$selectedPlant.get()] ?? 0;
        const cost    = getScaledCost(cfg, inField);
        const canAfford = state.energy >= cost;
        fill.setFillStyle(canAfford ? C_SLOT_HOVER : C_SLOT_NO_ENERGY);
      });
      fill.on("pointerout", () => {
        if (!slot.occupied) fill.setFillStyle(C_SLOT_EMPTY);
      });

      this.slotObjects.push(slot);
    }
  }

  private drawEntrance(map: MapLayout) {
    const { x, y } = map.entrance;
    this.add.rectangle(x, y, 40, 50, C_ENTRY);
    this.add.text(x, y - 36, "SPAWN", FONT).setOrigin(0.5);
  }

  private drawTower(map: MapLayout) {
    const { x, y } = map.tower;
    this.add.rectangle(x, y, 60, 60, C_TOWER);
    this.add.text(x, y, "TORRE", { ...FONT, fontSize: "13px", fontStyle: "bold" })
      .setOrigin(0.5);
  }
}
