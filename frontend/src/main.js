import './style.css';
import i18next from 'i18next';
import HttpBackend from 'i18next-http-backend';
import { fabric } from 'fabric';

// Налаштування i18n
i18next
  .use(HttpBackend)
  .init({
    lng: 'uk',
    fallbackLng: 'en',
    ns: ['common'],
    defaultNS: 'common',
    backend: {
      loadPath: '/locales/{{lng}}/{{ns}}.json',
    }
  }).then(() => {
    initApp();
  });

const API_BASE = '/api';
let canvas, currentDrawingId = null, baseImageId = null;
let isReadOnly = false;
let hasForked = false;

let history = [];
let historyIndex = -1;
let isHistoryAction = false;

function updateTexts() {
  if (document.getElementById('header-title')) {
    document.getElementById('header-title').innerText = i18next.t('title');
    document.getElementById('upload-desc').innerText = i18next.t('uploadDesc');
    
    if (document.getElementById('expire-label')) {
      document.getElementById('expire-label').innerText = i18next.t('expire.label') || 'Delete after:';
      document.getElementById('exp-7d').innerText = i18next.t('expire.d7') || '1 Week';
      document.getElementById('exp-30d').innerText = i18next.t('expire.d30') || '1 Month';
      document.getElementById('exp-1y').innerText = i18next.t('expire.y1') || '1 Year';
    }
    
    document.getElementById('lbl-brush').innerText = i18next.t('tools.brush');
    document.getElementById('lbl-eraser').innerText = i18next.t('tools.eraser');
    document.getElementById('lbl-pan').innerText = i18next.t('zoom.pan') || "Pan";
    document.getElementById('lbl-color').innerText = i18next.t('tools.color');
    document.getElementById('lbl-size').innerText = i18next.t('tools.size');
    document.getElementById('tool-clear').title = i18next.t('tools.clear');
    
    if (document.getElementById('tool-undo')) document.getElementById('tool-undo').title = i18next.t('tools.undo') || 'Undo';
    if (document.getElementById('tool-redo')) document.getElementById('tool-redo').title = i18next.t('tools.redo') || 'Redo';
    
    document.getElementById('btn-share').innerText = i18next.t('share.btn');
    document.getElementById('modal-title').innerText = i18next.t('share.title');
    document.getElementById('readonly-label').innerText = i18next.t('share.readonly');
    document.getElementById('copy-label').innerText = i18next.t('share.copy');
    if (document.getElementById('lbl-home')) {
      document.getElementById('lbl-home').innerText = i18next.t('share.home') || 'Вийти';
    }
    
    // Title traits for zoom controls
    document.getElementById('btn-zoom-in').title = i18next.t('zoom.in');
    document.getElementById('btn-zoom-out').title = i18next.t('zoom.out');
    document.getElementById('btn-zoom-reset').title = i18next.t('zoom.reset');
  }
}

function renderUI() {
  document.getElementById('app').innerHTML = `
    <header>
      <div class="logo" id="header-title" style="cursor: pointer;" title="Повернутися на головну / Очистити" onclick="window.location.href='/'">DrawShare</div>
      <div class="header-controls">
        <button id="btn-home" class="btn btn-danger hidden" onclick="window.location.href='/'" title="Закрити та почати новий" style="display: flex; align-items: center; gap: 6px;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span id="lbl-home">Вийти</span>
        </button>
        <select id="lang-select">
          <option value="uk" ${i18next.language === 'uk' ? 'selected' : ''}>UK</option>
          <option value="en" ${i18next.language === 'en' ? 'selected' : ''}>EN</option>
        </select>
        <button id="btn-share" class="btn hidden"></button>
      </div>
    </header>
    
    <main>
      <div id="upload-overlay" style="display: flex; flex-direction: column; align-items: center;">
        <div style="margin-bottom: 24px; display: inline-flex; align-items: center; justify-content: center; gap: 12px; background: rgba(30, 41, 59, 0.6); padding: 10px 20px; border-radius: 12px; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);">
          <label id="expire-label" style="color: #cbd5e1; font-size: 1rem; font-weight: 500;"></label>
          <select id="expire-select" style="background: rgba(15, 23, 42, 0.8); border: 1px solid rgba(255, 255, 255, 0.2); color: #60a5fa; padding: 6px 14px; border-radius: 8px; outline: none; font-size: 1rem; font-weight: 600; cursor: pointer; transition: all 0.2s;">
            <option value="7" id="exp-7d" style="background:#0f172a;">1 Week</option>
            <option value="30" id="exp-30d" selected style="background:#0f172a;">1 Month</option>
            <option value="365" id="exp-1y" style="background:#0f172a;">1 Year</option>
          </select>
        </div>
        
        <label class="upload-box" id="upload-box" style="margin-top: 0;">
          <svg style="width:56px;height:56px;color:#94a3b8;margin-bottom:12px;" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
          <span id="upload-desc" style="color:#cbd5e1;font-size:1.15rem;font-weight:500;"></span>
          <input type="file" id="file-input" accept="image/*" />
        </label>
      </div>
      
      <div class="toolbar hidden" id="toolbar">
        <div class="tool-group">
          <span id="lbl-pan" class="tool-label">Pan</span>
          <button class="tool-btn" id="tool-pan"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"/><path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/><path d="M7 15V8"/></svg></button>
        </div>
        <div class="tool-group">
          <span id="lbl-brush" class="tool-label"></span>
          <button class="tool-btn active" id="tool-brush"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/></svg></button>
        </div>
        <div class="tool-group">
          <span id="lbl-eraser" class="tool-label"></span>
          <button class="tool-btn" id="tool-eraser"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg></button>
        </div>
        
        <div class="tool-group">
          <span id="lbl-color" class="tool-label"></span>
          <input type="color" id="tool-color" value="#000000" />
          <div class="color-palette">
            <div class="swatch" style="background: #ef4444" data-color="#ef4444"></div>
            <div class="swatch" style="background: #3b82f6" data-color="#3b82f6"></div>
            <div class="swatch" style="background: #22c55e" data-color="#22c55e"></div>
            <div class="swatch" style="background: #eab308" data-color="#eab308"></div>
            <div class="swatch" style="background: #a855f7" data-color="#a855f7"></div>
            <div class="swatch" style="background: #ffffff" data-color="#ffffff"></div>
            <div class="swatch" style="background: #000000" data-color="#000000"></div>
          </div>
        </div>
        
        <div class="tool-group">
          <span id="lbl-size" class="tool-label"></span>
          <input type="range" id="tool-size" min="1" max="50" value="5" />
        </div>
        
        <div class="tool-group">
          <button class="tool-btn" id="tool-undo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg></button>
        </div>
        <div class="tool-group">
          <button class="tool-btn" id="tool-redo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/></svg></button>
        </div>
        
        <div class="tool-group" style="margin-top:auto">
          <button class="tool-btn" id="tool-clear" style="color: #ef4444;"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
        </div>
      </div>

      <div class="zoom-controls hidden" id="zoom-controls">
        <button class="zoom-btn" id="btn-zoom-in"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg></button>
        <button class="zoom-btn" id="btn-zoom-reset"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></svg></button>
        <button class="zoom-btn" id="btn-zoom-out"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg></button>
      </div>

      <div class="canvas-container hidden" id="canvas-wrapper">
        <canvas id="c"></canvas>
      </div>
    </main>

    <div id="share-modal" class="modal-overlay hidden">
      <div class="modal">
        <h2 id="modal-title"></h2>
        <div class="share-options">
          <div class="share-option">
            <label id="readonly-label" style="font-weight:600;color:#f8fafc;"></label>
            <div class="link-box">
              <input type="text" id="readonly-link" readonly />
              <button class="copy-btn" onclick="copyToClipboard('readonly-link')">📋</button>
            </div>
          </div>
          <div class="share-option">
            <label id="copy-label" style="font-weight:600;color:#f8fafc;"></label>
            <div class="link-box">
              <input type="text" id="copy-link" readonly />
              <button class="copy-btn" onclick="copyToClipboard('copy-link')">📋</button>
            </div>
          </div>
        </div>
        <div style="text-align:right; margin-top:24px;">
          <button class="btn" onclick="document.getElementById('share-modal').classList.add('hidden')">Закрити</button>
        </div>
      </div>
    </div>
  `;
}

function initApp() {
  renderUI();
  updateTexts();
  
  window.copyToClipboard = (id) => {
    const el = document.getElementById(id);
    el.select();
    document.execCommand('copy');
    alert(i18next.t('share.copied') || 'Copied!');
  };

  document.getElementById('lang-select').addEventListener('change', (e) => {
    i18next.changeLanguage(e.target.value).then(updateTexts);
  });

  const urlParams = new URLSearchParams(window.location.search);
  const drawId = urlParams.get('draw');
  const readId = urlParams.get('view');
  
  if (drawId) {
    loadDrawing(drawId, false);
  } else if (readId) {
    loadDrawing(readId, true);
  } else {
    setupUploader();
  }
}

function setupUploader() {
  document.getElementById('file-input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    document.getElementById('upload-desc').innerText = i18next.t('uploading') || 'Uploading...';
    
    const formData = new FormData();
    formData.append('image', file);
    
    const expireSelect = document.getElementById('expire-select');
    if (expireSelect) {
      formData.append('expiresIn', expireSelect.value);
    }
    
    try {
      const res = await fetch(API_BASE + '/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if(data.error) throw new Error(data.error);
      
      window.history.pushState(null, '', '/?draw=' + data.drawingId);
      loadDrawing(data.drawingId, false);
    } catch (err) {
      alert(i18next.t('errors.upload') || 'Error uploading');
      document.getElementById('upload-desc').innerText = i18next.t('uploadDesc');
    }
  });
}

async function loadDrawing(id, readonly) {
  isReadOnly = readonly;
  currentDrawingId = id;
  hasForked = false;
  
  document.getElementById('upload-overlay').classList.add('hidden');
  document.getElementById('canvas-wrapper').classList.remove('hidden');
  
  try {
    const res = await fetch(API_BASE + '/drawings/' + id);
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    
    baseImageId = data.image_id;
    
    // Скидаємо історію при завантаженні нового малюнку
    history = [data.data || '[]'];
    historyIndex = 0;
    
    initCanvas(data.filepath, data.data);
  } catch (err) {
    alert(i18next.t('errors.notfound') || 'Not found');
    window.location.href = '/';
  }
}

function initCanvas(imgUrl, jsonStr) {
  fabric.Image.fromURL(imgUrl, (img) => {
    const wrapper = document.getElementById('canvas-wrapper');
    const main = document.querySelector('main');
    const width = main.clientWidth;
    const height = main.clientHeight;
    
    canvas = new fabric.Canvas('c', {
      width: width,
      height: height,
      isDrawingMode: !isReadOnly,
      selection: false,
      preserveObjectStacking: true
    });
    
    img.set({
      selectable: false,
      evented: false,
      originX: 'left',
      originY: 'top',
      left: 0,
      top: 0
    });
    
    let defaultScale = Math.min(width / img.width, height / img.height) * 0.95;
    let offsetX = (width - img.width * defaultScale) / 2;
    let offsetY = (height - img.height * defaultScale) / 2;
    
    let defaultVpt = [defaultScale, 0, 0, defaultScale, offsetX, offsetY];
    canvas.setViewportTransform(defaultVpt);
    
    // Save defaults to allow "Reset Zoom"
    canvas.defaultVpt = defaultVpt.slice();
    
    canvas.add(img);
    canvas.sendToBack(img);
    
    if (jsonStr && jsonStr !== '[]') {
      const paths = JSON.parse(jsonStr);
      fabric.util.enlivenObjects(paths, (objects) => {
        objects.forEach((obj) => {
          obj.selectable = false;
          obj.evented = true;
          obj.perPixelTargetFind = true;
          obj.targetFindTolerance = 20;
          canvas.add(obj);
        });
        canvas.renderAll();
      });
    }

    document.getElementById('zoom-controls').classList.remove('hidden');
    
    if (!isReadOnly) {
      setupDrawingTools();
    } else {
      document.getElementById('btn-home').classList.remove('hidden');
      setupZoomAndPan(true);
    }
  }, { crossOrigin: 'anonymous' });
}

function setupZoomAndPan(isReadOnlyMode) {
  // Wheel Zoom
  canvas.on('mouse:wheel', function(opt) {
    var delta = opt.e.deltaY;
    var zoom = canvas.getZoom();
    zoom *= 0.999 ** delta;
    if (zoom > 20) zoom = 20;
    if (zoom < 0.1) zoom = 0.1;
    canvas.zoomToPoint({ x: opt.e.offsetX, y: opt.e.offsetY }, zoom);
    opt.e.preventDefault();
    opt.e.stopPropagation();
  });

  // Pan (Alt+Drag or Pan Tool)
  canvas.on('mouse:down', function(opt) {
    var evt = opt.e;
    const isPanTool = !isReadOnlyMode && document.getElementById('tool-pan').classList.contains('active');
    if (isReadOnlyMode || isPanTool || evt.altKey) {
      this.isDragging = true;
      this.selection = false;
      this.lastPosX = evt.clientX || (evt.touches && evt.touches[0].clientX);
      this.lastPosY = evt.clientY || (evt.touches && evt.touches[0].clientY);
    }
  });

  canvas.on('mouse:move', function(opt) {
    if (this.isDragging) {
      var e = opt.e;
      var clientX = e.clientX || (e.touches && e.touches[0].clientX);
      var clientY = e.clientY || (e.touches && e.touches[0].clientY);
      var vpt = this.viewportTransform;
      vpt[4] += clientX - this.lastPosX;
      vpt[5] += clientY - this.lastPosY;
      this.requestRenderAll();
      this.lastPosX = clientX;
      this.lastPosY = clientY;
    }
  });

  canvas.on('mouse:up', function(opt) {
    this.setViewportTransform(this.viewportTransform);
    this.isDragging = false;
    this.selection = false;
  });

  // Explicit Zoom Button Listeners
  const centerPoint = { x: canvas.width / 2, y: canvas.height / 2 };
  
  document.getElementById('btn-zoom-in').onclick = () => {
    let zoom = canvas.getZoom() * 1.2;
    if (zoom > 20) zoom = 20;
    canvas.zoomToPoint(centerPoint, zoom);
  };
  
  document.getElementById('btn-zoom-out').onclick = () => {
    let zoom = canvas.getZoom() / 1.2;
    if (zoom < 0.1) zoom = 0.1;
    canvas.zoomToPoint(centerPoint, zoom);
  };
  
  document.getElementById('btn-zoom-reset').onclick = () => {
    canvas.setViewportTransform(canvas.defaultVpt.slice());
    canvas.requestRenderAll();
  };
}

function setupDrawingTools() {
  document.getElementById('toolbar').classList.remove('hidden');
  document.getElementById('btn-share').classList.remove('hidden');
  document.getElementById('btn-home').classList.remove('hidden');
  
  const panBtn = document.getElementById('tool-pan');
  const brushBtn = document.getElementById('tool-brush');
  const eraserBtn = document.getElementById('tool-eraser');
  const colorPicker = document.getElementById('tool-color');
  const sizeSlider = document.getElementById('tool-size');
  const swatches = document.querySelectorAll('.swatch');
  
  setupZoomAndPan(false);
  
  // Brush Setup
  const pencilBrush = new fabric.PencilBrush(canvas);
  canvas.freeDrawingBrush = pencilBrush;
  canvas.freeDrawingBrush.color = colorPicker.value;
  canvas.freeDrawingBrush.width = parseInt(sizeSlider.value, 10);
  
  const setActiveTool = (btn) => {
    [panBtn, brushBtn, eraserBtn].forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    canvas.isDrawingMode = (btn === brushBtn);
  };

  panBtn.onclick = () => setActiveTool(panBtn);
  brushBtn.onclick = () => {
    setActiveTool(brushBtn);
    canvas.freeDrawingBrush.color = colorPicker.value;
    canvas.freeDrawingBrush.width = parseInt(sizeSlider.value, 10);
  };
  
  let isErasing = false;

  eraserBtn.onclick = () => { 
    setActiveTool(eraserBtn); 
    canvas.isDrawingMode = false;
    canvas.defaultCursor = 'cell';
  };
  
  canvas.on('mouse:down', (e) => {
    if (eraserBtn.classList.contains('active')) {
      isErasing = true;
      erasePathUnderMouse(e);
    }
  });
  
  canvas.on('mouse:move', (e) => {
    if (isErasing && eraserBtn.classList.contains('active')) {
      erasePathUnderMouse(e);
    }
  });
  
  canvas.on('mouse:up', () => {
    if (isErasing) {
      isErasing = false;
      saveDrawing();
    }
  });

  function erasePathUnderMouse(e) {
    if (!e.e) return;
    const target = canvas.findTarget(e.e, false);
    const bgImage = canvas.getObjects()[0];
    if (target && target !== bgImage) {
      canvas.remove(target);
      canvas.renderAll();
    }
  }

  // Color Swatch handling
  colorPicker.onchange = (e) => updateColor(e.target.value);
  
  swatches.forEach(sw => {
    sw.onclick = () => {
      updateColor(sw.dataset.color);
      colorPicker.value = sw.dataset.color;
    };
  });

  function updateColor(color) {
    if (canvas.freeDrawingBrush) canvas.freeDrawingBrush.color = color;
    if (!brushBtn.classList.contains('active')) brushBtn.click();
  }
  
  sizeSlider.onchange = (e) => {
    if (canvas.freeDrawingBrush) canvas.freeDrawingBrush.width = parseInt(e.target.value, 10);
  };
  
  document.getElementById('tool-clear').onclick = () => {
    const confirmMsg = i18next.t('tools.clear') + "?";
    if(confirm(confirmMsg)) {
      const objects = canvas.getObjects();
      for(let i=objects.length-1; i>0; i--) canvas.remove(objects[i]);
      canvas.renderAll();
      saveDrawing();
    }
  };
  
  // Undo / Redo
  document.getElementById('tool-undo').onclick = () => {
    if (historyIndex > 0) {
      historyIndex--;
      loadHistoryState(history[historyIndex]);
    }
  };
  
  document.getElementById('tool-redo').onclick = () => {
    if (historyIndex < history.length - 1) {
      historyIndex++;
      loadHistoryState(history[historyIndex]);
    }
  };

  function loadHistoryState(jsonStr) {
    isHistoryAction = true;
    const objects = canvas.getObjects();
    for (let i = objects.length - 1; i > 0; i--) canvas.remove(objects[i]);
    
    const paths = JSON.parse(jsonStr);
    fabric.util.enlivenObjects(paths, (newObjects) => {
      newObjects.forEach((obj) => {
        obj.selectable = false;
        obj.evented = true;
        obj.perPixelTargetFind = true;
        obj.targetFindTolerance = 20;
        canvas.add(obj);
      });
      canvas.renderAll();
      isHistoryAction = false;
      
      // Update backend silently
      fetch(`${API_BASE}/drawings/${currentDrawingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: jsonStr })
      });
    });
  }

  canvas.on('path:created', async (e) => {
    e.path.selectable = false;
    e.path.evented = true;
    e.path.perPixelTargetFind = true;
    e.path.targetFindTolerance = 20;
    
    if (!hasForked) await forkDrawing();
    saveDrawing();
  });

  document.getElementById('btn-share').onclick = () => {
    document.getElementById('share-modal').classList.remove('hidden');
    const base = window.location.origin;
    document.getElementById('readonly-link').value = `${base}/?view=${currentDrawingId}`;
    document.getElementById('copy-link').value = `${base}/?draw=${currentDrawingId}`;
  };
}

async function forkDrawing() {
  hasForked = true;
  try {
    const res = await fetch(`${API_BASE}/drawings/fork/${currentDrawingId}`, { method: 'POST' });
    const data = await res.json();
    if(data.error) throw new Error(data.error);
    
    currentDrawingId = data.newDrawingId;
    window.history.replaceState(null, '', `/?draw=${currentDrawingId}`);
  } catch (err) {
    console.error('Fork failed', err);
  }
}

async function saveDrawing() {
  const objects = canvas.getObjects();
  const pathsOnly = objects.slice(1);
  const jsonStr = JSON.stringify(pathsOnly);
  
  if (!isHistoryAction) {
    if (historyIndex === -1 || history[historyIndex] !== jsonStr) {
      history = history.slice(0, historyIndex + 1);
      history.push(jsonStr);
      if (history.length > 50) history.shift();
      historyIndex = history.length - 1;
    }
  }
  
  await fetch(`${API_BASE}/drawings/${currentDrawingId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: jsonStr })
  });
}
