export type MPWeapon =
  | 'pistol'
  | 'revolver'
  | 'shotgun'
  | 'smg'
  | 'dual'
  | 'ak47'
  | 'railgun'
  | 'rpg'
  | 'katana'
  | 'shuriken';

export type MPProjStyle = 'bullet' | 'rocket' | 'rail' | 'revolver' | 'shuriken';

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  weapon: MPWeapon | null;
  stride: number;
  crouch: number;
  activity: number;
  alive: boolean;
  kills: number;
  deaths: number;
}

export interface ScoreRow {
  id: string;
  name: string;
  kills: number;
  deaths: number;
}

export type ClientMsg =
  | { type: 'join'; name: string; weapon: MPWeapon; levelId?: number }
  | {
      type: 'state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      vx: number;
      vy: number;
      vz: number;
      weapon: MPWeapon | null;
      stride: number;
      crouch: number;
      activity: number;
    }
  | {
      type: 'shoot';
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      weapon: MPWeapon;
      projStyle: MPProjStyle;
    }
  | { type: 'hit'; targetId: string; weapon: MPWeapon; ix: number; iy: number; iz: number }
  | { type: 'hazard'; hazardId: string }
  | { type: 'chronoPulse'; active: boolean }
  | { type: 'respawn'; weapon: MPWeapon }
  | { type: 'ping'; t: number };

export type ServerMsg =
  | {
      type: 'welcome';
      playerId: string;
      roomCode: string;
      levelId: number;
      players: RemotePlayerState[];
      scores: ScoreRow[];
      sharedTimeScale: number;
    }
  | {
      type: 'snapshot';
      t: number;
      ts: number;
      chronoOwner: string | null;
      players: RemotePlayerState[];
    }
  | { type: 'playerJoined'; player: RemotePlayerState }
  | { type: 'playerLeft'; playerId: string }
  | {
      type: 'remoteShoot';
      shooterId: string;
      ox: number;
      oy: number;
      oz: number;
      dx: number;
      dy: number;
      dz: number;
      weapon: MPWeapon;
      projStyle: MPProjStyle;
    }
  | {
      type: 'playerKilled';
      victimId: string;
      killerId: string;
      killerName: string;
      victimName: string;
      weapon: MPWeapon;
      ix: number;
      iy: number;
      iz: number;
      scores: ScoreRow[];
    }
  | { type: 'playerRespawn'; playerId: string; weapon: MPWeapon }
  | { type: 'hazardDetonated'; hazardId: string; fromId: string }
  | { type: 'roundWon'; winnerName: string; nextLevelId: number; scores: ScoreRow[] }
  | { type: 'pong'; t: number };
