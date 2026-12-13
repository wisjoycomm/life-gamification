import { calculateActionXp, evaluateRubricAnswer, type RubricResult } from "./scoring";

export interface ValueCard {
  id: string;
  label: string;
  domain: string;
  question: string;
  principleDraft: string;
}

/** 12 ACT / Schwartz basic human value cards to turn blank principles into concrete compass directions. */
export const VALUE_CARDS: readonly ValueCard[] = [
  {
    id: "autonomy",
    label: "Tự chủ",
    domain: "Self-Direction",
    question: "Điều gì giúp bạn cảm thấy mình tự lựa chọn cuộc đời thay vì bị cuốn theo áp lực bên ngoài?",
    principleDraft: "Mỗi ngày giữ tối thiểu 1 quyết định hoặc khối giờ tập trung do chính mình chủ động chọn.",
  },
  {
    id: "mastery",
    label: "Tinh thông",
    domain: "Achievement & Flow",
    question: "Bạn muốn trở nên giỏi thật sự ở nghề/kỹ năng nào đến mức sẵn sàng luyện tập qua giai đoạn khó?",
    principleDraft: "Luyện tập có chủ đích và đóng gói đầu ra thật thay vì chỉ đọc hoặc xem cho qua cảm giác.",
  },
  {
    id: "vitality",
    label: "Sức sống",
    domain: "Physical Foundation",
    question: "Khi cơ thể tràn năng lượng, bạn có thể làm tốt thêm điều gì cho người thân và công việc?",
    principleDraft: "Bảo vệ giấc ngủ, vận động đều và ăn sạch trước khi ép hiệu suất trí óc.",
  },
  {
    id: "benevolence",
    label: "Chân thành",
    domain: "Benevolence · SDT",
    question: "Với những người quan trọng nhất, bạn muốn được nhớ là người đối xử ra sao khi họ gặp khó khăn?",
    principleDraft: "Lắng nghe trọn vẹn trước khi phản bác và giữ liên lạc chân thành với người thân quen.",
  },
  {
    id: "integrity",
    label: "Chính trực",
    domain: "Wisdom & Honesty",
    question: "Khi không ai nhìn thấy hoặc khi muốn trốn việc khó, ranh giới nào bạn không muốn bước qua?",
    principleDraft: "Giữ lời hứa nhỏ với chính mình còn hơn đặt 10 mục tiêu lớn rồi âm thầm bỏ dở.",
  },
  {
    id: "creativity",
    label: "Sáng tạo",
    domain: "Openness",
    question: "Nếu không sợ bị đánh giá, bạn muốn tự tay tạo ra tác phẩm/sản phẩm nào mang dấu ấn riêng?",
    principleDraft: "Dành thời gian thử nghiệm ý tưởng mới và chấp nhận bản nháp đầu tiên luôn thô ráp.",
  },
  {
    id: "courage",
    label: "Can đảm",
    domain: "ACT Acceptance",
    question: "Việc quan trọng nào bạn đang né tránh chỉ vì cảm giác sợ hãi hoặc ngại không hoàn hảo?",
    principleDraft: "Hành động hướng về giá trị ngay cả khi vẫn còn cảm giác lo âu hay nghi ngờ bản thân.",
  },
  {
    id: "serenity",
    label: "Bình tĩnh",
    domain: "Composure · WIS",
    question: "Điều gì giúp bạn giữ tâm trí vững vàng khi kế hoạch bị xáo trộn đột ngột?",
    principleDraft: "Tạm dừng 60 giây quan sát cảm xúc trước khi phản ứng hay quyết định trong lúc căng thẳng.",
  },
  {
    id: "freedom",
    label: "Tự do",
    domain: "Independence",
    question: "Với bạn, tự do thật sự có nghĩa là thoát khỏi sự xao nhãng nào hoặc xây được nền tảng gì?",
    principleDraft: "Giảm lệ thuộc vào kích thích ngắn hạn và xây dựng tài sản/kỹ năng tạo lựa chọn dài hạn.",
  },
  {
    id: "family",
    label: "Gia đình",
    domain: "Relatedness",
    question: "Kỷ niệm nào bên gia đình khiến bạn mỉm cười nhất, và tuần này bạn muốn tạo thêm khoảnh khắc nào?",
    principleDraft: "Có mặt trọn vẹn bên gia đình khi rời bàn làm việc, không để màn hình xen vào.",
  },
  {
    id: "discovery",
    label: "Khám phá",
    domain: "Stimulation",
    question: "Trải nghiệm, vùng đất hay chân trời kiến thức nào khiến bạn thấy háo hức như thuở nhỏ?",
    principleDraft: "Giữ sự tò mò: mỗi tháng thử 1 trải nghiệm mới hoặc học sâu 1 chủ đề ngoài vùng quen thuộc.",
  },
  {
    id: "contribution",
    label: "Đóng góp",
    domain: "Universalism",
    question: "Năng lực của bạn có thể giúp giải quyết nỗi đau hoặc mang lại ích lợi gì cho cộng đồng xung quanh?",
    principleDraft: "Chia sẻ điều mình học được hoặc giúp đỡ người khác âm thầm không cần phô trương.",
  },
];

/** Converts 3..5 chosen value IDs into editable ACT principle statements. */
export function draftPrinciplesFromValues(valueIds: readonly string[]): string[] {
  const map = new Map(VALUE_CARDS.map((c) => [c.id, c]));
  const picked: string[] = [];
  for (const id of valueIds) {
    const card = map.get(id);
    if (card && !picked.includes(card.principleDraft)) {
      picked.push(card.principleDraft);
    }
    if (picked.length >= 5) break;
  }
  return picked;
}

export interface WoopGoalInput {
  title: string;
  outcome: string;
  obstacle: string;
  ifThenPlan: string;
}

/** Research-backed WOOP templates (Oettingen mental contrasting + Gollwitzer If-Then plans). */
export const WOOP_TEMPLATES: readonly WoopGoalInput[] = [
  {
    title: "Hoàn thành 1 dự án cá nhân trong 90 ngày",
    outcome: "Có sản phẩm thật hoạt động và cảm giác tự tin vào năng lực thực thi",
    obstacle: "Ngại bắt đầu vào buổi tối sau giờ làm khi đầu óc mệt",
    ifThenPlan: "Nếu vừa ăn tối xong mà thấy lười -> chỉ mở máy làm đúng 10 phút bước nhỏ nhất.",
  },
  {
    title: "Xây nền tảng thể lực & giấc ngủ ổn định",
    outcome: "Thức dậy tỉnh táo tự nhiên, lưng-vai khỏe và đủ sức bền cả ngày",
    obstacle: "Thức khuya lướt điện thoại làm sáng hôm sau uể oải bỏ tập",
    ifThenPlan: "Nếu đồng hồ báo 22:45 -> đặt điện thoại sạc ngoài bàn làm việc và chuẩn bị đồ tập sẵn.",
  },
  {
    title: "Làm chủ 1 kỹ năng ngoại ngữ / chuyên môn cốt lõi",
    outcome: "Đọc, giao tiếp hoặc xử lý công việc bằng kỹ năng mới trôi chảy",
    obstacle: "Học dồn 1 ngày rồi bỏ bẵng cả tuần vì quá tải",
    ifThenPlan: "Nếu lịch hôm đó kín việc -> vẫn giữ tối thiểu 15 phút ôn tập ngay sau cữ cà phê sáng.",
  },
  {
    title: "Nuôi dưỡng kết nối sâu với gia đình & bạn thân",
    outcome: "Các mối quan hệ ấm áp, không bị xa cách dần theo guồng công việc",
    obstacle: "Trì hoãn nhắn tin vì nghĩ 'đợi rảnh hẳn rồi nói chuyện lâu'",
    ifThenPlan: "Nếu chợt nhớ tới ai quá 14 ngày chưa hỏi thăm -> gửi ngay 1 tin nhắn 2 dòng trong ngày.",
  },
];

export function formatWoopPlan(goal: Pick<WoopGoalInput, "obstacle" | "ifThenPlan">): string {
  const obs = goal.obstacle.trim();
  const plan = goal.ifThenPlan.trim();
  if (obs && plan) return `Rào cản: ${obs} · ${plan}`;
  return plan || obs;
}

export interface BucketStarterItem {
  id: string;
  category: "Trải nghiệm" | "Sáng tạo" | "Thể chất" | "Người thân";
  title: string;
  firstStep: string;
}

/** Starter dreams paired with a <5m Fogg B=MAP Tiny Step so big dreams trigger immediate action. */
export const BUCKET_STARTER_PACK: readonly BucketStarterItem[] = [
  {
    id: "bk-exp-1",
    category: "Trải nghiệm",
    title: "Tự lái / đi một chuyến ngắn ngắm bình minh ở nơi chưa từng tới",
    firstStep: "Mở bản đồ đánh dấu 1 điểm cách nhà <= 2 tiếng lái xe (2 phút).",
  },
  {
    id: "bk-exp-2",
    category: "Trải nghiệm",
    title: "Tham gia một workshop thủ công hoặc lớp nghệ thuật hoàn toàn mới",
    firstStep: "Lưu tên 2 lớp cuối tuần gần nhà vào ghi chú.",
  },
  {
    id: "bk-exp-3",
    category: "Trải nghiệm",
    title: "Một ngày trọn vẹn không mạng xã hội, đọc sách và đi bộ",
    firstStep: "Chọn ngày Chủ Nhật tuần tới và hẹn 1 cuốn sách lên bàn.",
  },
  {
    id: "bk-cre-1",
    category: "Sáng tạo",
    title: "Xuất bản một sản phẩm cá nhân nhỏ (game, bài viết, video, app) cho người thật dùng",
    firstStep: "Viết ra giấy mô tả đúng 3 dòng xem sản phẩm giải quyết điều gì.",
  },
  {
    id: "bk-cre-2",
    category: "Sáng tạo",
    title: "Hoàn thành một cuốn sổ tay phác thảo hoặc nhật ký tư duy 30 trang",
    firstStep: "Đặt 1 cuốn sổ trắng + bút ở góc bàn và viết trang đầu tiên.",
  },
  {
    id: "bk-cre-3",
    category: "Sáng tạo",
    title: "Tự nấu thuần thục một món ăn đặc biệt để đãi bạn bè",
    firstStep: "Chọn 1 công thức và ghi lại 4 nguyên liệu chính cần mua.",
  },
  {
    id: "bk-phy-1",
    category: "Thể chất",
    title: "Hoàn thành giải chạy cự ly 5km hoặc 10km ngoài trời",
    firstStep: "Đi giày chạy ra ngoài đi bộ xen chạy nhẹ 15 phút hôm nay.",
  },
  {
    id: "bk-phy-2",
    category: "Thể chất",
    title: "Chinh phục 10 cái kéo xà chuẩn form hoặc 1 cung trekking đỉnh núi",
    firstStep: "Kiểm tra mốc tối đa hiện tại (1 hiệp thử) và ghi vào Status.",
  },
  {
    id: "bk-phy-3",
    category: "Thể chất",
    title: "Duy trì chuỗi 30 ngày ngủ trước 23:30 để phục hồi sâu",
    firstStep: "Cài báo thức nhắc 'Tắt màn hình' lúc 23:00 ngay bây giờ.",
  },
  {
    id: "bk-rel-1",
    category: "Người thân",
    title: "Đưa bố mẹ hoặc người thương đi một bữa ăn thật chỉn chu",
    firstStep: "Nhắn hỏi lịch rảnh cuối tuần này trong 1 tin nhắn ngắn.",
  },
  {
    id: "bk-rel-2",
    category: "Người thân",
    title: "Viết một bức thư hoặc ghi âm lời cảm ơn cho người từng giúp mình bước qua giai đoạn khó",
    firstStep: "Ghi ra 3 gạch đầu dòng điều mình nhớ nhất về họ.",
  },
  {
    id: "bk-rel-3",
    category: "Người thân",
    title: "Tổ chức một buổi gặp mặt / chơi boardgame cùng nhóm bạn thân",
    firstStep: "Tạo poll chọn 1 trong 2 ngày cuối tuần gửi vào nhóm.",
  },
];

export interface SoulCheckInInput {
  autonomy: number;
  vitality: number;
  progressStep: number;
  reflection: string;
  statValue: number;
}

export interface SoulCheckInResult {
  alignmentPct: number;
  passed: boolean;
  xpAwarded: number;
  rubric: RubricResult;
  feedback: string;
}

/** Evaluates SDT Weekly Alignment Check-in without farming incentives (passes only with concrete reflection). */
export function evaluateSoulCheckIn(input: SoulCheckInInput): SoulCheckInResult {
  const clamp5 = (n: number) => Math.max(1, Math.min(5, Number.isFinite(n) ? n : 3));
  const avg5 = (clamp5(input.autonomy) + clamp5(input.vitality) + clamp5(input.progressStep)) / 3;
  const scaleRatio = (avg5 - 1) / 4; // 0..1
  const rubric = evaluateRubricAnswer(input.reflection);

  if (!rubric.passed) {
    return {
      alignmentPct: Math.round(scaleRatio * 55),
      passed: false,
      xpAwarded: 0,
      rubric,
      feedback: rubric.feedback,
    };
  }

  const alignmentPct = Math.round(scaleRatio * 60 + rubric.quality * 40);
  const xpAwarded = calculateActionXp({
    tier: "standard",
    proofType: "quiz_rubric",
    statValue: input.statValue,
    quality: rubric.quality,
  }).rawXp;

  const toneNote =
    alignmentPct >= 75
      ? "Tuần này bạn sống rất khớp với la bàn giá trị của chính mình."
      : "Nhận thức rõ điểm lệch cũng là một bước trưởng thành — chỉ cần chọn 1 bước nhỏ tuần tới.";

  return {
    alignmentPct,
    passed: true,
    xpAwarded,
    rubric,
    feedback: `${toneNote} (+${xpAwarded} SOUL-XP)`,
  };
}
