/**
 * Verdant Cuts — Subtle 3D Hero Background Scene
 * Renders floating atmospheric gold/emerald motes and minimal 3D architectural rings
 * with automatic viewport pause and reduced-motion support.
 */
(function () {
  "use strict";

  const canvas = document.getElementById("hero-3d-canvas");
  if (!canvas || typeof THREE === "undefined") return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.innerWidth < 768;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: !isMobile,
      powerPreference: "low-power"
    });
  } catch (err) {
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  // Subtle ambient + warm accent light
  scene.add(new THREE.AmbientLight(0xd9e8df, 0.6));
  const rimLight = new THREE.PointLight(0xcda869, 1.4, 25);
  rimLight.position.set(4, 3, 5);
  scene.add(rimLight);

  // Floating atmospheric particles (spice/ember motes)
  const particleCount = isMobile ? 45 : 110;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const goldColor = new THREE.Color(0xcda869);
  const emeraldColor = new THREE.Color(0x2d7a54);

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 18;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 11;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 7 - 1;

    const c = i % 3 === 0 ? goldColor : emeraldColor;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const particleMat = new THREE.PointsMaterial({
    size: isMobile ? 0.08 : 0.075,
    vertexColors: true,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });

  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // Subtle architectural 3D crest rings in background
  const crestGroup = new THREE.Group();
  crestGroup.position.set(2.4, 0.2, -2.2);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x225c40,
    metalness: 0.65,
    roughness: 0.35,
    transparent: true,
    opacity: 0.26
  });

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.025, 12, 72), ringMat);
  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.05, 0.018, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0xcda869,
      metalness: 0.8,
      roughness: 0.28,
      transparent: true,
      opacity: 0.22
    })
  );
  innerRing.rotation.x = 0.5;
  crestGroup.add(outerRing, innerRing);
  scene.add(crestGroup);

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth || window.innerWidth;
    const height = parent.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.75));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });

  const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  if (!isMobile && !prefersReducedMotion) {
    window.addEventListener(
      "pointermove",
      function (e) {
        mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 0.8;
        mouse.targetY = (e.clientY / window.innerHeight - 0.5) * 0.5;
      },
      { passive: true }
    );
  }

  let isVisible = true;
  let rafId = null;
  const clock = new THREE.Clock();

  if ("IntersectionObserver" in window) {
    const heroSection = document.getElementById("home");
    if (heroSection) {
      const io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            isVisible = entry.isIntersecting;
            if (isVisible && !prefersReducedMotion && !rafId) {
              clock.getDelta();
              tick();
            } else if (!isVisible && rafId) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
          });
        },
        { threshold: 0.05 }
      );
      io.observe(heroSection);
    }
  }

  function renderOnce() {
    renderer.render(scene, camera);
  }

  function tick() {
    if (!isVisible || prefersReducedMotion) {
      rafId = null;
      return;
    }

    const elapsed = clock.getElapsedTime();
    mouse.x += (mouse.targetX - mouse.x) * 0.04;
    mouse.y += (mouse.targetY - mouse.y) * 0.04;

    particles.rotation.y = elapsed * 0.03 + mouse.x * 0.18;
    particles.rotation.x = Math.sin(elapsed * 0.15) * 0.04 - mouse.y * 0.12;

    crestGroup.rotation.y = elapsed * 0.12 + mouse.x * 0.25;
    crestGroup.rotation.x = Math.sin(elapsed * 0.25) * 0.18 - mouse.y * 0.2;
    innerRing.rotation.z = -elapsed * 0.16;

    camera.position.x = mouse.x * 0.45;
    camera.position.y = -mouse.y * 0.35;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  }

  if (prefersReducedMotion) {
    renderOnce();
  } else {
    tick();
  }
})();
