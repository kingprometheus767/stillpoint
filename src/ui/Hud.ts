import { defaultAmmo } from '../gameplay/Items.ts';
import type { ItemType } from '../levels/types.ts';

export class Hud {
  private readonly root: HTMLElement;
  private readonly crosshair: HTMLDivElement;
  private readonly enemiesEl: HTMLDivElement;
  private readonly levelTagEl: HTMLDivElement;
  private readonly weaponEl: HTMLDivElement;
  private readonly pipsEl: HTMLDivElement;
  private readonly tsFill: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private readonly introEl: HTMLDivElement;
  private readonly introTitle: HTMLDivElement;
  private readonly introSub: HTMLDivElement;

  private lastEnemies = -1;
  private lastWeapon: string = '__init__';
  private lastAmmo = -1;
  private lastLevelTag = '';
  private lastHint = '';
  private lastTs = -1;
  private kickTimer = 0;
  private introTimer = 0;

  constructor(container: HTMLElement) {
    this.root = container;

    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.crosshair.innerHTML = `<div class="crosshair-ring"></div><div class="crosshair-dot"></div>`;
    this.root.appendChild(this.crosshair);

    const tl = document.createElement('div');
    tl.className = 'hud-top-left';
    this.levelTagEl = document.createElement('div');
    this.levelTagEl.className = 'hud-level-tag';
    this.enemiesEl = document.createElement('div');
    this.enemiesEl.className = 'hud-enemies';
    tl.appendChild(this.levelTagEl);
    tl.appendChild(this.enemiesEl);
    this.root.appendChild(tl);

    const br = document.createElement('div');
    br.className = 'hud-bottom-right';
    this.weaponEl = document.createElement('div');
    this.weaponEl.className = 'hud-weapon';
    this.pipsEl = document.createElement('div');
    this.pipsEl.className = 'hud-pips';
    br.appendChild(this.weaponEl);
    br.appendChild(this.pipsEl);
    this.root.appendChild(br);

    const tsWrap = document.createElement('div');
    tsWrap.className = 'hud-timescale';
    this.tsFill = document.createElement('div');
    this.tsFill.className = 'hud-timescale-fill';
    tsWrap.appendChild(this.tsFill);
    this.root.appendChild(tsWrap);

    this.hintEl = document.createElement('div');
    this.hintEl.className = 'hud-hint';
    this.root.appendChild(this.hintEl);

    this.introEl = document.createElement('div');
    this.introEl.className = 'hud-intro';
    this.introTitle = document.createElement('div');
    this.introTitle.className = 'hud-intro-title';
    this.introSub = document.createElement('div');
    this.introSub.className = 'hud-intro-sub';
    this.introEl.appendChild(this.introTitle);
    this.introEl.appendChild(this.introSub);
    this.root.appendChild(this.introEl);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  showLevelIntro(name: string, subtitle: string): void {
    this.introTitle.textContent = name;
    this.introSub.textContent = subtitle;
    this.introEl.classList.add('show');
    this.introTimer = 2.4;
  }

  triggerKick(): void {
    this.kickTimer = 0.09;
    this.crosshair.classList.add('kick');
  }

  setCrosshairTarget(active: boolean): void {
    this.crosshair.classList.toggle('target', active);
  }

  update(
    dtReal: number,
    levelTag: string,
    enemiesRemaining: number,
    heldType: ItemType | null,
    heldAmmo: number,
    timeScale: number,
    hint: string
  ): void {
    if (this.kickTimer > 0) {
      this.kickTimer -= dtReal;
      if (this.kickTimer <= 0) {
        this.crosshair.classList.remove('kick');
      }
    }

    if (this.introTimer > 0) {
      this.introTimer -= dtReal;
      if (this.introTimer <= 0) {
        this.introEl.classList.remove('show');
      }
    }

    if (levelTag !== this.lastLevelTag) {
      this.lastLevelTag = levelTag;
      this.levelTagEl.textContent = levelTag;
    }

    if (enemiesRemaining !== this.lastEnemies) {
      this.lastEnemies = enemiesRemaining;
      this.enemiesEl.innerHTML = `${enemiesRemaining}<span>LEFT</span>`;
    }

    const wLabel =
      heldType === 'ak47'
        ? `AK-47 · ${heldAmmo}`
        : heldType === 'rpg'
          ? `RPG-7 · ${heldAmmo}`
          : heldType
            ? heldType.toUpperCase()
            : 'UNARMED';
    if (wLabel !== this.lastWeapon || heldAmmo !== this.lastAmmo) {
      this.lastWeapon = wLabel;
      this.lastAmmo = heldAmmo;
      this.weaponEl.textContent = wLabel;
      this.pipsEl.innerHTML = '';
      if (
        heldType === 'pistol' ||
        heldType === 'shotgun' ||
        heldType === 'smg' ||
        heldType === 'ak47' ||
        heldType === 'rpg'
      ) {
        const total = defaultAmmo(heldType);
        const pipMod = heldType === 'rpg' ? ' heavy' : total > 12 ? ' slim' : '';
        for (let i = 0; i < total; i++) {
          const pip = document.createElement('div');
          pip.className = (i < heldAmmo ? 'hud-pip' : 'hud-pip empty') + pipMod;
          this.pipsEl.appendChild(pip);
        }
      }
    }

    if (hint !== this.lastHint) {
      this.lastHint = hint;
      this.hintEl.textContent = hint;
    }

    const clampedTs = Math.max(0.025, Math.min(1, timeScale));
    if (Math.abs(clampedTs - this.lastTs) > 0.0015) {
      this.lastTs = clampedTs;
      this.tsFill.style.transform = `scaleX(${clampedTs.toFixed(3)})`;
    }
  }
}
