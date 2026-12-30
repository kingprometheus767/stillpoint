import type { GameSettings, Quality } from '../config.ts';
import { LEVELS } from '../levels/index.ts';

export class MenuUI {
  private readonly menuRoot: HTMLElement;
  private readonly overlayRoot: HTMLElement;
  private deathEl: HTMLDivElement | null = null;
  private replayWordEl: HTMLDivElement | null = null;
  private replayPromptEl: HTMLDivElement | null = null;

  constructor(menuRoot: HTMLElement, overlayRoot: HTMLElement) {
    this.menuRoot = menuRoot;
    this.overlayRoot = overlayRoot;
  }

  showMainMenu(unlockedMax: number, onPlay: (levelId: number) => void): void {
    this.clearMenu();
    const wrap = document.createElement('div');
    wrap.className = 'menu-backdrop';

    wrap.innerHTML = `
      <div class="brand-title">STILL<span class="brand-accent">POINT</span></div>
      <div class="brand-tagline">Time moves only when you do.</div>
    `;

    const playBtn = document.createElement('button');
    playBtn.className = 'btn-primary';
    playBtn.textContent = 'Enter Arena';
    playBtn.onclick = () => onPlay(1);
    wrap.appendChild(playBtn);

    const row = document.createElement('div');
    row.className = 'level-row';
    for (const lvl of LEVELS) {
      const b = document.createElement('button');
      b.className = 'btn-level';
      b.disabled = lvl.id > unlockedMax;
      b.innerHTML = `<div class="lvl-num">${String(lvl.id).padStart(2, '0')}</div><div class="lvl-name">${lvl.name}</div>`;
      b.onclick = () => onPlay(lvl.id);
      row.appendChild(b);
    }
    wrap.appendChild(row);

    const controls = document.createElement('div');
    controls.className = 'controls-bar';
    controls.innerHTML = `WASD MOVE · SPACE JUMP (HOLD FLOAT) · LMB FIRE / PUNCH / SLASH · RMB PICK UP / CATCH / THROW · R RESTART · ESC PAUSE · F2 DEBUG`;
    wrap.appendChild(controls);

    this.menuRoot.appendChild(wrap);
  }

  showPauseMenu(
    settings: GameSettings,
    onChange: (next: GameSettings) => void,
    onResume: () => void,
    onRestart: () => void,
    onMainMenu: () => void
  ): void {
    this.clearMenu();
    const wrap = document.createElement('div');
    wrap.className = 'menu-backdrop';

    const card = document.createElement('div');
    card.className = 'settings-card';
    card.innerHTML = `<div class="settings-title">PAUSED</div>`;

    const mkSlider = (
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
      fmt: (v: number) => string,
      apply: (v: number) => void
    ) => {
      const row = document.createElement('label');
      row.className = 'setting-row';
      const header = document.createElement('div');
      header.className = 'setting-header';
      const valSpan = document.createElement('span');
      valSpan.textContent = fmt(value);
      header.innerHTML = `<span>${label}</span>`;
      header.appendChild(valSpan);
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(value);
      input.oninput = () => {
        const v = Number(input.value);
        valSpan.textContent = fmt(v);
        apply(v);
        onChange({ ...settings });
      };
      row.appendChild(header);
      row.appendChild(input);
      card.appendChild(row);
    };

    mkSlider('Mouse Sensitivity', 0.1, 3.0, 0.05, settings.sensitivity, (v) => v.toFixed(2), (v) => {
      settings.sensitivity = v;
    });
    mkSlider('Field of View', 70, 110, 1, settings.fov, (v) => `${v}°`, (v) => {
      settings.fov = v;
    });
    mkSlider('Audio Volume', 0, 1, 0.05, settings.volume, (v) => `${Math.round(v * 100)}%`, (v) => {
      settings.volume = v;
    });

    const qRow = document.createElement('label');
    qRow.className = 'setting-row';
    qRow.innerHTML = `<div class="setting-header"><span>Graphics Quality</span></div>`;
    const sel = document.createElement('select');
    (['high', 'medium', 'low'] as Quality[]).forEach((q) => {
      const opt = document.createElement('option');
      opt.value = q;
      opt.textContent = q.toUpperCase();
      opt.selected = settings.quality === q;
      sel.appendChild(opt);
    });
    sel.onchange = () => {
      settings.quality = sel.value as Quality;
      onChange({ ...settings });
    };
    qRow.appendChild(sel);
    card.appendChild(qRow);

    const actions = document.createElement('div');
    actions.className = 'settings-actions';
    const resumeBtn = document.createElement('button');
    resumeBtn.className = 'btn-primary';
    resumeBtn.style.padding = '12px 18px';
    resumeBtn.textContent = 'Resume';
    resumeBtn.onclick = onResume;

    const restartBtn = document.createElement('button');
    restartBtn.className = 'btn-secondary';
    restartBtn.textContent = 'Restart';
    restartBtn.onclick = onRestart;

    actions.appendChild(resumeBtn);
    actions.appendChild(restartBtn);
    card.appendChild(actions);

    const menuBtn = document.createElement('button');
    menuBtn.className = 'btn-secondary';
    menuBtn.textContent = 'Arena Select';
    menuBtn.onclick = onMainMenu;
    card.appendChild(menuBtn);

    wrap.appendChild(card);
    this.menuRoot.appendChild(wrap);
  }

  clearMenu(): void {
    this.menuRoot.innerHTML = '';
    this.menuRoot.style.pointerEvents = 'none';
  }

  showDeath(onRestart: () => void): void {
    this.clearDeath();
    const el = document.createElement('div');
    el.className = 'death-overlay';
    el.innerHTML = `<div class="death-word">SHATTERED</div><div class="death-sub">PRESS R OR CLICK TO RESTART</div>`;
    el.onclick = onRestart;
    this.overlayRoot.appendChild(el);
    this.deathEl = el;
  }

  clearDeath(): void {
    if (this.deathEl) {
      this.deathEl.remove();
      this.deathEl = null;
    }
  }

  showReplayWord(word: string, alt: boolean, onSkip: () => void): void {
    if (!this.replayWordEl) {
      this.replayWordEl = document.createElement('div');
      this.replayWordEl.className = 'replay-word';
      this.replayWordEl.onclick = onSkip;
      this.overlayRoot.appendChild(this.replayWordEl);
    }
    this.replayWordEl.textContent = word;
    this.replayWordEl.classList.toggle('alt', alt);
  }

  showReplayPrompt(text: string, onNext: () => void): void {
    if (this.replayPromptEl) this.replayPromptEl.remove();
    const p = document.createElement('div');
    p.className = 'replay-prompt';
    p.textContent = text;
    p.onclick = onNext;
    this.overlayRoot.appendChild(p);
    this.replayPromptEl = p;
  }

  clearReplay(): void {
    if (this.replayWordEl) {
      this.replayWordEl.remove();
      this.replayWordEl = null;
    }
    if (this.replayPromptEl) {
      this.replayPromptEl.remove();
      this.replayPromptEl = null;
    }
  }
}
