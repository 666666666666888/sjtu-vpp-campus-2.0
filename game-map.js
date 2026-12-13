// SJTU-VPP 3.0 克制型校園互動地圖引擎
// 改進重點：
// 1. 視覺克制化：移除炫技式流光粒子與滿屏虛線框；採用白底清晰數據銘牌，以「交大紅」標示選中態、「綠/橙」呈現數據狀態。
// 2. 明確交互路標：為 9 大建築錨點配備微妙呼吸脈衝光圈與「＋」交互角標，直觀傳達「可點擊查看詳情」。
// 3. 性能與無障礙優化：移除高開銷逐幀 ctx.filter 與大範圍 shadowBlur，改用輕量色層疊加並支援 prefers-reduced-motion 節流。

window.SJTUGameMap = (function () {
  const LOGICAL_W = 1376;
  const LOGICAL_H = 768;

  const SJTU_RED = '#a6192e';
  const DATA_GREEN = '#059669';
  const DATA_ORANGE = '#ea580c';
  const DATA_LOCK = '#7c3aed';

  let canvas = null;
  let ctx = null;
  let baseImg = null;
  let imgLoaded = false;
  let callbacks = { onHoverZone: null, onMoveZone: null, onSelectZone: null };

  let sim = null;
  let targetHour = 19;
  let displayHour = 19;
  let visualTheme = 'winter_snow';
  let hoveredZoneId = null;
  let selectedZoneId = 'ALL';
  let highlightedZones = new Set();

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const zoneAnim = {};

  function hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }

  // 9 大分區精準零重疊多邊形（1376 x 768）
  const ZONES_REGIONS = [
    {
      id: 'east_teach',
      label: '東區教學樓',
      badgePos: { x: 808, y: 586 },
      polygons: [
        [[744, 434], [872, 434], [872, 748], [744, 748]]
      ]
    },
    {
      id: 'library',
      label: '主圖·包圖·文博',
      badgePos: { x: 780, y: 326 },
      polygons: [
        [[692, 268], [868, 268], [868, 380], [692, 380]],
        [[172, 434], [318, 434], [318, 520], [172, 520]],
        [[1268, 444], [1360, 444], [1360, 558], [1268, 558]]
      ]
    },
    {
      id: 'west_teach',
      label: '上中下院·行政',
      badgePos: { x: 393, y: 498 },
      polygons: [
        [[332, 434], [454, 434], [454, 564], [332, 564]],
        [[172, 672], [318, 672], [318, 756], [172, 756]],
        [[1074, 274], [1202, 274], [1202, 372], [1074, 372]]
      ]
    },
    {
      id: 'east_dorm',
      label: '東區學生宿舍',
      badgePos: { x: 608, y: 148 },
      polygons: [
        [[546, 14], [652, 14], [652, 148], [686, 148], [686, 264], [546, 264]],
        [[546, 434], [720, 434], [720, 504], [632, 504], [632, 598], [546, 598]]
      ]
    },
    {
      id: 'west_dorm',
      label: '西區宿舍·子衿街',
      badgePos: { x: 256, y: 324 },
      polygons: [
        [[254, 14], [456, 14], [456, 148], [344, 148], [344, 256], [254, 256]],
        [[166, 264], [348, 264], [348, 384], [166, 384]]
      ]
    },
    {
      id: 'canteen',
      label: '一～七餐·食堂群',
      badgePos: { x: 678, y: 552 },
      polygons: [
        [[636, 508], [720, 508], [720, 596], [636, 596]],
        [[352, 264], [456, 264], [456, 384], [352, 384]],
        [[1268, 272], [1360, 272], [1360, 364], [1268, 364]]
      ]
    },
    {
      id: 'sports',
      label: '致遠泳館·體育群',
      badgePos: { x: 88, y: 506 },
      polygons: [
        [[12, 436], [158, 436], [158, 756], [12, 756]],
        [[12, 12], [246, 12], [246, 254], [12, 254]],
        [[348, 152], [456, 152], [456, 256], [348, 256]],
        [[340, 570], [456, 570], [456, 756], [340, 756]],
        [[656, 14], [868, 14], [868, 148], [656, 148]],
        [[546, 602], [720, 602], [720, 754], [546, 754]]
      ]
    },
    {
      id: 'ecology',
      label: '思源/致遠湖·園林',
      badgePos: { x: 1140, y: 536 },
      polygons: [
        [[690, 150], [870, 150], [870, 264], [690, 264]],
        [[546, 268], [686, 268], [686, 380], [546, 380]],
        [[176, 524], [328, 524], [328, 668], [176, 668]],
        [[1024, 434], [1258, 434], [1258, 558], [1192, 558], [1192, 754], [1088, 754], [1088, 566], [1024, 566]]
      ]
    },
    {
      id: 'medical_lab',
      label: '🔒校醫院·科研群',
      badgePos: { x: 1165, y: 204 },
      polygons: [
        [[12, 262], [158, 262], [158, 430], [12, 430]],
        [[968, 14], [1362, 14], [1362, 266], [968, 266]],
        [[968, 436], [1020, 436], [1020, 566], [1084, 566], [1084, 710], [968, 710]],
        [[1196, 562], [1360, 562], [1360, 712], [1196, 712]]
      ]
    }
  ];

  // 僅保留克制的「交大紅」環校純電巴士路線，體現真實校園生機而不喧賓奪主
  const BUS_ROUTE = [
    { x: 540, y: 408 }, { x: 1300, y: 408 }, { x: 1300, y: 148 },
    { x: 962, y: 148 }, { x: 962, y: 408 }, { x: 734, y: 408 },
    { x: 734, y: 748 }, { x: 540, y: 748 }
  ];
  const buses = [
    { t: 0.12, speed: 0.00055 },
    { t: 0.62, speed: 0.00055 }
  ];

  function initState() {
    ZONES_REGIONS.forEach((z) => {
      zoneAnim[z.id] = {
        focusAlpha: 0,
        displayKw: 1000
      };
    });
  }

  function tracePolygon(c, pts) {
    c.beginPath();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.closePath();
  }

  function roundRectPath(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function getNightFactor(hr) {
    const h = ((hr % 24) + 24) % 24;
    if (h >= 8 && h <= 16) return 0.0;
    if (h >= 21 || h <= 4) return 1.0;
    if (h > 4 && h < 8) return 1.0 - (h - 4) / 4;
    return (h - 16) / 5;
  }

  function pointInPolygon(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1];
      const xj = pts[j][0], yj = pts[j][1];
      const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // 根據實時數據狀態返回克制的語義色（綠=削峰/節電，橙=蓄能/高峰，紫=紅線保供，灰=常規）
  function getZoneSemanticColor(zId, diffKw) {
    if (zId === 'medical_lab') return DATA_LOCK;
    if (diffKw < -35) return DATA_GREEN;
    if (diffKw > 35) return DATA_ORANGE;
    return '#475569';
  }

  function renderFrame(nowMs) {
    requestAnimationFrame(renderFrame);
    if (!canvas || !ctx || !sim || document.hidden) return;

    const nowSec = nowMs / 1000;

    let diffH = targetHour - displayHour;
    if (diffH < -12) diffH += 24;
    if (diffH > 12) diffH -= 24;
    displayHour = prefersReducedMotion ? targetHour : (displayHour + diffH * 0.2 + 24) % 24;

    const hIdx = Math.round(displayHour) % 24;
    const nightF = getNightFactor(displayHour);

    const dpr = Math.min(window.devicePixelRatio || 1, 2); // 限制最高 2x DPR 保障低配設備流暢度
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale((cw * dpr) / LOGICAL_W, (ch * dpr) / LOGICAL_H);

    // 1. 高清校園平面底圖（無重度濾鏡開銷）
    if (imgLoaded && baseImg) {
      ctx.drawImage(baseImg, 0, 0, LOGICAL_W, LOGICAL_H);
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // 2. 極輕量季節與晝夜自然色罩（零 GPU 濾鏡負擔）
    if (visualTheme === 'winter_snow') {
      ctx.fillStyle = 'rgba(236, 244, 255, 0.16)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    } else if (visualTheme === 'autumn_leaves') {
      ctx.fillStyle = 'rgba(254, 243, 199, 0.08)';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    if (nightF > 0.02) {
      ctx.fillStyle = `rgba(15, 23, 42, ${(nightF * 0.26).toFixed(3)})`;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    // 3. 聚焦遮罩（僅在懸停、選中建築或調整對應政策滑桿時柔和凸顯目標建築）
    const activeFocusId = hoveredZoneId || (selectedZoneId !== 'ALL' ? selectedZoneId : null);
    if (activeFocusId || highlightedZones.size > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, LOGICAL_W, LOGICAL_H);

      ZONES_REGIONS.forEach((z) => {
        const keepLit = activeFocusId
          ? (z.id === activeFocusId || z.id === selectedZoneId)
          : highlightedZones.has(z.id);
        if (keepLit) {
          z.polygons.forEach((pts) => {
            pts.forEach(([x, y], idx) => {
              if (idx === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.closePath();
          });
        }
      });

      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 4. 克制的環校「交大紅」純電巴士
    if (!prefersReducedMotion) {
      buses.forEach((bus) => {
        bus.t = (bus.t + bus.speed) % 1;
        const segs = BUS_ROUTE.length;
        const scaled = bus.t * segs;
        const idx = Math.floor(scaled);
        const frac = scaled - idx;
        const p0 = BUS_ROUTE[idx];
        const p1 = BUS_ROUTE[(idx + 1) % segs];
        const bx = p0.x + (p1.x - p0.x) * frac;
        const by = p0.y + (p1.y - p0.y) * frac;

        ctx.fillStyle = SJTU_RED;
        roundRectPath(ctx, bx - 8, by - 4.5, 16, 9, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      });
    }

    // 5. 選中／懸停建築分區的精準邊界高亮（交大紅代表選中，語義色代表懸停/連動）
    ZONES_REGIONS.forEach((z) => {
      const zr = sim.zoneResults[z.id];
      const anim = zoneAnim[z.id];
      const isHovered = hoveredZoneId === z.id;
      const isSelected = selectedZoneId === z.id;
      const isSliderLit = highlightedZones.has(z.id);

      const targetAlpha = isSelected ? 1.0 : (isHovered ? 0.85 : (isSliderLit ? 0.72 : 0.0));
      anim.focusAlpha = prefersReducedMotion ? targetAlpha : anim.focusAlpha + (targetAlpha - anim.focusAlpha) * 0.22;
      anim.displayKw = prefersReducedMotion ? zr.adjKw[hIdx] : anim.displayKw + (zr.adjKw[hIdx] - anim.displayKw) * 0.24;

      if (anim.focusAlpha > 0.02) {
        const diff = zr.adjKw[hIdx] - zr.baseKw[hIdx];
        const strokeCol = isSelected ? SJTU_RED : getZoneSemanticColor(z.id, diff);
        const a = anim.focusAlpha;

        z.polygons.forEach((pts) => {
          ctx.save();
          tracePolygon(ctx, pts);
          ctx.fillStyle = hexToRgba(strokeCol, (0.16 * a).toFixed(3));
          ctx.fill();

          ctx.strokeStyle = hexToRgba('#ffffff', (0.85 * a).toFixed(2));
          ctx.lineWidth = isSelected ? 4.8 : 3.6;
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(strokeCol, Math.min(1, a * 1.1).toFixed(2));
          ctx.lineWidth = isSelected ? 2.8 : 2.2;
          ctx.stroke();
          ctx.restore();
        });
      }
    });

    // 6. 9 大建築清晰白底錨點標籤 ＋ 微妙呼吸脈衝 ＋ 明確的「＋」可交互角標
    const pulseWave = prefersReducedMotion ? 0.4 : (Math.sin(nowSec * 2.8) + 1) / 2; // 0..1 溫和呼吸

    ZONES_REGIONS.forEach((z) => {
      const zr = sim.zoneResults[z.id];
      const anim = zoneAnim[z.id];
      const isHovered = hoveredZoneId === z.id;
      const isSelected = selectedZoneId === z.id;
      const diff = zr.adjKw[hIdx] - zr.baseKw[hIdx];
      const semCol = getZoneSemanticColor(z.id, diff);

      const pillW = 158;
      const pillH = 28;
      const lift = isSelected ? 3 : (isHovered ? 2 : 0);
      const px = z.badgePos.x - pillW / 2;
      const py = z.badgePos.y - pillH / 2 - lift;

      ctx.save();

      // 「＋」角標處的微妙呼吸脈衝光環（引導訪客「這裡可以點擊！」）
      const plusCx = px + pillW - 14;
      const plusCy = py + pillH / 2;
      if (!isSelected && !prefersReducedMotion) {
        const ringR = 9 + pulseWave * 5.5;
        ctx.beginPath();
        ctx.arc(plusCx, plusCy, ringR, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(SJTU_RED, (0.24 * (1 - pulseWave * 0.65)).toFixed(2));
        ctx.fill();
      }

      // 輕柔投影底層
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      roundRectPath(ctx, px, py + 2, pillW, pillH, 14);
      ctx.fill();

      // 白底高可讀膠囊主體（選中時切換為交大紅實心底！）
      ctx.fillStyle = isSelected ? SJTU_RED : 'rgba(255, 255, 255, 0.96)';
      roundRectPath(ctx, px, py, pillW, pillH, 14);
      ctx.fill();

      ctx.strokeStyle = isSelected ? '#ffffff' : (isHovered ? SJTU_RED : 'rgba(148, 163, 184, 0.55)');
      ctx.lineWidth = (isSelected || isHovered) ? 2.0 : 1.1;
      ctx.stroke();

      // 左側數據語義色狀態圓點
      ctx.beginPath();
      ctx.arc(px + 12, py + pillH / 2, 4.3, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#ffffff' : semCol;
      ctx.fill();

      // 分區名稱（深灰黑高對比字體）
      ctx.fillStyle = isSelected ? '#ffffff' : '#0f172a';
      ctx.font = '700 11px "Microsoft YaHei", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(z.label, px + 20, py + 17.5);

      // 功率簡讀
      const kwVal = Math.round(anim.displayKw);
      const pwrText = kwVal >= 1000 ? `${(kwVal / 1000).toFixed(1)}M` : `${kwVal}k`;
      ctx.fillStyle = isSelected ? '#fde047' : semCol;
      ctx.font = '800 10.5px Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(pwrText, px + pillW - 27, py + 17.5);

      // 右側明確的「＋」可點擊圓形角標（已選中時顯示「✓」）
      ctx.beginPath();
      ctx.arc(plusCx, plusCy, 8, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? '#ffffff' : (isHovered ? SJTU_RED : '#fce7eb');
      ctx.fill();

      ctx.fillStyle = isSelected ? SJTU_RED : (isHovered ? '#ffffff' : SJTU_RED);
      ctx.font = '800 12px Consolas, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(isSelected ? '✓' : '+', plusCx, plusCy + 4.2);

      ctx.restore();
    });

    ctx.restore();
  }

  function hitTestZone(clientX, clientY) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const lx = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const ly = ((clientY - rect.top) / rect.height) * LOGICAL_H;

    for (let i = ZONES_REGIONS.length - 1; i >= 0; i--) {
      const z = ZONES_REGIONS[i];
      if (Math.abs(lx - z.badgePos.x) <= 82 && Math.abs(ly - z.badgePos.y) <= 16) {
        return z.id;
      }
    }

    const priorityOrder = ['canteen', 'library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm', 'sports', 'medical_lab', 'ecology'];
    for (const zid of priorityOrder) {
      const z = ZONES_REGIONS.find((item) => item.id === zid);
      if (!z) continue;
      for (const pts of z.polygons) {
        if (pointInPolygon(lx, ly, pts)) {
          return z.id;
        }
      }
    }
    return null;
  }

  function init(canvasEl, imgSrc, cb) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    callbacks = cb || {};

    baseImg = new Image();
    baseImg.onload = () => { imgLoaded = true; };
    baseImg.src = imgSrc;

    initState();

    canvas.addEventListener('mousemove', (e) => {
      const hit = hitTestZone(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'default';
      if (hit !== hoveredZoneId) {
        hoveredZoneId = hit;
        if (callbacks.onHoverZone) callbacks.onHoverZone(hit, e);
      } else if (hit && callbacks.onMoveZone) {
        callbacks.onMoveZone(hit, e);
      }
    });

    canvas.addEventListener('mouseleave', () => {
      if (hoveredZoneId !== null) {
        hoveredZoneId = null;
        if (callbacks.onHoverZone) callbacks.onHoverZone(null, null);
      }
    });

    canvas.addEventListener('click', (e) => {
      const hit = hitTestZone(e.clientX, e.clientY);
      if (callbacks.onSelectZone) {
        callbacks.onSelectZone(hit || 'ALL');
      }
    });

    requestAnimationFrame(renderFrame);
  }

  function syncState(next) {
    if (next.sim) sim = next.sim;
    if (typeof next.hour === 'number') targetHour = next.hour;
    if (next.visualTheme) visualTheme = next.visualTheme;
    if (next.selectedZoneId) selectedZoneId = next.selectedZoneId;
  }

  function highlightAffectedZones(zoneIds) {
    highlightedZones = new Set(zoneIds || []);
  }

  return {
    init,
    syncState,
    highlightAffectedZones
  };
})();
