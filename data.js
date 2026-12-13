// 上海交通大學（閔行校區）SJTU-VPP 2.0 真實校準數據庫（1～12 月全週期 × 24h）
// 校準依據：
// 1. 《上海交通大學 2023–2024 年度節能管理工作情況報告》（交大資訊公開網）：
//    全校總建築面積約 247.5 萬㎡，年綜合能耗 82,875 噸標準煤（33.48 kgce/㎡），年用水 571.16 萬噸；
//    閔行主校區佔地約 5,000 餘畝（309.25 公頃），既有建築總面積約 130.9 萬㎡（其中學生宿舍 100–108 棟共 30.9 萬㎡，近 3 萬名學生）。
// 2. 交大校園真實設施錨點：生活園區實名登記電動自行車約 5,751 輛；陳瑞球樓、東上院、東中院已建屋頂並網光伏；
//    學生公寓已實現「屋頂太陽能＋空氣源熱泵」熱水聯供及高精度智慧電錶分戶計量；中意綠色能源樓（LEED 金牌）與閔行能源保障樓地源熱泵示範。
// 3. 電價政策：《滬發改價管〔2022〕50號》上海市兩部制工商業分時電價（12–1月晚尖峰、7–8月午尖峰、9月夏季高峰、春秋常規分時）。
// 4. VPP 政策：《上海市用戶側虛擬電廠建設實施方案（2025–2027年）》及《滬發改規範〔2025〕5號》（調節能力獎勵基準 50 元/kW·年，2026年退坡5%為 47.5 元/kW·年，單平台上限 150 萬元/年；全年精準削峰響應保守取 22 天）。

window.SJTU_DATA = {
  hours: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`),
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  staticCarbonFactor: 0.57, // 國家生態環境部全國電網平均排放因子 ~0.5703 kgCO2/kWh

  // 上海市 4 套真實月度分時電價與華東電網逐時邊際碳排放因子
  tariffProfiles: {
    winter_critical: {
      label: '冬季尖峰電價（19–21時尖峰 ¥1.48｜午間平段 ¥0.66｜低谷 ¥0.28）',
      shortTag: '冬季晚尖峰 ¥1.48',
      peakHours: [18, 19, 20],
      criticalHours: [19, 20],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 0.66,
        1.18,
        1.48, 1.48,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak',
        'flat','flat','flat','flat','flat','flat','flat',
        'peak',
        'critical','critical',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.44, 0.42, 0.41, 0.41, 0.42, 0.45,
        0.54, 0.61, 0.68, 0.67, 0.58, 0.45,
        0.40, 0.39, 0.42, 0.51, 0.60, 0.69,
        0.74, 0.77, 0.76, 0.66, 0.53, 0.47
      ]
    },
    summer_critical: {
      label: '盛夏尖峰電價（12–14時午尖峰 ¥1.48｜18–21時晚高峰 ¥1.18）',
      shortTag: '夏季午尖峰 ¥1.48',
      peakHours: [12, 13, 18, 19, 20],
      criticalHours: [12, 13],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18, 1.18,
        1.48, 1.48,
        1.18,
        0.66, 0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak','peak',
        'critical','critical',
        'peak',
        'flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.45, 0.43, 0.42, 0.42, 0.43, 0.46,
        0.53, 0.59, 0.64, 0.58, 0.48, 0.39,
        0.37, 0.38, 0.44, 0.55, 0.63, 0.70,
        0.75, 0.78, 0.76, 0.68, 0.56, 0.49
      ]
    },
    summer_high: {
      label: '初秋夏季分時（高峰 ¥1.18｜平段 ¥0.66｜低谷 ¥0.28）',
      shortTag: '9月高峰 ¥1.18',
      peakHours: [12, 13, 18, 19, 20],
      criticalHours: [],
      tariff: [
        0.28, 0.28, 0.28, 0.28, 0.28, 0.28,
        0.66, 0.66,
        1.18, 1.18, 1.18, 1.18, 1.18, 1.18, 1.18,
        0.66, 0.66, 0.66,
        1.18, 1.18, 1.18,
        0.66,
        0.28, 0.28
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak','peak','peak','peak','peak',
        'flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.44, 0.42, 0.41, 0.41, 0.42, 0.45,
        0.52, 0.58, 0.62, 0.55, 0.46, 0.38,
        0.37, 0.38, 0.43, 0.53, 0.61, 0.68,
        0.73, 0.75, 0.73, 0.65, 0.54, 0.48
      ]
    },
    other_standard: {
      label: '春秋常規分時（高峰 ¥1.06｜平段 ¥0.66｜低谷 ¥0.33）',
      shortTag: '常規分時 ¥1.06',
      peakHours: [18, 19, 20],
      criticalHours: [],
      tariff: [
        0.33, 0.33, 0.33, 0.33, 0.33, 0.33,
        0.66, 0.66,
        1.06, 1.06, 1.06,
        0.66, 0.66, 0.66, 0.66, 0.66, 0.66, 0.66,
        1.06, 1.06, 1.06,
        0.66,
        0.33, 0.33
      ],
      tariffTier: [
        'valley','valley','valley','valley','valley','valley',
        'flat','flat',
        'peak','peak','peak',
        'flat','flat','flat','flat','flat','flat','flat',
        'peak','peak','peak',
        'flat',
        'valley','valley'
      ],
      marginalCarbon: [
        0.43, 0.41, 0.40, 0.40, 0.41, 0.44,
        0.51, 0.57, 0.62, 0.56, 0.47, 0.39,
        0.36, 0.36, 0.40, 0.49, 0.58, 0.65,
        0.70, 0.72, 0.70, 0.62, 0.51, 0.46
      ]
    }
  },

  // 閔行校區可利用大跨度屋頂（滿鋪約 9.6 MWp，按上海年均 ~1,120 等效利用小時數、含陰雨梅雨折減校準月均日出力曲線，kW）
  pvTemplates: {
    winter: [0, 0, 0, 0, 0, 0, 0, 120, 760, 1780, 2720, 3340, 3560, 3300, 2520, 1430, 390, 20, 0, 0, 0, 0, 0, 0],
    mild:   [0, 0, 0, 0, 0, 10, 155, 800, 1900, 3150, 4150, 4680, 4820, 4560, 3810, 2640, 1350, 355, 15, 0, 0, 0, 0, 0],
    summer: [0, 0, 0, 0, 0, 25, 250, 1050, 2360, 3740, 4860, 5440, 5560, 5300, 4520, 3310, 1830, 630, 75, 0, 0, 0, 0, 0]
  },

  // 1～12 月真實校曆、氣候與分月政策生效矩陣（全年市級 VPP 精準響應合計 22 天）
  monthConfigs: [
    {
      month: 1, name: '1月', icon: '❄️', days: 31,
      badge: '1月 · 深冬期末＆寒假前段',
      tempText: '1°C ~ 8°C｜晚尖峰電價｜供暖生效',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'winter_critical',
      pvTemplate: 'winter', pvScale: 0.96,
      heatingFactor: 1.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 4, activityScale: 0.82
    },
    {
      month: 2, name: '2月', icon: '❄️', days: 28,
      badge: '2月 · 寒假春節負荷低谷',
      tempText: '3°C ~ 10°C｜學生離校回落｜科研醫療保底',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'other_standard',
      pvTemplate: 'winter', pvScale: 1.05,
      heatingFactor: 0.65, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.30
    },
    {
      month: 3, name: '3月', icon: '🌱', days: 31,
      badge: '3月 · 春季開學平段',
      tempText: '9°C ~ 17°C｜空調休眠期｜日常錯峰運行',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.92,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.95
    },
    {
      month: 4, name: '4月', icon: '🌱', days: 30,
      badge: '4月 · 仲春舒適教學期',
      tempText: '14°C ~ 22°C｜免冷暖空調｜光伏出力上升',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 1.02,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.98
    },
    {
      month: 5, name: '5月', icon: '🌱', days: 31,
      badge: '5月 · 暮春綠電高發期',
      tempText: '18°C ~ 26°C｜日照充沛｜光伏午間大發',
      visualTheme: 'spring_mild', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 1.10,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 1.00
    },
    {
      month: 6, name: '6月', icon: '☀️', days: 30,
      badge: '6月 · 期末滿載＆入夏製冷',
      tempText: '23°C ~ 31°C｜湖系冷島與建築預冷啟動',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'other_standard',
      pvTemplate: 'summer', pvScale: 0.88,
      heatingFactor: 0.00, coolingFactor: 0.70, coldIslandFactor: 0.68, biocharAnnualShare: 0.00,
      vppResponseDays: 2, activityScale: 0.98
    },
    {
      month: 7, name: '7月', icon: '☀️', days: 31,
      badge: '7月 · 迎峰度夏最高峰',
      tempText: '28°C ~ 38°C｜午間尖峰電價｜冷島滿額降溫',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_critical',
      pvTemplate: 'summer', pvScale: 1.00,
      heatingFactor: 0.00, coolingFactor: 1.00, coldIslandFactor: 1.00, biocharAnnualShare: 0.00,
      vppResponseDays: 6, activityScale: 0.88
    },
    {
      month: 8, name: '8月', icon: '☀️', days: 31,
      badge: '8月 · 暑假回落＆留校科研',
      tempText: '28°C ~ 37°C｜本科離校回落｜科研製冷高負荷',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_critical',
      pvTemplate: 'summer', pvScale: 0.97,
      heatingFactor: 0.00, coolingFactor: 0.90, coldIslandFactor: 0.95, biocharAnnualShare: 0.00,
      vppResponseDays: 5, activityScale: 0.56
    },
    {
      month: 9, name: '9月', icon: '☀️', days: 30,
      badge: '9月 · 秋季迎新全面滿載',
      tempText: '23°C ~ 31°C｜全校滿員開學｜秋老虎製冷',
      visualTheme: 'summer_heat', baseCurveMode: 'summer', tariffKey: 'summer_high',
      pvTemplate: 'summer', pvScale: 0.84,
      heatingFactor: 0.00, coolingFactor: 0.65, coldIslandFactor: 0.65, biocharAnnualShare: 0.00,
      vppResponseDays: 1, activityScale: 0.96
    },
    {
      month: 10, name: '10月', icon: '🍂', days: 31,
      badge: '10月 · 金秋舒適教學期',
      tempText: '16°C ~ 24°C｜空調低耗平段｜銀杏初黃',
      visualTheme: 'autumn_leaves', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.94,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.00,
      vppResponseDays: 0, activityScale: 0.96
    },
    {
      month: 11, name: '11月', icon: '🍂', days: 30,
      badge: '11月 · 深秋落葉固碳＆雙11回收季',
      tempText: '10°C ~ 18°C｜落葉生物炭啟動(45%)｜快遞回收高峰',
      visualTheme: 'autumn_leaves', baseCurveMode: 'mild', tariffKey: 'other_standard',
      pvTemplate: 'mild', pvScale: 0.84,
      heatingFactor: 0.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.45,
      vppResponseDays: 0, activityScale: 0.98
    },
    {
      month: 12, name: '12月', icon: '❄️', days: 31,
      badge: '12月 · 迎峰度冬滿載期末季',
      tempText: '2°C ~ 9°C｜晚19–21時尖峰｜供暖＋落葉固碳(55%)',
      visualTheme: 'winter_snow', baseCurveMode: 'winter', tariffKey: 'winter_critical',
      pvTemplate: 'winter', pvScale: 0.95,
      heatingFactor: 1.00, coolingFactor: 0.00, coldIslandFactor: 0.00, biocharAnnualShare: 0.55,
      vppResponseDays: 4, activityScale: 1.00
    }
  ],

  // 閔行主校區 9 大功能分區（既有建築面積合計 130.9 萬㎡，其中東西區宿舍精準對齊官方 30.9 萬㎡）
  zones: [
    {
      id: 'east_teach',
      name: '東部教學樓群',
      shortName: '東區教學樓',
      icon: '📚',
      landmarks: '東上院、東中院(1.57萬㎡)、東下院、陳瑞球樓（已有屋頂並網光伏基礎）',
      areaSqm: 112000,
      areaLabel: '建築 11.2 萬㎡',
      pillarTag: '課表聯動併樓 · 光伏車棚',
      color: '#2563eb',
      monthlyFactors: [0.78, 0.22, 0.92, 0.90, 0.92, 0.95, 0.74, 0.35, 0.92, 0.90, 0.94, 1.00],
      note: '大一早八核心區；教學月晚間大量低上座率教室整層空轉開空調照明，課表聯動併樓零成本削峰。',
      winterBaseKw: [
        220, 200, 200, 200, 200, 250, 500, 1380, 2180, 2320, 2260, 1760,
        1420, 2120, 2250, 2200, 1840, 1520, 1980, 2040, 1940, 1600, 700, 310
      ],
      summerBaseKw: [
        250, 230, 230, 230, 230, 280, 560, 1500, 2420, 2680, 2780, 2260,
        1940, 2620, 2800, 2690, 2230, 1720, 2100, 2150, 2010, 1620, 750, 340
      ]
    },
    {
      id: 'west_teach',
      name: '上中下院與行政群',
      shortName: '上中下院/行政',
      icon: '🏫',
      landmarks: '上院、中院、下院、行政A/B樓、老行政樓',
      areaSqm: 92000,
      areaLabel: '建築 9.2 萬㎡',
      pillarTag: '課表併樓 · 湖水熱泵 · EV V2G',
      color: '#4f46e5',
      monthlyFactors: [0.80, 0.30, 0.92, 0.90, 0.92, 0.94, 0.78, 0.48, 0.92, 0.90, 0.93, 1.00],
      note: '西南教學樓與行政辦公群，白天行政與授課負荷集中，教職工停車場具備電動汽車（EV）有序充放電潛力。',
      winterBaseKw: [
        190, 180, 180, 180, 180, 210, 420, 1050, 1680, 1790, 1740, 1450,
        1220, 1630, 1740, 1690, 1510, 1170, 1300, 1330, 1220, 940, 460, 250
      ],
      summerBaseKw: [
        210, 200, 200, 200, 200, 240, 480, 1190, 1950, 2150, 2250, 1870,
        1610, 2120, 2260, 2180, 1870, 1380, 1410, 1440, 1300, 980, 510, 290
      ]
    },
    {
      id: 'library',
      name: '三大圖書館與文博區',
      shortName: '主圖/包圖/文博',
      icon: '📖',
      landmarks: '主圖書館(3.5萬㎡/4000座)、包玉剛圖書館、李政道圖書館、文博樓',
      areaSqm: 96000,
      areaLabel: '建築 9.6 萬㎡',
      pillarTag: '牆體熱慣性蓄能 · 機房冬季餘熱',
      color: '#0284c7',
      monthlyFactors: [0.86, 0.38, 0.92, 0.90, 0.93, 0.98, 0.88, 0.65, 0.92, 0.90, 0.94, 1.00],
      note: '厚牆體大空間公共建築，08:00–22:30 持續高負荷；12–2月引入隔壁圖文機房餘熱供暖，6–9月做錯峰預冷。',
      winterBaseKw: [
        310, 290, 290, 290, 290, 340, 560, 1190, 1740, 1920, 1980, 1870,
        1760, 1940, 2020, 2040, 1980, 1870, 2010, 2100, 2070, 1920, 1130, 440
      ],
      summerBaseKw: [
        340, 320, 320, 320, 320, 380, 640, 1380, 2040, 2320, 2500, 2560,
        2610, 2660, 2680, 2590, 2430, 2250, 2350, 2400, 2330, 2100, 1250, 510
      ]
    },
    {
      id: 'east_dorm',
      name: '東區學生宿舍群',
      shortName: '東區宿舍群',
      icon: '🛏️',
      landmarks: '東一～東四區公寓、蓁蓁樓（已配屋頂太陽能＋熱泵水箱與高精度分戶電錶）',
      areaSqm: 118000,
      areaLabel: '建築 11.8 萬㎡',
      pillarTag: '午後水箱蓄熱 · 夜間充電 · 碳帳戶',
      color: '#b45309',
      monthlyFactors: [0.84, 0.26, 0.90, 0.86, 0.88, 0.95, 0.86, 0.58, 0.94, 0.86, 0.90, 1.00],
      note: '與西區合計 100–108 棟共 30.9 萬㎡（住近 3 萬人）；晚間空調、21–23時洗澡電輔熱與電瓶車插電形成晚尖峰。',
      winterBaseKw: [
        980, 740, 590, 540, 520, 570, 1080, 1510, 1130, 910, 860, 950,
        1230, 1160, 980, 950, 1140, 1710, 2460, 2850, 3020, 3280, 3050, 1850
      ],
      summerBaseKw: [
        1820, 1570, 1360, 1250, 1200, 1160, 1410, 1640, 1350, 1230, 1280, 1550,
        2060, 2150, 1850, 1630, 1710, 2170, 2950, 3350, 3530, 3640, 3350, 2450
      ]
    },
    {
      id: 'west_dorm',
      name: '西區宿舍與子衿街生活圈',
      shortName: '西區宿舍/子衿街',
      icon: '🏘️',
      landmarks: '西一～西五區公寓、西8-10、子衿街商業街、菜鳥驛站、西區車棚',
      areaSqm: 191000,
      areaLabel: '建築 19.1 萬㎡',
      pillarTag: '個人碳帳戶 · 有序充換電 · 驛站回收',
      color: '#ea580c',
      monthlyFactors: [0.84, 0.28, 0.90, 0.86, 0.88, 0.96, 0.88, 0.60, 0.94, 0.86, 0.91, 1.00],
      note: '閔行最大住宿片區（約佔全校住宿 62%）與子衿街生活圈；現有公寓智慧電錶可直接支撐「交我辦」動態基線碳帳戶。',
      winterBaseKw: [
        1580, 1190, 950, 860, 830, 910, 1710, 2360, 1810, 1480, 1410, 1570,
        2010, 1890, 1600, 1560, 1850, 2750, 3980, 4610, 4910, 5280, 4880, 2950
      ],
      summerBaseKw: [
        2930, 2540, 2190, 2010, 1920, 1830, 2240, 2590, 2150, 1990, 2080, 2520,
        3300, 3420, 2980, 2650, 2790, 3500, 4730, 5370, 5680, 5850, 5390, 3960
      ]
    },
    {
      id: 'canteen',
      name: '九大食堂餐飲中心群',
      shortName: '一～七餐/哈樂/玉蘭',
      icon: '🍱',
      landmarks: '一餐～七餐(二餐7800㎡/2022座)、哈樂餐廳、玉蘭苑',
      areaSqm: 72000,
      areaLabel: '建築 7.2 萬㎡',
      pillarTag: '冷庫錯峰蓄冷 · 廚餘沼氣 · 排熱燒水',
      color: '#be123c',
      monthlyFactors: [0.82, 0.34, 0.94, 0.92, 0.94, 0.96, 0.84, 0.58, 0.96, 0.92, 0.95, 1.00],
      note: '全校單位面積電耗最高建築群；日均約 12.5 噸餐廚垃圾可厭氧產沼氣熱電聯產（~135kW），冷庫下午預冷避開晚尖峰。',
      winterBaseKw: [
        520, 490, 490, 510, 570, 1220, 2080, 2400, 1780, 1410, 2230, 2920,
        2820, 1660, 1190, 1410, 2470, 3010, 2870, 1980, 1380, 1020, 710, 550
      ],
      summerBaseKw: [
        620, 590, 580, 600, 670, 1330, 2250, 2620, 2030, 1660, 2560, 3340,
        3290, 2030, 1490, 1710, 2820, 3430, 3290, 2330, 1650, 1230, 820, 650
      ]
    },
    {
      id: 'sports',
      name: '致遠游泳館與體育場館群',
      shortName: '致遠泳館/氣膜館',
      icon: '🏊',
      landmarks: '致遠游泳館(1.04萬㎡雙恆溫泳池)、氣膜體育中心、霍英東體育館、南體',
      areaSqm: 65000,
      areaLabel: '建築 6.5 萬㎡',
      pillarTag: '千噸泳池午間蓄熱 · 氣膜館變壓',
      color: '#0d9488',
      monthlyFactors: [0.92, 0.48, 0.90, 0.86, 0.88, 0.94, 0.98, 0.84, 0.92, 0.86, 0.92, 1.00],
      note: '致遠館幾千噸恆溫池水比熱容極大，午間光伏期微升 0.6℃ 即可在晚高峰停機保溫 4 小時，是零成本物理儲熱王牌！',
      winterBaseKw: [
        540, 510, 500, 500, 500, 540, 690, 940, 1160, 1230, 1280, 1240,
        1220, 1280, 1330, 1390, 1490, 1610, 1710, 1750, 1660, 1310, 770, 570
      ],
      summerBaseKw: [
        490, 460, 450, 450, 450, 490, 620, 820, 1040, 1160, 1240, 1290,
        1330, 1340, 1360, 1410, 1480, 1580, 1700, 1730, 1650, 1290, 740, 520
      ]
    },
    {
      id: 'ecology',
      name: '思源湖水系與五大園林生態區',
      shortName: '思源湖/致遠湖/園林',
      icon: '🌊',
      landmarks: '思源湖、致遠湖、涵澤湖、植物標本園、北鯤園、11座校門與園區路燈',
      areaSqm: 1450000,
      areaLabel: '景觀水域 145 萬㎡',
      isLandscape: true,
      pillarTag: '6–9月冷島降溫 · 11–12月落葉生物炭',
      color: '#059669',
      monthlyFactors: [0.94, 0.78, 0.90, 0.88, 0.90, 0.96, 1.00, 0.95, 0.94, 0.90, 0.94, 1.00],
      note: '6–9月湖系冷島降低微氣候溫度減輕全校空調負荷；11–12月約 320 噸乾落葉熱解製生物炭永久固碳 ~260 噸 CO₂/年。',
      winterBaseKw: [
        480, 480, 470, 470, 470, 460, 410, 260, 240, 250, 260, 260,
        260, 270, 270, 280, 330, 530, 580, 580, 570, 550, 520, 490
      ],
      summerBaseKw: [
        460, 460, 450, 450, 440, 330, 270, 280, 300, 330, 340, 360,
        360, 360, 350, 340, 330, 360, 550, 580, 580, 560, 510, 480
      ]
    },
    {
      id: 'medical_lab',
      name: '校醫院與理工科研紅線區',
      shortName: '🔒校醫院/科研紅線',
      icon: '🏥',
      landmarks: '校醫院(24H冷鏈)、理科/工科/生醫實驗樓群、中意綠色能源樓、能源保障樓、圖文機房',
      areaSqm: 563000,
      areaLabel: '建築 56.3 萬㎡',
      pillarTag: '🔒24H安全紅線保供 · 機房餘熱外送',
      color: '#7c3aed',
      monthlyFactors: [0.92, 0.68, 0.92, 0.90, 0.92, 0.96, 1.00, 0.92, 0.95, 0.90, 0.93, 0.98],
      note: '佔閔行校區近半基荷（含 -80℃ 樣本庫、精密儀器與 24H 急診），設為不可拉閘安全紅線；僅回收機房餘熱降 PUE。',
      winterBaseKw: [
        7400, 7250, 7150, 7100, 7100, 7280, 8080, 9420, 11100, 11700, 11850, 11450,
        11020, 11600, 11950, 11850, 11520, 10850, 10260, 9920, 9500, 8920, 8080, 7650
      ],
      summerBaseKw: [
        7900, 7740, 7610, 7530, 7530, 7740, 8580, 10180, 12100, 12950, 13380, 13120,
        12860, 13290, 13540, 13380, 12780, 11860, 11190, 10760, 10260, 9590, 8660, 8200
      ]
    }
  ],

  // 四大主體（能源、建築、交通、生態）共 13 項真實校準政策變數
  pillars: [
    {
      id: 'energy',
      name: '能源',
      fullName: '低碳能源體系',
      subtitle: '屋頂光電擴建 · 機房冷庫餘熱梯級利用 · 水源熱泵與廚餘沼氣',
      icon: '☀️',
      themeColor: '#f59e0b',
      policies: [
        {
          id: 'rooftop_pv',
          name: '大屋頂分佈式光電擴建（9.6 MWp 潛力）',
          tag: '🌱綠電＋⚡源荷匹配',
          seasonHint: '全年發電（5–8月最高）',
          min: 0, max: 100, step: 5, unit: '%',
          defaultVal: 0, optimalVal: 75,
          affectedZones: ['east_teach', 'canteen', 'sports', 'east_dorm'],
          desc: '在陳瑞球樓、東上/中院既有並網光伏基礎上，擴展至霍體、九大食堂等大跨度屋頂，午間直供泳池與水箱蓄熱消納。'
        },
        {
          id: 'waste_heat',
          name: '圖文機房＋食堂冷庫「跨樓餘熱回收」',
          tag: '🌱餘熱梯級利用',
          seasonHint: '主圖供暖限 12–2月｜熱水全年',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 80,
          affectedZones: ['library', 'east_dorm', 'canteen', 'medical_lab'],
          desc: '12–2月將 24h 圖文機房散熱接入隔壁主圖暖氣；全年回收機房與食堂冷庫冷凝排熱，預熱東區宿舍洗澡水與洗碗水。'
        },
        {
          id: 'lake_biogas',
          name: '思源湖水源熱泵＋食堂 12.5t/日廚餘沼氣',
          tag: '🌱多能互補＆轉廢為能',
          seasonHint: '熱泵限冬夏空調季｜沼氣隨就餐率',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 75,
          affectedZones: ['library', 'west_teach', 'canteen', 'ecology'],
          desc: '對標中意綠色能源樓與能源保障樓熱泵經驗，冬夏湖水熱交換省電 35%；九大食堂日均 12.5 噸廚餘厭氧產沼氣微燃機出力 ~135 kW。'
        }
      ]
    },
    {
      id: 'building',
      name: '建築',
      fullName: '低碳建築體系',
      subtitle: '課表聯動減空轉 · 圖書館牆體/致遠泳池/宿舍水箱變「免費儲能池」',
      icon: '🏛️',
      themeColor: '#3b82f6',
      policies: [
        {
          id: 'class_merge',
          name: '教學樓「智慧課表聯動」晚自習動態併樓',
          tag: '🌱減空轉＋⚡晚峰降載',
          seasonHint: '教學月高強生效（寒暑假自動折減）',
          min: 0, max: 80, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 70,
          affectedZones: ['east_teach', 'west_teach'],
          desc: '18:30 後自動關停低上座率空曠樓層空調照明，由「交我辦」引導晚自習集中至東中院開放層與圖書館。'
        },
        {
          id: 'bldg_precool',
          name: '主圖/包圖/文博樓「牆體錯峰預熱預冷」',
          tag: '⚡建築熱慣性 VPP',
          seasonHint: '限 12–2月預熱、6–9月預冷（春秋休眠）',
          min: 0, max: 2.0, step: 0.5, unit: '°C',
          defaultVal: 0, optimalVal: 1.5,
          affectedZones: ['library'],
          desc: '利用大型館舍混凝土熱慣性，冬季午間預熱、夏季清晨/光伏期預冷，尖峰時段中央空調自動降載 35%。'
        },
        {
          id: 'dorm_water',
          name: '108棟宿舍「太陽能＋熱泵水箱午後蓄熱」',
          tag: '⚡錯峰蓄熱＋🌱高COP',
          seasonHint: '全年按月水溫差與住宿率生效',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 90,
          affectedZones: ['east_dorm', 'west_dorm'],
          desc: '升級交大宿舍既有太陽能＋空氣源熱泵水箱控制，改在 13:00–15:00 全天最暖高 COP 時段燒滿保溫，抹平 21–23時洗澡電輔熱尖刺。'
        },
        {
          id: 'pool_coldchain',
          name: '致遠泳池千噸水蓄熱＋食堂冷庫錯峰蓄冷',
          tag: '⚡零成本物理儲能 VPP',
          seasonHint: '全年運行（冬蓄熱強、夏蓄冷強）',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 90,
          affectedZones: ['sports', 'canteen'],
          desc: '致遠泳池午間微升 0.6℃、九大食堂冷庫下午多降 2.5℃，17:00–21:00 晚高峰雙雙停機保溫 4 小時（含氣膜館夜間低頻變壓）。'
        }
      ]
    },
    {
      id: 'transport',
      name: '交通',
      fullName: '低碳交通體系',
      subtitle: '5,751 輛電瓶車凌晨有序充電 · 午間光伏棚 · 教工 EV 與純電校巴 V2G',
      icon: '🚲',
      themeColor: '#06b6d4',
      policies: [
        {
          id: 'ebike_night',
          name: '5,751輛電瓶車「凌晨低谷 5 折智慧插座」',
          tag: '⚡有序充電削峰填谷',
          seasonHint: '全年隨在校騎行率（日移峰 ~2,680度）',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['east_dorm', 'west_dorm'],
          desc: '對接「交我辦」實名車牌樁，傍晚插槍待機、凌晨 01:00–05:00 低谷自動通電享半價，充滿斷電消除浮充火災隱患。'
        },
        {
          id: 'pv_carport',
          name: '東中院/食堂外「光伏遮陽車棚」午間快補',
          tag: '🌱綠電直充＋⚡日間分流',
          seasonHint: '日間光伏直充（春夏季最強）',
          min: 0, max: 60, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 50,
          affectedZones: ['east_teach', 'canteen', 'east_dorm', 'west_dorm'],
          desc: '上課就餐時為電瓶車遮陽擋雨，提供 11:00–14:30 光伏直供特惠補電，就地消納綠電並分流晚間宿舍車棚壓力。'
        },
        {
          id: 'battery_swap',
          name: '宿舍共享換電櫃＋教工 EV／純電校巴 V2G',
          tag: '⚡車網互動 V2G 頂峰',
          seasonHint: '換電全年錯峰｜EV/校巴度冬度夏 V2G',
          min: 0, max: 80, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 65,
          affectedZones: ['west_dorm', 'east_dorm', 'west_teach'],
          desc: '子衿街換電櫃錯峰吃綠電免搶樁；迎峰度夏/度冬尖峰時段調度行政區教職工電動汽車（EV）與純電校巴執行 V2G 反向放電（~420kW）！'
        }
      ]
    },
    {
      id: 'ecology',
      name: '生態',
      fullName: '低碳生態體系',
      subtitle: '6–9月湖系冷島降溫 · 11–12月落葉生物炭(~260t) · 驛站回收與暗夜護鳥',
      icon: '🌿',
      themeColor: '#10b981',
      policies: [
        {
          id: 'lake_microclimate',
          name: '四大湖系「6–9月冷島微氣候＋中水濕地」',
          tag: '🌱水能協同＆降溫省空調',
          seasonHint: '冷島降空調嚴格限 6–9月｜中水全年',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 80,
          affectedZones: ['ecology', 'library', 'east_teach', 'west_teach', 'east_dorm', 'west_dorm'],
          desc: '6–9月思源湖/致遠湖等冷島效應降低局部熱島 ~1.5℃，減少周邊建築冷氣負荷；洗浴灰水人工濕地淨化回用（對標年用水 571 萬噸節水目標）。'
        },
        {
          id: 'fallen_leaves',
          name: '秋冬 320t 乾落葉製「生物炭」永久負碳',
          tag: '🌱永久負碳 PyCCS (~260t/年)',
          seasonHint: '嚴格限 11月(45%)、12月(55%) 產出',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['ecology'],
          desc: '按閔行綠地真實產量校準：秋冬收集約 320 噸乾落葉枯枝無氧熱解為生物炭回填五大園林土壤，每年永久鎖碳約 260 噸 CO₂。'
        },
        {
          id: 'dark_sky_recycle',
          name: '暗夜護鳥光伏路燈＋驛站回收＆綠色校門',
          tag: '🌱Scope 3 循環＆生物多樣性',
          seasonHint: '路燈全年｜雙11回收上浮 35%',
          min: 0, max: 100, step: 10, unit: '%',
          defaultVal: 0, optimalVal: 85,
          affectedZones: ['ecology', 'west_dorm', 'east_dorm'],
          desc: '湖畔改離網光伏感應路燈（深夜 20% 暖光護鳥）；菜鳥驛站紙箱瓶罐回收減 Scope 3 碳排（~615t/年）；校外臨停燃油車生態費補貼學生碳帳戶。'
        }
      ]
    }
  ],

  // 宿舍尖峰用電三檔治理制度（依託交大既有公寓高精度分戶智慧電錶落地）
  dormRegimes: {
    none: {
      id: 'none',
      name: '① 現狀：固定電費無激勵',
      shortName: '現狀無激勵',
      badge: '0 削峰 / 0 獎金',
      peakCutRatio: 0,
      subsidyPerKwh: 0,
      comfortDelta: 0,
      ruleSummary: '寢室按固定約 0.6 元/度交電費，對電網尖峰缺電與高碳火電無感知，個人碳帳戶未啟用（獎金池 0 元）。'
    },
    forced: {
      id: 'forced',
      name: '② 反面：行政強制拉閘限功率',
      shortName: '強制拉閘限電',
      badge: '體驗 -48 / 0 獎金',
      peakCutRatio: 0.24,
      subsidyPerKwh: 0,
      comfortDelta: -48,
      ruleSummary: '一刀切斷空調或強制限功率，雖硬砍 24% 宿舍尖峰負荷，但無任何激勵回饋且嚴重損害複習與睡眠品質！'
    },
    vpp_coin: {
      id: 'vpp_coin',
      name: '③ 推薦：交我辦·個人碳帳戶分紅',
      shortName: '交我辦碳幣分紅',
      badge: '省1度賺 ¥2.0 碳幣',
      peakCutRatio: 0.18,
      subsidyPerKwh: 2.0,
      comfortDelta: +4,
      ruleSummary: '直接利用交大公寓既有高精度分戶電錶，取「過去5個同氣溫日尖峰均值」為動態基線（設同戶型上限防刷分）；每省1度尖峰電省 0.6 元電費＋賺 2.0 元碳幣換雞腿券/奶茶券！'
    }
  }
};
