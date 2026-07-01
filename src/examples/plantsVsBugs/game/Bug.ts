import Phaser from "phaser";
import type { MapWaypoint } from "./maps/floor1";
import { $pvbGame, type BugType } from "../lib/plantsVsBugsStore";

export type { BugType };

export interface BugConfig {
  type: BugType;
  hp: number;
  speed: number;
  size: number;
  color: number;
  energyDrop: number;
  points: number;
  emoji: string;
  spawnOnDeath?: BugType[];
}

export const BUG_CONFIGS: Record<BugType, BugConfig> = {
  formiga:  { type: "formiga",  hp: 3, speed: 80,  size: 22, color: 0xff3333, energyDrop: 10, points: 10, emoji: "🐜" },
  besouro:  { type: "besouro",  hp: 8, speed: 40,  size: 30, color: 0x3355cc, energyDrop: 25, points: 30, emoji: "🪲" },
  mosquito: { type: "mosquito", hp: 2, speed: 160, size: 14, color: 0xaa33cc, energyDrop: 8,  points: 20, emoji: "🦟" },
  lagarta:  { type: "lagarta",  hp: 5, speed: 55,  size: 24, color: 0x33aa33, energyDrop: 15, points: 25, emoji: "🐛",
              spawnOnDeath: ["formiga", "formiga"] },
};

const BAR_H      = 4;
const BAR_OFFSET = 16;

export class Bug extends Phaser.GameObjects.Rectangle {
  private waypointIndex: number;
  private readonly config: BugConfig;
  private readonly waypoints: MapWaypoint[];
  private readonly onReachedTower: () => void;
  private readonly onKilled?: (x: number, y: number, waypointIndex: number) => void;
  private hp: number;

  private readonly hpBarBg: Phaser.GameObjects.Rectangle;
  private readonly hpBar:   Phaser.GameObjects.Rectangle;
  private readonly label:   Phaser.GameObjects.Text;
  public  weatherMult = 1;
  private slowFactor  = 1;
  private slowMs      = 0;
  private burnMs      = 0;
  private burnTickMs  = 0;
  private burnLabel?: Phaser.GameObjects.Text;
  private slowLabel?: Phaser.GameObjects.Text;
  private rootLabel?: Phaser.GameObjects.Text;

  constructor(
    scene: Phaser.Scene,
    config: BugConfig,
    waypoints: MapWaypoint[],
    onReachedTower: () => void,
    onKilled?: (x: number, y: number, waypointIndex: number) => void,
    startWaypointIndex = 1,
    startX?: number,
    startY?: number,
  ) {
    const x = startX ?? waypoints[0].x;
    const y = startY ?? waypoints[0].y;
    super(scene, x, y, config.size, config.size, config.color);
    scene.add.existing(this);
    this.setDepth(10);

    this.config          = config;
    this.waypoints       = waypoints;
    this.waypointIndex   = startWaypointIndex;
    this.onReachedTower  = onReachedTower;
    this.onKilled        = onKilled;
    this.hp              = config.hp;

    const barW = config.size;
    this.hpBarBg = scene.add
      .rectangle(x - barW / 2, y - BAR_OFFSET, barW, BAR_H, 0x333333)
      .setDepth(11).setOrigin(0, 0.5);
    this.hpBar = scene.add
      .rectangle(x - barW / 2, y - BAR_OFFSET, barW, BAR_H, 0xff3333)
      .setDepth(12).setOrigin(0, 0.5);

    const fontSize = config.size <= 14 ? "10px" : config.size <= 22 ? "13px" : "16px";
    this.label = scene.add
      .text(x, y, config.emoji, { fontSize })
      .setOrigin(0.5)
      .setDepth(13);
  }

  applyEffect(factor: number, durationMs: number) {
    if (!this.active) return;
    const strongerFactor = factor < this.slowFactor;
    // Only extend duration when the incoming effect is at least as strong,
    // preventing a weaker slow from extending a root's duration.
    const longerDuration = durationMs > this.slowMs && factor <= this.slowFactor;
    if (strongerFactor || longerDuration) {
      this.slowFactor = Math.min(factor, this.slowFactor);
      this.slowMs     = Math.max(durationMs, this.slowMs);
      this.setFillStyle(this.slowFactor === 0 ? 0x44ff44 : 0xff8800);
      this.updateEffectLabels();
    }
  }

  private updateEffectLabels() {
    if (this.slowFactor === 0) {
      this.slowLabel?.destroy(); this.slowLabel = undefined;
      if (!this.rootLabel) {
        this.rootLabel = this.scene.add
          .text(this.x, this.y - BAR_OFFSET - 10, "ENRAIZADO", {
            fontSize: "9px", color: "#44ff44",
            fontFamily: "monospace", stroke: "#000000", strokeThickness: 2,
          })
          .setOrigin(0.5, 1)
          .setDepth(15);
      }
    } else if (this.slowFactor < 1) {
      this.rootLabel?.destroy(); this.rootLabel = undefined;
      const isGeada = $pvbGame.get().weather === "geada";
      const txt     = isGeada ? "SUPER LENTO" : "LENTO";
      const col     = isGeada ? "#88ddff"     : "#ff8800";
      if (!this.slowLabel) {
        this.slowLabel = this.scene.add
          .text(this.x, this.y - BAR_OFFSET - 10, txt, {
            fontSize: "9px", color: col,
            fontFamily: "monospace", stroke: "#000000", strokeThickness: 2,
          })
          .setOrigin(0.5, 1)
          .setDepth(15);
      } else {
        this.slowLabel.setText(txt).setColor(col);
      }
    }
  }

  applyBurn(durationMs: number) {
    if (!this.active) return;
    if (this.burnMs > 0) return; // já queimando — não acumula
    this.burnMs     = durationMs;
    this.burnTickMs = 3000;
    this.burnLabel  = this.scene.add
      .text(this.x + this.config.size / 2 + 2, this.y - 10, "🔥", { fontSize: "11px" })
      .setDepth(14)
      .setOrigin(0, 0.5);
  }

  takeDamage(amount: number, isBurn = false) {
    this.showDamageFloat(
      isBurn ? `🔥-${amount}` : `-${amount}`,
      isBurn ? "#ff8800" : "#ff4444",
    );
    this.hp -= amount;
    if (this.hp <= 0) {
      this.onKilled?.(this.x, this.y, this.waypointIndex);
      this.destroy();
    } else {
      this.hpBar.setSize(this.config.size * (this.hp / this.config.hp), BAR_H);
    }
  }

  private showDamageFloat(label: string, color: string) {
    if (!this.active || !this.scene) return;
    const offsetX = (Math.random() - 0.5) * 14;
    const text = this.scene.add
      .text(this.x + offsetX, this.y - this.config.size / 2 - 2, label, {
        fontSize: "10px", color,
        fontFamily: "monospace", stroke: "#000000", strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setDepth(25);
    this.scene.tweens.add({
      targets: text,
      y: text.y - 22,
      alpha: 0,
      duration: 700,
      ease: "Power1",
      onComplete: () => text.destroy(),
    });
  }

  update(delta: number) {
    if (this.waypointIndex >= this.waypoints.length) return;

    // Tick slow/root effect
    if (this.slowMs > 0) {
      this.slowMs -= delta;
      if (this.slowMs <= 0) {
        this.slowMs     = 0;
        this.slowFactor = 1;
        this.setFillStyle(this.config.color);
        this.slowLabel?.destroy(); this.slowLabel = undefined;
        this.rootLabel?.destroy(); this.rootLabel = undefined;
      }
    }

    // Tick burn effect
    if (this.burnMs > 0) {
      this.burnMs     -= delta;
      this.burnTickMs -= delta;
      if (this.burnTickMs <= 0) {
        this.burnTickMs += 3000;
        this.takeDamage(1, true);
        if (!this.active) return;
      }
      if (this.burnMs <= 0) {
        this.burnMs     = 0;
        this.burnTickMs = 0;
        this.burnLabel?.destroy();
        this.burnLabel  = undefined;
      }
    }

    const target = this.waypoints[this.waypointIndex];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const move = this.config.speed * this.slowFactor * this.weatherMult * (delta / 1000);

    if (dist <= move) {
      this.x = target.x;
      this.y = target.y;
      this.waypointIndex++;

      if (this.waypointIndex >= this.waypoints.length) {
        this.onReachedTower();
        this.destroy();
        return;
      }
    } else {
      this.x += (dx / dist) * move;
      this.y += (dy / dist) * move;
    }

    const barX   = this.x - this.config.size / 2;
    const barY   = this.y - BAR_OFFSET;
    const labelY = barY - 10;
    this.hpBarBg.setPosition(barX, barY);
    this.hpBar.setPosition(barX, barY);
    this.label.setPosition(this.x, this.y);
    this.burnLabel?.setPosition(this.x + this.config.size / 2 + 2, this.y - 10);
    this.slowLabel?.setPosition(this.x, labelY);
    this.rootLabel?.setPosition(this.x, labelY);
  }

  destroy(fromScene?: boolean) {
    this.hpBarBg.destroy();
    this.hpBar.destroy();
    this.label.destroy();
    this.burnLabel?.destroy();
    this.slowLabel?.destroy();
    this.rootLabel?.destroy();
    super.destroy(fromScene);
  }
}
