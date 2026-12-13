// SJTU-VPP 3.0 主控程式
// 涵蓋：三級信息架構渲染、無障礙純文本摘要更新、圖表/數據表格雙視圖切換、單體建築抽屜、分頁政策調控與「一鍵概覽」自動輪播演示

(function () {
  const D = window.SJTU_DATA;

  const SJTU_RED = '#a6192e';
  const DATA_GREEN = '#059669';
  const DATA_ORANGE = '#ea580c';

  const state = {
    month: 12,
    currentHour: 19,
    selectedZoneId: 'ALL',
    drawerOpen: false,
    drawerMode: '24h',      // '24h' | 'year' | 'table'
    dailyView: 'chart',     // 'chart' | 'table'
    annualView: 'chart',    // 'chart' | 'table'
    activePillarTab: 'building',
    dormRegime: 'vpp_coin',
    activePreset: 'optimal',
    playing24h: false,
    playTimer: null,
    tourRunning: false,
    tourPaused: false,
    tourIdx: 0,
    tourTimer: null,
    policies: {}
  };

  let latestSim = null;

  // 初始化預設最優方案
  D.pillars.forEach((pillar) => {
    pillar.policies.forEach((pol) => {
      state.policies[pol.id] = pol.optimalVal;
    });
  });

  // 「一鍵概覽」6 步自動輪播劇本（適合領導參觀、教學演示場景）
  const TOUR_STEPS = [
    {
      title: '1. 迎峰度冬晚高峰現狀痛點',
      desc: '12月 19:00 上海電網尖峰時段（¥1.48/度），全校無序用電峰值達 26.96 MW，大量空曠教室與熱水輔熱重疊。',
      apply() {
        applyPreset('baseline', true);
        state.month = 12;
        state.currentHour = 19;
        closeBuildingDrawer(true);
      }
    },
    {
      title: '2. 啟動 VPP 四位一體協同方案',
      desc: '不建昂貴鋰電池站，僅靠屋頂綠電與校園柔性調度，晚尖峰立削 4.31 MW（-16%），全年新增減碳 1.10 萬噸！',
      apply() {
        applyPreset('optimal', true);
        state.month = 12;
        state.currentHour = 19;
        closeBuildingDrawer(true);
      }
    },
    {
      title: '3. 致遠游泳館：千噸池水零成本物理儲熱',
      desc: '午間光伏大發時將恆溫池水微升 0.6℃，17:00–21:00 晚高峰熱泵直接停機保溫 4 小時（右側已展開單體抽屜）。',
      apply() {
        applyPreset('optimal', true);
        state.month = 12;
        state.currentHour = 19;
        openBuildingDrawer('sports');
      }
    },
    {
      title: '4. 東區教學樓：智慧課表聯動晚自習併樓',
      desc: '18:30 後自動關停低上座率空曠樓層空調照明，由「交我辦」引導自習集中至開放綠能層，源頭消滅空轉浪費。',
      apply() {
        state.month = 12;
        state.currentHour = 20;
        openBuildingDrawer('east_teach');
      }
    },
    {
      title: '5. 西區宿舍·子衿街：凌晨5折充電與碳幣換雞腿券',
      desc: '5,751 輛電瓶車改在凌晨 02:00 低谷自動通電；寢室尖峰省電獲 VPP 分紅兌換食堂雞腿券，拒絕一刀切強制拉閘。',
      apply() {
        state.month = 12;
        state.currentHour = 2;
        openBuildingDrawer('west_dorm');
      }
    },
    {
      title: '6. 7月迎峰度夏：午間光伏＋四大湖系冷島協同',
      desc: '切換至 7 月 13:00 夏季午尖峰：屋頂光伏高發直抵冷氣尖峰，思源湖/致遠湖冷島效應同步降低周邊建築空調能耗。',
      apply() {
        state.month = 7;
        state.currentHour = 13;
        closeBuildingDrawer(true);
      }
    }
  ];

  // ==================== 預設方案與狀態切換 ====================
  function applyPreset(preset, silentRender) {
    state.activePreset = preset;
    D.pillars.forEach((pillar) => {
      pillar.policies.forEach((pol) => {
        if (preset === 'baseline' || preset === 'forced') {
          state.policies[pol.id] = pol.defaultVal;
        } else if (preset === 'optimal') {
          state.policies[pol.id] = pol.optimalVal;
        }
      });
    });

    if (preset === 'baseline') state.dormRegime = 'none';
    else if (preset === 'forced') state.dormRegime = 'forced';
    else if (preset === 'optimal') state.dormRegime = 'vpp_coin';

    syncPresetUI();
    renderPillarTabPanel();
    if (!silentRender) renderAll();
  }

  function syncPresetUI() {
    document.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === state.activePreset);
    });
  }

  function setMonth(m) {
    state.month = Math.max(1, Math.min(12, Number(m)));
    syncMonthUI();
    renderAll();
  }

  function syncMonthUI() {
    document.querySelectorAll('.m-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.m) === state.month);
    });
    const sel = document.getElementById('monthSelectMobile');
    if (sel) sel.value = String(state.month);
  }

  function setHour(h) {
    state.currentHour = ((Number(h) % 24) + 24) % 24;
    document.getElementById('hourRangeInput').value = String(state.currentHour);
    renderAll();
  }

  // ==================== 初始化月份條、無障礙建築快捷列與分頁調控台 ====================
  function initMonthControls() {
    const strip = document.getElementById('monthStrip');
    const selectMob = document.getElementById('monthSelectMobile');

    strip.innerHTML = D.monthConfigs
      .map((mc) => `<button type="button" class="m-btn${mc.month === state.month ? ' active' : ''}" data-m="${mc.month}" title="${mc.badge}">${mc.name}</button>`)
      .join('');

    selectMob.innerHTML = D.monthConfigs
      .map((mc) => `<option value="${mc.month}"${mc.month === state.month ? ' selected' : ''}>${mc.badge}</option>`)
      .join('');

    strip.querySelectorAll('.m-btn').forEach((btn) => {
      btn.addEventListener('click', () => setMonth(btn.dataset.m));
    });
    selectMob.addEventListener('change', (e) => setMonth(e.target.value));
  }

  function initZoneQuickBar() {
    const bar = document.getElementById('zoneQuickBar');
    let html = `<span class="zq-label">📍 建築快捷查看：</span>`;
    html += `<button type="button" class="zq-btn active" data-zid="ALL">全校總覽</button>`;
    D.zones.forEach((z) => {
      html += `<button type="button" class="zq-btn" data-zid="${z.id}">${z.icon} ${z.shortName.replace('🔒', '')} <span class="zq-plus" aria-hidden="true">＋</span></button>`;
    });
    bar.innerHTML = html;

    bar.querySelectorAll('.zq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zid = btn.dataset.zid;
        dismissOnboardingTip();
        if (zid === 'ALL') {
          closeBuildingDrawer();
        } else {
          openBuildingDrawer(zid);
        }
      });
    });
  }

  function syncZoneQuickBar() {
    document.querySelectorAll('.zq-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.zid === state.selectedZoneId);
    });
  }

  function dismissOnboardingTip() {
    const tip = document.getElementById('onboardingTip');
    if (tip && !tip.hidden) tip.hidden = true;
  }

  // ==================== 三級信息架構：單體建築詳情抽屜 ====================
  function openBuildingDrawer(zoneId) {
    if (!zoneId || zoneId === 'ALL') {
      closeBuildingDrawer();
      return;
    }
    dismissOnboardingTip();
    state.selectedZoneId = zoneId;
    state.drawerOpen = true;
    document.getElementById('buildingDrawer').hidden = false;
    document.getElementById('drawerBackdrop').hidden = false;
    syncZoneQuickBar();
    renderAll();
  }

  function closeBuildingDrawer(silent) {
    state.selectedZoneId = 'ALL';
    state.drawerOpen = false;
    document.getElementById('buildingDrawer').hidden = true;
    document.getElementById('drawerBackdrop').hidden = true;
    syncZoneQuickBar();
    if (!silent) renderAll();
  }

  // ==================== 「一鍵概覽」自動輪播控制 ====================
  function startGuidedTour() {
    dismissOnboardingTip();
    state.tourRunning = true;
    state.tourPaused = false;
    state.tourIdx = 0;

    const btn = document.getElementById('startTourBtn');
    btn.classList.add('running');
    btn.setAttribute('aria-pressed', 'true');
    btn.textContent = '⏹ 正在概覽演示...';

    document.getElementById('tourBanner').hidden = false;
    document.getElementById('tourPauseBtn').textContent = '暫停';

    runTourStep(0);
    scheduleNextTourStep();
  }

  function scheduleNextTourStep() {
    clearInterval(state.tourTimer);
    if (!state.tourRunning || state.tourPaused) return;
    state.tourTimer = setInterval(() => {
      const next = (state.tourIdx + 1) % TOUR_STEPS.length;
      runTourStep(next);
    }, 5200);
  }

  function runTourStep(idx) {
    state.tourIdx = ((idx % TOUR_STEPS.length) + TOUR_STEPS.length) % TOUR_STEPS.length;
    const step = TOUR_STEPS[state.tourIdx];
    step.apply();
    syncMonthUI();

    document.getElementById('tourStepPill').textContent = `導覽 ${state.tourIdx + 1} / ${TOUR_STEPS.length}`;
    document.getElementById('tourStepTitle').textContent = step.title;
    document.getElementById('tourStepDesc').textContent = step.desc;
    document.getElementById('tourProgressFill').style.width = `${(((state.tourIdx + 1) / TOUR_STEPS.length) * 100).toFixed(1)}%`;

    renderAll();
  }

  function stopGuidedTour() {
    state.tourRunning = false;
    state.tourPaused = false;
    clearInterval(state.tourTimer);

    const btn = document.getElementById('startTourBtn');
    btn.classList.remove('running');
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = '✨ 一鍵概覽';

    document.getElementById('tourBanner').hidden = true;
  }

  // ==================== 四大主體＋宿舍碳普惠 分頁式調控面板 ====================
  function renderPillarTabPanel() {
    const panel = document.getElementById('pillarTabPanel');
    const tabKey = state.activePillarTab;

    document.querySelectorAll('.ptab-btn').forEach((b) => {
      const active = b.dataset.ptab === tabKey;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (tabKey === 'dorm') {
      const da = latestSim ? latestSim.dormAccount : null;
      const regimes = ['vpp_coin', 'forced', 'none'].map((id) => D.dormRegimes[id]);

      panel.innerHTML = `
        <div class="dorm-regime-grid">
          <div class="dorm-choice-list">
            ${regimes.map((rg) => `
              <button type="button" class="dorm-opt-btn${state.dormRegime === rg.id ? ' active' : ''}" data-rg="${rg.id}">
                <div class="dob-top">
                  <span>${rg.name}</span>
                  <span class="dob-pill">${rg.badge}</span>
                </div>
                <p style="font-size:12.5px;color:#475569;line-height:1.45">${rg.ruleSummary}</p>
              </button>
            `).join('')}
          </div>

          <div class="dorm-summary-card">
            <div>
              <h3 style="font-size:15px;margin-bottom:4px">🎁 當月典型日師生碳普惠獎金池</h3>
              <p style="font-size:12.5px;color:#64748b" id="dormPanelPoolNote">
                ${da && state.dormRegime === 'vpp_coin'
                  ? `今日宿舍尖峰省電 ${da.dormPeakSavedKwh.toLocaleString()} 度，匯集電網 VPP 分紅與綠色校門/回收激勵共 ¥${da.studentCarbonPoolDailyYuan.toLocaleString()} 元：`
                  : `未啟用個人碳帳戶時獎金池為 ¥0 元（切換至「交我辦·個人碳帳戶」即可查看激勵回饋）。`}
              </p>
            </div>
            <div class="voucher-cards-row">
              <div class="vc-box"><strong id="dpChicken">${da ? da.chickenLegVouchers.toLocaleString() : 0}</strong><span>🍗 食堂雞腿券</span></div>
              <div class="vc-box"><strong id="dpMilkTea">${da ? da.milkTeaVouchers.toLocaleString() : 0}</strong><span>🧋 子衿街奶茶券</span></div>
              <div class="vc-box"><strong id="dpShower">${da ? da.freeShowerCounts.toLocaleString() : 0}</strong><span>🚿 免費洗澡額度</span></div>
            </div>
            <p style="font-size:11.5px;color:#64748b">
              ⚖️ <strong>公平防刷分基線：</strong>直接利用交大公寓既有高精度分戶電錶，取過去 5 個同氣溫日尖峰均值为動態基線（CBL），並設同樓棟同朝向 4 人寢均值上限。
            </p>
          </div>
        </div>
      `;

      panel.querySelectorAll('.dorm-opt-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.dormRegime = btn.dataset.rg;
          state.activePreset = 'custom';
          syncPresetUI();
          renderAll();
          renderPillarTabPanel();
        });
      });
      return;
    }

    const pillar = D.pillars.find((p) => p.id === tabKey);
    if (!pillar) return;

    panel.innerHTML = `
      <div class="policy-cards-grid">
        ${pillar.policies.map((pol) => {
          const val = state.policies[pol.id];
          return `
            <div class="p-card" data-pol-card="${pol.id}">
              <div class="pc-head">
                <label class="pc-title" for="slider-${pol.id}">${pol.name}</label>
                <span class="pc-val" id="val-${pol.id}">${val}${pol.unit}</span>
              </div>
              <input
                type="range"
                id="slider-${pol.id}"
                class="pc-range"
                data-pol="${pol.id}"
                min="${pol.min}"
                max="${pol.max}"
                step="${pol.step}"
                value="${val}"
              />
              <div class="pc-tags">
                <span class="pc-badge">${pol.tag}</span>
                <span>${pol.seasonHint}</span>
              </div>
              <details class="pc-detail-fold">
                <summary>查看工程與調度細節</summary>
                <p>${pol.desc}</p>
              </details>
            </div>
          `;
        }).join('')}
      </div>
    `;

    panel.querySelectorAll('.p-card').forEach((card) => {
      const pol = pillar.policies.find((x) => x.id === card.dataset.polCard);
      if (!pol) return;
      card.addEventListener('mouseenter', () => window.SJTUGameMap.highlightAffectedZones(pol.affectedZones));
      card.addEventListener('mouseleave', () => window.SJTUGameMap.highlightAffectedZones([]));
    });

    panel.querySelectorAll('.pc-range').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const polId = e.target.dataset.pol;
        const pol = pillar.policies.find((x) => x.id === polId);
        const num = Number(e.target.value);
        state.policies[polId] = num;
        state.activePreset = 'custom';
        syncPresetUI();
        const vEl = document.getElementById(`val-${polId}`);
        if (vEl && pol) vEl.textContent = `${num}${pol.unit}`;
        if (pol) window.SJTUGameMap.highlightAffectedZones(pol.affectedZones);
        renderAll();
      });
    });
  }

  // ==================== 一級、二級 KPI 與無障礙純文本摘要更新 ====================
  function renderTier1AndTier2Metrics(sim) {
    const k = sim.kpis;
    const a = sim.annual;
    const mc = sim.monthConfig;
    const tp = sim.tariffProfile;
    const da = sim.dormAccount;
    const h = state.currentHour;
    const hh = `${String(h).padStart(2, '0')}:00`;

    // 一級首屏 3 大核心 KPI
    const liveNetMw = sim.netGridKw[h] / 1000;
    const liveBaseMw = sim.baseTotalKw[h] / 1000;
    const liveDeltaMw = liveNetMw - liveBaseMw;

    document.getElementById('hkPowerTitle').textContent = `當前網供功率（${mc.name} ${hh}）`;
    document.getElementById('hkPowerVal').textContent = liveNetMw.toFixed(2);
    document.getElementById('hkPowerMeta').textContent =
      liveDeltaMw < -0.05
        ? `原始基線 ${liveBaseMw.toFixed(2)} MW · 當前實時壓降 ${Math.abs(liveDeltaMw).toFixed(2)} MW`
        : (liveDeltaMw > 0.05
          ? `原始基線 ${liveBaseMw.toFixed(2)} MW · 當前錯峰蓄能填谷 +${liveDeltaMw.toFixed(2)} MW`
          : `原始基線 ${liveBaseMw.toFixed(2)} MW · 目前與基線持平`);

    const shaveEl = document.getElementById('hkShaveVal');
    shaveEl.textContent = k.maxPeakShavedMw > 0.02 ? `-${k.maxPeakShavedMw.toFixed(2)}` : '0.00';
    shaveEl.className = k.maxPeakShavedMw > 0.02 ? 'hk-num text-green' : 'hk-num';
    document.getElementById('hkShaveMeta').textContent =
      k.maxPeakShavedMw > 0.02
        ? `${mc.name}峰值由 ${k.basePeakMw.toFixed(2)} 降至 ${k.netPeakMw.toFixed(2)} MW（削峰 ${k.peakShavedPct.toFixed(1)}%）`
        : `${mc.name}全校基線峰值 ${k.basePeakMw.toFixed(2)} MW（尚未啟用削峰策略）`;

    const carbEl = document.getElementById('hkCarbonVal');
    carbEl.textContent = k.totalPolicyCarbonSavedTons.toFixed(1);
    carbEl.className = k.totalPolicyCarbonSavedTons > 0.05 ? 'hk-num text-green' : 'hk-num';
    document.getElementById('hkCarbonMeta').textContent =
      a.annualTotalCarbonSavedTons > 0
        ? `全年累計新增減碳 ${(a.annualTotalCarbonSavedTons / 10000).toFixed(2)} 萬噸（${a.annualTotalCarbonSavedTons.toLocaleString()} 噸/年）`
        : `當前為現狀基線（新增政策減碳 0 噸；校園既有自然碳匯 ${a.annualExistingSinkTons} 噸/年單列）`;

    // 無障礙純文本摘要即時同步
    const schemeLabel = state.activePreset === 'baseline'
      ? '現狀無序基線'
      : (state.activePreset === 'forced' ? '行政強制拉閘對照' : 'VPP 協同調度方案');

    document.getElementById('plainTextSummary').textContent =
      `【當前狀態摘要】方案：${schemeLabel}｜瀏覽時刻：${mc.name} ${hh}（電價 ¥${tp.tariff[h].toFixed(2)}/度）。` +
      `實時網供功率 ${liveNetMw.toFixed(2)} MW（基線 ${liveBaseMw.toFixed(2)} MW），${mc.name}典型日尖峰削峰 ${k.maxPeakShavedMw.toFixed(2)} MW（-${k.peakShavedPct.toFixed(1)}%），當日新增政策減碳 ${k.totalPolicyCarbonSavedTons.toFixed(1)} 噸 CO₂。` +
      `1～12月全年總帳：外購電量 ${(a.annualNetManTotal / 10000).toFixed(2)} 億度（較基線 ${(a.annualBaseManTotal / 10000).toFixed(2)} 億度省電 ${a.annualSavedManTotal.toLocaleString()} 萬度，校內綠電自給 ${a.annualGreenManTotal.toLocaleString()} 萬度），` +
      `全年純新增政策減碳 ${a.annualTotalCarbonSavedTons.toLocaleString()} 噸 CO₂，年綜合經濟收益約 ${Math.round(k.annualTotalBenefitWan).toLocaleString()} 萬元，師生體驗與科研安全評分 ${k.comfortScore} 分。`;

    // 地圖頂欄與時間軸狀態
    document.getElementById('monthBadgeTitle').textContent = mc.badge;
    document.getElementById('monthClimateSub').textContent = mc.tempText;
    document.getElementById('clockText').textContent = hh;

    const tier = tp.tariffTier[h];
    const tierMap = {
      valley: { txt: `低谷電價 ¥${tp.tariff[h].toFixed(2)}/度`, bg: '#ecfdf5', col: '#059669', bd: '#a7f3d0' },
      flat:   { txt: `平段電價 ¥${tp.tariff[h].toFixed(2)}/度`, bg: '#f1f5f9', col: '#334155', bd: '#cbd5e1' },
      peak:   { txt: `高峰電價 ¥${tp.tariff[h].toFixed(2)}/度`, bg: '#fff7ed', col: '#ea580c', bd: '#fed7aa' },
      critical: { txt: `尖峰電價 ¥${tp.tariff[h].toFixed(2)}/度`, bg: '#fef2f2', col: '#a6192e', bd: '#fecaca' }
    }[tier];
    const tTag = document.getElementById('tariffTag');
    tTag.textContent = tierMap.txt;
    tTag.style.background = tierMap.bg;
    tTag.style.color = tierMap.col;
    tTag.style.borderColor = tierMap.bd;

    const stripCols = { valley: '#10b981', flat: '#cbd5e1', peak: '#fb923c', critical: '#dc2626' };
    document.getElementById('touColorStrip').innerHTML = tp.tariffTier
      .map((t) => `<span style="background:${stripCols[t]}"></span>`)
      .join('');

    let brief = '深夜低谷時段 · 5,751 輛電瓶車享半價有序充電，園林路燈微光節能';
    if (h >= 6 && h <= 10) brief = '上午教學科研期 · 教學樓、圖書館與實驗樓常規運行';
    else if (h >= 11 && h <= 15) brief = '午間綠電窗口 · 屋頂光伏出力直供致遠泳池、宿舍熱水箱與車棚蓄能';
    else if (h >= 16 && h <= 17) brief = '傍晚過渡期 · 食堂備餐啟動，冷庫與泳池準備切換停機保溫';
    else if (h >= 18 && h <= 21) brief = '晚間電網高峰 · 教學樓動態併樓、泳池冷庫停機削峰、宿舍碳普惠響應';
    else if (h >= 22) brief = '夜間洗浴時段 · 午後預熱保溫水箱供水，避免夜間高耗電輔熱尖刺';
    document.getElementById('sceneBrief').textContent = brief;

    // 二級次級運維指標
    document.getElementById('secAnnualElec').textContent = (a.annualNetManTotal / 10000).toFixed(2);
    document.getElementById('secAnnualElecSub').textContent =
      `基線 ${(a.annualBaseManTotal / 10000).toFixed(2)} 億度 · 年省外購電 ${a.annualSavedManTotal.toLocaleString()} 萬度（綠電 ${a.annualGreenManTotal} 萬度）`;

    document.getElementById('secRoiBenefit').textContent = Math.round(k.annualTotalBenefitWan).toLocaleString();
    document.getElementById('secRoiSub').textContent =
      k.capexWan > 0
        ? `改造投資 ${Math.round(k.capexWan).toLocaleString()} 萬元 · 靜態回收期約 ${k.paybackYears.toFixed(1)} 年`
        : `尚未投入改造資金（現狀或純行政限電）`;

    const cValEl = document.getElementById('secComfort');
    cValEl.textContent = String(k.comfortScore);
    cValEl.className = k.comfortScore < 60 ? 'text-red' : '';
    document.getElementById('secComfortSub').textContent =
      k.comfortScore < 60
        ? `⚠️ 強制拉閘嚴重影響複習與生活體驗！建議改用個人碳帳戶`
        : `校醫院與科研紅線 24H 保供 · 柔性激勵兼顧舒適度`;

    document.getElementById('secVoucherCount').textContent = da.chickenLegVouchers.toLocaleString();
    document.getElementById('secVoucherSub').textContent =
      state.dormRegime === 'vpp_coin'
        ? `當日獎池 ¥${da.studentCarbonPoolDailyYuan.toLocaleString()}（或換 ${da.milkTeaVouchers} 張奶茶券 / ${da.freeShowerCounts} 次免費洗澡）`
        : `未啟用個人碳帳戶（獎金池 ¥0 元）`;

    // 更新地圖 Canvas 的動態無障礙標籤
    document.getElementById('campusGameCanvas').setAttribute(
      'aria-label',
      `上海交大閔行校區互動地圖：當前為${mc.name}${hh}，全校網供功率 ${liveNetMw.toFixed(2)} 兆瓦，尖峰削峰 ${k.maxPeakShavedMw.toFixed(2)} 兆瓦。`
    );
  }

  // ==================== 圖表與無障礙 HTML 數據表格雙視圖 ====================
  function renderChartsAndTables(sim) {
    const isAll = state.selectedZoneId === 'ALL';
    const zr = isAll ? null : sim.zoneResults[state.selectedZoneId];
    const mc = sim.monthConfig;

    document.getElementById('chartsBackAllBtn').hidden = isAll;
    document.getElementById('chartsMainHeading').textContent = isAll
      ? `📈 全校電力負荷與全年 1～12 月能耗趨勢`
      : `📈 ${zr.icon} ${zr.name} — 單體 24H 負荷與全年 1～12 月趨勢`;

    document.getElementById('dailyChartTitle').textContent = isAll
      ? `${mc.name}典型日 全校 24H 電力負荷曲線（MW）`
      : `${mc.name}典型日 ${zr.shortName} 24H 負荷曲線（kW）`;

    document.getElementById('annualChartTitle').textContent = isAll
      ? `全校全年 1～12 月外購電量趨勢（萬度/月）`
      : `${zr.shortName} 全年 1～12 月用電趨勢（萬度/月）`;

    // 切換視圖顯示狀態
    const showDailyTable = state.dailyView === 'table';
    document.getElementById('dailyChartView').hidden = showDailyTable;
    document.getElementById('dailyTableView').hidden = !showDailyTable;

    const showAnnualTable = state.annualView === 'table';
    document.getElementById('annualChartView').hidden = showAnnualTable;
    document.getElementById('annualTableView').hidden = !showAnnualTable;

    if (showDailyTable) renderDailyHtmlTable(sim, isAll, zr);
    else drawDailyChartCanvas(sim, isAll, zr);

    if (showAnnualTable) renderAnnualHtmlTable(sim, isAll, zr);
    else drawAnnualChartCanvas(sim, isAll, zr);

    // 四大主體全年減碳分解條
    const a = sim.annual;
    const pc = a.annualPillarCarbonTons;
    const sumP = Math.max(1, pc.energy + pc.building + pc.transport + pc.ecology);

    if (a.annualTotalCarbonSavedTons <= 0) {
      ['barEnergy', 'barBuilding', 'barTransport', 'barEcology'].forEach((id) => {
        document.getElementById(id).style.width = '0%';
      });
    } else {
      document.getElementById('barEnergy').style.width = `${((pc.energy / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barBuilding').style.width = `${((pc.building / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barTransport').style.width = `${((pc.transport / sumP) * 100).toFixed(1)}%`;
      document.getElementById('barEcology').style.width = `${((pc.ecology / sumP) * 100).toFixed(1)}%`;
    }

    document.getElementById('cbbReconcileText').textContent =
      `新增政策總減碳 ${a.annualTotalCarbonSavedTons.toLocaleString()} 噸/年 ＝ 九區節電/回收 ${a.sumZonesYearCarbonTons.toLocaleString()} 噸 ＋ 校級屋頂光電/沼氣 ${a.campusSharedGreenCarbonTons.toLocaleString()} 噸（既有園林碳匯 ${a.annualExistingSinkTons} 噸/年單列）`;

    document.getElementById('cbbLegend').innerHTML = `
      <span><strong style="color:#d97706">● 低碳能源</strong> ${Math.round(pc.energy).toLocaleString()} 噸</span>
      <span><strong style="color:#2563eb">● 低碳建築</strong> ${Math.round(pc.building).toLocaleString()} 噸</span>
      <span><strong style="color:#0284c7">● 低碳交通</strong> ${Math.round(pc.transport).toLocaleString()} 噸</span>
      <span><strong style="color:#059669">● 低碳生態</strong> ${Math.round(pc.ecology).toLocaleString()} 噸</span>
    `;
  }

  function drawDailyChartCanvas(sim, isAll, zr) {
    const canvas = document.getElementById('dailyPowerCanvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 520;
    const h = canvas.clientHeight || 265;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const baseArr = isAll ? sim.baseTotalKw.map((v) => v / 1000) : zr.baseKw;
    const adjArr = isAll ? sim.netGridKw.map((v) => v / 1000) : zr.adjKw;
    const greenArr = isAll ? sim.pvKw.map((v, i) => (v + sim.biogasKw[i]) / 1000) : null;
    const unit = isAll ? 'MW' : 'kW';

    const padL = 44, padR = 16, padT = 16, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const maxVal = Math.max(...baseArr, ...adjArr, 1) * 1.14;

    const xOf = (i) => padL + (i / 23) * pw;
    const yOf = (v) => padT + ph - (v / maxVal) * ph;

    // 語義色背景時段（僅突出橙色尖峰/高峰區與淡綠低谷區）
    const colW = pw / 23;
    sim.tariffProfile.tariffTier.forEach((tier, i) => {
      const x0 = i === 0 ? padL : xOf(i) - colW / 2;
      const x1 = i === 23 ? padL + pw : xOf(i) + colW / 2;
      if (tier === 'critical') ctx.fillStyle = 'rgba(234, 88, 12, 0.11)';
      else if (tier === 'peak') ctx.fillStyle = 'rgba(245, 158, 11, 0.06)';
      else if (tier === 'valley') ctx.fillStyle = 'rgba(5, 150, 105, 0.04)';
      else return;
      ctx.fillRect(x0, padT, x1 - x0, ph);
    });

    // 網格線
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#64748b';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1].forEach((fr) => {
      const val = maxVal * fr;
      const yy = yOf(val);
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + pw, yy);
      ctx.stroke();
      const label = isAll ? val.toFixed(0) : (val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val));
      ctx.fillText(label, padL - 6, yy + 4);
    });

    // 綠色削峰減荷面積填充
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      if (i === 0) ctx.moveTo(xOf(i), yOf(baseArr[i]));
      else ctx.lineTo(xOf(i), yOf(baseArr[i]));
    }
    for (let i = 23; i >= 0; i--) {
      ctx.lineTo(xOf(i), yOf(Math.min(baseArr[i], adjArr[i])));
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(5, 150, 105, 0.16)';
    ctx.fill();

    // 政策前基線（中性灰虛線）
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    baseArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    // 本地綠電供給曲線（數據綠虛點線）
    if (greenArr && Math.max(...greenArr) > 0.05) {
      ctx.beginPath();
      greenArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = DATA_GREEN;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // 調度後主負荷曲線（深邃交大紅或建築語義色）
    const mainCol = isAll ? SJTU_RED : zr.color;
    ctx.beginPath();
    adjArr.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 可交互圓點路標（提示每個整點可點擊）
    adjArr.forEach((v, i) => {
      if (i % 3 === 0 || i === state.currentHour) {
        ctx.beginPath();
        ctx.arc(xOf(i), yOf(v), i === state.currentHour ? 5.5 : 2.8, 0, Math.PI * 2);
        ctx.fillStyle = i === state.currentHour ? SJTU_RED : '#ffffff';
        ctx.fill();
        ctx.strokeStyle = mainCol;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    });

    // 當前選中時刻垂直線
    const cx = xOf(state.currentHour);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, padT);
    ctx.lineTo(cx, padT + ph);
    ctx.strokeStyle = SJTU_RED;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // X 軸時間標籤
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    [0, 4, 8, 12, 16, 20, 23].forEach((hr) => {
      ctx.fillText(`${String(hr).padStart(2, '0')}:00`, xOf(hr), h - 8);
    });

    canvas.setAttribute(
      'aria-label',
      `${sim.monthConfig.name} 24小時負荷曲線：基線峰值 ${Math.max(...baseArr).toFixed(1)} ${unit}，調度後峰值 ${Math.max(...adjArr).toFixed(1)} ${unit}。`
    );
  }

  function renderDailyHtmlTable(sim, isAll, zr) {
    const holder = document.getElementById('dailyTableView');
    const unit = isAll ? 'MW' : 'kW';
    const tp = sim.tariffProfile;
    const tierTxt = { valley: '低谷', flat: '平段', peak: '高峰', critical: '尖峰' };

    let rows = '';
    for (let i = 0; i < 24; i++) {
      const b = isAll ? (sim.baseTotalKw[i] / 1000).toFixed(2) : zr.baseKw[i].toLocaleString();
      const a = isAll ? (sim.netGridKw[i] / 1000).toFixed(2) : zr.adjKw[i].toLocaleString();
      const dNum = isAll ? (sim.netGridKw[i] - sim.baseTotalKw[i]) / 1000 : (zr.adjKw[i] - zr.baseKw[i]);
      const dStr = isAll ? (dNum > 0 ? `+${dNum.toFixed(2)}` : dNum.toFixed(2)) : (dNum > 0 ? `+${dNum}` : String(dNum));
      const cls = i === state.currentHour ? ' class="highlight-row"' : '';
      rows += `
        <tr${cls}>
          <td>${String(i).padStart(2, '0')}:00</td>
          <td>${tierTxt[tp.tariffTier[i]]} (¥${tp.tariff[i].toFixed(2)})</td>
          <td>${b}</td>
          <td>${a}</td>
          <td style="color:${dNum < 0 ? DATA_GREEN : (dNum > 0 ? DATA_ORANGE : '#64748b')}">${dStr}</td>
        </tr>
      `;
    }

    holder.innerHTML = `
      <table class="accessible-table">
        <caption>${sim.monthConfig.name}典型日 24 小時逐時負荷明細表（單位：${unit}）</caption>
        <thead>
          <tr>
            <th scope="col">時刻</th>
            <th scope="col">上海分時電價</th>
            <th scope="col">原始基線 (${unit})</th>
            <th scope="col">調度後 (${unit})</th>
            <th scope="col">削峰/移峰變化</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  function drawAnnualChartCanvas(sim, isAll, zr) {
    const canvas = document.getElementById('annualBarCanvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 480;
    const h = canvas.clientHeight || 265;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const baseM = isAll ? sim.annual.campusMonthlyBaseMan : zr.annual.monthlyBaseMan;
    const adjM = isAll ? sim.annual.campusMonthlyNetMan : zr.annual.monthlyAdjMan;

    const padL = 44, padR = 14, padT = 16, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const maxVal = Math.max(...baseM, ...adjM, 1) * 1.15;

    ctx.strokeStyle = '#e2e8f0';
    ctx.fillStyle = '#64748b';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1].forEach((fr) => {
      const val = maxVal * fr;
      const yy = padT + ph - (val / maxVal) * ph;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + pw, yy);
      ctx.stroke();
      ctx.fillText(Math.round(val), padL - 6, yy + 4);
    });

    const slotW = pw / 12;
    const bw = Math.max(10, slotW * 0.52);

    for (let m = 0; m < 12; m++) {
      const xc = padL + slotW * (m + 0.5);
      const bx = xc - bw / 2;
      const bH = (baseM[m] / maxVal) * ph;
      const aH = (adjM[m] / maxVal) * ph;
      const isCur = m + 1 === state.month;

      // 基線淺灰背景柱（代表省下的電量高度差）
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(bx, padT + ph - bH, bw, bH);

      // 政策後實體柱（當前選中月用交大紅突出，其餘用沉穩數據綠/建築色）
      ctx.fillStyle = isCur ? SJTU_RED : (isAll ? DATA_GREEN : zr.color);
      ctx.fillRect(bx, padT + ph - aH, bw, aH);

      ctx.fillStyle = isCur ? SJTU_RED : '#475569';
      ctx.font = isCur ? '700 11px sans-serif' : '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${m + 1}月`, xc, h - 8);
    }
  }

  function renderAnnualHtmlTable(sim, isAll, zr) {
    const holder = document.getElementById('annualTableView');
    const baseM = isAll ? sim.annual.campusMonthlyBaseMan : zr.annual.monthlyBaseMan;
    const adjM = isAll ? sim.annual.campusMonthlyNetMan : zr.annual.monthlyAdjMan;

    let rows = '';
    for (let m = 0; m < 12; m++) {
      const saved = (baseM[m] - adjM[m]).toFixed(1);
      const cls = m + 1 === state.month ? ' class="highlight-row"' : '';
      rows += `
        <tr${cls}>
          <td>${m + 1}月</td>
          <td>${D.monthConfigs[m].badge.split('·')[1] || D.monthConfigs[m].badge}</td>
          <td>${baseM[m].toFixed(1)}</td>
          <td>${adjM[m].toFixed(1)}</td>
          <td style="color:${Number(saved) > 0 ? DATA_GREEN : '#64748b'}">${Number(saved) > 0 ? `-${saved}` : '0.0'}</td>
        </tr>
      `;
    }

    holder.innerHTML = `
      <table class="accessible-table">
        <caption>全年 1～12 月逐月用電量對比明細表（單位：萬度/月）</caption>
        <thead>
          <tr>
            <th scope="col">月份</th>
            <th scope="col">校曆與氣候特徵</th>
            <th scope="col">基線 (萬度)</th>
            <th scope="col">調度後 (萬度)</th>
            <th scope="col">月節電量</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  // ==================== 右側單體建築抽屜內容渲染 ====================
  function renderBuildingDrawer(sim) {
    if (!state.drawerOpen || state.selectedZoneId === 'ALL') return;
    const zr = sim.zoneResults[state.selectedZoneId];
    if (!zr) return;

    const mc = sim.monthConfig;
    const h = state.currentHour;
    const ya = zr.annual;
    const curKw = zr.adjKw[h];
    const baseKw = zr.baseKw[h];
    const diff = curKw - baseKw;

    document.getElementById('drawerPillarKicker').textContent = zr.pillarTag;
    document.getElementById('drawerZoneName').textContent = `${zr.icon} ${zr.name}`;
    document.getElementById('drawerZoneArea').textContent = `${zr.areaLabel} · 全年佔全校基線 ${ya.campusSharePct}%`;
    document.getElementById('drawerLandmarks').textContent = `📍 涵蓋地標：${zr.landmarks}`;

    document.getElementById('bdkHourLbl').textContent = `${mc.name} ${String(h).padStart(2, '0')}:00 功率`;
    document.getElementById('bdkInstantKw').textContent = `${curKw.toLocaleString()} kW`;
    document.getElementById('bdkInstantDelta').innerHTML =
      diff < -15
        ? `<span class="text-green">▼ ${diff} kW 削峰減荷</span>`
        : (diff > 15 ? `<span class="text-orange">▲ +${diff} kW 錯峰蓄能</span>` : `基線 ${baseKw.toLocaleString()} kW`);

    document.getElementById('bdkDayKwh').textContent = `${(zr.adjDayKwh / 10000).toFixed(2)} 萬度`;
    document.getElementById('bdkDayDelta').textContent =
      `較基線 ${zr.diffDayKwh <= 0 ? zr.diffDayKwh.toLocaleString() : '+' + zr.diffDayKwh.toLocaleString()} 度/日`;

    document.getElementById('bdkYearKwh').textContent = `${ya.yearAdjManKwh.toLocaleString()} 萬度`;
    document.getElementById('bdkYearShare').textContent = `全年省電 ${Math.max(0, ya.yearSavedManKwh)} 萬度`;

    document.getElementById('bdkYearCarbon').textContent = `${ya.yearCarbonSavedTons.toLocaleString()} 噸`;
    document.getElementById('bdkYearBill').textContent = `年省電費約 ${ya.yearBillSavedWan} 萬元`;

    document.getElementById('drawerNote').textContent = zr.note;
    document.getElementById('drawerTags').innerHTML = zr.activeTags.length
      ? zr.activeTags.map((t) => `<span class="bd-tag">${t}</span>`).join('')
      : `<span class="muted-inline">${mc.name}無額外季節專項介入（常規基線運行）</span>`;

    // 抽屜內迷你圖或迷你數據表
    const miniCanvas = document.getElementById('drawerMiniCanvas');
    const miniTable = document.getElementById('drawerMiniTable');

    if (state.drawerMode === 'table') {
      miniCanvas.hidden = true;
      miniTable.hidden = false;
      document.getElementById('bdMiniPeak').textContent = '逐月明細 (萬度)';
      miniTable.innerHTML = `
        <table class="accessible-table">
          <thead><tr><th scope="col">月份</th><th scope="col">基線</th><th scope="col">調度後</th></tr></thead>
          <tbody>
            ${ya.monthlyBaseMan.map((b, idx) => `
              <tr${idx + 1 === state.month ? ' class="highlight-row"' : ''}>
                <td>${idx + 1}月</td><td>${b.toFixed(1)}</td><td>${ya.monthlyAdjMan[idx].toFixed(1)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      return;
    }

    miniCanvas.hidden = false;
    miniTable.hidden = true;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = miniCanvas.clientWidth || 340;
    const ch = miniCanvas.clientHeight || 130;
    miniCanvas.width = Math.round(w * dpr);
    miniCanvas.height = Math.round(ch * dpr);
    const ctx = miniCanvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, ch);

    const pad = 10, pw = w - 20, ph = ch - 26;

    if (state.drawerMode === '24h') {
      document.getElementById('bdMiniPeak').textContent = `峰值 ${Math.max(...zr.adjKw).toLocaleString()} kW`;
      const maxV = Math.max(...zr.baseKw, ...zr.adjKw, 100) * 1.12;
      const xOf = (i) => pad + (i / 23) * pw;
      const yOf = (v) => pad + ph - (v / maxV) * ph;

      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      zr.baseKw.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      zr.adjKw.forEach((v, i) => (i === 0 ? ctx.moveTo(xOf(i), yOf(v)) : ctx.lineTo(xOf(i), yOf(v))));
      ctx.strokeStyle = SJTU_RED;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(xOf(h), yOf(zr.adjKw[h]), 4.2, 0, Math.PI * 2);
      ctx.fillStyle = SJTU_RED;
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      [0, 6, 12, 18, 23].forEach((hr) => ctx.fillText(`${hr}h`, xOf(hr), ch - 4));
    } else {
      document.getElementById('bdMiniPeak').textContent = `全年 ${ya.yearAdjManKwh} 萬度`;
      const maxM = Math.max(...ya.monthlyBaseMan, ...ya.monthlyAdjMan, 1) * 1.12;
      const slot = pw / 12;
      const bw = Math.max(8, slot * 0.55);
      for (let m = 0; m < 12; m++) {
        const xc = pad + slot * (m + 0.5);
        const bH = (ya.monthlyBaseMan[m] / maxM) * ph;
        const aH = (ya.monthlyAdjMan[m] / maxM) * ph;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(xc - bw / 2, pad + ph - bH, bw, bH);
        ctx.fillStyle = m + 1 === state.month ? SJTU_RED : DATA_GREEN;
        ctx.fillRect(xc - bw / 2, pad + ph - aH, bw, aH);
        if (m % 2 === 0 || m === 11) {
          ctx.fillStyle = '#64748b';
          ctx.font = '9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${m + 1}月`, xc, ch - 4);
        }
      }
    }
  }

  // ==================== 地圖輕量懸停提示 ====================
  function handleMapHover(zoneId, evt) {
    const tip = document.getElementById('mapHoverTip');
    if (!zoneId || !latestSim) {
      tip.hidden = true;
      return;
    }
    const zr = latestSim.zoneResults[zoneId];
    if (!zr) return;
    const h = state.currentHour;
    const diff = zr.adjKw[h] - zr.baseKw[h];

    tip.innerHTML = `
      <div style="font-weight:800;color:#0f172a;margin-bottom:2px">${zr.icon} ${zr.name}</div>
      <div style="color:#334155">
        當前功率：<strong>${zr.adjKw[h].toLocaleString()} kW</strong>
        ${diff < -15 ? `<span style="color:${DATA_GREEN};font-weight:700"> (▼${diff}kW)</span>` : (diff > 15 ? `<span style="color:${DATA_ORANGE};font-weight:700"> (▲+${diff}kW)</span>` : '')}
      </div>
      <div style="font-size:11px;color:${SJTU_RED};font-weight:700;margin-top:3px">＋ 點擊打開單體建築詳情抽屜</div>
    `;
    tip.hidden = false;
    if (evt) moveHoverTip(evt);
  }

  function moveHoverTip(e) {
    const tip = document.getElementById('mapHoverTip');
    if (tip.hidden) return;
    let x = e.clientX + 14;
    let y = e.clientY + 14;
    const rect = tip.getBoundingClientRect();
    if (x + rect.width > window.innerWidth - 12) x = e.clientX - rect.width - 14;
    if (y + rect.height > window.innerHeight - 12) y = e.clientY - rect.height - 14;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }

  // ==================== 全域統一重繪 ====================
  function renderAll() {
    latestSim = window.SJTUSimulator.run({
      month: state.month,
      dormRegime: state.dormRegime,
      policies: state.policies
    });

    window.SJTUGameMap.syncState({
      sim: latestSim,
      hour: state.currentHour,
      visualTheme: latestSim.monthConfig.visualTheme,
      selectedZoneId: state.selectedZoneId
    });

    renderTier1AndTier2Metrics(latestSim);
    renderChartsAndTables(latestSim);
    renderBuildingDrawer(latestSim);

    if (state.activePillarTab === 'dorm') {
      const da = latestSim.dormAccount;
      const cEl = document.getElementById('dpChicken');
      if (cEl) {
        cEl.textContent = da.chickenLegVouchers.toLocaleString();
        document.getElementById('dpMilkTea').textContent = da.milkTeaVouchers.toLocaleString();
        document.getElementById('dpShower').textContent = da.freeShowerCounts.toLocaleString();
      }
    }
  }

  // ==================== 事件綁定 ====================
  function bindEvents() {
    // 預設方案切換
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.tourRunning) stopGuidedTour();
        applyPreset(btn.dataset.preset);
      });
    });

    // 一鍵概覽自動輪播按鈕與導覽列控制
    document.getElementById('startTourBtn').addEventListener('click', () => {
      if (state.tourRunning) stopGuidedTour();
      else startGuidedTour();
    });

    document.getElementById('tourPrevBtn').addEventListener('click', () => {
      runTourStep(state.tourIdx - 1);
      scheduleNextTourStep();
    });
    document.getElementById('tourNextBtn').addEventListener('click', () => {
      runTourStep(state.tourIdx + 1);
      scheduleNextTourStep();
    });
    document.getElementById('tourPauseBtn').addEventListener('click', (e) => {
      state.tourPaused = !state.tourPaused;
      e.target.textContent = state.tourPaused ? '繼續' : '暫停';
      if (state.tourPaused) clearInterval(state.tourTimer);
      else scheduleNextTourStep();
    });
    document.getElementById('tourStopBtn').addEventListener('click', stopGuidedTour);

    // 首次引導氣泡關閉
    document.getElementById('dismissTipBtn').addEventListener('click', dismissOnboardingTip);

    // 24H 時間軸與自動播放
    document.getElementById('hourRangeInput').addEventListener('input', (e) => setHour(e.target.value));
    document.querySelectorAll('#tlHourLabels button').forEach((b) => {
      b.addEventListener('click', () => setHour(b.dataset.hr));
    });

    const playBtn = document.getElementById('play24hBtn');
    playBtn.addEventListener('click', () => {
      state.playing24h = !state.playing24h;
      playBtn.classList.toggle('playing', state.playing24h);
      if (state.playing24h) {
        playBtn.textContent = '⏸ 暫停播放';
        state.playTimer = setInterval(() => setHour((state.currentHour + 1) % 24), 900);
      } else {
        playBtn.textContent = '▶ 播放 24H';
        clearInterval(state.playTimer);
      }
    });

    // 圖表 / 數據表格 無障礙雙視圖切換
    document.querySelectorAll('.view-switch .vs-btn[data-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tgt = btn.dataset.target;
        const vw = btn.dataset.view;
        if (tgt === 'daily') state.dailyView = vw;
        else state.annualView = vw;

        btn.parentElement.querySelectorAll('.vs-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (latestSim) renderChartsAndTables(latestSim);
      });
    });

    // 點擊 24H 主曲線切時刻、點擊 1–12 月柱切月份
    document.getElementById('dailyPowerCanvas').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const padL = 44, padR = 16;
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)));
      setHour(Math.round(ratio * 23));
    });

    document.getElementById('annualBarCanvas').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const padL = 44, padR = 14;
      const idx = Math.floor(((e.clientX - rect.left - padL) / Math.max(1, rect.width - padL - padR)) * 12);
      if (idx >= 0 && idx < 12) setMonth(idx + 1);
    });

    document.getElementById('chartsBackAllBtn').addEventListener('click', () => closeBuildingDrawer());

    // 四大主體分頁切換
    document.querySelectorAll('.ptab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activePillarTab = btn.dataset.ptab;
        renderPillarTabPanel();
      });
    });

    // 右側單體建築抽屜事件
    document.getElementById('closeDrawerBtn').addEventListener('click', () => closeBuildingDrawer());
    document.getElementById('drawerBackdrop').addEventListener('click', () => closeBuildingDrawer());

    document.querySelectorAll('.vs-btn[data-bmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.drawerMode = btn.dataset.bmode;
        btn.parentElement.querySelectorAll('.vs-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (latestSim) renderBuildingDrawer(latestSim);
      });
    });

    document.getElementById('drawerJumpChartBtn').addEventListener('click', () => {
      document.getElementById('buildingDrawer').hidden = true;
      document.getElementById('drawerBackdrop').hidden = true;
      state.drawerOpen = false;
    });

    document.getElementById('drawerJumpCtrlBtn').addEventListener('click', () => {
      const zid = state.selectedZoneId;
      if (zid === 'east_dorm' || zid === 'west_dorm') state.activePillarTab = 'dorm';
      else if (zid === 'ecology') state.activePillarTab = 'ecology';
      else if (zid === 'medical_lab' || zid === 'canteen') state.activePillarTab = 'energy';
      else state.activePillarTab = 'building';
      renderPillarTabPanel();
      closeBuildingDrawer();
    });

    // 方法學彈窗與 Esc 鍵無障礙關閉
    const modal = document.getElementById('methodModal');
    document.getElementById('openMethodBtn').addEventListener('click', () => { modal.hidden = false; });
    document.getElementById('closeMethodBtn').addEventListener('click', () => { modal.hidden = true; });
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!modal.hidden) modal.hidden = true;
        else if (state.drawerOpen) closeBuildingDrawer();
        else if (state.tourRunning) stopGuidedTour();
      }
    });

    window.addEventListener('resize', () => {
      if (latestSim) {
        renderChartsAndTables(latestSim);
        renderBuildingDrawer(latestSim);
      }
    });
  }

  function boot() {
    initMonthControls();
    initZoneQuickBar();
    renderPillarTabPanel();
    bindEvents();

    window.SJTUGameMap.init(
      document.getElementById('campusGameCanvas'),
      'assets/sjtu_campus_map.jpg',
      {
        onHoverZone: handleMapHover,
        onMoveZone: (_id, e) => moveHoverTip(e),
        onSelectZone: (zid) => {
          document.getElementById('mapHoverTip').hidden = true;
          if (zid === 'ALL') closeBuildingDrawer();
          else openBuildingDrawer(zid);
        }
      }
    );

    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
