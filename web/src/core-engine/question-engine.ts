import { STAT_KEYS, type StatKey } from "./index";
import { fnvHash } from "./quest-generator";
import {
  evaluateQuizAttempt,
  evaluateRubricAnswer,
  isRealAnswer,
  type AssessmentAnswer,
  type QuizQuestionSpec,
  type RubricResult,
} from "./scoring";
import type { LangText } from "./text";

export interface AssessmentOption {
  label: LangText;
  score: number;
}

export interface AssessmentQuestion extends QuizQuestionSpec {
  statKey: StatKey;
  prompt: LangText;
  options?: readonly AssessmentOption[];
  hint?: LangText;
}

export interface RankUpTrial {
  id: string;
  statKey: StatKey;
  targetCeiling: number;
  title: LangText;
  passingPct: number;
  source: "offline" | "ai";
  questions: AssessmentQuestion[];
}

export interface CalibrationQuiz {
  id: string;
  title: LangText;
  questions: AssessmentQuestion[];
}

export interface CalibrationResult {
  perAxisPct: Record<StatKey, number>;
  recommendedFocusAxes: StatKey[];
  overallPct: number;
}

/** Whether the player lets AI help on this device. Which model that is, the server decides. */
export interface AiAssistConfig {
  enabled: boolean;
}

export interface QuestionAIProvider {
  generateQuestions?: (statKey: StatKey, targetCeiling: number) => Promise<AssessmentQuestion[] | null>;
  evaluateRubric?: (question: AssessmentQuestion, text: string) => Promise<RubricResult | null>;
}

/** Written answers about people and about values never leave the device, like the Vault, which holds the same. */
export const aiMayRead = (statKey: StatKey) => statKey !== "CHA" && statKey !== "SOUL";

const AI_CONFIG_KEY = "lifeos-ai-assist";

const QUESTION_BANK: Record<StatKey, { mcq: Omit<AssessmentQuestion, "id" | "statKey" | "kind" | "optionScores">[]; rubric: Omit<AssessmentQuestion, "id" | "statKey" | "kind">[] }> = {
  STR: {
    mcq: [
      {
        prompt: {
          en: "You want to add weight or reps to pass a new limit (progressive overload). Which way is safest and lasts longest?",
          vi: "Khi tăng khối lượng tạ/rep để bứt phá ngưỡng mới (Progressive Overload), cách nào an toàn và bền vững nhất?",
        },
        options: [
          { score: 1, label: {
            en: "Keep good form, add 2.5–10% or 1–2 reps a week and watch your recovery",
            vi: "Giữ chuẩn form, tăng dần 2,5–10% hoặc +1–2 rep mỗi tuần và theo dõi hồi phục",
          } },
          { score: 0, label: {
            en: "Lift your one-rep max every day, however tired your muscles are",
            vi: "Đẩy tối đa 1RM mỗi ngày bất chấp mỏi cơ",
          } },
          { score: 0.5, label: {
            en: "Repeat the same light load for months",
            vi: "Tập lại đúng mức nhẹ cũ suốt nhiều tháng",
          } },
        ],
      },
      {
        prompt: {
          en: "Your muscles are still very sore from yesterday's heavy session. What do you do with today's workout?",
          vi: "Nếu hôm nay cơ vẫn đau nhức mạnh sau buổi tập nặng hôm qua, bạn xử lý buổi tập thế nào?",
        },
        options: [
          { score: 1, label: {
            en: "Train another muscle group or lower the load, and keep some light movement",
            vi: "Chuyển sang nhóm cơ khác / giảm tải kỹ thuật và giữ lịch vận động nhẹ",
          } },
          { score: 0, label: { en: "Skip training for the whole next week", vi: "Bỏ luôn tập luyện cả tuần tiếp theo" } },
          { score: 0.5, label: {
            en: "Train the same sore muscles at full intensity again",
            vi: "Tập y nguyên cường độ tối đa vào đúng nhóm cơ đang đau",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Briefly describe your last real strength session (exercises, weight or reps, how the technique felt) and your plan for next week.",
          vi: "Mô tả ngắn thành tích / buổi tập kháng lực thực tế gần nhất (bài tập, mức tạ/rep, cảm giác kỹ thuật) và kế hoạch tuần tới?",
        },
        hint: {
          en: "Give real numbers + how the technique felt + the goal for next time.",
          vi: "Nêu rõ số liệu thực tế + cảm nhận kỹ thuật + mục tiêu buổi sau.",
        },
      },
    ],
  },
  END: {
    mcq: [
      {
        prompt: {
          en: "What makes endurance (cardio) and recovery (END) grow most steadily?",
          vi: "Yếu tố nền tảng giúp sức bền (Cardio) và phục hồi (END) tăng ổn định nhất là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Regular Zone 2 runs or walks, with enough sleep and water",
            vi: "Giữ nhịp chạy/đi bộ vùng Zone 2 đều đặn kết hợp ngủ đủ và bù nước",
          } },
          { score: 0.5, label: {
            en: "One all-out sprint session, then many days of rest",
            vi: "Chạy nước rút kiệt sức một lần rồi nghỉ nhiều ngày",
          } },
          { score: 0, label: {
            en: "Working late and making up for it with a lot of caffeine",
            vi: "Thức khuya làm việc rồi uống nhiều caffeine bù lại",
          } },
        ],
      },
      {
        prompt: {
          en: "Which sign tells you that your body needs recovery more than distance?",
          vi: "Dấu hiệu cho thấy cơ thể cần ưu tiên hồi phục hơn là ép cự ly?",
        },
        options: [
          { score: 1, label: {
            en: "An unusually high resting heart rate, broken sleep and legs that stay heavy",
            vi: "Nhịp tim nghỉ tăng cao bất thường, ngủ chập chờn và chân nặng kéo dài",
          } },
          { score: 0.5, label: {
            en: "A little sweat after a 10-minute warm-up",
            vi: "Hơi đổ mồ hôi sau 10 phút khởi động",
          } },
          { score: 0, label: {
            en: "None: when you are tired, you should run twice as far",
            vi: "Không có dấu hiệu nào, cứ mệt là phải ép chạy gấp đôi",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Sum up your movement and sleep over the past week (steps, km or hours of sleep). What will you keep up tomorrow?",
          vi: "Tóm tắt chuỗi vận động / giấc ngủ tuần qua của bạn (số bước, km hoặc giờ ngủ) và điều cần giữ vào ngày mai?",
        },
        hint: {
          en: "Give the numbers you measured + what affected your sleep or endurance.",
          vi: "Ghi rõ con số thực tế bạn đo được + điều ảnh hưởng giấc ngủ/sức bền.",
        },
      },
    ],
  },
  DEX: {
    mcq: [
      {
        prompt: {
          en: "How do you make your joints more mobile (DEX) without hurting your ligaments?",
          vi: "Để cải thiện độ linh hoạt khớp (DEX) mà không gây chấn thương dây chằng, bạn nên làm gì?",
        },
        options: [
          { score: 1, label: {
            en: "Warm up first, move slowly through the full range and breathe evenly while you hold",
            vi: "Làm nóng khớp trước, đi chậm qua hết biên độ và thở đều khi giữ tư thế",
          } },
          { score: 0, label: {
            en: "Bounce into the deepest stretch while still cold",
            vi: "Ép giãn bật mạnh hết cỡ ngay khi người còn lạnh",
          } },
          { score: 0, label: {
            en: "Sit in one position all day, because it does not hurt right away",
            vi: "Chỉ ngồi một tư thế cả ngày vì không thấy đau ngay",
          } },
        ],
      },
      {
        prompt: {
          en: "When you train reflexes and fine motor skills, what decides the quality?",
          vi: "Trong rèn luyện phản xạ và phối hợp vận động tinh, yếu tố nào quyết định chất lượng?",
        },
        options: [
          { score: 1, label: {
            en: "Repeating the exact movement at a speed you control before going faster",
            vi: "Lặp lại động tác chính xác ở tốc độ kiểm soát trước khi tăng tốc",
          } },
          { score: 0.5, label: {
            en: "Going fast from the start, even with constant mistakes",
            vi: "Làm thật nhanh ngay từ đầu dù sai động tác liên tục",
          } },
          { score: 0, label: { en: "One very long session a month", vi: "Tập một tháng một lần thật dài cho bõ" } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Which stretching, reflex or dexterity exercise did you just do, which joint changed most, and what is your next step to keep it up?",
          vi: "Bạn vừa thực hành bài giãn cơ / phản xạ / khéo léo nào, vùng khớp nào thay đổi rõ nhất và bước duy trì tiếp theo là gì?",
        },
        hint: {
          en: "Name the exercise + how open the joint felt + when you train next.",
          vi: "Nêu tên bài tập + cảm nhận độ mở khớp + lịch tập lần sau.",
        },
      },
    ],
  },
  INT: {
    mcq: [
      {
        prompt: {
          en: "What is the most effective way to turn a 50-minute reading or study session into real ability?",
          vi: "Cách hiệu quả nhất để biến một phiên đọc/học 50 phút thành năng lực thật sự là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Read actively, sum it up in your own words and try it out right away",
            vi: "Đọc chủ động, tự tóm tắt lại bằng ngôn ngữ của mình và thử áp dụng ngay",
          } },
          { score: 0.5, label: {
            en: "Skim many pages without noting the main ideas",
            vi: "Đọc lướt thật nhiều trang nhưng không ghi lại ý chính",
          } },
          { score: 0, label: {
            en: "Keep 4 social media tabs open during the lesson",
            vi: "Mở song song 4 tab mạng xã hội trong lúc nghe giảng",
          } },
        ],
      },
      {
        prompt: {
          en: "A hard logic problem has kept you stuck for 20 minutes. What is the best move?",
          vi: "Khi gặp một vấn đề logic khó khiến bạn kẹt 20 phút, phản xạ tối ưu là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Split it into small guesses, write down what you know and do not know, and test step by step",
            vi: "Chia nhỏ giả thuyết, viết ra giấy điều đã biết/chưa biết và kiểm tra từng bước",
          } },
          { score: 0.5, label: {
            en: "Jump to something else without noting where you got stuck",
            vi: "Nhảy sang việc khác hoàn toàn và không ghi chú lại điểm kẹt",
          } },
          { score: 0, label: { en: "Close the page and give up the goal", vi: "Đóng trang và bỏ hẳn mục tiêu" } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Write one line of proof: what did you get done with your mind (a lesson, a fixed bug, pages read), and how did you use it?",
          vi: "Viết 1 dòng bằng chứng: bạn đã hoàn thành đầu ra trí tuệ nào (bài học, bug giải quyết, trang sách) và áp dụng ra sao?",
        },
        hint: {
          en: "Name the exact result + the insight you took from it + how you will use it next.",
          vi: "Nêu cụ thể đầu ra + insight bạn tự rút ra + ứng dụng tiếp theo.",
        },
      },
    ],
  },
  WIS: {
    mcq: [
      {
        prompt: {
          en: "You feel bored, or tempted to quit a focus session halfway. What helps you keep your commitment (urge surfing)?",
          vi: "Khi cảm thấy chán nản hoặc bị cám dỗ bỏ phiên tập trung giữa chừng, điều gì giúp bạn giữ vững cam kết?",
        },
        options: [
          { score: 1, label: {
            en: "Notice the urge, stay still for 60 seconds, watch your breath, then return to the smallest step",
            vi: "Nhận diện cơn thôi thúc, giữ yên 60 giây quan sát hơi thở rồi quay lại bước nhỏ nhất",
          } },
          { score: 0, label: {
            en: "Tell yourself you will scroll for just one minute",
            vi: "Tự nhủ mở lướt nhanh 1 phút rồi thôi",
          } },
          { score: 0.5, label: {
            en: "Blame yourself harshly and close the app",
            vi: "Tự trách mình thậm tệ rồi đóng luôn app",
          } },
        ],
      },
      {
        prompt: {
          en: "You lost a day because you were too busy. What does lasting discipline (WIS) really mean then?",
          vi: "Ý nghĩa đúng của kỷ luật bền vững (WIS) khi lỡ mất một ngày quá bận là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Find the real cause, adjust the scope and return to your rhythm the next day",
            vi: "Nhận diện nguyên nhân thực tế, điều chỉnh phạm vi và quay lại đúng nhịp ngay hôm sau",
          } },
          { score: 0, label: {
            en: "Wait until next month to start over",
            vi: "Chờ sang đầu tháng sau mới làm lại từ đầu",
          } },
          { score: 0.5, label: {
            en: "Cram three times the work into the next day until you are exhausted",
            vi: "Nhồi bù gấp 3 lần khối lượng hôm sau đến kiệt sức",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Describe a recent moment when you kept your self-control (or broke a promise to yourself). What caused it, and what will you do next time?",
          vi: "Kể lại 1 tình huống bạn giữ được tự chủ (hoặc lỡ phá lời hứa) gần đây: nguyên nhân là gì và bạn sẽ xử lý ra sao lần tới?",
        },
        hint: {
          en: "Be honest about the situation + what you noticed + a clear rule for next time.",
          vi: "Trung thực về bối cảnh + điều nhận ra + quy tắc rõ cho lần sau.",
        },
      },
    ],
  },
  PROF: {
    mcq: [
      {
        prompt: {
          en: "What is the key difference between 'getting used to it' and deliberate practice?",
          vi: "Khác biệt cốt lõi giữa 'làm cho quen tay' và 'luyện tập có chủ đích' là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Working on your hardest weak point, with clear feedback and a concrete result",
            vi: "Tập trung vào đúng điểm yếu khó nhất, có phản hồi rõ ràng và đầu ra cụ thể",
          } },
          { score: 0.5, label: {
            en: "Repeating what you already do well, because it feels good",
            vi: "Lặp lại mãi phần mình vốn đã làm giỏi cho thoải mái",
          } },
          { score: 0, label: {
            en: "Only watching tutorials without making anything yourself",
            vi: "Chỉ xem video hướng dẫn mà không tự tay làm sản phẩm",
          } },
        ],
      },
      {
        prompt: {
          en: "How do you avoid the 'illusion of mastery' when you learn a new professional skill?",
          vi: "Làm sao để tránh 'ảo giác thành thạo' khi học một kỹ năng chuyên môn mới?",
        },
        options: [
          { score: 1, label: {
            en: "Turn it into something real (working code, a design, a finished article)",
            vi: "Làm ra sản phẩm thật (code chạy được, bản thiết kế, bài viết hoàn chỉnh)",
          } },
          { score: 0, label: {
            en: "Bookmark many articles to read later",
            vi: "Lưu thật nhiều bài viết vào bookmark để đọc sau",
          } },
          { score: 0.5, label: {
            en: "Jump between 5 skills in one week",
            vi: "Học nhảy cóc qua 5 kỹ năng cùng lúc trong một tuần",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Which skill are you working on? Describe what you just made and what to improve next.",
          vi: "Bạn đang phát triển kỹ năng nào? Hãy mô tả sản phẩm/chi tiết bạn vừa làm và phần cần cải thiện tiếp theo.",
        },
        hint: {
          en: "Name the skill + the concrete result + what needs refining.",
          vi: "Nêu tên kỹ năng + đầu ra cụ thể + điểm cần tinh chỉnh.",
        },
      },
    ],
  },
  CHA: {
    mcq: [
      {
        prompt: {
          en: "A good relationship is cooling down after a few busy weeks. Which way to reconnect feels most natural?",
          vi: "Khi một mối quan hệ tốt đang 'nguội dần' sau vài tuần bận rộn, cách kết nối nào tạo thiện cảm tự nhiên nhất?",
        },
        options: [
          { score: 1, label: {
            en: "Send a short message about something you share, or a sincere check-in without pressure",
            vi: "Gửi một tin nhắn ngắn nhắc lại điểm chung hoặc hỏi thăm thật lòng không áp lực",
          } },
          { score: 0, label: {
            en: "Stay silent because it has been too long",
            vi: "Im lặng luôn vì ngại lâu ngày không nói chuyện",
          } },
          { score: 0.5, label: {
            en: "Write only when you urgently need a favor",
            vi: "Chỉ nhắn khi mình cần nhờ vả gấp",
          } },
        ],
      },
      {
        prompt: {
          en: "There is a misunderstanding or friction with someone who matters to you. What comes first?",
          vi: "Khi xảy ra hiểu lầm hoặc xích mích với người quan trọng, nguyên tắc ưu tiên là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Listen calmly to their side and say how you feel instead of attacking",
            vi: "Lắng nghe góc nhìn đối phương bình tĩnh, nói rõ cảm nhận của mình thay vì công kích",
          } },
          { score: 0, label: {
            en: "Go silent and wait for them to guess why",
            vi: "Chiến tranh lạnh chờ bên kia tự đoán lý do",
          } },
          { score: 0.5, label: {
            en: "Answer at once with every proof you have, to win the argument",
            vi: "Phản bác ngay lập tức bằng mọi chứng cứ để thắng tranh luận",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Tell briefly about one meaningful contact lately (family, friend or teammate). What did you learn, and how will you keep in touch this week?",
          vi: "Chia sẻ ngắn gọn 1 kết nối ý nghĩa gần đây (người thân/bạn bè/đồng đội): bạn học được gì và muốn giữ nhịp thế nào tuần này?",
        },
        hint: {
          en: "Say what you learned + the next step. You can leave out names.",
          vi: "Nêu điều học được + bước tiếp theo. Bạn có thể không ghi tên riêng.",
        },
      },
    ],
  },
  SOUL: {
    mcq: [
      {
        prompt: {
          en: "What are your principles and your bucket list (SOUL) for in daily life?",
          vi: "Mục đích của nguyên tắc sống và Bucket List (SOUL) trong cuộc sống hằng ngày là gì?",
        },
        options: [
          { score: 1, label: {
            en: "They keep my values clear, so small daily decisions lead to who I want to become",
            vi: "Giữ la bàn giá trị rõ ràng để mọi quyết định nhỏ hằng ngày đi đúng người mình muốn trở thành",
          } },
          { score: 0, label: {
            en: "To be written beautifully and never opened again",
            vi: "Viết thật hay để trưng bày rồi không bao giờ mở ra xem lại",
          } },
          { score: 0.5, label: {
            en: "To follow other people's goals and not fall behind",
            vi: "Chạy theo mục tiêu của người khác để không bị tụt lại",
          } },
        ],
      },
      {
        prompt: {
          en: "A busy schedule pulls you away from your core values. What is the right thing to do?",
          vi: "Khi thấy lịch trình bận rộn kéo mình lệch khỏi các giá trị cốt lõi, hành động đúng đắn là gì?",
        },
        options: [
          { score: 1, label: {
            en: "Stop for 10 minutes, look at your principles again, drop the noise and take one small step the right way",
            vi: "Dừng 10 phút soi chiếu lại nguyên tắc sống, cắt bớt việc nhiễu và đi 1 bước nhỏ đúng hướng",
          } },
          { score: 0, label: {
            en: "Wait until you are rich or completely free to think about meaning",
            vi: "Đợi đến khi giàu có/rảnh hoàn toàn mới nghĩ tới ý nghĩa sống",
          } },
          { score: 0.5, label: {
            en: "Delete all old goals and change direction every week",
            vi: "Xóa hết mục tiêu cũ và đổi hướng liên tục mỗi tuần",
          } },
        ],
      },
    ],
    rubric: [
      {
        prompt: {
          en: "Look back at your principles or one bucket list dream. What was the last real step you took, and when is the next one?",
          vi: "Nhìn lại nguyên tắc sống hoặc 1 ước mơ trong Bucket List của bạn: bước thực tế gần nhất bạn đã làm là gì và bước tiếp theo sẽ là khi nào?",
        },
        hint: {
          en: "Connect a real action to one of your values + say when the next step is.",
          vi: "Nối hành động thực tế với giá trị sống + thời điểm bước kế tiếp.",
        },
      },
    ],
  },
};

function toAssessmentQuestion(statKey: StatKey, kind: "mcq" | "rubric", idx: number, prefix: string): AssessmentQuestion {
  const bank = QUESTION_BANK[statKey];
  if (kind === "mcq") {
    const raw = bank.mcq[idx % bank.mcq.length];
    const id = `${prefix}:${statKey}:mcq:${idx}`;
    // The bank names the best answer first. On screen another one can stand first, but always the same one for one ID.
    const first = fnvHash(id) % (raw.options?.length || 1);
    const options = raw.options && [...raw.options.slice(first), ...raw.options.slice(0, first)];
    return { id, statKey, kind: "mcq", prompt: raw.prompt, options, optionScores: options?.map((o) => o.score) };
  }
  const raw = bank.rubric[idx % bank.rubric.length];
  return {
    id: `${prefix}:${statKey}:rubric:${idx}`,
    statKey,
    kind: "rubric",
    prompt: raw.prompt,
    hint: raw.hint,
  };
}

/** Generates a 3-question Breakthrough Trial (2 MCQ + 1 Rubric) for a given stat ceiling. */
export function generateRankUpTrial(statKey: StatKey, targetCeiling: number, seed = 0): RankUpTrial {
  const prefix = `trial-${statKey}-${targetCeiling}-${seed}`;
  const bank = QUESTION_BANK[statKey];
  const mcqOffset = Math.abs(seed + targetCeiling) % bank.mcq.length;
  const q1 = toAssessmentQuestion(statKey, "mcq", mcqOffset, prefix);
  const q2 = toAssessmentQuestion(statKey, "mcq", (mcqOffset + 1) % bank.mcq.length, `${prefix}-b`);
  const q3 = toAssessmentQuestion(statKey, "rubric", Math.abs(seed) % bank.rubric.length, prefix);

  return {
    id: prefix,
    statKey,
    targetCeiling,
    title: {
      en: `Rank-Up Trial · ${statKey} \u2192 ${targetCeiling.toFixed(1)}`,
      vi: `Bài thi Rank-Up · ${statKey} \u2192 ${targetCeiling.toFixed(1)}`,
    },
    passingPct: 75,
    source: "offline",
    questions: [q1, q2, q3],
  };
}

/** Generates an 8-axis Calibration Quiz (1 scenario question per stat) for onboarding or self-audit. */
export function generateCalibrationQuiz(seed = 0): CalibrationQuiz {
  const questions = STAT_KEYS.map((statKey, idx) =>
    toAssessmentQuestion(statKey, "mcq", (Math.abs(seed) + idx) % QUESTION_BANK[statKey].mcq.length, "calib"),
  );
  return {
    id: `calibration-${seed}`,
    title: { en: "Quick check of your 8 axes", vi: "Đánh giá nhanh 8 trục" },
    questions,
  };
}

/** Evaluates the 8-axis Calibration Quiz and highlights the 3 axes needing immediate priority. */
export function evaluateCalibrationQuiz(
  quiz: CalibrationQuiz,
  answers: readonly AssessmentAnswer[],
): CalibrationResult {
  const attempt = evaluateQuizAttempt(quiz.questions, answers);
  const perAxisPct = {} as Record<StatKey, number>;
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    const ev = attempt.perQuestion[i];
    perAxisPct[q.statKey] = ev?.score ?? 0;
  }
  const recommendedFocusAxes = [...STAT_KEYS]
    .sort((a, b) => perAxisPct[a] - perAxisPct[b])
    .slice(0, 3);

  return {
    perAxisPct,
    recommendedFocusAxes,
    overallPct: attempt.pct,
  };
}

const DEFAULT_AI_CONFIG: AiAssistConfig = { enabled: false };

export function readAiAssistConfig(): AiAssistConfig {
  try {
    if (typeof window === "undefined") return DEFAULT_AI_CONFIG;
    const raw = window.localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return DEFAULT_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AiAssistConfig>;
    return { enabled: parsed.enabled === true };
  } catch {
    return DEFAULT_AI_CONFIG;
  }
}

export function saveAiAssistConfig(cfg: AiAssistConfig): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage failures
  }
}

/** Hybrid generator: tries optional AI provider when enabled, falling back cleanly to offline bank. */
export async function resolveHybridTrial(
  statKey: StatKey,
  targetCeiling: number,
  seed = 0,
  provider?: QuestionAIProvider,
  config: AiAssistConfig = readAiAssistConfig(),
): Promise<RankUpTrial> {
  const fallback = generateRankUpTrial(statKey, targetCeiling, seed);
  if (!config.enabled || !provider?.generateQuestions) return fallback;

  try {
    const aiQuestions = await provider.generateQuestions(statKey, targetCeiling);
    if (aiQuestions && aiQuestions.length >= 2) {
      return {
        ...fallback,
        source: "ai",
        questions: aiQuestions.map((q) => ({
          ...q,
          optionScores: q.optionScores ?? q.options?.map((o) => o.score),
        })),
      };
    }
  } catch {
    // Graceful fallback to deterministic offline bank
  }
  return fallback;
}

/**
 * Hybrid rubric evaluator: tries optional AI provider when enabled, falling back cleanly to local rubric. An answer that
 * the local rubric refuses at once is not worth a call.
 */
export async function evaluateHybridRubric(
  question: AssessmentQuestion,
  text: string,
  provider?: QuestionAIProvider,
  config: AiAssistConfig = readAiAssistConfig(),
): Promise<RubricResult> {
  if (config.enabled && provider?.evaluateRubric && aiMayRead(question.statKey) && isRealAnswer(text)) {
    try {
      const res = await provider.evaluateRubric(question, text);
      if (res && Number.isFinite(res.score)) return res;
    } catch {
      // Fall back cleanly to offline deterministic rubric
    }
  }
  return evaluateRubricAnswer(text);
}
