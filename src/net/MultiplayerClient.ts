import type { ClientMsg, MPProjStyle, MPWeapon, RemotePlayerState, ScoreRow, ServerMsg } from '../../worker/protocol.ts';

export interface MultiplayerCallbacks {
  onWelcome(data: {
    playerId: string;
    roomCode: string;
    levelId: number;
    players: RemotePlayerState[];
    scores: ScoreRow[];
    sharedTimeScale: number;
  }): void;
  onSnapshot(ts: number, chronoOwner: string | null, players: RemotePlayerState[]): void;
  onPlayerJoined(player: RemotePlayerState): void;
  onPlayerLeft(playerId: string): void;
  onRemoteShoot(msg: Extract<ServerMsg, { type: 'remoteShoot' }>): void;
  onPlayerKilled(msg: Extract<ServerMsg, { type: 'playerKilled' }>): void;
  onPlayerRespawn(playerId: string, weapon: MPWeapon): void;
  onHazardDetonated(hazardId: string, fromId: string): void;
  onRoundWon(winnerName: string, nextLevelId: number, scores: ScoreRow[]): void;
  onDisconnect(): void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private cb: MultiplayerCallbacks;
  private lastStateSent = 0;

  connected = false;
  playerId = '';
  roomCode = '';
  sharedTimeScale = 1.0;
  chronoOwner: string | null = null;
  scores: ScoreRow[] = [];

  constructor(cb: MultiplayerCallbacks) {
    this.cb = cb;
  }

  async connect(opts: {
    name: string;
    roomCode?: string;
    levelId: number;
    weapon: MPWeapon;
    quickMatch: boolean;
  }): Promise<void> {
    this.disconnect();

    let code = (opts.roomCode ?? '').trim().toUpperCase();
    let targetLevel = opts.levelId;

    if (opts.quickMatch || !code) {
      try {
        const res = await fetch('/api/matchmake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ levelId: opts.levelId }),
        });
        if (res.ok) {
          const data = (await res.json()) as { roomCode: string; levelId: number };
          code = data.roomCode;
          targetLevel = data.levelId;
        }
      } catch {
        // Fallback random room code if matchmaker unreachable
      }
      if (!code) {
        code = Math.random().toString(36).slice(2, 6).toUpperCase();
      }
    }

    this.roomCode = code;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/room/${encodeURIComponent(code)}/ws?levelId=${targetLevel}`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.send({ type: 'join', name: opts.name, weapon: opts.weapon, levelId: targetLevel });
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data !== 'string') return;
      let msg: ServerMsg;
      try {
        msg = JSON.parse(ev.data) as ServerMsg;
      } catch {
        return;
      }
      if (msg.type === 'welcome') {
        this.playerId = msg.playerId;
        this.roomCode = msg.roomCode;
        this.sharedTimeScale = msg.sharedTimeScale;
        this.scores = msg.scores;
        this.cb.onWelcome(msg);
      } else if (msg.type === 'snapshot') {
        this.sharedTimeScale = msg.ts;
        this.chronoOwner = msg.chronoOwner;
        this.cb.onSnapshot(msg.ts, msg.chronoOwner, msg.players);
      } else if (msg.type === 'playerJoined') {
        this.cb.onPlayerJoined(msg.player);
      } else if (msg.type === 'playerLeft') {
        this.cb.onPlayerLeft(msg.playerId);
      } else if (msg.type === 'remoteShoot') {
        this.cb.onRemoteShoot(msg);
      } else if (msg.type === 'playerKilled') {
        this.scores = msg.scores;
        this.cb.onPlayerKilled(msg);
      } else if (msg.type === 'playerRespawn') {
        this.cb.onPlayerRespawn(msg.playerId, msg.weapon);
      } else if (msg.type === 'hazardDetonated') {
        this.cb.onHazardDetonated(msg.hazardId, msg.fromId);
      } else if (msg.type === 'roundWon') {
        this.scores = msg.scores;
        this.cb.onRoundWon(msg.winnerName, msg.nextLevelId, msg.scores);
      }
    };

    ws.onclose = () => {
      this.connected = false;
      this.ws = null;
      this.cb.onDisconnect();
    };
  }

  private send(msg: ClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  sendState(
    nowMs: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    vx: number,
    vy: number,
    vz: number,
    weapon: MPWeapon | null,
    stride: number,
    crouch: number,
    activity: number
  ): void {
    if (nowMs - this.lastStateSent < 33) return; // 30Hz state stream
    this.lastStateSent = nowMs;
    this.send({ type: 'state', x, y, z, yaw, pitch, vx, vy, vz, weapon, stride, crouch, activity });
  }

  sendShoot(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    weapon: MPWeapon,
    projStyle: MPProjStyle
  ): void {
    this.send({ type: 'shoot', ox, oy, oz, dx, dy, dz, weapon, projStyle });
  }

  sendHit(targetId: string, weapon: MPWeapon, ix: number, iy: number, iz: number): void {
    this.send({ type: 'hit', targetId, weapon, ix, iy, iz });
  }

  sendHazard(hazardId: string): void {
    this.send({ type: 'hazard', hazardId });
  }

  sendChronoPulse(active: boolean): void {
    this.send({ type: 'chronoPulse', active });
  }

  sendRespawn(weapon: MPWeapon): void {
    this.send({ type: 'respawn', weapon });
  }

  disconnect(): void {
    if (this.ws) {
      const w = this.ws;
      this.ws = null;
      this.connected = false;
      try {
        w.close();
      } catch {
        // ignore
      }
    }
  }
}
