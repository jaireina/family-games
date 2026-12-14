import Phaser from "phaser";
import {
  CEILING_H,
  FINISH_X,
  GROUND_H,
  PLANE_H,
  PLANE_W,
  WORLD_HEIGHT,
  extrapolate,
  type Obstacle,
  type ObstacleKind,
  type Plane,
  type PlanesState,
} from "../../shared/games/planes";

const SKY = 0x9fd4ee;
const GROUND = 0xc4a574;
const CEILING = 0xd7ecf6;
const FINISH = 0x1f6b4a;
const CLOUD = 0xfffaf3;
const CLOUD_EDGE = 0xe4d6c2;
const CROW = 0x4a3f35;
const CROW_EDGE = 0x2c241e;
const WOODPECKER = 0xc62828;
const WOODPECKER_EDGE = 0x7f1515;
const WOODPECKER_BEAK = 0xf0c24b;

function bakePlane(scene: Phaser.Scene) {
  const graphics = scene.add.graphics();
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRoundedRect(2, 6, 28, 10, 4);
  graphics.fillTriangle(24, 4, 36, 11, 24, 18);
  graphics.fillTriangle(8, 2, 18, 8, 8, 8);
  graphics.fillTriangle(10, 14, 18, 14, 8, 20);
  graphics.generateTexture("plane", PLANE_W + 4, PLANE_H + 2);
  graphics.destroy();
}

function bakeCrow(scene: Phaser.Scene) {
  const graphics = scene.add.graphics();
  const w = 48;
  const h = 32;
  graphics.fillStyle(CROW, 1);
  graphics.fillEllipse(w * 0.5, h * 0.55, w * 0.62, h * 0.58);
  graphics.fillTriangle(w * 0.08, h * 0.42, w * 0.42, h * 0.2, w * 0.42, h * 0.55);
  graphics.fillTriangle(w * 0.92, h * 0.42, w * 0.58, h * 0.2, w * 0.58, h * 0.55);
  graphics.fillTriangle(w * 0.78, h * 0.5, w * 0.98, h * 0.58, w * 0.78, h * 0.66);
  graphics.lineStyle(2, CROW_EDGE, 1);
  graphics.strokeEllipse(w * 0.5, h * 0.55, w * 0.62, h * 0.58);
  graphics.generateTexture("crow", w, h);
  graphics.destroy();
}

function bakeWoodpecker(scene: Phaser.Scene) {
  const graphics = scene.add.graphics();
  const w = 56;
  const h = 40;
  graphics.fillStyle(WOODPECKER, 1);
  graphics.fillEllipse(w * 0.48, h * 0.55, w * 0.58, h * 0.6);
  graphics.fillTriangle(w * 0.1, h * 0.4, w * 0.4, h * 0.16, w * 0.4, h * 0.52);
  graphics.fillTriangle(w * 0.88, h * 0.38, w * 0.58, h * 0.16, w * 0.58, h * 0.52);
  graphics.fillStyle(WOODPECKER_BEAK, 1);
  graphics.fillTriangle(w * 0.72, h * 0.48, w * 0.98, h * 0.54, w * 0.72, h * 0.62);
  graphics.lineStyle(2, WOODPECKER_EDGE, 1);
  graphics.strokeEllipse(w * 0.48, h * 0.55, w * 0.58, h * 0.6);
  graphics.generateTexture("woodpecker", w, h);
  graphics.destroy();
}

function drawCloud(graphics: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number) {
  graphics.fillStyle(CLOUD, 1);
  graphics.fillEllipse(x + w * 0.28, y + h * 0.58, w * 0.52, h * 0.72);
  graphics.fillEllipse(x + w * 0.52, y + h * 0.42, w * 0.58, h * 0.78);
  graphics.fillEllipse(x + w * 0.76, y + h * 0.56, w * 0.48, h * 0.7);
  graphics.fillEllipse(x + w * 0.5, y + h * 0.62, w * 0.7, h * 0.55);
  graphics.lineStyle(2, CLOUD_EDGE, 1);
  graphics.strokeEllipse(x + w * 0.28, y + h * 0.58, w * 0.52, h * 0.72);
  graphics.strokeEllipse(x + w * 0.52, y + h * 0.42, w * 0.58, h * 0.78);
  graphics.strokeEllipse(x + w * 0.76, y + h * 0.56, w * 0.48, h * 0.7);
}

function isBird(kind: ObstacleKind): boolean {
  return kind === "crow" || kind === "woodpecker";
}

function birdTexture(kind: ObstacleKind): string {
  return kind === "woodpecker" ? "woodpecker" : "crow";
}

export class PlanesScene extends Phaser.Scene {
  private onFlap: () => void = () => {};
  private server: PlanesState | null = null;
  private playerId = "";
  private canFlap = false;
  private pending = false;
  private receivedAt = 0;
  private courseKey = "";
  private planeSprites = new Map<string, Phaser.GameObjects.Image>();
  private planeLabels = new Map<string, Phaser.GameObjects.Text>();
  private birdSprites: Phaser.GameObjects.Image[] = [];
  private birdIds: number[] = [];
  private cloudLayer: Phaser.GameObjects.Graphics | null = null;
  private ready = false;

  constructor() {
    super("planes");
  }

  setFlap(onFlap: () => void) {
    this.onFlap = onFlap;
  }

  refreshScale() {
    this.scale.refresh();
  }

  sync(state: PlanesState, playerId: string, canFlap: boolean, pending: boolean) {
    this.server = state;
    this.playerId = playerId;
    this.canFlap = canFlap;
    this.pending = pending;
    this.receivedAt = performance.now();
    if (this.ready) this.ensureWorld(state);
  }

  create() {
    bakePlane(this);
    bakeCrow(this);
    bakeWoodpecker(this);

    this.add.rectangle(0, 0, FINISH_X + 200, CEILING_H, CEILING).setOrigin(0, 0);
    this.add.rectangle(0, WORLD_HEIGHT - GROUND_H, FINISH_X + 200, GROUND_H, GROUND).setOrigin(0, 0);
    this.add.rectangle(FINISH_X, CEILING_H, 6, WORLD_HEIGHT - CEILING_H - GROUND_H, FINISH).setOrigin(0, 0);
    this.cameras.main.setBackgroundColor(SKY);
    this.cameras.main.setBounds(0, 0, FINISH_X + 160, WORLD_HEIGHT);

    this.input.on("pointerdown", () => this.requestFlap());
    this.input.keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.requestFlap();
    });

    this.ready = true;
    if (this.server) this.ensureWorld(this.server);
  }

  update() {
    if (!this.server || !this.ready) return;
    const elapsed = performance.now() - this.receivedAt;
    const shown = extrapolate(this.server, elapsed, this.pending ? this.playerId : null);
    this.render(shown);
  }

  private requestFlap() {
    if (!this.canFlap) return;
    this.onFlap();
  }

  private clearCourse() {
    this.cloudLayer?.destroy();
    this.cloudLayer = null;
    for (const sprite of this.birdSprites) sprite.destroy();
    this.birdSprites = [];
    this.birdIds = [];
  }

  private ensureWorld(state: PlanesState) {
    const nextKey = `${state.level}:${state.obstacles.map((item) => item.kind).join(",")}`;
    if (nextKey !== this.courseKey) {
      this.clearCourse();
      this.courseKey = nextKey;
    }

    if (!this.cloudLayer) {
      const layer = this.add.graphics().setDepth(1);
      for (const obstacle of state.obstacles) {
        if (obstacle.kind === "cloud") drawCloud(layer, obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      }
      this.cloudLayer = layer;
    }

    const birds = state.obstacles
      .map((obstacle, index) => ({ obstacle, index }))
      .filter((entry): entry is { obstacle: Obstacle; index: number } => isBird(entry.obstacle.kind));

    if (this.birdSprites.length === 0) {
      for (const { obstacle, index } of birds) {
        const sprite = this.add
          .image(obstacle.x, obstacle.y, birdTexture(obstacle.kind))
          .setOrigin(0, 0)
          .setDisplaySize(obstacle.w, obstacle.h)
          .setFlipX(true)
          .setDepth(1);
        this.birdSprites.push(sprite);
        this.birdIds.push(index);
      }
    }

    const seen = new Set<string>();
    for (const plane of state.planes) {
      seen.add(plane.playerId);
      if (this.planeSprites.has(plane.playerId)) continue;
      const sprite = this.add.image(plane.x, plane.y, "plane").setOrigin(0, 0).setDisplaySize(PLANE_W, PLANE_H);
      sprite.setTint(Number.parseInt(plane.color.slice(1), 16)).setTintMode(Phaser.TintModes.FILL);
      sprite.setDepth(2);
      this.planeSprites.set(plane.playerId, sprite);
      const label = this.add
        .text(plane.x, plane.y, plane.name, {
          fontFamily: "Avenir Next, Segoe UI, sans-serif",
          fontSize: "14px",
          color: "#241c14",
        })
        .setOrigin(0, 1)
        .setDepth(3);
      this.planeLabels.set(plane.playerId, label);
    }

    for (const [id, sprite] of this.planeSprites) {
      if (seen.has(id)) continue;
      sprite.destroy();
      this.planeSprites.delete(id);
      this.planeLabels.get(id)?.destroy();
      this.planeLabels.delete(id);
    }
  }

  private render(state: PlanesState) {
    for (let i = 0; i < this.birdSprites.length; i += 1) {
      const obstacle = state.obstacles[this.birdIds[i]!];
      const sprite = this.birdSprites[i];
      if (!obstacle || !sprite || !isBird(obstacle.kind)) continue;
      sprite.setTexture(birdTexture(obstacle.kind));
      sprite.setPosition(obstacle.x, obstacle.y);
      sprite.setDisplaySize(obstacle.w, obstacle.h);
    }

    for (const plane of state.planes) {
      const sprite = this.planeSprites.get(plane.playerId);
      const label = this.planeLabels.get(plane.playerId);
      if (!sprite || !label) continue;
      sprite.setPosition(plane.x, plane.y);
      if (plane.status === "frozen") {
        const pulse = 0.55 + 0.45 * Math.abs(Math.sin(performance.now() / 90));
        sprite.setAlpha(pulse);
        sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      } else if (plane.status === "invincible") {
        sprite.setAlpha(0.45 + 0.55 * Math.abs(Math.sin(performance.now() / 80)));
        sprite.setTint(Number.parseInt(plane.color.slice(1), 16)).setTintMode(Phaser.TintModes.FILL);
      } else {
        sprite.setAlpha(1);
        sprite.setTint(Number.parseInt(plane.color.slice(1), 16)).setTintMode(Phaser.TintModes.FILL);
      }
      label.setPosition(plane.x, plane.y - 2);
      label.setText(plane.status === "frozen" ? `${plane.name} · crash` : plane.name);
    }

    const mine = state.planes.find((plane) => plane.playerId === this.playerId);
    const leader = state.planes.reduce<Plane | undefined>((best, plane) => (!best || plane.x > best.x ? plane : best), undefined);
    const focus = mine ?? leader;
    if (!focus) return;
    const viewW = this.scale.width;
    const maxScroll = Math.max(0, FINISH_X + 80 - viewW);
    const scrollX = Math.max(0, Math.min(maxScroll, focus.x - viewW * 0.28));
    this.cameras.main.setScroll(scrollX, 0);
  }
}
