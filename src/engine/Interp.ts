import { Quaternion, Vector3 } from 'three';

export class InterpTransform {
  readonly prevPos = new Vector3();
  readonly currPos = new Vector3();
  readonly prevQuat = new Quaternion();
  readonly currQuat = new Quaternion();

  snapshot(): void {
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
  }

  teleport(pos: Vector3, quat?: Quaternion): void {
    this.prevPos.copy(pos);
    this.currPos.copy(pos);
    if (quat) {
      this.prevQuat.copy(quat);
      this.currQuat.copy(quat);
    }
  }

  teleportXYZ(x: number, y: number, z: number): void {
    this.prevPos.set(x, y, z);
    this.currPos.set(x, y, z);
  }

  sample(alpha: number, outPos: Vector3, outQuat?: Quaternion): void {
    outPos.lerpVectors(this.prevPos, this.currPos, alpha);
    if (outQuat) {
      outQuat.slerpQuaternions(this.prevQuat, this.currQuat, alpha);
    }
  }
}
