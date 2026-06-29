import Phaser from "phaser";
import type { MapWaypoint } from "./maps/floor1";

const BUG_SPEED  = 80;
const BUG_SIZE   = 22;
const BUG_COLOR  = 0xff3333;
const BUG_HP     = 3;
const BAR_W      = BUG_SIZE;
const BAR_H      = 4;
const BAR_OFFSET = 16;

export class Bug extends Phaser.GameObjects.Rectangle {
  private waypointIndex = 1;
  private readonly waypoints: MapWaypoint[];
  private readonly onReachedTower: () => void;
  private readonly onKilled?: () => void;
  private hp = BUG_HP;

  private readonly hpBarBg: Phaser.GameObjects.Rectangle;
  private readonly hpBar:   Phaser.GameObjects.Rectangle;

  constructor(
    scene: Phaser.Scene,
    waypoints: MapWaypoint[],
    onReachedTower: () => void,
    onKilled?: () => void,
  ) {
    const { x, y } = waypoints[0];
    super(scene, x, y, BUG_SIZE, BUG_SIZE, BUG_COLOR);
    scene.add.existing(this);
    this.setDepth(10);

    this.waypoints      = waypoints;
    this.onReachedTower = onReachedTower;
    this.onKilled       = onKilled;

    this.hpBarBg = scene.add.rectangle(x, y - BAR_OFFSET, BAR_W, BAR_H, 0x333333)
      .setDepth(11).setOrigin(0, 0.5);
    this.hpBar   = scene.add.rectangle(x, y - BAR_OFFSET, BAR_W, BAR_H, 0xff3333)
      .setDepth(12).setOrigin(0, 0.5);
  }

  takeDamage(amount: number) {
    this.hp -= amount;
    if (this.hp <= 0) {
      this.onKilled?.();
      this.destroy();
    } else {
      this.hpBar.setSize(BAR_W * (this.hp / BUG_HP), BAR_H);
    }
  }

  update(delta: number) {
    if (this.waypointIndex >= this.waypoints.length) return;

    const target = this.waypoints[this.waypointIndex];
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const move = BUG_SPEED * (delta / 1000);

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

    const barX = this.x - BAR_W / 2;
    const barY = this.y - BAR_OFFSET;
    this.hpBarBg.setPosition(barX, barY);
    this.hpBar.setPosition(barX, barY);
  }

  destroy(fromScene?: boolean) {
    this.hpBarBg.destroy();
    this.hpBar.destroy();
    super.destroy(fromScene);
  }
}
