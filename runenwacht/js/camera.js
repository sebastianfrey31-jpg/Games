// Runenwacht – Taktik-Kamera: drehen in 45°-Schritten, zoomen, schieben
(function () {
  RW.CameraRig = class {
    constructor(camera, map) {
      this.camera = camera;
      this.map = map;
      this.target = new THREE.Vector3();
      this.goalTarget = new THREE.Vector3();
      this.yaw = Math.PI / 4;
      this.goalYaw = this.yaw;
      this.pitch = 0.95;
      this.dist = 26;
      this.goalDist = this.dist;
    }

    rotate(steps) { this.goalYaw += steps * Math.PI / 4; }

    zoom(delta) { this.goalDist = Math.min(45, Math.max(10, this.goalDist + delta)); }

    // dx = nach rechts, dz = nach vorne (relativ zur Blickrichtung)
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

    clamp() {
      const hs = this.map.halfSize;
      this.goalTarget.x = Math.min(hs.x, Math.max(-hs.x, this.goalTarget.x));
      this.goalTarget.z = Math.min(hs.z, Math.max(-hs.z, this.goalTarget.z));
    }

    update(dt) {
      const k = 1 - Math.exp(-dt * 8);
      this.target.lerp(this.goalTarget, k);
      this.yaw += (this.goalYaw - this.yaw) * k;
      this.dist += (this.goalDist - this.dist) * k;
      const flat = Math.cos(this.pitch) * this.dist;
      this.camera.position.set(
        this.target.x + Math.sin(this.yaw) * flat,
        this.target.y + Math.sin(this.pitch) * this.dist,
        this.target.z + Math.cos(this.yaw) * flat
      );
      this.camera.lookAt(this.target);
    }
  };
})();
