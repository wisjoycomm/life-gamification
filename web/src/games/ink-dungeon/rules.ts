import type { StatKey } from "../../core-engine";
import type { LangText } from "../../core-engine/text";

export const gameId = "ink-dungeon";
export const entryMana = 1; // Current server contract; the design's 30 Mana price is not live.
export const minimumRunMs = 60_000;

export const rooms = [
  ["STR", { en: "The Iron Gate", vi: "Cổng sắt" }, {
    en: "Lift the portcullis before it seals the passage.", vi: "Nâng song sắt lên trước khi nó chặn kín lối đi.",
  }, 10],
  ["END", { en: "The Flooded Hall", vi: "Sảnh ngập mực" }, {
    en: "Wade through the rising ink without losing your footing.", vi: "Lội qua dòng mực đang dâng mà không trượt chân.",
  }, 11],
  ["DEX", { en: "The Paper Blades", vi: "Những lưỡi dao giấy" }, {
    en: "Slip between the blades as they fold shut.", vi: "Lách qua các lưỡi dao khi chúng gập lại.",
  }, 11],
  ["INT", { en: "The Painted Lock", vi: "Ổ khóa vẽ mực" }, {
    en: "Read the cipher written in the shifting margins.", vi: "Đọc mật mã viết trên lề giấy đang chuyển động.",
  }, 12],
  ["WIS", { en: "The False Door", vi: "Cánh cửa giả" }, {
    en: "Listen for a draft behind the real exit.", vi: "Lắng nghe luồng gió phía sau lối ra thật.",
  }, 12],
  ["PROF", { en: "The Broken Press", vi: "Chiếc máy in hỏng" }, {
    en: "Repair the mechanism with the tools at hand.", vi: "Sửa máy bằng những dụng cụ có sẵn.",
  }, 13],
  ["CHA", { en: "The Silent Scribe", vi: "Người chép sách im lặng" }, {
    en: "Persuade the scribe to finish the map.", vi: "Thuyết phục người chép sách vẽ nốt tấm bản đồ.",
  }, 13],
  ["SOUL", { en: "The Ink Heart", vi: "Trái tim mực" }, {
    en: "Name the promise that brought you this far.", vi: "Gọi tên lời hứa đã đưa bạn đến tận đây.",
  }, 14],
] as const satisfies readonly (readonly [StatKey, LangText, LangText, number])[];

export function resolveCheck(stat: number, difficulty: number, random = Math.random) {
  const roll = 1 + Math.floor(random() * 20);
  const modifier = Math.floor(stat);
  return { roll, modifier, passed: roll === 20 || (roll !== 1 && roll + modifier >= difficulty) };
}
