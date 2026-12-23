(() => {
  const root = document.querySelector('[data-showroom]');
  if (!root) return;
  const {items,scenes} = globalThis.ShowroomData;
  const $ = name => root.querySelector('[data-' + name + ']');
  const allowed = root.dataset.set.split(',');
  const canvas = $('canvas');
  const load = $('load');
  const photo = $('stage-photo');
  const modeButton = $('mode');
  const state = $('state');
  const pieceList = $('pieces');
  let scene = root.dataset.start;
  let current = scenes[scene].selected;
  let itemMode = false;
  let option = 0;
  let sceneOption = 0;
  let renderer;
  let loadPromise;
  let failed = false;

  function element(name) {
    return document.createElement(name);
  }
  function buildPieces() {
    const ids = scenes[scene].items;
    pieceList.replaceChildren(...ids.map(id => {
      const button = element('button');
      button.type = 'button';
      button.dataset.piece = id;
      const code = element('small');
      code.textContent = id;
      button.append(code, items[id].title);
      return button;
    }));
  }
  function draw(reset = false) {
    const item = items[current];
    const example = scenes[scene];
    root.dataset.sceneKind = scene;
    const havePreview = Boolean(renderer);
    const viewingNight = !itemMode && scene !== 'canal' && sceneOption === 1 && havePreview;
    $('scene-title').textContent = itemMode ? 'Block inspection' : example.title;
    modeButton.textContent = itemMode ? 'Back to scene' : 'Inspect block';
    modeButton.setAttribute('aria-pressed',itemMode);
    $('item-label').textContent = current + ' · ' + item.region;
    $('item-title').textContent = item.title;
    $('item-copy').textContent = item.description || 'Rotate the model to inspect the texture and shape.';
    $('item-photo').href = 'gallery.html#' + current;
    $('item-photo').hidden = !item.photo;
    $('item-catalog').href = 'catalog.html#' + current;
    const states = itemMode ? globalThis.BlockRenderer?.demonstrations[current] : example.action;
    state.disabled = !states || states.length < 2 || failed;
    $('state-label').textContent = itemMode ? (item.stateLabel || 'Block state') : 'Scene state';
    state.replaceChildren(...(states || ['Default']).map((label,index) => new Option(label,index)));
    state.value = String(itemMode ? option : sceneOption);
    $('state-note').textContent = itemMode ? (states ? 'Choose a state to compare the model.' : 'Drag to view the block from different angles.') : example.summary;
    const id = itemMode && item.photo ? current : example.photo;
    photo.src = id+'.png';
    photo.alt = (itemMode && item.photo ? item.title : example.title) + ' in Minecraft';
    const showModel = havePreview && !failed;
    canvas.hidden = !showModel;
    photo.hidden = showModel;
    $('camera').hidden = !showModel;
    load.hidden = showModel || failed;
    load.firstChild.textContent = load.disabled ? 'Loading 3D… ' : itemMode ? 'Open 3D block ' : 'Open 3D scene ';
    $('hint').textContent = showModel ? 'Drag to orbit · Scroll to zoom' : 'In-game screenshot';
    canvas.parentElement.dataset.light = viewingNight ? 'night' : 'day';
    for (const button of root.querySelectorAll('[data-scene]')) {
      button.setAttribute('aria-pressed',button.dataset.scene === scene);
    }
    for (const button of pieceList.children) button.setAttribute('aria-pressed',button.dataset.piece === current);
    if (showModel) renderer.update(itemMode ? 'item' : 'scene',scene,current,itemMode ? option : sceneOption,reset);
  }
  function script(src) {
    return new Promise((resolve,reject) => {
      const tag = element('script');
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = reject;
      document.head.append(tag);
    });
  }
  function unavailable() {
    failed = true;
    renderer = null;
    $('error').textContent = '3D is unavailable in this browser. You can still browse the in-game photos and catalog.';
    $('error').hidden = false;
    draw();
  }
  function open3D() {
    if (loadPromise || failed) return loadPromise;
    load.disabled = true;
    load.textContent = 'Loading 3D… ';
    loadPromise = (async () => {
      try {
        await script('models.js?v=12');
        await script('renderer.js?v=12');
        renderer = await globalThis.BlockRenderer.create(canvas);
        draw(true);
      } catch (error) {
        console.error(error);
        unavailable();
      }
    })();
    return loadPromise;
  }
  function setScene(next) {
    scene = next;
    current = scenes[scene].selected;
    itemMode = false;
    sceneOption = 0;
    option = 0;
    if (location.hash) history.replaceState(null,'',location.pathname+location.search);
    buildPieces();
    draw(true);
  }
  function selectItem(id, inspect, writeHash = true) {
    if (!items[id]) return;
    if (!scenes[scene].items.includes(id) && allowed.length > 1) {
      scene = allowed.find(key => scenes[key].items.includes(id)) || scene;
      sceneOption = 0;
      buildPieces();
    }
    const reset = itemMode !== inspect || (itemMode && current !== id);
    current = id;
    itemMode = inspect;
    option = 0;
    if (writeHash) history.replaceState(null,'','#'+id);
    draw(reset);
  }
  root.addEventListener('click', event => {
    const sceneButton = event.target.closest('[data-scene]');
    const piece = event.target.closest('[data-piece]');
    const view = event.target.closest('[data-view]');
    if (sceneButton) setScene(sceneButton.dataset.scene);
    if (piece) selectItem(piece.dataset.piece,true);
    if (view) changeView(view.dataset.view);
  });
  document.querySelector('.asset-rows')?.addEventListener('click', event => {
    const link = event.target.closest('[data-pick]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectItem(link.dataset.pick,true);
    root.scrollIntoView({block:'start'});
    modeButton.focus({preventScroll:true});
  });
  modeButton.addEventListener('click', () => {
    itemMode = !itemMode;
    option = 0;
    draw(true);
  });
  state.addEventListener('change', () => {
    const value = Number(state.value);
    if (itemMode) option = value;
    else sceneOption = value;
    if (!renderer) open3D();
    draw();
  });
  load.addEventListener('click',async () => {
    await open3D();
    if (renderer) canvas.focus({preventScroll:true});
  });
  canvas.addEventListener('webglcontextlost', unavailable);
  function changeView(view) {
    const delta = {
      left:[-.27,0], right:[.27,0], up:[0,.19], down:[0,-.19],
      in:[0,0,.17], out:[0,0,-.17],
    }[view];
    if (delta) renderer?.change(...delta);
    else renderer?.reset();
  }
  canvas.addEventListener('keydown',event => {
    const action = {
      ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
      '+':'in','=':'in','-':'out',Home:'reset',
    }[event.key];
    if (!action) return;
    event.preventDefault();
    changeView(action);
  });
  canvas.addEventListener('wheel',event => {
    event.preventDefault();
    renderer?.change(0,0,Math.sign(event.deltaY)*-.12);
  },{passive:false});
  let drag;
  canvas.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = {x:event.clientX,y:event.clientY,travel:0};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event => {
    if (!event.isPrimary || !drag) return;
    const dx = event.clientX-drag.x;
    const dy = event.clientY-drag.y;
    drag.travel += Math.abs(dx)+Math.abs(dy);
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.travel > 4) renderer?.change(-dx*.009,dy*.009);
  });
  canvas.addEventListener('pointerup',event => {
    if (!event.isPrimary || !drag) return;
    if (drag.travel <= 4 && !itemMode) {
      const id = renderer?.pick(event.clientX,event.clientY);
      if (id) selectItem(id,false);
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel',() => {drag = null;});
  function selectFragment() {
    const id = location.hash.slice(1);
    if (!items[id]) return;
    selectItem(id,true,false);
    root.scrollIntoView({block:'start'});
  }
  buildPieces();
  draw(true);
  if (location.hash) window.addEventListener('load',selectFragment,{once:true});
  window.addEventListener('hashchange',selectFragment);
  if (!matchMedia('(max-width: 760px), (pointer: coarse)').matches) open3D();
})();
