// Runenwacht – Taktik-Kamera: drehen in 45°-Schritten, zoomen, schieben, wackeln
(function () {
  RW.CameraRig = class {
    constructor(camera, map) {
      this.camera = camera;
      this.map = map;
      this.target = new THREE.Vector3();
      this.goalTarget = new THREE.Vector3();
      this.yaw = Math.PI / 4;
      this.goalYaw = this.yaw;
      this.pitch = 1.0;
      this.dist = 28;
      this.goalDist = this.dist;
      this.shakeAmt = 0;
      this.orbit = 0; // automatische Drehung (Menü)
    }

    rotate(steps) { this.goalYaw += steps * Math.PI / 4; }

    zoom(delta) { this.goalDist = Math.min(46, Math.max(11, this.goalDist + delta)); }

    pan(dx, dz) {
      const s = Math.sin(this.yaw);
      const c = Math.cos(this.yaw);
      this.goalTarget.x += c * dx - s * dz;
      this.goalTarget.z += -s * dx - c * dz;
      this.clamp();
    }

    focus(v, instant) {
      this.goalTarget.set(v.x, 0, v.z);
      this.clamp();
      if (instant) this.target.copy(this.goalTarget);
    }

    shake(amount) { this.shakeAmt = Math.max(this.shakeAmt, amount); }

    clamp() {
      const hs = this.map.halfSize;
      this.goalTarget.x = Math.min(hs.x, Math.max(-hs.x, this.goalTarget.x));
      this.goalTarget.z = Math.min(hs.z, Math.max(-hs.z, this.goalTarget.z));
    }

    update(dt) {
      if (this.orbit) this.goalYaw += this.orbit * dt;
      const k = 1 - Math.exp(-dt * 7);
      this.target.lerp(this.goalTarget, k);
      this.yaw += (this.goalYaw - this.yaw) * k;
      this.dist += (this.goalDist - this.dist) * k;
      const pitch = this.pitch + (this.dist - 28) * 0.006;
      const flat = Math.cos(pitch) * this.dist;
      this.camera.position.set(
        this.target.x + Math.sin(this.yaw) * flat,
        this.target.y + Math.sin(pitch) * this.dist,
        this.target.z + Math.cos(this.yaw) * flat
      );
      this.camera.lookAt(this.target);
      if (this.shakeAmt > 0.001) {
        const s = this.shakeAmt;
        this.camera.position.x += (Math.random() - 0.5) * s;
        this.camera.position.y += (Math.random() - 0.5) * s;
        this.camera.position.z += (Math.random() - 0.5) * s;
        this.shakeAmt *= Math.exp(-dt * 9);
      }
    }
  };
})();
