// Runenwacht – Welt einer Mission: Himmel, Licht, Karte, Partikel
(function () {
  const SKY_VERT = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const SKY_FRAG = `
    uniform vec3 top;
    uniform vec3 bottom;
    uniform vec3 sunDir;
    uniform vec3 sunCol;
    varying vec3 vDir;
    void main() {
      float h = vDir.y;
      vec3 c = mix(bottom, top, smoothstep(-0.02, 0.55, h));
      float s = max(0.0, dot(normalize(vDir), normalize(sunDir)));
      c += sunCol * pow(s, 24.0) * 0.6 + sunCol * pow(s, 4.0) * 0.12;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`;

  RW.World = class {
    constructor(mission, settings) {
      const th = mission.theme;
      this.mission = mission;
      this.settings = settings;
      const scene = (this.scene = new THREE.Scene());
      scene.fog = new THREE.Fog(th.fog[0], th.fog[1], th.fog[2]);
      scene.background = new THREE.Color(th.fog[0]);

      const sunPos = new THREE.Vector3(...th.sun[2]);
      const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
        vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: {
          top: { value: new THREE.Color(th.sky[0]) }, bottom: { value: new THREE.Color(th.sky[1]) },
          sunDir: { value: sunPos.clone().normalize() }, sunCol: { value: new THREE.Color(th.sun[0]) },
        },
      }));
      sky.renderOrder = -10;
      scene.add(sky);

      scene.add(new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
      const sun = new THREE.DirectionalLight(th.sun[0], th.sun[1]);
      sun.position.copy(sunPos);
      scene.add(sun);
      scene.add(sun.target);
      this.sun = sun;

      this.fx = new RW.FX(scene);
      this.fx.quality = settings.quality === 'low' ? 0.4 : settings.quality === 'medium' ? 0.7 : 1;
      this.map = new RW.Map(scene, mission, this.fx, settings.quality);

      const hs = this.map.halfSize;
      const ext = Math.max(hs.x, hs.z) + 6;
      sun.castShadow = settings.quality !== 'low';
      const sz = settings.quality === 'high' ? 4096 : 2048;
      sun.shadow.mapSize.set(sz, sz);
      Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 120 });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.03;
      sun.position.copy(sunPos.clone().normalize().multiplyScalar(50));

      const bounds = { x0: -hs.x, x1: hs.x, z0: -hs.z, z1: hs.z };
      if (th.ambient) this.fx.addAmbient(th.ambient, bounds);
      if (th.mist) this.fx.addAmbient('mist', bounds);

      // Ein festes Licht für Geschosse (vermeidet Shader-Neuaufbau durch neue Lichter)
      this.projLight = new THREE.PointLight(0xffffff, 0, 8, 1.6);
      scene.add(this.projLight);
      this.flashLight = new THREE.PointLight(0xff8030, 0, 18, 1.4);
      scene.add(this.flashLight);

      this.hemi = scene.children.find((c) => c.isHemisphereLight);
      this.baseSun = th.sun[1];
      this.baseHemi = th.hemi[2];
      this.storm = !!th.storm;
      this.boltT = 4 + Math.random() * 4;
      this.bolt = 0;
    }

    flash(pos, color, intensity) {
      this.flashLight.position.copy(pos).setY(2);
      this.flashLight.color.setHex(color);
      this.flashLight.intensity = intensity;
    }

    update(dt, time, camera) {
      this.map.update(dt, time);
      this.fx.update(dt, time);
      if (this.flashLight.intensity > 0) this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 60);
      if (this.storm) {
        this.boltT -= dt;
        if (this.boltT <= 0) {
          this.boltT = 7 + Math.random() * 9;
          this.bolt = 1;
          setTimeout(() => RW.Audio.play('thunder'), 300 + Math.random() * 600);
        }
        if (this.bolt > 0) {
          this.bolt = Math.max(0, this.bolt - dt * 2.5);
          const f = this.bolt > 0.5 ? (Math.random() < 0.5 ? 1 : 0.3) : this.bolt;
          this.sun.intensity = this.baseSun * (1 + f * 3);
          this.hemi.intensity = this.baseHemi * (1 + f * 2);
        }
      }
    }
  };
})();
