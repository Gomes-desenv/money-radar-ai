import { BufferAttribute, BufferGeometry, OrthographicCamera, Points, PointsMaterial, Scene, WebGLRenderer } from "three";

export function createStarfield(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: false });
  if (!context) return undefined;

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  host.append(canvas);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 4;
  const positions = new Float32Array(150 * 3);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = ((i * 197 % 463) / 463 - 0.5) * 5;
    positions[i + 1] = ((i * 113 % 389) / 389 - 0.5) * 3.2;
    positions[i + 2] = (i * 79 % 97) / 97;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  const material = new PointsMaterial({ color: "#8cc9ff", opacity: 0.55, transparent: true, size: 2, sizeAttenuation: false });
  const stars = new Points(geometry, material);
  scene.add(stars);

  let visible = false;
  let enabled = false;
  let frame = 0;
  let elapsed = 0;
  let previous = 0;
  let targetX = 0;
  let targetY = 0;

  function draw(now: number): void {
    elapsed += previous ? Math.min((now - previous) / 1000, 0.05) : 0;
    previous = now;
    stars.rotation.z = Math.sin(elapsed * 0.17) * 0.09;
    stars.position.x += (targetX - stars.position.x) * 0.06;
    stars.position.y += (targetY - stars.position.y) * 0.06;
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }

  function sync(): void {
    const lost = renderer.getContext().isContextLost();
    const active = enabled && visible && !document.hidden && !lost;
    canvas.hidden = !enabled || lost;
    if (active && !frame) frame = requestAnimationFrame(draw);
    if (!active && frame) {
      cancelAnimationFrame(frame);
      frame = previous = 0;
    }
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    camera.left = -width / height;
    camera.right = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  });
  resize.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  visibility.observe(host);
  document.addEventListener("visibilitychange", sync);
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    sync();
  });
  canvas.addEventListener("webglcontextrestored", sync);

  return {
    setEnabled(value: boolean) { enabled = value; sync(); },
    aim(x: number, y: number) { targetX = x * 0.24; targetY = y * -0.18; },
    dispose() {
      enabled = false;
      sync();
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener("visibilitychange", sync);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
