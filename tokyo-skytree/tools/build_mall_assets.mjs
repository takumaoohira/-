// 館内（第5版）用の素材を作る：Poly Haven（CC0）のモデル・テクスチャを取得し、三角形数と画像を減らしてまとめる。
// 使い方：npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp したフォルダで
//   node build_mall_assets.mjs <作業フォルダ> <出力フォルダ data/mall>
import fs from 'fs';import path from 'path';import {createRequire} from 'module';import {pathToFileURL} from 'url';
const [,,WORK,OUT]=process.argv;const rq=createRequire(path.resolve(WORK,'x.js'));const imp=n=>import(pathToFileURL(rq.resolve(n)));
const {NodeIO}=rq('@gltf-transform/core'),F=rq('@gltf-transform/functions'),{ALL_EXTENSIONS}=rq('@gltf-transform/extensions'),{MeshoptSimplifier}=await imp('meshoptimizer');const sharp=rq('sharp');
await MeshoptSimplifier.ready;
// 名前: [目標三角形数, 画像の一辺, 分割するか]
const MODELS={food_apple_01:[260,256],lemon:[220,256],food_pears_asian_01:[260,256,1],food_pomegranate_01:[260,256],sweet_potato:[180,256],croissant:[420,256],carrot_cake:[700,256],strawberry_chocolate_cake:[1500,512],hamburger_buns:[260,256,1],
 tea_set_01:[1200,256,1],antique_ceramic_vase_01:[700,512],ceramic_vase_01:[420,256],ceramic_vase_02:[420,256],ceramic_vase_04:[500,256],wooden_bowl_02:[500,256],jug_01:[700,256],concrete_cat_statue:[1200,256],wicker_basket_01:[1500,256],throw_pillows_01:[500,256,1],
 book_encyclopedia_set_01:[1400,512],wooden_lantern_01:[1600,256],Camera_01:[2200,512],wine_bottles_01:[420,256,1],fishermans_hat:[900,256],horse_statue_01:[1800,256],modern_arm_chair_01:[1800,512],round_wooden_table_01:[1100,256],wooden_stool_01:[900,256],bar_chair_round_01:[1400,256],
 coffee_table_round_01:[900,256],CashRegister_01:[2600,512],steel_frame_shelves_01:[1500,256],wooden_display_shelves_01:[1500,256],modern_ceiling_lamp_01:[900,256],planter_box_02:[1000,512],potted_plant_01:[9000,512],potted_plant_02:[8000,512],potted_plant_04:[2500,256],pachira_aquatica_01:[12000,512,1],
 standing_chalkboard_01:[700,256],rubber_duck_toy:[500,256],wooden_crate_02:[900,256],dining_chair_02:[1800,256]};
const TEX={terrazzo_tiles:1024,marble_01:1024,oak_veneer_01:1024,american_walnut_veneer:1024,wood_floor:1024,laminate_floor_02:1024,plank_flooring_04:1024,beige_wall_001:512,long_white_tiles:1024,granite_tile:1024,denim_fabric:512,brown_leather:512,japanese_stone_wall:1024,quatrefoil_jacquard_fabric:512};
const UA={headers:{'User-Agent':'mall-asset-builder/1.0'}};
async function dl(url,f){if(fs.existsSync(f))return;fs.mkdirSync(path.dirname(f),{recursive:true});for(let i=0;i<4;i++){try{const r=await fetch(url,UA);if(!r.ok)throw new Error(r.status);fs.writeFileSync(f,Buffer.from(await r.arrayBuffer()));return;}catch(e){if(i===3)throw new Error(url+' '+e.message);await new Promise(r=>setTimeout(r,1500));}}}
const api=async n=>{const f=path.join(WORK,'api',n+'.json');await dl('https://api.polyhaven.com/files/'+n,f);return JSON.parse(fs.readFileSync(f));};
fs.mkdirSync(OUT,{recursive:true});
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const out={credit:'Poly Haven (polyhaven.com) CC0',models:{}};
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
for(const n in TEX){const a=await api(n),s=TEX[n];for(const [k,s2,q] of [['Diffuse',s,80],['nor_gl',s,82],['arm',s/2,78]]){const f=path.join(WORK,'tex',n+'_'+k+'.jpg');await dl(a[k]['1k'].jpg.url,f);await sharp(f).resize(s2,s2).webp({quality:q}).toFile(path.join(OUT,`t_${n}_${{Diffuse:'c',nor_gl:'n',arm:'r'}[k]}.webp`));}}
for(const n in MODELS){const [T,S,split]=MODELS[n],a=(await api(n)).gltf['1k'].gltf,d=path.join(WORK,'m',n),g=path.join(d,n+'.gltf');await dl(a.url,g);for(const k in a.include)await dl(a.include[k].url,path.join(d,k));
  const doc=await io.read(g);await doc.transform(F.dedup(),F.flatten());
  const mats=doc.getRoot().listMaterials(),mi=new Map();const M=[];
  for(const m of mats){const id=M.length;mi.set(m,id);const e={c:m.getBaseColorFactor(),r:m.getRoughnessFactor(),m:m.getMetallicFactor(),a:m.getAlphaMode()!=='OPAQUE',ds:m.getDoubleSided()};
    for(const [k,t,s] of [['tc',m.getBaseColorTexture(),S],['tn',m.getNormalTexture(),S],['tr',m.getMetallicRoughnessTexture(),S/2]])if(t){const f=`m_${n}_${id}_${k}.webp`;await sharp(Buffer.from(t.getImage())).resize(s,s).webp({quality:k==='tn'?80:78}).toFile(path.join(OUT,f));e[k]=f;}
    M.push(e);}
  const nodes=doc.getRoot().getDefaultScene().listChildren().filter(x=>x.getMesh());
  const groups=split?nodes.map(x=>[x]):[nodes];const res=[];
  for(const G of groups){const by=new Map();let tot=0;
    for(const nd of G){const mw=nd.getWorldMatrix();for(const p of nd.getMesh().listPrimitives()){const P=p.getAttribute('POSITION').getArray(),N=p.getAttribute('NORMAL').getArray(),U=p.getAttribute('TEXCOORD_0')?.getArray(),I=p.getIndices().getArray();const id=mi.get(p.getMaterial());let o=by.get(id);if(!o)by.set(id,o={p:[],n:[],u:[],i:[]});const b=o.p.length/3;
      for(let i=0;i<P.length;i+=3){const [x,y,z]=[P[i],P[i+1],P[i+2]];for(let r=0;r<3;r++)o.p.push(mw[r]*x+mw[4+r]*y+mw[8+r]*z+mw[12+r]);const q=[0,1,2].map(r=>mw[r]*N[i]+mw[4+r]*N[i+1]+mw[8+r]*N[i+2]),l=Math.hypot(...q)||1;o.n.push(q[0]/l,q[1]/l,q[2]/l);}
      for(let i=0;i<P.length/3;i++)o.u.push(U?U[i*2]:0,U?U[i*2+1]:0);for(const k of I)o.i.push(k+b);tot+=I.length/3;}}
    let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const o of by.values())for(let i=0;i<o.p.length;i++){mn[i%3]=Math.min(mn[i%3],o.p[i]);mx[i%3]=Math.max(mx[i%3],o.p[i]);}
    const c=[(mn[0]+mx[0])/2,mn[1],(mn[2]+mx[2])/2],sz=[0,1,2].map(k=>mx[k]-mn[k]),ext=Math.max(...sz);const parts=[];
    for(const [id,o] of by){const ratio=Math.min(1,T/tot);let pos=new Float32Array(o.p.map((v,i)=>v-c[i%3])),idx=new Uint32Array(o.i);const at=new Float32Array(pos.length/3*5);for(let i=0;i<pos.length/3;i++){at[i*5]=o.n[i*3];at[i*5+1]=o.n[i*3+1];at[i*5+2]=o.n[i*3+2];at[i*5+3]=o.u[i*2];at[i*5+4]=o.u[i*2+1];}
      const tgt=Math.min(idx.length,Math.max(36,Math.floor(idx.length*ratio/3)*3));
      if(ratio<1){let [r]=MeshoptSimplifier.simplifyWithAttributes(idx,pos,3,at,5,[0.4,0.4,0.4,0.6,0.6],null,tgt,0.2,[]);if(r.length>tgt*1.6)[r]=MeshoptSimplifier.simplifySloppy?MeshoptSimplifier.simplifySloppy(idx,pos,3,null,tgt,0.2):[r];idx=r;}
      const map=new Map(),ni=new Uint16Array(idx.length),P=[],N=[],U=[];for(let i=0;i<idx.length;i++){const k=idx[i];let v=map.get(k);if(v==null){v=map.size;map.set(k,v);for(let j=0;j<3;j++){P.push(Math.round(pos[k*3+j]/ext*32000));N.push(Math.round(o.n[k*3+j]*127));}U.push(o.u[k*2],o.u[k*2+1]);}ni[i]=v;}
      parts.push({mat:id,p:b64(new Int16Array(P)),n:b64(new Int8Array(N)),u:b64(new Float32Array(U)),i:b64(ni),t:idx.length/3});}
    res.push({size:sz.map(v=>+v.toFixed(4)),ext,parts});}
  out.models[n]={mats:M,v:res};console.log(n,res.map(r=>r.parts.reduce((s,p)=>s+p.t,0)+'t '+r.size.map(v=>v.toFixed(2)).join('x')).join(' | '),M.map(m=>(m.a?'alpha ':'')+(m.ds?'ds':'')).join(','));}
fs.writeFileSync(path.join(OUT,'models.json'),JSON.stringify(out));
