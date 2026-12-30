// Every attack and skill is data; hero.js only knows how to play a timeline.
//
//   sprite     name | { first, until, then } by time | { rise, fall } by vertical speed | { cycle, every }
//   start      effects run on entry          events  [{ at, fx }] effects run once at a time
//   land       { fx, hit } when a leap touches down
//   hits       melee windows; when windows overlap the last matching one wins
//   drag       per-second velocity retention while acting (0 = rooted)
//   cancelAt   skills (and the next combo step, if `chain`) may interrupt from here
//   linkAt     the second skill on the same key (CHAINS in classes.js) may interrupt from here, for a leap once it has landed;
//              not before the last hit is out. Skills with a cancelAt do not need it
//   recoverAt  moving or jumping may cut the rest of the recovery
//   end        returns to idle (leaps additionally have to have landed)
//
// Effects are [name, ...args], implemented in EFFECTS in hero.js. dx is mirrored by facing.

// Floor colours for `eruption` and `bombard`, same order as `pal` in spawnShock
const THORN = ["#e4ffd8", "#5fc46a", "#5fc46a", "#c8f7b0"], FROST = ["#ffffff", "#8fdcff", "#5cc8ff", "#e6f8ff"];
const FIRE = ["#fff0a0", "#ff7a24", "#ff5a34", "#ffd878"], DRAGON = ["#ffffff", "#ffb62e", "#ffb62e", "#fff0a0"];
const BLOOD = ["#ffe8ef", "#d80a28", "#6a0416", "#ff1c3c"];

export const ATTACKS = {
  atk1: {
    sprite: { phases: [[0.03, "prep1"], [0.13, "atk1"], [1, "rec1"]] }, lunge: 54, drag: 0.02,
    start: [["sfx", "swing", 1.04], ["slash", "atk1"]],
    hits: [{ from: 0.03, to: 0.13, reach: 56, zTol: 25, mult: 1.0, kbX: 24, juggleLift: 165, hitStop: 0.042, mpGain: 5 }],
    cancelAt: 0.08, chain: true, recoverAt: 0.15, end: 0.21,
  },
  atk2: {
    sprite: { phases: [[0.035, "prep2"], [0.14, "atk2"], [1, "rec2"]] }, lunge: 62, drag: 0.02,
    start: [["sfx", "swing", 1.16], ["slash", "atk2"]],
    hits: [{ from: 0.035, to: 0.14, reach: 60, zTol: 25, mult: 1.18, kbX: 28, juggleLift: 175, hitStop: 0.05, mpGain: 5 }],
    cancelAt: 0.10, chain: true, recoverAt: 0.17, end: 0.24,
  },
  atk3: {
    sprite: { phases: [[0.10, "windup"], [0.21, "slam"], [1, "rec1"]] }, lunge: 78, drag: 0.03,
    start: [["sfx", "swing", 0.86]],
    events: [{ at: 0.10, fx: [
      ["sfx", "heavySlash"], ["slash", "cleave"], ["shock", 34, 34],
      ["burst", 34, 14, 10, "#ff2450", 105, 220],
    ] }],
    hits: [{ from: 0.10, to: 0.21, reach: 64, zTol: 26, mult: 1.62, kbX: 60, launch: 172, heavy: true, hitStop: 0.08, shake: 4.5, mpGain: 8 }],
    cancelAt: 0.17, recoverAt: 0.24, end: 0.32,
  },

  // ---- 雷鸣拳皇 4段极速连拳
  str_atk1: {
    sprite: { phases: [[0.03, "prep1"], [0.12, "atk1"], [1, "rec1"]] }, lunge: 62, drag: 0.02,
    start: [["sfx", "punch", 1.1], ["slash", "jab", 0.14]],
    hits: [{ from: 0.03, to: 0.12, reach: 48, zTol: 28, mult: 0.88, kbX: 36, juggleLift: 165, hitStop: 0.038, mpGain: 5 }],
    cancelAt: 0.08, chain: true, recoverAt: 0.13, end: 0.18,
  },
  str_atk2: {
    sprite: { phases: [[0.035, "prep1"], [0.13, "atk2"], [1, "rec1"]] }, lunge: 72, drag: 0.02,
    start: [["sfx", "punch", 1.24], ["slash", "hook", 0.16]],
    hits: [{ from: 0.04, to: 0.13, reach: 50, zTol: 28, mult: 0.98, kbX: 40, juggleLift: 175, hitStop: 0.042, mpGain: 5 }],
    cancelAt: 0.09, chain: true, recoverAt: 0.15, end: 0.20,
  },
  str_atk3: {
    sprite: { phases: [[0.04, "prep2"], [0.15, "windup"], [1, "rec1"]] }, lunge: 80, drag: 0.02,
    start: [["sfx", "punch", 0.95], ["slash", "thunderKick"]],
    hits: [{ from: 0.04, to: 0.15, reach: 58, zTol: 28, mult: 1.15, kbX: 52, juggleLift: 180, hitStop: 0.048, mpGain: 6 }],
    cancelAt: 0.11, chain: true, recoverAt: 0.17, end: 0.23,
  },
  str_atk4: {
    sprite: { phases: [[0.04, "prep1"], [0.18, "slam"], [1, "rec2"]] }, lunge: 102, drag: 0.03,
    start: [["sfx", "slam"], ["slash", "straight", 0.24], ["shock", 36, 48], ["burst", 36, 24, 16, "#5cc8ff", 140, 220]],
    hits: [{ from: 0.04, to: 0.18, reach: 64, zTol: 30, mult: 1.56, kbX: 165, launch: 185, heavy: true, hitStop: 0.09, shake: 5.5, mpGain: 8 }],
    cancelAt: 0.16, recoverAt: 0.22, end: 0.30,
  },

  // ---- 绯影枪侠 双枪连射，第三下跪姿重射。Every step recoils: the ranger never has to close in
  rng_atk1: {
    sprite: { phases: [[0.03, "prep1"], [0.14, "atk1"], [1, "rec1"]] }, lunge: -16, drag: 0.03,
    start: [
      ["sfx", "gunshot", false],
      ["projectile", "bullet", { mult: 0.9, kbX: 44, juggleLift: 155, hitStop: 0.03, mpGain: 5 }],
    ],
    hits: [{ from: 0.02, to: 0.10, reach: 40, zTol: 26, mult: 0.2, kbX: 50, hitStop: 0.035, mpGain: 4 }],
    cancelAt: 0.10, chain: true, recoverAt: 0.15, end: 0.21,
  },
  rng_atk2: {
    sprite: { phases: [[0.035, "prep2"], [0.17, "atk2"], [1, "rec2"]] }, lunge: -20, drag: 0.03,
    start: [
      ["sfx", "gunshot", false],
      ["projectile", "bullet", { mult: 0.77, kbX: 44, juggleLift: 160, hitStop: 0.03, mpGain: 4 }],
    ],
    events: [{ at: 0.06, fx: [
      ["sfx", "gunshot", false],
      ["projectile", "bullet", { mult: 0.77, kbX: 48, juggleLift: 160, hitStop: 0.03, mpGain: 3 }],
    ] }],
    cancelAt: 0.13, chain: true, recoverAt: 0.18, end: 0.24,
  },
  rng_atk3: {
    sprite: { phases: [[0.04, "prep2"], [0.20, "slam"], [1, "rec2"]] }, lunge: -40, drag: 0.03,
    start: [
      ["sfx", "gunshot", true],
      ["projectile", "bullet", { mult: 0.8, kbX: 165, launch: 165, heavy: true, hitStop: 0.065, shake: 4.5, mpGain: 7 }],
    ],
    cancelAt: 0.16, recoverAt: 0.22, end: 0.29,
  },

  // ---- 星辉魔女 星光弹幕三连施法
  mag_atk1: {
    sprite: { phases: [[0.035, "prep1"], [0.16, "atk1"], [1, "rec1"]] }, lunge: -8, drag: 0.03,
    start: [
      ["sfx", "cast", 1.0], ["slash", "castFlash", 0.15],
      ["burst", 30, 40, 6, "#6ee7ff", 70, 50],
      ["projectile", "arcaneBolt", { mult: 0.90, kbX: 44, juggleLift: 155, hitStop: 0.032, mpGain: 5 }],
    ],
    cancelAt: 0.13, chain: true, recoverAt: 0.19, end: 0.26,
  },
  mag_atk2: {
    sprite: { phases: [[0.04, "prep2"], [0.20, "atk2"], [1, "rec2"]] }, lunge: -10, drag: 0.03,
    start: [
      ["sfx", "cast", 1.15], ["slash", "castFlash", 0.16],
      ["burst", 32, 40, 8, "#a45cff", 85, 50],
      ["projectile", "arcaneBolt", { mult: 0.62, kbX: 46, juggleLift: 160, hitStop: 0.028, mpGain: 4 }],
    ],
    events: [{ at: 0.08, fx: [
      ["sfx", "cast", 1.28],
      ["projectile", "arcaneBolt", { mult: 0.62, kbX: 52, juggleLift: 160, hitStop: 0.028, mpGain: 4 }],
    ] }],
    cancelAt: 0.16, chain: true, recoverAt: 0.22, end: 0.29,
  },
  mag_atk3: {
    sprite: { phases: [[0.055, "prep2"], [0.11, "windup"], [0.25, "atk2"], [1, "rec2"]] }, lunge: -14, drag: 0.03,
    start: [["sfx", "cast", 0.9]],
    events: [{ at: 0.11, fx: [
      ["sfx", "launch"], ["slash", "castFlash", 0.20], ["shake", 3.5],
      ["burst", 34, 42, 12, "#ffd347", 110, 60],
      ["projectile", "starOrb", { mult: 1.25, kbX: 120, launch: 175, heavy: true, hitStop: 0.055, mpGain: 8 }],
    ] }],
    cancelAt: 0.22, recoverAt: 0.28, end: 0.36,
  },
};

export const SKILLS = {
  upper: {
    name: "升龙破空斩", short: "升龙", icon: "升", desc: "疾步纵斩拉出修长绯红月弧挑空起手，可秒接普攻、跳斩或瞬影拔刀斩", cd: 1.4, mp: 6, color: "#ff3864",
    sprite: "upper", drag: 0.04,
    start: [["push", 92], ["sfx", "launch"], ["slash", "skywardFang", 0.26]],
    hits: [{ from: 0.03, to: 0.15, reach: 58, zTol: 26, mult: 1.25, kbX: 18, launch: 260, heavy: false, hitStop: 0.048, shake: 3.2 }],
    jumpCancelAt: 0.12,
    cancelAt: 0.14, attackCancel: true, recoverAt: 0.18, end: 0.24,
  },
  slam: {
    name: "陨月跃斩", short: "陨月", icon: "月", desc: "旋身化作绯月剑轮低空突进，重劈震出三道地裂剑光挑空破霸体，落地无缝衔接连招", cd: 4.5, mp: 18, color: "#ff2450",
    sprite: { rise: "windup", fall: "slam" }, armor: true, ghosts: true, steerZ: 40,
    start: [["push", 155], ["leap", 155], ["sfx", "jump"], ["slash", "crescentVault", 0.32], ["popup", 62, "陨月跃斩!", "#ff3864", 1.12]],
    land: {
      fx: [
        ["stop"], ["sfx", "heavySlash"], ["sfx", "bloodBoom"], ["shake", 7.0], ["touchdown"], ["slash", "crescentSlam", 0.40],
        ["burst", 32, 10, 16, "#ff2450", 130, 260], ["burst", 32, 8, 8, "#ffeef5", 110, 210],
      ],
      hit: { reach: 80, back: 24, zTol: 32, mult: 2.85, kbX: 36, launch: 225, heavy: true, breakArmor: true, hitStop: 0.09, shake: 7.0, status: { burn: 2.5 } },
    },
    linkAt: 0, jumpCancelAt: 0.40, cancelAt: 0.41, attackCancel: true, recoverAt: 0.44, end: 0.48,
  },
  dash3: {
    name: "瞬影三连斩", short: "瞬斩", icon: "瞬", desc: "三段残影疾步穿刺连斩，收刀震出绯红裂空斩波", cd: 5.2, mp: 20, color: "#ff3c5c",
    sprite: "dash", armor: true, ghosts: true, drag: 0.02,
    dash: { until: 0.40, speed: 245, steerZ: 48, trail: { chance: 0.6, fx: ["burst", -10, 24, 2, "#ff2450", 55, 85] } },
    start: [["sfx", "swing", 1.25], ["slash", "dash"], ["popup", 62, "瞬影三连斩!", "#ff5e7a", 1.12]],
    events: [
      { at: 0.13, fx: [["rehit"], ["turn"], ["sfx", "swing", 1.28], ["slash", "phantomIaido", 0.28]] },
      { at: 0.27, fx: [["rehit"], ["turn"], ["sfx", "heavySlash"], ["shake", 6.5], ["slash", "bloodRupture", 0.42], ["shock", 42, 58], ["burst", 42, 10, 16, "#ff2450", 140, 240]] },
    ],
    hits: [
      { from: 0, to: 0.26, reach: 60, back: 16, zTol: 26, mult: 0.96, kbX: 44, hitStop: 0.032 },
      { from: 0.27, to: 0.40, reach: 74, back: 18, zTol: 30, mult: 1.54, kbX: 68, launch: 215, heavy: true, breakArmor: true, hitStop: 0.075, status: { burn: 3 } },
    ],
    jumpCancelAt: 0.41, cancelAt: 0.42, attackCancel: true, recoverAt: 0.45, end: 0.50,
  },
  awaken: {
    name: "终焉·绯月剑域", short: "绯月", icon: "终", desc: "绯刃剑豪终极奥义！绯月降临，十四道次元居合斩线织成剑域同时碎裂爆发", cd: 12.0, mp: 35, color: "#ff1e4a",
    sprite: { first: "windup", until: 0.24, then: "dash" }, armor: true, invuln: 0.92, ghosts: true, drag: 0,
    start: [["stop"], ["dim", 0.64], ["sfx", "awaken"], ["shake", 6.0], ["slash", "finalEclipse", 1.12], ["popup", 68, "终焉·绯月剑域!!", "#ff3864", 1.35]],
    chargeUntil: 0.22,
    events: [{ at: 0.24, fx: [["sfx", "heavySlash"], ["sfx", "bloodBoom"], ["shake", 9.5], ["flash", 0.18], ["shock", 76, 86], ["burst", 76, 20, 24, "#ff2450", 165, 220], ["pillars"]] }],
    cancelAt: 0.62, recoverAt: 0.66, end: 0.72,
  },

  // ---- weapon arts (Crimson Blade)
  fire_wave: {
    name: "绯刃剑气", short: "剑气", icon: "刃", cd: 5.8, mp: 22, color: "#ff3864", desc: "三连高速突刺挥出贯穿全线的绯红月牙剑气，衔接流畅不断连",
    sprite: { cycle: ["atk1", "dash"], every: 0.07 }, armor: true, drag: 0.02,
    start: [["popup", 62, "绯刃剑气!", "#ff5c7a", 1.1]],
    events: [
      { at: 0.10, fx: [["sfx", "swing", 0.96], ["slash", "bloodSwordThrust", 0.24], ["burst", 36, 30, 8, "#ff2450", 95, 110], ["projectile", "fireWave", { mult: 0.98, kbX: 40, hitStop: 0.03, status: { burn: 3 } }]] },
      { at: 0.24, fx: [["sfx", "swing", 1.08], ["slash", "bloodSwordThrust", 0.24], ["burst", 36, 30, 8, "#ff2450", 95, 110], ["projectile", "fireWave", { mult: 0.98, kbX: 40, hitStop: 0.03, status: { burn: 3 } }]] },
      { at: 0.38, fx: [["sfx", "heavySlash"], ["slash", "phantomIaido", 0.30], ["shake", 5], ["burst", 40, 30, 12, "#ff2450", 120, 140], ["projectile", "fireWave", { mult: 1.40, kbX: 82, launch: 175, heavy: true, hitStop: 0.06, status: { burn: 3 } }]] },
    ],
    linkAt: 0.42, cancelAt: 0.44, attackCancel: true, recoverAt: 0.50, end: 0.56,
  },

  // ---- 雷鸣拳皇 专属技能
  str_upper: {
    name: "升龙勾拳", short: "升龙", icon: "升", desc: "爆发腾空勾拳，超高挑空接浮空连打", cd: 1.5, mp: 7, color: "#ffd347",
    sprite: "upper", drag: 0.04,
    start: [["push", 90], ["leap", 155], ["sfx", "launch"], ["slash", "dragon", 0.36], ["burst", 8, 4, 10, "#ffd347", 90, -160]],
    hits: [{ from: 0.04, to: 0.18, reach: 56, zTol: 28, mult: 1.25, kbX: 48, launch: 265, hitStop: 0.065, shake: 4 }],
    jumpCancelAt: 0.16, cancelAt: 0.19, end: 0.30,
  },
  str_inch: {
    name: "崩雷寸拳", short: "寸拳", icon: "寸", desc: "霸体瞬步寸拳重击，可破霸体并震飞", cd: 4.0, mp: 16, color: "#4aa3ff",
    sprite: { first: "idle1", until: 0.07, then: "slam" }, armor: true, ghosts: true, drag: 0.015,
    start: [["push", 230], ["slash", "gather", 0.09], ["sfx", "punch", 0.8], ["popup", 62, "崩雷寸拳!", "#66d9ff", 1.1]],
    events: [{ at: 0.09, fx: [
      ["sfx", "slam"], ["shake", 8.5], ["slash", "inchBlast", 0.32], ["shock", 38, 76],
      ["burst", 38, 24, 24, "#5cc8ff", 170, 180], ["burst", 38, 24, 16, "#ffd347", 145, 160],
    ] }],
    hits: [{ from: 0.09, to: 0.22, reach: 96, back: 18, zTol: 36, mult: 3.2, kbX: 195, launch: 215, heavy: true, breakArmor: true, hitStop: 0.125, shake: 8.5 }],
    linkAt: 0.22, end: 0.42,
  },
  str_kick: {
    name: "旋风飞踢", short: "飞踢", icon: "踢", desc: "霸体腾空飞踢穿怪，多段连击击飞", cd: 4.8, mp: 18, color: "#5ef2c8",
    sprite: { cycle: ["dash", "windup"], every: 0.07 }, spin: 0.07, armor: true, ghosts: true, drag: 0.02,
    dash: { until: 0.42, speed: 275, steerZ: 50, trail: { chance: 0.65, fx: ["burst", -10, 24, 2, "#5ef2c8", 55, 80] } },
    start: [["sfx", "punch", 1.2], ["slash", "cyclone", 0.46], ["popup", 62, "旋风飞踢!", "#7ef7d6", 1.05]],
    events: [
      { at: 0.14, fx: [["rehit"], ["turn"], ["sfx", "punch", 1.3]] },
      { at: 0.28, fx: [["rehit"], ["turn"], ["sfx", "slam"], ["slash", "kickBurst", 0.24]] },
    ],
    hits: [
      { from: 0, to: 0.42, reach: 60, back: 16, zTol: 28, mult: 1.15, kbX: 75, hitStop: 0.032 },
      { from: 0.28, to: 0.42, reach: 62, back: 16, zTol: 28, mult: 1.7, kbX: 145, launch: 195, heavy: true, hitStop: 0.075 },
    ],
    linkAt: 0.42, end: 0.50,
  },
  str_bolt: {
    name: "雷光波动拳", short: "雷波", icon: "波", desc: "连续轰出三道贯穿雷电冲击波并减速", cd: 5.5, mp: 20, color: "#5cc8ff",
    sprite: { cycle: ["atk1", "slam"], every: 0.07 }, armor: true, drag: 0.02,
    start: [["popup", 62, "雷光波动拳!", "#80e0ff", 1.1]],
    events: [
      { at: 0.10, fx: [["sfx", "punch", 1.0], ["slash", "palm"], ["projectile", "thunderWave", { mult: 1.15, kbX: 60, hitStop: 0.03, status: { slow: 3 } }]] },
      { at: 0.24, fx: [["sfx", "punch", 1.1], ["slash", "palm"], ["projectile", "thunderWave", { mult: 1.15, kbX: 60, hitStop: 0.03, status: { slow: 3 } }]] },
      { at: 0.38, fx: [["sfx", "slam"], ["slash", "straight", 0.24], ["shake", 5], ["projectile", "thunderWave", { mult: 1.7, kbX: 150, launch: 175, heavy: true, hitStop: 0.06, status: { slow: 3 } }]] },
    ],
    linkAt: 0.42, end: 0.58,
  },
  str_awaken: {
    name: "雷鸣极意", short: "雷极", icon: "雷", desc: "钴蓝雷霆光柱连环轰击前方战区", cd: 11.5, mp: 34, color: "#ffcf40",
    sprite: { first: "windup", until: 0.18, then: "upper" }, armor: true, invuln: 0.85, drag: 0,
    start: [["stop"], ["dim", 0.65], ["sfx", "awaken"], ["shake", 6], ["slash", "aura", 0.7], ["popup", 68, "雷鸣极意!!", "#7ce2ff", 1.3]],
    chargeUntil: 0.18,
    events: [{ at: 0.18, fx: [["sfx", "slam"], ["shake", 10], ["flash", 0.08], ["pillars"]] }],
    end: 0.70,
  },

  // ---- 绯影枪侠 专属技能
  rng_lift: {
    name: "挑空弹", short: "挑空", icon: "挑", desc: "开出一发穿透弹，把整条线上的敌人打上天，可跳起追射", cd: 2.0, mp: 8, color: "#ff9b42",
    sprite: "atk1", drag: 0.03,
    start: [["push", -50], ["sfx", "launch"]],
    events: [{ at: 0.05, fx: [["sfx", "gunshot", true], ["shake", 3], ["projectile", "pierceBullet", { mult: 1.2, kbX: 40, launch: 245, hitStop: 0.05 }]] }],
    jumpCancelAt: 0.18, cancelAt: 0.20, end: 0.30,
  },
  rng_pierce: {
    name: "穿甲连射", short: "穿甲", icon: "穿", desc: "跪姿连发三枚高伤贯穿穿甲弹，击穿整条直线", cd: 4.2, mp: 16, color: "#ffd347",
    sprite: "slam", armor: true, drag: 0.04,
    start: [["push", -32], ["popup", 62, "穿甲连射!", "#ffd347", 1.1]],
    events: [
      { at: 0.06, fx: [["sfx", "gunshot", true], ["shake", 3], ["projectile", "pierceBullet", { mult: 1.05, kbX: 90, heavy: true, hitStop: 0.04 }]] },
      { at: 0.18, fx: [["sfx", "gunshot", true], ["shake", 3], ["projectile", "pierceBullet", { mult: 1.05, kbX: 90, heavy: true, hitStop: 0.04 }]] },
      { at: 0.30, fx: [["sfx", "gunshot", true], ["shake", 5], ["projectile", "pierceBullet", { mult: 1.4, kbX: 140, launch: 165, heavy: true, breakArmor: true, hitStop: 0.06 }]] },
    ],
    linkAt: 0.34, end: 0.44,
  },
  rng_wild: {
    name: "移动乱射", short: "乱射", icon: "乱", desc: "霸体高速滑步同时向前后双侧倾泻弹雨", cd: 5.2, mp: 20, color: "#ff5e8a",
    sprite: "dash", spin: 0.1, armor: true, ghosts: true, drag: 0.02,
    dash: { until: 0.54, speed: 178, steerZ: 60, trail: { chance: 0.5, fx: ["burst", 0, 26, 2, "#ff5e8a", 60, 80] } },
    start: [["popup", 62, "移动乱射!", "#ff80aa", 1.05]],
    events: [0.04, 0.14, 0.24, 0.34, 0.44].map((at) => ({
      at,
      fx: [
        ["sfx", "gunshot", false],
        ["slash", "gunDance"],
        ["projectile", "bullet", { mult: 0.82, kbX: 48, hitStop: 0.02 }],
        ["backProjectile", "bullet", { mult: 0.72, kbX: 48, hitStop: 0.02 }],
      ],
    })),
    linkAt: 0.48, end: 0.60,
  },
  rng_fan: {
    name: "炽炎弹幕", short: "炎弹", icon: "炎", desc: "连发灼烧穿甲弹幕，引燃沿途全部敌人", cd: 5.6, mp: 20, color: "#ff8c2e",
    sprite: { cycle: ["atk2", "slam"], every: 0.08 }, armor: true, drag: 0.03,
    start: [["popup", 62, "炽炎弹幕!", "#ffb35c", 1.1]],
    events: [0.06, 0.16, 0.26, 0.36].map((at, idx) => ({
      at,
      fx: [
        ["sfx", "gunshot", idx === 3],
        ["shake", idx === 3 ? 5 : 2],
        ["projectile", "fireBullet", { mult: idx === 3 ? 1.2 : 0.8, kbX: idx === 3 ? 140 : 60, launch: idx === 3 ? 155 : 0, heavy: idx === 3, hitStop: idx === 3 ? 0.05 : 0.025, status: { burn: 3 } }],
      ],
    })),
    linkAt: 0.40, end: 0.52,
  },
  rng_awaken: {
    name: "绯红死亡左轮", short: "死轮", icon: "暴", desc: "无敌，双枪向前后两侧连开六轮，之后 5 秒移速射速提升", cd: 12.0, mp: 35, color: "#d66bff",
    sprite: "dash", spin: 0.1, armor: true, invuln: 0.92, drag: 0,
    start: [["stop"], ["dim", 0.65], ["sfx", "awaken"], ["shake", 6], ["slash", "drum", 0.84], ["popup", 68, "绯红死亡左轮!!", "#ff80ff", 1.3]],
    events: [...[0.14, 0.24, 0.34, 0.44, 0.54, 0.64].map((at, idx) => ({
      at,
      fx: [
        ["sfx", "gunshot", true],
        ["shake", 4],
        ["projectile", "pierceBullet", { mult: 0.9, kbX: 65, launch: idx === 5 ? 180 : 90, heavy: true, hitStop: 0.03 }],
        ["backProjectile", "pierceBullet", { mult: 0.85, kbX: 65, launch: idx === 5 ? 180 : 90, heavy: true, hitStop: 0.03 }],
      ],
    })), { at: 0.8, fx: [["buff", "haste", 5], ["popup", 62, "疾射!", "#ff8ae0", 1.1]] }],
    end: 0.82,
  },

  // ---- 星辉魔女. Few of these have armor: being interrupted while casting is the price of the range.
  mag_ice_spike: {
    name: "冰刺突起", short: "冰刺", icon: "冰", desc: "冰刺从前方最近的敌人脚下刺出，挑空并减速 2 秒，可跳起追击", cd: 2.0, mp: 10, color: "#7fdcff",
    sprite: "upper", drag: 0.04,
    start: [["sfx", "cast", 1.35], ["slash", "sigilIce", 0.4]],
    events: [{ at: 0.07, fx: [["sfx", "breakProp"], ["shake", 3], ["bombard", 220, 0, { mult: 1.3, rx: 34, kbX: 15, launch: 245, hitStop: 0.055, pal: FROST, fx: ["iceSpikes", 0.5], status: { slow: 2 } }]] }],
    jumpCancelAt: 0.20, cancelAt: 0.22, end: 0.32,
  },
  mag_missiles: {
    name: "追星弹", short: "追星", icon: "星", desc: "连放五颗星弹，自动追向前方不同路线上的敌人，施放时可以上下走位", cd: 5, mp: 16, color: "#ffd347",
    sprite: { cycle: ["atk1", "atk2"], every: 0.08 }, drag: 0.03, steerZ: 45,
    start: [["slash", "sigilStar", 0.5], ["popup", 62, "追星弹!", "#fff0a0", 1.0]],
    events: [0.06, 0.14, 0.22, 0.30, 0.38].map((at, i) => ({ at, fx: [
      ["sfx", "cast", 1.2 + i * 0.1], ["slash", "castFlash", 0.12],
      ["projectile", "starMissile", { mult: 0.68, slope: [0.5, -0.5, 0.35, -0.35, 0][i], kbX: 30, juggleLift: 150, hitStop: 0.02 }],
    ] })),
    end: 0.48,
  },
  mag_fireball: {
    name: "爆裂火球", short: "火球", icon: "火", desc: "蓄力后放出火球，命中后爆炸，灼烧 3 秒，可破霸体", cd: 4.5, mp: 18, color: "#ff7836",
    sprite: { first: "windup", until: 0.16, then: "atk2" }, drag: 0.02,
    start: [["sfx", "cast", 0.85], ["slash", "sigilFire", 0.45], ["popup", 62, "爆裂火球!", "#ffb35c", 1.1]],
    events: [{ at: 0.16, fx: [
      ["sfx", "slam"], ["shake", 4], ["slash", "castFlash", 0.2],
      ["projectile", "fireball", { mult: 2.5, kbX: 115, launch: 175, heavy: true, breakArmor: true, hitStop: 0.07, status: { burn: 3 } }],
    ] }],
    linkAt: 0.26, end: 0.44,
  },
  mag_ray: {
    name: "星辉射线", short: "射线", icon: "射", desc: "原地引导一道贯穿全线的光束，连续灼穿五次", cd: 6.5, mp: 22, color: "#52d1ff",
    sprite: { first: "windup", until: 0.16, then: "atk1" }, drag: 0,
    start: [["stop"], ["sfx", "cast", 0.7], ["slash", "sigilStar", 0.7], ["popup", 62, "星辉射线!", "#c4f4ff", 1.1]],
    chargeUntil: 0.14,
    events: [{ at: 0.16, fx: [["sfx", "zap"], ["shake", 4], ["slash", "starBeam", 0.46]] }, ...[0.24, 0.32, 0.40, 0.48].map((at) => ({ at, fx: [["rehit"], ["sfx", "cast", 1.5]] }))],
    hits: [
      { from: 0.16, to: 0.48, reach: 300, zTol: 22, mult: 0.95, kbX: 22, juggleLift: 130, hitStop: 0.02 },
      { from: 0.48, to: 0.58, reach: 300, zTol: 22, mult: 1.7, kbX: 130, heavy: true, hitStop: 0.06 },
    ],
    end: 0.66,
  },
  mag_frost_ring: {
    name: "极寒冰环", short: "冰环", icon: "霜", desc: "冰环从身边炸开，冻住周围敌人 1.2 秒，之后减速", cd: 6, mp: 20, color: "#58d5ff",
    sprite: { first: "windup", until: 0.12, then: "slam" }, armor: true, drag: 0,
    start: [["stop"], ["sfx", "cast", 1.4], ["slash", "sigilIce", 0.5], ["popup", 62, "极寒冰环!", "#9ae6ff", 1.1]],
    events: [{ at: 0.12, fx: [["sfx", "breakProp"], ["sfx", "slam"], ["shake", 6], ["slash", "frostRing", 0.55], ["burst", 0, 18, 22, "#7fdcff", 150, 120]] }],
    hits: [{ from: 0.12, to: 0.26, radial: true, reach: 104, back: 104, zTol: 48, mult: 3.3, kbX: 40, heavy: true, hitStop: 0.08, status: { freeze: 1.2, slow: 4 } }],
    linkAt: 0.26, end: 0.46,
  },
  mag_blizzard: {
    name: "暴风雪", short: "风雪", icon: "雪", desc: "在前方最近的敌人处降下暴风雪，持续 2.4 秒，反复伤害并减速", cd: 8, mp: 24, color: "#d9f6ff",
    sprite: { first: "windup", until: 0.18, then: "upper" }, drag: 0,
    start: [["stop"], ["sfx", "cast", 1.1], ["slash", "sigilIce", 0.6], ["popup", 62, "暴风雪!", "#d9f6ff", 1.1]],
    events: [{ at: 0.18, fx: [["sfx", "launch"], ["shake", 4], ["zone", 280, "blizzard", { mult: 0.5, kbX: 8, hitStop: 0.012, shake: 1, status: { slow: 2 } }]] }],
    end: 0.46,
  },
  mag_tornado: {
    name: "火龙卷", short: "龙卷", icon: "卷", desc: "放出一道缓慢前进的火龙卷，把沿途敌人卷到一起反复灼烧", cd: 6.5, mp: 22, color: "#ff5424",
    sprite: { first: "windup", until: 0.16, then: "slam" }, drag: 0,
    start: [["stop"], ["sfx", "cast", 0.8], ["slash", "sigilFire", 0.5], ["popup", 62, "火龙卷!", "#ffb35c", 1.1]],
    events: [{ at: 0.16, fx: [["sfx", "launch"], ["shake", 5], ["projectile", "fireTornado", { mult: 1.15, kbX: 45, gather: 2.6, launch: 95, juggleLift: 95, hitStop: 0.02, shake: 2, status: { burn: 3 } }]] }],
    linkAt: 0.26, end: 0.44,
  },
  mag_flame_pillars: {
    name: "焚天炎柱", short: "炎柱", icon: "柱", desc: "三道炎柱在前方最近的敌人周围依次喷发，灼烧 4 秒", cd: 7, mp: 22, color: "#ffc247",
    sprite: { first: "windup", until: 0.14, then: "upper" }, drag: 0,
    start: [["stop"], ["sfx", "cast", 0.9], ["slash", "sigilFire", 0.6], ["popup", 62, "焚天炎柱!", "#ffc247", 1.1]],
    events: [-38, 38, 0].map((offset, i) => ({ at: 0.16 + i * 0.12, fx: [["sfx", "slam"], ["shake", 4 + i],
      ["bombard", 280, offset, { mult: i === 2 ? 1.6 : 1.0, rx: 40, kbX: 20, launch: 130 + i * 25, heavy: i === 2, hitStop: 0.04, pal: FIRE, fx: ["firePillar", 0.55], status: { burn: 4 } }]] })),
    end: 0.54,
  },
  mag_chain_lightning: {
    name: "连锁闪电", short: "雷链", icon: "链", desc: "闪电在最多 4 个敌人之间跳跃，连放两次", cd: 5.5, mp: 24, color: "#ffd347",
    sprite: { first: "windup", until: 0.12, then: "upper" }, drag: 0,
    start: [["stop"], ["sfx", "cast", 1.2], ["slash", "sigilBolt", 0.55], ["popup", 62, "连锁闪电!", "#fff0a0", 1.15]],
    events: [
      { at: 0.12, fx: [["sfx", "zap"], ["shake", 5], ["chainLightning", 4, 260, { mult: 2.1, kbX: 45, heavy: true, hitStop: 0.055 }]] },
      { at: 0.28, fx: [["sfx", "zap"], ["shake", 4], ["chainLightning", 4, 260, { mult: 1.8, kbX: 75, launch: 150, hitStop: 0.045 }]] },
    ],
    linkAt: 0.34, end: 0.50,
  },
  mag_lance: {
    name: "雷神之枪", short: "雷枪", icon: "枪", desc: "蓄力掷出极快的雷枪，贯穿整条线，可破霸体，减速 2 秒", cd: 7, mp: 24, color: "#fff5b8",
    sprite: { first: "windup", until: 0.26, then: "atk2" }, drag: 0,
    start: [["stop"], ["sfx", "launch"], ["slash", "sigilBolt", 0.6], ["popup", 62, "雷神之枪!", "#fff0a0", 1.15]],
    chargeUntil: 0.24,
    events: [{ at: 0.26, fx: [["sfx", "zap"], ["sfx", "slam"], ["shake", 9], ["push", -90], ["slash", "castFlash", 0.24],
      ["projectile", "thunderLance", { mult: 4.6, kbX: 190, launch: 130, heavy: true, breakArmor: true, hitStop: 0.12, status: { slow: 2 } }]] }],
    end: 0.52,
  },
  mag_singularity: {
    name: "虚空奇点", short: "奇点", icon: "虚", desc: "在前方最近的敌人处展开黑洞，把周围敌人吸到一起，1.4 秒后爆发", cd: 8, mp: 26, color: "#a45cff",
    sprite: { first: "windup", until: 0.18, then: "upper" }, drag: 0,
    start: [["stop"], ["sfx", "awaken"], ["slash", "sigilVoid", 0.6], ["popup", 62, "虚空奇点!", "#d08bff", 1.15]],
    events: [{ at: 0.18, fx: [["sfx", "portal"], ["shake", 4], ["zone", 280, "singularity", { mult: 0.3, kbX: 0, gather: 2.6, hitStop: 0.012, shake: 1, finale: { mult: 2.1, kbX: 90, launch: 190, heavy: true, hitStop: 0.09 } }]] }],
    linkAt: 0.28, end: 0.46,
  },
  mag_twin_stars: {
    name: "双星轨", short: "双星", icon: "双", desc: "两颗星交错盘旋向前，扫过上下几条路线，贯穿敌人", cd: 6, mp: 20, color: "#d08bff",
    sprite: { first: "windup", until: 0.12, then: "atk2" }, drag: 0.02,
    start: [["sfx", "cast", 0.75], ["slash", "sigilVoid", 0.45], ["popup", 62, "双星轨!", "#e2b8ff", 1.05]],
    events: [{ at: 0.12, fx: [["sfx", "launch"], ["shake", 4], ["slash", "castFlash", 0.2],
      ...[1, -1].map((phase) => ["projectile", "twinStar", { phase, mult: 1.40, kbX: 60, launch: 120, heavy: true, hitStop: 0.045 }])] }],
    end: 0.42,
  },
  mag_meteor: {
    name: "陨星坠落", short: "陨星", icon: "陨", desc: "无敌咏唱，陨星依次砸向前方战场", cd: 12.0, mp: 38, color: "#b45cff",
    sprite: { first: "windup", until: 0.22, then: "slam" }, armor: true, invuln: 0.9, drag: 0,
    start: [["stop"], ["dim", 0.65], ["sfx", "awaken"], ["shake", 6], ["slash", "meteorAura", 0.8], ["popup", 68, "陨星坠落!!", "#e2a8ff", 1.3]],
    chargeUntil: 0.20,
    events: [{ at: 0.20, fx: [["sfx", "slam"], ["shake", 10], ["flash", 0.22], ["pillars"]] }],
    end: 0.74,
  },

  // ---- relic skills, 星辉魔女: tools for staying alive at arm's length
  mag_orbit: {
    name: "星环护体", short: "星环", icon: "环", cd: 9, mp: 18, color: "#c4f4ff", desc: "五颗星环绕身边 4 秒，反复击退靠近的敌人，期间照常行动",
    sprite: "upper", drag: 0,
    start: [["sfx", "cast", 1.1], ["slash", "sigilStar", 0.4], ["popup", 62, "星环护体!", "#c4f4ff", 1.0]],
    events: [{ at: 0.10, fx: [["sfx", "launch"], ["projectile", "starOrbit", { mult: 0.4, radial: true, kbX: 120, hitStop: 0.015, shake: 1.5 }]] }],
    cancelAt: 0.20, end: 0.30,
  },
  mag_bones: {
    name: "骸骨术士", short: "骨术", icon: "骨", cd: 14, mp: 25, color: "#58d5ff", desc: "召来骷髅术士助战 8 秒，在远处放冰弹减速敌人，并替你吸引敌人",
    sprite: "upper", drag: 0,
    start: [["sfx", "awaken"], ["slash", "sigilIce", 0.45], ["popup", 62, "骸骨术士!", "#9ae6ff", 1.0]],
    events: [{ at: 0.22, fx: [["summon", "soulBolt"], ["shock", 34, 40]] }],
    end: 0.42,
  },
  mag_thorns: {
    name: "荆棘牢笼", short: "牢笼", icon: "棘", cd: 8, mp: 20, color: "#8fe08a", desc: "荆棘从前方最近的敌人脚下长出，把一片敌人困住 1.5 秒，之后减速",
    sprite: { first: "windup", until: 0.14, then: "slam" }, drag: 0,
    start: [["sfx", "cast", 0.8], ["slash", "sigilThorn", 0.5], ["popup", 62, "荆棘牢笼!", "#a8efa3", 1.0]],
    events: [{ at: 0.14, fx: [["sfx", "breakProp"], ["shake", 5], ["bombard", 280, 0, { mult: 2.3, rx: 56, kbX: 0, heavy: true, hitStop: 0.06, pal: THORN, fx: ["thornCage", 1.6], status: { root: 1.5, slow: 3 } }]] }],
    end: 0.40,
  },
  mag_drain: {
    name: "血月汲取", short: "汲血", icon: "血", cd: 14, mp: 20, color: "#ff4757", desc: "血线连住最多 3 个敌人，4 秒内伤害的 12% 转为生命",
    sprite: { first: "windup", until: 0.14, then: "upper" }, drag: 0,
    start: [["stop"], ["buff", "lifesteal", 4], ["sfx", "launch"], ["slash", "sigilBlood", 0.55], ["popup", 62, "血月汲取!", "#ff5e6c", 1.0]],
    events: [0.14, 0.30].map((at) => ({ at, fx: [["sfx", "cast", 0.6], ["shake", 4], ["chainLightning", 3, 260, { mult: 1.2, kbX: 20, heavy: true, hitStop: 0.05, pal: "blood" }]] })),
    end: 0.46,
  },
  mag_blink: {
    name: "星界跃迁", short: "跃迁", icon: "跃", cd: 6, mp: 15, color: "#b48cff", desc: "瞬移离开最近的敌人，原地留下一颗星雷炸开，落地再补一发星弹",
    sprite: { first: "jump", until: 0.12, then: "atk2" }, invuln: 0.3, drag: 0,
    start: [["sfx", "portal"]],
    events: [
      { at: 0.06, fx: [["projectile", "starMine", { mult: 1.3, kbX: 130, launch: 150, heavy: true, hitStop: 0.06 }]] },
      { at: 0.08, fx: [["slash", "blinkFlash", 0.34], ["retreat", 140]] },
      { at: 0.20, fx: [["sfx", "cast", 0.9], ["slash", "castFlash", 0.18], ["projectile", "starOrb", { mult: 1.2, kbX: 110, heavy: true, hitStop: 0.05 }]] },
    ],
    cancelAt: 0.30, end: 0.38,
  },
  mag_ward: {
    name: "星辉护盾", short: "护盾", icon: "盾", cd: 15, mp: 16, color: "#ffcf40", desc: "3 秒内不会被打断，受到伤害 -40%，移动时也能回蓝",
    sprite: "windup", drag: 0,
    start: [["sfx", "awaken"], ["buff", "stone", 3], ["buff", "ward", 3], ["slash", "sigilStar", 0.5], ["popup", 62, "星辉护盾!", "#ffd347", 1.0]],
    end: 0.28,
  },

  // ---- relic skills, crimson blade (绯刃剑豪)
  whirl: {
    name: "剑风聚阵", short: "聚阵", icon: "风", cd: 5.0, mp: 18, color: "#ff2450", desc: "挥剑卷起三层螺旋绯刃剑风将四周敌人聚至剑锋前，瞬接横斩整齐挑空起手连招",
    sprite: { first: "atk1", until: 0.18, then: "atk2" }, spin: 0.09, armor: true, drag: 0,
    start: [["stop"], ["sfx", "portal"], ["slash", "bladeGale", 0.54], ["popup", 62, "剑风聚阵!", "#ff4268", 1.12]],
    events: [
      { at: 0.05, fx: [["sfx", "swing", 0.94], ["burst", 42, 26, 6, "#ff2450", 85, 50]] },
      { at: 0.15, fx: [["rehit"], ["sfx", "swing", 1.06], ["burst", 42, 26, 6, "#ffe8f0", 85, 50]] },
      { at: 0.25, fx: [["rehit"], ["sfx", "swing", 1.18], ["burst", 42, 26, 8, "#ff2450", 90, 50]] },
      { at: 0.36, fx: [["rehit"], ["sfx", "heavySlash"], ["shake", 6.5], ["shock", 42, 54], ["burst", 42, 22, 16, "#ff2450", 135, 190]] },
    ],
    hits: [
      { from: 0.05, to: 0.34, radial: true, reach: 92, back: 36, zTol: 36, mult: 0.44, pull: 225, juggleLift: 95, hitStop: 0.02 },
      { from: 0.36, to: 0.46, radial: true, reach: 84, back: 28, zTol: 34, mult: 1.52, kbX: 46, launch: 205, heavy: true, breakArmor: true, hitStop: 0.075, status: { burn: 2.5 } },
    ],
    jumpCancelAt: 0.45, cancelAt: 0.46, attackCancel: true, recoverAt: 0.50, end: 0.55,
  },
  summon_bones: {
    name: "血魔召唤", short: "血魔", icon: "魔", cd: 14, mp: 25, color: "#ff5e7a", desc: "召来血骸战士助战 8 秒，并替你吸引敌人",
    sprite: "upper", drag: 0,
    start: [["sfx", "awaken"], ["slash", "frenzyRoar", 0.42], ["popup", 62, "血魔召唤!", "#ff809a", 1.0]],
    events: [{ at: 0.22, fx: [["summon"], ["shock", 34, 40]] }],
    end: 0.42,
  },
  thorn_burst: {
    name: "怒气地刺", short: "地刺", icon: "刺", cd: 7, mp: 20, color: "#ff4757", desc: "血棘熔岩沿地面向前依次喷涌，挑空并减速 3 秒",
    sprite: { first: "windup", until: 0.12, then: "slam" }, drag: 0,
    start: [["popup", 62, "怒气地刺!", "#ff6678", 1.05]],
    events: [50, 100, 150].map((dx, i) => (
      { at: 0.12 + i * 0.1, fx: [["sfx", "slam"], ["shake", 4], ["burst", dx, 8, 12, "#ff2244", 120, 240], ["eruption", dx, { mult: 2.0, kbX: 20, launch: 175, hitStop: 0.03, status: { slow: 3 } }]] }
    )),
    end: 0.48,
  },
  blood_oath: {
    name: "暴走", short: "暴走", icon: "暴", cd: 16, mp: 20, color: "#ff2e4c", desc: "开启狂战士暴走！6 秒内移速与攻速飙升，且造成伤害的 12% 转为生命",
    sprite: "upper", drag: 0,
    start: [["sfx", "awaken"], ["shake", 6], ["buff", "lifesteal", 6], ["buff", "haste", 6], ["slash", "frenzyRoar", 0.56], ["shock", 0, 74], ["popup", 62, "暴走!!", "#ff2e4c", 1.25], ["burst", 0, 30, 30, "#ff1e3c", 145, -80]],
    end: 0.34,
  },
  shadow_step: {
    name: "血影瞬袭", short: "血袭", icon: "袭", cd: 6, mp: 15, color: "#e63956", desc: "化作血影闪到最近敌人背后并重斩",
    sprite: { first: "dash", until: 0.10, then: "atk2" }, invuln: 0.3, drag: 0,
    start: [["sfx", "swing", 1.4]],
    events: [
      { at: 0.08, fx: [["blink", 230]] },
      { at: 0.12, fx: [["sfx", "swing", 1.0], ["slash", "atk2"]] },
    ],
    hits: [{ from: 0.12, to: 0.24, reach: 60, zTol: 28, mult: 1.7, kbX: 90, heavy: true, hitStop: 0.08 }],
    cancelAt: 0.26, end: 0.36,
  },
  stone_skin: {
    name: "血气唤醒", short: "唤醒", icon: "唤", cd: 15, mp: 18, color: "#ffcf40", desc: "3 秒内狂战霸体不被打断，受到伤害 -40%",
    sprite: "windup", drag: 0,
    start: [["sfx", "slam"], ["buff", "stone", 3], ["shock", 0, 50], ["popup", 62, "血气唤醒!", "#ffd347", 1.05]],
    end: 0.28,
  },

  // ---- relic skills, striker: point-blank lightning
  str_quake: {
    name: "震雷踏", short: "震踏", icon: "震", cd: 5, mp: 18, color: "#5cc8ff", desc: "重踏地面，雷电把周围敌人一起震上天，可跳起追打",
    sprite: { first: "windup", until: 0.14, then: "slam" }, armor: true, drag: 0,
    start: [["sfx", "punch", 0.8], ["slash", "gather", 0.14], ["popup", 62, "震雷踏!", "#80e0ff", 1.0]],
    events: [{ at: 0.14, fx: [["sfx", "slam"], ["shake", 7], ["shock", 0, 84], ["slash", "thunderWhirl", 0.24], ["burst", 0, 6, 24, "#5cc8ff", 170, 280]] }],
    hits: [{ from: 0.14, to: 0.24, radial: true, reach: 78, back: 78, zTol: 40, mult: 2.0, kbX: 30, launch: 235, heavy: true, hitStop: 0.09, shake: 7 }],
    jumpCancelAt: 0.26, end: 0.46,
  },
  str_roar: {
    name: "雷鸣战吼", short: "战吼", icon: "吼", cd: 14, mp: 25, color: "#ffd347", desc: "吼声推开周围敌人，6 秒内移速和攻速提升",
    sprite: "upper", armor: true, drag: 0,
    start: [["sfx", "awaken"], ["slash", "aura", 0.4], ["popup", 62, "雷鸣战吼!", "#ffd347", 1.1]],
    events: [{ at: 0.12, fx: [["buff", "haste", 6], ["shock", 0, 90], ["shake", 6]] }],
    hits: [{ from: 0.12, to: 0.24, radial: true, reach: 86, back: 86, zTol: 42, mult: 0.7, kbX: 230, heavy: true, hitStop: 0.06 }],
    end: 0.40,
  },
  str_fissure: {
    name: "裂地雷", short: "裂雷", icon: "地", cd: 7, mp: 20, color: "#8fe0ff", desc: "拳砸地面，落雷从身边向两侧炸开，挑空并减速 3 秒",
    sprite: { first: "windup", until: 0.12, then: "slam" }, armor: true, drag: 0,
    start: [["popup", 62, "裂地雷!", "#8fe0ff", 1.0]],
    events: [40, 90].map((dx, i) => ({ at: 0.12 + i * 0.12, fx: [["sfx", "slam"], ["shake", 4], ...[dx, -dx].flatMap((side) => [
      ["burst", side, 8, 14, "#5cc8ff", 130, 260],
      ["eruption", side, { mult: 1.8, kbX: 25, launch: 175, hitStop: 0.03, status: { slow: 3 } }],
    ])] })),
    end: 0.46,
  },
  str_drain: {
    name: "噬血连打", short: "噬血", icon: "噬", cd: 14, mp: 20, color: "#ff4757", desc: "贴身连打五拳，4 秒内伤害的 12% 转为生命",
    sprite: { cycle: ["atk1", "atk2"], every: 0.08 }, armor: true, drag: 0.02,
    start: [["buff", "lifesteal", 4], ["push", 90], ["slash", "jab", 0.14], ["sfx", "punch", 1.1], ["popup", 62, "噬血连打!", "#ff5e6c", 1.0]],
    events: [0.08, 0.16, 0.24, 0.32].map((at, i) => ({ at, fx: [
      ["rehit"], ["sfx", "punch", 1.2 + i * 0.08], ["slash", i === 3 ? "straight" : i % 2 ? "jab" : "hook", i === 3 ? 0.24 : 0.14], ["burst", 36, 28, 4, "#ff2e4c", 90, 80],
    ] })),
    hits: [
      { from: 0.02, to: 0.32, reach: 56, zTol: 28, mult: 0.45, kbX: 14, juggleLift: 150, hitStop: 0.025 },
      { from: 0.32, to: 0.42, reach: 62, zTol: 30, mult: 1.1, kbX: 150, launch: 170, heavy: true, hitStop: 0.08 },
    ],
    end: 0.50,
  },
  str_flash: {
    name: "雷闪升拳", short: "雷闪", icon: "闪", cd: 6, mp: 15, color: "#9be0ff", desc: "化作闪电绕到敌人背后，一拳打上天，可跳起追打",
    sprite: { first: "dash", until: 0.10, then: "upper" }, invuln: 0.3, drag: 0,
    start: [["sfx", "punch", 1.4], ["slash", "step", 0.16]],
    events: [
      { at: 0.08, fx: [["blink", 230]] },
      { at: 0.12, fx: [["sfx", "launch"], ["slash", "dragon", 0.32]] },
    ],
    hits: [{ from: 0.12, to: 0.24, reach: 58, zTol: 28, mult: 1.6, kbX: 35, launch: 260, heavy: true, hitStop: 0.07 }],
    jumpCancelAt: 0.24, cancelAt: 0.28, end: 0.38,
  },
  str_guard: {
    name: "金刚震", short: "金刚", icon: "刚", cd: 15, mp: 18, color: "#ffcf40", desc: "震退身边敌人，可破霸体；2.5 秒内不会被打断，受到伤害 -40%",
    sprite: "windup", armor: true, drag: 0,
    start: [["buff", "stone", 2.5], ["sfx", "slam"], ["shake", 5], ["shock", 0, 66], ["popup", 62, "金刚震!", "#ffd347", 1.0]],
    hits: [{ from: 0.04, to: 0.16, radial: true, reach: 62, back: 62, zTol: 36, mult: 1.2, kbX: 170, heavy: true, breakArmor: true, hitStop: 0.07 }],
    end: 0.30,
  },

  // ---- relic skills, ranger: all of them work from a distance and none moves towards an enemy
  rng_scatter: {
    name: "散射弹幕", short: "散射", icon: "散", cd: 5, mp: 18, color: "#ffd347", desc: "扇形散射五发子弹，覆盖前方各条路线，离得越近中得越多",
    sprite: "atk1", drag: 0.03,
    start: [["popup", 62, "散射弹幕!", "#ffd347", 1.0]],
    events: [{ at: 0.10, fx: [
      ["sfx", "gunshot", true], ["shake", 5], ["push", -120],
      ...[0, -0.16, 0.16, -0.32, 0.32].map((slope) => ["projectile", "bullet", { mult: 0.5, slope, kbX: 150, heavy: true, hitStop: 0.03 }]),
    ] }],
    end: 0.40,
  },
  rng_bones: {
    name: "骸骨枪手", short: "骨枪", icon: "骨", cd: 14, mp: 25, color: "#58d5ff", desc: "召来骷髅枪手助战 8 秒，隔着距离开枪，并替你吸引敌人",
    sprite: "atk1", drag: 0,
    start: [["sfx", "awaken"], ["popup", 62, "骸骨枪手!", "#9ae6ff", 1.0]],
    events: [{ at: 0.22, fx: [["summon", "boneBullet"], ["shock", 34, 40]] }],
    end: 0.42,
  },
  rng_thorns: {
    name: "荆棘榴弹", short: "棘弹", icon: "棘", cd: 7, mp: 20, color: "#8fe08a", desc: "在前方最近的敌人脚下炸开荆棘，挑空并减速 3 秒",
    sprite: "slam", drag: 0,
    start: [["sfx", "gunshot", true], ["popup", 62, "荆棘榴弹!", "#a8efa3", 1.0]],
    events: [0, -46, 46].map((offset, i) => (
      { at: 0.16 + i * 0.08, fx: [["sfx", "breakProp"], ["bombard", 260, offset, { mult: 2.0, kbX: 20, launch: 165, hitStop: 0.03, pal: THORN, status: { slow: 3 } }]] }
    )),
    end: 0.44,
  },
  rng_drain: {
    name: "饮血狙击", short: "饮血", icon: "血", cd: 14, mp: 20, color: "#ff4757", desc: "一发高伤穿透弹，可破霸体；4 秒内伤害的 12% 转为生命",
    sprite: "slam", armor: true, drag: 0,
    start: [["sfx", "launch"], ["buff", "lifesteal", 4], ["popup", 62, "饮血狙击!", "#ff5e6c", 1.0], ["burst", 0, 30, 18, "#ff2e4c", 110, -80]],
    events: [{ at: 0.20, fx: [
      ["sfx", "gunshot", true], ["shake", 7], ["push", -90],
      ["projectile", "pierceBullet", { mult: 2.4, kbX: 150, heavy: true, breakArmor: true, hitStop: 0.10 }],
    ] }],
    end: 0.44,
  },
  rng_retreat: {
    name: "影退射击", short: "影退", icon: "影", cd: 6, mp: 15, color: "#b48cff", desc: "瞬间退离最近的敌人，落地连开两枪",
    sprite: { first: "jump", until: 0.10, then: "slam" }, invuln: 0.3, drag: 0,
    start: [["sfx", "swing", 1.4]],
    events: [
      { at: 0.08, fx: [["retreat", 130], ["slash", "violetWhirl"]] },
      { at: 0.16, fx: [["sfx", "gunshot", true], ["projectile", "pierceBullet", { mult: 0.8, kbX: 60, heavy: true, hitStop: 0.04 }]] },
      { at: 0.26, fx: [["sfx", "gunshot", true], ["shake", 4], ["projectile", "pierceBullet", { mult: 0.9, kbX: 130, heavy: true, hitStop: 0.05 }]] },
    ],
    cancelAt: 0.32, end: 0.40,
  },
  rng_petrify: {
    name: "石化弹", short: "石化", icon: "石", cd: 9, mp: 18, color: "#ffcf40", desc: "沉重的穿透弹，可破霸体，把整条线上的敌人击退并减速 5 秒",
    sprite: "slam", armor: true, drag: 0,
    start: [["sfx", "launch"], ["popup", 62, "石化弹!", "#ffd347", 1.0]],
    events: [{ at: 0.14, fx: [
      ["sfx", "gunshot", true], ["shake", 5], ["push", -70],
      ["projectile", "stoneBullet", { mult: 1.5, kbX: 240, heavy: true, breakArmor: true, hitStop: 0.08, status: { slow: 5 } }],
    ] }],
    end: 0.36,
  },

  // ---- class skills (H / S)
  swd_rush: {
    name: "瞬影拔刀斩", short: "拔刀", icon: "瞬", cd: 3.8, mp: 12, color: "#ff2450", desc: "残影疾闪穿身划出银红居合切线（空中亦可施放），延时引爆十字裂斩并推出月牙剑气",
    sprite: { first: "dash", until: 0.13, then: "atk2" }, armor: true, ghosts: true, airOk: true, drag: 0.02,
    dash: { until: 0.11, speed: 320, steerZ: 40, trail: { chance: 0.7, fx: ["burst", -8, 28, 2, "#ff2450", 50, 60] } },
    start: [["sfx", "crossSlash"], ["slash", "phantomIaido", 0.34], ["popup", 62, "瞬影拔刀斩!", "#ff3864", 1.12]],
    events: [
      { at: 0.13, fx: [
        ["rehit"], ["faceNear"], ["sfx", "heavySlash"], ["shake", 4.5],
        ["burst", 36, 30, 12, "#ff2450", 115, 130],
        ["projectile", "bloodCrossWave", { mult: 0.95, kbX: 28, launch: 145, heavy: true, hitStop: 0.045, status: { burn: 2.5 } }],
      ] },
    ],
    hits: [
      { from: 0.01, to: 0.11, reach: 78, back: 24, zTol: 28, mult: 0.88, kbX: 8, juggleLift: 165, hitStop: 0.036 },
      { from: 0.13, to: 0.22, reach: 86, back: 30, zTol: 28, mult: 1.05, kbX: 24, launch: 168, heavy: true, hitStop: 0.052, status: { burn: 2.5 } },
    ],
    jumpCancelAt: 0.20, cancelAt: 0.21, attackCancel: true, recoverAt: 0.25, end: 0.32,
  },
  str_dive: {
    name: "天雷坠", short: "雷坠", icon: "坠", cd: 5.5, mp: 14, color: "#9be0ff", desc: "升龙后直接从空中带着雷电踏落，震起落点周围的敌人",
    sprite: { rise: "jump", fall: "dash" }, armor: true, ghosts: true, steerZ: 45,
    start: [["push", 80], ["leap", 200], ["sfx", "jump"], ["popup", 62, "天雷坠!", "#9be0ff", 1.05]],
    land: {
      fx: [["stop"], ["sfx", "slam"], ["shake", 7], ["touchdown"], ["slash", "kickBurst", 0.24], ["shock", 14, 74], ["burst", 14, 6, 22, "#5cc8ff", 160, 300]],
      hit: { reach: 72, back: 44, zTol: 38, mult: 2.6, kbX: 45, launch: 200, heavy: true, hitStop: 0.10, shake: 7 },
    },
    end: 0.46,
  },
  rng_rapid: {
    name: "连珠速射", short: "连珠", icon: "连", cd: 5, mp: 14, color: "#ffd347", desc: "双枪轮流速射六发，开火时可以上下走位",
    sprite: { cycle: ["atk1", "atk2"], every: 0.07 }, drag: 0.03, steerZ: 55,
    start: [["popup", 62, "连珠速射!", "#ffd347", 1.0]],
    events: [0.04, 0.11, 0.18, 0.25, 0.32, 0.39].map((at, i) => ({ at, fx: [
      ["sfx", "gunshot", i === 5], ["projectile", "bullet", { mult: i === 5 ? 0.7 : 0.42, kbX: i === 5 ? 120 : 24, juggleLift: 150, heavy: i === 5, hitStop: 0.02 }],
    ] })),
    end: 0.48,
  },

  // ---- second weapon skills (Y / F) and the newer weapons, crimson blade (绯刃剑豪)
  swd_sweep: {
    name: "绯刃乱舞", short: "乱舞", icon: "舞", cd: 5.0, mp: 16, color: "#ff1e4a", desc: "踏步连出四道纵横绯红剑舞定身浮空并破霸体，收招秒接跳斩/升龙/锁刃连招",
    sprite: { phases: [[0.12, "atk1"], [0.22, "atk2"], [0.32, "dash"], [1, "upper"]] }, armor: true, ghosts: true, drag: 0.03,
    start: [["push", 56], ["sfx", "swing", 1.15], ["slash", "crimsonTempest", 0.46], ["popup", 62, "绯刃乱舞!!", "#ff2a55", 1.18]],
    events: [
      { at: 0.04, fx: [["sfx", "swing", 1.25], ["shake", 3.5], ["burst", 26, 30, 8, "#ff2450", 110, 140]] },
      { at: 0.13, fx: [["rehit"], ["push", 42], ["sfx", "swing", 1.38], ["shake", 4.0], ["burst", 28, 32, 8, "#ffe8f0", 115, 140]] },
      { at: 0.22, fx: [["rehit"], ["push", 38], ["sfx", "swing", 1.12], ["shake", 4.5], ["burst", 22, 28, 10, "#ff2450", 125, 150]] },
      { at: 0.31, fx: [["rehit"], ["sfx", "heavySlash"], ["sfx", "bloodBoom"], ["shake", 6.8], ["shock", 20, 62], ["burst", 24, 34, 16, "#ff2450", 145, 210]] },
    ],
    hits: [
      { from: 0.04, to: 0.12, radial: true, reach: 68, back: 46, zTol: 32, mult: 0.68, kbX: 10, launch: 195, heavy: true, breakArmor: true, hitStop: 0.028, shake: 4 },
      { from: 0.13, to: 0.21, radial: true, reach: 70, back: 48, zTol: 32, mult: 0.68, kbX: 10, juggleLift: 178, hitStop: 0.026, shake: 4 },
      { from: 0.22, to: 0.30, radial: true, reach: 72, back: 50, zTol: 32, mult: 0.76, kbX: 14, juggleLift: 185, hitStop: 0.028, shake: 4.5 },
      { from: 0.31, to: 0.39, radial: true, reach: 70, back: 52, zTol: 34, mult: 1.14, kbX: 38, launch: 235, heavy: true, breakArmor: true, hitStop: 0.07, shake: 6.5, status: { burn: 3 } },
    ],
    jumpCancelAt: 0.37, cancelAt: 0.39, attackCancel: true, recoverAt: 0.43, end: 0.48,
  },
  swd_stabs: {
    name: "嗜血狂斩", short: "狂斩", icon: "斩", cd: 5.2, mp: 16, color: "#ff5c78", desc: "开启双刀血气紧凑六连斩，连贯衔接后续技能",
    sprite: { cycle: ["atk1", "dash"], every: 0.06 }, drag: 0.02,
    start: [["push", 56], ["sfx", "swing", 1.4], ["slash", "dash", 0.12], ["popup", 62, "嗜血狂斩!", "#ff6b85", 1.05]],
    events: [0.08, 0.15, 0.22, 0.29, 0.36].map((at, i) => ({ at, fx: [["rehit"], ["sfx", "swing", 1.35 + i * 0.06], ["slash", i === 4 ? "cleave" : "dash", i === 4 ? 0.2 : 0.12]] })),
    hits: [
      { from: 0.02, to: 0.36, reach: 72, zTol: 24, mult: 0.50, kbX: 12, juggleLift: 150, hitStop: 0.02 },
      { from: 0.36, to: 0.44, reach: 74, zTol: 26, mult: 1.52, kbX: 74, launch: 175, heavy: true, hitStop: 0.065 },
    ],
    linkAt: 0.43, cancelAt: 0.44, attackCancel: true, recoverAt: 0.47, end: 0.50,
  },
  swd_blaze: {
    name: "鲜血暴掠", short: "血爆", icon: "爆", cd: 7, mp: 20, color: "#ff2a4d", desc: "插剑入地引爆两侧沸腾血气熔岩火山，灼烧敌人",
    sprite: { first: "windup", until: 0.12, then: "slam" }, armor: true, drag: 0,
    start: [["popup", 62, "鲜血暴掠!", "#ff425e", 1.15]],
    events: [38, 84].map((dx, i) => ({ at: 0.12 + i * 0.12, fx: [
      ["sfx", "bloodBoom"], ["shake", 6.5],
      ...(i === 0 ? [["slash", "outrageBreak", 0.56]] : []),
      ...[dx, -dx].flatMap((side) => [
        ["burst", side, 8, 14, "#d80a28", 130, 200],
        ["eruption", side, { mult: 2.5, kbX: 40, launch: 150, heavy: true, hitStop: 0.04, pal: BLOOD, status: { burn: 3 } }],
      ]),
    ] })),
    end: 0.46,
  },
  swd_frost: {
    name: "极冰血斩", short: "冰斩", icon: "冰", cd: 5.5, mp: 18, color: "#8fdcff", desc: "挥出两道贯穿的极寒血气斩，减速 4 秒",
    sprite: { cycle: ["windup", "slam"], every: 0.10 }, armor: true, drag: 0.02,
    start: [["popup", 62, "极冰血斩!", "#bfefff", 1.05]],
    events: [0.10, 0.28].map((at, i) => ({ at, fx: [["sfx", i ? "slam" : "swing"], ["shake", 2 + i * 3],
      ["projectile", "frostWave", { mult: 1.38 + i * 0.38, kbX: 60 + i * 80, heavy: !!i, hitStop: 0.04, status: { slow: 4 } }]] })),
    cancelAt: 0.36, attackCancel: true, recoverAt: 0.40, end: 0.44,
  },
  swd_icicle: {
    name: "寒血地裂", short: "地裂", icon: "裂", cd: 7, mp: 20, color: "#bfefff", desc: "寒霜血棘沿地面一路喷涌，挑空并减速 4 秒",
    sprite: { first: "windup", until: 0.10, then: "slam" }, drag: 0,
    start: [["popup", 62, "寒血地裂!", "#bfefff", 1.05]],
    events: [45, 95, 145, 195].map((dx, i) => ({ at: 0.10 + i * 0.07, fx: [["sfx", "breakProp"], ["burst", dx, 6, 10, "#bfefff", 110, 260],
      ["eruption", dx, { mult: 2.5, kbX: 15, launch: 175, hitStop: 0.03, pal: FROST, status: { slow: 4 } }]] })),
    linkAt: 0.36, end: 0.44,
  },
  swd_bloodmoon: {
    name: "血之狂暴", short: "狂暴", icon: "狂", cd: 6.2, mp: 22, color: "#ff2e5c", desc: "开启双刀血气紧凑旋斩四圈，3 秒内攻速提升且吸血",
    sprite: { cycle: ["atk1", "atk2"], every: 0.05 }, spin: 0.05, armor: true, ghosts: true, drag: 0.02,
    dash: { until: 0.46, speed: 112, steerZ: 60, trail: { chance: 0.55, fx: ["burst", 0, 26, 2, "#ff1e3c", 65, 60] } },
    start: [["buff", "lifesteal", 3], ["buff", "haste", 3], ["sfx", "swing", 1.0], ["slash", "frenzyRoar", 0.36], ["slash", "whirl"], ["popup", 62, "血之狂暴!", "#ff3858", 1.12]],
    events: [
      { at: 0.12, fx: [["rehit"], ["sfx", "swing", 1.15], ["slash", "whirl"]] },
      { at: 0.24, fx: [["rehit"], ["sfx", "swing", 1.25], ["slash", "whirl"]] },
      { at: 0.36, fx: [["rehit"], ["sfx", "slam"], ["shake", 5.5], ["slash", "bloodCross", 0.30], ["shock", 0, 52]] },
    ],
    hits: [
      { from: 0.02, to: 0.36, radial: true, reach: 64, back: 64, zTol: 34, mult: 0.84, kbX: 16, juggleLift: 130, hitStop: 0.028 },
      { from: 0.36, to: 0.47, reach: 72, back: 56, zTol: 36, mult: 1.55, kbX: 78, launch: 155, heavy: true, hitStop: 0.075 },
    ],
    linkAt: 0.47, cancelAt: 0.48, attackCancel: true, recoverAt: 0.51, end: 0.54,
  },
  swd_phantom: {
    name: "嗜魂之手", short: "抓头", icon: "魂", cd: 6.5, mp: 20, color: "#d61f4a", desc: "瞬步血手抓擒敌人背后，紧凑连斩后垂直挑起血气柱",
    sprite: { cycle: ["dash", "atk2", "slam"], every: 0.09 }, invuln: 0.4, armor: true, drag: 0,
    start: [["sfx", "swing", 1.5], ["popup", 62, "嗜魂之手!", "#ff3858", 1.12]],
    events: [
      { at: 0.08, fx: [["blink", 240], ["slash", "bloodHand", 0.44]] },
      { at: 0.14, fx: [["rehit"], ["sfx", "swing", 1.25], ["slash", "atk1"]] },
      { at: 0.24, fx: [["rehit"], ["sfx", "swing", 1.35], ["slash", "atk2"]] },
      { at: 0.34, fx: [["rehit"], ["sfx", "slam"], ["shake", 6.5], ["slash", "bloodMountain", 0.40], ["shock", 30, 52], ["burst", 30, 14, 18, "#d80a28", 135, 200]] },
    ],
    hits: [
      { from: 0.10, to: 0.33, reach: 64, zTol: 30, mult: 0.86, kbX: 12, juggleLift: 145, hitStop: 0.028 },
      { from: 0.34, to: 0.44, reach: 72, zTol: 32, mult: 1.55, kbX: 64, launch: 205, heavy: true, breakArmor: true, hitStop: 0.08, status: { burn: 3 } },
    ],
    jumpCancelAt: 0.44, cancelAt: 0.45, attackCancel: true, recoverAt: 0.48, end: 0.52,
  },

  // ---- striker
  str_ram: {
    name: "撼山撞", short: "山撞", icon: "撞", cd: 6, mp: 16, color: "#ffcf40", desc: "霸体肩撞冲出，把敌人撞飞很远，可破霸体",
    sprite: "dash", armor: true, ghosts: true, drag: 0.01,
    dash: { until: 0.20, speed: 340, steerZ: 40, trail: { chance: 0.6, fx: ["burst", -10, 20, 2, "#ffd347", 60, 80] } },
    start: [["sfx", "punch", 0.8], ["slash", "straight", 0.26], ["popup", 62, "撼山撞!", "#ffd347", 1.05]],
    hits: [{ from: 0.02, to: 0.24, reach: 54, back: 18, zTol: 32, mult: 3.3, kbX: 260, heavy: true, breakArmor: true, hitStop: 0.11, shake: 8 }],
    end: 0.40,
  },
  str_moon: {
    name: "连环蹴月", short: "蹴月", icon: "蹴", cd: 6, mp: 16, color: "#5ef2c8", desc: "先踢上天，再腾空连踢三脚",
    sprite: { cycle: ["upper", "windup"], every: 0.09 }, armor: true, drag: 0.03,
    start: [["push", 80], ["leap", 170], ["sfx", "launch"], ["slash", "thunderKick"], ["popup", 62, "连环蹴月!", "#7ef7d6", 1.0]],
    events: [0.12, 0.22, 0.32].map((at, i) => ({ at, fx: [["rehit"], ["sfx", "punch", 1.2 + i * 0.12], ["slash", i === 2 ? "kickBurst" : "thunderKick"]] })),
    hits: [
      { from: 0.02, to: 0.12, reach: 60, back: 40, zTol: 30, mult: 1.0, kbX: 25, launch: 200, hitStop: 0.04 },
      { from: 0.12, to: 0.32, reach: 62, back: 40, zTol: 30, mult: 0.85, kbX: 25, juggleLift: 165, maxAir: 110, hitStop: 0.03 },
      { from: 0.32, to: 0.42, reach: 66, back: 40, zTol: 32, mult: 1.45, kbX: 130, juggleLift: 180, maxAir: 110, heavy: true, hitStop: 0.08 },
    ],
    end: 0.48,
  },
  str_orb: {
    name: "雷球爆轰", short: "雷球", icon: "球", cd: 7, mp: 22, color: "#5cc8ff", desc: "推出一颗缓慢前进的大雷球，沿途反复电击敌人",
    sprite: { first: "windup", until: 0.16, then: "slam" }, armor: true, drag: 0,
    start: [["slash", "gather", 0.16], ["sfx", "launch"], ["popup", 62, "雷球爆轰!", "#80e0ff", 1.1]],
    events: [{ at: 0.16, fx: [["sfx", "slam"], ["shake", 5], ["slash", "palm"], ["projectile", "thunderOrb", { mult: 1.5, kbX: 45, juggleLift: 120, heavy: true, hitStop: 0.03 }]] }],
    end: 0.40,
  },
  str_rend: {
    name: "疾影撕裂", short: "撕裂", icon: "爪", cd: 5, mp: 16, color: "#3fe0b4", desc: "贴地疾冲连抓三次，可中途转向，附带灼烧",
    sprite: { cycle: ["atk1", "dash", "atk2"], every: 0.06 }, armor: true, ghosts: true, drag: 0.02,
    dash: { until: 0.36, speed: 290, steerZ: 60, trail: { chance: 0.6, fx: ["burst", -8, 26, 2, "#3fe0b4", 60, 80] } },
    start: [["sfx", "swing", 1.4], ["slash", "clawCut"], ["popup", 62, "疾影撕裂!", "#7ef7d6", 1.05]],
    events: [0.13, 0.26].map((at, i) => ({ at, fx: [["rehit"], ["turn"], ["sfx", "swing", 1.5 + i * 0.1], ["slash", "clawCut"]] })),
    hits: [{ from: 0, to: 0.40, reach: 58, back: 18, zTol: 30, mult: 1.15, kbX: 60, hitStop: 0.035, status: { burn: 3 } }],
    linkAt: 0.40, end: 0.46,
  },
  str_claws: {
    name: "裂风爪波", short: "爪波", icon: "裂", cd: 6, mp: 18, color: "#5ef2c8", desc: "挥出三道扇形散开的爪风，贯穿敌人",
    sprite: { first: "windup", until: 0.10, then: "atk2" }, drag: 0.02,
    start: [["popup", 62, "裂风爪波!", "#7ef7d6", 1.05]],
    events: [{ at: 0.10, fx: [["sfx", "swing", 1.1], ["shake", 4], ["slash", "clawCut"],
      ...[0, -0.22, 0.22].map((slope) => ["projectile", "clawWave", { mult: 0.95, slope, kbX: 70, heavy: true, hitStop: 0.03 }])] }],
    end: 0.38,
  },
  str_burst: {
    name: "蓄力崩拳", short: "崩拳", icon: "崩", cd: 6.5, mp: 22, color: "#ffb62e", desc: "霸体蓄力后轰出一记重拳，伤害极高，可破霸体",
    sprite: { first: "windup", until: 0.36, then: "slam" }, armor: true, drag: 0,
    start: [["stop"], ["slash", "gather", 0.36], ["sfx", "launch"], ["popup", 62, "蓄力崩拳!", "#ffd347", 1.15]],
    chargeUntil: 0.34,
    events: [{ at: 0.36, fx: [["push", 200], ["sfx", "slam"], ["shake", 10], ["slash", "inchBlast", 0.36], ["shock", 44, 90], ["burst", 44, 24, 28, "#ffb62e", 190, 180]] }],
    hits: [{ from: 0.36, to: 0.48, reach: 112, back: 18, zTol: 40, mult: 5.4, kbX: 260, launch: 200, heavy: true, breakArmor: true, hitStop: 0.15, shake: 10 }],
    linkAt: 0.46, end: 0.66,
  },
  str_vein: {
    name: "龙脉震", short: "龙脉", icon: "龙", cd: 7, mp: 20, color: "#ffd347", desc: "一拳打入地面，金色震波向前一路炸开并挑空",
    sprite: { first: "windup", until: 0.10, then: "slam" }, armor: true, drag: 0,
    start: [["popup", 62, "龙脉震!", "#ffd347", 1.05]],
    events: [45, 95, 145, 195].map((dx, i) => ({ at: 0.10 + i * 0.07, fx: [["sfx", "slam"], ["shake", 4], ["burst", dx, 6, 12, "#ffb62e", 130, 260],
      ["eruption", dx, { mult: 3.1, kbX: 20, launch: 190, heavy: true, hitStop: 0.04, pal: DRAGON }]] })),
    end: 0.44,
  },

  // ---- ranger
  rng_backstep: {
    name: "后撤连射", short: "撤射", icon: "撤", cd: 5.5, mp: 15, color: "#ff8ae0", desc: "一边向后滑开一边连开三枪，用来拉开距离",
    sprite: { cycle: ["atk1", "atk2"], every: 0.10 }, ghosts: true, drag: 0.02,
    dash: { until: 0.30, speed: -200, steerZ: 60, trail: { chance: 0.5, fx: ["burst", 8, 4, 2, "#ff8ae0", 50, 120] } },
    start: [["sfx", "swing", 1.3], ["popup", 62, "后撤连射!", "#ff8ae0", 1.0]],
    events: [0.05, 0.15, 0.25].map((at, i) => ({ at, fx: [["sfx", "gunshot", i === 2], ["projectile", "bullet", { mult: 0.72 + i * 0.1, kbX: 70 + i * 40, heavy: i === 2, hitStop: 0.03 }]] })),
    cancelAt: 0.34, end: 0.40,
  },
  rng_ring: {
    name: "环形弹幕", short: "环弹", icon: "环", cd: 6, mp: 18, color: "#ff5e8a", desc: "原地转身，向前后两侧各扇形散射三发",
    sprite: "dash", spin: 0.08, armor: true, drag: 0,
    start: [["slash", "gunDance", 0.3], ["popup", 62, "环形弹幕!", "#ff80aa", 1.05]],
    events: [{ at: 0.10, fx: [["sfx", "gunshot", true], ["shake", 5], ...[0, -0.16, 0.16].flatMap((slope) => [
      ["projectile", "bullet", { mult: 0.8, slope, kbX: 110, heavy: true, hitStop: 0.03 }],
      ["backProjectile", "bullet", { mult: 0.8, slope, kbX: 110, heavy: true, hitStop: 0.03 }],
    ])] }],
    end: 0.40,
  },
  rng_molotov: {
    name: "燃烧弹", short: "燃烧", icon: "燃", cd: 7, mp: 20, color: "#ff7a24", desc: "在前方最近的敌人脚下引爆火焰，灼烧范围内敌人 5 秒",
    sprite: "slam", drag: 0,
    start: [["sfx", "launch"], ["popup", 62, "燃烧弹!", "#ffb35c", 1.05]],
    events: [{ at: 0.18, fx: [["sfx", "slam"], ["shake", 6], ["bombard", 280, 0, { mult: 2.7, rx: 56, kbX: 60, launch: 140, heavy: true, hitStop: 0.07, pal: FIRE, blast: true, status: { burn: 5 } }]] }],
    end: 0.42,
  },
  rng_shotgun: {
    name: "震退轰击", short: "震退", icon: "轰", cd: 5, mp: 17, color: "#ffcf5a", desc: "近距离喷出七发弹丸，离得越近中得越多，并轰退敌人",
    sprite: "atk1", armor: true, drag: 0.03,
    start: [["popup", 62, "震退轰击!", "#ffd347", 1.1]],
    events: [{ at: 0.08, fx: [["sfx", "gunshot", true], ["shake", 8], ["push", -150],
      ...[0, -0.08, 0.08, -0.16, 0.16, -0.30, 0.30].map((slope) => ["projectile", "pellet", { mult: 0.5, slope, kbX: 240, heavy: true, hitStop: 0.03 }])] }],
    linkAt: 0.24, end: 0.42,
  },
  rng_slug: {
    name: "独头重弹", short: "重弹", icon: "独", cd: 6.5, mp: 18, color: "#ffcf40", desc: "一发贯穿整条线的重弹，可破霸体",
    sprite: "slam", armor: true, drag: 0,
    start: [["sfx", "launch"], ["popup", 62, "独头重弹!", "#ffd347", 1.05]],
    events: [{ at: 0.18, fx: [["sfx", "gunshot", true], ["shake", 7], ["push", -110], ["projectile", "stoneBullet", { mult: 2.7, kbX: 180, launch: 120, heavy: true, breakArmor: true, hitStop: 0.10 }]] }],
    end: 0.42,
  },
  rng_mortar: {
    name: "榴弹齐射", short: "榴弹", icon: "榴", cd: 6.5, mp: 22, color: "#ff8c2e", desc: "三发榴弹依次落在前方最近的敌人周围，范围爆炸",
    sprite: "slam", armor: true, drag: 0,
    start: [["sfx", "gunshot", true], ["popup", 62, "榴弹齐射!", "#ffb35c", 1.1]],
    events: [0, 40, -40].map((offset, i) => ({ at: 0.16 + i * 0.12, fx: [["sfx", "slam"], ["shake", 6],
      ["bombard", 300, offset, { mult: 1.25, rx: 46, kbX: 30, launch: 130, heavy: true, hitStop: 0.04, pal: FIRE, blast: true }]] })),
    linkAt: 0.44, end: 0.54,
  },
  rng_cannon: {
    name: "重炮轰击", short: "重炮", icon: "炮", cd: 7, mp: 22, color: "#ffb62e", desc: "一发重炮，命中后爆炸，波及周围敌人，可破霸体",
    sprite: "slam", armor: true, drag: 0,
    start: [["sfx", "launch"], ["popup", 62, "重炮轰击!", "#ffd347", 1.15]],
    events: [{ at: 0.22, fx: [["sfx", "gunshot", true], ["sfx", "slam"], ["shake", 9], ["push", -170], ["projectile", "shell", { mult: 3.0, kbX: 170, launch: 170, heavy: true, breakArmor: true, hitStop: 0.12 }]] }],
    end: 0.48,
  },
};

// Tags every hit owned by a skill, wherever it sits, so skill-damage bonuses can recognise it
for (const sk of Object.values(SKILLS)) {
  const hits = [...(sk.hits || []), sk.land?.hit];
  for (const ev of sk.events || []) for (const [, ...args] of ev.fx) { const hit = args.find((a) => a?.mult); hits.push(hit, hit?.finale); }
  for (const hit of hits) if (hit) hit.skill = true;
}

// Hero state name -> action definition
export const ACTIONS = { ...ATTACKS, ...SKILLS };
