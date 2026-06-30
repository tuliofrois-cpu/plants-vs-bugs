import Phaser from "phaser";
import type { MapWaypoint } from "./maps/floor1";
import type { BugType } from "../lib/plantsVsBugsStore";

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

  takeDamage(amount: number) {
    this.hp -= amount;
    if (this.hp <= 0) {
      this.onKilled?.(this.x, this.y, this.waypointIndex);
      this.destroy();
    } else {
      this.hpBar.setSize(this.config.size * (this.hp / this.config.hp), BAR_H);
    }
  }

  update(delta: number) {
    if (this.waypointIndex >= this.waypoints.length) return;

    const target = this.waypoints[this.waypointIndex];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const move = this.config.speed * (delta / 1000);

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

    const barX = this.x - this.config.size / 2;
    const barY = this.y - BAR_OFFSET;
    this.hpBarBg.setPosition(barX, barY);
    this.hpBar.setPosition(barX, barY);
    this.label.setPosition(this.x, this.y);
  }

  destroy(fromScene?: boolean) {
    this.hpBarBg.destroy();
    this.hpBar.destroy();
    this.label.destroy();
    super.destroy(fromScene);
  }
}
