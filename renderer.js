(() => {
  const {states, models, textures} = globalThis.ShowroomModels;
  const {items,scenes} = globalThis.ShowroomData;
  const radians = angle => angle * Math.PI / 180;
  const shortName = name => name.split('/').at(-1);
  const terrain = {
    ground: ['#889665','#80905e','#94a171','#768555'],
    earth: ['#77634d','#6a5a49','#7f6b55','#6e5c4a'],
    water: ['#438ca4','#4896ac','#539eb3','#3f829b'],
    leaves: ['#617b4b','#567047','#748651','#697f4e'],
    blossom: ['#c88387','#d99a9d','#bd767d','#e4aeac'],
    wood: ['#5c4636','#6b4e3b','#6a5141','#594536'],
    shade: ['#626855','#656c57','#626855','#626855'],
  };
  const materialNames = [...Object.keys(textures), ...Object.keys(terrain)];
  const atlasWidth = 512;
  const tile = 34;
  const columns = Math.floor(atlasWidth / tile);
  function tilePosition(name) {
    const index = materialNames.indexOf(name);
    if (index < 0) throw Error('Missing preview texture: ' + name);
    return [(index % columns) * tile + 1, Math.floor(index / columns) * tile + 1];
  }

  async function atlas() {
    const canvas = document.createElement('canvas');
    canvas.width = atlasWidth;
    canvas.height = 2 ** Math.ceil(Math.log2(Math.ceil(materialNames.length / columns) * tile));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    await Promise.all(Object.entries(textures).map(async ([texture, bytes]) => {
      const pic = new Image();
      pic.src = 'data:image/png;base64,' + bytes;
      await pic.decode();
      ctx.drawImage(pic, ...tilePosition(texture), 32, 32);
    }));
    for (const [name, colors] of Object.entries(terrain)) {
      const [x,y] = tilePosition(name);
      for (let a = 0; a < 32; a++) {
        for (let b = 0; b < 32; b++) {
          const pattern = ((a * 977 + b * 523 + a * b * 173) >>> 3) % 17;
          ctx.fillStyle = colors[pattern < 12 ? 0 : pattern < 14 ? 1 : pattern < 16 ? 2 : 3];
          ctx.fillRect(x+a, y+b, 1, 1);
        }
      }
    }
    return canvas;
  }

  function rotate(point, origin, axis, angle, rescale = false) {
    if (!angle) return point;
    const [a,b] = {x:[1,2],y:[2,0],z:[0,1]}[axis];
    const r = radians(angle);
    const c = Math.cos(r);
    const s = Math.sin(r);
    const q = point.slice();
    const x = q[a] - origin[a];
    const y = q[b] - origin[b];
    const scale = rescale ? 1/Math.cos(r) : 1;
    q[a] = origin[a] + (x*c - y*s)*scale;
    q[b] = origin[b] + (x*s + y*c)*scale;
    return q;
  }

  function resolveModel(name) {
    const model = models[name];
    if (model.parent?.startsWith('sakura_flamboyan:')) {
      const parent = resolveModel(shortName(model.parent));
      return {...parent, ...model, textures:{...parent.textures,...model.textures}};
    }
    if (model.elements) return model;
    const parent = shortName(model.parent);
    const faces = {};
    const slab = parent === 'slab' || parent === 'slab_top';
    for (const face of ['down','up','north','south','west','east']) {
      let texture;
      switch (parent) {
        case 'cube_all': texture = 'all'; break;
        case 'cube_column': texture = ['down','up'].includes(face) ? 'end' : 'side'; break;
        case 'cube_bottom_top':
        case 'slab':
        case 'slab_top': texture = {down:'bottom',up:'top'}[face] || 'side'; break;
        case 'cube': texture = face; break;
        default: throw Error('Unsupported model parent: ' + parent);
      }
      faces[face] = {texture:'#'+texture};
    }
    return {...model, elements:[{
      from:[0,parent === 'slab_top' ? 8 : 0,0],
      to:[16,slab && parent !== 'slab_top' ? 8 : 16,16],
      faces,
    }]};
  }

  const resolved = Object.fromEntries(Object.keys(models).map(name => [name, resolveModel(name)]));
  function resolveState(block, properties) {
    const state = states[block];
    const test = (key,value) => String(value).split('|').includes(String(properties[key] ?? ({facing:'north',type:'bottom',rotation:0}[key] ?? false)));
    if (state.variants) {
      const variants = Object.entries(state.variants);
      const match = variants.find(([selector]) => !selector || selector.split(',').every(pair => test(...pair.split('='))));
      return [(match || variants[0])[1]].flat().slice(0,1);
    }
    return state.multipart.filter(({when}) => !when || Object.entries(when).every(([key,value]) => test(key,value)))
      .flatMap(({apply}) => [apply].flat().slice(0,1));
  }

  function cuboid([x1,y1,z1],[x2,y2,z2]) {
    return {
      north: [[[x2,y2,z1],[x1,y2,z1],[x1,y1,z1],[x2,y1,z1]], [16-x2,16-y2,16-x1,16-y1], [0,0,-1]],
      south: [[[x1,y2,z2],[x2,y2,z2],[x2,y1,z2],[x1,y1,z2]], [x1,16-y2,x2,16-y1], [0,0,1]],
      east: [[[x2,y2,z2],[x2,y2,z1],[x2,y1,z1],[x2,y1,z2]], [16-z2,16-y2,16-z1,16-y1], [1,0,0]],
      west: [[[x1,y2,z1],[x1,y2,z2],[x1,y1,z2],[x1,y1,z1]], [z1,16-y2,z2,16-y1], [-1,0,0]],
      up: [[[x1,y2,z1],[x2,y2,z1],[x2,y2,z2],[x1,y2,z2]], [x1,z1,x2,z2], [0,1,0]],
      down: [[[x1,y1,z2],[x2,y1,z2],[x2,y1,z1],[x1,y1,z1]], [x1,16-z2,x2,16-z1], [0,-1,0]],
    };
  }

  const entries = ['', ...Object.keys(items)];
  function geometry(atlasHeight) {
    const vertices = [];
    const glass = [];
    function appendFace(points, normal, uv, rotation, tex, item, target = vertices) {
      const [x1,y1,x2,y2] = uv;
      const corners = [[x1,y1],[x2,y1],[x2,y2],[x1,y2]];
      const [tx,ty] = tilePosition(tex);
      const shade = Math.max(.55, .78 + normal[0]*.13 + normal[1]*.21 + normal[2]*.09);
      for (const i of [0,1,2,0,2,3]) {
        const [u,v] = corners[(i + rotation/90) % 4];
        target.push(...points[i],(tx+.5+u*31/16)/atlasWidth,(ty+.5+v*31/16)/atlasHeight,shade,entries.indexOf(item));
      }
    }
    function block(item, x,y,z, properties = {}, spin = 0, variant = 0) {
      const name = items[item].blocks[variant];
      for (const state of resolveState(name, properties)) {
        const model = resolved[shortName(state.model)];
        for (const element of model.elements) {
          const faces = cuboid(element.from,element.to);
          for (const [direction,face] of Object.entries(element.faces)) {
            const [points, uv, normal] = faces[direction];
            const moved = points.map(point => {
              const turn = element.rotation;
              if (turn) point = rotate(point,turn.origin,turn.axis,turn.angle,turn.rescale);
              point = rotate(point,[8,8,8],'y',-(state.y || 0) + spin);
              return [point[0]/16+x,point[1]/16+y,point[2]/16+z];
            });
            let texture = face.texture;
            while (typeof texture === 'string' && texture.startsWith('#')) texture = model.textures[texture.slice(1)];
            const sprite = typeof texture === 'string' ? texture : texture.sprite;
            const light = rotate(normal,[0,0,0],'y',-(state.y || 0) + spin);
            appendFace(moved,light,face.uv || uv,face.rotation || 0,shortName(sprite),item,texture.force_translucent ? glass : vertices);
          }
        }
      }
    }
    function box(x,y,z,dx,dy,dz,tex, item = '') {
      for (const [points,,normal] of Object.values(cuboid([x,y,z],[x+dx,y+dy,z+dz]))) {
        appendFace(points,normal,[0,0,16,16],0,tex,item);
      }
    }
    return {vertices,glass,block,box};
  }

  function tree(box,x,z,pink) {
    box(x+.35,1,z+.38,.32,1.8,.28,'wood');
    const texture = pink ? 'blossom' : 'leaves';
    box(x-.2,2.5,z-.05,1.4,.58,1.13,texture);
    box(x+.06,3.08,z+.15,.93,.44,.75,texture);
    box(x+.8,2.27,z+.12,.49,.43,.6,texture);
  }

  function shopDoor(block,x,y,z) {
    block('SH-001',x,y,z,{facing:'south',half:'lower',hinge:'left',open:false});
    block('SH-001',x,y+1,z,{facing:'south',half:'upper',hinge:'left',open:false});
  }

  function vendingCabinet(block,id,x,y,z,state = 0) {
    block(id,x,y,z,{facing:'south',half:'lower',dispensing:state === 2});
    block(id,x,y+1,z,{facing:'south',half:'upper',stock:state === 1 ? 0 : 7});
  }

  const growthAges = {'CR-001':[0,1,2,3,4,5],'CR-002':[0,2,5,7],'CJ-002':[0,2,4,7],'CJ-001':[0,2,5,7],'CR-003':[0,2,4,7],'CR-004':[0,2,4,7],'CJ-003':[0,2,4,7],'CJ-004':[0,2,4,7]};
  const kitchenPhases = {
    'CJ-008':['empty','water','cooking','ready'],
    'CJ-009':['empty','prep','simmering','ready'],
  };

  function plantain(block,x,y,z,age) {
    const facing = 'south';
    block('CR-001',x,y,z,{age,half:'lower',facing});
    block('CR-001',x,y+1,z,{age,half:'upper',facing});
  }

  function sceneGeometry(scene, changed, add) {
    const {block,box} = add;
    if (scene === 'shops') {
      const vending = items['SH-012'];
      const shift = vending ? .66 : 0;
      box(-2.9-shift,-.25,-1,5.8+2*shift,.25,3.6,'wood');
      shopDoor(block,-2.55-shift,0,-.15);
      block('SH-002',-1.23-shift,0,-.15);
      block('SH-003',.09-shift,0,-.15);
      block('SH-006',1.41-shift,0,-.15);
      if (vending) vendingCabinet(block,'SH-012',2.73-shift,0,-.15);
      return;
    }
    if (scene === 'vending') {
      const spacing = 1.4;
      const width = spacing * scenes.vending.items.length;
      box(-width/2,-.22,-.85,width,.22,2.5,'wood');
      scenes.vending.items.forEach((id,index) => vendingCabinet(block,id,(index+.5)*spacing-width/2-.5,0,-.35));
      return;
    }
    const selected = scenes[scene]?.selected;
    if (kitchenPhases[selected]) {
      box(-2.7,-.28,-.8,5.4,.28,1.7,'wood');
      kitchenPhases[selected].forEach((phase,index) => block(selected,-2.38+index*1.25,0,-.5,{facing:'south',phase}));
      return;
    }
    const plant = selected;
    if (scene === 'plantain') {
      box(-3.35,-.28,-2.25,6.7,.28,4.5,'earth');
      growthAges[plant].forEach((age,index) => plantain(block,-2.6+(index%3)*2.1,0,index < 3 ? .95 : -1.65,age));
      return;
    }
    if (growthAges[plant]) {
      box(-2.7,-.28,-.8,5.4,.28,1.7,'earth');
      if (scene === 'rice') box(-2.65,0,-.75,5.3,.035,1.6,'water');
      growthAges[plant].forEach((age,index) => block(plant,-2.38+index*1.25,0,-.5,{age}));
      return;
    }
    const canal = scene === 'canal';
    const puerto = scene === 'puerto';
    const road = puerto ? 'RP-001' : 'RJ-001';
    const slab = puerto || canal ? 'RD-001' : 'RJ-019';
    box(-5,-1.35,-3,10,.3,8,'shade');
    for (let x=-5; x<5; x++) {
      for (let z=-3; z<5; z++) {
        const water = canal && z >= -1 && z <= 1;
        box(x,-1.05,z,1,water ? .28 : 1.05,1,'earth');
        if (water) {
          block('RJ-023',x,-.76,z);
          if (!changed) box(x,.48,z,1,.025,1,'water');
        } else if (z === 4 || z === -3) {
          box(x,0,z,1,1,1,'ground');
        } else if (canal && z === -2) {
          block(x % 2 === 0 ? 'RJ-021' : 'RJ-020',x,0,z);
          block('RJ-022',x,1,z);
        } else if (z === 3 || z === -2) {
          block(road,x,0,z);
          block(slab,x,1,z);
        } else {
          let surface = road;
          if (!canal && x === 1) surface = puerto ? 'RD-005' : 'RJ-009';
          else if (!canal && z === 0) surface = puerto ? 'RP-002' : 'RJ-003';
          else if (z === 2 && canal) surface = 'RJ-001';
          else if (z === 2) surface = puerto ? 'RP-003' : 'RJ-002';
          else if (!canal && x === -4 && z === -1) surface = puerto ? 'RD-006' : 'RJ-004';
          block(surface,x,0,z,{},surface === 'RJ-009' || surface === 'RJ-004' ? 0 : 90,
            puerto && ['RD-005','RD-006'].includes(surface) ? 1 : 0);
          if (canal && z === 2) block(x === -3 ? 'RJ-025' : 'RJ-024',x,.26,1,{},90);
        }
      }
      if (canal && x !== 0 && x !== 1) block('RJ-027',x,1.5,2,{west:x !== 2 && x !== -5,east:x !== -1 && x !== 4});
      if (canal) block('RJ-019',x,1.05,-3,{west:x > -5,east:x < 4});
    }
    if (canal) {
      for (let z=-1; z<=2; z++) {
        for (let x=0; x<=1; x++) block('RJ-026',x,1,z);
        block('RJ-028',0,1.5,z,{north:z > -1,south:z < 2},0);
        block('RJ-028',1,1.5,z,{north:z > -1,south:z < 2},0);
      }
      tree(box,-3,-3,true);
      tree(box,3,4,false);
    } else {
      block('RD-003',1,1,2,{},180);
      block('RD-002',2,1,2,{},180);
      block(puerto ? 'RP-005' : 'RJ-005',2,1,-2,{facing:'south',lowered_base:true});
      block('RD-007',-2,1.5,-2,{lit:changed});
      block('RD-007',3,1.5,3,{lit:changed});
      if (puerto) {
        for (let x=-4; x<-1; x++) block('RD-020',x,1.5,3,{east:x < -2,west:x > -4});
        block('RD-013',-4,1.5,-2);
      }
      tree(box,-4,-3,!puerto);
      tree(box,4,-3,false);
      tree(box,-4,4,false);
    }
  }

  const vendingStates = ['Stocked indicators','Sold-out indicators','Pickup flap open'];
  const demonstrations = {
    'CJ-001': ['Sprout','Stalk growth','Seed heads','Ripe golden rice'],
    'CJ-002': ['Seedling','Young bush','Trimmed canopy','Bright shoots ready to pick'],
    'CJ-003': ['Seedling','Young leaves','Root forming','Ripe daikon'],
    'CJ-004': ['Seedling','Young blades','White shanks forming','Ready to pick'],
    'CJ-008': ['Empty','Filled · blue','Cooking · amber','Ready · green'],
    'CJ-009': ['Empty','Filled','Simmering','Ready to serve'],
    'CR-001': ['Shoot','Young plant','Mature plant','Purple blossom','Green bunch','Ripe yellow bunch'],
    'CR-002': ['Seedling','Leafy shrub','Green cherries','Ripe cherries'],
    'CR-003': ['Seedling','Young plant','Yellow flowers','Ripe pods'],
    'CR-004': ['Seedling','Young leaves','Growing rosette','Ready to harvest'],
    'EP-005': ['Empty','1 bucket','2 buckets','3 buckets','4 buckets'],
    'EP-006': ['Empty','2 buckets','4 buckets','6 buckets','8 buckets'],
    'RD-001': ['Bottom slab','Top slab','Double slab'],
    'RJ-019': ['Bottom slab','Top slab','Double slab'],
    'RJ-026': ['Bottom slab','Top slab','Double slab'],
    'RD-007': ['Unlit','Lit'],
    'RD-011': ['Post','Glazed screen','Canopy panel'],
    'SH-012': vendingStates,
    'SH-013': vendingStates,
    'SH-014': vendingStates,
    'SH-015': vendingStates,
    'SH-016': ['Closed','Raised'],
    'RJ-024': ['Dry gutter','Water in gutter'],
    'RJ-025': ['Grate only','Above gutter','Above water'],
    'RJ-004': ['止','ま','れ'],
    'RD-005': ['Japanese asphalt','Puerto Rican asphalt'],
    'RD-006': ['Japanese asphalt','Puerto Rican asphalt'],
    'RJ-005': ['Full-block base','Lower-slab base'],
    'RP-005': ['Full-block base','Lower-slab base'],
    'RD-019': ['Post only','Straight connection','Corner connection'],
    'RD-020': ['Post only','Straight connection','Corner connection'],
    'RJ-027': ['Post only','Straight connection','Corner connection'],
    'RJ-028': ['Post only','Straight connection','Corner connection'],
  };
  function itemGeometry(id, state, {block,box}) {
    if (id === 'CR-001') {
      plantain(block,-.5,-.4,-.5,growthAges[id][state]);
      return;
    }
    if (kitchenPhases[id]) {
      block(id,-.5,0,-.5,{facing:'south',phase:kitchenPhases[id][state]});
      return;
    }
    if (demonstrations[id] === vendingStates) {
      vendingCabinet(block,id,-.5,-.38,-.5,state);
      return;
    }
    if (growthAges[id]) {
      block(id,-.5,0,-.5,{age:growthAges[id][state]});
      return;
    }
    if (id === 'SH-001') {
      shopDoor(block,-.5,-.38,-.5);
      return;
    }
    if (id === 'SH-016') {
      block(id,-.5,0,-.5,{facing:'south',open:state === 1,top:true,left_rail:true,right_rail:true});
      return;
    }
    if (id === 'EP-005') {
      block(id,-.5,0,-.5,{facing:'south',water:state*3});
      return;
    }
    if (id === 'EP-006') {
      block(id,-.5,0,0,{facing:'south',water:state*6,rear:false});
      block(id,-.5,0,-1,{facing:'south',rear:true});
      return;
    }
    const connected = ['RD-019','RD-020','RJ-027','RJ-028'].includes(id);
    const properties = {
      type: ['bottom','top','double'][state] || 'bottom',
      lit: Boolean(state),
      lowered_base: Boolean(state),
      north: connected && state > 0,
      south: connected && state === 1,
      east: connected && state === 2,
      facing: ['RJ-005','RP-005','RD-010','RD-011','RD-012'].includes(id) ? 'south' : 'north',
      base: id === 'RD-011',
      top: id === 'RD-011',
    };
    if (id === 'RJ-025' && state > 0) block('RJ-024',-.5,0,-.5);
    if ((id === 'RJ-025' && state === 2) || (id === 'RJ-024' && state === 1)) {
      box(-.31,.37,-.5,.62,.01,1,'water');
    }
    const variant = items[id].blocks.length > 1 ? state : 0;
    const lift = id === 'RD-011' && variant === 2 ? .45 : 0;
    block(id,-.5,lift,-.5,properties,0,variant);
  }

  const vertexShader = `
    attribute vec3 point;
    attribute vec2 uv;
    attribute float shade;
    attribute float entry;
    uniform vec3 right, up, front, target;
    uniform vec2 scale;
    varying vec2 texCoord;
    varying float brightness, entryId;
    void main() {
      vec3 d = point - target;
      gl_Position = vec4(dot(d,right)*scale.x, dot(d,up)*scale.y, -dot(d,front)/30.0, 1.0);
      texCoord = uv;
      brightness = shade;
      entryId = entry;
    }`;
  const fragmentShader = `
    precision mediump float;
    uniform sampler2D image;
    uniform float night, selected;
    uniform bool picking, translucent;
    varying vec2 texCoord;
    varying float brightness, entryId;
    void main() {
      vec4 texel = texture2D(image,texCoord);
      float opacity = translucent ? texel.a : 1.0;
      if (texel.a < (translucent ? .01 : .48)) discard;
      if (picking) {
        gl_FragColor = vec4(entryId/255.0,0.0,0.0,1.0);
      } else {
        vec3 tint = mix(vec3(1.0),vec3(.52,.62,.86),night);
        float highlight = selected > .0 && abs(entryId-selected) < .5 ? .10 : .0;
        gl_FragColor = vec4((texel.rgb * brightness * tint + vec3(highlight,highlight*.8,highlight*.4)) * opacity,opacity);
      }
    }`;

  async function create(canvas) {
    const gl = canvas.getContext('webgl',{alpha:true, antialias:true, premultipliedAlpha:true});
    if (!gl) throw Error('WebGL unavailable');
    const sheet = await atlas();
    const program = gl.createProgram();
    for (const [kind,source] of [[gl.VERTEX_SHADER,vertexShader],[gl.FRAGMENT_SHADER,fragmentShader]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.clearColor(0,0,0,0);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.DITHER);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for (const [attribute,size,offset] of [['point',3,0],['uv',2,3],['shade',1,5],['entry',1,6]]) {
      const location = gl.getAttribLocation(program,attribute);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,28,offset*4);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    const uniforms = Object.fromEntries(['right','up','front','target','scale','night','selected','picking','translucent']
      .map(name => [name,gl.getUniformLocation(program,name)]));

    let count = 0;
    let glassCount = 0;
    let mode = 'scene';
    let selected = '';
    let night = false;
    let yaw, pitch, zoom;
    function render(picking = false) {
      if (canvas.hidden) return;
      const ratio = Math.min(2,devicePixelRatio);
      const width = Math.max(1,Math.round(canvas.clientWidth*ratio));
      const height = Math.max(1,Math.round(canvas.clientHeight*ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const aspect = width / height;
      const inspect = mode === 'item';
      const span = (inspect ? 1.18 : 5.65) / zoom;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const p = Math.cos(pitch), q = Math.sin(pitch);
      gl.viewport(0,0,width,height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(uniforms.right,c,0,-s);
      gl.uniform3f(uniforms.up,-s*q,p,-c*q);
      gl.uniform3f(uniforms.front,s*p,q,c*p);
      gl.uniform3f(uniforms.target,0,inspect ? .62 : .45,inspect ? 0 : .8);
      gl.uniform2f(uniforms.scale,1/(span*aspect),1/span);
      gl.uniform1f(uniforms.night,night ? 1 : 0);
      gl.uniform1f(uniforms.selected,inspect ? 0 : entries.indexOf(selected));
      gl.uniform1i(uniforms.picking,picking ? 1 : 0);
      gl.uniform1i(uniforms.translucent,0);
      gl.drawArrays(gl.TRIANGLES,0,count);
      if (glassCount && !picking) {
        gl.uniform1i(uniforms.translucent,1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.CULL_FACE);
        gl.frontFace(gl.CW);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES,count,glassCount);
        gl.depthMask(true);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
      }
    }
    function reset() {
      yaw = mode === 'item' ? .62 : .65;
      pitch = .59;
      zoom = 1;
      render();
    }
    function update(nextMode, scene, item, state, resetView) {
      mode = nextMode;
      selected = item;
      night = mode === 'scene' && scene !== 'canal' && state === 1;
      const add = geometry(sheet.height);
      if (mode === 'item') itemGeometry(item,state,add);
      else sceneGeometry(scene,state,add);
      count = add.vertices.length / 7;
      glassCount = add.glass.length / 7;
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(add.vertices.concat(add.glass)),gl.STATIC_DRAW);
      if (resetView || yaw === undefined) reset();
      else render();
    }
    function change(dx, dy, step = 0) {
      yaw += dx;
      pitch = Math.max(-.42,Math.min(1.35,pitch+dy));
      zoom = Math.max(.54,Math.min(2.65,zoom*Math.exp(step)));
      render();
    }
    function pick(x,y) {
      const bounds = canvas.getBoundingClientRect();
      const pixel = new Uint8Array(4);
      render(true);
      gl.readPixels(Math.floor((x-bounds.left)*canvas.width/bounds.width),
        Math.floor((bounds.bottom-y)*canvas.height/bounds.height),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      render();
      return entries[pixel[0]];
    }
    new ResizeObserver(() => render()).observe(canvas);
    return {update, reset, change, pick};
  }
  globalThis.BlockRenderer = {create, demonstrations};
})();
