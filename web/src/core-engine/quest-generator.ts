import { STAT_KEYS, type Item, type MaintenancePlan, type Profile, type StatKey, type TempoMode } from "./index";
import { calculateActionXp, type ProofType, type QuestTier } from "./scoring";
import type { LangText } from "./text";

export const TEMPO_LABELS: Record<TempoMode, LangText> = {
  normal: { en: "Normal", vi: "Bình thường" },
  sprint: { en: "Sprint", vi: "Tăng tốc" },
  recovery: { en: "Recovery", vi: "Phục hồi" },
};
export const ITEM_LABELS: Record<Item, LangText> = {
  mysterySeeds: { en: "Mystery Seed", vi: "Hạt giống bí ẩn" },
  hubTickets: { en: "Hub Ticket", vi: "Vé Hub" },
};

export interface DailyQuest {
  id: string;
  statKey: StatKey;
  slot: "must_do" | "axis" | "mystery";
  title: LangText;
  subtitle: LangText;
  tier: QuestTier;
  proofType: ProofType;
  durationMinutes?: number;
  reasonTag: LangText;
  psychTag: LangText;
  promptQuestion?: LangText;
  targetHash?: string;
  expectedXp: number;
  micro: boolean;
  /** Only on the Mystery Card, and only the first one of a UTC day pays it. */
  item?: Item;
}

export interface StatPriority {
  statKey: StatKey;
  score: number;
  reasonTag: LangText;
}

export interface DailyDeckInput {
  /** Axes the player should work on first. */
  focusAxes?: readonly StatKey[];
  profile: Profile;
  dayKey: string;
  tempo: TempoMode;
  quotas: MaintenancePlan["quotas"];
  salt?: number;
  activeSkills?: readonly string[];
  soulGoals?: readonly string[];
  coolingContacts?: number;
}

export interface DailyDeck {
  dayKey: string;
  priorities: StatPriority[];
  mustDo: DailyQuest[];
  allQuests: DailyQuest[];
  mysteryCard: DailyQuest;
}

interface QuestTemplate {
  code: string;
  minBand?: number;
  title: LangText;
  subtitle: LangText;
  tier: QuestTier;
  proofType: ProofType;
  durationMinutes?: number;
  promptQuestion?: LangText;
  targetHash?: string;
}

/** A new quest also needs a row in server/internal/engine/rewards.go and spec/intent-vectors.json. */
export const QUEST_CATALOG: Record<StatKey, readonly QuestTemplate[]> = {
  STR: [
    {
      code: "str-start",
      title: { en: "15m of basic strength work", vi: "15 phút tập kháng lực nền tảng" },
      subtitle: {
        en: "Push-ups, squats or planks with clean form · Keep a steady pace",
        vi: "Hít đất, squat hoặc plank sạch form · Giữ nhịp đều",
      },
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 15,
    },
    {
      code: "str-pr",
      minBand: 2,
      title: { en: "30m strength workout + log your sets", vi: "30 phút tập sức mạnh + ghi lại từng hiệp" },
      subtitle: {
        en: "Add weight or reps with control · Note how your muscles felt and your last weight",
        vi: "Tăng tạ/rep có kiểm soát · Ghi lại cảm giác cơ & mức tạ cuối",
      },
      tier: "deep",
      proofType: "health_sync",
      durationMinutes: 30,
      promptQuestion: {
        en: "Which exercises did you do, and what weight or reps did you reach? What will you change next time?",
        vi: "Bạn đã tập bài nào và đạt ngưỡng tạ/rep bao nhiêu? Hôm sau cần chỉnh gì?",
      },
    },
    {
      code: "str-hi",
      minBand: 3,
      title: { en: "45m progressive overload session", vi: "45 phút tập tăng tải dần (Progressive Overload)" },
      subtitle: {
        en: "Write down one personal record or the total volume",
        vi: "Ghi rõ 1 kỷ lục cá nhân hoặc tổng khối lượng buổi tập",
      },
      tier: "milestone",
      proofType: "health_sync",
      durationMinutes: 45,
      promptQuestion: {
        en: "What was your clearest progress today, and how will you recover tonight?",
        vi: "Điểm tiến bộ rõ nhất hôm nay là gì và kế hoạch hồi phục tối nay ra sao?",
      },
    },
  ],
  END: [
    {
      code: "end-walk",
      title: { en: "20m brisk walk / 6,000 steps", vi: "Đi bộ nhanh 20 phút / 6.000 bước" },
      subtitle: { en: "Outdoors if you can, eyes off the screen", vi: "Ưu tiên ngoài trời, không nhìn màn hình" },
      tier: "standard",
      proofType: "health_sync",
      durationMinutes: 20,
      targetHash: "#reports",
    },
    {
      code: "end-cardio",
      minBand: 2,
      title: { en: "4–5 km run or 35m in Zone 2", vi: "Chạy bộ 4–5 km hoặc 35 phút Zone 2" },
      subtitle: { en: "Steady heart rate + 7.5h of sleep tonight", vi: "Nhịp tim ổn định + Ngủ đủ 7,5 giờ đêm nay" },
      tier: "deep",
      proofType: "health_sync",
      durationMinutes: 35,
    },
    {
      code: "end-recover",
      title: { en: "Sleep on time + 2 liters of water", vi: "Ngủ đúng giờ + 2 lít nước sạch" },
      subtitle: {
        en: "Lock your devices 30m before bed · Note your energy tomorrow morning",
        vi: "Khóa thiết bị trước giờ ngủ 30 phút · Ghi nhận năng lượng sáng mai",
      },
      tier: "micro",
      proofType: "self_check",
    },
  ],
  DEX: [
    {
      code: "dex-mob",
      title: { en: "12m neck, shoulder and hip stretch", vi: "12 phút giãn cơ cổ, vai, hông" },
      subtitle: {
        en: "Loosen up after long sitting · Work on your range of motion",
        vi: "Thả lỏng sau khi ngồi làm việc lâu · Tập trung biên độ khớp",
      },
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 12,
    },
    {
      code: "dex-agility",
      minBand: 2,
      title: { en: "25m of yoga, mobility or a dexterity skill", vi: "25 phút Yoga / Mobility hoặc kỹ năng khéo léo" },
      subtitle: { en: "Balance, reflexes or hand-eye coordination", vi: "Thăng bằng, phản xạ hoặc luyện phối hợp tay-mắt" },
      tier: "deep",
      proofType: "timer_output",
      durationMinutes: 25,
      promptQuestion: {
        en: "Which muscles or joints still felt stiff today, and which exercise loosened them best?",
        vi: "Vùng cơ/khớp nào hôm nay còn cứng và bài tập nào giúp mở tốt nhất?",
      },
    },
  ],
  INT: [
    {
      code: "int-focus",
      title: { en: "25m in Focus Garden: one clear goal", vi: "25 phút Focus Garden: 1 mục tiêu rõ" },
      subtitle: {
        en: "Notifications off · Write one line about the result afterwards",
        vi: "Tắt thông báo · Viết 1 dòng kết quả sau phiên",
      },
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 25,
      targetHash: "#focus",
    },
    {
      code: "int-deep",
      minBand: 2,
      title: { en: "50m of deep work + sum up 3 main ideas", vi: "50 phút làm việc sâu + tóm tắt 3 ý chính" },
      subtitle: {
        en: "Read for your field or solve a core problem in Focus Garden",
        vi: "Đọc sách chuyên môn hoặc giải bài toán cốt lõi trong Focus Garden",
      },
      tier: "deep",
      proofType: "quiz_rubric",
      durationMinutes: 50,
      targetHash: "#focus",
      promptQuestion: {
        en: "What is the most important insight you took away, and how will you use it next?",
        vi: "Tóm tắt insight quan trọng nhất bạn rút ra và việc áp dụng tiếp theo là gì?",
      },
    },
    {
      code: "int-synth",
      minBand: 3,
      title: { en: "90m of deep research & critical notes", vi: "90 phút nghiên cứu sâu & ghi chú phản biện" },
      subtitle: {
        en: "Settle on one clear model or technical decision",
        vi: "Chốt 1 mô hình / quyết định kỹ thuật rõ ràng",
      },
      tier: "milestone",
      proofType: "artifact",
      durationMinutes: 90,
      targetHash: "#focus",
      promptQuestion: {
        en: "What problem did you solve today, why this approach, and what is the next step?",
        vi: "Vấn đề bạn giải quyết hôm nay nằm ở đâu, vì sao chọn hướng này và bước kế tiếp?",
      },
    },
  ],
  WIS: [
    {
      code: "wis-vow",
      title: { en: "Keep one promise to yourself today", vi: "Giữ trọn 1 Lời hứa kỷ luật hôm nay" },
      subtitle: {
        en: "For example: no doomscrolling before 23:00, or keep your bedtime",
        vi: "Ví dụ: không lướt mạng vô thức trước 23:00 hoặc giữ lịch ngủ",
      },
      tier: "standard",
      proofType: "quiz_rubric",
      promptQuestion: {
        en: "When were you most distracted today, how did you get past it, and how will you keep it up tomorrow?",
        vi: "Thời điểm nào hôm nay dễ xao nhãng nhất, bạn vượt qua bằng cách nào và mai giữ tiếp ra sao?",
      },
    },
    {
      code: "wis-decide",
      minBand: 2,
      title: { en: "Decision log: write up one hard decision", vi: "Nhật ký quyết định: viết lại 1 quyết định khó" },
      subtitle: {
        en: "The situation, how you felt when you chose, and what it taught you about self-control",
        vi: "Ghi rõ bối cảnh, cảm xúc lúc chọn và bài học tự chủ",
      },
      tier: "deep",
      proofType: "quiz_rubric",
      promptQuestion: {
        en: "Which impulse did you hold back, or how did you handle the pressure, and what will you do better next time?",
        vi: "Bạn đã kìm lại phản ứng bốc đồng nào hoặc xử lý áp lực ra sao để lần sau tốt hơn?",
      },
    },
  ],
  PROF: [
    {
      code: "prof-drill",
      title: { en: "30m of deliberate practice", vi: "30 phút luyện tập có chủ đích" },
      subtitle: {
        en: "Pick a skill from your Skill Portfolio and fix its weakest point",
        vi: "Chọn 1 kỹ năng trong Hồ sơ kỹ năng và sửa điểm yếu nhất",
      },
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 30,
      targetHash: "#prof",
    },
    {
      code: "prof-ship",
      minBand: 2,
      title: { en: "60m: build and finish one piece of real work", vi: "60 phút làm và hoàn thành 1 phần sản phẩm thật" },
      subtitle: {
        en: "A complete commit, drawing, article or recording",
        vi: "Đóng gói commit, bản vẽ, bài viết hoặc bản thu hoàn chỉnh",
      },
      tier: "deep",
      proofType: "artifact",
      durationMinutes: 60,
      targetHash: "#prof",
      promptQuestion: {
        en: "What did you finish today, and what needs to be better in the next round?",
        vi: "Bạn đã xuất ra sản phẩm/chi tiết nào hôm nay và điểm cần nâng cấp ở vòng sau là gì?",
      },
    },
  ],
  CHA: [
    {
      code: "cha-reach",
      title: { en: "Message or check in with a real friend", vi: "Nhắn tin / Hỏi thăm 1 người bạn thật sự" },
      subtitle: {
        en: "Reach out sincerely, not just small talk",
        vi: "Chủ động kết nối chân thành, không xã giao hời hợt",
      },
      tier: "standard",
      proofType: "quiz_rubric",
      targetHash: "#friends",
      promptQuestion: {
        en: "Who did you connect with, what did you hear from them, and how will you stay in touch?",
        vi: "Bạn đã kết nối với ai, lắng nghe được điều gì và dự định hẹn/giữ liên lạc tiếp ra sao?",
      },
    },
    {
      code: "cha-coop",
      minBand: 2,
      title: {
        en: "Focus together with a friend or clear up a misunderstanding",
        vi: "Tập trung cùng bạn bè hoặc giải tỏa hiểu lầm",
      },
      subtitle: {
        en: "Keep friends company in the Hub or Focus Garden, or write the talk down in your diary",
        vi: "Đồng hành cùng bạn bè ở Hub hoặc Focus Garden, hoặc ghi lại tương tác vào sổ",
      },
      tier: "deep",
      proofType: "friend_witness",
      targetHash: "#hub",
    },
  ],
  SOUL: [
    {
      code: "soul-step",
      title: { en: "Take one small step towards a life goal", vi: "Tiến 1 bước nhỏ cho Mục tiêu Cuộc đời" },
      subtitle: {
        en: "Update your progress in SOUL, or write down what felt meaningful",
        vi: "Mở SOUL cập nhật tiến độ hoặc viết lại điều khiến bạn thấy có ý nghĩa",
      },
      tier: "standard",
      proofType: "quiz_rubric",
      targetHash: "#soul",
      promptQuestion: {
        en: "Which of your principles did today's small action serve, and what is the next step?",
        vi: "Hành động nhỏ hôm nay nối với nguyên tắc sống nào của bạn và bước kế tiếp là gì?",
      },
    },
    {
      code: "soul-mirror",
      minBand: 2,
      title: { en: "Look back at your values compass & bucket list", vi: "Soi chiếu la bàn sống & Bucket List" },
      subtitle: {
        en: "Revisit a dream you put aside and schedule its first action",
        vi: "Rà lại 1 ước mơ đang bỏ dở và đặt lịch cho hành động đầu tiên",
      },
      tier: "deep",
      proofType: "quiz_rubric",
      targetHash: "#soul",
      promptQuestion: {
        en: "If you could keep only one truly worthwhile thing this week, what would it be, and when will you start?",
        vi: "Nếu tuần này chỉ giữ lại 1 điều thật sự đáng sống, đó là gì và bạn sẽ bắt đầu khi nào?",
      },
    },
  ],
};

export const MYSTERY_CARD_CATALOG: readonly {
  statKey: StatKey; item: Item; title: LangText; subtitle: LangText; tier: QuestTier; promptQuestion?: LangText; targetHash?: string;
}[] = [
  {
    statKey: "CHA",
    item: "mysterySeeds",
    title: { en: "Surprise letter: thank someone", vi: "Lá thư bất ngờ: Gửi lời cảm ơn tới 1 người" },
    subtitle: {
      en: "Mystery Card (CD7) · Two sincere minutes are enough",
      vi: "Lá bài bí ẩn (CD7) · Chỉ cần 2 phút nhắn thật lòng",
    },
    tier: "standard",
    targetHash: "#friends",
    promptQuestion: {
      en: "Who did you thank, and what do you value in them? What would you like to share next time?",
      vi: "Bạn đã cảm ơn ai và điều gì khiến bạn trân trọng họ? Lần tới bạn muốn chia sẻ gì thêm?",
    },
  },
  {
    statKey: "END",
    item: "hubTickets",
    title: { en: "10-minute walk without headphones & deep breaths", vi: "Đi dạo 10 phút không tai nghe & hít thở sâu" },
    subtitle: {
      en: "Mystery Card (CD7) · Listen to the real sounds outside",
      vi: "Lá bài bí ẩn (CD7) · Nghe âm thanh thật ngoài phố",
    },
    tier: "micro",
  },
  {
    statKey: "WIS",
    item: "hubTickets",
    title: {
      en: "Stop everything for 60 seconds when you feel the urge to scroll",
      vi: "60 giây dừng mọi thứ khi thấy thôi thúc lướt điện thoại",
    },
    subtitle: {
      en: "Mystery Card (CD7) · Watch the feeling pass, then go back to your task",
      vi: "Lá bài bí ẩn (CD7) · Quan sát cảm giác trôi qua rồi quay lại việc chính",
    },
    tier: "standard",
    promptQuestion: {
      en: "How did it feel to stop, and what did it help you stick with?",
      vi: "Khoảnh khắc bạn dừng lại có cảm giác gì và nhờ vậy bạn giữ được việc nào?",
    },
  },
  {
    statKey: "SOUL",
    item: "mysterySeeds",
    title: {
      en: "Write down one small memory so today does not slip away",
      vi: "Ghi 1 kỷ niệm nhỏ khiến hôm nay không trôi tuột",
    },
    subtitle: {
      en: "Mystery Card (CD7) · A good moment of the day · Keep what life is made of",
      vi: "Lá bài bí ẩn (CD7) · Khoảnh khắc đẹp trong ngày · Lưu giữ chất liệu sống",
    },
    tier: "standard",
    targetHash: "#soul",
    promptQuestion: {
      en: "What moment is worth remembering today, why does it matter, and which habit do you want to keep?",
      vi: "Khoảnh khắc đáng nhớ hôm nay là gì, vì sao nó có ý nghĩa và bạn muốn giữ thói quen nào?",
    },
  },
];

/** Why a stat is high on today's list. */
const REASON = {
  focus: { en: "Your focus", vi: "Trọng tâm" },
  lowest: { en: "Lowest stat", vi: "Đáy Level" },
  rusty: { en: "Rusty", vi: "Đang gỉ" },
  rusting: { en: "Rusting soon", vi: "Sắp gỉ" },
  ceiling: { en: "At its ceiling", vi: "Chạm trần" },
  weekly: { en: "Weekly quota", vi: "Quota tuần" },
  focusTime: { en: "Focus quota", vi: "Quota tập trung" },
  connect: { en: "Connection", vi: "Kết nối" },
  balance: { en: "Balance", vi: "Cân bằng" },
} satisfies Record<string, LangText>;

export function fnvHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Ranks all 8 primary axes by bottleneck gap, decay warning/rust, quota deficit, and Tempo bias. */
export function rankStatPriorities(
  profile: Profile,
  tempo: TempoMode,
  quotas: MaintenancePlan["quotas"],
  focusAxes: readonly StatKey[] = [],
): StatPriority[] {
  const vals = STAT_KEYS.map((k) => profile.stats[k].value);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const minVal = Math.min(...vals);

  const physDeficit = quotas.physicalSessions.done < quotas.physicalSessions.target ? 1.5 : 0;
  const focusDeficit = quotas.focusMinutes.done < quotas.focusMinutes.target ? 1.5 : 0;
  const friendDeficit = quotas.friendTouchpoints.done < quotas.friendTouchpoints.target ? 1.5 : 0;

  return STAT_KEYS.map((statKey) => {
    const entry = profile.stats[statKey];
    let score = (mean - entry.value) * 2.4;
    const reasons: LangText[] = [];

    // Axes picked by the onboarding quiz. The weight lifts SOUL (no weekly quota) above unpicked axes at equal stats.
    if (focusAxes.includes(statKey)) {
      score += 1.6;
      reasons.push(REASON.focus);
    }
    if (entry.value <= minVal + 0.05) {
      score += 2.0;
      reasons.push(REASON.lowest);
    }
    if (entry.rustState === "rusty") {
      score += 3.2;
      reasons.push(REASON.rusty);
    } else if (entry.rustState === "warning") {
      score += 1.8;
      reasons.push(REASON.rusting);
    }
    if (entry.rankLocked) {
      score += 1.4;
      reasons.push(REASON.ceiling);
    }

    const isPhysical = statKey === "STR" || statKey === "DEX" || statKey === "END";
    if (isPhysical && physDeficit > 0) {
      score += physDeficit;
      if (reasons.length === 0) reasons.push(REASON.weekly);
    }
    if ((statKey === "INT" || statKey === "WIS" || statKey === "PROF") && focusDeficit > 0) {
      score += focusDeficit;
      if (reasons.length === 0) reasons.push(REASON.focusTime);
    }
    if (statKey === "CHA" && friendDeficit > 0) {
      score += friendDeficit;
      if (reasons.length === 0) reasons.push(REASON.connect);
    }

    if (tempo === "sprint") {
      if (statKey === "INT" || statKey === "PROF") {
        score += 1.2;
        if (reasons.length === 0) reasons.push(TEMPO_LABELS.sprint);
      } else if (statKey === "STR" || statKey === "DEX") {
        score -= 0.8;
      }
    } else if (tempo === "recovery") {
      if (statKey === "END" || statKey === "SOUL") {
        score += 1.6;
        if (reasons.length === 0) reasons.push(TEMPO_LABELS.recovery);
      } else if (statKey === "STR" || statKey === "PROF") {
        score -= 1.2;
      }
    }

    return {
      statKey,
      score: Number(score.toFixed(2)),
      reasonTag: reasons[0] ?? REASON.balance,
    };
  }).sort((a, b) => b.score - a.score);
}

const PSYCH_TAG_BY_AXIS: Record<StatKey, LangText> = {
  STR: { en: "Flow · Progressive Overload", vi: "Flow · Tăng tải dần" },
  END: { en: "Fogg B=MAP · Recovery Base", vi: "Fogg B=MAP · Nền tảng hồi phục" },
  DEX: { en: "Flow · Skill & Range", vi: "Flow · Khéo léo & Biên độ" },
  INT: { en: "Flow · Deep Work", vi: "Flow · Làm việc sâu" },
  WIS: { en: "ACT · Urge Surfing & Self-Control", vi: "ACT · Vượt cơn thôi thúc & Tự chủ" },
  PROF: { en: "Deliberate Practice", vi: "Luyện tập có chủ đích" },
  CHA: { en: "SDT · Relatedness", vi: "SDT · Gắn kết" },
  SOUL: { en: "ACT · Value Action", vi: "ACT · Hành động theo giá trị" },
};

/** Looks up a quest by the ID that generateDailyDeck gave it. `minutes`: only deep work, which fills the Focus quota. */
export function findQuest(id: string): {
  statKey: StatKey; title: LangText; tier: QuestTier; promptQuestion?: LangText; minutes?: number; item?: Item;
} | undefined {
  const [, mystery, stat, code] = /^\d{4}-\d\d-\d\d:(mystery:)?([A-Z]+):([a-z0-9-]+):\d+$/.exec(id) ?? [];
  const statKey = STAT_KEYS.find((key) => key === stat);
  if (!statKey) return undefined;
  if (mystery) return MYSTERY_CARD_CATALOG.find((card, index) => card.statKey === statKey && String(index) === code);
  const quest = QUEST_CATALOG[statKey].find((template) => template.code === code);
  return quest && { statKey, ...quest, minutes: statKey === "INT" || statKey === "PROF" ? quest.durationMinutes : undefined };
}

const joined = (first: LangText, rest: LangText): LangText => ({ en: `${first.en} · ${rest.en}`, vi: `${first.vi} · ${rest.vi}` });

/** Deterministically builds today's 8-axis Daily Quest Deck + 1 CD7 Mystery Card. */
export function generateDailyDeck(input: DailyDeckInput): DailyDeck {
  const { profile, dayKey, tempo, quotas, salt = 0 } = input;
  const priorities = rankStatPriorities(profile, tempo, quotas, input.focusAxes);

  const allQuests: DailyQuest[] = priorities.map((prio, rankIdx) => {
    const statValue = profile.stats[prio.statKey].value;
    const pool = QUEST_CATALOG[prio.statKey];
    const eligible = pool.filter((q) => (q.minBand ?? 1) <= statValue);
    const candidates = eligible.length > 0 ? eligible : pool;

    const pickIdx = (fnvHash(`${dayKey}|${prio.statKey}`) + salt + rankIdx) % candidates.length;
    const tpl = candidates[pickIdx];
    let subtitle = tpl.subtitle;

    if (prio.statKey === "PROF" && input.activeSkills && input.activeSkills.length > 0) {
      const [skill] = input.activeSkills;
      subtitle = joined({ en: `Suggested skill: ${skill}`, vi: `Kỹ năng gợi ý: ${skill}` }, tpl.subtitle);
    } else if (prio.statKey === "SOUL" && input.soulGoals && input.soulGoals.length > 0) {
      const [goal] = input.soulGoals;
      subtitle = joined({ en: `Goal: ${goal}`, vi: `Mục tiêu: ${goal}` }, tpl.subtitle);
    } else if (prio.statKey === "CHA" && input.coolingContacts) {
      const count = input.coolingContacts;
      subtitle = joined({
        en: `${count} ${count === 1 ? "contact" : "contacts"} cooling for 14+ days`,
        vi: `${count} liên hệ đang nguội từ 14 ngày trở lên`,
      }, tpl.subtitle);
    }

    const slot = rankIdx < 3 ? "must_do" : "axis";
    const xp = calculateActionXp({
      tier: tpl.tier,
      proofType: tpl.proofType,
      statValue,
    });

    return {
      id: `${dayKey}:${prio.statKey}:${tpl.code}:${salt}`,
      statKey: prio.statKey,
      slot,
      title: tpl.title,
      subtitle,
      tier: tpl.tier,
      proofType: tpl.proofType,
      durationMinutes: tpl.durationMinutes,
      reasonTag: prio.reasonTag,
      psychTag: tpl.tier === "micro" ? { en: "Fogg B=MAP · Tiny Habit", vi: "Fogg B=MAP · Thói quen nhỏ" } : PSYCH_TAG_BY_AXIS[prio.statKey],
      promptQuestion: tpl.promptQuestion,
      targetHash: tpl.targetHash,
      expectedXp: xp.rawXp,
      micro: xp.micro,
    };
  });

  const mustDo = allQuests.filter((q) => q.slot === "must_do");
  // One card a day: "New suggestions" does not change it.
  const mysteryIdx = fnvHash(`${dayKey}|mystery`) % MYSTERY_CARD_CATALOG.length;
  const mTpl = MYSTERY_CARD_CATALOG[mysteryIdx];
  const mysteryXp = calculateActionXp({
    tier: mTpl.tier,
    proofType: mTpl.promptQuestion ? "quiz_rubric" : "self_check",
    statValue: profile.stats[mTpl.statKey].value,
  });

  const mysteryCard: DailyQuest = {
    id: `${dayKey}:mystery:${mTpl.statKey}:${mysteryIdx}:0`,
    statKey: mTpl.statKey,
    slot: "mystery",
    title: mTpl.title,
    subtitle: mTpl.subtitle,
    tier: mTpl.tier,
    proofType: mTpl.promptQuestion ? "quiz_rubric" : "self_check",
    reasonTag: { en: "Mystery CD7", vi: "Bí ẩn CD7" },
    psychTag: { en: "Octalysis CD7 · Curiosity", vi: "Octalysis CD7 · Tò mò" },
    promptQuestion: mTpl.promptQuestion,
    targetHash: mTpl.targetHash,
    expectedXp: mysteryXp.rawXp,
    micro: mysteryXp.micro,
    item: mTpl.item,
  };

  return {
    dayKey,
    priorities,
    mustDo,
    allQuests,
    mysteryCard,
  };
}
