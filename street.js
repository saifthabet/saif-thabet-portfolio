(() => {
  const track = document.getElementById('sanaa-street');
  if (!track) return;

  const view = track.querySelector('.street-walk__frame');
  const canvas = track.querySelector('.street-walk__canvas');
  const intro = track.querySelector('.street-walk__intro');
  const context = canvas.getContext('2d');
  if (!context) return;
  const html = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const ending = canvas.dataset.streetEnding;
  const signatureRooftop = ending === 'rooftop-signature';
  const rooftopEnding = ending === 'rooftop' || signatureRooftop;
  const caption = canvas.dataset.streetCaption;
  const monogram = caption ? document.querySelector('.street-home img') : null;

  const signs = new Map([
    [29, canvas.dataset.streetLayers],
    [65, canvas.dataset.streetNawan],
    [95, canvas.dataset.streetThabet]
  ]);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const endOfStreet = signatureRooftop ? 178 : 132;
  const rooftopStart = signatureRooftop ? 146 : 105;
  const stopPositions = [0, ...signs.keys(), ...(signatureRooftop ? [132] : []), endOfStreet];
  const courtyardWall = 51;
  const nightStone = ['#332e31', '#3b3436', '#433a3a', '#393235'];
  const morningStone = ['#6a6563', '#807571', '#a69788', '#8e8178'];
  let stone, stoneShadow, stoneBase, stoneHighlight, stoneTrim;
  const courtyardWindows = [
    { x: -2.65, lightsAt: 108, glow: '#e887a4', glass: '#f7b4c5' },
    { x: 0, lightsAt: 116, glow: '#88b88d', glass: '#c0e3af' },
    { x: 2.65, lightsAt: 124, glow: '#8db8df', glass: '#b6ddff' },
  ];
  const buildings = [
    { side: -1, z: 1, depth: 8, height: 10 },
    { side: 1, z: 0, depth: 9, height: 12 },
    { side: -1, z: 10, depth: 10, height: 10, stop: 29, accent: '#a54b5b', sign: '#602e40' },
    { side: 1, z: 11, depth: 7, height: 12 },
    { side: -1, z: 21, depth: 11, height: 13 },
    { side: 1, z: 22, depth: 10, height: 10, stop: 65, accent: '#4e6857', sign: '#273d32' },
    { side: -1, z: 33, depth: 10, height: 10, stop: 95, accent: '#577590', sign: '#2c425d', printDisplay: true },
    { side: 1, z: 33, depth: 9, height: 13 }
  ].sort((a, b) => b.z - a.z);

  let target = 0;
  let current = 0;
  let animationFrame = 0;
  let scrollFrame = 0;
  let width = 0;
  let height = 0;
  let camera = -7;
  let eyeX = 0;
  let eyeHeight = 2.55;
  let focus = 0;
  let center = 0;
  let horizon = 0;
  let palette;

  function updatePalette() {
    const styles = getComputedStyle(html);
    const readColor = name => styles.getPropertyValue(name).trim();
    const dark = html.dataset.theme !== 'light';
    stone = dark ? nightStone : morningStone;
    [stoneShadow, stoneBase, stoneHighlight] = stone;
    stoneTrim = dark ? '#746059' : '#bfa990';
    palette = {
      dark,
      sky: readColor('--street-sky'),
      skyMid: readColor('--street-sky-mid'),
      horizon: readColor('--street-horizon'),
      hills: readColor('--street-hills'),
      road: readColor('--street-road'),
      roadShade: readColor('--street-road-shade'),
      vignette: readColor('--street-vignette'),
      font: styles.getPropertyValue('--font-display').trim(),
      mortar: dark ? '#2c272b' : '#625752',
      glass: dark ? '#262227' : '#596b74',
    };
    themeColor.content = readColor('--bg');
    draw();
  }

  function project([x, y, z]) {
    const scale = focus / Math.max(0.5, z - camera);
    return [center + (x - eyeX) * scale, horizon + (eyeHeight - y) * scale];
  }

  function tracePolygon(points) {
    for (const [index, [x, y]] of points.entries()) {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
  }

  function polygon(points, color, stroke) {
    context.beginPath();
    tracePolygon(points);
    context.fillStyle = color;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.stroke();
    }
  }

  function face(points, color, stroke) {
    const vertices = points.map(project);
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const [x, y] of vertices) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    if (right < 0 || left > width || bottom < 0 || top > height) return;
    polygon(vertices, color, stroke);
  }

  function sideFace(x, z1, z2, y1, y2, color, stroke) {
    const start = Math.max(z1, camera + 0.5);
    if (z2 <= start) return;
    face([[x,y1,start],[x,y1,z2],[x,y2,z2],[x,y2,start]], color, stroke);
  }

  function frontFace(z, x1, x2, y1, y2, color) {
    if (z <= camera + 0.5) return;
    face([[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]], color);
  }

  function wallWindow(x, z, y, size, lit) {
    const start = z - size / 2;
    const end = z + size / 2;
    if (start < camera + 0.55) return;
    const illuminated = palette.dark && lit;
    face([[x,y,start],[x,y,end],[x,y+size,end],[x,y+size*1.37,z],[x,y+size,start]], illuminated ? '#af8a68' : stoneTrim);
    face([[x,y+.09,start+.1],[x,y+.09,end-.1],[x,y+size*.93,end-.1],[x,y+size*1.21,z],[x,y+size*.93,start+.1]], illuminated ? '#eab673' : palette.glass);
    sideFace(x, z-.045, z+.045, y+.09, y+size, stoneTrim);
    sideFace(x, start+.1, end-.1, y+.49, y+.56, stoneTrim);
  }

  function storefront(building, x, end) {
    const start = building.z + 2;
    const outer = x - building.side * .85;
    sideFace(x, start, end-.7, .04, 2.92, building.sign);
    for (let pane = 0; pane < 4; pane++) {
      const z = start + .28 + pane * 1.58;
      const glass = palette.dark ? '#e8b977' : '#b8ccd1';
      sideFace(x, z, z+1.32, .24, 2.65, pane === 2 ? palette.glass : glass);
      sideFace(x, z, z+1.32, 1.58, 1.66, building.sign);
      if (pane !== 2 && z > camera + .5) {
        sideFace(x, z+.14, z+1.18, .39, .57, '#945d4e');
        if (building.printDisplay) {
          sideFace(x, z+.18, z+.48, .74, 1.32, '#f8efe2');
          sideFace(x, z+.55, z+.84, .74, 1.32, '#4e8b9e');
          sideFace(x, z+.91, z+1.16, .74, 1.32, '#a94f67');
        } else {
          sideFace(x, z+.3, z+.59, .6, .93, '#fff0bb');
          sideFace(x, z+.72, z+1.05, .6, 1.09, '#ad704b');
        }
      }
    }
    for (let stripe = 0; stripe < 12; stripe++) {
      const a = Math.max(start + stripe * .59, camera + .5);
      const b = start + (stripe + 1) * .59;
      if (b <= a) continue;
      face([[x,3.1,a],[x,3.1,b],[outer,2.76,b],[outer,2.76,a]], stripe % 2 ? '#efcb9d' : building.accent);
      sideFace(outer, a, b, 2.62, 2.76, stripe % 2 ? '#ddae84' : building.accent);
    }
    if (start > camera + 3) {
      const bracket = x - building.side * 2.05;
      const nearEdge = x - building.side * .25;
      frontFace(start, x, bracket, 4.03, 4.11, '#4f353d');
      frontFace(start, nearEdge, bracket, 3.02, 3.93, building.sign);
      frontFace(start, nearEdge, bracket, 3.02, 3.08, '#edbd8d');
      const [left, top] = project([(nearEdge + bracket) / 2, 3.49, start]);
      const fontSize = Math.min(24, focus * .35 / (start-camera));
      if (fontSize >= 5) {
        context.fillStyle = '#fff0cf';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.font = `600 ${fontSize}px ${palette.font}`;
        context.fillText(signs.get(building.stop), left, top, fontSize * 4.8);
      }
    }
  }

  function drawBuilding(building) {
    const { side, z, depth, height: roof } = building;
    const end = z + depth;
    if (end <= camera + .5) return;
    const x = side * 3.65;
    const outer = side * 8;
    frontFace(z, x, outer, 0, roof, stoneShadow);
    sideFace(x, z, end, 0, roof, side === -1 ? stoneBase : stoneHighlight);
    for (let joint = .72; joint < roof; joint += .72) {
      frontFace(z, x, outer, joint, joint + .018, palette.mortar);
      sideFace(x, z, end, joint, joint + .018, palette.mortar);
    }
    for (let floor = 3.7; floor < roof-1; floor += 2.05) {
      sideFace(x, z, end, floor, floor+.065, stoneTrim);
      for (let windowZ = z+1.05; windowZ < end-.55; windowZ += 1.86) {
        wallWindow(x, windowZ, floor+.23, .8, Math.round(windowZ+floor) % 3 === 0);
      }
    }
    for (let trim = z; trim < end; trim += .58) {
      sideFace(x, trim, Math.min(trim+.3, end), roof-.08, roof+.34, stoneHighlight);
    }
    frontFace(z, x, outer, roof-.25, roof, stoneTrim);
    for (let offset = .9; offset < 4; offset += 1.1) {
      for (let floor = 4.1; floor < roof-.9; floor += 2.05) {
        frontFace(z, x+side*(offset-.23), x+side*(offset+.23), floor, floor+.74, stoneTrim);
        frontFace(z, x+side*(offset-.15), x+side*(offset+.15), floor+.08, floor+.65, palette.glass);
      }
    }
    if (building.stop !== undefined) storefront(building, x, end);
  }

  function courtyardArchOutline(x, base, spring, radius) {
    const outline = [[x + radius, base, courtyardWall]];
    for (let step = 0; step <= 12; step++) {
      const angle = step * Math.PI / 12;
      outline.push([x + Math.cos(angle) * radius, spring + Math.sin(angle) * radius, courtyardWall]);
    }
    outline.push([x - radius, base, courtyardWall]);
    return outline.map(project);
  }

  function courtyardArch(x, base, spring, radius, fill) {
    polygon(courtyardArchOutline(x, base, spring, radius), fill);
  }

  function drawCourtyard() {
    const wall = (x1, x2, y1, y2, color) => frontFace(courtyardWall, x1, x2, y1, y2, color);
    const scale = focus / (courtyardWall - camera);
    wall(-7.5, 7.5, 0, 6.9, stoneBase);
    wall(-7.5, 7.5, 0, .65, stoneShadow);
    for (const y of [.66, 1.12, 5.14, 5.58, 6.42, 6.74]) {
      wall(-7.5, 7.5, y, y + .08, stoneTrim);
    }
    for (let x = -7.1; x < 7.5; x += .53) {
      wall(x, x + .28, 6.88, 7.27, stoneHighlight);
      face([[x,5.58,courtyardWall],[x+.14,5.82,courtyardWall],[x+.28,5.58,courtyardWall]], stoneTrim);
    }
    if (ending === 'monogram') {
      const [x, y] = project([0, 3.45, courtyardWall]);
      const [, captionY] = project([0, 1.72, courtyardWall]);
      drawSignature(x, y, captionY, scale, (current - 108) / 18);
      return;
    }
    for (const { x, lightsAt, glow, glass } of courtyardWindows) {
      const light = Math.min(1, Math.max(0, (current - lightsAt) / 6));
      const [windowX, windowY] = project([x, 3.35, courtyardWall]);
      if (light > 0) {
        const radius = scale * 2.1;
        const aura = context.createRadialGradient(windowX, windowY, scale * .38, windowX, windowY, radius);
        aura.addColorStop(0, glow + '96');
        aura.addColorStop(1, glow + '00');
        context.globalAlpha = light;
        context.fillStyle = aura;
        context.fillRect(windowX - radius, windowY - radius, radius * 2, radius * 2);
        context.globalAlpha = 1;
      }
      courtyardArch(x, 1.68, 3.65, .93, '#d5b096');
      courtyardArch(x, 1.79, 3.65, .80, '#30242e');
      if (light > 0) {
        const panes = context.createLinearGradient(0, windowY - scale, 0, windowY + scale * 1.6);
        panes.addColorStop(0, glass);
        panes.addColorStop(.7, glow);
        panes.addColorStop(1, glass);
        context.globalAlpha = light;
        courtyardArch(x, 1.84, 3.65, .75, panes);
        context.globalAlpha = 1;
      }
      wall(x - .045, x + .045, 1.8, 4.34, '#665052');
      wall(x - .78, x + .78, 3.6, 3.69, '#665052');
      wall(x - 1.01, x + 1.01, 1.56, 1.71, '#ad826b');
    }
  }

  function groundPanel(left, right, near, far, color) {
    const start = Math.max(near, camera + .5);
    if (start >= far) return;
    face([[left,.025,start],[right,.025,start],[right,.025,far],[left,.025,far]], color);
  }

  function drawReflectingPool() {
    groundPanel(-4.75, -1.35, 44.4, 49.6, '#19181c');
    groundPanel(-4.59, -1.51, 44.55, 49.45, '#967d65');
    groundPanel(-4.46, -1.64, 44.69, 49.31, palette.dark ? '#223134' : '#527c88');

    if (camera >= 48.6) return;
    const [nearX, nearY] = project([-1.64, .025, Math.max(44.69, camera + .5)]);
    const [farX, farY] = project([-4.46, .025, 49.31]);
    const reflection = context.createLinearGradient(farX, farY, nearX, nearY);
    reflection.addColorStop(0, palette.dark ? '#e6b27b85' : '#ffe3afc2');
    reflection.addColorStop(.38, palette.dark ? '#68554a55' : '#c1e2e87d');
    reflection.addColorStop(1, palette.dark ? '#192c3880' : '#3c687996');
    groundPanel(-4.46, -1.64, 44.69, 49.31, reflection);
    for (let i = 0; i < 11; i++) {
      const z = 45 + i * .37;
      const x = -4.18 + ((i * 7) % 11) * .16;
      groundPanel(x, x + .48 + (i % 4) * .19, z, z + .022, i % 3 === 0 ? '#f6d7a087' : '#c1d1ce45');
    }
  }

  function drawCourtyardLantern(x, y, z, size) {
    if (z <= camera + .5) return;
    const [left, top] = project([x, y, z]);
    const radius = size * 2.3;
    if (palette.dark) {
      const glow = context.createRadialGradient(left, top, 0, left, top, radius);
      glow.addColorStop(0, '#ffdb968c');
      glow.addColorStop(.38, '#efaa6266');
      glow.addColorStop(1, '#efaa6200');
      context.fillStyle = glow;
      context.fillRect(left - radius, top - radius, radius * 2, radius * 2);
    }
    context.fillStyle = '#2d2429';
    context.fillRect(left - size * .24, top - size * .4, size * .48, size * .8);
    context.fillStyle = palette.dark ? '#d29657' : '#807263';
    context.fillRect(left - size * .17, top - size * .33, size * .34, size * .66);
    context.fillStyle = palette.dark ? '#fff0b9' : '#a59986';
    context.fillRect(left - size * .045, top - size * .22, size * .09, size * .43);
  }

  function drawCandlelitCourtyard() {
    for (let row = 0; row < 15; row++) {
      const z = 42.8 + row * .88;
      for (let tile = 0; tile < 12; tile++) {
        const x = -7.25 + tile * 1.26 + (row % 2) * .23;
        groundPanel(x, x + 1.22, z, z + .845, stone[(row * 3 + tile * 7) % stone.length]);
      }
    }
    drawReflectingPool();
    for (const side of [-1, 1]) {
      sideFace(side * 7.1, 43.4, courtyardWall, 0, 5.6, stoneShadow);
      for (const y of [.46, 1.22, 4.65, 5.37]) {
        sideFace(side * 7.1, 43.4, courtyardWall, y, y + .075, stoneHighlight);
      }
    }
    if (courtyardWall <= camera + .55) return;

    const columns = [-4.35, 0, 4.35];
    const wall = (x1, x2, y1, y2, color) => frontFace(courtyardWall, x1, x2, y1, y2, color);
    context.save();
    context.beginPath();
    tracePolygon([[-7.36,0,courtyardWall],[7.36,0,courtyardWall],[7.36,7.1,courtyardWall],[-7.36,7.1,courtyardWall]].map(project));
    for (const x of columns) tracePolygon(courtyardArchOutline(x, 0, 3.55, 1.62));
    context.clip('evenodd');
    wall(-7.36, 7.36, 0, 7.1, stoneBase);
    for (let row = 0; row < 15; row++) {
      const y = row * .46;
      wall(-7.36, 7.36, y, y + .024, stoneShadow);
      for (let tile = -5; tile <= 5; tile++) {
        const x = tile * 1.52 + (row % 2) * .76;
        wall(x, x + .026, y, y + .46, stoneShadow);
      }
    }
    for (const x of columns) {
      context.beginPath();
      tracePolygon(courtyardArchOutline(x, 0, 3.55, 1.85));
      tracePolygon(courtyardArchOutline(x, 0, 3.55, 1.62));
      context.fillStyle = stoneHighlight;
      context.fill('evenodd');
      context.beginPath();
      tracePolygon(courtyardArchOutline(x, 0, 3.55, 1.68));
      tracePolygon(courtyardArchOutline(x, 0, 3.55, 1.62));
      context.fillStyle = '#8d725e';
      context.fill('evenodd');
      for (let step = 1; step < 10; step++) {
        const angle = step * Math.PI / 10;
        face([[x + Math.cos(angle) * 1.63,3.55 + Math.sin(angle) * 1.63,courtyardWall],
          [x + Math.cos(angle - .045) * 1.85,3.55 + Math.sin(angle - .045) * 1.85,courtyardWall],
          [x + Math.cos(angle + .045) * 1.85,3.55 + Math.sin(angle + .045) * 1.85,courtyardWall]], stoneShadow);
      }
    }
    for (const y of [.43, 5.66, 6.36, 6.72]) wall(-7.36, 7.36, y, y + .075, stoneTrim);
    for (let x = -7.1; x < 7.1; x += .49) {
      face([[x,5.72,courtyardWall],[x+.14,5.84,courtyardWall],[x+.28,5.72,courtyardWall],[x+.14,5.6,courtyardWall]], '#806a5d');
    }
    context.restore();
    for (let x = -7.2; x < 7.2; x += .55) wall(x, x + .28, 7.08, 7.40, stoneHighlight);

    const scale = focus / (courtyardWall - camera);
    drawCourtyardLantern(-2.17, 2.85, courtyardWall, scale * .72);
    drawCourtyardLantern(2.17, 2.85, courtyardWall, scale * .72);
    drawCourtyardLantern(-1.53, .22, 47.5, scale * .38);
    drawCourtyardLantern(1.60, .22, 48.2, scale * .38);
  }

  function drawSignature(x, y, captionY, scale, progress) {
    const light = Math.min(1, Math.max(0, progress));
    if (!light) return;
    const radius = scale * 4.3;
    const glow = context.createRadialGradient(x, y, scale * .23, x, y, radius);
    glow.addColorStop(0, palette.dark ? '#ffce9296' : '#fff0c6bb');
    glow.addColorStop(.48, palette.dark ? '#e9a86055' : '#ffd9a555');
    glow.addColorStop(1, '#e9a86000');
    context.save();
    context.globalAlpha = light;
    context.fillStyle = glow;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);

    const logoSize = scale * 4;
    if (monogram?.complete && monogram.naturalWidth) {
      context.shadowColor = palette.dark ? '#ffbb7280' : '#3a332b88';
      context.shadowBlur = scale * .44;
      context.drawImage(monogram, x - logoSize / 2, y - logoSize / 2, logoSize, logoSize);
      context.shadowBlur = 0;
    }

    context.globalAlpha = Math.max(0, (light - .25) / .75);
    context.fillStyle = palette.dark ? '#fff1d8' : '#352b25';
    context.font = `500 ${Math.min(56, scale * .78)}px ${palette.font}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(caption, x, captionY, Math.min(width * .88, scale * 11));
    context.restore();
  }

  function skylineRow(step, base, layer, color, trim, windowColor) {
    const buildings = Math.ceil(width / step) + 2;
    for (let index = -1; index < buildings; index++) {
      const pattern = Math.abs((index * 23 + layer * 19) % 17);
      const x = index * step + (layer % 2) * step * .37;
      const span = step * (.78 + (pattern % 4) * .08);
      const roof = base - step * (1.05 + pattern * .16);
      context.fillStyle = color;
      context.fillRect(x, roof, span, base - roof);

      context.fillStyle = trim;
      context.fillRect(x, roof, span, step * .045);
      for (let detail = .08; detail < .72; detail += .18) {
        context.fillRect(x + span * detail, roof - step * .09, span * .09, step * .1);
      }
      for (let floor = roof + step * .28; floor < base - step * .18; floor += step * .46) {
        context.fillStyle = trim;
        context.fillRect(x + span * .09, floor + step * .23, span * .82, step * .022);
        for (let pane = 1; pane <= 3; pane++) {
          const left = x + span * pane / 4;
          polygon([[left - step * .035,floor + step * .15],[left + step * .035,floor + step * .15],
            [left + step * .035,floor + step * .03],[left,floor - step * .028],[left - step * .035,floor + step * .03]],
          (Math.round(floor / step) + pane + pattern) % 4 === 0 ? windowColor : trim);
        }
      }
    }
  }

  function drawStars(skyline) {
    context.fillStyle = '#dfe8ff9c';
    for (const [x, y] of [[.10,.19],[.17,.48],[.23,.31],[.28,.17],[.37,.07],[.39,.47],[.48,.26],
      [.53,.36],[.60,.11],[.67,.44],[.73,.19],[.88,.24],[.92,.40],[.94,.14]]) {
      context.fillRect(width * x, skyline * y, 1.2, 1.2);
    }
  }

  function drawSkyOrb(x, y, radius) {
    const halo = radius * (palette.dark ? 4 : 8);
    const glow = context.createRadialGradient(x, y, 0, x, y, halo);
    glow.addColorStop(0, palette.dark ? '#b8ccf66b' : '#ffd398a8');
    glow.addColorStop(1, palette.dark ? '#b8ccf600' : '#ffd39800');
    context.fillStyle = glow;
    context.fillRect(x - halo, y - halo, halo * 2, halo * 2);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = palette.dark ? '#e3ebfd' : '#fff1be';
    context.fill();
  }

  function drawRooftop(progress) {
    const size = Math.min(width / 10, height / 11);
    const skyline = height * (.64 - progress * .045);
    context.save();
    context.globalAlpha = progress * progress * (3 - 2 * progress);

    const sky = context.createLinearGradient(0, 0, 0, skyline * 1.15);
    sky.addColorStop(0, palette.sky);
    sky.addColorStop(.58, palette.skyMid);
    sky.addColorStop(1, palette.horizon);
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    if (palette.dark) drawStars(skyline);
    drawSkyOrb(width * (palette.dark ? .80 : .69), palette.dark ? height * .20 : skyline - size * 1.45,
      size * (palette.dark ? .31 : .41));

    polygon([[0,skyline - size],[width*.12,skyline-size*1.65],[width*.29,skyline-size*.92],[width*.43,skyline-size*1.42],
      [width*.62,skyline-size*.78],[width*.81,skyline-size*1.16],[width,skyline-size*.7],[width,height],[0,height]], palette.dark ? '#3e384d' : '#9d98a2');
    polygon([[0,skyline - size*.56],[width*.20,skyline-size*.92],[width*.38,skyline-size*.49],[width*.58,skyline-size*.83],
      [width*.75,skyline-size*.57],[width,skyline-size*.95],[width,height],[0,height]], palette.dark ? '#302e40' : '#878594');

    skylineRow(size * .70, skyline + size * 1.7, 0, palette.dark ? '#51454b' : '#aa9588', stoneTrim, palette.dark ? '#cf936d' : '#d0bfab');
    skylineRow(size * .98, skyline + size * 3.1, 1, stoneHighlight, stoneTrim, palette.dark ? '#e1ae79' : '#c2cad0');
    skylineRow(size * 1.13, Math.min(height, skyline + size * 4.6), 2, stoneBase, stoneTrim, palette.dark ? '#cc9b72' : '#9aaeb4');
    skylineRow(size * 1.29, height, 3, stoneShadow, stoneTrim, palette.dark ? '#efbb7d' : '#b3c2c4');

    const ledge = height - size * .94;
    context.fillStyle = stoneShadow;
    context.fillRect(0, ledge, width, height - ledge);
    context.fillStyle = stoneTrim;
    context.fillRect(0, ledge, width, size * .10);
    context.fillStyle = stoneHighlight;
    context.fillRect(0, ledge + size * .12, width, size * .06);
    context.restore();

    if (ending === 'rooftop-signature') {
      const logoSize = Math.min(width * .35, height * .21, 208);
      const y = height * .25;
      drawSignature(width / 2, y, y + logoSize * .52, logoSize / 4, (progress - .43) / .57);
    }
  }

  function draw() {
    if (!palette || !width || !height) return;
    if (rooftopEnding && current === endOfStreet) {
      drawRooftop(1);
      intro.style.opacity = '0';
      return;
    }
    const traveled = signatureRooftop && current > 156 ? 156 + (current - 156) * .26 : current;
    camera = -7 + traveled * .36;
    eyeX = Math.sin(current * .079) * .32;
    eyeHeight = 2.55 + (signatureRooftop ? Math.max(0, current - rooftopStart) * .085 : 0);
    center = width / 2;
    focus = Math.min(width * .9, height * 1.05);
    horizon = height * .52;
    const sky = context.createLinearGradient(0, 0, 0, horizon + 65);
    sky.addColorStop(0, palette.sky);
    sky.addColorStop(.62, palette.skyMid);
    sky.addColorStop(1, palette.horizon);
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    if (palette.dark) drawStars(horizon);
    const orbRadius = Math.min(width, height) * (palette.dark ? .023 : .039);
    drawSkyOrb(width * (palette.dark ? .55 : .58), horizon - height * (palette.dark ? .22 : .135), orbRadius);
    polygon([[0,horizon],[width*.17,horizon-55],[width*.36,horizon-34],[width*.49,horizon-47],[width*.66,horizon-26],[width*.85,horizon-53],[width,horizon-27],[width,horizon+25],[0,horizon+25]], palette.hills);
    const ground = context.createLinearGradient(0, horizon, 0, height);
    ground.addColorStop(0, palette.road);
    ground.addColorStop(1, palette.roadShade);
    context.fillStyle = ground;
    context.fillRect(0, horizon+5, width, height);
    for (let row = Math.ceil(camera / 1.05) + 1; row < 75; row++) {
      const z = row * 1.05;
      if (z-camera < .55) continue;
      for (let tile = -4; tile < 4; tile++) {
        const x = tile * 1.07 + (row % 2) * .53;
        const color = stone[Math.abs((row*11+tile*7) % stone.length)];
        face([[x,0,z],[x+1.02,0,z],[x+1.02,0,z+1],[x,0,z+1]], color);
      }
    }
    const near = camera+.5;
    for (const side of [-1, 1]) {
      face([[side*3.25,.06,near],[side*3.65,.06,near],[side*3.65,.06,43],[side*3.25,.06,43]], stoneTrim);
    }
    if (signatureRooftop) drawCandlelitCourtyard();
    else if (!rooftopEnding) drawCourtyard();
    for (const building of buildings) drawBuilding(building);
    const shade = context.createLinearGradient(0,0,0,height);
    shade.addColorStop(0,palette.dark ? '#0e0e134d' : '#0e0e1300');
    shade.addColorStop(.58,'#12101600');
    shade.addColorStop(1,palette.vignette);
    context.fillStyle = shade;
    context.fillRect(0,0,width,height);
    if (rooftopEnding && current > rooftopStart) drawRooftop((current - rooftopStart) / (endOfStreet - rooftopStart));
    intro.style.opacity = String(1 - Math.min(1, current / 20));
  }


  function animate() {
    animationFrame = 0;
    current += (target - current) * .22;
    if (Math.abs(target - current) < .08) current = target;
    draw();
    if (current !== target) animationFrame = requestAnimationFrame(animate);
  }

  function update(value) {
    const position = Math.min(endOfStreet, Math.max(0, value));
    const next = reduceMotion.matches ? stopPositions.reduce((closest, stop) =>
      Math.abs(stop - position) < Math.abs(closest - position) ? stop : closest) : position;
    if (target === next) return;
    target = next;

    if (reduceMotion.matches) {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      current = target;
      draw();
    } else if (!animationFrame) {
      animationFrame = requestAnimationFrame(animate);
    }
  }

  function trackDistance() {
    return {
      traveled: -track.getBoundingClientRect().top,
      total: track.clientHeight - view.offsetHeight
    };
  }

  function followScroll() {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const { traveled, total } = trackDistance();
      if (total > 0) update(traveled / total * endOfStreet);
    });
  }

  function resize() {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, nextWidth < 600 ? 1.5 : 2);
    const pixelWidth = Math.round(nextWidth * ratio);
    const pixelHeight = Math.round(nextHeight * ratio);
    if (width !== nextWidth || height !== nextHeight || canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    }
    followScroll();
  }

  track.classList.add('is-interactive');
  if (signatureRooftop) track.classList.add('has-candlelit-courtyard');
  new ResizeObserver(resize).observe(view);
  window.addEventListener('scroll', followScroll, { passive: true });
  window.addEventListener('pageshow', followScroll);
  window.addEventListener('storage', event => {
    if (event.key !== 'theme') return;
    html.dataset.theme = event.newValue === 'light' ? 'light' : 'dark';
    updatePalette();
  });
  reduceMotion.addEventListener('change', () => {
    if (reduceMotion.matches) {
      cancelAnimationFrame(animationFrame);
      animationFrame = 0;
      current = target;
      draw();
    }
    followScroll();
  });
  updatePalette();
  resize();
  monogram?.addEventListener('load', draw, { once: true });
  const sceneText = [...signs.values(), caption].filter(Boolean).join(' ');
  document.fonts.load(`600 16px ${palette.font}`, sceneText).then(draw, () => {});
})();
