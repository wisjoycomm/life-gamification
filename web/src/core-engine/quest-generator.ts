import { STAT_KEYS, type MaintenancePlan, type Profile, type StatKey } from "./index";
import { calculateActionXp, type ProofType, type QuestTier } from "./scoring";

export type TempoMode = MaintenancePlan["tempoMode"];

export interface DailyQuest {
  id: string;
  statKey: StatKey;
  slot: "must_do" | "axis" | "mystery";
  title: string;
  subtitle: string;
  tier: QuestTier;
  proofType: ProofType;
  durationMinutes?: number;
  reasonTag: string;
  psychTag: string;
  promptQuestion?: string;
  targetHash?: string;
  expectedXp: number;
  micro: boolean;
}

export interface StatPriority {
  statKey: StatKey;
  score: number;
  reasonTag: string;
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
  title: string;
  subtitle: string;
  tier: QuestTier;
  proofType: ProofType;
  durationMinutes?: number;
  promptQuestion?: string;
  targetHash?: string;
}

/** A new quest also needs a row in server/internal/engine/rewards.go and spec/intent-vectors.json. */
export const QUEST_CATALOG: Record<StatKey, readonly QuestTemplate[]> = {
  STR: [
    {
      code: "str-start",
      title: "15m Tập kháng lực nền tảng",
      subtitle: "Hít đất, squat hoặc plank sạch form · Giữ nhịp đều",
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 15,
    },
    {
      code: "str-pr",
      minBand: 2,
      title: "30m Workout sức mạnh + Log hiệp",
      subtitle: "Tăng tạ/rep có kiểm soát · Ghi lại cảm giác cơ & mức tạ cuối",
      tier: "deep",
      proofType: "health_sync",
      durationMinutes: 30,
      promptQuestion: "Bạn đã tập bài nào và đạt ngưỡng tạ/rep bao nhiêu? Hôm sau cần chỉnh gì?",
    },
    {
      code: "str-hi",
      minBand: 3,
      title: "45m Buổi tập Progressive Overload",
      subtitle: "Ghi rõ 1 PR hoặc tổng khối lượng buổi tập",
      tier: "milestone",
      proofType: "health_sync",
      durationMinutes: 45,
      promptQuestion: "Điểm tiến bộ rõ nhất hôm nay là gì và kế hoạch hồi phục tối nay ra sao?",
    },
  ],
  END: [
    {
      code: "end-walk",
      title: "Đi bộ nhanh 20m / 6,000 bước",
      subtitle: "Ưu tiên ngoài trời không nhìn màn hình",
      tier: "standard",
      proofType: "health_sync",
      durationMinutes: 20,
      targetHash: "#reports",
    },
    {
      code: "end-cardio",
      minBand: 2,
      title: "Chạy bộ 4–5km hoặc 35m Zone 2",
      subtitle: "Nhịp tim ổn định + Ngủ đủ 7.5h đêm nay",
      tier: "deep",
      proofType: "health_sync",
      durationMinutes: 35,
    },
    {
      code: "end-recover",
      title: "Ngủ đúng giờ + 2L nước sạch",
      subtitle: "Khóa thiết bị trước giờ ngủ 30p · Ghi nhận năng lượng sáng mai",
      tier: "micro",
      proofType: "self_check",
    },
  ],
  DEX: [
    {
      code: "dex-mob",
      title: "12m Giãn cơ cổ-vai-hông",
      subtitle: "Thả lỏng sau khi ngồi làm việc lâu · Tập trung biên độ khớp",
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 12,
    },
    {
      code: "dex-agility",
      minBand: 2,
      title: "25m Yoga / Mobility hoặc kỹ năng khéo léo",
      subtitle: "Thăng bằng, phản xạ hoặc luyện phối hợp tay-mắt",
      tier: "deep",
      proofType: "timer_output",
      durationMinutes: 25,
      promptQuestion: "Vùng cơ/khớp nào hôm nay còn cứng và bài tập nào giúp mở tốt nhất?",
    },
  ],
  INT: [
    {
      code: "int-focus",
      title: "25m Focus Garden: 1 mục tiêu rõ",
      subtitle: "Tắt thông báo · Hoàn thành 1-line output sau phiên",
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 25,
      targetHash: "#focus",
    },
    {
      code: "int-deep",
      minBand: 2,
      title: "50m Deep Work + Tóm tắt 3 ý chính",
      subtitle: "Đọc sách chuyên môn hoặc giải bài toán cốt lõi trong Focus Garden",
      tier: "deep",
      proofType: "quiz_rubric",
      durationMinutes: 50,
      targetHash: "#focus",
      promptQuestion: "Tóm tắt insight quan trọng nhất bạn rút ra và việc áp dụng tiếp theo là gì?",
    },
    {
      code: "int-synth",
      minBand: 3,
      title: "90m Nghiên cứu sâu & Ghi chú phản biện",
      subtitle: "Chốt 1 mô hình / quyết định kỹ thuật rõ ràng",
      tier: "milestone",
      proofType: "artifact",
      durationMinutes: 90,
      targetHash: "#focus",
      promptQuestion: "Vấn đề bạn giải quyết hôm nay nằm ở đâu, vì sao chọn hướng này và bước kế tiếp?",
    },
  ],
  WIS: [
    {
      code: "wis-vow",
      title: "Giữ trọn 1 Lời hứa kỷ luật hôm nay",
      subtitle: "Ví dụ: Không doomscroll trước 23:00 hoặc giữ lịch ngủ",
      tier: "standard",
      proofType: "quiz_rubric",
      promptQuestion: "Thời điểm nào hôm nay dễ xao nhãng nhất, bạn vượt qua bằng cách nào và mai giữ tiếp ra sao?",
    },
    {
      code: "wis-decide",
      minBand: 2,
      title: "Decision Log: Viết lại 1 quyết định khó",
      subtitle: "Ghi rõ bối cảnh, cảm xúc lúc chọn và bài học tự chủ",
      tier: "deep",
      proofType: "quiz_rubric",
      promptQuestion: "Bạn đã kìm lại phản ứng bốc đồng nào hoặc xử lý áp lực ra sao để lần sau tốt hơn?",
    },
  ],
  PROF: [
    {
      code: "prof-drill",
      title: "30m Luyện tập có chủ đích (Portfolio)",
      subtitle: "Chọn 1 kỹ năng trong Skill Portfolio và sửa lỗi yếu nhất",
      tier: "standard",
      proofType: "timer_output",
      durationMinutes: 30,
      targetHash: "#prof",
    },
    {
      code: "prof-ship",
      minBand: 2,
      title: "60m Xây dựng & Ship 1 phần Artifact",
      subtitle: "Đóng gói commit, bản vẽ, bài viết hoặc bản thu hoàn chỉnh",
      tier: "deep",
      proofType: "artifact",
      durationMinutes: 60,
      targetHash: "#prof",
      promptQuestion: "Bạn đã xuất ra sản phẩm/chi tiết nào hôm nay và điểm cần nâng cấp ở vòng sau là gì?",
    },
  ],
  CHA: [
    {
      code: "cha-reach",
      title: "Nhắn tin / Hỏi thăm 1 người bạn thật sự",
      subtitle: "Chủ động kết nối chân thành, không xã giao hời hợt",
      tier: "standard",
      proofType: "quiz_rubric",
      targetHash: "#friends",
      promptQuestion: "Bạn đã kết nối với ai, lắng nghe được điều gì và dự định hẹn/giữ liên lạc tiếp ra sao?",
    },
    {
      code: "cha-coop",
      minBand: 2,
      title: "Tham gia Co-op Focus hoặc giải tỏa hiểu lầm",
      subtitle: "Đồng hành cùng bạn bè ở Hub/Focus hoặc ghi lại tương tác vào sổ",
      tier: "deep",
      proofType: "friend_witness",
      targetHash: "#hub",
    },
  ],
  SOUL: [
    {
      code: "soul-step",
      title: "Tiến 1 bước nhỏ cho Mục tiêu Cuộc đời",
      subtitle: "Mở SOUL cập nhật tiến độ hoặc viết lại điều khiến bạn thấy có ý nghĩa",
      tier: "standard",
      proofType: "quiz_rubric",
      targetHash: "#soul",
      promptQuestion: "Hành động nhỏ hôm nay nối với nguyên tắc sống nào của bạn và bước kế tiếp là gì?",
    },
    {
      code: "soul-mirror",
      minBand: 2,
      title: "Soi chiếu la bàn sống & Bucket List",
      subtitle: "Rà lại 1 ước mơ đang bỏ dở và đặt lịch cho hành động đầu tiên",
      tier: "deep",
      proofType: "quiz_rubric",
      targetHash: "#soul",
      promptQuestion: "Nếu tuần này chỉ giữ lại 1 điều thật sự đáng sống, đó là gì và bạn sẽ bắt đầu khi nào?",
    },
  ],
};

export const MYSTERY_CARD_CATALOG: readonly { statKey: StatKey; title: string; subtitle: string; tier: QuestTier; promptQuestion?: string; targetHash?: string }[] = [
  {
    statKey: "CHA",
    title: "Lá thư bất ngờ: Gửi lời cảm ơn tới 1 người",
    subtitle: "Mystery Card (CD7) · Chỉ cần 2 phút nhắn thật lòng · Thưởng +XP & Mystery Seed",
    tier: "standard",
    targetHash: "#friends",
    promptQuestion: "Bạn đã cảm ơn ai và điều gì khiến bạn trân trọng họ? Lần tới bạn muốn chia sẻ gì thêm?",
  },
  {
    statKey: "END",
    title: "Đi dạo 10 phút không tai nghe & hít thở sâu",
    subtitle: "Mystery Card (CD7) · Nghe âm thanh thật ngoài phố · Thưởng +XP & hồi sức",
    tier: "micro",
  },
  {
    statKey: "WIS",
    title: "60 giây dừng mọi thứ khi thấy thôi thúc lướt điện thoại",
    subtitle: "Mystery Card (CD7) · Quan sát cảm giác trôi qua rồi quay lại việc chính",
    tier: "standard",
    promptQuestion: "Khoảnh khắc bạn dừng lại có cảm giác gì và nhờ vậy bạn giữ được việc nào?",
  },
  {
    statKey: "SOUL",
    title: "Ghi 1 kỷ niệm nhỏ khiến hôm nay không trôi tuột",
    subtitle: "Mystery Card (CD7) · Khoảnh khắc đẹp trong ngày · Lưu giữ chất liệu sống",
    tier: "standard",
    targetHash: "#soul",
    promptQuestion: "Khoảnh khắc đáng nhớ hôm nay là gì, vì sao nó có ý nghĩa và bạn muốn giữ thói quen nào?",
  },
];

function fnvHash(seed: string): number {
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
    const reasons: string[] = [];

    // Axes picked by the onboarding quiz. The weight lifts SOUL (no weekly quota) above unpicked axes at equal stats.
    if (focusAxes.includes(statKey)) {
      score += 1.6;
      reasons.push("Trọng tâm");
    }
    if (entry.value <= minVal + 0.05) {
      score += 2.0;
      reasons.push("Đáy Level");
    }
    if (entry.rustState === "rusty") {
      score += 3.2;
      reasons.push("Đang gỉ");
    } else if (entry.rustState === "warning") {
      score += 1.8;
      reasons.push("Sắp gỉ");
    }
    if (entry.rankLocked) {
      score += 1.4;
      reasons.push("Chạm trần");
    }

    const isPhysical = statKey === "STR" || statKey === "DEX" || statKey === "END";
    if (isPhysical && physDeficit > 0) {
      score += physDeficit;
      if (reasons.length === 0) reasons.push("Quota tuần");
    }
    if ((statKey === "INT" || statKey === "WIS" || statKey === "PROF") && focusDeficit > 0) {
      score += focusDeficit;
      if (reasons.length === 0) reasons.push("Quota Focus");
    }
    if (statKey === "CHA" && friendDeficit > 0) {
      score += friendDeficit;
      if (reasons.length === 0) reasons.push("Kết nối");
    }

    if (tempo === "sprint") {
      if (statKey === "INT" || statKey === "PROF") {
        score += 1.2;
        if (reasons.length === 0) reasons.push("Sprint");
      } else if (statKey === "STR" || statKey === "DEX") {
        score -= 0.8;
      }
    } else if (tempo === "recovery") {
      if (statKey === "END" || statKey === "SOUL") {
        score += 1.6;
        if (reasons.length === 0) reasons.push("Recovery");
      } else if (statKey === "STR" || statKey === "PROF") {
        score -= 1.2;
      }
    }

    return {
      statKey,
      score: Number(score.toFixed(2)),
      reasonTag: reasons[0] ?? "Cân bằng",
    };
  }).sort((a, b) => b.score - a.score);
}

const PSYCH_TAG_BY_AXIS: Record<StatKey, string> = {
  STR: "Flow · Progressive Overload",
  END: "Fogg B=MAP · Nền tảng hồi phục",
  DEX: "Flow · Khéo léo & Biên độ",
  INT: "Flow · Deep Work",
  WIS: "ACT · Urge Surfing & Tự chủ",
  PROF: "Deliberate Practice",
  CHA: "SDT · Relatedness",
  SOUL: "ACT · Value Action",
};

/** Looks up a quest by the ID that generateDailyDeck gave it. */
export function findQuest(id: string): { statKey: StatKey; title: string; tier: QuestTier; promptQuestion?: string } | undefined {
  const [, mystery, stat, code] = /^\d{4}-\d\d-\d\d:(mystery:)?([A-Z]+):([a-z0-9-]+):\d+$/.exec(id) ?? [];
  const statKey = STAT_KEYS.find((key) => key === stat);
  if (!statKey) return undefined;
  if (mystery) return MYSTERY_CARD_CATALOG.find((card, index) => card.statKey === statKey && String(index) === code);
  const quest = QUEST_CATALOG[statKey].find((template) => template.code === code);
  return quest && { statKey, ...quest };
}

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
      subtitle = `Kỹ năng gợi ý: ${input.activeSkills[0]} · ${tpl.subtitle}`;
    } else if (prio.statKey === "SOUL" && input.soulGoals && input.soulGoals.length > 0) {
      subtitle = `Mục tiêu: ${input.soulGoals[0]} · ${tpl.subtitle}`;
    } else if (prio.statKey === "CHA" && (input.coolingContacts ?? 0) > 0) {
      subtitle = `${input.coolingContacts} liên hệ đang nguội >= 14 ngày · ${tpl.subtitle}`;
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
      psychTag: tpl.tier === "micro" ? "Fogg B=MAP · Tiny Habit" : PSYCH_TAG_BY_AXIS[prio.statKey],
      promptQuestion: tpl.promptQuestion,
      targetHash: tpl.targetHash,
      expectedXp: xp.rawXp,
      micro: xp.micro,
    };
  });

  const mustDo = allQuests.filter((q) => q.slot === "must_do");
  const mysteryIdx = (fnvHash(`${dayKey}|mystery`) + salt) % MYSTERY_CARD_CATALOG.length;
  const mTpl = MYSTERY_CARD_CATALOG[mysteryIdx];
  const mysteryXp = calculateActionXp({
    tier: mTpl.tier,
    proofType: mTpl.promptQuestion ? "quiz_rubric" : "self_check",
    statValue: profile.stats[mTpl.statKey].value,
  });

  const mysteryCard: DailyQuest = {
    id: `${dayKey}:mystery:${mTpl.statKey}:${mysteryIdx}:${salt}`,
    statKey: mTpl.statKey,
    slot: "mystery",
    title: mTpl.title,
    subtitle: mTpl.subtitle,
    tier: mTpl.tier,
    proofType: mTpl.promptQuestion ? "quiz_rubric" : "self_check",
    reasonTag: "Mystery CD7",
    psychTag: "Octalysis CD7 · Curiosity",
    promptQuestion: mTpl.promptQuestion,
    targetHash: mTpl.targetHash,
    expectedXp: mysteryXp.rawXp,
    micro: mysteryXp.micro,
  };

  return {
    dayKey,
    priorities,
    mustDo,
    allQuests,
    mysteryCard,
  };
}
