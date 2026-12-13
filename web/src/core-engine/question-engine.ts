import { STAT_KEYS, type StatKey } from "./index";
import {
  evaluateQuizAttempt,
  evaluateRubricAnswer,
  type AssessmentAnswer,
  type QuizQuestionSpec,
  type RubricResult,
} from "./scoring";

export interface AssessmentOption {
  label: string;
  score: number;
}

export interface AssessmentQuestion extends QuizQuestionSpec {
  statKey: StatKey;
  prompt: string;
  options?: readonly AssessmentOption[];
  hint?: string;
}

export interface RankUpTrial {
  id: string;
  statKey: StatKey;
  targetCeiling: number;
  title: string;
  passingPct: number;
  source: "offline" | "ai";
  questions: AssessmentQuestion[];
}

export interface CalibrationQuiz {
  id: string;
  title: string;
  questions: AssessmentQuestion[];
}

export interface CalibrationResult {
  perAxisPct: Record<StatKey, number>;
  recommendedFocusAxes: StatKey[];
  overallPct: number;
}

export interface AiAssistConfig {
  enabled: boolean;
  endpoint: string;
  model: string;
}

export interface QuestionAIProvider {
  generateQuestions?: (statKey: StatKey, targetCeiling: number) => Promise<AssessmentQuestion[] | null>;
  evaluateRubric?: (prompt: string, text: string) => Promise<RubricResult | null>;
}

const AI_CONFIG_KEY = "lifeos-ai-assist";

const QUESTION_BANK: Record<StatKey, { mcq: Omit<AssessmentQuestion, "id" | "statKey" | "kind" | "optionScores">[]; rubric: Omit<AssessmentQuestion, "id" | "statKey" | "kind">[] }> = {
  STR: {
    mcq: [
      {
        prompt: "Khi tăng khối lượng tạ/rep để bứt phá ngưỡng mới (Progressive Overload), cách nào an toàn và bền vững nhất?",
        options: [
          { label: "Giữ chuẩn form, tăng dần 2.5–10% hoặc +1–2 rep mỗi tuần và theo dõi hồi phục", score: 1 },
          { label: "Đẩy tối đa 1RM mỗi ngày bất chấp mỏi cơ", score: 0 },
          { label: "Tập lại đúng mức nhẹ cũ suốt nhiều tháng", score: 0.5 },
        ],
      },
      {
        prompt: "Nếu hôm nay cơ vẫn đau nhức mạnh sau buổi tập nặng hôm qua, bạn xử lý buổi tập thế nào?",
        options: [
          { label: "Chuyển sang nhóm cơ khác / giảm tải kỹ thuật và giữ lịch vận động nhẹ", score: 1 },
          { label: "Bỏ luôn tập luyện cả tuần tiếp theo", score: 0 },
          { label: "Tập y nguyên cường độ tối đa vào đúng nhóm cơ đang đau", score: 0.5 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Mô tả ngắn thành tích / buổi tập kháng lực thực tế gần nhất (bài tập, mức tạ/rep, cảm giác kỹ thuật) và kế hoạch tuần tới?",
        hint: "Nêu rõ số liệu thực tế + cảm nhận kỹ thuật + mục tiêu buổi sau.",
      },
    ],
  },
  END: {
    mcq: [
      {
        prompt: "Yếu tố nền tảng giúp sức bền (Cardio) và phục hồi (END) tăng ổn định nhất là gì?",
        options: [
          { label: "Giữ nhịp chạy/đi bộ vùng Zone 2 đều đặn kết hợp ngủ đủ và bù nước", score: 1 },
          { label: "Chạy nước rút kiệt sức một lần rồi nghỉ nhiều ngày", score: 0.5 },
          { label: "Thức khuya làm việc rồi uống nhiều caffeine bù lại", score: 0 },
        ],
      },
      {
        prompt: "Dấu hiệu cho thấy cơ thể cần ưu tiên hồi phục hơn là ép cự ly?",
        options: [
          { label: "Nhịp tim nghỉ tăng cao bất thường, ngủ chập chờn và chân nặng kéo dài", score: 1 },
          { label: "Hơi đổ mồ hôi sau 10 phút khởi động", score: 0.5 },
          { label: "Không có dấu hiệu nào, cứ mệt là phải ép chạy gấp đôi", score: 0 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Tóm tắt chuỗi vận động / giấc ngủ tuần qua của bạn (số bước, km hoặc giờ ngủ) và điều cần giữ vào ngày mai?",
        hint: "Ghi rõ con số thực tế bạn đo được + điều ảnh hưởng giấc ngủ/sức bền.",
      },
    ],
  },
  DEX: {
    mcq: [
      {
        prompt: "Để cải thiện độ linh hoạt khớp (DEX) mà không gây chấn thương dây chằng, bạn nên làm gì?",
        options: [
          { label: "Làm nóng khớp trước, đi chậm qua hết biên độ và thở đều khi giữ tư thế", score: 1 },
          { label: "Ép giãn bật mạnh hết cỡ ngay khi người còn lạnh", score: 0 },
          { label: "Chỉ ngồi một tư thế cả ngày vì không thấy đau ngay", score: 0 },
        ],
      },
      {
        prompt: "Trong rèn luyện phản xạ và phối hợp vận động tinh (Agility/Fine motor), yếu tố nào quyết định chất lượng?",
        options: [
          { label: "Lặp lại động tác chính xác ở tốc độ kiểm soát trước khi tăng tốc", score: 1 },
          { label: "Làm thật nhanh ngay từ đầu dù sai động tác liên tục", score: 0.5 },
          { label: "Tập một tháng một lần thật dài cho bõ", score: 0 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Bạn vừa thực hành bài giãn cơ / phản xạ / khéo léo nào, vùng khớp nào thay đổi rõ nhất và bước duy trì tiếp theo là gì?",
        hint: "Nêu tên bài tập + cảm nhận độ mở khớp + lịch tập lần sau.",
      },
    ],
  },
  INT: {
    mcq: [
      {
        prompt: "Cách hiệu quả nhất để biến một phiên đọc/học 50 phút thành năng lực thật sự là gì?",
        options: [
          { label: "Đọc chủ động, tự tóm tắt lại bằng ngôn ngữ của mình và thử áp dụng ngay", score: 1 },
          { label: "Đọc lướt thật nhiều trang nhưng không ghi lại ý chính", score: 0.5 },
          { label: "Mở song song 4 tab mạng xã hội trong lúc nghe giảng", score: 0 },
        ],
      },
      {
        prompt: "Khi gặp một vấn đề logic khó khiến bạn kẹt 20 phút, phản xạ tối ưu là gì?",
        options: [
          { label: "Chia nhỏ giả thuyết, viết ra giấy điều đã biết/chưa biết và kiểm tra từng bước", score: 1 },
          { label: "Nhảy sang việc khác hoàn toàn và không ghi chú lại điểm kẹt", score: 0.5 },
          { label: "Đóng trang và bỏ hẳn mục tiêu", score: 0 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Viết 1-line Proof of Work: bạn đã hoàn thành đầu ra trí tuệ nào (bài học, bug giải quyết, trang sách) và áp dụng ra sao?",
        hint: "Nêu cụ thể đầu ra + insight bạn tự rút ra + ứng dụng tiếp theo.",
      },
    ],
  },
  WIS: {
    mcq: [
      {
        prompt: "Khi cảm thấy chán nản hoặc bị cám dỗ bỏ phiên Focus giữa chừng (Urge Surfing), điều gì giúp bạn giữ vững cam kết?",
        options: [
          { label: "Nhận diện cơn thôi thúc, giữ yên 60 giây quan sát hơi thở rồi quay lại bước nhỏ nhất", score: 1 },
          { label: "Tự nhủ mở lướt nhanh 1 phút rồi thôi", score: 0 },
          { label: "Tự trách mình thậm tệ rồi đóng luôn app", score: 0.5 },
        ],
      },
      {
        prompt: "Ý nghĩa đúng của kỷ luật bền vững (WIS) khi lỡ mất một ngày quá bận là gì?",
        options: [
          { label: "Nhận diện nguyên nhân thực tế, điều chỉnh phạm vi và quay lại đúng nhịp ngay hôm sau", score: 1 },
          { label: "Chờ sang đầu tháng sau mới làm lại từ đầu", score: 0 },
          { label: "Nhồi bù gấp 3 lần khối lượng hôm sau đến kiệt sức", score: 0.5 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Kể lại 1 tình huống bạn giữ được tự chủ (hoặc lỡ phá vow) gần đây: nguyên nhân là gì và bạn sẽ xử lý ra sao lần tới?",
        hint: "Trung thực về bối cảnh + điều nhận ra + quy tắc rõ cho lần sau.",
      },
    ],
  },
  PROF: {
    mcq: [
      {
        prompt: "Khác biệt cốt lõi giữa 'làm cho quen tay' và 'luyện tập có chủ đích' (Deliberate Practice) là gì?",
        options: [
          { label: "Tập trung vào đúng điểm yếu khó nhất, có phản hồi rõ ràng và đầu ra cụ thể", score: 1 },
          { label: "Lặp lại mãi phần mình vốn đã làm giỏi cho thoải mái", score: 0.5 },
          { label: "Chỉ xem video hướng dẫn mà không tự tay làm sản phẩm", score: 0 },
        ],
      },
      {
        prompt: "Làm sao để tránh 'ảo giác thành thạo' khi học một kỹ năng chuyên môn mới?",
        options: [
          { label: "Đóng gói thành Artifact thật (code chạy được, bản thiết kế, bài viết hoàn chỉnh)", score: 1 },
          { label: "Lưu thật nhiều bài viết vào bookmark để đọc sau", score: 0 },
          { label: "Học nhảy cóc qua 5 kỹ năng cùng lúc trong một tuần", score: 0.5 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Bạn đang phát triển kỹ năng nào trong Portfolio? Hãy mô tả sản phẩm/chi tiết bạn vừa làm và phần cần cải thiện tiếp theo?",
        hint: "Nêu tên kỹ năng + đầu ra cụ thể + điểm cần tinh chỉnh.",
      },
    ],
  },
  CHA: {
    mcq: [
      {
        prompt: "Khi một mối quan hệ tốt đang 'nguội dần' sau vài tuần bận rộn, cách kết nối nào tạo thiện cảm tự nhiên nhất?",
        options: [
          { label: "Gửi một tin nhắn ngắn nhắc lại điểm chung hoặc hỏi thăm thật lòng không áp lực", score: 1 },
          { label: "Im lặng luôn vì ngại lâu ngày không nói chuyện", score: 0 },
          { label: "Chỉ nhắn khi mình cần nhờ vả gấp", score: 0.5 },
        ],
      },
      {
        prompt: "Khi xảy ra hiểu lầm hoặc xích mích (Friction) với người quan trọng, nguyên tắc ưu tiên là gì?",
        options: [
          { label: "Lắng nghe góc nhìn đối phương bình tĩnh, nói rõ cảm nhận của mình thay vì công kích", score: 1 },
          { label: "Chiến tranh lạnh chờ bên kia tự đoán lý do", score: 0 },
          { label: "Phản bác ngay lập tức bằng mọi chứng cứ để thắng tranh luận", score: 0.5 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Chia sẻ ngắn gọn 1 kết nối ý nghĩa gần đây (người thân/bạn bè/đồng đội): bạn học được gì và muốn giữ nhịp thế nào tuần này?",
        hint: "Có thể viết khái quát giữ riêng tư tên riêng nếu muốn + điều học được + bước tiếp theo.",
      },
    ],
  },
  SOUL: {
    mcq: [
      {
        prompt: "Mục đích của Way of Life và Bucket List (SOUL) trong cuộc sống hằng ngày là gì?",
        options: [
          { label: "Giữ la bàn giá trị rõ ràng để mọi quyết định nhỏ hằng ngày đi đúng người mình muốn trở thành", score: 1 },
          { label: "Viết thật hay để trưng bày rồi không bao giờ mở ra xem lại", score: 0 },
          { label: "Chạy theo mục tiêu của người khác để không bị tụt lại", score: 0.5 },
        ],
      },
      {
        prompt: "Khi thấy lịch trình bận rộn kéo mình lệch khỏi các giá trị cốt lõi, hành động đúng đắn là gì?",
        options: [
          { label: "Dừng 10 phút soi chiếu lại nguyên tắc sống, cắt bớt việc nhiễu và đi 1 bước nhỏ đúng hướng", score: 1 },
          { label: "Đợi đến khi giàu có/rảnh hoàn toàn mới nghĩ tới ý nghĩa sống", score: 0 },
          { label: "Xóa hết mục tiêu cũ và đổi hướng liên tục mỗi tuần", score: 0.5 },
        ],
      },
    ],
    rubric: [
      {
        prompt: "Nhìn lại Way of Life hoặc 1 ước mơ Bucket List của bạn: bước thực tế gần nhất bạn đã làm là gì và bước tiếp theo sẽ là khi nào?",
        hint: "Nối hành động thực tế với giá trị sống + thời điểm bước kế tiếp.",
      },
    ],
  },
};

function toAssessmentQuestion(statKey: StatKey, kind: "mcq" | "rubric", idx: number, prefix: string): AssessmentQuestion {
  const bank = QUESTION_BANK[statKey];
  if (kind === "mcq") {
    const raw = bank.mcq[idx % bank.mcq.length];
    return {
      id: `${prefix}:${statKey}:mcq:${idx}`,
      statKey,
      kind: "mcq",
      prompt: raw.prompt,
      options: raw.options,
      optionScores: raw.options?.map((o) => o.score),
    };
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
    title: `Rank-Up Trial · ${statKey} \u2192 ${targetCeiling.toFixed(1)}`,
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
    title: "Đánh giá nhanh 8 trục (Calibration Quiz)",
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

const DEFAULT_AI_CONFIG: AiAssistConfig = {
  enabled: false,
  endpoint: "",
  model: "",
};

export function readAiAssistConfig(): AiAssistConfig {
  try {
    if (typeof window === "undefined") return DEFAULT_AI_CONFIG;
    const raw = window.localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return DEFAULT_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AiAssistConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      endpoint: typeof parsed.endpoint === "string" ? parsed.endpoint : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
    };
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

/** Hybrid rubric evaluator: tries optional AI provider when enabled, falling back cleanly to local rubric. */
export async function evaluateHybridRubric(
  prompt: string,
  text: string,
  provider?: QuestionAIProvider,
  config: AiAssistConfig = readAiAssistConfig(),
): Promise<RubricResult> {
  if (config.enabled && provider?.evaluateRubric) {
    try {
      const res = await provider.evaluateRubric(prompt, text);
      if (res && Number.isFinite(res.score)) return res;
    } catch {
      // Fall back cleanly to offline deterministic rubric
    }
  }
  return evaluateRubricAnswer(text);
}
