import Phaser from "phaser";
import type { Bug } from "./Bug";

const PROJ_SPEED = 250; // pixels per second
const PROJ_SIZE  = 8;
const PROJ_COLOR = 0x00ff44;
const HIT_DIST   = 10; // pixels — close enough counts as a hit

export class Projectile extends Phaser.GameObjects.Rectangle {
  private readonly target: Bug;
  private readonly damage: number;
  private readonly onHit?: (bug: Bug) => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    target: Bug,
    damage: number,
    onHit?: (bug: Bug) => void,
  ) {
    super(scene, x, y, PROJ_SIZE, PROJ_SIZE, PROJ_COLOR);
    scene.add.existing(this);
    this.setDepth(15);

    this.target = target;
    this.damage = damage;
    this.onHit  = onHit;
  }

  update(delta: number) {
    // Target died before we arrived — disappear
    if (!this.target.active) {
      this.destroy();
      return;
    }

    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const move = PROJ_SPEED * (delta / 1000);

    if (dist <= HIT_DIST || dist <= move) {
      this.target.takeDamage(this.damage);
      this.onHit?.(this.target);
      this.destroy();
    } else {
      this.x += (dx / dist) * move;
      this.y += (dy / dist) * move;
    }
  }
}
