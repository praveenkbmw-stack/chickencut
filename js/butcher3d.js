/**
 * Verdant Cuts — Photorealistic 3D Background Butcher & Chinese Knife Cutting Rig
 *
 * Renders the real AI male butcher in the fixed full-viewport background while
 * scrolling the webpage:
 * - Real-time scroll-driven + rhythmic chopping with the wide-blade Chinese knife (Cai Dao)
 * - Full upper-body, head, shoulder, and left-hand kinematics via subdivided 3D mesh
 *   deformation so the entire butcher moves naturally with every cut
 * - Seamless edge-seeded chroma extraction + spill suppression on the real human arm/knife
 * - Chicken leg impact compression, crimson droplets, dynamic table shadow, and 3D scroll camera
 */
(function () {
  "use strict";

  const bgCanvas = document.getElementById("butcher-bg-canvas");
  const fallbackBg = document.getElementById("butcher-bg-fallback");
  const loaderEl = document.getElementById("butcher-loader");
  const hudBadge = document.getElementById("hud-playback-badge");
  const hudLabel = document.getElementById("hud-playback-label");
  const motionToggleBtn = document.getElementById("butcher-motion-toggle");
  const statusText = document.getElementById("butcher-status-text");
  const camPills = document.querySelectorAll(".cam-pill");

  if (!bgCanvas) return;

  const isSmallScreen = window.innerWidth < 768;
  const isLowEndDevice =
    isSmallScreen ||
    (typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 4);

  function activateFallback(reason) {
    if (loaderEl) loaderEl.classList.add("hidden");
    bgCanvas.hidden = true;
    if (fallbackBg) fallbackBg.hidden = false;
    if (hudLabel) hudLabel.textContent = reason || "படக் காட்சி";
    if (hudBadge) hudBadge.classList.add("paused");
    if (statusText) statusText.textContent = "படக் காட்சி";
  }

  if (typeof THREE === "undefined") {
    activateFallback("3D LIBRARY UNAVAILABLE");
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: bgCanvas,
      antialias: !isLowEndDevice,
      alpha: false,
      powerPreference: isLowEndDevice ? "low-power" : "high-performance"
    });
  } catch (err) {
    activateFallback("WEBGL UNAVAILABLE");
    return;
  }

  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070c09);

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    40
  );
  camera.position.set(0, 0, 12.2);

  // =========================================================================
  // Image Preprocessing (Heal tucked forearm + Clean Chroma-Blue Extraction)
  // =========================================================================
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = reject;
      img.src = src;
    });
  }

  function buildPreparedBaseTexture(img) {
    const w = img.naturalWidth || 1376;
    const h = img.naturalHeight || 768;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    // Clone dark back-counter & shadow over the small tucked forearm patch on viewer's left
    const patchCanvas = document.createElement("canvas");
    patchCanvas.width = Math.round(w * 0.095);
    patchCanvas.height = Math.round(h * 0.115);
    const pCtx = patchCanvas.getContext("2d");

    pCtx.drawImage(
      img,
      w * 0.215, h * 0.535, w * 0.095, h * 0.115,
      0, 0, patchCanvas.width, patchCanvas.height
    );
    pCtx.fillStyle = "rgba(8, 12, 10, 0.36)";
    pCtx.fillRect(0, 0, patchCanvas.width, patchCanvas.height);

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w * 0.362, h * 0.588, w * 0.044, h * 0.052, -0.2, 0, Math.PI * 2);
    ctx.clip();
    ctx.filter = "blur(2px)";
    ctx.drawImage(patchCanvas, w * 0.314, h * 0.532);
    ctx.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  function buildChromaKeyedArmTexture(img) {
    const w = img.naturalWidth || 1376;
    const h = img.naturalHeight || 768;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const total = w * h;
    const isBg = new Uint8Array(total);
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    function isChromaBlue(idx) {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      return b > 105 && b - Math.max(r, g) > 36;
    }

    function enqueue(idx) {
      if (visited[idx]) return;
      visited[idx] = 1;
      if (isChromaBlue(idx)) {
        isBg[idx] = 1;
        queue[tail++] = idx;
      }
    }

    for (let x = 0; x < w; x++) {
      enqueue(x);
      enqueue((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w);
      enqueue(y * w + (w - 1));
    }

    while (head < tail) {
      const curr = queue[head++];
      const cx = curr % w;
      const cy = (curr - cx) / w;
      if (cx > 0) enqueue(curr - 1);
      if (cx < w - 1) enqueue(curr + 1);
      if (cy > 0) enqueue(curr - w);
      if (cy < h - 1) enqueue(curr + w);
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const p = idx * 4;

        if (isBg[idx]) {
          data[p + 3] = 0;
          continue;
        }

        let bgNeighbors = 0;
        let samples = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            samples++;
            if (isBg[ny * w + nx]) bgNeighbors++;
          }
        }

        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];

        if (bgNeighbors > 0 || b > Math.max(r, g) + 12) {
          const maxRG = Math.max(r, g);
          if (b > maxRG) {
            data[p + 2] = Math.round(maxRG + (b - maxRG) * 0.14);
          }
          const edgeRatio = bgNeighbors / Math.max(samples, 1);
          if (edgeRatio > 0.16) {
            data[p + 3] = Math.round(255 * Math.max(0, 1 - edgeRatio * 1.45));
          }
        }

        // Feather the left sleeve cuff merge edge smoothly
        const u = x / w;
        if (u < 0.15) {
          const fade = Math.max(0, Math.min(1, (u - 0.085) / 0.065));
          data[p + 3] = Math.round(data[p + 3] * fade);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  // =========================================================================
  // 3D Scene Setup
  // =========================================================================
  const WORLD_W = 16;
  const WORLD_H = 9;

  // Higher-density grid for smooth full-body torso/head/left-hand articulation
  const segX = isLowEndDevice ? 32 : 56;
  const segY = isLowEndDevice ? 20 : 34;
  const baseGeo = new THREE.PlaneGeometry(WORLD_W, WORLD_H, segX, segY);
  const basePosAttr = baseGeo.attributes.position;
  const baseOriginalPositions = new Float32Array(basePosAttr.array.length);
  baseOriginalPositions.set(basePosAttr.array);

  const baseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  scene.add(baseMesh);

  // Articulated Right Arm + Chinese Knife (Cai Dao) anchored at moving right shoulder
  const baseShoulderX = (0.352 - 0.5) * WORLD_W;
  const baseShoulderY = (0.5 - 0.492) * WORLD_H;

  const armPivot = new THREE.Group();
  armPivot.position.set(baseShoulderX, baseShoulderY, 0.56);
  scene.add(armPivot);

  const ARM_W = 5.45;
  const ARM_H = ARM_W * (9 / 16);
  const armGeo = new THREE.PlaneGeometry(ARM_W, ARM_H);
  const armMat = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    alphaTest: 0.02
  });
  const armMesh = new THREE.Mesh(armGeo, armMat);
  armMesh.position.set(-(0.155 - 0.5) * ARM_W, (0.405 - 0.5) * ARM_H, 0);
  armPivot.add(armMesh);

  // Soft dynamic shadow beneath the chopping arm & Chinese knife
  function createSoftShadowTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(128, 64, 12, 128, 64, 118);
    g.addColorStop(0, "rgba(4, 7, 5, 0.65)");
    g.addColorStop(0.6, "rgba(4, 7, 5, 0.25)");
    g.addColorStop(1, "rgba(4, 7, 5, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
    return new THREE.CanvasTexture(c);
  }

  const knifeShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.85),
    new THREE.MeshBasicMaterial({
      map: createSoftShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.7
    })
  );
  knifeShadow.position.set(-0.4, -2.85, 0.12);
  knifeShadow.rotation.z = -0.15;
  scene.add(knifeShadow);

  // Subtle crimson droplets on Chinese knife strike impact
  const impactDrops = [];
  if (!isLowEndDevice) {
    const dropGeo = new THREE.SphereGeometry(0.015, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0x7a1218,
      transparent: true,
      opacity: 0.65
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      scene.add(m);
      impactDrops.push({ mesh: m, vx: 0, vy: 0, life: 0 });
    }
  }

  function triggerImpactDrops() {
    if (!impactDrops.length) return;
    const hitX = (0.478 - 0.5) * WORLD_W;
    const hitY = (0.5 - 0.82) * WORLD_H;
    impactDrops.forEach(function (d, idx) {
      d.mesh.visible = true;
      d.mesh.position.set(hitX, hitY, 0.48);
      const spread = (idx / impactDrops.length - 0.5) * 1.9;
      d.vx = spread + (Math.random() - 0.5) * 0.6;
      d.vy = 0.85 + Math.random() * 0.9;
      d.life = 1.0;
    });
  }

  // Atmospheric spotlight dust motes
  const moteCount = isLowEndDevice ? 24 : 60;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 12;
    motePos[i * 3 + 1] = (Math.random() - 0.5) * 7;
    motePos[i * 3 + 2] = 0.4 + Math.random() * 1.5;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      color: 0xf4d8a8,
      size: 0.05,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  scene.add(motes);

  // =========================================================================
  // Camera Presets & Scroll-Driven State
  // =========================================================================
  const cameraPresets = {
    front: { x: -0.25, y: 0.14, z: 12.6 },
    closeup: { x: -0.22, y: -1.65, z: 7.4 },
    wide: { x: 0.0, y: 0.1, z: 13.3 }
  };

  let activePreset = "front";
  const camCurrent = { x: -0.25, y: 0.14, z: 12.6 };

  function resize() {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    const aspect = w / h;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowEndDevice ? 1.3 : 1.85));
    renderer.setSize(w, h, false);

    camera.fov = aspect < 0.85 ? 46 : 36;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  camPills.forEach(function (pill) {
    pill.addEventListener("click", function () {
      const key = pill.getAttribute("data-camera");
      if (!cameraPresets[key]) return;
      activePreset = key;
      camPills.forEach(function (b) {
        b.classList.toggle("active", b === pill);
      });
    });
  });

  const animState = {
    ready: false,
    userEnabled: true,
    phase: 0.15,
    scrollPhase: 0,
    scrollBlend: 0,
    lastScrollY: window.scrollY,
    impactFired: false,
    inCraftWindow: false
  };

  function updateHUD() {
    if (hudBadge) hudBadge.classList.toggle("paused", !animState.userEnabled);
    if (hudLabel) {
      hudLabel.textContent = animState.userEnabled
        ? "ஸ்க்ரோல் நேரடி வெட்டு"
        : "இயக்கம் நிறுத்தப்பட்டது";
    }
    if (motionToggleBtn) {
      motionToggleBtn.setAttribute("aria-pressed", String(animState.userEnabled));
    }
    if (statusText) {
      statusText.textContent = animState.userEnabled ? "வெட்டு இயங்குகிறது" : "நிறுத்தப்பட்டது";
    }
  }

  if (motionToggleBtn) {
    motionToggleBtn.addEventListener("click", function () {
      animState.userEnabled = !animState.userEnabled;
      updateHUD();
      if (animState.userEnabled && animState.ready && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    });
  }

  // Directly couple page scroll to the butcher's cutting stroke!
  window.addEventListener(
    "scroll",
    function () {
      if (!animState.userEnabled) return;
      const currentY = window.scrollY;
      const delta = currentY - animState.lastScrollY;
      animState.lastScrollY = currentY;
      // Every 240px scrolled completes a full chop cycle cleanly
      animState.scrollPhase = (animState.scrollPhase + Math.abs(delta) / 240) % 1;
      animState.scrollBlend = Math.min(1, animState.scrollBlend + Math.abs(delta) * 0.025);
      // Advance main phase noticeably on every scroll tick
      animState.phase = (animState.phase + Math.abs(delta) / 260) % 1;
    },
    { passive: true }
  );

  const pointer = { x: 0, y: 0 };
  if (!isSmallScreen) {
    window.addEventListener(
      "pointermove",
      function (e) {
        pointer.x = (e.clientX / window.innerWidth - 0.5) * 0.5;
        pointer.y = (e.clientY / window.innerHeight - 0.5) * 0.28;
      },
      { passive: true }
    );
  }

  const craftSection = document.getElementById("butcher-craft");
  if ("IntersectionObserver" in window && craftSection) {
    new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          animState.inCraftWindow = entry.isIntersecting;
        });
      },
      { threshold: 0.15 }
    ).observe(craftSection);
  }

  let isTabVisible = !document.hidden;
  document.addEventListener("visibilitychange", function () {
    isTabVisible = !document.hidden;
    if (isTabVisible && animState.ready && animState.userEnabled && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(renderFrame);
    }
  });

  // =========================================================================
  // Full-Body Kinematics + Chinese Knife Chopping + Chicken Leg Recoil
  // =========================================================================
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeInQuad(t) {
    return t * t;
  }

  function updateScene(dt, elapsed) {
    if (!animState.ready) return;

    if (animState.userEnabled) {
      // Smooth continuous rhythmic cutting (faster when actively viewing butcher or scrolling)
      const idleCadence = animState.inCraftWindow ? 0.82 : 0.55;
      const prevPhase = animState.phase;
      animState.phase = (animState.phase + dt * idleCadence) % 1;
      if (animState.phase < prevPhase) {
        animState.impactFired = false;
      }
      animState.scrollBlend *= Math.pow(0.18, dt);
    }

    const p = animState.phase;
    let raise = 0; // 0 = impact at chicken leg, 1 = raised high
    let impactSquash = 0;

    if (p < 0.42) {
      raise = easeInOutCubic(p / 0.42);
    } else if (p < 0.58) {
      raise = 1 - easeInQuad((p - 0.42) / 0.16);
    } else if (p < 0.70) {
      const t = (p - 0.58) / 0.12;
      raise = Math.sin(t * Math.PI) * 0.08;
      impactSquash = Math.sin(t * Math.PI);
      if (!animState.impactFired) {
        animState.impactFired = true;
        triggerImpactDrops();
      }
    } else {
      raise = easeInOutCubic((p - 0.70) / 0.30) * 0.16;
    }

    // Noticeable upper-body & head motion synchronized with chop (0 = forward lean, 1 = upright wind-up)
    const bodyDrive = 1 - raise; // 0 when raised, 1 on strike
    const breath = Math.sin(elapsed * 2.3) * 0.035;
    const torsoDipY = (raise - 0.5) * 0.24 + breath; // lifts up +0.12 on wind-up, drives -0.12 down on chop
    const torsoSwayX = (bodyDrive - 0.5) * 0.16; // shifts weight slightly right/forward toward the block

    // Update butcher mesh vertices so his head, chest, shoulders, left hand, and chicken leg visibly move!
    const count = basePosAttr.count;
    for (let i = 0; i < count; i++) {
      const ox = baseOriginalPositions[i * 3];
      const oy = baseOriginalPositions[i * 3 + 1];
      const oz = baseOriginalPositions[i * 3 + 2];

      const u = ox / WORLD_W + 0.5;
      const vTop = 0.5 - oy / WORLD_H;

      let dx = 0;
      let dy = 0;
      let dz = 0;

      // 1. Butcher Torso, Shoulders & Head (vTop: 0.0..0.72, u: 0.27..0.72)
      const dxBody = (u - 0.49) / 0.24;
      const dyBody = (vTop - 0.36) / 0.38;
      const bodyMask = Math.max(0, 1 - (dxBody * dxBody + dyBody * dyBody));
      if (bodyMask > 0) {
        // Upper body & head leverage factor increases higher up from waist
        const heightLeverage = Math.max(0, (0.74 - vTop) / 0.74);
        dx += bodyMask * torsoSwayX * (0.45 + heightLeverage * 0.9);
        dy += bodyMask * torsoDipY * (0.5 + heightLeverage * 0.8);
        dz += bodyMask * (bodyDrive * 0.28 + breath * 0.5);
      }

      // 2. Left Stabilizing Forearm & Hand pressing the chicken leg (u: 0.50..0.72, vTop: 0.52..0.88)
      const dxLeftArm = (u - 0.60) / 0.12;
      const dyLeftArm = (vTop - 0.72) / 0.18;
      const leftArmMask = Math.max(0, 1 - (dxLeftArm * dxLeftArm + dyLeftArm * dyLeftArm));
      if (leftArmMask > 0) {
        dy -= leftArmMask * bodyDrive * 0.085;
        dx += leftArmMask * bodyDrive * 0.045;
      }

      // 3. Chicken Leg compression & jiggle under Chinese knife impact (u: 0.48, vTop: 0.82)
      const dxLeg = (u - 0.475) / 0.095;
      const dyLeg = (vTop - 0.82) / 0.085;
      const legMask = Math.max(0, 1 - (dxLeg * dxLeg + dyLeg * dyLeg));
      if (legMask > 0 && impactSquash > 0) {
        dy -= legMask * impactSquash * 0.11;
        dx += legMask * (u < 0.475 ? -1 : 1) * impactSquash * 0.06;
        dz += legMask * impactSquash * 0.12;
      }

      basePosAttr.array[i * 3] = ox + dx;
      basePosAttr.array[i * 3 + 1] = oy + dy;
      basePosAttr.array[i * 3 + 2] = oz + dz;
    }
    basePosAttr.needsUpdate = true;

    // Anchor right arm shoulder pivot in front of torso mesh (prevents blade clipping baseMesh)
    armPivot.position.set(
      baseShoulderX + torsoSwayX * 0.65,
      baseShoulderY + torsoDipY * 0.72,
      0.56 + bodyDrive * 0.14
    );

    // Bold sweeping chop with Chinese knife (+0.14 rad raised -> -0.96 rad cutting directly into chicken leg)
    armPivot.rotation.z = THREE.MathUtils.lerp(-0.96, 0.14, raise);
    armPivot.rotation.y = THREE.MathUtils.lerp(0.0, -0.08, raise);
    armPivot.rotation.x = THREE.MathUtils.lerp(0.02, -0.06, raise);

    // Dynamic shadow on table following knife height
    knifeShadow.position.x = THREE.MathUtils.lerp(-0.45, 0.45, raise);
    knifeShadow.position.y = THREE.MathUtils.lerp(-2.86, -2.25, raise);
    knifeShadow.material.opacity = THREE.MathUtils.lerp(0.72, 0.2, raise);

    // Impact droplets
    if (impactDrops.length) {
      impactDrops.forEach(function (d) {
        if (!d.mesh.visible) return;
        d.life -= dt * 2.5;
        if (d.life <= 0) {
          d.mesh.visible = false;
          return;
        }
        d.vy -= 7.2 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
      });
    }

    motes.rotation.z = elapsed * 0.018;

    // Noticeable 3D camera push-in & pan synced with page scroll
    const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
    const scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    const preset = cameraPresets[activePreset] || cameraPresets.front;
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const tanHalfFov = Math.tan(fovRad * 0.5);

    const maxSafeZ = Math.min(WORLD_H, WORLD_W / Math.max(aspect, 0.35)) / (2 * tanHalfFov);
    // Smoothly zoom slightly closer over the cutting block as user scrolls through middle of page
    const scrollZoom = Math.sin(scrollProgress * Math.PI) * -1.4;
    const targetZ = Math.min(maxSafeZ * 0.96, Math.max(6.8, preset.z + scrollZoom));

    const halfVisH = targetZ * tanHalfFov;
    const halfVisW = halfVisH * aspect;
    const maxCamX = Math.max(0, WORLD_W * 0.5 - halfVisW - 0.06);
    const maxCamY = Math.max(0, WORLD_H * 0.5 - halfVisH - 0.06);

    // On desktop inside the #butcher-craft window, nudge camera left so butcher centers in the open right window
    const desktopWindowBias = aspect >= 1.1 && animState.inCraftWindow ? -1.1 : 0;
    const mobileCenterBias = aspect < 0.85 ? -0.18 : 0;
    const rawX = preset.x + desktopWindowBias + mobileCenterBias + pointer.x + Math.sin(scrollProgress * Math.PI * 2) * 0.35;
    const rawY = preset.y - pointer.y - scrollProgress * 0.55;

    const targetX = THREE.MathUtils.clamp(rawX, -maxCamX, maxCamX);
    const targetY = THREE.MathUtils.clamp(rawY, -maxCamY, maxCamY);

    camCurrent.x += (targetX - camCurrent.x) * 0.08;
    camCurrent.y += (targetY - camCurrent.y) * 0.08;
    camCurrent.z += (targetZ - camCurrent.z) * 0.08;

    camera.position.set(camCurrent.x, camCurrent.y, camCurrent.z);
    camera.lookAt(camCurrent.x, camCurrent.y, 0);
  }

  let rafId = null;
  let lastTime = performance.now();
  let elapsed = 0;

  function renderFrame(now) {
    if (!isTabVisible || !animState.userEnabled) {
      rafId = null;
      return;
    }
    const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
    lastTime = now;
    elapsed += dt;

    updateScene(dt, elapsed);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderFrame);
  }

  Promise.all([
    loadImage("assets/images/butcher-bg-scene.jpg"),
    loadImage("assets/images/butcher-arm-knife.jpg")
  ])
    .then(function (imgs) {
      baseMat.map = buildPreparedBaseTexture(imgs[0]);
      baseMat.needsUpdate = true;

      armMat.map = buildChromaKeyedArmTexture(imgs[1]);
      armMat.needsUpdate = true;

      animState.ready = true;
      updateHUD();
      updateScene(0.016, 0);
      renderer.render(scene, camera);

      if (loaderEl) loaderEl.classList.add("hidden");

      if (animState.userEnabled) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    })
    .catch(function () {
      activateFallback("SCENE LOAD FALLBACK");
    });
})();
