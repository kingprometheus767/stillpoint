import type { GameSettings, Quality } from '../config.ts';
import { LEVELS } from '../levels/index.ts';
import type { WeaponType } from '../levels/types.ts';

export interface MultiplayerJoinConfig {
  name: string;
  roomCode: string;
  levelId: number;
  weapon: WeaponType;
  quickMatch: boolean;
}

const SLOT1_URL = 'https://github.com/kingprometheus767/stillpoint/tree/slot-1-classic';
const MP_WEAPONS: { id: WeaponType; label: string }[] = [
  { id: 'ak47', label: 'AK-47' },
  { id: 'revolver', label: '.50 MAGNUM' },
  { id: 'railgun', label: 'HYPERION RAIL' },
  { id: 'dual', label: 'AKIMBO AUTO-9' },
  { id: 'shotgun', label: 'SHOTGUN' },
  { id: 'katana', label: 'KATANA' },
  { id: 'shuriken', label: 'SHURIKEN' },
  { id: 'rpg', label: 'RPG-7' },
];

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

  showMainMenu(
    unlockedMax: number,
    onPlay: (levelId: number) => void,
    onJoinMP?: (cfg: MultiplayerJoinConfig) => void
  ): void {
    this.clearMenu();
    this.menuRoot.style.pointerEvents = 'auto';

    const wrap = document.createElement('div');
    wrap.className = 'menu-backdrop';

    const header = document.createElement('div');
    header.className = 'menu-header';
    header.innerHTML = `
      <div class="menu-kicker">EDITION 02 · CLOUDFLARE EDGE MULTIPLAYER · 10 WEAPONS</div>
      <div class="brand-title">STILL<span class="brand-accent">POINT</span></div>
      <div class="brand-tagline">Time moves only when you do.</div>
    `;
    wrap.appendChild(header);

    // Mode tabs
    const tabs = document.createElement('div');
    tabs.className = 'menu-tabs';
    const tabCamp = document.createElement('button');
    tabCamp.className = 'menu-tab active';
    tabCamp.textContent = 'CAMPAIGN · 10 ARENAS';
    const tabMp = document.createElement('button');
    tabMp.className = 'menu-tab';
    tabMp.textContent = 'MULTIPLAYER · LIVE';
    const tabArmory = document.createElement('button');
    tabArmory.className = 'menu-tab';
    tabArmory.textContent = 'ARSENAL & CONTROLS';
    tabs.appendChild(tabCamp);
    tabs.appendChild(tabMp);
    tabs.appendChild(tabArmory);
    wrap.appendChild(tabs);

    const body = document.createElement('div');
    body.className = 'menu-body';
    wrap.appendChild(body);

    const renderCampaign = () => {
      body.innerHTML = '';
      const ctaRow = document.createElement('div');
      ctaRow.className = 'cta-row';
      const playBtn = document.createElement('button');
      playBtn.className = 'btn-primary';
      playBtn.textContent = 'ENTER ARENA 01';
      playBtn.onclick = () => onPlay(1);
      ctaRow.appendChild(playBtn);
      body.appendChild(ctaRow);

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
      body.appendChild(row);
    };

    const renderMultiplayer = () => {
      body.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'mp-card';

      const savedName = localStorage.getItem('stillpoint_callsign') || `OPERATIVE_${Math.floor(10 + Math.random() * 89)}`;

      card.innerHTML = `
        <div class="mp-title">EDGE CHRONO ARENA</div>
        <div class="mp-sub">Real-time WebSocket rooms powered by Cloudflare Workers &amp; Durable Objects. Hold <b>SHIFT</b> in match to trigger a Shared Chrono Pulse.</div>
        <div class="mp-grid">
          <label class="setting-row">
            <span>CALLSIGN</span>
            <input id="mp-name" type="text" maxlength="16" value="${savedName}" />
          </label>
          <label class="setting-row">
            <span>ROOM CODE (OPTIONAL)</span>
            <input id="mp-code" type="text" maxlength="6" placeholder="AUTO" style="text-transform:uppercase" />
          </label>
          <label class="setting-row">
            <span>STARTING WEAPON</span>
            <select id="mp-weapon">${MP_WEAPONS.map((w) => `<option value="${w.id}">${w.label}</option>`).join('')}</select>
          </label>
          <label class="setting-row">
            <span>ARENA</span>
            <select id="mp-arena">${LEVELS.map((l) => `<option value="${l.id}">${String(l.id).padStart(2, '0')} · ${l.name}</option>`).join('')}</select>
          </label>
        </div>
        <div class="mp-actions">
          <button id="mp-quick" class="btn-primary">QUICK MATCH</button>
          <button id="mp-create" class="btn-secondary">CREATE / JOIN CODE</button>
        </div>
      `;
      body.appendChild(card);

      const getCfg = (quickMatch: boolean): MultiplayerJoinConfig => {
        const nameEl = card.querySelector('#mp-name') as HTMLInputElement;
        const codeEl = card.querySelector('#mp-code') as HTMLInputElement;
        const wEl = card.querySelector('#mp-weapon') as HTMLSelectElement;
        const aEl = card.querySelector('#mp-arena') as HTMLSelectElement;
        const cleanName = (nameEl.value.trim() || 'OPERATIVE').toUpperCase().slice(0, 16);
        localStorage.setItem('stillpoint_callsign', cleanName);
        return {
          name: cleanName,
          roomCode: codeEl.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''),
          levelId: Number(aEl.value) || 1,
          weapon: (wEl.value as WeaponType) || 'ak47',
          quickMatch,
        };
      };

      (card.querySelector('#mp-quick') as HTMLButtonElement).onclick = () => onJoinMP?.(getCfg(true));
      (card.querySelector('#mp-create') as HTMLButtonElement).onclick = () => onJoinMP?.(getCfg(false));
    };

    const renderArmory = () => {
      body.innerHTML = `
        <div class="armory-grid">
          <div class="armory-item"><b>.50 MAGNUM</b><span>Auto-ricochet wall bounce round</span></div>
          <div class="armory-item"><b>HYPERION RAIL</b><span>Pierces 4 enemies, bullets &amp; glass</span></div>
          <div class="armory-item"><b>AKIMBO AUTO-9</b><span>Dual-wield hold-to-fire pistols</span></div>
          <div class="armory-item"><b>SHURIKEN</b><span>Silent star blades · RMB 3-blade fan</span></div>
          <div class="armory-item"><b>KATANA</b><span>Curved steel · slices bullets &amp; rockets</span></div>
          <div class="armory-item"><b>RPG-7</b><span>Explosive rocket + chain core blasts</span></div>
          <div class="armory-item"><b>AK-47 / SMG</b><span>Full-auto hold &amp; 3-round burst</span></div>
          <div class="armory-item"><b>SHOTGUN / PISTOL</b><span>Close spread &amp; precision sidearm</span></div>
        </div>
        <div class="controls-bar">
          WASD MOVE · SPACE JUMP (HOLD FLOAT) · SHIFT CHRONO PULSE (MP) · LMB FIRE / PUNCH / SLASH · RMB PICK UP / CATCH / THROW / FAN · B BOT (MP) · R RESTART · ESC PAUSE · F2 DEBUG
        </div>
      `;
    };

    const activate = (btn: HTMLButtonElement, fn: () => void) => {
      tabCamp.classList.remove('active');
      tabMp.classList.remove('active');
      tabArmory.classList.remove('active');
      btn.classList.add('active');
      fn();
    };

    tabCamp.onclick = () => activate(tabCamp, renderCampaign);
    tabMp.onclick = () => activate(tabMp, renderMultiplayer);
    tabArmory.onclick = () => activate(tabArmory, renderArmory);
    renderCampaign();

    const footer = document.createElement('div');
    footer.className = 'menu-footer';
    footer.innerHTML = `<a href="${SLOT1_URL}" target="_blank" rel="noopener" class="slot-badge">SAVED SLOT 1 · CLASSIC EDITION (GITHUB) ↗</a>`;
    wrap.appendChild(footer);

    this.menuRoot.appendChild(wrap);
  }

  showPauseMenu(
    settings: GameSettings,
    onChange: (next: GameSettings) => void,
    onResume: () => void,
    onRestart: () => void,
    onMainMenu: () => void,
    roomCode?: string
  ): void {
    this.clearMenu();
    this.menuRoot.style.pointerEvents = 'auto';
    const wrap = document.createElement('div');
    wrap.className = 'menu-backdrop';

    const card = document.createElement('div');
    card.className = 'settings-card';
    card.innerHTML = `<div class="settings-title">${roomCode ? `PAUSED · ROOM ${roomCode}` : 'PAUSED'}</div>`;

    if (roomCode) {
      const inviteBtn = document.createElement('button');
      inviteBtn.className = 'btn-secondary';
      inviteBtn.textContent = `COPY INVITE LINK (${roomCode})`;
      inviteBtn.onclick = () => {
        const url = `${window.location.origin}/?room=${roomCode}`;
        void navigator.clipboard?.writeText(url);
        inviteBtn.textContent = 'LINK COPIED!';
        setTimeout(() => {
          inviteBtn.textContent = `COPY INVITE LINK (${roomCode})`;
        }, 1600);
      };
      card.appendChild(inviteBtn);
    }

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
    restartBtn.textContent = roomCode ? 'Respawn' : 'Restart';
    restartBtn.onclick = onRestart;

    actions.appendChild(resumeBtn);
    actions.appendChild(restartBtn);
    card.appendChild(actions);

    const menuBtn = document.createElement('button');
    menuBtn.className = 'btn-secondary';
    menuBtn.textContent = 'Main Menu';
    menuBtn.onclick = onMainMenu;
    card.appendChild(menuBtn);

    wrap.appendChild(card);
    this.menuRoot.appendChild(wrap);
  }

  clearMenu(): void {
    this.menuRoot.innerHTML = '';
    this.menuRoot.style.pointerEvents = 'none';
  }

  showDeath(onRestart: () => void, customSub?: string): void {
    this.clearDeath();
    const el = document.createElement('div');
    el.className = 'death-overlay';
    el.innerHTML = `<div class="death-word">SHATTERED</div><div class="death-sub">${customSub ?? 'PRESS R OR CLICK TO RESTART'}</div>`;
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
