import Phaser from "phaser";
import type { Bug } from "./Bug";
import { Projectile } from "./Projectile";
import { $pvbGame, pvbAddEnergy, type PlantType } from "../lib/plantsVsBugsStore";
import { FLOOR_1_MAP, computeCoveredTileIndices, nearestPathTileIdx } from "./maps/floor1";

const PLANT_SIZE = 44;

export interface PlantConfig {
  type: PlantType;
  label: string;
  emoji: string;
  color: number;
  range: number;
  rangeTiles: number;
  damage: number;
  fireRate: number; // shots per second (0 = no attack)
  cost: number;
  description: string;
}

export const PLANT_CONFIGS: Record<PlantType, PlantConfig> = {
  cactus: {
    type: "cactus", label: "Cacto", emoji: "🌵",
    color: 0x1a6b1a, range: 130, rangeTiles: 3, damage: 1, fireRate: 1, cost: 50,
    description: "Atira projéteis no bug mais próximo no alcance.",
  },
  mushroom: {
    type: "mushroom", label: "Cogumelo", emoji: "🍄",
    color: 0x6b3a1a, range: 100, rangeTiles: 2, damage: 1, fireRate: 0.8, cost: 75,
    description: "Causa dano em área em todos os bugs no alcance.",
  },
  sunflower: {
    type: "sunflower", label: "Girassol", emoji: "🌻",
    color: 0xd4a017, range: 0, rangeTiles: 0, damage: 0, fireRate: 0, cost: 40,
    description: "Gera +20 ⚡ a cada 5s. Bônus +10% durante Sol Forte.",
  },
  pimenta: {
    type: "pimenta", label: "Pimenta", emoji: "🌶️",
    color: 0xcc2200, range: 120, rangeTiles: 3, damage: 0, fireRate: 1.2, cost: 60,
    description: "Queimadura + slow 40% por 10s. (❄️ Geada: slow 60%)",
  },
  trepadeira: {
    type: "trepadeira", label: "Trepadeira", emoji: "🌿",
    color: 0x2d5a1b, range: 110, rangeTiles: 3, damage: 0, fireRate: 1 / 3, cost: 65,
    description: "Enraíza o bug mais próximo por 2s a cada 3s.",
  },
};

const SUNFLOWER_INTERVAL = 5000;
const SUNFLOWER_ENERGY   = 20;

// Cost multipliers for 0, 1, 2, 3+ copies already in field
export const COST_MULTIPLIERS = [1, 1.5, 2.2, 3.3];

export function getScaledCost(config: PlantConfig, inField: number): number {
  const m = COST_MULTIPLIERS[Math.min(inField, COST_MULTIPLIERS.length - 1)];
  return Math.round(config.cost * m);
}

export class Plant extends Phaser.GameObjects.Rectangle {
  readonly type: PlantType;
  private readonly config: PlantConfig;
  private readonly projectiles: Projectile[];
  private readonly emojiText: Phaser.GameObjects.Text;
  private readonly coveredTileIndices: Set<number>;
  private cooldown    = 0;
  private energyTimer = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    config: PlantConfig,
    projectiles: Projectile[],
  ) {
    super(scene, x, y, PLANT_SIZE, PLANT_SIZE, config.color);
    scene.add.existing(this);
    this.setDepth(5);
    this.type               = config.type;
    this.config             = config;
    this.projectiles        = projectiles;
    this.emojiText          = scene.add.text(x, y, config.emoji, { fontSize: "22px" }).setOrigin(0.5).setDepth(6);
    this.coveredTileIndices = new Set(
      computeCoveredTileIndices(x, y, config.rangeTiles, FLOOR_1_MAP.pathTiles),
    );
  }

  update(delta: number, bugs: Bug[]) {
    if (this.config.type === "sunflower") {
      if ($pvbGame.get().shopPhase) return;
      this.energyTimer += delta;
      if (this.energyTimer >= SUNFLOWER_INTERVAL) {
        this.energyTimer -= SUNFLOWER_INTERVAL;
        const isSol  = $pvbGame.get().weather === "sol";
        const amount = isSol ? Math.round(SUNFLOWER_ENERGY * 1.1) : SUNFLOWER_ENERGY;
        pvbAddEnergy(amount);
        this.showFloating(`+${amount} ⚡${isSol ? "☀️" : ""}`);
        this.flash(isSol ? 0xffff44 : 0xffffff);
      }
      return;
    }

    this.cooldown -= delta;
    if (this.cooldown > 0) return;

    if (this.config.type === "mushroom") {
      const pts = FLOOR_1_MAP.pathTiles;
      const targets = bugs.filter(b => b.active && this.coveredTileIndices.has(nearestPathTileIdx(b.x, b.y, pts)));
      if (targets.length === 0) return;
      this.cooldown = 1000 / this.config.fireRate;
      targets.forEach(b => b.takeDamage(this.config.damage));
      this.flash(0xffff00);
      return;
    }

    if (this.config.type === "trepadeira") {
      const target = this.findNearest(bugs);
      if (!target) return;
      this.cooldown = 1000 / this.config.fireRate;
      target.applyEffect(0, 2000);
      this.flash(0x44ff44);
      return;
    }

    if (this.config.type === "pimenta") {
      const target = this.findNearest(bugs);
      if (!target) return;
      this.cooldown = 1000 / this.config.fireRate;
      // Geada: +50% no slow → fator 0.4 (60% slow) em vez de 0.6 (40% slow)
      const slowFactor = $pvbGame.get().weather === "geada" ? 0.4 : 0.6;
      this.projectiles.push(
        new Projectile(this.scene, this.x, this.y, target, this.config.damage, (bug) => {
          bug.applyEffect(slowFactor, 10000);
          bug.applyBurn(10000);
        }),
      );
      return;
    }

    // cactus — single target projectile
    const target = this.findNearest(bugs);
    if (!target) return;
    this.cooldown = 1000 / this.config.fireRate;
    this.projectiles.push(new Projectile(this.scene, this.x, this.y, target, this.config.damage));
  }

  private dist(bug: Bug): number {
    const dx = bug.x - this.x;
    const dy = bug.y - this.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  private findNearest(bugs: Bug[]): Bug | null {
    const pts = FLOOR_1_MAP.pathTiles;
    let nearest: Bug | null = null;
    let minDist = Infinity;
    for (const bug of bugs) {
      if (!bug.active) continue;
      if (!this.coveredTileIndices.has(nearestPathTileIdx(bug.x, bug.y, pts))) continue;
      const d = this.dist(bug);
      if (d < minDist) { minDist = d; nearest = bug; }
    }
    return nearest;
  }

  private flash(color: number) {
    this.setFillStyle(color);
    this.scene.time.delayedCall(150, () => {
      if (this.active) this.setFillStyle(this.config.color);
    });
  }

  private showFloating(label: string) {
    const text = this.scene.add
      .text(this.x, this.y - 10, label, {
        fontSize: "13px", color: "#ffee00",
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(20);

    this.scene.tweens.add({
      targets: text,
      y: this.y - 40,
      alpha: 0,
      duration: 1500,
      ease: "Power1",
      onComplete: () => text.destroy(),
    });
  }

  destroy(fromScene?: boolean) {
    this.emojiText.destroy();
    super.destroy(fromScene);
  }
}
