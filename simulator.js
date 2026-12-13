// 上海交大 SJTU-VPP 2.0 真實物理量級校準計算引擎（1～12 月獨立模擬 ＋ 真實逐月累加全年帳本）
// 核心修正：
// 1. 「現狀基線」下新增政策減碳嚴格為 0.0 噸（既有園林自然碳匯 ~680 噸/年單獨列為 existingNaturalSinkTons，絕不混入新增政策減碳）。
// 2. 僅在啟用「③ 交我辦·個人碳帳戶」時才開放師生碳幣獎金池與雞腿券/奶茶券發放；「強制拉閘」與「現狀」下獎金池嚴格為 0。
// 3. 廚餘沼氣(~135kW)、落葉生物炭(260t/年)、5751輛電瓶車(~2680度/日)、EV/校巴 V2G(~420kW)、快遞回收(~615t/年)、上海VPP退坡與150萬封頂全部按真實工程量級校準。

window.SJTUSimulator = (function () {
  function buildZoneMonthBaseKw(zone, mc) {
    const mIdx = mc.month - 1;
    const mFactor = zone.monthlyFactors[mIdx];

    if (mc.baseCurveMode === 'winter') {
      return zone.winterBaseKw.map((v) => Math.round(v * mFactor));
    }
    if (mc.baseCurveMode === 'summer') {
      return zone.summerBaseKw.map((v) => Math.round(v * mFactor));
    }

    const hvacStripRatio = {
      east_teach: 0.72,
      west_teach: 0.74,
      library: 0.73,
      east_dorm: 0.68,
      west_dorm: 0.68,
      canteen: 0.86,
      sports: 0.82,
      ecology: 0.92,
      medical_lab: 0.86
    }[zone.id] || 0.78;

    return zone.winterBaseKw.map((wVal, h) => {
      const sVal = zone.summerBaseKw[h];
      const avg = (wVal * 0.5 + sVal * 0.5) * hvacStripRatio;
      return Math.round(avg * mFactor);
    });
  }

  function simulateSingleMonth(mIdx, policies, dormRegimeId) {
    const D = window.SJTU_DATA;
    const mc = D.monthConfigs[mIdx];
    const tp = D.tariffProfiles[mc.tariffKey];
    const p = policies;
    const regime = D.dormRegimes[dormRegimeId];

    const heatF = mc.heatingFactor;       // 僅 12, 1, 2 月 > 0
    const coolF = mc.coolingFactor;       // 僅 6, 7, 8, 9 月 > 0
    const coldIslF = mc.coldIslandFactor; // 僅 6, 7, 8, 9 月 > 0
    const actF = mc.activityScale;

    const zoneResults = {};
    const baseTotalKw = new Array(24).fill(0);
    const adjGrossLoadKw = new Array(24).fill(0);

    // 僅統計「新增政策減碳量 (kgCO2/日)」，基線全 0 時嚴格等於 0！
    const carbonSavedByPillarKg = {
      energy: 0,
      building: 0,
      transport: 0,
      ecology: 0
    };

    let dormPeakSavedKwh = 0;

    D.zones.forEach((zone) => {
      const base = buildZoneMonthBaseKw(zone, mc);
      const adj = base.slice();
      const activeTags = [];
      let zonePolicyElecCarbonKg = 0;

      for (let h = 0; h < 24; h++) {
        baseTotalKw[h] += base[h];
      }

      // ==========================================================
      // 1. 【低碳建築體系】
      // ==========================================================
      // (1a) 課表聯動晚自習動態併樓
      if ((zone.id === 'east_teach' || zone.id === 'west_teach') && p.class_merge > 0) {
        const ratio = p.class_merge / 100;
        const factor = (zone.id === 'east_teach' ? 0.50 : 0.33) * (mc.month === 2 ? 0.35 : (mc.month === 8 ? 0.55 : 1.0));
        [18, 19, 20, 21, 22].forEach((h) => {
          const cut = base[h] * ratio * factor;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`晚自習併樓 (${mc.name})`);
      }

      // (1b) 主圖/包圖/文博樓「牆體錯峰預熱/預冷」（限冬 12-2月、夏 6-9月）
      if (zone.id === 'library' && p.bldg_precool > 0) {
        const intensity = p.bldg_precool / 2.0;
        if (heatF > 0) {
          [12, 13, 14].forEach((h) => {
            const add = base[h] * 0.22 * intensity * heatF;
            adj[h] += add;
            const cKg = -add * tp.marginalCarbon[h];
            carbonSavedByPillarKg.building += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          [17, 18, 19, 20].forEach((h) => {
            const cut = base[h] * 0.34 * intensity * heatF;
            adj[h] -= cut;
            const cKg = cut * tp.marginalCarbon[h];
            carbonSavedByPillarKg.building += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          activeTags.push(`冬季午間預熱 ${p.bldg_precool}°C`);
        } else if (coolF > 0) {
          [5, 6, 7, 10, 11].forEach((h) => {
            const add = base[h] * 0.19 * intensity * coolF;
            adj[h] += add;
            const cKg = -add * tp.marginalCarbon[h];
            carbonSavedByPillarKg.building += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          [12, 13, 18, 19, 20].forEach((h) => {
            const cut = base[h] * 0.28 * intensity * coolF;
            adj[h] -= cut;
            const cKg = cut * tp.marginalCarbon[h];
            carbonSavedByPillarKg.building += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          activeTags.push(`夏季錯峰預冷 ${p.bldg_precool}°C`);
        }
      }

      // (1c) 108棟宿舍（30.9萬㎡）太陽能＋熱泵水箱午後蓄熱
      if ((zone.id === 'east_dorm' || zone.id === 'west_dorm') && p.dorm_water > 0) {
        const ratio = p.dorm_water / 100;
        const scale = (zone.id === 'west_dorm' ? 1.62 : 1.0) * zone.monthlyFactors[mIdx];
        const seasonWaterNeed = heatF > 0 ? 640 : (coolF > 0 ? 300 : 450);
        const nightWaterKw = seasonWaterNeed * scale;

        [20, 21, 22, 23].forEach((h) => {
          const cut = nightWaterKw * ratio;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [12, 13, 14, 15].forEach((h) => {
          const add = nightWaterKw * 0.72 * ratio;
          adj[h] += add;
          const cKg = -add * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`熱泵午後高溫蓄熱`);
      }

      // (1d) 致遠泳池水體蓄熱＋氣膜館變壓 ＆ 食堂冷庫錯峰蓄冷
      if (zone.id === 'sports' && p.pool_coldchain > 0) {
        const ratio = p.pool_coldchain / 100;
        const mScale = zone.monthlyFactors[mIdx];
        const poolHeatBase = heatF > 0 ? 440 : (coolF > 0 ? 260 : 350);
        [11, 12, 13, 14].forEach((h) => {
          const add = poolHeatBase * 0.86 * ratio * mScale;
          adj[h] += add;
          const cKg = -add * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [17, 18, 19, 20].forEach((h) => {
          const cut = poolHeatBase * ratio * mScale;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [22, 23, 0, 1, 2, 3, 4, 5, 6, 7].forEach((h) => {
          const cut = 140 * ratio * mScale;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`泳池午間蓄熱＋氣膜變壓`);
      }

      if (zone.id === 'canteen' && p.pool_coldchain > 0) {
        const ratio = p.pool_coldchain / 100;
        const coldScale = (coolF > 0 ? 1.15 : (heatF > 0 ? 0.78 : 0.95)) * zone.monthlyFactors[mIdx];
        [14, 15].forEach((h) => {
          const add = 360 * ratio * coldScale;
          adj[h] += add;
          const cKg = -add * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        [17, 18, 19].forEach((h) => {
          const cut = 300 * ratio * coldScale;
          adj[h] -= cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`後廚冷庫下午蓄冷`);
      }

      // (1e) 宿舍「個人碳帳戶」vs「強制拉閘」
      if ((zone.id === 'east_dorm' || zone.id === 'west_dorm') && regime.peakCutRatio > 0) {
        const seasonCutWeight = (heatF > 0 || coolF > 0) ? 1.0 : 0.42;
        const targetHours = coolF > 0 ? [12, 13, 18, 19, 20, 21] : [18, 19, 20, 21];
        targetHours.forEach((h) => {
          const cut = base[h] * regime.peakCutRatio * seasonCutWeight;
          adj[h] -= cut;
          dormPeakSavedKwh += cut;
          const cKg = cut * tp.marginalCarbon[h];
          carbonSavedByPillarKg.building += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(dormRegimeId === 'vpp_coin' ? '🌟 交我辦碳幣響應' : '⚠️ 強制拉閘限功率');
      }

      // ==========================================================
      // 2. 【低碳交通體系】真實校準：5,751 輛電瓶車（全校日充電約 2,680 kWh，尖峰 ~670 kW）＋ 教工 EV / 純電校巴 V2G
      // ==========================================================
      if (zone.id === 'east_dorm' || zone.id === 'west_dorm') {
        // 東區佔 38%，西區佔 62%（合計權重 = 1.00，全校滿載日傍晚充電總量 = 105+220+265+235+155+80 = 1060 * 2.53 ≈ 2,682 kWh/日！）
        const share = (zone.id === 'west_dorm' ? 0.62 : 0.38) * zone.monthlyFactors[mIdx];
        const campusRawEveningCharge = { 17: 265, 18: 560, 19: 670, 20: 595, 21: 390, 22: 200 }; // 合計 2,680 kWh/日

        const carportShare = (p.pv_carport / 100) * 0.42 * mc.pvScale;
        const swapShare = (p.battery_swap / 100) * 0.38;
        const remainingShare = Math.max(0, 1 - carportShare - swapShare);
        const nightShiftShare = remainingShare * (p.ebike_night / 100);
        const totalMovedRatio = Math.min(0.95, carportShare + swapShare + nightShiftShare);

        if (totalMovedRatio > 0) {
          let movedEnergyKwh = 0;
          Object.entries(campusRawEveningCharge).forEach(([hStr, kw]) => {
            const h = Number(hStr);
            const cut = kw * share * totalMovedRatio;
            adj[h] -= cut;
            movedEnergyKwh += cut;
            const cKg = cut * tp.marginalCarbon[h];
            carbonSavedByPillarKg.transport += cKg;
            zonePolicyElecCarbonKg += cKg;
          });

          // 消除整夜浮充待機損耗（約 6% 無效電耗）
          [23, 0, 1, 2, 3, 4].forEach((h) => {
            const floatSave = 28 * share * totalMovedRatio;
            adj[h] -= floatSave;
            const cKg = floatSave * tp.marginalCarbon[h];
            carbonSavedByPillarKg.transport += cKg;
            zonePolicyElecCarbonKg += cKg;
          });

          if (nightShiftShare > 0) {
            const nightEnergy = movedEnergyKwh * (nightShiftShare / totalMovedRatio);
            const perHourAdd = nightEnergy / 4;
            [1, 2, 3, 4].forEach((h) => {
              adj[h] += perHourAdd;
              const cKg = -perHourAdd * tp.marginalCarbon[h];
              carbonSavedByPillarKg.transport += cKg;
              zonePolicyElecCarbonKg += cKg;
            });
            activeTags.push(`5751輛電瓶車凌晨充電`);
          }

          if (swapShare > 0) {
            const swapEnergy = movedEnergyKwh * (swapShare / totalMovedRatio);
            [11, 12, 13].forEach((h) => {
              const add = (swapEnergy * 0.65) / 3;
              adj[h] += add;
              const cKg = -add * tp.marginalCarbon[h];
              carbonSavedByPillarKg.transport += cKg;
              zonePolicyElecCarbonKg += cKg;
            });
            [2, 3].forEach((h) => {
              const add = (swapEnergy * 0.35) / 2;
              adj[h] += add;
              const cKg = -add * tp.marginalCarbon[h];
              carbonSavedByPillarKg.transport += cKg;
              zonePolicyElecCarbonKg += cKg;
            });
            activeTags.push(`共享換電櫃錯峰儲電`);
          }
        }
      }

      // 行政辦公區教職工電動汽車（EV）停車場 ＋ 純電校巴車隊 V2G 尖峰反向放電（滿額約 420 kW，度夏/度冬尖峰月執行）
      if (zone.id === 'west_teach' && p.battery_swap > 0 && (heatF > 0 || coolF > 0)) {
        const v2gKw = 420 * (p.battery_swap / 80) * actF;
        const v2gHours = mc.tariffKey === 'summer_critical' ? [12, 13] : [19, 20];
        const rechargeHours = mc.tariffKey === 'summer_critical' ? [15, 16] : [13, 14];
        v2gHours.forEach((h) => {
          adj[h] -= v2gKw;
          const cKg = v2gKw * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        rechargeHours.forEach((h) => {
          adj[h] += v2gKw * 1.07;
          const cKg = -v2gKw * 1.07 * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`教工 EV＋純電校巴 V2G`);
      }

      // 東中院 & 食堂外光伏遮陽車棚午間追光補電落點
      if ((zone.id === 'east_teach' || zone.id === 'canteen') && p.pv_carport > 0) {
        const carportAdd = (zone.id === 'east_teach' ? 95 : 65) * (p.pv_carport / 60) * actF;
        [11, 12, 13, 14].forEach((h) => {
          adj[h] += carportAdd;
          const cKg = -carportAdd * tp.marginalCarbon[h];
          carbonSavedByPillarKg.transport += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`光伏車棚午間直充`);
      }

      // ==========================================================
      // 3. 【低碳能源體系】分月餘熱回收 ＋ 思源湖水源熱泵
      // ==========================================================
      if (p.waste_heat > 0) {
        const ratio = p.waste_heat / 100;
        if (zone.id === 'library' && heatF > 0) {
          for (let h = 7; h <= 21; h++) {
            const save = 310 * ratio * heatF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`機房餘熱供主圖暖氣 (12–2月)`);
        }
        if (zone.id === 'east_dorm') {
          const waterHeatSave = (heatF > 0 ? 190 : (coolF > 0 ? 90 : 135)) * zone.monthlyFactors[mIdx];
          for (let h = 11; h <= 22; h++) {
            const save = waterHeatSave * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`機房餘熱預熱洗澡水`);
        }
        if (zone.id === 'canteen') {
          const dishSave = 220 * zone.monthlyFactors[mIdx];
          [7, 8, 11, 12, 13, 17, 18, 19].forEach((h) => {
            const save = dishSave * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          });
          activeTags.push(`冷庫冷凝排熱燒洗碗水`);
        }
        if (zone.id === 'medical_lab') {
          for (let h = 0; h < 24; h++) {
            const save = 180 * ratio;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.energy += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`🔒紅線保供＋機房餘熱降PUE`);
        }
      } else if (zone.id === 'medical_lab') {
        activeTags.push(`🔒24H醫療與實驗紅線鎖定`);
      }

      const hvacSeasonWeight = Math.max(heatF, coolF);
      if (p.lake_biogas > 0 && hvacSeasonWeight > 0 && (zone.id === 'library' || zone.id === 'west_teach' || zone.id === 'canteen')) {
        const ratio = p.lake_biogas / 100;
        for (let h = 8; h <= 21; h++) {
          const save = base[h] * 0.13 * ratio * hvacSeasonWeight;
          adj[h] -= save;
          const cKg = save * tp.marginalCarbon[h];
          carbonSavedByPillarKg.energy += cKg;
          zonePolicyElecCarbonKg += cKg;
        }
        activeTags.push(`思源湖水源熱泵${heatF > 0 ? '供暖' : '供冷'}`);
      }

      // ==========================================================
      // 4. 【低碳生態體系】6–9 月冷島降溫 ＋ 中水回用 ＋ 暗夜護鳥路燈
      // ==========================================================
      if (p.lake_microclimate > 0) {
        const ratio = p.lake_microclimate / 100;
        if (coldIslF > 0 && ['library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm', 'canteen'].includes(zone.id)) {
          for (let h = 10; h <= 21; h++) {
            const save = base[h] * 0.065 * ratio * coldIslF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.ecology += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          if (zone.id === 'library' || zone.id === 'east_teach') {
            activeTags.push(`湖系冷島降溫省冷氣 (6–9月)`);
          }
        }
        if (zone.id === 'ecology') {
          for (let h = 0; h < 24; h++) {
            const save = 38 * ratio * actF;
            adj[h] -= save;
            const cKg = save * tp.marginalCarbon[h];
            carbonSavedByPillarKg.ecology += cKg;
            zonePolicyElecCarbonKg += cKg;
          }
          activeTags.push(`海綿中水濕地回用`);
        }
      }

      if (zone.id === 'ecology' && p.dark_sky_recycle > 0) {
        const ratio = p.dark_sky_recycle / 100;
        [17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6].forEach((h) => {
          const factor = (h >= 0 && h <= 5) ? 0.68 : 0.48;
          const save = base[h] * factor * ratio;
          adj[h] -= save;
          const cKg = save * tp.marginalCarbon[h];
          carbonSavedByPillarKg.ecology += cKg;
          zonePolicyElecCarbonKg += cKg;
        });
        activeTags.push(`暗夜護鳥微光光伏路燈`);
      }

      if (zone.id === 'ecology' && p.fallen_leaves > 0 && mc.biocharAnnualShare > 0) {
        activeTags.push(`秋冬落葉生物炭固碳季`);
      }

      for (let h = 0; h < 24; h++) {
        adj[h] = Math.max(Math.round(base[h] * 0.18), Math.round(adj[h]));
        adjGrossLoadKw[h] += adj[h];
      }

      const baseDayKwh = base.reduce((a, b) => a + b, 0);
      const adjDayKwh = adj.reduce((a, b) => a + b, 0);

      let zoneBaseBill = 0;
      let zoneAdjBill = 0;
      for (let h = 0; h < 24; h++) {
        zoneBaseBill += base[h] * tp.tariff[h];
        zoneAdjBill += adj[h] * tp.tariff[h];
      }

      zoneResults[zone.id] = {
        ...zone,
        baseKw: base,
        adjKw: adj,
        baseDayKwh,
        adjDayKwh,
        diffDayKwh: adjDayKwh - baseDayKwh,
        dayElecCarbonSavedKg: zonePolicyElecCarbonKg,
        dayBillSavedYuan: zoneBaseBill - zoneAdjBill,
        activeTags
      };
    });

    // ==========================================================
    // 5. 本地綠電供給（9.6MWp 屋頂光電 + 12.5噸/日食堂廚餘沼氣 CHP ~135kW）
    // ==========================================================
    const pvTemplateArr = D.pvTemplates[mc.pvTemplate];
    const pvKw = new Array(24).fill(0);
    const biogasKw = new Array(24).fill(0);
    const netGridKw = new Array(24).fill(0);
    const canteenFactor = D.zones.find((z) => z.id === 'canteen').monthlyFactors[mIdx];

    for (let h = 0; h < 24; h++) {
      pvKw[h] = Math.round(pvTemplateArr[h] * mc.pvScale * (p.rooftop_pv / 100));
      // 真實物理校準：日均 12.5 噸廚餘 → 白天 135 kW、夜間 85 kW（滿載日發電約 2,785 kWh）
      biogasKw[h] = Math.round(((h >= 6 && h <= 22) ? 135 : 85) * canteenFactor * (p.lake_biogas / 100));
      carbonSavedByPillarKg.energy += (pvKw[h] + biogasKw[h]) * tp.marginalCarbon[h];
      netGridKw[h] = Math.max(0, Math.round(adjGrossLoadKw[h] - pvKw[h] - biogasKw[h]));
    }

    const baseTotalDayKwh = baseTotalKw.reduce((a, b) => a + b, 0);
    const netTotalDayKwh = netGridKw.reduce((a, b) => a + b, 0);
    const greenGenDayKwh = pvKw.reduce((a, b) => a + b, 0) + biogasKw.reduce((a, b) => a + b, 0);

    const basePeakKw = Math.max(...baseTotalKw);
    const netPeakKw = Math.max(...netGridKw);
    const peakWindowShavedKwList = tp.peakHours.map((h) => Math.max(0, baseTotalKw[h] - netGridKw[h]));
    const avgPeakWindowShavedKw = peakWindowShavedKwList.reduce((a, b) => a + b, 0) / tp.peakHours.length;
    const maxPeakShavedKw = Math.max(0, basePeakKw - netPeakKw);

    let baseBillYuan = 0;
    let netBillYuan = 0;
    let baseDynamicCarbonKg = 0;
    let netDynamicCarbonKg = 0;

    for (let h = 0; h < 24; h++) {
      baseBillYuan += baseTotalKw[h] * tp.tariff[h];
      netBillYuan += netGridKw[h] * tp.tariff[h];
      baseDynamicCarbonKg += baseTotalKw[h] * tp.marginalCarbon[h];
      netDynamicCarbonKg += netGridKw[h] * tp.marginalCarbon[h];
    }

    const dailyBillSavedYuan = baseBillYuan - netBillYuan;
    const peakWindowSavedKwh = peakWindowShavedKwList.reduce((a, b) => a + b, 0);
    const vppResponseDaySubsidyYuan = mc.vppResponseDays > 0 ? peakWindowSavedKwh * 3.0 : 0;

    // ==========================================================
    // 6. 生態與 Scope 3 非電力項（真實物理量級校準 + 基線淨化！）
    // ==========================================================
    // 1) 秋冬落葉生物炭：約 320 噸乾落葉 → 滿額全年固碳 260,000 kg (260 噸 CO2)，集中於 11月(45%) 與 12月(55%)
    const monthTotalBiocharKg = 260000 * (p.fallen_leaves / 100) * mc.biocharAnnualShare;
    const biocharDailyKg = Math.round(monthTotalBiocharKg / mc.days);

    // 2) 校園既有林木濕地自然碳匯底盤（全年約 680 噸，單獨列出供參考，絕不混入「新增政策減碳」！）
    const sinkSeasonScale = mc.baseCurveMode === 'summer' ? 1.32 : (mc.baseCurveMode === 'mild' ? 1.04 : 0.55);
    const existingNaturalSinkDailyKg = Math.round(1860 * sinkSeasonScale);

    // 3) 驛站快遞紙箱瓶罐回收（平日滿參與 2,100 kg/日，11月雙11 +35%）+ 中水回用省市政水務電碳排 (820 kg/日)
    const novBoost = mc.month === 11 ? 1.35 : 1.0;
    const recycleOnlyDailyKg = Math.round(2100 * actF * novBoost * (p.dark_sky_recycle / 100));
    const greywaterCarbonDailyKg = Math.round(820 * actF * (p.lake_microclimate / 100));
    const recycleScope3DailyKg = recycleOnlyDailyKg + greywaterCarbonDailyKg;

    // 注意：此處只加「新增政策產生」的生物炭與回收中水減碳，不加既有自然碳匯！
    carbonSavedByPillarKg.ecology += biocharDailyKg + recycleScope3DailyKg;

    zoneResults.ecology.dayNonElecCarbonKg = biocharDailyKg + greywaterCarbonDailyKg;
    zoneResults.west_dorm.dayNonElecCarbonKg = Math.round(recycleOnlyDailyKg * 0.62);
    zoneResults.east_dorm.dayNonElecCarbonKg = Math.round(recycleOnlyDailyKg * 0.38);

    const dynamicElecCarbonSavedKg = baseDynamicCarbonKg - netDynamicCarbonKg;
    const staticElecCarbonSavedKg = (baseTotalDayKwh - netTotalDayKwh) * D.staticCarbonFactor;
    const totalPolicyCarbonSavedKg = dynamicElecCarbonSavedKg + biocharDailyKg + recycleScope3DailyKg;

    // 宿舍「交我辦·個人碳帳戶」獎金池（嚴格規則：僅在啟用 vpp_coin 制度時發放；強制拉閘或現狀下獎金池為 0！）
    const isVppCoinActive = dormRegimeId === 'vpp_coin';
    const dormVppBonusYuan = isVppCoinActive ? Math.round(dormPeakSavedKwh * regime.subsidyPerKwh) : 0;
    const dormSelfBillSavedYuan = Math.round(dormPeakSavedKwh * 0.6);
    const gateEcoFeeDailyYuan = isVppCoinActive ? Math.round(2200 * actF * (p.dark_sky_recycle / 100)) : 0;
    const recycleCoinBonusYuan = isVppCoinActive ? Math.round(1200 * actF * novBoost * (p.dark_sky_recycle / 100)) : 0;
    const studentCarbonPoolDailyYuan = isVppCoinActive ? (dormVppBonusYuan + gateEcoFeeDailyYuan + recycleCoinBonusYuan) : 0;

    let comfortScore = 88 + regime.comfortDelta;
    if (p.pv_carport >= 30) comfortScore += 2;
    if (p.battery_swap >= 30) comfortScore += 2;
    if (p.ebike_night >= 50) comfortScore += 1;
    if (p.lake_microclimate >= 50) comfortScore += 1;
    if (p.class_merge > 75) comfortScore -= 2;
    comfortScore = Math.max(32, Math.min(98, Math.round(comfortScore)));

    return {
      mc,
      tp,
      zoneResults,
      baseTotalKw,
      adjGrossLoadKw,
      pvKw,
      biogasKw,
      netGridKw,
      baseTotalDayKwh,
      netTotalDayKwh,
      greenGenDayKwh,
      basePeakKw,
      netPeakKw,
      maxPeakShavedKw,
      avgPeakWindowShavedKw,
      dailyBillSavedYuan,
      vppResponseDaySubsidyYuan,
      baseDynamicCarbonKg,
      dynamicElecCarbonSavedKg,
      staticElecCarbonSavedKg,
      biocharDailyKg,
      existingNaturalSinkDailyKg,
      recycleScope3DailyKg,
      totalPolicyCarbonSavedKg,
      comfortScore,
      carbonSavedByPillarKg,
      dormAccount: {
        dormPeakSavedKwh: Math.round(dormPeakSavedKwh),
        dormVppBonusYuan,
        dormSelfBillSavedYuan,
        gateEcoFeeDailyYuan,
        recycleCoinBonusYuan,
        studentCarbonPoolDailyYuan,
        chickenLegVouchers: Math.floor(studentCarbonPoolDailyYuan / 8),
        milkTeaVouchers: Math.floor(studentCarbonPoolDailyYuan / 12),
        freeShowerCounts: isVppCoinActive ? Math.floor((studentCarbonPoolDailyYuan + dormSelfBillSavedYuan) / 2.5) : 0,
        regime
      }
    };
  }

  function run(state) {
    const D = window.SJTU_DATA;
    const p = state.policies;
    const viewedMonthIdx = Math.max(0, Math.min(11, (state.month || 12) - 1));

    const allMonths = [];
    for (let m = 0; m < 12; m++) {
      allMonths.push(simulateSingleMonth(m, p, state.dormRegime));
    }

    const campusMonthlyBaseMan = [];
    const campusMonthlyNetMan = [];
    const campusMonthlyGreenMan = [];

    let annualBaseKwh = 0;
    let annualNetKwh = 0;
    let annualGreenKwh = 0;
    let annualBillSavedYuan = 0;
    let annualNetSchoolVppYuan = 0;
    let annualBaseCarbonKg = 0;
    let annualPolicySavedCarbonKg = 0;
    let annualExistingSinkKg = 0;
    let annualBiocharKg = 0;
    let annualRecycleKg = 0;
    let peakSeasonVppCapSumKw = 0;
    let peakSeasonCount = 0;

    const annualPillarCarbonTons = { energy: 0, building: 0, transport: 0, ecology: 0 };

    const zoneAnnualMap = {};
    D.zones.forEach((z) => {
      zoneAnnualMap[z.id] = {
        monthlyBaseMan: [],
        monthlyAdjMan: [],
        yearBaseManKwh: 0,
        yearAdjManKwh: 0,
        yearCarbonKg: 0,
        yearBillYuan: 0
      };
    });

    for (let m = 0; m < 12; m++) {
      const ms = allMonths[m];
      const days = ms.mc.days;

      const mBaseMan = (ms.baseTotalDayKwh * days) / 10000;
      const mNetMan = (ms.netTotalDayKwh * days) / 10000;
      const mGreenMan = (ms.greenGenDayKwh * days) / 10000;

      campusMonthlyBaseMan.push(Number(mBaseMan.toFixed(1)));
      campusMonthlyNetMan.push(Number(mNetMan.toFixed(1)));
      campusMonthlyGreenMan.push(Number(mGreenMan.toFixed(1)));

      annualBaseKwh += ms.baseTotalDayKwh * days;
      annualNetKwh += ms.netTotalDayKwh * days;
      annualGreenKwh += ms.greenGenDayKwh * days;
      annualBillSavedYuan += ms.dailyBillSavedYuan * days;

      const netSchoolDayVpp = Math.max(0, ms.vppResponseDaySubsidyYuan - ms.dormAccount.dormVppBonusYuan);
      annualNetSchoolVppYuan += netSchoolDayVpp * ms.mc.vppResponseDays;

      if (ms.mc.vppResponseDays >= 4) {
        peakSeasonVppCapSumKw += ms.avgPeakWindowShavedKw;
        peakSeasonCount++;
      }

      annualBaseCarbonKg += ms.baseDynamicCarbonKg * days;
      annualPolicySavedCarbonKg += ms.totalPolicyCarbonSavedKg * days;
      annualExistingSinkKg += ms.existingNaturalSinkDailyKg * days;
      annualBiocharKg += ms.biocharDailyKg * days;
      annualRecycleKg += ms.recycleScope3DailyKg * days;

      annualPillarCarbonTons.energy += (ms.carbonSavedByPillarKg.energy * days) / 1000;
      annualPillarCarbonTons.building += (ms.carbonSavedByPillarKg.building * days) / 1000;
      annualPillarCarbonTons.transport += (ms.carbonSavedByPillarKg.transport * days) / 1000;
      annualPillarCarbonTons.ecology += (ms.carbonSavedByPillarKg.ecology * days) / 1000;

      D.zones.forEach((z) => {
        const zr = ms.zoneResults[z.id];
        const za = zoneAnnualMap[z.id];
        const zbMan = (zr.baseDayKwh * days) / 10000;
        const zaMan = (zr.adjDayKwh * days) / 10000;
        za.monthlyBaseMan.push(Number(zbMan.toFixed(2)));
        za.monthlyAdjMan.push(Number(zaMan.toFixed(2)));
        za.yearBaseManKwh += zbMan;
        za.yearAdjManKwh += zaMan;
        za.yearCarbonKg += (zr.dayElecCarbonSavedKg + (zr.dayNonElecCarbonKg || 0)) * days;
        za.yearBillYuan += zr.dayBillSavedYuan * days;
      });
    }

    // 《滬發改規範〔2025〕5號》：基準 50 元/kW·年，2026年並網退坡 5% 為 47.5 元/kW·年，且單平台每年最高獎勵上限 150 萬元！
    const certifiedVppKw = peakSeasonCount > 0 ? peakSeasonVppCapSumKw / peakSeasonCount : 0;
    const annualCapacitySubsidyYuan = Math.min(1500000, certifiedVppKw * 47.5);

    // 輕資產 VPP 與四大主體改造投資 CapEx（萬元）
    let capexWan = 0;
    capexWan += (p.class_merge > 0 ? 28 : 0) + (p.bldg_precool > 0 ? 42 : 0); // 軟體與樓宇BA策略升級（依託既有平台）
    capexWan += (p.dorm_water / 100) * 78;        // 108棟宿舍既有熱泵智慧時序控制器改造
    capexWan += (p.pool_coldchain / 100) * 62;    // 致遠泳池與九大食堂冷庫智控終端
    capexWan += (p.ebike_night / 100) * 115;      // 5,751輛電瓶車車棚分時智慧插座升級
    capexWan += (p.pv_carport / 100) * 260;       // 教學區/食堂光伏遮陽車棚
    capexWan += (p.battery_swap / 100) * 240;     // 校企合作換電櫃接入＋行政區教工 EV V2G 雙向樁配套
    capexWan += (p.rooftop_pv / 100) * 3600;      // 9.6 MWp 屋頂分佈式光伏擴建（3.75元/W）
    capexWan += (p.waste_heat / 100) * 390;       // 圖文機房與食堂冷庫熱回收管網
    capexWan += (p.lake_biogas / 100) * 540;      // 思源湖水源熱泵與 12.5t/日廚餘沼氣撬裝站
    capexWan += (p.fallen_leaves / 100) * 85;     // 校園落葉生物炭熱解裝置
    capexWan += (p.lake_microclimate / 100) * 180;
    capexWan += (p.dark_sky_recycle / 100) * 135;

    const annualTotalBenefitWan = Math.max(
      0,
      (annualBillSavedYuan + annualNetSchoolVppYuan + annualCapacitySubsidyYuan) / 10000
    );
    const paybackYears = capexWan === 0 ? 0 : (annualTotalBenefitWan > 0.5 ? capexWan / annualTotalBenefitWan : 99);

    const annualBaseManTotal = Math.round(annualBaseKwh / 10000);
    const annualNetManTotal = Math.round(annualNetKwh / 10000);

    const cur = allMonths[viewedMonthIdx];
    let sumZonesYearCarbonTons = 0;

    D.zones.forEach((z) => {
      const za = zoneAnnualMap[z.id];
      const zr = cur.zoneResults[z.id];
      const yBase = Number(za.yearBaseManKwh.toFixed(1));
      const yAdj = Number(za.yearAdjManKwh.toFixed(1));
      const yCarb = Math.max(0, Math.round(za.yearCarbonKg / 1000));
      sumZonesYearCarbonTons += yCarb;
      zr.annual = {
        monthlyBaseMan: za.monthlyBaseMan,
        monthlyAdjMan: za.monthlyAdjMan,
        yearBaseManKwh: yBase,
        yearAdjManKwh: yAdj,
        yearSavedManKwh: Number((yBase - yAdj).toFixed(1)),
        yearCarbonSavedTons: yCarb,
        yearBillSavedWan: Number(Math.max(0, za.yearBillYuan / 10000).toFixed(1)),
        campusSharePct: Number(((yBase / Math.max(1, annualBaseManTotal)) * 100).toFixed(1))
      };
    });

    const annualBaseCarbonTons = Math.round(annualBaseCarbonKg / 1000);
    const annualTotalCarbonSavedTons = Math.max(0, Math.round(annualPolicySavedCarbonKg / 1000));
    const annualExistingSinkTons = Math.round(annualExistingSinkKg / 1000);
    const campusSharedGreenCarbonTons = Math.max(0, annualTotalCarbonSavedTons - sumZonesYearCarbonTons);

    return {
      monthConfig: cur.mc,
      tariffProfile: cur.tp,
      zoneResults: cur.zoneResults,
      baseTotalKw: cur.baseTotalKw,
      adjGrossLoadKw: cur.adjGrossLoadKw,
      pvKw: cur.pvKw,
      biogasKw: cur.biogasKw,
      netGridKw: cur.netGridKw,
      annual: {
        months: D.months,
        monthNotes: D.monthConfigs.map((c) => `${c.icon} ${c.badge}｜${c.tempText}`),
        campusMonthlyBaseMan,
        campusMonthlyNetMan,
        campusMonthlyGreenMan,
        annualBaseManTotal,
        annualNetManTotal,
        annualSavedManTotal: annualBaseManTotal - annualNetManTotal,
        annualGreenManTotal: Math.round(annualGreenKwh / 10000),
        annualBaseCarbonTons,
        annualTotalCarbonSavedTons,       // 純新增政策減碳量（基線全0時 = 0！）
        sumZonesYearCarbonTons,           // 9大單區節電/移峰/回收減碳合計
        campusSharedGreenCarbonTons,      // 校級併網屋頂光電＋沼氣發電減碳合計（解釋總帳構成！）
        annualExistingSinkTons,           // 既有園林自然碳匯底盤 (~680 噸/年)
        annualBiocharTons: Math.round(annualBiocharKg / 1000),
        annualRecycleTons: Math.round(annualRecycleKg / 1000),
        certifiedVppMw: Number((certifiedVppKw / 1000).toFixed(2)),
        annualCapacitySubsidyWan: Number((annualCapacitySubsidyYuan / 10000).toFixed(1)),
        annualPillarCarbonTons: {
          energy: Math.max(0, annualPillarCarbonTons.energy),
          building: Math.max(0, annualPillarCarbonTons.building),
          transport: Math.max(0, annualPillarCarbonTons.transport),
          ecology: Math.max(0, annualPillarCarbonTons.ecology)
        }
      },
      kpis: {
        baseTotalDayKwh: cur.baseTotalDayKwh,
        netTotalDayKwh: cur.netTotalDayKwh,
        greenGenDayKwh: cur.greenGenDayKwh,
        energySavedPct: ((cur.baseTotalDayKwh - cur.netTotalDayKwh) / Math.max(1, cur.baseTotalDayKwh)) * 100,
        basePeakMw: cur.basePeakKw / 1000,
        netPeakMw: cur.netPeakKw / 1000,
        maxPeakShavedMw: cur.maxPeakShavedKw / 1000,
        avgPeakWindowShavedMw: cur.avgPeakWindowShavedKw / 1000,
        peakShavedPct: ((cur.basePeakKw - cur.netPeakKw) / Math.max(1, cur.basePeakKw)) * 100,
        baseDynamicCarbonTons: cur.baseDynamicCarbonKg / 1000,
        dynamicElecCarbonSavedTons: cur.dynamicElecCarbonSavedKg / 1000,
        staticElecCarbonSavedTons: cur.staticElecCarbonSavedKg / 1000,
        totalPolicyCarbonSavedTons: Math.max(0, cur.totalPolicyCarbonSavedKg / 1000),
        existingNaturalSinkDailyTons: cur.existingNaturalSinkDailyKg / 1000,
        dailyBillSavedYuan: cur.dailyBillSavedYuan,
        vppResponseDaySubsidyYuan: cur.vppResponseDaySubsidyYuan,
        annualTotalBenefitWan,
        capexWan,
        paybackYears,
        comfortScore: cur.comfortScore
      },
      dormAccount: cur.dormAccount,
      pillarCarbonTons: {
        energy: Math.max(0, cur.carbonSavedByPillarKg.energy / 1000),
        building: Math.max(0, cur.carbonSavedByPillarKg.building / 1000),
        transport: Math.max(0, cur.carbonSavedByPillarKg.transport / 1000),
        ecology: Math.max(0, cur.carbonSavedByPillarKg.ecology / 1000)
      }
    };
  }

  return { run };
})();
