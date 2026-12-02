// ลายกิโยเช่ (เส้นโค้งซ้อนแบบงานพิมพ์กันปลอม) สำหรับแถบหัวหน้าเท่านั้น
// สร้างจากสมการ hypotrochoid หลายชั้น วาดเป็น SVG เส้นบาง

function curve(cx, cy, R, r, d, turns, steps, phase) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2 * turns + phase;
    const k = (R - r) / r;
    const x = cx + (R - r) * Math.cos(t) + d * Math.cos(k * t);
    const y = cy + (R - r) * Math.sin(t) - d * Math.sin(k * t);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `M${pts.join('L')}`;
}

/** ลายแถบยาว: rosette ซ้ำต่อกันตามแนวนอน */
export function guillocheSvg({ width = 1600, height = 120 } = {}) {
  const paths = [];
  const cy = height / 2;
  const step = 150;
  for (let cx = -40; cx < width + step; cx += step) {
    paths.push(curve(cx, cy, 96, 21, 58, 21, 900, 0));
  }
  // คลื่นยาวสองเส้นวิ่งตลอดแถบ
  const wave = (amp, freq, off) => {
    const pts = [];
    for (let x = 0; x <= width; x += 6) pts.push(`${x},${(cy + amp * Math.sin(x / freq + off)).toFixed(1)}`);
    return `M${pts.join('L')}`;
  };
  for (let i = 0; i < 6; i++) paths.push(wave(34 - i * 3, 38, i * 0.5));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
    <g fill="none" stroke="currentColor" stroke-width="0.6">${paths.map((d) => `<path d="${d}"/>`).join('')}</g>
  </svg>`;
}
