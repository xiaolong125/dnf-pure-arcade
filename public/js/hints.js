// Progressive key hints for new characters in DNF Pure Arcade.
import { CHAINS } from "./data/classes.js";
import { ROOMS } from "./data/rooms.js";
import { SKILLS } from "./data/skills.js";
import { settings } from "./settings.js";
import { game } from "./state.js";

const fighting = () => game.enemies.some((e) => e.hp > 0);
const knows = (id) => game.progress.hints.includes(id);
const reached = (key) => game.roomIdx >= ROOMS.findIndex((r) => r.key === key);
const isDnf = () => settings.keyScheme === "dnf";

const FIRST_KEY = { launcher: "K", weapon: "U" };
const DNF_KEY = { launcher: "A/Q", talent: "S/W", weapon: "D/E", weapon2: "F/R", relic: "G/T", awaken: "H/Y" };
const skillHint = (slot, key, note, when = () => true) => ({
  id: slot,
  show: () => fighting() && when(),
  done: () => game.hero.state === game.hero.slots[slot],
  text: (touch) => {
    const { slots } = game.hero, sk = SKILLS[slots[slot]];
    const first = Object.keys(CHAINS).find((s) => CHAINS[s] === slot);
    if (first) {
      if (!touch && isDnf()) return `按 ${DNF_KEY[slot]} 直接释放：${sk.name}`;
      return `连按两下 ${touch ? `「${SKILLS[slots[first]].short}」` : FIRST_KEY[first]}：变招成${sk.name}`;
    }
    const k = isDnf() ? DNF_KEY[slot] : key;
    return touch ? `点「${sk.short}」：${note}` : `${k} ${sk.name}：${note}`;
  },
});

export const HINTS = [
  {
    id: "flask",
    show: () => game.hero.hp <= game.hero.maxHp / 2 && game.hero.hpPots > 0,
    done: () => game.hero.hpPots < 3,
    text: (touch) => `${touch ? "点「红瓶」" : "1 红瓶"}：回 45% 生命，打怪和箱子会掉药`,
  },
  { id: "move", show: () => game.roomIdx === 0, done: () => game.roomIdx > 0, text: (touch) => `${touch ? "左侧摇杆" : isDnf() ? "方向键 ↑↓←→" : "WASD"} 移动：向右进地牢，向左进寒霜古墓` },
  { id: "attack", show: fighting, done: () => game.combo >= 3, text: (touch) => `${touch ? "按住右下大按钮" : isDnf() ? "按住 X" : "按住 J"} 连续普攻：流畅连招并回蓝` },
  { id: "dodge", show: fighting, done: () => game.hero.state === "dodge", text: (touch) => `${touch ? "点「后跳」" : isDnf() ? "Space / ↓+C 后跳" : "L / ↓+跳 后跳"}：撤步躲招，空中按攻反击` },
  skillHint("launcher", "K", "把敌人挑到空中"),
  skillHint("weapon", "U", "武器战技，换武器会变"),
  skillHint("relic", "I", "遗物技能，换遗物会变", () => reached("sanctum")),
  skillHint("awaken", "O", "觉醒技，全屏爆发", () => reached("sanctum")),
  { id: "elite", show: () => false, done: () => game.enemies.some((e) => e.elite && e.hp <= 0) },
  skillHint("talent", "", "", () => knows("elite")),
  skillHint("weapon2", "", "", () => knows("elite")),
];

export function updateHints() {
  for (const h of HINTS) if (!knows(h.id) && h.done()) game.progress.hints.push(h.id);
}
export const currentHint = () => HINTS.find((h) => !knows(h.id) && h.show());
