import { DurableObject } from 'cloudflare:workers';
import type { ClientMsg, MPWeapon, RemotePlayerState, ScoreRow, ServerMsg } from './protocol.ts';

interface AssetsBinding {
  fetch(request: Request | string): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
  MATCH_ROOM: DurableObjectNamespace<MatchRoom>;
  MATCHMAKER: DurableObjectNamespace<Matchmaker>;
}

interface SessionAttachment {
  id: string;
  name: string;
  weapon: MPWeapon | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  stride: number;
  crouch: number;
  activity: number;
  alive: boolean;
  kills: number;
  deaths: number;
  chronoUntil: number;
  chronoCooldownUntil: number;
}

const MAX_ROOM_PLAYERS = 6;
const WIN_KILLS = 10;
const MP_ARENAS = [1, 3, 4, 5, 6, 7, 8, 9, 10];
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CHARS[bytes[i] % ROOM_CHARS.length];
  }
  return code;
}

export class Matchmaker extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
          code TEXT PRIMARY KEY,
          players INTEGER NOT NULL,
          arena INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
    });
  }

  async findOrCreateRoom(arenaId: number): Promise<{ roomCode: string; levelId: number }> {
    const cutoff = Date.now() - 120_000;
    this.ctx.storage.sql.exec('DELETE FROM rooms WHERE updated_at < ?', cutoff);

    const open = this.ctx.storage.sql
      .exec<{ code: string; arena: number }>(
        'SELECT code, arena FROM rooms WHERE players > 0 AND players < ? ORDER BY players DESC LIMIT 1',
        MAX_ROOM_PLAYERS
      )
      .toArray();

    if (open.length > 0) {
      return { roomCode: open[0].code, levelId: open[0].arena };
    }

    const code = makeRoomCode();
    const validArena = MP_ARENAS.includes(arenaId) ? arenaId : 1;
    this.ctx.storage.sql.exec(
      'INSERT OR REPLACE INTO rooms (code, players, arena, updated_at) VALUES (?, ?, ?, ?)',
      code,
      0,
      validArena,
      Date.now()
    );
    return { roomCode: code, levelId: validArena };
  }

  async updateRoomStatus(code: string, players: number, arena: number): Promise<void> {
    if (players <= 0) {
      this.ctx.storage.sql.exec('DELETE FROM rooms WHERE code = ?', code);
    } else {
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO rooms (code, players, arena, updated_at) VALUES (?, ?, ?, ?)',
        code,
        players,
        arena,
        Date.now()
      );
    }
  }

  async listRooms(): Promise<{ code: string; players: number; arena: number }[]> {
    const cutoff = Date.now() - 120_000;
    this.ctx.storage.sql.exec('DELETE FROM rooms WHERE updated_at < ?', cutoff);
    return this.ctx.storage.sql
      .exec<{ code: string; players: number; arena: number }>(
        'SELECT code, players, arena FROM rooms ORDER BY updated_at DESC LIMIT 20'
      )
      .toArray();
  }
}

export class MatchRoom extends DurableObject<Env> {
  private roomCode = 'ROOM';
  private levelId = 1;
  private lastBroadcastMs = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_meta (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        )
      `);
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS match_stats (
          player_id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          kills INTEGER NOT NULL,
          deaths INTEGER NOT NULL
        )
      `);
      const meta = this.ctx.storage.sql
        .exec<{ k: string; v: string }>('SELECT k, v FROM room_meta')
        .toArray();
      for (const row of meta) {
        if (row.k === 'roomCode') this.roomCode = row.v;
        if (row.k === 'levelId') this.levelId = Number(row.v) || 1;
      }
    });
  }

  private setMeta(k: string, v: string): void {
    this.ctx.storage.sql.exec('INSERT OR REPLACE INTO room_meta (k, v) VALUES (?, ?)', k, v);
  }

  private toRemoteState(a: SessionAttachment): RemotePlayerState {
    return {
      id: a.id,
      name: a.name,
      x: a.x,
      y: a.y,
      z: a.z,
      yaw: a.yaw,
      pitch: a.pitch,
      vx: a.vx,
      vy: a.vy,
      vz: a.vz,
      weapon: a.weapon,
      stride: a.stride,
      crouch: a.crouch,
      activity: a.activity,
      alive: a.alive,
      kills: a.kills,
      deaths: a.deaths,
    };
  }

  private getAttachments(): { ws: WebSocket; data: SessionAttachment }[] {
    const out: { ws: WebSocket; data: SessionAttachment }[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as SessionAttachment | null;
      if (att && att.id) out.push({ ws, data: att });
    }
    return out;
  }

  private getScores(list: { data: SessionAttachment }[]): ScoreRow[] {
    return list.map(({ data }) => ({
      id: data.id,
      name: data.name,
      kills: data.kills,
      deaths: data.deaths,
    }));
  }

  private computeSharedChrono(list: { data: SessionAttachment }[], nowMs: number): {
    ts: number;
    owner: string | null;
  } {
    let maxActivity = 0;
    let owner: string | null = null;
    for (let i = 0; i < list.length; i++) {
      const d = list[i].data;
      if (d.chronoUntil > nowMs) {
        owner = d.name;
      }
      if (d.alive && d.activity > maxActivity) {
        maxActivity = d.activity;
      }
    }
    if (owner) return { ts: 0.24, owner };
    // Smooth shared bullet-time: 0.28 when everyone holds still -> 1.0 in active firefight
    const ts = Math.max(0.28, Math.min(1.0, 0.28 + maxActivity * 0.72));
    return { ts, owner: null };
  }

  private broadcast(msg: ServerMsg, excludeId?: string): void {
    const raw = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (excludeId) {
        const att = ws.deserializeAttachment() as SessionAttachment | null;
        if (att?.id === excludeId) continue;
      }
      try {
        ws.send(raw);
      } catch {
        // Closed socket will be cleaned up in webSocketClose
      }
    }
  }

  private async syncDirectory(playerCount: number): Promise<void> {
    try {
      const mm = this.env.MATCHMAKER.getByName('global');
      await mm.updateRoomStatus(this.roomCode, playerCount, this.levelId);
    } catch {
      // Non-fatal directory heartbeat failure
    }
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const code = (parts[2] || 'MAIN').toUpperCase().slice(0, 6);
    if (this.roomCode !== code) {
      this.roomCode = code;
      this.setMeta('roomCode', code);
    }

    const reqArena = Number(url.searchParams.get('levelId'));
    if (this.ctx.getWebSockets().length === 0 && MP_ARENAS.includes(reqArena)) {
      this.levelId = reqArena;
      this.setMeta('levelId', String(reqArena));
    }

    if (this.ctx.getWebSockets().length >= MAX_ROOM_PLAYERS) {
      return new Response('Room full', { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const playerId = crypto.randomUUID().slice(0, 8);
    const initial: SessionAttachment = {
      id: playerId,
      name: 'OPERATIVE',
      weapon: 'ak47',
      x: 0,
      y: 0,
      z: 10,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      stride: 0,
      crouch: 0,
      activity: 0,
      alive: true,
      kills: 0,
      deaths: 0,
      chronoUntil: 0,
      chronoCooldownUntil: 0,
    };

    // WebSocket Hibernation API (never call server.accept())
    this.ctx.acceptWebSocket(server, [playerId]);
    server.serializeAttachment(initial);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (typeof rawMessage !== 'string') return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(rawMessage) as ClientMsg;
    } catch {
      return;
    }

    const att = ws.deserializeAttachment() as SessionAttachment | null;
    if (!att) return;
    const now = Date.now();

    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', t: msg.t } satisfies ServerMsg));
      return;
    }

    if (msg.type === 'join') {
      att.name = (msg.name || 'OPERATIVE').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 16) || 'OPERATIVE';
      att.weapon = msg.weapon ?? 'ak47';
      att.alive = true;
      if (this.ctx.getWebSockets().length <= 1 && msg.levelId && MP_ARENAS.includes(msg.levelId)) {
        this.levelId = msg.levelId;
        this.setMeta('levelId', String(this.levelId));
      }
      ws.serializeAttachment(att);
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO match_stats (player_id, name, kills, deaths) VALUES (?, ?, ?, ?)',
        att.id,
        att.name,
        att.kills,
        att.deaths
      );

      const all = this.getAttachments();
      const { ts } = this.computeSharedChrono(all, now);
      ws.send(
        JSON.stringify({
          type: 'welcome',
          playerId: att.id,
          roomCode: this.roomCode,
          levelId: this.levelId,
          players: all.map((p) => this.toRemoteState(p.data)),
          scores: this.getScores(all),
          sharedTimeScale: ts,
        } satisfies ServerMsg)
      );
      this.broadcast({ type: 'playerJoined', player: this.toRemoteState(att) }, att.id);
      await this.syncDirectory(all.length);
      return;
    }

    if (msg.type === 'state') {
      att.x = msg.x;
      att.y = msg.y;
      att.z = msg.z;
      att.yaw = msg.yaw;
      att.pitch = msg.pitch;
      att.vx = msg.vx;
      att.vy = msg.vy;
      att.vz = msg.vz;
      att.weapon = msg.weapon;
      att.stride = msg.stride;
      att.crouch = msg.crouch;
      att.activity = Math.max(0, Math.min(1, msg.activity));
      ws.serializeAttachment(att);

      // Broadcast world snapshot at ~30Hz across room
      if (now - this.lastBroadcastMs >= 33) {
        this.lastBroadcastMs = now;
        const all = this.getAttachments();
        const { ts, owner } = this.computeSharedChrono(all, now);
        this.broadcast({
          type: 'snapshot',
          t: now,
          ts,
          chronoOwner: owner,
          players: all.map((p) => this.toRemoteState(p.data)),
        });
      }
      return;
    }

    if (msg.type === 'chronoPulse') {
      if (msg.active && now >= att.chronoCooldownUntil) {
        att.chronoUntil = now + 2800;
        att.chronoCooldownUntil = now + 8500;
        ws.serializeAttachment(att);
      } else if (!msg.active) {
        att.chronoUntil = 0;
        ws.serializeAttachment(att);
      }
      return;
    }

    if (msg.type === 'shoot') {
      this.broadcast(
        {
          type: 'remoteShoot',
          shooterId: att.id,
          ox: msg.ox,
          oy: msg.oy,
          oz: msg.oz,
          dx: msg.dx,
          dy: msg.dy,
          dz: msg.dz,
          weapon: msg.weapon,
          projStyle: msg.projStyle,
        },
        att.id
      );
      return;
    }

    if (msg.type === 'hazard') {
      this.broadcast({ type: 'hazardDetonated', hazardId: msg.hazardId, fromId: att.id });
      return;
    }

    if (msg.type === 'respawn') {
      att.alive = true;
      att.weapon = msg.weapon;
      ws.serializeAttachment(att);
      this.broadcast({ type: 'playerRespawn', playerId: att.id, weapon: msg.weapon });
      return;
    }

    if (msg.type === 'hit') {
      const all = this.getAttachments();
      const victim = all.find((p) => p.data.id === msg.targetId);
      if (!victim || !victim.data.alive) return;

      victim.data.alive = false;
      victim.data.deaths += 1;
      victim.ws.serializeAttachment(victim.data);

      att.kills += 1;
      ws.serializeAttachment(att);

      this.ctx.storage.sql.exec(
        'UPDATE match_stats SET kills = ? WHERE player_id = ?',
        att.kills,
        att.id
      );
      this.ctx.storage.sql.exec(
        'UPDATE match_stats SET deaths = ? WHERE player_id = ?',
        victim.data.deaths,
        victim.data.id
      );

      const scores = this.getScores(all);
      this.broadcast({
        type: 'playerKilled',
        victimId: victim.data.id,
        killerId: att.id,
        killerName: att.name,
        victimName: victim.data.name,
        weapon: msg.weapon,
        ix: msg.ix,
        iy: msg.iy,
        iz: msg.iz,
        scores,
      });

      if (att.kills >= WIN_KILLS) {
        const curIdx = MP_ARENAS.indexOf(this.levelId);
        const nextLevelId = MP_ARENAS[(curIdx + 1) % MP_ARENAS.length];
        this.levelId = nextLevelId;
        this.setMeta('levelId', String(nextLevelId));
        for (const p of all) {
          p.data.kills = 0;
          p.data.deaths = 0;
          p.data.alive = true;
          p.ws.serializeAttachment(p.data);
        }
        this.broadcast({
          type: 'roundWon',
          winnerName: att.name,
          nextLevelId,
          scores,
        });
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, _reason: string, _wasClean: boolean): Promise<void> {
    const att = ws.deserializeAttachment() as SessionAttachment | null;
    try {
      ws.close(code, 'closing');
    } catch {
      // ignore already closed
    }
    if (att?.id) {
      this.broadcast({ type: 'playerLeft', playerId: att.id });
    }
    const remaining = this.ctx.getWebSockets().filter((s) => s !== ws).length;
    await this.syncDirectory(remaining);
  }

  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    console.error(JSON.stringify({ event: 'ws_error', room: this.roomCode, error: String(error) }));
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // ignore
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        service: 'stillpoint-edge',
        time: Date.now(),
      });
    }

    if (url.pathname === '/api/rooms' && request.method === 'GET') {
      const mm = env.MATCHMAKER.getByName('global');
      const rooms = await mm.listRooms();
      return Response.json({ rooms });
    }

    if (url.pathname === '/api/matchmake' && request.method === 'POST') {
      let arenaId = 1;
      try {
        const body = (await request.json()) as { levelId?: number };
        if (body.levelId && MP_ARENAS.includes(body.levelId)) arenaId = body.levelId;
      } catch {
        // default arena 1
      }
      const mm = env.MATCHMAKER.getByName('global');
      const result = await mm.findOrCreateRoom(arenaId);
      return Response.json(result);
    }

    // WebSocket room upgrade: GET /api/room/:code/ws
    const wsMatch = url.pathname.match(/^\/api\/room\/([A-Za-z0-9_-]{1,12})\/ws$/);
    if (wsMatch) {
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return new Response('Worker expected Upgrade: websocket', { status: 426 });
      }
      const code = wsMatch[1].toUpperCase();
      const stub = env.MATCH_ROOM.getByName(code);
      return stub.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
