import { InferenceSession, Tensor } from 'onnxruntime-node';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const models = new Map();
async function predict(name, image, width, height) {
  if (!models.has(name)) {
    const url = new URL('../../models/' + name + '_detection.onnx', import.meta.url);
    models.set(name, InferenceSession.create(fileURLToPath(url), { intraOpNumThreads: 2 }));
  }
  const session = await models.get(name);
  const pixels = await image.resize(width, height, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const size = width * height;
  const input = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) {
    input[i] = pixels[i*3+2];
    input[i+size] = pixels[i*3+1];
    input[i+size*2] = pixels[i*3];
  }
  return session.run({ input: new Tensor('float32', input, [1,3,height,width]) });
}

function faces(out, add) {
  for (const stride of [8,16,32]) {
    const cls = out['cls_'+stride].data;
    const obj = out['obj_'+stride].data;
    const box = out['bbox_'+stride].data;
    const grid = 640 / stride;
    for (let i=0; i<cls.length; i++) {
      const score = Math.sqrt(cls[i]*Math.max(0,obj[i]));
      if (score < 0.6) continue;
      const x = (i%grid + box[i*4]) / grid;
      const y = (Math.floor(i/grid) + box[i*4+1]) / grid;
      const w = Math.exp(box[i*4+2]) / grid;
      const h = Math.exp(box[i*4+3]) / grid;
      add('face',score,[x-w*.65,y-h*.68,x+w*.65,y+h*.62]);
    }
  }
}

// OpenCV LPD YuNet has four anchor levels and predicts four plate corners.
function plates({loc,conf,iou}, add) {
  let i = 0;
  for (const [step, sizes] of [[8,[10,16,24]],[16,[32,48]],[32,[64,96]],[64,[128,192,256]]]) {
    for (let y=0; y<Math.floor(240/step); y++) {
      for (let x=0; x<320/step; x++) {
        for (const size of sizes) {
          const k = i++;
          const score = Math.sqrt(conf.data[2*k+1]*Math.min(1,Math.max(0,iou.data[k])));
          if (score < 0.52) continue;
          const corners = [4,6,10,12];
          const xs = corners.map(j => ((x+.5)*step + loc.data[14*k+j]*size*.1)/320);
          const ys = corners.map(j => ((y+.5)*step + loc.data[14*k+j+1]*size*.1)/240);
          add('plate',score,[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]);
        }
      }
    }
  }
}

function overlaps(a,b) {
  const area = r => (r[2]-r[0])*(r[3]-r[1]);
  const intersection = [0,1].reduce((n,j) =>
    n*Math.max(0, Math.min(a[j+2],b[j+2])-Math.max(a[j],b[j])),1);
  return intersection > .45*Math.min(area(a),area(b));
}

export async function detect(image) {
  const { data, info: {width,height} } = await sharp(image, {limitInputPixels:64000000})
    .rotate().resize(1600,1600,{fit:'inside',withoutEnlargement:true}).png().toBuffer({resolveWithObject:true});
  const regions = [];
  const tiles = [[0,0,width,height]];
  const w = Math.ceil(width*.6), h = Math.ceil(height*.6);
  if (Math.max(width,height) >= 480) {
    for (const x of [0,width-w]) for (const y of [0,height-h]) tiles.push([x,y,w,h]);
  }
  for (const [left,top,tw,th] of tiles) {
    const tile = sharp(data).extract({left,top,width:tw,height:th});
    function add(kind,score,coords) {
      // Convert normalized tile coordinates to the centered 672px blur canvas.
      const box = coords.map((v,i) => {
        const pos = i%2 ? top+v*th-height/2 : left+v*tw-width/2;
        return 336 + pos*672/Math.max(width,height);
      });
      // Weak plate predictions spanning most of the frame and extending well
      // beyond its edges can mask an entire background object. Keep strong
      // detections and small edge plates, including those from overlapping tiles.
      if (kind === 'plate' && score < 0.7 && box[2] - box[0] > 0.8 * 672 &&
          (box[0] < -0.1 * 672 || box[2] > 1.1 * 672)) return;
      if (box[2]>box[0] && box[3]>box[1]) regions.push({kind,score,box});
    }
    faces(await predict('face',tile.clone(),640,640),add);
    plates(await predict('license_plate',tile.clone(),320,240),add);
  }
  const kept = [];
  for (const item of regions.sort((a,b)=>b.score-a.score)) {
    const match = kept.find(r => r.kind===item.kind && overlaps(r.box,item.box));
    if (!match) kept.push(item);
    else match.box = match.box.map((v,i) => i<2 ? Math.min(v,item.box[i]) : Math.max(v,item.box[i]));
  }
  if (kept.length>64) throw new Error('Too many regions for automatic review');
  return kept;
}

export async function releaseDetectors() {
  for (const model of models.values()) await (await model).release();
  models.clear();
}
