import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { defineConfig, type Plugin } from 'vite';

interface DevPeer {
  id: string;
  socket: Duplex;
  room: string;
  data: Record<string, unknown>;
}

function encodeWsText(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function devMultiplayerPlugin(): Plugin {
  const rooms = new Map<string, { levelId: number; peers: Map<string, DevPeer> }>();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const genCode = () =>
    Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');

  const broadcast = (roomCode: string, obj: unknown, excludeId?: string) => {
    const r = rooms.get(roomCode);
    if (!r) return;
    const frame = encodeWsText(JSON.stringify(obj));
    for (const p of r.peers.values()) {
      if (excludeId && p.id === excludeId) continue;
      if (!p.socket.destroyed) p.socket.write(frame);
    }
  };

  return {
    name: 'stillpoint-dev-mp',
    configureServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next) => {
        if (!req.url) return next();
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname === '/api/health') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, service: 'stillpoint-dev', time: Date.now() }));
          return;
        }
        if (url.pathname === '/api/rooms') {
          res.setHeader('Content-Type', 'application/json');
          const list = Array.from(rooms.entries()).map(([code, r]) => ({
            code,
            players: r.peers.size,
            arena: r.levelId,
          }));
          res.end(JSON.stringify({ rooms: list }));
          return;
        }
        if (url.pathname === '/api/matchmake' && req.method === 'POST') {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => {
            let levelId = 1;
            try {
              const j = JSON.parse(body) as { levelId?: number };
              if (j.levelId) levelId = j.levelId;
            } catch {
              // ignore
            }
            let found: string | null = null;
            for (const [code, r] of rooms.entries()) {
              if (r.peers.size > 0 && r.peers.size < 6) {
                found = code;
                levelId = r.levelId;
                break;
              }
            }
            if (!found) found = genCode();
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ roomCode: found, levelId }));
          });
          return;
        }
        next();
      });

      server.httpServer?.on('upgrade', (req, socket) => {
        if (!req.url) return;
        const url = new URL(req.url, 'http://localhost');
        const m = url.pathname.match(/^\/api\/room\/([A-Za-z0-9_-]{1,12})\/ws$/);
        if (!m) return;

        const key = req.headers['sec-websocket-key'];
        if (!key || typeof key !== 'string') return socket.destroy();

        const accept = crypto
          .createHash('sha1')
          .update(key + '258EAFA5-E914-47DA-95CA-C5AB0C85B11')
          .digest('base64');
        socket.write(
          [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${accept}`,
            '\r\n',
          ].join('\r\n')
        );

        const code = m[1].toUpperCase();
        const reqLevel = Number(url.searchParams.get('levelId')) || 1;
        if (!rooms.has(code)) rooms.set(code, { levelId: reqLevel, peers: new Map() });
        const room = rooms.get(code)!;
        const id = crypto.randomUUID().slice(0, 8);
        const peer: DevPeer = {
          id,
          socket,
          room: code,
          data: {
            id,
            name: 'OPERATIVE',
            x: 0,
            y: 0,
            z: 10,
            yaw: 0,
            pitch: 0,
            vx: 0,
            vy: 0,
            vz: 0,
            weapon: 'ak47',
            stride: 0,
            crouch: 0,
            activity: 0,
            alive: true,
            kills: 0,
            deaths: 0,
            chronoUntil: 0,
          },
        };
        room.peers.set(id, peer);

        let rxBuf = Buffer.alloc(0);
        socket.on('data', (chunk: Buffer) => {
          rxBuf = Buffer.concat([rxBuf, chunk]);
          while (rxBuf.length >= 2) {
            const opcode = rxBuf[0] & 0x0f;
            const masked = (rxBuf[1] & 0x80) !== 0;
            let len = rxBuf[1] & 0x7f;
            let offset = 2;
            if (len === 126) {
              if (rxBuf.length < 4) return;
              len = rxBuf.readUInt16BE(2);
              offset = 4;
            } else if (len === 127) {
              if (rxBuf.length < 10) return;
              len = Number(rxBuf.readBigUInt64BE(2));
              offset = 10;
            }
            const maskLen = masked ? 4 : 0;
            if (rxBuf.length < offset + maskLen + len) return;
            const mask = masked ? rxBuf.subarray(offset, offset + 4) : null;
            offset += maskLen;
            const payload = Buffer.from(rxBuf.subarray(offset, offset + len));
            rxBuf = rxBuf.subarray(offset + len);
            if (mask) {
              for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
            }
            if (opcode === 8) {
              socket.end();
              return;
            }
            if (opcode !== 1) continue;
            try {
              const msg = JSON.parse(payload.toString('utf8')) as Record<string, unknown>;
              const now = Date.now();
              if (msg.type === 'join') {
                peer.data.name = String(msg.name || 'OPERATIVE').toUpperCase().slice(0, 16);
                peer.data.weapon = msg.weapon || 'ak47';
                const players = Array.from(room.peers.values()).map((p) => p.data);
                const scores = players.map((p) => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths }));
                socket.write(
                  encodeWsText(
                    JSON.stringify({
                      type: 'welcome',
                      playerId: id,
                      roomCode: code,
                      levelId: room.levelId,
                      players,
                      scores,
                      sharedTimeScale: 0.4,
                    })
                  )
                );
                broadcast(code, { type: 'playerJoined', player: peer.data }, id);
              } else if (msg.type === 'state') {
                Object.assign(peer.data, {
                  x: msg.x,
                  y: msg.y,
                  z: msg.z,
                  yaw: msg.yaw,
                  pitch: msg.pitch,
                  vx: msg.vx,
                  vy: msg.vy,
                  vz: msg.vz,
                  weapon: msg.weapon,
                  stride: msg.stride,
                  crouch: msg.crouch,
                  activity: msg.activity,
                });
                const players = Array.from(room.peers.values()).map((p) => p.data);
                let maxAct = 0;
                let owner: string | null = null;
                for (const p of players) {
                  if (Number(p.chronoUntil) > now) owner = String(p.name);
                  maxAct = Math.max(maxAct, Number(p.activity) || 0);
                }
                const ts = owner ? 0.24 : Math.max(0.28, Math.min(1, 0.28 + maxAct * 0.72));
                broadcast(code, { type: 'snapshot', t: now, ts, chronoOwner: owner, players });
              } else if (msg.type === 'chronoPulse') {
                peer.data.chronoUntil = msg.active ? now + 2800 : 0;
              } else if (msg.type === 'shoot') {
                broadcast(code, { ...msg, type: 'remoteShoot', shooterId: id }, id);
              } else if (msg.type === 'hazard') {
                broadcast(code, { type: 'hazardDetonated', hazardId: msg.hazardId, fromId: id });
              } else if (msg.type === 'respawn') {
                peer.data.alive = true;
                peer.data.weapon = msg.weapon;
                broadcast(code, { type: 'playerRespawn', playerId: id, weapon: msg.weapon });
              } else if (msg.type === 'hit') {
                const target = room.peers.get(String(msg.targetId));
                if (target && target.data.alive) {
                  target.data.alive = false;
                  target.data.deaths = Number(target.data.deaths) + 1;
                  peer.data.kills = Number(peer.data.kills) + 1;
                  const scores = Array.from(room.peers.values()).map((p) => ({
                    id: p.id,
                    name: p.data.name,
                    kills: p.data.kills,
                    deaths: p.data.deaths,
                  }));
                  broadcast(code, {
                    type: 'playerKilled',
                    victimId: target.id,
                    killerId: id,
                    killerName: peer.data.name,
                    victimName: target.data.name,
                    weapon: msg.weapon,
                    ix: msg.ix,
                    iy: msg.iy,
                    iz: msg.iz,
                    scores,
                  });
                }
              }
            } catch {
              // ignore malformed frame
            }
          }
        });

        socket.on('close', () => {
          room.peers.delete(id);
          broadcast(code, { type: 'playerLeft', playerId: id });
          if (room.peers.size === 0) rooms.delete(code);
        });
        socket.on('error', () => {
          room.peers.delete(id);
        });
      });
    },
  };
}

function cfCdnPlugin(): Plugin {
  return {
    name: 'stillpoint-cf-cdn-importmap',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(
          '<head>',
          '<head>\n    <script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js"}}</script>'
        );
      },
    },
  };
}

const isCfCdn = process.env.VITE_CF_CDN === '1';

export default defineConfig({
  plugins: isCfCdn ? [devMultiplayerPlugin(), cfCdnPlugin()] : [devMultiplayerPlugin()],
  build: {
    target: 'es2022',
    ...(isCfCdn
      ? {
          outDir: 'dist-cf',
          emptyOutDir: true,
          rollupOptions: {
            external: ['three'],
            output: {
              manualChunks(id: string) {
                const norm = id.replace(/\\/g, '/');
                if (norm.includes('/src/levels/') || norm.endsWith('/src/config.ts')) return 'c-levels';
                if (norm.includes('/src/audio/')) return 'c-audio';
                if (norm.includes('/src/engine/')) return 'c-engine';
                if (norm.includes('/src/ai/')) return 'c-ai';
                if (norm.includes('/src/gameplay/')) return 'c-gameplay';
                if (norm.includes('/src/rendering/WeaponModels.ts') || norm.includes('/src/rendering/Viewmodel.ts')) return 'c-weapons3d';
                if (norm.includes('/src/rendering/EnemyView.ts') || norm.includes('/src/rendering/ShatterSystem.ts')) return 'c-enemy3d';
                if (
                  norm.includes('/src/rendering/Effects.ts') ||
                  norm.includes('/src/rendering/BulletTrails.ts') ||
                  norm.includes('/src/rendering/DebugOverlay.ts') ||
                  norm.includes('/src/rendering/ReplayView.ts')
                ) return 'c-vfx3d';
                if (norm.includes('/src/rendering/')) return 'c-scene3d';
                if (norm.includes('/src/ui/') || norm.includes('/src/net/')) return 'c-ui';
                return undefined;
              },
            },
          },
        }
      : {}),
  },
  server: {
    port: 5173,
  },
});
