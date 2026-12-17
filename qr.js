/* Offline Pure-JS QR Code Generator (ISO/IEC 18004 Byte mode, Versions 1-10, ECC Level M) */
(() => {
  'use strict';

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11D;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i += 1) {
      const next = new Array(poly.length + 1).fill(0);
      const alphaI = EXP[i];
      for (let j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], alphaI);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const buf = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i += 1) {
      const coef = buf[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j += 1) {
          buf[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return buf.slice(data.length);
  }

  // [ver, totalDataCw, ecPerBlock, g1Blocks, g1DataCw, g2Blocks, g2DataCw, alignCenters]
  const VERSION_M_SPECS = [
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [10, 216, 26, 4, 43, 1, 44, [6, 28, 50]],
  ];

  const FORMAT_STRINGS_M = [
    0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0,
  ];

  const VERSION_INFO_BITS = {
    7: 0x07C94,
    8: 0x085BC,
    9: 0x09A99,
    10: 0x0A4D3,
  };

  function selectVersion(byteLen) {
    for (const spec of VERSION_M_SPECS) {
      const ver = spec[0];
      const totalData = spec[1];
      const countBits = ver <= 9 ? 8 : 16;
      const capBits = totalData * 8 - 4 - countBits;
      if (byteLen * 8 <= capBits) return spec;
    }
    throw new Error('QR 코드 최대 길이(약 213바이트)를 초과했습니다.');
  }

  function encodeDataCodewords(rawBytes, spec) {
    const ver = spec[0];
    const totalData = spec[1];
    const countBits = ver <= 9 ? 8 : 16;
    const bits = [];
    const pushBits = (val, width) => {
      for (let b = width - 1; b >= 0; b -= 1) bits.push((val >> b) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(rawBytes.length, countBits);
    for (let i = 0; i < rawBytes.length; i += 1) pushBits(rawBytes[i], 8);

    const cap = totalData * 8;
    const term = Math.min(4, cap - bits.length);
    for (let i = 0; i < term; i += 1) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const cws = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j];
      cws.push(v);
    }
    const padBytes = [0xEC, 0x11];
    let idx = 0;
    while (cws.length < totalData) {
      cws.push(padBytes[idx & 1]);
      idx += 1;
    }
    return cws;
  }

  function interleaveBlocks(cws, spec) {
    const [, , ecLen, g1N, g1D, g2N, g2D] = spec;
    const dataBlocks = [];
    const ecBlocks = [];
    let pos = 0;
    for (let i = 0; i < g1N; i += 1) {
      const blk = cws.slice(pos, pos + g1D);
      pos += g1D;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecLen));
    }
    for (let i = 0; i < g2N; i += 1) {
      const blk = cws.slice(pos, pos + g2D);
      pos += g2D;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecLen));
    }
    const out = [];
    const maxD = Math.max(...dataBlocks.map((b) => b.length));
    for (let col = 0; col < maxD; col += 1) {
      for (const blk of dataBlocks) {
        if (col < blk.length) out.push(blk[col]);
      }
    }
    for (let col = 0; col < ecLen; col += 1) {
      for (const blk of ecBlocks) out.push(blk[col]);
    }
    return out;
  }

  function buildBaseMatrix(ver, alignCenters) {
    const size = ver * 4 + 17;
    const mat = Array.from({ length: size }, () => new Uint8Array(size));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    const setFn = (r, c, val) => {
      if (r >= 0 && r < size && c >= 0 && c < size) {
        mat[r][c] = val;
        reserved[r][c] = 1;
      }
    };
    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr += 1) {
        for (let dc = -1; dc <= 7; dc += 1) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r >= 0 && r < size && c >= 0 && c < size) {
            const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
            const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
            setFn(r, c, inOuter && (onBorder || inCenter) ? 1 : 0);
          }
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (const rc of alignCenters) {
      for (const cc of alignCenters) {
        if (reserved[rc][cc]) continue;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0) ? 1 : 0;
            setFn(rc + dr, cc + dc, val);
          }
        }
      }
    }

    for (let i = 8; i < size - 8; i += 1) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (!reserved[6][i]) setFn(6, i, bit);
      if (!reserved[i][6]) setFn(i, 6, bit);
    }

    setFn(4 * ver + 9, 8, 1);

    for (let i = 0; i < 9; i += 1) {
      if (i !== 6) {
        reserved[8][i] = 1;
        reserved[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i += 1) {
      reserved[8][size - 1 - i] = 1;
      reserved[size - 1 - i][8] = 1;
    }

    if (VERSION_INFO_BITS[ver]) {
      const vBits = VERSION_INFO_BITS[ver];
      for (let i = 0; i < 18; i += 1) {
        const bit = (vBits >> i) & 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFn(r, c, bit);
        setFn(c, r, bit);
      }
    }
    return { mat, reserved };
  }

  function maskCond(maskId, r, c) {
    switch (maskId) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function applyDataAndMask(baseMat, reserved, finalBytes, maskId) {
    const size = baseMat.length;
    const mat = baseMat.map((row) => Uint8Array.from(row));
    const bits = [];
    for (let i = 0; i < finalBytes.length; i += 1) {
      const byte = finalBytes[i];
      for (let b = 7; b >= 0; b -= 1) bits.push((byte >> b) & 1);
    }
    let bIdx = 0;
    let col = size - 1;
    let up = true;
    while (col > 0) {
      if (col === 6) col -= 1;
      for (let step = 0; step < size; step += 1) {
        const r = up ? size - 1 - step : step;
        for (let dc = 0; dc >= -1; dc -= 1) {
          const c = col + dc;
          if (!reserved[r][c]) {
            const bit = bIdx < bits.length ? bits[bIdx] : 0;
            bIdx += 1;
            mat[r][c] = bit ^ (maskCond(maskId, r, c) ? 1 : 0);
          }
        }
      }
      up = !up;
      col -= 2;
    }

    const fmt = FORMAT_STRINGS_M[maskId];
    for (let i = 0; i < 6; i += 1) mat[8][i] = (fmt >> (14 - i)) & 1;
    mat[8][7] = (fmt >> 8) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 6) & 1;
    for (let i = 0; i < 6; i += 1) mat[5 - i][8] = (fmt >> (5 - i)) & 1;
    for (let i = 0; i < 8; i += 1) mat[8][size - 1 - i] = (fmt >> i) & 1;
    for (let i = 0; i < 7; i += 1) mat[size - 1 - i][8] = (fmt >> (14 - i)) & 1;

    return mat;
  }

  function penalty(mat) {
    const size = mat.length;
    let score = 0;
    for (let r = 0; r < size; r += 1) {
      let run = 1;
      for (let c = 1; c < size; c += 1) {
        if (mat[r][c] === mat[r][c - 1]) run += 1;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < size; c += 1) {
      let run = 1;
      for (let r = 1; r < size; r += 1) {
        if (mat[r][c] === mat[r - 1][c]) run += 1;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    return score;
  }

  function makeMatrix(text) {
    const encoder = new TextEncoder();
    const raw = encoder.encode(String(text || ' ') || ' ');
    const bytes = raw.length ? raw : new Uint8Array([32]);
    const spec = selectVersion(bytes.length);
    const cws = encodeDataCodewords(bytes, spec);
    const finalBytes = interleaveBlocks(cws, spec);
    const { mat: baseMat, reserved } = buildBaseMatrix(spec[0], spec[7]);
    let bestMat = null;
    let bestPen = 1e9;
    for (let m = 0; m < 8; m += 1) {
      const cand = applyDataAndMask(baseMat, reserved, finalBytes, m);
      const p = penalty(cand);
      if (p < bestPen) { bestPen = p; bestMat = cand; }
    }
    return bestMat;
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderSvg(text, opts = {}) {
    const fg = opts.fg || '#0f172a';
    const bg = opts.bg || '#ffffff';
    const border = Number.isFinite(opts.border) ? opts.border : 3;
    const title = String(opts.title || '').trim();
    const mat = makeMatrix(text);
    const n = mat.length;
    const totalW = n + border * 2;
    const extraH = title ? Math.max(6, Math.round(totalW * 0.16)) : 0;
    const totalH = totalW + extraH;
    const paths = [];
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (mat[r][c]) paths.push(`M${c + border},${r + border}h1v1h-1z`);
      }
    }
    const titleXml = title
      ? `<text x="${(totalW / 2).toFixed(2)}" y="${(totalW + extraH * 0.56).toFixed(2)}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${Math.max(2.3, totalW * 0.068).toFixed(2)}" fill="${escXml(fg)}">${escXml(title.slice(0, 32))}</text>`
      : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="100%" height="auto" shape-rendering="crispEdges"><rect width="${totalW}" height="${totalH}" fill="${escXml(bg)}" rx="1.2"/><path d="${paths.join('')}" fill="${escXml(fg)}"/>${titleXml}</svg>`;
  }

  function renderToCanvas(canvas, text, opts = {}) {
    const fg = opts.fg || '#0f172a';
    const bg = opts.bg || '#ffffff';
    const border = Number.isFinite(opts.border) ? opts.border : 3;
    const title = String(opts.title || '').trim();
    const pxSize = opts.size || 640;
    const mat = makeMatrix(text);
    const n = mat.length;
    const totalModules = n + border * 2;
    const scale = Math.max(4, Math.floor(pxSize / totalModules));
    const width = totalModules * scale;
    const extraH = title ? Math.round(width * 0.14) : 0;
    const height = width + extraH;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = fg;
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (mat[r][c]) ctx.fillRect((c + border) * scale, (r + border) * scale, scale, scale);
      }
    }
    if (title) {
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.max(18, Math.round(width * 0.052))}px "Malgun Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title.slice(0, 32), width / 2, width + extraH * 0.48);
    }
    return canvas;
  }

  window.MobileQR = { makeMatrix, renderSvg, renderToCanvas };
})();
