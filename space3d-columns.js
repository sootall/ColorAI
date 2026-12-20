import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.171.0/build/three.module.js';

// 柱子造型的幾何：底部在 y = 0、頂端在 height，水平置中。
// diameter 是柱身（底部）直徑；柱頭與柱礎的最寬處 ≈ diameter × COLUMN_SHAPES[shape].spread（見 space3d-core.js）。

const SEG = 48;

/** 柱身：可加凹槽（flutes 條）與些微收分、卷殺（entasis：中下段略鼓）。 */
function shaft(rBot, rTop, y0, y1, flutes = 0, segments = SEG) {
  const len = Math.max(0.05, y1 - y0);
  const g = new THREE.CylinderGeometry(rTop, rBot, len, flutes ? flutes * 4 : segments, 24, !!flutes);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = (y + len / 2) / len;
    let k = 1 + 0.025 * Math.sin(Math.PI * Math.min(1, t * 1.4));
    if (flutes) k *= 1 - 0.07 * Math.sin(flutes * Math.atan2(z, x) / 2) ** 2;
    pos.setXYZ(i, x * k, y + y0 + len / 2, z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** 旋轉體：profile = [[半徑, 高度], …]（由下往上）。 */
const lathe = (profile, segments = SEG) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), segments);
/** 水平的圓環（柱礎、柱頭的線腳）。 */
const ring = (R, r, y) => new THREE.TorusGeometry(R, r, 12, SEG).rotateX(Math.PI / 2).translate(0, y, 0);
const block = (w, h, d, y, x = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** 愛奧尼克與科林斯共用的阿提卡式柱礎（下大圓環、凹弧、上小圓環），高 0.3D。 */
function atticBase(D) {
  const R = D / 2;
  return [
    lathe([[0, 0], [R * 1.12, 0], [R * 1.12, 0.03 * D], [R * 0.98, 0.14 * D], [R * 0.95, 0.2 * D], [R * 1.02, 0.25 * D], [R, 0.3 * D], [0, 0.3 * D]]),
    ring(R * 1.06, 0.07 * D, 0.08 * D),
    ring(R * 0.98, 0.045 * D, 0.24 * D),
  ];
}

/** 茛苕葉：壓扁的橢球，往外傾斜，排成一圈。 */
function leafRing(count, radius, y, height, width, tilt, offset = 0) {
  const out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < count; i++) {
    const a = (i + offset) / count * Math.PI * 2;
    const g = new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    g.scale(width, height, width * 0.35);
    // 葉尖往外捲：先傾斜，再移到柱頭外圈
    g.applyMatrix4(m.makeRotationFromQuaternion(q.setFromEuler(e.set(-tilt, 0, 0))));
    g.translate(0, 0, radius);
    g.applyMatrix4(m.makeRotationY(a));
    g.translate(0, y, 0);
    out.push(g);
  }
  return out;
}

function parts(shape, D, h) {
  const R = D / 2;
  switch (shape) {
    case 'round':
      return [new THREE.CylinderGeometry(R, R, h, SEG).translate(0, h / 2, 0)];
    case 'octagon':
      return [new THREE.CylinderGeometry(R, R, h, 8).rotateY(Math.PI / 8).translate(0, h / 2, 0)];
    case 'tuscan': {
      // 方形柱礎＋圓環、光滑柱身、圓盤柱頭＋方形頂板（羅馬簡化的多立克）
      const capH = 0.32 * D, top = h - capH;
      return [
        block(1.3 * D, 0.14 * D, 1.3 * D, 0),
        ring(R * 1.04, 0.08 * D, 0.22 * D),
        shaft(R, R * 0.82, 0.14 * D, top),
        ring(R * 0.88, 0.035 * D, top - 0.04 * D),
        lathe([[R * 0.82, top], [R * 0.95, top + 0.06 * D], [R * 1.1, top + 0.18 * D], [0, top + 0.18 * D]]),
        block(1.2 * D, 0.14 * D, 1.2 * D, h - 0.14 * D),
      ];
    }
    case 'doric': {
      // 古希臘多立克：沒有柱礎，20 條凹槽，柱頭是圓盤狀的饅頭形（echinus）加方形頂板（abacus）
      const abacus = 0.15 * D, echinus = 0.17 * D, top = h - abacus - echinus;
      return [
        shaft(R, R * 0.8, 0, top, 20),
        ring(R * 0.81, 0.012 * D, top - 0.06 * D),
        ring(R * 0.81, 0.012 * D, top - 0.03 * D),
        lathe([[R * 0.8, top], [R * 0.86, top + 0.03 * D], [R * 1.12, top + echinus * 0.75], [R * 1.18, top + echinus], [0, top + echinus]]),
        block(1.2 * D, abacus, 1.2 * D, h - abacus),
      ];
    }
    case 'ionic': {
      // 古希臘愛奧尼克：阿提卡柱礎，24 條凹槽，柱頭兩側是渦卷（volute）
      const capH = 0.42 * D, top = h - capH;
      const vy = h - 0.07 * D - 0.17 * D, vx = 0.55 * D, vr = 0.17 * D;
      const volute = x => [
        new THREE.CylinderGeometry(vr, vr, 0.72 * D, 28).rotateX(Math.PI / 2).translate(x, vy, 0),
        // 渦卷正反兩面的螺旋線（以三圈由大到小的圓環表示）
        ...[-1, 1].flatMap(s => [0.13, 0.085, 0.045].map((rr, i) => new THREE.TorusGeometry(rr * D, 0.018 * D, 8, 28).translate(x, vy + i * 0.012 * D, s * (0.36 * D + 0.01 * D)))),
      ];
      return [
        ...atticBase(D),
        shaft(R, R * 0.85, 0.3 * D, top, 24),
        ring(R * 0.88, 0.05 * D, top + 0.03 * D),
        block(1.1 * D, 0.17 * D, 0.7 * D, vy - 0.02 * D),
        ...volute(-vx), ...volute(vx),
        block(0.95 * D, 0.07 * D, 0.8 * D, h - 0.07 * D),
      ];
    }
    case 'corinthian': {
      // 古希臘科林斯：阿提卡柱礎，24 條凹槽，鐘形柱頭包兩圈茛苕葉，四角有小渦卷，頂板四邊內凹
      const capH = 1.1 * D, top = h - capH, abacus = 0.12 * D;
      const corner = [];
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        corner.push(new THREE.TorusGeometry(0.075 * D, 0.025 * D, 8, 20)
          .rotateY(Math.atan2(sx, sz) + Math.PI / 2)
          .translate(sx * 0.47 * D, h - abacus - 0.1 * D, sz * 0.47 * D));
      }
      const abacusGeo = new THREE.CylinderGeometry(0.98 * D, 0.98 * D, abacus, 4, 1).rotateY(Math.PI / 4).translate(0, h - abacus / 2, 0);
      return [
        ...atticBase(D),
        shaft(R, R * 0.86, 0.3 * D, top, 24),
        ring(R * 0.88, 0.04 * D, top + 0.02 * D),
        lathe([[R * 0.86, top], [R * 0.9, top + capH * 0.5], [R * 1.08, h - abacus], [0, h - abacus]]),
        ...leafRing(8, R * 0.92, top + 0.06 * D, 0.32 * D, 0.13 * D, 0.28),
        ...leafRing(8, R * 1.0, top + 0.32 * D, 0.36 * D, 0.13 * D, 0.34, 0.5),
        ...leafRing(4, R * 1.12, top + 0.62 * D, 0.26 * D, 0.11 * D, 0.5, 0.125),
        ...corner,
        abacusGeo,
      ];
    }
    default:
      return [new THREE.BoxGeometry(D, h, D).translate(0, h / 2, 0)];
  }
}

/** 建立柱子模型（共用一個材質）。 */
export function buildColumn(shape, diameter, height, material) {
  const group = new THREE.Group();
  for (const g of parts(shape, diameter, height)) {
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
