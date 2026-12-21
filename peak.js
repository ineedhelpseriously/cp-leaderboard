export function draw() {
  let c = document.querySelector("canvas"),
    g = c.getContext("2d"),
    seed = 122;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function rect(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.floor(x), Math.floor(y), w, h);
  }
  for (let i = 0; i < 100; i++) {
    let x = rnd() * 300,
      y = rnd() * 60;
    rect(x, y, 1, 1, "#9effed");
    if (i % 14 === 0) {
      rect(x - 1, y, 3, 1, "white");
      rect(x, y - 1, 1, 3, "white");
    }
  }
  for (let y = -14; y <= 14; y++) {
    let w = Math.round(Math.sqrt(200 - y * y));
    rect(234 - w, 32 + y, w * 2, 1, "#abffe1");
  }
  for (let i = 0; i < 17; i++)
    rect(140 + rnd() * 160, 34 + rnd() * 19, 5 + rnd() * 26, 1, "#73d6ce66");
  function ridge(pts, a, b, snow) {
    for (let i = 1; i < pts.length; i++) {
      let [x, y] = pts[i - 1],
        [u, v] = pts[i];
      for (let j = x; j < u; j++) {
        let h =
          y +
          ((v - y) * (j - x)) / (u - x) +
          Math.sin(j * 1.4) * 1.1 +
          rnd() * 2;
        rect(j, h, 1, 95, v < y ? a : b);
        if (snow && h < 44)
          rect(
            j,
            h,
            1,
            Math.floor((44 - h) * rnd() * 0.62) + 1,
            v < y ? "#7df3d6" : "#328b90",
          );
      }
    }
  }
  ridge(
    [
      [0, 89],
      [105, 38],
      [134, 60],
      [162, 32],
      [198, 69],
      [260, 34],
      [279, 49],
      [300, 28],
    ],
    "#337886",
    "#21576a",
    true,
  );
  ridge(
    [
      [0, 90],
      [108, 57],
      [139, 67],
      [202, 21],
      [250, 69],
      [300, 45],
    ],
    "#145567",
    "#103749",
    true,
  );
  rect(202, 6, 1, 17, "white");
  for (let j = 0; j < 14; j++)
    rect(203 + j, 6 + Math.sin(j * 0.43), 1, 8, "#4fffc2");
  ridge(
    [
      [0, 91],
      [101, 65],
      [157, 82],
      [196, 60],
      [232, 78],
      [300, 49],
    ],
    "#0c2535",
    "#0b1e30",
  );
  for (let i = 0; i < 85; i++) {
    let x = rnd() * 300,
      h = rnd() * 19 + 4,
      y = 90 - 28 * Math.pow(x / 300, 6) - h;
    for (let j = 0; j < h; j++) {
      let w = Math.floor(j * 0.24);
      rect(x - w, y + j, w * 2 + 1, 30, "#081624");
    }
  }
}
