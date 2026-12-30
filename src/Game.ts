import * as THREE from 'three';
import {
  POSE_AIM_PITCH,
  POSE_ARMED_BLEND,
  POSE_CROUCH,
  POSE_SPEED,
  POSE_STRIDE,
} from './ai/EnemyAgent.ts';
import { POSE_PARAM_COUNT } from './engine/ReplayRecorder.ts';
import { segmentCapsuleHit } from './engine/Physics.ts';
import { DynamicWebAudio } from './audio/DynamicWebAudio.ts';
import { COLORS, DEFAULT_SETTINGS, PLAYER, THROW, type GameSettings } from './config.ts';
import { FixedStepLoop } from './engine/FixedStepLoop.ts';
import { InputManager } from './engine/InputManager.ts';
import { TimeDilationManager } from './engine/TimeDilationManager.ts';
import { GameWorld } from './gameplay/GameWorld.ts';
import { isWeaponType } from './gameplay/Items.ts';
import { LEVELS, getLevel } from './levels/index.ts';
import type { WeaponType } from './levels/types.ts';
import { MultiplayerClient } from './net/MultiplayerClient.ts';
import { BulletTrails } from './rendering/BulletTrails.ts';
import { DebugOverlay } from './rendering/DebugOverlay.ts';
import { EffectsSystem } from './rendering/Effects.ts';
import { EnemyView } from './rendering/EnemyView.ts';
import { LevelBuilder } from './rendering/LevelBuilder.ts';
import { PostProcessing } from './rendering/PostProcessing.ts';
import { MaterialLibrary } from './rendering/ProceduralMaterials.ts';
import { ReplayView } from './rendering/ReplayView.ts';
import { SceneSetup } from './rendering/SceneSetup.ts';
import { ShatterSystem } from './rendering/ShatterSystem.ts';
import { Viewmodel } from './rendering/Viewmodel.ts';
import { buildItemModel } from './rendering/WeaponModels.ts';
import { Hud } from './ui/Hud.ts';
import { MenuUI, type MultiplayerJoinConfig } from './ui/Menu.ts';
import type { MPProjStyle, MPWeapon, RemotePlayerState, ScoreRow } from '../worker/protocol.ts';

type GameState = 'MENU' | 'PLAYING' | 'PAUSED' | 'DEAD' | 'REPLAY_DELAY' | 'REPLAY' | 'LEVEL_DONE';

const STORAGE_SETTINGS = 'stillpoint_settings_v1';
const STORAGE_UNLOCKED = 'stillpoint_unlocked_v3';

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _projVec = new THREE.Vector3();
const _poseInterp = new Float32Array(POSE_PARAM_COUNT);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface RemotePlayerEntry {
  state: RemotePlayerState;
  view: EnemyView;
  label: HTMLDivElement;
  smoothPos: THREE.Vector3;
  smoothYaw: number;
}

function weaponToProjStyle(w: MPWeapon): MPProjStyle {
  if (w === 'rpg') return 'rocket';
  if (w === 'railgun') return 'rail';
  if (w === 'revolver') return 'revolver';
  if (w === 'shuriken') return 'shuriken';
  return 'bullet';
}

export class Game {
  private readonly appEl: HTMLElement;
  private readonly hudEl: HTMLElement;
  private readonly overlayEl: HTMLElement;
  private readonly menuEl: HTMLElement;

  private readonly settings: GameSettings;
  private unlockedMax = 1;
  private currentLevelId = 1;
  private state: GameState = 'MENU';

  private readonly sceneSetup: SceneSetup;
  private readonly mats: MaterialLibrary;
  private readonly post: PostProcessing;
  private readonly levelBuilder: LevelBuilder;
  private readonly viewmodel: Viewmodel;
  private readonly bulletTrails: BulletTrails;
  private readonly shatter: ShatterSystem;
  private readonly effects: EffectsSystem;
  private readonly debugOverlay: DebugOverlay;
  private readonly replayView: ReplayView;
  private readonly audio = new DynamicWebAudio();
  private readonly input: InputManager;
  private readonly loop = new FixedStepLoop();
  private readonly timeDilation = new TimeDilationManager();
  private readonly world = new GameWorld(true);
  private readonly hud: Hud;
  private readonly menuUI: MenuUI;

  private readonly entityGroup = new THREE.Group();
  private readonly enemyViews = new Map<number, EnemyView>();
  private readonly itemViews = new Map<number, THREE.Object3D>();
  private readonly remotePlayers = new Map<string, RemotePlayerEntry>();
  private readonly nameplatesRoot: HTMLDivElement;

  private mpClient: MultiplayerClient | null = null;
  private isMultiplayer = false;
  private mpWeapon: WeaponType = 'ak47';
  private mpCallsign = 'OPERATIVE';
  private mpRoomParam: string | null = null;
  private chronoPulseActive = false;
  private mpSeedCounter = 90000;
  private mpSpawnCursor = 0;
  private suppressHazardEcho = false;

  private lastFrameMs = performance.now();
  private fpsSmooth = 60;
  private frameMsSmooth = 16.6;
  private bobBlend = 0;
  private strafeRoll = 0;
  private replayDelayTimer = 0;
  private scenario: string | null = null;
  private scenarioTimer = 0;
  private scenarioDone = false;
  private autostart = false;
  private rafId = 0;
  private disposed = false;

  constructor() {
    this.appEl = document.getElementById('app')!;
    this.hudEl = document.getElementById('hud')!;
    this.overlayEl = document.getElementById('overlay')!;
    this.menuEl = document.getElementById('menu')!;
    this.nameplatesRoot = document.createElement('div');
    this.nameplatesRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:2;';
    this.overlayEl.appendChild(this.nameplatesRoot);

    this.settings = this.loadSettings();
    this.unlockedMax = this.loadUnlocked();

    // Parse URL params for dev/testing scenarios
    const params = new URLSearchParams(window.location.search);
    const lvlParam = Number(params.get('level'));
    if (lvlParam >= 1 && lvlParam <= LEVELS.length) {
      this.currentLevelId = lvlParam;
    }
    this.autostart = params.get('autostart') === '1';
    const godParam = params.get('god') === '1';
    const debugParam = params.get('debug') === '1';
    this.scenario = params.get('scenario');
    const roomParam = params.get('room');
    this.mpRoomParam = roomParam ? roomParam.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : null;

    this.world.player.god = godParam;

    this.sceneSetup = new SceneSetup(this.appEl, this.settings.fov);
    this.mats = new MaterialLibrary();
    this.levelBuilder = new LevelBuilder();
    this.sceneSetup.scene.add(this.levelBuilder.root);
    this.sceneSetup.scene.add(this.entityGroup);

    this.bulletTrails = new BulletTrails(this.mats.bulletEnemy, this.mats.bulletPlayer);
    this.sceneSetup.scene.add(this.bulletTrails.root);

    this.shatter = new ShatterSystem(this.mats);
    this.sceneSetup.scene.add(this.shatter.root);

    this.effects = new EffectsSystem(this.mats, this.sceneSetup.muzzleLight);
    this.sceneSetup.scene.add(this.effects.root);

    this.debugOverlay = new DebugOverlay(this.overlayEl);
    this.sceneSetup.scene.add(this.debugOverlay.root);
    if (debugParam) this.debugOverlay.setEnabled(true);

    this.viewmodel = new Viewmodel(this.sceneSetup.vmScene, this.mats, this.settings.fov);

    const w = this.appEl.clientWidth || window.innerWidth;
    const h = this.appEl.clientHeight || window.innerHeight;
    this.post = new PostProcessing(
      this.sceneSetup.renderer,
      this.sceneSetup.scene,
      this.sceneSetup.camera,
      this.sceneSetup.vmScene,
      this.sceneSetup.vmCamera,
      w,
      h,
      [this.bulletTrails.root, this.effects.root, this.debugOverlay.root, this.levelBuilder.edgesRoot]
    );
    this.applyQuality();

    this.audio.setVolume(this.settings.volume);

    this.hud = new Hud(this.hudEl);
    this.hud.setVisible(false);
    this.menuUI = new MenuUI(this.menuEl, this.overlayEl);

    this.replayView = new ReplayView((word, high) => {
      this.audio.playReplayStab(high);
      this.menuUI.showReplayWord(word, !high, () => this.finishReplayToNext());
    });

    this.input = new InputManager(this.sceneSetup.renderer.domElement);
    this.input.onPointerLockLost = () => {
      if (this.state === 'PLAYING' && !this.autostart) {
        this.enterPause();
      }
    };

    this.wireWorldEvents();
    this.loadLevel(this.currentLevelId, false);
    this.exposeTestHooks();

    window.addEventListener('resize', this.handleResize);

    if (this.autostart) {
      this.startPlaying(this.currentLevelId, false);
      if (this.scenario === 'observe' || this.scenario === 'disarm') {
        this.timeDilation.override = 1.0;
      } else if (this.scenario === 'trails') {
        this.timeDilation.override = 1.0;
      }
    } else if (this.mpRoomParam) {
      const savedName = (localStorage.getItem('stillpoint_callsign') || `OPERATIVE_${Math.floor(10 + Math.random() * 89)}`)
        .toUpperCase()
        .slice(0, 16);
      this.audio.unlock();
      void this.joinMultiplayer({
        name: savedName,
        roomCode: this.mpRoomParam,
        levelId: this.currentLevelId,
        weapon: 'ak47',
        quickMatch: false,
      });
    } else {
      this.showMainMenuView();
    }

    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private wireWorldEvents(): void {
    this.world.onTriggerSpike = (level) => this.timeDilation.triggerSpike(level);
    this.world.onPlayerFire = (w) => {
      this.viewmodel.kickFire(w);
      this.hud.triggerKick();
    };
    this.world.onPlayerMelee = (w) => {
      this.viewmodel.triggerMelee(w === 'katana' ? 'katana' : 'punch');
      this.hud.triggerKick();
    };
    this.world.onPlayerThrow = () => {
      this.viewmodel.triggerThrow();
      this.hud.triggerKick();
    };
    this.world.onPlayerGrab = () => {
      this.viewmodel.triggerGrab();
    };

    this.world.remoteHitQuery = (ax, ay, az, bx, by, bz) => {
      if (!this.isMultiplayer) return null;
      let best: { remoteId: string; t: number } | null = null;
      for (const [id, rp] of this.remotePlayers) {
        if (!rp.state.alive) continue;
        const p = rp.smoothPos;
        const t = segmentCapsuleHit(ax, ay, az, bx, by, bz, p.x, p.y + 0.35, p.z, p.y + 1.68, 0.44);
        if (t >= 0 && (!best || t < best.t)) {
          best = { remoteId: id, t };
        }
      }
      return best;
    };
    this.world.onRemotePlayerHit = (remoteId, ix, iy, iz) => {
      if (!this.isMultiplayer || !this.mpClient) return;
      const held = this.world.weapons.heldType;
      const w: MPWeapon = held && isWeaponType(held) ? held : 'pistol';
      this.mpClient.sendHit(remoteId, w, ix, iy, iz);
    };

    this.world.events.on('bulletSpawned', (e) => {
      this.bulletTrails.onBulletSpawned(e.id, e.x, e.y, e.z, e.fromPlayer, e.isRocket ?? false, e.style);
    });
    this.world.events.on('railShock', (e) => {
      this.effects.spawnRailRing(e.x, e.y, e.z, e.dx, e.dy, e.dz);
    });
    this.world.events.on('callout', (e) => {
      this.hud.pushCallout(e.text, e.tone);
    });
    this.world.events.on('bulletRemoved', (e) => {
      this.bulletTrails.onBulletRemoved(e.id, e.x, e.y, e.z);
    });
    this.world.events.on('explosion', (e) => {
      this.effects.spawnExplosion(e.x, e.y, e.z, e.radius);
      this.shatter.spawn(e.seed, e.x, e.y, e.z, 0, 5.5, 0, 'monitor');
      this.audio.playExplosion();
      const dist = Math.hypot(
        this.world.player.eye.x - e.x,
        this.world.player.eye.y - e.y,
        this.world.player.eye.z - e.z
      );
      const strength = Math.max(0, 1 - dist / 22);
      this.viewmodel.addCameraShake(strength * 0.085);
      this.post.pulseAberration(strength * 0.015);
      this.post.pulseFlash(COLORS.bulletHot, strength * 0.28);
    });
    this.world.events.on('shellEjected', (e) => {
      this.effects.spawnShell(e.x, e.y, e.z, e.vx, e.vy, e.vz);
    });
    this.world.events.on('enemySpawned', (e) => {
      const view = this.ensureEnemyView(e.enemyId);
      const agent = this.world.enemies.find((a) => a.id === e.enemyId);
      if (agent) {
        view.setWeapon(agent.weapon);
        view.snapTo(agent.pos, agent.yaw, agent.currPose);
      }
    });
    this.world.events.on('enemyKilled', (e) => {
      this.shatter.spawn(e.seed, e.ox, e.oy, e.oz, e.ix, e.iy, e.iz, 'enemy');
      this.effects.cancelTelegraph(e.enemyId);
      const view = this.enemyViews.get(e.enemyId);
      if (view) view.root.visible = false;
      this.audio.playShatter(true);
      this.post.pulseAberration(0.004);
    });
    this.world.events.on('glassBroken', (e) => {
      this.levelBuilder.setGlassVisible(e.id, false);
      this.shatter.spawn(e.seed, e.ox, e.oy, e.oz, e.ix, e.iy, e.iz, 'glass');
      this.audio.playShatter(false);
    });
    this.world.events.on('hazardDetonated', (e) => {
      this.levelBuilder.setHazardVisible(e.id, false);
      if (this.isMultiplayer && !this.suppressHazardEcho) {
        this.mpClient?.sendHazard(e.id);
      }
      this.hud.pushCallout('CORE DETONATION', 'red');
    });
    this.world.events.on('bulletRicochet', (e) => {
      this.bulletTrails.recordBulletStep(e.id, e.x, e.y, e.z);
      this.effects.spawnSparks(e.x, e.y, e.z, e.nx, e.ny, e.nz, 14, 1.3);
      this.audio.playRicochet();
    });
    this.world.events.on('jumpPadTriggered', (e) => {
      this.effects.spawnSparks(e.x, e.y + 0.1, e.z, 0, 1, 0, 16, 1.4);
      this.audio.playJumpPad();
      this.timeDilation.triggerSpike(0.45);
    });
    this.world.events.on('itemShattered', (e) => {
      this.shatter.spawn(e.seed, e.ox, e.oy, e.oz, e.ix, e.iy, e.iz, e.kind);
      this.audio.playShatter(false);
    });
    this.world.events.on('muzzleFlash', (e) => {
      const scale = e.weapon === 'rpg' ? 2.1 : e.weapon === 'shotgun' ? 1.45 : e.weapon === 'ak47' ? 1.2 : 0.95;
      this.effects.spawnMuzzleFlash(e.x, e.y, e.z, scale);
      if (e.weapon === 'rpg') {
        for (let i = 0; i < 6; i++) {
          this.effects.spawnSmokePuff(
            e.x - e.dx * 0.4,
            e.y - e.dy * 0.4,
            e.z - e.dz * 0.4,
            -e.dx * (1.2 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.6,
            0.6 + Math.random() * 1.4,
            -e.dz * (1.2 + Math.random() * 2.4) + (Math.random() - 0.5) * 1.6,
            0.22,
            0.85,
            0.8 + Math.random() * 0.45
          );
        }
      }
      this.audio.playGunshot(e.weapon, e.fromPlayer);
      if (e.fromPlayer && this.isMultiplayer && this.mpClient) {
        this.mpClient.sendShoot(e.x, e.y, e.z, e.dx, e.dy, e.dz, e.weapon, weaponToProjStyle(e.weapon));
      }
    });
    this.world.events.on('telegraph', (e) => {
      this.effects.spawnTelegraph(e.enemyId, e.mx, e.my, e.mz, e.tx, e.ty, e.tz, e.duration);
      this.audio.playTelegraph();
    });
    this.world.events.on('impactSpark', (e) => {
      this.effects.spawnSparks(e.x, e.y, e.z, e.nx, e.ny, e.nz, 10);
      for (let i = 0; i < 2; i++) {
        this.effects.spawnSmokePuff(
          e.x + e.nx * 0.1,
          e.y + e.ny * 0.1,
          e.z + e.nz * 0.1,
          e.nx * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
          e.ny * 0.7 + 0.6 + Math.random() * 0.6,
          e.nz * (0.8 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.9,
          0.09,
          0.34,
          0.5 + Math.random() * 0.35
        );
      }
    });
    this.world.events.on('bulletDeflected', (e) => {
      this.effects.spawnSparks(e.x, e.y, e.z, 0, 1, 0, 18);
      this.post.pulseAberration(0.006);
      this.audio.playCatch();
      this.hud.pushCallout('BULLET DEFLECTED', 'cyan');
    });
    this.world.events.on('nearMiss', () => {
      this.post.pulseAberration(0.0075);
      this.post.pulseFlash(COLORS.bulletCrimson, 0.16);
      this.audio.playWhoosh();
    });
    this.world.events.on('punch', (e) => {
      this.audio.playPunch(e.hit);
      if (e.hit) this.post.pulseAberration(0.004);
    });
    this.world.events.on('katanaSlash', () => {
      this.audio.playKatana();
    });
    this.world.events.on('catch', () => {
      this.audio.playCatch();
      this.hud.pushCallout('MID-AIR CATCH', 'gold');
    });
    this.world.events.on('pickup', () => {
      this.audio.playCatch();
    });
    this.world.events.on('playerDied', () => {
      this.state = 'DEAD';
      this.post.setBaseVignette(0.68);
      this.post.pulseFlash(COLORS.enemyMaroon, 0.35);
      this.audio.playDeath();
      this.input.exitPointerLock();
      this.hud.setVisible(false);
      if (this.isMultiplayer) {
        this.menuUI.showDeath(() => this.respawnMultiplayer(), 'PRESS R OR CLICK TO RESPAWN');
      } else {
        this.menuUI.showDeath(() => this.startPlaying(this.currentLevelId, !this.autostart));
      }
    });
    this.world.events.on('levelCleared', () => {
      this.state = 'REPLAY_DELAY';
      this.replayDelayTimer = 0.5;
      if (this.currentLevelId < LEVELS.length && this.unlockedMax <= this.currentLevelId) {
        this.unlockedMax = this.currentLevelId + 1;
        this.saveUnlocked();
      }
    });
  }

  private ensureEnemyView(enemyId: number): EnemyView {
    let view = this.enemyViews.get(enemyId);
    if (!view) {
      view = new EnemyView(this.mats);
      this.enemyViews.set(enemyId, view);
      this.entityGroup.add(view.root);
    }
    return view;
  }

  private clearRemotePlayers(): void {
    for (const rp of this.remotePlayers.values()) {
      this.entityGroup.remove(rp.view.root);
      rp.label.remove();
    }
    this.remotePlayers.clear();
  }

  private ensureRemotePlayer(p: RemotePlayerState): RemotePlayerEntry {
    let entry = this.remotePlayers.get(p.id);
    if (!entry) {
      const view = new EnemyView(this.mats, true);
      view.setWeapon(p.weapon);
      const smoothPos = new THREE.Vector3(p.x, p.y, p.z);
      view.snapTo(smoothPos, p.yaw, _poseInterp);
      this.entityGroup.add(view.root);

      const label = document.createElement('div');
      label.className = 'mp-nameplate';
      label.textContent = p.name;
      this.nameplatesRoot.appendChild(label);

      entry = { state: { ...p }, view, label, smoothPos, smoothYaw: p.yaw };
      this.remotePlayers.set(p.id, entry);
    } else {
      entry.state = { ...p };
    }
    entry.view.root.visible = p.alive;
    entry.label.style.display = p.alive ? 'block' : 'none';
    return entry;
  }

  private removeRemotePlayer(id: string): void {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    this.entityGroup.remove(entry.view.root);
    entry.label.remove();
    this.remotePlayers.delete(id);
  }

  private showMainMenuView(): void {
    this.state = 'MENU';
    this.hud.setVisible(false);
    this.hud.setMultiplayerStatus(false);
    this.input.exitPointerLock();
    this.menuUI.showMainMenu(
      this.unlockedMax,
      (id) => {
        this.leaveMultiplayer();
        this.audio.unlock();
        this.startPlaying(id, true);
      },
      (cfg) => {
        this.audio.unlock();
        void this.joinMultiplayer(cfg);
      }
    );
  }

  private leaveMultiplayer(): void {
    this.isMultiplayer = false;
    this.world.multiplayerMode = false;
    this.chronoPulseActive = false;
    this.timeDilation.override = null;
    if (this.mpClient) {
      const old = this.mpClient;
      this.mpClient = null;
      old.disconnect();
    }
    this.clearRemotePlayers();
    this.hud.setMultiplayerStatus(false);
    this.hud.updateScoreboard([]);
  }

  private updateScoreboardUI(scores: ScoreRow[]): void {
    const selfId = this.mpClient?.playerId ?? '';
    this.hud.updateScoreboard(
      scores.map((r) => ({
        name: r.name,
        kills: r.kills,
        deaths: r.deaths,
        isSelf: r.id === selfId,
      }))
    );
  }

  private async joinMultiplayer(cfg: MultiplayerJoinConfig): Promise<void> {
    this.leaveMultiplayer();
    this.isMultiplayer = true;
    this.world.multiplayerMode = true;
    this.mpWeapon = isWeaponType(cfg.weapon) ? cfg.weapon : 'ak47';
    this.mpCallsign = cfg.name || 'OPERATIVE';
    this.menuUI.clearMenu();
    this.hud.setVisible(true);
    this.hud.pushCallout('CONNECTING TO EDGE ROOM...', 'cyan');

    const client = new MultiplayerClient({
      onWelcome: (data) => {
        if (this.mpClient !== client) return;
        this.clearRemotePlayers();
        this.loadLevel(data.levelId, true);
        this.world.weapons.reset(this.world.items, this.mpWeapon);
        this.viewmodel.setHeldItem(this.world.weapons.heldType);
        this.state = 'PLAYING';
        this.menuUI.clearMenu();
        this.hud.setVisible(true);
        this.hud.setMultiplayerStatus(true, data.roomCode);
        this.hud.pushCallout(`JOINED ROOM ${data.roomCode}`, 'cyan');
        this.hud.pushCallout('[SHIFT] CHRONO PULSE · [B] BOT', 'gold');
        this.updateScoreboardUI(data.scores);
        for (const p of data.players) {
          if (p.id !== data.playerId) this.ensureRemotePlayer(p);
        }
        this.timeDilation.override = data.sharedTimeScale;
        this.input.resetAll();
        if (!this.autostart) this.input.requestPointerLock();
      },
      onSnapshot: (ts, chronoOwner, players) => {
        if (this.mpClient !== client) return;
        this.timeDilation.override = ts;
        const ownerRow = chronoOwner ? client.scores.find((s) => s.id === chronoOwner) : null;
        const ownerName =
          chronoOwner === client.playerId
            ? this.mpCallsign
            : ownerRow?.name ?? (chronoOwner ? this.remotePlayers.get(chronoOwner)?.state.name : '') ?? '';
        this.hud.setMultiplayerStatus(true, client.roomCode, chronoOwner ? `${ownerName || 'PULSE'} CHRONO` : '');
        for (const p of players) {
          if (p.id === client.playerId) continue;
          this.ensureRemotePlayer(p);
        }
      },
      onPlayerJoined: (player) => {
        if (this.mpClient !== client || player.id === client.playerId) return;
        this.ensureRemotePlayer(player);
        this.hud.pushCallout(`${player.name} ENTERED`, 'cyan');
      },
      onPlayerLeft: (playerId) => {
        if (this.mpClient !== client) return;
        const rp = this.remotePlayers.get(playerId);
        if (rp) this.hud.pushCallout(`${rp.state.name} LEFT`, 'cyan');
        this.removeRemotePlayer(playerId);
      },
      onRemoteShoot: (msg) => {
        if (this.mpClient !== client || msg.shooterId === client.playerId) return;
        this.world.projectiles.spawn(
          msg.ox,
          msg.oy,
          msg.oz,
          msg.dx,
          msg.dy,
          msg.dz,
          false,
          -99,
          this.world.events,
          msg.projStyle === 'rocket',
          msg.projStyle
        );
        const scale = msg.weapon === 'rpg' ? 2.1 : msg.weapon === 'shotgun' ? 1.45 : msg.weapon === 'ak47' ? 1.2 : 0.95;
        this.effects.spawnMuzzleFlash(msg.ox, msg.oy, msg.oz, scale);
        if (msg.projStyle === 'rail') {
          this.effects.spawnRailRing(msg.ox, msg.oy, msg.oz, msg.dx, msg.dy, msg.dz);
        }
        this.audio.playGunshot(msg.weapon, false);
      },
      onPlayerKilled: (msg) => {
        if (this.mpClient !== client) return;
        this.updateScoreboardUI(msg.scores);
        if (msg.victimId === client.playerId) {
          this.world.player.alive = false;
          this.state = 'DEAD';
          this.post.setBaseVignette(0.68);
          this.post.pulseFlash(COLORS.enemyMaroon, 0.35);
          this.audio.playDeath();
          this.input.exitPointerLock();
          this.hud.setVisible(false);
          this.menuUI.showDeath(
            () => this.respawnMultiplayer(),
            `SHATTERED BY ${msg.killerName} · PRESS R OR CLICK`
          );
        } else {
          const rp = this.remotePlayers.get(msg.victimId);
          if (rp) {
            rp.state.alive = false;
            rp.view.root.visible = false;
            rp.label.style.display = 'none';
            this.shatter.spawn(
              ++this.mpSeedCounter,
              rp.smoothPos.x,
              rp.smoothPos.y + 1.0,
              rp.smoothPos.z,
              msg.ix,
              msg.iy,
              msg.iz,
              'challenger'
            );
          }
          this.audio.playShatter(true);
          this.post.pulseAberration(0.004);
          this.hud.pushCallout(
            `${msg.killerName} SHATTERED ${msg.victimName}`,
            msg.killerId === client.playerId ? 'gold' : 'cyan'
          );
        }
      },
      onPlayerRespawn: (playerId, weapon) => {
        if (this.mpClient !== client) return;
        if (playerId === client.playerId) {
          this.applyLocalRespawn(weapon);
        } else {
          const rp = this.remotePlayers.get(playerId);
          if (rp) {
            rp.state.alive = true;
            rp.state.weapon = weapon;
            rp.view.setWeapon(weapon);
            rp.view.root.visible = true;
            rp.label.style.display = 'block';
          }
        }
      },
      onHazardDetonated: (hazardId, fromId) => {
        if (this.mpClient !== client || fromId === client.playerId) return;
        this.suppressHazardEcho = true;
        this.world.detonateHazard(hazardId, false);
        this.suppressHazardEcho = false;
      },
      onRoundWon: (winnerName, nextLevelId, scores) => {
        if (this.mpClient !== client) return;
        this.updateScoreboardUI(scores);
        this.hud.pushCallout(`${winnerName} WINS ROUND · ROTATING`, 'gold');
        this.loadLevel(nextLevelId, true);
        this.world.weapons.reset(this.world.items, this.mpWeapon);
        this.viewmodel.setHeldItem(this.world.weapons.heldType);
        this.state = 'PLAYING';
        this.menuUI.clearMenu();
        this.hud.setVisible(true);
      },
      onDisconnect: () => {
        if (this.mpClient !== client) return;
        this.hud.pushCallout('DISCONNECTED FROM ROOM', 'red');
        this.leaveMultiplayer();
        this.showMainMenuView();
      },
    });

    this.mpClient = client;
    try {
      await client.connect({
        name: this.mpCallsign,
        roomCode: cfg.roomCode,
        levelId: cfg.levelId,
        weapon: this.mpWeapon,
        quickMatch: cfg.quickMatch,
      });
    } catch {
      this.hud.pushCallout('CONNECTION FAILED', 'red');
      this.leaveMultiplayer();
      this.showMainMenuView();
    }
  }

  private applyLocalRespawn(weapon: MPWeapon): void {
    const def = this.world.currentLevel;
    const pool: { pos: [number, number, number]; yaw: number }[] = [
      def.playerSpawn,
      ...def.enemies.map((e) => ({ pos: e.pos, yaw: def.playerSpawn.yaw })),
    ];
    const pick = pool[this.mpSpawnCursor++ % pool.length];
    this.world.player.reset(pick.pos[0], pick.pos[1], pick.pos[2], pick.yaw);
    this.world.weapons.reset(this.world.items, weapon);
    this.viewmodel.setHeldItem(this.world.weapons.heldType);
    this.menuUI.clearDeath();
    this.post.setBaseVignette(0.24);
    this.state = 'PLAYING';
    this.hud.setVisible(true);
    this.input.resetAll();
    if (!this.autostart) this.input.requestPointerLock();
  }

  private respawnMultiplayer(): void {
    if (!this.isMultiplayer) return;
    if (this.mpClient?.connected) {
      this.mpClient.sendRespawn(this.mpWeapon);
    }
    this.applyLocalRespawn(this.mpWeapon);
  }

  private clearEntityViews(): void {
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    this.enemyViews.clear();
    this.itemViews.clear();
    // Re-attach existing remote player meshes when rotating levels in multiplayer
    for (const rp of this.remotePlayers.values()) {
      this.entityGroup.add(rp.view.root);
    }
  }

  private loadLevel(levelId: number, showIntro: boolean): void {
    this.currentLevelId = levelId;
    const def = getLevel(levelId);

    this.clearEntityViews();
    this.bulletTrails.clear();
    this.shatter.clear();
    this.effects.clear();
    this.loop.reset();
    this.timeDilation.reset();
    this.post.setBaseVignette(0.24);
    this.replayView.stop();
    this.menuUI.clearDeath();
    this.menuUI.clearReplay();
    this.bobBlend = 0;
    this.strafeRoll = 0;
    this.viewmodel.reset();
    this.scenarioTimer = 0;
    this.scenarioDone = false;

    this.world.loadLevel(def);
    this.levelBuilder.build(def, this.mats);
    this.sceneSetup.fitSunToLevel(def);
    this.debugOverlay.rebuildStatic(this.world.nav);

    for (const e of this.world.enemies) {
      const v = this.ensureEnemyView(e.id);
      v.setWeapon(e.weapon);
      v.snapTo(e.pos, e.yaw, e.currPose);
    }

    for (const it of this.world.items.items) {
      const m = buildItemModel(it.type, this.mats);
      m.visible = it.state === 'loose' || it.state === 'thrown';
      m.position.copy(it.pos);
      this.entityGroup.add(m);
      this.itemViews.set(it.id, m);
    }

    this.viewmodel.setHeldItem(this.world.weapons.heldType);
    this.syncCamera(1, 0, 0);

    // Pre-warm all shader programs (world, particles, shatter, viewmodel) so first shot/explosion never hitches
    this.bulletTrails.setPrewarm(true);
    this.effects.setPrewarm(true);
    this.shatter.setPrewarm(true);
    this.viewmodel.setPrewarm(true);
    this.sceneSetup.renderer.compile(this.sceneSetup.scene, this.sceneSetup.camera);
    this.sceneSetup.renderer.compile(this.sceneSetup.vmScene, this.sceneSetup.vmCamera);
    this.viewmodel.setPrewarm(false);
    this.shatter.setPrewarm(false);
    this.effects.setPrewarm(false);
    this.bulletTrails.setPrewarm(false);

    if (showIntro) {
      this.hud.showLevelIntro(def.name, def.subtitle);
    }
  }

  private startPlaying(levelId: number, requestLock: boolean): void {
    this.loadLevel(levelId, true);
    this.state = 'PLAYING';
    this.menuUI.clearMenu();
    this.hud.setVisible(true);
    this.input.resetAll();
    if (requestLock) {
      this.input.requestPointerLock();
    }
  }

  private enterPause(): void {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.hud.setVisible(false);
    this.input.resetAll();
    this.menuUI.showPauseMenu(
      this.settings,
      (next) => {
        Object.assign(this.settings, next);
        this.saveSettings();
        this.applyQuality();
        this.audio.setVolume(this.settings.volume);
      },
      () => {
        this.state = 'PLAYING';
        this.menuUI.clearMenu();
        this.hud.setVisible(true);
        if (!this.autostart) this.input.requestPointerLock();
      },
      () => {
        if (this.isMultiplayer) {
          this.state = 'PLAYING';
          this.menuUI.clearMenu();
          this.hud.setVisible(true);
          this.respawnMultiplayer();
        } else {
          this.startPlaying(this.currentLevelId, !this.autostart);
        }
      },
      () => {
        this.leaveMultiplayer();
        this.showMainMenuView();
      },
      this.isMultiplayer ? this.mpClient?.roomCode : undefined
    );
  }

  private finishReplayToNext(): void {
    this.replayView.stop();
    this.menuUI.clearReplay();
    const nextId = this.currentLevelId < LEVELS.length ? this.currentLevelId + 1 : 1;
    this.startPlaying(nextId, !this.autostart);
  }

  private applyQuality(): void {
    this.sceneSetup.setQuality(this.settings.quality);
    const w = this.appEl.clientWidth || window.innerWidth;
    const h = this.appEl.clientHeight || window.innerHeight;
    this.post.setQuality(this.settings.quality, w, h);
  }

  private syncCamera(realAlpha: number, pitchKick: number, rawDt: number): void {
    this.world.player.transform.sample(realAlpha, _pos);
    const targetBob = this.world.player.grounded
      ? Math.min(1, this.world.player.horizSpeed() / PLAYER.walkSpeed)
      : 0;
    const kCam = rawDt > 0 ? 1 - Math.exp(-rawDt * 14) : 1;
    this.bobBlend += (targetBob - this.bobBlend) * kCam;

    const phase = this.world.player.headBobPhase;
    const bobY = Math.sin(phase) * 0.023 * this.bobBlend;
    const bobSide = Math.cos(phase * 0.5) * 0.011 * this.bobBlend;
    const eyeSmoothY = this.world.player.sampleEyeOffsetY(realAlpha);
    const rightX = Math.cos(this.world.player.yaw);
    const rightZ = -Math.sin(this.world.player.yaw);

    this.sceneSetup.camera.position.set(
      _pos.x + rightX * bobSide,
      _pos.y + PLAYER.eyeHeight + eyeSmoothY + bobY,
      _pos.z + rightZ * bobSide
    );

    const strafeFrac = Math.max(-1, Math.min(1, this.world.player.strafeSpeed() / PLAYER.walkSpeed));
    const targetRoll = -strafeFrac * 0.013;
    this.strafeRoll += (targetRoll - this.strafeRoll) * kCam;
    _euler.set(this.world.player.pitch + pitchKick, this.world.player.yaw, this.strafeRoll, 'YXZ');
    this.sceneSetup.camera.quaternion.setFromEuler(_euler);
  }

  private syncWorldVisuals(worldAlpha: number, rawDt: number, snapEnemies = false): void {
    // Enemies
    for (const e of this.world.enemies) {
      const view = this.ensureEnemyView(e.id);
      view.root.visible = e.alive;
      if (!e.alive) continue;
      e.transform.sample(worldAlpha, _pos);
      let dyaw = e.yaw - e.prevYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const targetYaw = e.prevYaw + dyaw * worldAlpha;
      view.setWeapon(e.weapon);
      for (let i = 0; i < POSE_PARAM_COUNT; i++) {
        _poseInterp[i] = e.prevPose[i] + (e.currPose[i] - e.prevPose[i]) * worldAlpha;
      }
      if (snapEnemies) {
        view.snapTo(_pos, targetYaw, _poseInterp);
      } else {
        view.updateSmoothed(_pos, targetYaw, _poseInterp, rawDt);
      }
    }

    // Items
    for (const it of this.world.items.items) {
      let mesh = this.itemViews.get(it.id);
      if (!mesh) {
        mesh = buildItemModel(it.type, this.mats);
        this.entityGroup.add(mesh);
        this.itemViews.set(it.id, mesh);
      }
      mesh.visible = it.state === 'loose' || it.state === 'thrown';
      if (mesh.visible) {
        it.transform.sample(worldAlpha, _pos, _quat);
        mesh.position.copy(_pos);
        mesh.quaternion.copy(_quat);
      }
    }

    // Interpolated bullet heads for glass-smooth motion at 2.5% timeScale
    for (const b of this.world.projectiles.pool) {
      if (!b.alive) continue;
      const hx = b.prevPos.x + (b.pos.x - b.prevPos.x) * worldAlpha;
      const hy = b.prevPos.y + (b.pos.y - b.prevPos.y) * worldAlpha;
      const hz = b.prevPos.z + (b.pos.z - b.prevPos.z) * worldAlpha;
      this.bulletTrails.setBulletRenderPos(b.id, hx, hy, hz);
    }
    this.bulletTrails.updateGeometry(this.sceneSetup.camera);
    this.shatter.updateMatrices(worldAlpha);
    this.levelBuilder.updateMovers(this.world.worldTime);
  }

  private runScenario(dtReal: number): void {
    if (!this.scenario || this.state !== 'PLAYING') return;
    this.scenarioTimer += dtReal;

    if (this.scenario === 'trails' && !this.scenarioDone && this.scenarioTimer >= 2.6) {
      this.scenarioDone = true;
      this.timeDilation.override = 0.03;
      // Aim camera at nearest enemy bullet cluster
      let target: THREE.Vector3 | null = null;
      let bestD = Infinity;
      for (const b of this.world.projectiles.pool) {
        if (!b.alive || b.fromPlayer) continue;
        const d = b.pos.distanceTo(this.world.player.eye);
        if (d < bestD && d > 1.2) {
          bestD = d;
          target = b.pos;
        }
      }
      if (!target) {
        const e = this.world.enemies.find((a) => a.alive);
        if (e) target = new THREE.Vector3(e.pos.x, e.pos.y + 1.2, e.pos.z);
      }
      if (target) {
        const dx = target.x - this.world.player.eye.x;
        const dy = target.y - this.world.player.eye.y;
        const dz = target.z - this.world.player.eye.z;
        this.world.player.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
      }
    } else if (this.scenario === 'shatter' && !this.scenarioDone && this.scenarioTimer >= 1.1) {
      this.scenarioDone = true;
      const e = this.world.enemies.find((a) => a.alive && a.hasLOS) ?? this.world.enemies.find((a) => a.alive);
      if (e) {
        const dx = e.pos.x - this.world.player.eye.x;
        const dy = e.pos.y + 1.1 - this.world.player.eye.y;
        const dz = e.pos.z - this.world.player.eye.z;
        this.world.player.setLook(Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
        this.world.killNearestEnemy();
      }
      this.timeDilation.override = 0.06;
    } else if (this.scenario === 'disarm' && !this.scenarioDone && this.scenarioTimer >= 2.0) {
      this.scenarioDone = true;
      this.world.disarmNearestArmedEnemy();
    }
  }

  private frame = (nowMs: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);

    const rawDt = Math.min(0.1, Math.max(0.0001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.mats.updateTime(nowMs * 0.001);
    const ms = rawDt * 1000;
    this.frameMsSmooth += (ms - this.frameMsSmooth) * 0.1;
    this.fpsSmooth = 1000 / Math.max(1, this.frameMsSmooth);

    // Global hotkeys
    if (this.input.wasPressed('F2')) {
      this.debugOverlay.toggle();
    }
    if (
      (this.input.wasPressed('KeyR') && (this.state === 'PLAYING' || this.state === 'DEAD' || this.state === 'PAUSED')) ||
      (this.state === 'DEAD' && (this.input.wasMousePressed(0) || this.input.wasMousePressed(2)))
    ) {
      this.audio.unlock();
      if (this.isMultiplayer) {
        this.respawnMultiplayer();
      } else {
        this.startPlaying(this.currentLevelId, !this.autostart);
      }
    }
    if (this.input.wasPressed('Escape') && this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.menuUI.clearMenu();
      this.hud.setVisible(true);
      if (!this.autostart) this.input.requestPointerLock();
    }
    if (this.input.wasPressed('Enter') && this.state === 'LEVEL_DONE') {
      this.finishReplayToNext();
    }

    if (this.state === 'PLAYING') {
      const { dx, dy } = this.input.consumeMouseDelta();
      const degMoved = this.world.player.applyLookDelta(dx, dy, this.settings.sensitivity);
      const mouseDegPerSec = degMoved / rawDt;

      const lmb = this.input.wasMousePressed(0);
      const rmb = this.input.wasMousePressed(2);

      // Re-lock pointer gracefully on click without wasting a shot
      if (!this.autostart && !this.input.pointerLocked && (lmb || rmb)) {
        this.audio.unlock();
        this.input.requestPointerLock();
      } else {
        // LMB: Shoot / Slash / Punch / tight-aim usable pickup (or hold for AK-47 full-auto)
        if (lmb) {
          this.audio.unlock();
          this.world.weapons.primaryAction(
            this.world.player.eye,
            this.world.player.forward,
            this.world.items,
            this.world.projectiles,
            this.world.events,
            this.world.actionCallbacks()
          );
        } else if (
          this.input.isMouseDown(0) &&
          (this.world.weapons.heldType === 'ak47' || this.world.weapons.heldType === 'dual')
        ) {
          this.world.weapons.primaryHold(
            this.world.player.eye,
            this.world.player.forward,
            this.world.items,
            this.world.projectiles,
            this.world.events,
            this.world.actionCallbacks()
          );
        }
        // RMB: Pick up / Catch when unarmed, or Throw when holding item (shuriken throws 3-blade fan)
        if (rmb) {
          this.audio.unlock();
          this.world.weapons.grabOrThrow(
            this.world.player.eye,
            this.world.player.forward,
            this.world.items,
            this.world.projectiles,
            this.world.events,
            this.world.actionCallbacks()
          );
        }
      }

      const fwd = (this.input.isDown('KeyW') ? 1 : 0) - (this.input.isDown('KeyS') ? 1 : 0);
      const right = (this.input.isDown('KeyD') ? 1 : 0) - (this.input.isDown('KeyA') ? 1 : 0);
      const jump = this.input.wasPressed('Space');
      const jumpHeld = this.input.isDown('Space');

      const ts = this.timeDilation.update(
        rawDt,
        this.world.player.horizSpeed(),
        this.world.player.grounded,
        mouseDegPerSec
      );
      this.audio.update(ts);

      this.loop.advance(
        rawDt,
        ts,
        (dtReal) => {
          this.world.player.step(dtReal, fwd, right, jump, this.world.physics, jumpHeld);
        },
        (dtWorld) => {
          this.world.stepWorld(
            dtWorld,
            (id, x, y, z) => this.bulletTrails.recordBulletStep(id, x, y, z),
            (rx, ry, rz) =>
              this.effects.spawnSmokePuff(
                rx,
                ry,
                rz,
                (Math.random() - 0.5) * 0.6,
                0.5 + Math.random() * 0.7,
                (Math.random() - 0.5) * 0.6,
                0.16,
                0.68,
                0.85 + Math.random() * 0.4
              )
          );
          this.shatter.stepWorld(dtWorld, this.world.physics);
        }
      );

      // Continuous per-frame scaled stepping so sparks, fireballs, rings, smoke, shells & trails glide at full refresh rate
      if (this.world.player.triggeredJumpPad) {
        const pad = this.world.player.triggeredJumpPad;
        this.world.player.triggeredJumpPad = null;
        this.world.events.emit('jumpPadTriggered', { id: pad.id, x: pad.pos[0], y: pad.pos[1], z: pad.pos[2] });
      }
      const visualWorldDt = Math.min(rawDt, 0.1) * ts;
      this.bulletTrails.stepWorld(visualWorldDt);
      this.effects.step(visualWorldDt, rawDt, this.sceneSetup.camera);
      this.runScenario(rawDt);

      const speedFrac = Math.min(1, this.world.player.horizSpeed() / PLAYER.walkSpeed);
      const strafeFrac = Math.max(-1, Math.min(1, this.world.player.strafeSpeed() / PLAYER.walkSpeed));
      this.viewmodel.setHeldItem(this.world.weapons.heldType);
      const pitchKick = this.viewmodel.update(
        rawDt,
        dx,
        dy,
        speedFrac,
        strafeFrac,
        this.world.player.headBobPhase,
        this.timeDilation.spikeStrength,
        this.settings.fov,
        this.sceneSetup.camera,
        true
      );
      this.syncCamera(this.loop.realAlpha, pitchKick, rawDt);
      this.syncWorldVisuals(this.loop.worldAlpha, rawDt, false);

      if (this.isMultiplayer && this.mpClient) {
        if (this.input.wasPressed('KeyB')) {
          this.world.spawnSparringBot();
          this.hud.pushCallout('SPARRING BOT DEPLOYED', 'cyan');
        }
        const shiftHeld = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight');
        if (shiftHeld !== this.chronoPulseActive) {
          this.chronoPulseActive = shiftHeld;
          this.mpClient.sendChronoPulse(shiftHeld);
        }
        const p = this.world.player;
        const held = this.world.weapons.heldType;
        const mpW: MPWeapon | null = held && isWeaponType(held) ? held : null;
        this.mpClient.sendState(
          nowMs,
          p.pos.x,
          p.pos.y,
          p.pos.z,
          p.yaw,
          p.pitch,
          p.vel.x,
          p.vel.y,
          p.vel.z,
          mpW,
          p.headBobPhase,
          0,
          speedFrac
        );
        this.updateRemotePlayersVisuals(rawDt);
      }

      // Contextual RMB pickup/catch/throw hint + crosshair target highlight
      let hint = '';
      let targetActive = false;
      if (!this.world.weapons.heldItem) {
        const catchable = this.world.weapons.findLookItem(
          this.world.player.eye,
          this.world.player.forward,
          this.world.items,
          THROW.catchDist,
          THROW.catchAngleDeg,
          true
        );
        if (catchable) {
          hint = `[RMB] CATCH ${catchable.type.toUpperCase()}`;
          targetActive = true;
        } else {
          const near = this.world.weapons.findLookItem(
            this.world.player.eye,
            this.world.player.forward,
            this.world.items,
            THROW.pickupDist,
            THROW.pickupAngleDeg,
            false
          );
          if (near) {
            hint = `[RMB] PICK UP ${near.type.toUpperCase()}`;
            targetActive = true;
          }
        }
      } else if (this.world.weapons.isEmptyGun) {
        hint = `[RMB] THROW (EMPTY)`;
      }

      if (!targetActive) {
        const meleeEnemy = this.world.findMeleeTarget(
          this.world.player.eye,
          this.world.player.forward,
          this.world.weapons.heldType === 'katana' ? 2.4 : THROW.punchRange,
          (45 * Math.PI) / 180
        );
        if (meleeEnemy >= 0) targetActive = true;
      }
      this.hud.setCrosshairTarget(targetActive);

      const def = this.world.currentLevel;
      this.hud.update(
        rawDt,
        `${String(def.id).padStart(2, '0')} · ${def.name}`,
        this.isMultiplayer ? this.remotePlayers.size + 1 : this.world.remainingTotalEnemies(),
        this.world.weapons.heldType,
        this.world.weapons.heldAmmo,
        ts,
        hint,
        this.isMultiplayer
      );
      this.debugOverlay.update(this.world, this.sceneSetup.camera, ts, this.fpsSmooth, this.frameMsSmooth);
    } else if (this.state === 'MENU') {
      // Gentle orbital showcase camera in the sunlit Atrium
      const t = nowMs * 0.00018;
      this.sceneSetup.camera.position.set(Math.sin(t) * 11, 3.6, Math.cos(t) * 10 + 1.5);
      this.sceneSetup.camera.lookAt(0, 1.3, -2.5);
      this.viewmodel.update(rawDt, 0, 0, 0, 0, 0, 0, this.settings.fov, this.sceneSetup.camera, false);
      this.syncWorldVisuals(1, rawDt, true);
    } else if (this.state === 'REPLAY_DELAY') {
      this.replayDelayTimer -= rawDt;
      this.shatter.stepWorld(rawDt * 0.12, this.world.physics);
      this.shatter.updateMatrices(1);
      this.effects.step(rawDt * 0.12, rawDt, this.sceneSetup.camera);
      if (this.replayDelayTimer <= 0) {
        this.state = 'REPLAY';
        this.hud.setVisible(false);
        this.input.exitPointerLock();
        this.replayView.start(
          this.world.recorder.frames,
          this.world.recorder.events,
          this.shatter,
          this.bulletTrails,
          this.effects,
          this.levelBuilder
        );
      }
    } else if (this.state === 'REPLAY') {
      this.viewmodel.update(rawDt, 0, 0, 0, 0, 0, 0, this.settings.fov, this.sceneSetup.camera, false);
      this.replayView.step(
        rawDt,
        this.sceneSetup.camera,
        this.enemyViews,
        this.itemViews,
        this.shatter,
        this.bulletTrails,
        this.effects,
        this.levelBuilder
      );
      if (this.replayView.finished) {
        this.state = 'LEVEL_DONE';
        const isFinal = this.currentLevelId >= LEVELS.length;
        this.menuUI.showReplayPrompt(
          isFinal ? 'ALL ARENAS CLEARED — CLICK OR ENTER TO REPLAY' : 'ARENA CLEARED — CLICK OR ENTER FOR NEXT ARENA',
          () => this.finishReplayToNext()
        );
      }
    }

    this.sceneSetup.skyDome.mesh.position.copy(this.sceneSetup.camera.position);
    this.post.update(rawDt);
    this.post.render();
    this.input.clearEdges();
  };

  private updateRemotePlayersVisuals(rawDt: number): void {
    const k = 1 - Math.exp(-Math.min(0.1, rawDt) * 16);
    const w = this.appEl.clientWidth || window.innerWidth;
    const h = this.appEl.clientHeight || window.innerHeight;
    for (const rp of this.remotePlayers.values()) {
      const s = rp.state;
      rp.view.root.visible = s.alive;
      if (!s.alive) {
        rp.label.style.display = 'none';
        continue;
      }
      rp.smoothPos.x += (s.x - rp.smoothPos.x) * k;
      rp.smoothPos.y += (s.y - rp.smoothPos.y) * k;
      rp.smoothPos.z += (s.z - rp.smoothPos.z) * k;
      let dyaw = s.yaw - rp.smoothYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      rp.smoothYaw += dyaw * k;

      _poseInterp.fill(0);
      _poseInterp[POSE_SPEED] = Math.min(1, Math.hypot(s.vx, s.vz) / PLAYER.walkSpeed);
      _poseInterp[POSE_STRIDE] = s.stride;
      _poseInterp[POSE_AIM_PITCH] = s.pitch;
      _poseInterp[POSE_ARMED_BLEND] = s.weapon ? 1 : 0;
      _poseInterp[POSE_CROUCH] = s.crouch;

      rp.view.setWeapon(s.weapon);
      rp.view.updateSmoothed(rp.smoothPos, rp.smoothYaw, _poseInterp, rawDt);

      _projVec.set(rp.smoothPos.x, rp.smoothPos.y + 2.08, rp.smoothPos.z);
      _projVec.project(this.sceneSetup.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        const sx = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        rp.label.style.display = 'block';
        rp.label.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      } else {
        rp.label.style.display = 'none';
      }
    }
  }

  private handleResize = (): void => {
    const w = this.appEl.clientWidth || window.innerWidth;
    const h = this.appEl.clientHeight || window.innerHeight;
    this.sceneSetup.resize(w, h);
    this.post.resize(w, h);
  };

  private loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_SETTINGS);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return { ...DEFAULT_SETTINGS };
  }

  private saveSettings(): void {
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private loadUnlocked(): number {
    try {
      const raw = Number(localStorage.getItem(STORAGE_UNLOCKED));
      if (raw >= 1 && raw <= LEVELS.length) return raw;
    } catch {
      // ignore
    }
    return LEVELS.length; // keep all 3 selectable for immediate exploration
  }

  private saveUnlocked(): void {
    try {
      localStorage.setItem(STORAGE_UNLOCKED, String(this.unlockedMax));
    } catch {
      // ignore
    }
  }

  private exposeTestHooks(): void {
    (window as unknown as Record<string, unknown>).__game = {
      get state() {
        return gameRef.state;
      },
      get timeScale() {
        return gameRef.timeDilation.timeScale;
      },
      enemies: () =>
        this.world.enemies.map((e) => ({
          id: e.id,
          state: e.state,
          role: e.role,
          pos: [e.pos.x, e.pos.y, e.pos.z],
          armed: e.weapon !== null,
          weapon: e.weapon,
          alive: e.alive,
        })),
      setLook: (yaw: number, pitch: number) => this.world.player.setLook(yaw, pitch),
      fire: () =>
        this.world.weapons.primaryAction(
          this.world.player.eye,
          this.world.player.forward,
          this.world.items,
          this.world.projectiles,
          this.world.events,
          this.world.actionCallbacks()
        ),
      throwItem: () =>
        this.world.weapons.throwHeld(
          this.world.player.eye,
          this.world.player.forward,
          this.world.items,
          this.world.events,
          this.world.actionCallbacks()
        ),
      setTimeScaleOverride: (x: number | null) => {
        this.timeDilation.override = x;
      },
      killNearest: () => this.world.killNearestEnemy(),
      disarmNearest: () => this.world.disarmNearestArmedEnemy()?.id ?? -1,
      toggleDebug: () => this.debugOverlay.toggle(),
      loadLevel: (n: number) => this.startPlaying(n, false),
    };
    const gameRef = this;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.leaveMultiplayer();
    this.nameplatesRoot.remove();
    this.input.dispose();
    this.debugOverlay.dispose();
    this.bulletTrails.dispose();
    this.shatter.dispose();
    this.effects.dispose();
    this.levelBuilder.dispose();
    this.mats.dispose();
    this.post.dispose();
    this.sceneSetup.dispose();
  }
}
