'use strict';

(() => {
  const canvas = document.querySelector('.page-constellation');
  const context = canvas?.getContext('2d');
  if (!context) return;

  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const toggle = document.querySelector('[data-background-motion]');
  const arabic = document.documentElement.lang === 'ar';
  const preferenceKey = 'portfolio-background-paused';
  const gold = '#cba35d';
  let paused = false;
  let width = 0;
  let height = 0;
  let time = 0;
  let frame = 0;
  let lastFrame = 0;
  let nodes = [];
  let edges = [];

  try { paused = localStorage.getItem(preferenceKey) === '1'; } catch { /* Storage is optional. */ }

  function buildMesh() {
    const columns = Math.max(5, Math.min(12, Math.round(width / 125) + 1));
    const rows = Math.max(5, Math.min(11, Math.round(height / 95) + 1));
    const cellWidth = width / (columns - 1);
    const cellHeight = height / (rows - 1);
    // Keep the mesh layout consistent as visitors move between pages.
    let seed = 4729;
    const random = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    nodes = [];
    edges = [[], [], []];

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = nodes.length;
        nodes.push({
          baseX: (column + (random() - .5) * .78) * cellWidth,
          baseY: (row + (random() - .5) * .8) * cellHeight,
          radius: 1.15 + random() ** 2 * 3.25,
          phase: random() * Math.PI * 2,
          speed: .27 + random() * .22,
          drift: Math.min(cellWidth, cellHeight) * (.11 + random() * .12),
          opacity: .33 + random() * .38,
        });
        const connect = neighbor => edges[Math.floor(random() * edges.length)].push([index, neighbor]);
        if (column > 0) connect(index - 1);
        if (row === 0) continue;
        connect(index - columns);
        if ((row + column) % 2 === 0 && column > 0) connect(index - columns - 1);
        if ((row + column) % 2 === 0 && column + 1 < columns) connect(index - columns + 1);
      }
    }
  }

  function paint() {
    context.clearRect(0, 0, width, height);
    for (const node of nodes) {
      const phase = node.phase + time * node.speed;
      node.x = node.baseX + Math.cos(phase) * node.drift;
      node.y = node.baseY + Math.sin(phase * .83) * node.drift;
    }

    context.strokeStyle = gold;
    context.lineWidth = .8;
    edges.forEach((connections, index) => {
      context.globalAlpha = .15 + index * .095;
      context.beginPath();
      for (const [first, second] of connections) {
        context.moveTo(nodes[first].x, nodes[first].y);
        context.lineTo(nodes[second].x, nodes[second].y);
      }
      context.stroke();
    });

    context.fillStyle = gold;
    for (const node of nodes) {
      context.globalAlpha = node.opacity + Math.sin(time * .7 + node.phase) * .07;
      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function animate(now) {
    if (!lastFrame) lastFrame = now;
    if (now - lastFrame >= (width < 700 ? 42 : 32)) {
      time += Math.min(now - lastFrame, 75) / 1000;
      lastFrame = now;
      paint();
    }
    frame = requestAnimationFrame(animate);
  }

  function syncMotion() {
    if (toggle) {
      toggle.hidden = !motion.matches;
      toggle.textContent = paused
        ? (arabic ? 'استئناف حركة الخلفية' : 'Resume background motion')
        : (arabic ? 'إيقاف حركة الخلفية' : 'Pause background motion');
    }
    if (motion.matches && !paused && !document.hidden && width && height) {
      if (!frame) frame = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
    }
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (width && height) {
      const ratio = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.25 : 1.6, Math.sqrt(2100000 / (width * height)));
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      buildMesh();
      paint();
    }
    syncMotion();
  }

  toggle?.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem(preferenceKey, paused ? '1' : '0'); } catch { /* Storage is optional. */ }
    syncMotion();
  });
  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  if ('ResizeObserver' in window) {
    new ResizeObserver(resize).observe(canvas);
  } else {
    window.addEventListener('resize', resize, { passive: true });
  }
  resize();
})();
