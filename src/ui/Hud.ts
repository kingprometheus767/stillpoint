import { WEAPONS } from '../config.ts';
import { defaultAmmo, isWeaponType } from '../gameplay/Items.ts';
import type { ItemType } from '../levels/types.ts';

interface CalloutItem {
  el: HTMLDivElement;
  life: number;
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly crosshair: HTMLDivElement;
  private readonly enemiesEl: HTMLDivElement;
  private readonly levelTagEl: HTMLDivElement;
  private readonly weaponCard: HTMLDivElement;
  private readonly weaponClassEl: HTMLDivElement;
  private readonly weaponEl: HTMLDivElement;
  private readonly ammoNumEl: HTMLDivElement;
  private readonly pipsEl: HTMLDivElement;
  private readonly tsFill: HTMLDivElement;
  private readonly tsValEl: HTMLSpanElement;
  private readonly mpChipEl: HTMLDivElement;
  private readonly hintEl: HTMLDivElement;
  private readonly calloutBox: HTMLDivElement;
  private readonly scoreboardEl: HTMLDivElement;
  private readonly introEl: HTMLDivElement;
  private readonly introTitle: HTMLDivElement;
  private readonly introSub: HTMLDivElement;

  private readonly callouts: CalloutItem[] = [];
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

    // Top-left arena / hostile status card
    const tl = document.createElement('div');
    tl.className = 'hud-top-left';
    this.levelTagEl = document.createElement('div');
    this.levelTagEl.className = 'hud-level-tag';
    this.enemiesEl = document.createElement('div');
    this.enemiesEl.className = 'hud-enemies';
    this.mpChipEl = document.createElement('div');
    this.mpChipEl.className = 'hud-mp-chip hidden';
    tl.appendChild(this.levelTagEl);
    tl.appendChild(this.enemiesEl);
    tl.appendChild(this.mpChipEl);
    this.root.appendChild(tl);

    // Top-right compact multiplayer scoreboard
    this.scoreboardEl = document.createElement('div');
    this.scoreboardEl.className = 'hud-scoreboard hidden';
    this.root.appendChild(this.scoreboardEl);

    // Right-center combat callout feed
    this.calloutBox = document.createElement('div');
    this.calloutBox.className = 'hud-callouts';
    this.root.appendChild(this.calloutBox);

    // Bottom-right angular weapon card
    this.weaponCard = document.createElement('div');
    this.weaponCard.className = 'hud-weapon-card';
    const wHead = document.createElement('div');
    wHead.className = 'hud-weapon-head';
    this.weaponClassEl = document.createElement('div');
    this.weaponClassEl.className = 'hud-weapon-class';
    this.ammoNumEl = document.createElement('div');
    this.ammoNumEl.className = 'hud-ammo-num';
    wHead.appendChild(this.weaponClassEl);
    wHead.appendChild(this.ammoNumEl);
    this.weaponEl = document.createElement('div');
    this.weaponEl.className = 'hud-weapon';
    this.pipsEl = document.createElement('div');
    this.pipsEl.className = 'hud-pips';
    this.weaponCard.appendChild(wHead);
    this.weaponCard.appendChild(this.weaponEl);
    this.weaponCard.appendChild(this.pipsEl);
    this.root.appendChild(this.weaponCard);

    // Bottom-left Chrono gauge + contextual hint
    const bl = document.createElement('div');
    bl.className = 'hud-chrono-wrap';
    this.hintEl = document.createElement('div');
    this.hintEl.className = 'hud-hint';
    const cMeta = document.createElement('div');
    cMeta.className = 'hud-chrono-meta';
    cMeta.innerHTML = `<span>CHRONO</span>`;
    this.tsValEl = document.createElement('span');
    this.tsValEl.className = 'hud-chrono-val';
    this.tsValEl.textContent = '0.03×';
    cMeta.appendChild(this.tsValEl);
    const tsWrap = document.createElement('div');
    tsWrap.className = 'hud-timescale';
    this.tsFill = document.createElement('div');
    this.tsFill.className = 'hud-timescale-fill';
    tsWrap.appendChild(this.tsFill);
    bl.appendChild(this.hintEl);
    bl.appendChild(cMeta);
    bl.appendChild(tsWrap);
    this.root.appendChild(bl);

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

  pushCallout(text: string, tone: 'cyan' | 'red' | 'gold' = 'cyan'): void {
    const el = document.createElement('div');
    el.className = `hud-callout ${tone}`;
    el.textContent = text;
    this.calloutBox.appendChild(el);
    this.callouts.push({ el, life: 2.0 });
    while (this.callouts.length > 4) {
      const old = this.callouts.shift();
      old?.el.remove();
    }
  }

  setMultiplayerStatus(active: boolean, roomCode = '', chronoText = ''): void {
    this.mpChipEl.classList.toggle('hidden', !active);
    this.scoreboardEl.classList.toggle('hidden', !active);
    if (active) {
      this.mpChipEl.textContent = `ROOM ${roomCode}${chronoText ? ` · ${chronoText}` : ''}`;
    }
  }

  updateScoreboard(rows: { name: string; kills: number; deaths: number; isSelf: boolean }[]): void {
    if (rows.length === 0) {
      this.scoreboardEl.innerHTML = '';
      return;
    }
    const sorted = [...rows].sort((a, b) => b.kills - a.kills);
    this.scoreboardEl.innerHTML = sorted
      .slice(0, 6)
      .map(
        (r) =>
          `<div class="hud-score-row${r.isSelf ? ' self' : ''}"><span>${r.name}</span><b>${r.kills}</b></div>`
      )
      .join('');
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
    hint: string,
    isMultiplayer = false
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

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].life -= dtReal;
      if (this.callouts[i].life <= 0) {
        this.callouts[i].el.remove();
        this.callouts.splice(i, 1);
      } else if (this.callouts[i].life < 0.45) {
        this.callouts[i].el.style.opacity = String(Math.max(0, this.callouts[i].life / 0.45));
      }
    }

    if (levelTag !== this.lastLevelTag) {
      this.lastLevelTag = levelTag;
      this.levelTagEl.textContent = levelTag;
    }

    if (enemiesRemaining !== this.lastEnemies || isMultiplayer) {
      this.lastEnemies = enemiesRemaining;
      this.enemiesEl.innerHTML = isMultiplayer
        ? `${enemiesRemaining}<span>ONLINE</span>`
        : `${enemiesRemaining}<span>HOSTILES</span>`;
    }

    const wLabel = heldType
      ? isWeaponType(heldType)
        ? WEAPONS[heldType].name
        : heldType.toUpperCase()
      : 'UNARMED';
    const wClass = !heldType
      ? 'MELEE'
      : heldType === 'katana'
        ? 'BLADE'
        : heldType === 'shuriken'
          ? 'THROWN · RMB FAN'
          : heldType === 'railgun'
            ? 'ELECTROMAGNETIC'
            : heldType === 'revolver'
              ? 'RICOCHET .50'
              : heldType === 'dual'
                ? 'AKIMBO AUTO'
                : heldType === 'bottle' || heldType === 'monitor'
                  ? 'THROWABLE'
                  : 'FIREARM';

    if (wLabel !== this.lastWeapon || heldAmmo !== this.lastAmmo) {
      this.lastWeapon = wLabel;
      this.lastAmmo = heldAmmo;
      this.weaponEl.textContent = wLabel;
      this.weaponClassEl.textContent = wClass;
      const showAmmoNum = heldType !== null && isWeaponType(heldType) && heldType !== 'katana';
      this.ammoNumEl.textContent = showAmmoNum ? `${heldAmmo}` : '∞';
      this.pipsEl.innerHTML = '';
      if (showAmmoNum && heldType) {
        const total = defaultAmmo(heldType);
        const pipMod =
          heldType === 'rpg' || heldType === 'railgun'
            ? ' heavy'
            : heldType === 'shuriken'
              ? ' star'
              : total > 12
                ? ' slim'
                : '';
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
    if (Math.abs(clampedTs - this.lastTs) > 0.002) {
      this.lastTs = clampedTs;
      this.tsFill.style.transform = `scaleX(${clampedTs.toFixed(3)})`;
      this.tsValEl.textContent = `${clampedTs.toFixed(2)}×`;
    }
  }
}
