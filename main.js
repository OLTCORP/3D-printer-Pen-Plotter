const PRINTERS = {
  "Ender 3 / V2 / Pro":        {w:220, h:220},
  "Ender 3 S1 / S1 Pro":       {w:220, h:220},
  "CR-10 / CR-10S":            {w:300, h:300},
  "CR-10 Max":                 {w:450, h:450},
  "Prusa MK3S+":               {w:250, h:210},
  "Prusa MK4":                 {w:250, h:210},
  "Prusa Mini+":               {w:180, h:180},
  "Bambu A1 Mini":             {w:180, h:180},
  "Bambu A1":                  {w:256, h:256},
  "Bambu P1S / P1P":           {w:256, h:256},
  "Bambu X1C / X1":            {w:256, h:256},
  "Bambu H2S":                 {w:340, h:292},
  "Voron 0.1":                 {w:120, h:120},
  "Voron 2.4 (250)":           {w:250, h:250},
  "Voron 2.4 (300)":           {w:300, h:300},
  "Artillery Sidewinder X2":   {w:300, h:300},
  "Anycubic Kobra 2":          {w:250, h:220},
  "Custom":                    {w:200, h:200},
};

let paths = [];
let curPath = [];
let tool = 'draw';
let drawing = false;
let dragStart = null;
let bed = {w:220, h:220};

const canvas = document.getElementById('plotter-canvas');
const ctx = canvas.getContext('2d');

let scale = 1, cW = 220, cH = 220;

function resizeCanvas() {
  const area = document.getElementById('canvas-area');
  const maxW = area.clientWidth - 40;
  const maxH = area.clientHeight - 50;
  const sx = maxW / bed.w;
  const sy = maxH / bed.h;
  scale = Math.min(sx, sy, 3);
  cW = Math.round(bed.w * scale);
  cH = Math.round(bed.h * scale);
  canvas.width = cW;
  canvas.height = cH;
  canvas.style.width = cW + 'px';
  canvas.style.height = cH + 'px';
  redraw();
}

function toBed(cx, cy)    { return {x: cx / scale, y: cy / scale}; }
function toCanvas(bx, by) { return {x: bx * scale, y: by * scale}; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function clampBed(p)      { return {x: clamp(p.x, 0, bed.w), y: clamp(p.y, 0, bed.h)}; }

function redraw() {
  ctx.clearRect(0, 0, cW, cH);
  ctx.fillStyle = '#070b10';
  ctx.fillRect(0, 0, cW, cH);

  ctx.lineWidth = .5;
  ctx.strokeStyle = 'rgba(34,221,119,.08)';
  const g10 = 10 * scale;
  for (let x = 0; x <= cW; x += g10) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,cH); ctx.stroke(); }
  for (let y = 0; y <= cH; y += g10) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(cW,y); ctx.stroke(); }

  ctx.strokeStyle = 'rgba(34,221,119,.18)';
  const g50 = 50 * scale;
  for (let x = 0; x <= cW; x += g50) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,cH); ctx.stroke(); }
  for (let y = 0; y <= cH; y += g50) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(cW,y); ctx.stroke(); }

  ctx.strokeStyle = 'rgba(34,221,119,.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(.5, .5, cW-1, cH-1);

  ctx.strokeStyle = '#22dd77';
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const path of paths) {
    if (path.length < 2) continue;
    ctx.beginPath();
    const p0 = toCanvas(path[0].x, path[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < path.length; i++) {
      const p = toCanvas(path[i].x, path[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  if (paths.length > 1) {
    ctx.setLineDash([3,5]);
    ctx.strokeStyle = 'rgba(139,148,158,.25)';
    ctx.lineWidth = .8;
    for (let i = 1; i < paths.length; i++) {
      const prev = paths[i-1], cur = paths[i];
      if (!prev.length || !cur.length) continue;
      const a = toCanvas(prev[prev.length-1].x, prev[prev.length-1].y);
      const b = toCanvas(cur[0].x, cur[0].y);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  if (curPath.length >= 2) {
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    const p0 = toCanvas(curPath[0].x, curPath[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < curPath.length; i++) {
      const p = toCanvas(curPath[i].x, curPath[i].y);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(248,81,73,.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0,8); ctx.lineTo(0,0); ctx.lineTo(8,0); ctx.stroke();

  updateInfo();
}

function updateInfo() {
  const totalPts = paths.reduce((s,p) => s+p.length, 0);
  let dist = 0;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const dx = path[i].x - path[i-1].x, dy = path[i].y - path[i-1].y;
      dist += Math.sqrt(dx*dx + dy*dy);
    }
  }
  document.getElementById('canvas-info').textContent =
    `BED: ${bed.w}×${bed.h}mm | PATHS: ${paths.length} | POINTS: ${totalPts} | DRAW DIST: ${dist.toFixed(0)}mm`;

  const hasContent = paths.length > 0;
  document.getElementById('btn-undo').disabled = paths.length === 0;
  document.getElementById('btn-clear').disabled = !hasContent;
  document.getElementById('btn-export').disabled = !hasContent;
  document.getElementById('btn-preview').disabled = !hasContent;
  document.getElementById('btn-dl').disabled = !hasContent;
}

function getPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  let cx, cy;
  if (e.touches) {
    cx = (e.touches[0].clientX - rect.left) * scaleX;
    cy = (e.touches[0].clientY - rect.top) * scaleY;
  } else {
    cx = (e.clientX - rect.left) * scaleX;
    cy = (e.clientY - rect.top) * scaleY;
  }
  return clampBed(toBed(cx, cy));
}

canvas.addEventListener('mousedown', e => {
  e.preventDefault();
  const p = getPos(e);
  drawing = true;
  dragStart = p;
  if (tool === 'draw') curPath = [p];
});
canvas.addEventListener('mousemove', e => {
  if (!drawing) return;
  const p = getPos(e);
  updateCurPath(p);
  redraw();
});
canvas.addEventListener('mouseup', e => finishPath());
canvas.addEventListener('mouseleave', e => { if(drawing) finishPath(); });
canvas.addEventListener('touchstart', e => { e.preventDefault(); const p = getPos(e); drawing=true; dragStart=p; if(tool==='draw') curPath=[p]; }, {passive:false});
canvas.addEventListener('touchmove', e => { e.preventDefault(); if(!drawing) return; updateCurPath(getPos(e)); redraw(); }, {passive:false});
canvas.addEventListener('touchend', e => { e.preventDefault(); finishPath(); }, {passive:false});

const canvasArea = document.getElementById('canvas-area');
canvasArea.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect='copy'; });
canvasArea.addEventListener('drop', e => {
  e.preventDefault();
  const file = Array.from(e.dataTransfer.files).find(f => f.name.endsWith('.svg'));
  if (file) importSVGFile(file);
});

function updateCurPath(p) {
  if (tool === 'draw') {
    curPath.push(p);
  } else if (tool === 'line') {
    curPath = [dragStart, p];
  } else if (tool === 'rect') {
    const {x:x0,y:y0} = dragStart, {x:x1,y:y1} = p;
    curPath = [{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1},{x:x0,y:y0}];
  } else if (tool === 'circle') {
    const dx = p.x-dragStart.x, dy = p.y-dragStart.y;
    const r = Math.sqrt(dx*dx+dy*dy);
    curPath = Array.from({length:65}, (_,i) => {
      const a = (i/64)*Math.PI*2;
      return {x: dragStart.x + r*Math.cos(a), y: dragStart.y + r*Math.sin(a)};
    });
  }
}

function finishPath() {
  if (!drawing) return;
  drawing = false;
  if (curPath.length >= 2) {
    const simplified = [curPath[0]];
    for (let i = 1; i < curPath.length; i++) {
      const prev = simplified[simplified.length-1];
      const dx = curPath[i].x - prev.x, dy = curPath[i].y - prev.y;
      if (Math.sqrt(dx*dx+dy*dy) > 0.3) simplified.push(curPath[i]);
    }
    if (simplified.length >= 2) paths.push(simplified);
  }
  curPath = [];
  dragStart = null;
  redraw();
}

const TOOL_HINTS = {
  draw: 'FREEHAND — click and drag to draw',
  line: 'LINE — click start, drag to end point',
  rect: 'RECTANGLE — click corner, drag to opposite corner',
  circle: 'CIRCLE — click center, drag to set radius',
};
function setTool(t) {
  tool = t;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  const btn = document.getElementById('tool-'+t);
  if (btn) btn.classList.add('active');
  document.getElementById('canvas-hint').textContent = TOOL_HINTS[t] || '';
}

function openTab(name) {
  document.querySelectorAll('.tab-content').forEach(el => el.style.display='none');
  document.querySelectorAll('.tab').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-'+name).style.display='flex';
  const tabs = document.querySelectorAll('.tab');
  const tabNames = ['printer','text','import','settings'];
  const idx = tabNames.indexOf(name);
  if (idx >= 0) tabs[idx].classList.add('active');
}

function onPrinterChange() {
  const sel = document.getElementById('printer-select').value;
  const customDiv = document.getElementById('custom-bed');
  if (sel === 'Custom') {
    customDiv.style.display = 'flex';
    bed.w = parseInt(document.getElementById('custom-w').value) || 200;
    bed.h = parseInt(document.getElementById('custom-h').value) || 200;
  } else {
    customDiv.style.display = 'none';
    bed = {...PRINTERS[sel]};
  }
  document.getElementById('bed-display').textContent = `${bed.w} × ${bed.h}`;
  resizeCanvas();
}

function addText() {
  const text = document.getElementById('text-input').value.trim();
  if (!text) return;
  const font = document.getElementById('text-font').value;
  const sizeMm = parseInt(document.getElementById('text-size').value);

  const PX_PER_MM = 8;
  const fontPx = sizeMm * PX_PER_MM;
  const tmpC = document.createElement('canvas');
  tmpC.width = bed.w * PX_PER_MM;
  tmpC.height = (sizeMm * 2) * PX_PER_MM;
  const tctx = tmpC.getContext('2d');
  tctx.fillStyle = '#fff';
  tctx.fillRect(0, 0, tmpC.width, tmpC.height);
  tctx.fillStyle = '#000';
  tctx.font = `bold ${fontPx}px ${font}`;
  tctx.textBaseline = 'top';
  tctx.fillText(text, 0, 0);

  const data = tctx.getImageData(0, 0, tmpC.width, tmpC.height);
  const newPaths = [];
  const stepY = Math.max(1, Math.floor(fontPx / 14));

  for (let y = 0; y < tmpC.height; y += stepY) {
    let inStroke = false, startX = 0;
    for (let x = 0; x < tmpC.width; x++) {
      const idx = (y * tmpC.width + x) * 4;
      const dark = data.data[idx] < 128;
      if (dark && !inStroke) { inStroke=true; startX=x; }
      else if (!dark && inStroke) {
        inStroke=false;
        const xMm = startX/PX_PER_MM, endXMm=x/PX_PER_MM, yMm=y/PX_PER_MM;
        if (endXMm-xMm > 0.2) newPaths.push([{x:xMm,y:yMm},{x:endXMm,y:yMm}]);
      }
    }
    if (inStroke) newPaths.push([{x:startX/PX_PER_MM,y:y/PX_PER_MM},{x:tmpC.width/PX_PER_MM,y:y/PX_PER_MM}]);
  }

  if (!newPaths.length) { alert('No strokes generated. Try a larger size or different font.'); return; }

  const xs = newPaths.flatMap(p => p.map(pt => pt.x));
  const ys = newPaths.flatMap(p => p.map(pt => pt.y));
  const minX=Math.min(...xs), maxX=Math.max(...xs), minY=Math.min(...ys), maxY=Math.max(...ys);
  const ox = (bed.w-(maxX-minX))/2-minX;
  const oy = (bed.h-(maxY-minY))/2-minY;
  paths.push(...newPaths.map(p => p.map(pt => ({x:pt.x+ox, y:pt.y+oy}))));
  redraw();
}

function handleSVGImport(event) {
  const file = event.target.files[0];
  if (file) importSVGFile(file);
}
function importSVGFile(file) {
  const reader = new FileReader();
  reader.onload = ev => processSVG(ev.target.result);
  reader.readAsText(file);
}

function processSVG(svgText) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) { alert('Invalid SVG file'); return; }

    let vbW=100, vbH=100;
    const vbAttr = svgEl.getAttribute('viewBox');
    if (vbAttr) {
      const p = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (p.length===4) { vbW=p[2]; vbH=p[3]; }
    } else {
      vbW = parseFloat(svgEl.getAttribute('width')||'100');
      vbH = parseFloat(svgEl.getAttribute('height')||'100');
    }

    const wrap = document.createElement('div');
    wrap.style.cssText='position:fixed;left:-9999px;top:-9999px;width:1000px;height:1000px;overflow:hidden;pointer-events:none;';
    wrap.innerHTML = svgText;
    document.body.appendChild(wrap);
    const mountedSvg = wrap.querySelector('svg');
    if (!mountedSvg) { document.body.removeChild(wrap); alert('Could not parse SVG'); return; }
    mountedSvg.setAttribute('width','1000');
    mountedSvg.setAttribute('height','1000');
    mountedSvg.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);

    const fitScale = Math.min((bed.w*0.9)/vbW, (bed.h*0.9)/vbH);
    const newPaths = [];
    const elements = mountedSvg.querySelectorAll('path,line,circle,ellipse,rect,polyline,polygon');

    for (const el of elements) {
      const tag = el.tagName.toLowerCase();
      let pts = [];
      try {
        if (tag==='polyline'||tag==='polygon') {
          const nums = (el.getAttribute('points')||'').trim().split(/[\s,]+/).map(Number);
          for (let i=0;i<nums.length-1;i+=2) pts.push({x:nums[i]*fitScale, y:nums[i+1]*fitScale});
          if (tag==='polygon'&&pts.length) pts.push({...pts[0]});
        } else if (typeof el.getTotalLength==='function') {
          const totalLen = el.getTotalLength();
          if (totalLen<=0) continue;
          const steps = Math.max(10, Math.min(800, Math.ceil(totalLen*fitScale)));
          for (let i=0;i<=steps;i++) {
            const t = el.getPointAtLength((i/steps)*totalLen);
            pts.push({x:t.x*fitScale, y:t.y*fitScale});
          }
        }
      } catch(e) {}
      if (pts.length>=2) newPaths.push(pts);
    }

    document.body.removeChild(wrap);

    if (!newPaths.length) { alert('No drawable paths found.'); return; }

    const xs = newPaths.flatMap(p=>p.map(pt=>pt.x));
    const ys = newPaths.flatMap(p=>p.map(pt=>pt.y));
    const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
    const ox=(bed.w-(maxX-minX))/2-minX;
    const oy=(bed.h-(maxY-minY))/2-minY;
    const shifted = newPaths.map(p=>p.map(pt=>({x:pt.x+ox,y:pt.y+oy})));
    paths.push(...shifted);

    document.getElementById('import-area').style.display='block';
    document.getElementById('import-paths-count').textContent=newPaths.length;
    redraw();
  } catch(e) {
    alert('Error parsing SVG: '+e.message);
  }
}

function buildGcode() {
  const zDraw   = parseFloat(document.getElementById('z-draw').value);
  const zLift   = parseFloat(document.getElementById('z-lift').value);
  const drawF   = parseInt(document.getElementById('draw-f').value);
  const travelF = parseInt(document.getElementById('travel-f').value);
  const xOff    = parseFloat(document.getElementById('x-off').value)||0;
  const yOff    = parseFloat(document.getElementById('y-off').value)||0;
  const flipY   = document.getElementById('flip-y').checked;
  const homeXY  = document.getElementById('home-before').checked;
  const flip    = y => flipY ? bed.h - y : y;
  const fmt     = n => parseFloat(n.toFixed(3));

  const lines = [
    '; ================================================',
    '; 3D Printer Pen Plotter G-code',
    '; Generated by Open Source 3D Plotter App',
    '; ================================================',
    `; Printer bed: ${bed.w}x${bed.h}mm`,
    `; Z-draw: ${zDraw}mm  Z-lift: ${zLift}mm`,
    `; Draw: ${drawF}mm/min  Travel: ${travelF}mm/min`,
    `; Paths: ${paths.length}`,
    '; ================================================',
    '',
    'G90          ; absolute positioning',
    'G21          ; millimeter units',
    `G0 Z${zLift} F${travelF} ; lift pen`,
  ];

  if (homeXY) lines.push('G28 X Y      ; home X and Y axes');
  lines.push('', '; ===== PLOT =====', '');

  for (let i=0; i<paths.length; i++) {
    const path = paths[i];
    if (!path||path.length<2) continue;
    lines.push(`; --- Path ${i+1} of ${paths.length} (${path.length} pts) ---`);
    const p0 = path[0];
    lines.push(`G0 X${fmt(p0.x+xOff)} Y${fmt(flip(p0.y)+yOff)} F${travelF}`);
    lines.push(`G0 Z${zDraw} F${travelF}`);
    for (let j=1;j<path.length;j++) {
      const p=path[j];
      lines.push(`G1 X${fmt(p.x+xOff)} Y${fmt(flip(p.y)+yOff)} F${drawF}`);
    }
    lines.push(`G0 Z${zLift} F${travelF}`, '');
  }

  lines.push('; ===== END =====', 'G0 X0 Y0 F3000 ; return to origin', '; Plot complete!');
  return lines.join('\n');
}

function previewGcode() {
  document.getElementById('gcode-ta').value = buildGcode();
  document.getElementById('gcode-modal').style.display = 'flex';
}
function closeGcode() { document.getElementById('gcode-modal').style.display = 'none'; }
function copyGcode() {
  const ta = document.getElementById('gcode-ta');
  ta.select();
  document.execCommand('copy');
  const btn = event.target;
  btn.textContent = '✅ Copied!';
  setTimeout(()=>btn.textContent='📋 Copy', 1500);
}
function downloadGcode() {
  const blob = new Blob([buildGcode()], {type:'text/plain'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'plot.gcode'; a.click();
  URL.revokeObjectURL(url);
}

function undo() { if(paths.length) { paths.pop(); redraw(); } }
function clearAll() {
  if (!paths.length) return;
  if (confirm('Clear all paths?')) { paths=[]; curPath=[]; redraw(); }
}

document.addEventListener('keydown', e => {
  if (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT') return;
  if ((e.ctrlKey||e.metaKey)&&e.key==='z') { e.preventDefault(); undo(); }
  if (e.key==='d'||e.key==='D') setTool('draw');
  if (e.key==='l'||e.key==='L') setTool('line');
  if (e.key==='r'||e.key==='R') setTool('rect');
  if (e.key==='c'||e.key==='C') setTool('circle');
  if (e.key==='Escape') closeGcode();
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();