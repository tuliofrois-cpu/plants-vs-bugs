import Phaser from "phaser";
import { FLOOR_1_MAP, GRID_COLS, computeCoveredTileIndices, type MapLayout } from "./maps/floor1";
import { Bug, BUG_CONFIGS, type BugConfig } from "./Bug";
import { Plant, PLANT_CONFIGS, getScaledCost } from "./Plant";
import { Projectile } from "./Projectile";
import { $devBugFilter, $devMode, $devStartWave, $hoveredSlotPlant, $nextWeatherEvent, $pvbGame, $selectedPlant, $waveTimer, $weatherRemainingS, pvbAddEnergy, pvbAddScore, pvbDamageTower, pvbNextWave, pvbOpenShop, pvbPlantPlaced, pvbRandomOffers, pvbSellPlant, pvbSetWeather, pvbSpendEnergy, pvbToggleSellMode, pvbWinGame, type BugType, type PlantType, type WeatherType } from "../lib/plantsVsBugsStore";
import { playBugDeath, playGameOver, playPlantPlaced, playTowerDamage, playWaveStart, playWeatherStart, playWin } from "../lib/pvbAudio";

// Visual palette
const C_PATH           = 0x8b7355;
const C_PATH_GRID      = 0x7a6645;
const C_PATH_DOT       = 0xa08855;
const C_SLOT_EMPTY     = 0x1a5c1a;
const C_SLOT_HOVER     = 0x2a7a2a;
const C_SLOT_NO_ENERGY = 0x5c1a1a;
const C_SLOT_BORDER    = 0x44cc44;
const C_TOWER          = 0xd4a017;
const C_ENTRY          = 0x3a7ebf;
const FONT = { fontSize: "11px", color: "#ffffff", fontFamily: "monospace" };

const SPAWN_INTERVAL = 2000;
const MAX_WAVES      = 5;

const WAVE_BUG_TYPES: BugType[][] = [
  ["formiga"],
  ["formiga", "besouro"],
  ["mosquito", "formiga", "mosquito"],
  ["formiga", "besouro", "mosquito"],
  ["formiga", "lagarta", "besouro", "mosquito"],
];

function bugsForWave(wave: number) { return 3 + wave * 2; }

interface SlotObject {
  fill: Phaser.GameObjects.Rectangle;
  worldX: number;
  worldY: number;
  occupied: boolean;
  plant?: Plant;
  plantType?: PlantType;
}

export class PlantsVsBugsScene extends Phaser.Scene {
  private bugs: Bug[] = [];
  private plants: Plant[] = [];
  private projectiles: Projectile[] = [];
  private slotObjects: SlotObject[] = [];
  private rangeGfx?: Phaser.GameObjects.Graphics;
  private coordObjects: Phaser.GameObjects.GameObject[] = [];
  private devUnsub?: () => void;
  private spawnTimer?: Phaser.Time.TimerEvent;
  private storeUnsub?: () => void;
  private sellBtnBg?: Phaser.GameObjects.Rectangle;
  private sellBtnLabel?: Phaser.GameObjects.Text;
  private allBugsSpawned  = false;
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

    this.rangeGfx = this.add.graphics().setDepth(3);
    this.drawFrame(map);
    this.drawPath(map);
    this.drawSlots(map);
    this.drawEntrance(map);
    this.drawTower(map);
    this.createSellButton(map);

    if ($pvbGame.get().shopPhase) {
      this.pendingWave = $pvbGame.get().wave;
    } else {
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

      if (this.prevShopPhase && !state.shopPhase && this.pendingWave !== null) {
        const wave = this.pendingWave;
        this.pendingWave    = null;
        this.waitingNextWave = false;
        this.startWave(wave);
      }
      this.prevShopPhase = state.shopPhase;

      // Sync sell button appearance
      if (this.sellBtnBg && this.sellBtnLabel) {
        const visible = !state.gameOver && !state.gameWon;
        this.sellBtnBg.setVisible(visible).setActive(visible);
        this.sellBtnLabel.setVisible(visible);
        this.sellBtnBg.setFillStyle(state.sellMode ? 0x7a0000 : 0x2a0808);
      }
    });

    this.devUnsub = $devMode.subscribe((on) => this.drawCoordinates(on));

    this.events.once("shutdown", () => {
      this.storeUnsub?.();
      this.devUnsub?.();
    });
  }

  update(_time: number, delta: number) {
    const state = $pvbGame.get();
    if (state.gameOver || state.gameWon) return;

    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const bug = this.bugs[i];
      if (!bug.active) this.bugs.splice(i, 1);
      else bug.update(delta);
    }

    for (const plant of this.plants) {
      if (plant.active) plant.update(delta, this.bugs);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) this.projectiles.splice(i, 1);
      else proj.update(delta);
    }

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

  // ── Weather ────────────────────────────────────────────────────────────

  private tickWeather(delta: number) {
    const state = $pvbGame.get();
    if (state.shopPhase) return;

    this.waveElapsedMs += delta;
    const elapsedSec = Math.floor(this.waveElapsedMs / 1000);
    if (elapsedSec !== $waveTimer.get()) $waveTimer.set(elapsedSec);

    for (let i = this.waveEvents.length - 1; i >= 0; i--) {
      if (this.waveElapsedMs >= this.waveEvents[i].startAt) {
        const { type } = this.waveEvents.splice(i, 1)[0];
        this.startWeatherEvent(type);
      }
    }

    if (state.weather) {
      this.weatherRemaining -= delta;
      if (this.weatherRemaining <= 0) {
        if (state.weather === "tempestade") {
          this.bugs.forEach(b => { if (b.active) b.weatherMult = 1; });
        }
        pvbSetWeather(null);
      }
    }

    const remS = state.weather ? Math.max(0, Math.ceil(this.weatherRemaining / 1000)) : 0;
    if (remS !== $weatherRemainingS.get()) $weatherRemainingS.set(remS);

    const nextEv  = this.waveEvents.length > 0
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
    const text = this.add
      .text(this.scale.width / 2, this.scale.height / 2, `Wave ${wave}!`, {
        fontSize: "42px", color: "#ffffff",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 5,
      })
      .setOrigin(0.5).setDepth(50).setScrollFactor(0);
    this.time.delayedCall(1500, () => { if (text.active) text.destroy(); });
  }

  // ── Bug spawning ────────────────────────────────────────────────────────

  private spawnBug(config: BugConfig, waypointIndex = 1, startX?: number, startY?: number) {
    const bug = new Bug(
      this, config, FLOOR_1_MAP.waypoints,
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
      waypointIndex, startX, startY,
    );
    this.bugs.push(bug);
    if ($pvbGame.get().weather === "tempestade") bug.weatherMult = 1.3;
  }

  private startWave(wave: number) {
    this.allBugsSpawned  = false;
    this.waitingNextWave = false;
    this.waveElapsedMs   = 0;
    $waveTimer.set(0);

    const playerType: WeatherType = Math.random() < 0.5 ? "sol" : "geada";
    const firstIsBug  = Math.random() < 0.5;
    this.waveEvents = [
      { type: firstIsBug ? "tempestade" : playerType, startAt: 20000 },
      { type: firstIsBug ? playerType : "tempestade", startAt: 60000 },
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

  // ── Slot interaction ────────────────────────────────────────────────────

  private onSlotClick(slot: SlotObject) {
    const state = $pvbGame.get();
    if (slot.occupied || state.gameOver || state.shopPhase) return;
    const type    = $selectedPlant.get();
    const config  = PLANT_CONFIGS[type];
    const inField = state.plantsInField[type] ?? 0;
    const cost    = getScaledCost(config, inField);
    if (!pvbSpendEnergy(cost)) return;

    pvbPlantPlaced(type);
    slot.occupied  = true;
    slot.plantType = type;
    slot.fill.setFillStyle(C_SLOT_EMPTY);
    playPlantPlaced();
    slot.plant = new Plant(this, slot.worldX, slot.worldY, config, this.projectiles);
    this.plants.push(slot.plant);
  }

  // ── Range highlight ─────────────────────────────────────────────────────

  private showRangeHighlight(slotX: number, slotY: number) {
    if (!this.rangeGfx) return;
    this.rangeGfx.clear();
    const type   = $selectedPlant.get();
    const config = PLANT_CONFIGS[type];
    if (config.rangeTiles === 0) return;
    const pathTiles     = FLOOR_1_MAP.pathTiles;
    const coveredIdx    = computeCoveredTileIndices(slotX, slotY, config.rangeTiles, pathTiles);
    const ts            = FLOOR_1_MAP.tileSize;
    this.rangeGfx.fillStyle(0xffdd00, 0.3);
    this.rangeGfx.lineStyle(1, 0xffdd00, 0.7);
    for (const idx of coveredIdx) {
      const tile = pathTiles[idx];
      this.rangeGfx.fillRect(tile.x - ts / 2, tile.y - ts / 2, ts, ts);
      this.rangeGfx.strokeRect(tile.x - ts / 2, tile.y - ts / 2, ts, ts);
    }
  }

  private clearRangeHighlight() {
    this.rangeGfx?.clear();
  }

  // ── Map drawing ─────────────────────────────────────────────────────────

  private drawFrame(map: MapLayout) {
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(0x111111, 1);
    g.fillRect(map.frameX, map.frameY, map.frameW, map.frameH);
  }

  private createSellButton(map: MapLayout) {
    const btnX = map.frameX + map.frameW / 2;
    const gridBottom = map.gridOffsetY + map.rows * map.tileSize;
    const frameBottom = map.frameY + map.frameH;
    const btnY = (gridBottom + frameBottom) / 2;

    this.sellBtnBg = this.add
      .rectangle(btnX, btnY, 148, 24, 0x2a0808)
      .setInteractive({ useHandCursor: true })
      .setDepth(6);

    this.sellBtnLabel = this.add
      .text(btnX, btnY, "🗑️ VENDER (-50 ⚡)", { ...FONT, fontSize: "10px" })
      .setOrigin(0.5)
      .setDepth(7);

    this.sellBtnBg.on("pointerdown", () => {
      const s = $pvbGame.get();
      if (!s.gameOver && !s.gameWon) pvbToggleSellMode();
    });
    this.sellBtnBg.on("pointerover", () => {
      this.sellBtnBg?.setFillStyle(0x4a1818);
    });
    this.sellBtnBg.on("pointerout", () => {
      this.sellBtnBg?.setFillStyle($pvbGame.get().sellMode ? 0x7a0000 : 0x2a0808);
    });
  }

  private drawPath(map: MapLayout) {
    const ts    = map.tileSize;
    const g     = this.add.graphics().setDepth(0);
    const first = map.pathTiles[0];
    const last  = map.pathTiles[map.pathTiles.length - 1];

    g.fillStyle(C_PATH, 1);

    // Extension strips: connect SPAWN and TORRE visuals to the grid path
    // Left strip: canvas left edge → first grid tile (row 3, outside grid)
    g.fillRect(0, first.y - ts / 2, first.x - ts / 2, ts);
    // Right strip: last grid tile → canvas right edge (row 9, outside grid)
    const lastRight = last.x + ts / 2;
    g.fillRect(lastRight, last.y - ts / 2, map.worldW - lastRight, ts);

    // Fill grid path tiles
    for (const tile of map.pathTiles) {
      g.fillRect(tile.x - ts / 2, tile.y - ts / 2, ts, ts);
    }

    // Grid lines on path tiles
    g.lineStyle(1, C_PATH_GRID, 0.4);
    for (const tile of map.pathTiles) {
      g.strokeRect(tile.x - ts / 2, tile.y - ts / 2, ts, ts);
    }

    // Center dots (texture)
    g.fillStyle(C_PATH_DOT, 0.35);
    const ds = 4;
    for (const tile of map.pathTiles) {
      g.fillRect(tile.x - ds / 2, tile.y - ds / 2, ds, ds);
    }
  }

  private drawSlots(map: MapLayout) {
    const s = map.slotSize;
    this.slotObjects = [];

    for (const slotPos of map.plantSlots) {
      this.add.rectangle(slotPos.x, slotPos.y, s + 6, s + 6, C_SLOT_BORDER).setDepth(1);

      const fill = this.add
        .rectangle(slotPos.x, slotPos.y, s, s, C_SLOT_EMPTY)
        .setInteractive({ useHandCursor: true })
        .setDepth(2);

      const slot: SlotObject = {
        fill, worldX: slotPos.x, worldY: slotPos.y, occupied: false,
      };

      fill.on("pointerdown", () => {
        const state = $pvbGame.get();
        if (state.sellMode) {
          if (slot.occupied && slot.plant && slot.plantType) {
            const type = slot.plantType;
            slot.plant.destroy();
            const idx = this.plants.indexOf(slot.plant);
            if (idx !== -1) this.plants.splice(idx, 1);
            slot.occupied  = false;
            slot.plant     = undefined;
            slot.plantType = undefined;
            fill.setFillStyle(C_SLOT_EMPTY);
            pvbSellPlant(type);
          }
          return;
        }
        this.onSlotClick(slot);
      });

      fill.on("pointerover", () => {
        const state = $pvbGame.get();
        if (slot.occupied) {
          if (state.sellMode && slot.plant) slot.plant.setFillStyle(0x8b0000);
          $hoveredSlotPlant.set(slot.plantType ?? null);
          return;
        }
        if (state.gameOver) return;
        if (state.shopPhase) {
          // Preview range so the player can plan placement before starting the wave
          fill.setFillStyle(C_SLOT_HOVER);
          this.showRangeHighlight(slot.worldX, slot.worldY);
          return;
        }
        const cfg     = PLANT_CONFIGS[$selectedPlant.get()];
        const inField = state.plantsInField[$selectedPlant.get()] ?? 0;
        const cost    = getScaledCost(cfg, inField);
        fill.setFillStyle(state.energy >= cost ? C_SLOT_HOVER : C_SLOT_NO_ENERGY);
        this.showRangeHighlight(slot.worldX, slot.worldY);
      });

      fill.on("pointerout", () => {
        if (slot.occupied) {
          if (slot.plant && slot.plantType) {
            slot.plant.setFillStyle(PLANT_CONFIGS[slot.plantType].color);
          }
          $hoveredSlotPlant.set(null);
          return;
        }
        fill.setFillStyle(C_SLOT_EMPTY);
        $hoveredSlotPlant.set(null);
        this.clearRangeHighlight();
      });

      this.slotObjects.push(slot);
    }
  }

  private drawEntrance(map: MapLayout) {
    const { x, y } = map.entrance;
    const ts = map.tileSize;
    this.add.rectangle(x, y, ts * 0.8, ts, C_ENTRY).setDepth(4);
    this.add.text(x, y, "INÍCIO", { ...FONT, fontSize: "8px" }).setOrigin(0.5).setDepth(5);
  }

  private drawTower(map: MapLayout) {
    const { x, y } = map.tower;
    const ts = map.tileSize;
    this.add.rectangle(x, y, ts * 0.8, ts, C_TOWER).setDepth(4);
    this.add.text(x, y, "BASE", { ...FONT, fontSize: "9px", fontStyle: "bold" }).setOrigin(0.5).setDepth(5);
  }

  // ── Coordinate grid (DEV mode only) ────────────────────────────────────

  private drawCoordinates(show: boolean) {
    this.coordObjects.forEach(o => (o as Phaser.GameObjects.GameObject).destroy());
    this.coordObjects = [];
    if (!show) return;

    const { tileSize: ts, gridOffsetX: ox, gridOffsetY: oy, cols, rows } = FLOOR_1_MAP;

    // Column letters (A–M) in the top margin
    for (let c = 0; c < cols; c++) {
      const x = ox + c * ts + ts / 2;
      this.coordObjects.push(
        this.add.text(x, oy / 2, GRID_COLS[c], {
          fontSize: "12px", color: "#ffff00",
          fontFamily: "monospace", stroke: "#000000", strokeThickness: 2,
        }).setOrigin(0.5).setDepth(60),
      );
    }

    // Row numbers (1–10) in the left margin
    for (let r = 0; r < rows; r++) {
      const y = oy + r * ts + ts / 2;
      this.coordObjects.push(
        this.add.text(ox / 2, y, String(r + 1), {
          fontSize: "12px", color: "#ffff00",
          fontFamily: "monospace", stroke: "#000000", strokeThickness: 2,
        }).setOrigin(0.5).setDepth(60),
      );
    }

    // Tiny "A1"-style label in top-left corner of every tile
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = ox + c * ts + 3;
        const y = oy + r * ts + 3;
        this.coordObjects.push(
          this.add.text(x, y, `${GRID_COLS[c]}${r + 1}`, {
            fontSize: "7px", color: "#ffff44",
            fontFamily: "monospace",
          }).setOrigin(0, 0).setDepth(60).setAlpha(0.55),
        );
      }
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────

  private showFloatingScore(x: number, y: number, points: number) {
    const text = this.add
      .text(x, y - 10, `+${points}`, {
        fontSize: "13px", color: "#ffee00",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 3,
      })
      .setOrigin(0.5).setDepth(20);
    this.tweens.add({
      targets: text, y: y - 40, alpha: 0, duration: 1500, ease: "Power1",
      onComplete: () => text.destroy(),
    });
  }
}
