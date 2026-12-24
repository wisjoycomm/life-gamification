import { calculateActionXp, evaluateRubricAnswer, type RubricResult } from "./scoring";
import type { Lang, LangText } from "./text";

export interface ValueCard {
  id: string;
  label: LangText;
  domain: LangText;
  question: LangText;
  principleDraft: LangText;
}

/** 12 ACT / Schwartz basic human value cards to turn blank principles into concrete compass directions. */
export const VALUE_CARDS: readonly ValueCard[] = [
  {
    id: "autonomy",
    label: { en: "Autonomy", vi: "Tự chủ" },
    domain: { en: "Self-Direction", vi: "Tự định hướng" },
    question: {
      en: "What makes you feel that you choose your own life instead of following outside pressure?",
      vi: "Điều gì giúp bạn cảm thấy mình tự lựa chọn cuộc đời thay vì bị cuốn theo áp lực bên ngoài?",
    },
    principleDraft: {
      en: "Keep at least one decision or focus block a day that is my own choice.",
      vi: "Mỗi ngày giữ tối thiểu 1 quyết định hoặc khối giờ tập trung do chính mình chủ động chọn.",
    },
  },
  {
    id: "mastery",
    label: { en: "Mastery", vi: "Tinh thông" },
    domain: { en: "Achievement & Flow", vi: "Thành tựu & Flow" },
    question: {
      en: "Which craft or skill do you want to be so good at that you would practice through the hard part?",
      vi: "Bạn muốn trở nên giỏi thật sự ở nghề/kỹ năng nào đến mức sẵn sàng luyện tập qua giai đoạn khó?",
    },
    principleDraft: {
      en: "Practice on purpose and produce real results, instead of only reading or watching.",
      vi: "Luyện tập có chủ đích và đóng gói đầu ra thật thay vì chỉ đọc hoặc xem cho qua cảm giác.",
    },
  },
  {
    id: "vitality",
    label: { en: "Vitality", vi: "Sức sống" },
    domain: { en: "Physical Foundation", vi: "Nền tảng thể chất" },
    question: {
      en: "When your body is full of energy, what can you do better for your loved ones and your work?",
      vi: "Khi cơ thể tràn năng lượng, bạn có thể làm tốt thêm điều gì cho người thân và công việc?",
    },
    principleDraft: {
      en: "Protect my sleep, move regularly and eat well before pushing my mind to perform.",
      vi: "Bảo vệ giấc ngủ, vận động đều và ăn sạch trước khi ép hiệu suất trí óc.",
    },
  },
  {
    id: "benevolence",
    label: { en: "Sincerity", vi: "Chân thành" },
    domain: { en: "Benevolence · SDT", vi: "Nhân ái · SDT" },
    question: {
      en: "When life was hard for the people who matter most, how do you want them to remember the way you treated them?",
      vi: "Với những người quan trọng nhất, bạn muốn được nhớ là người đối xử ra sao khi họ gặp khó khăn?",
    },
    principleDraft: {
      en: "Listen fully before I disagree, and stay in sincere contact with the people I know.",
      vi: "Lắng nghe trọn vẹn trước khi phản bác và giữ liên lạc chân thành với người thân quen.",
    },
  },
  {
    id: "integrity",
    label: { en: "Integrity", vi: "Chính trực" },
    domain: { en: "Wisdom & Honesty", vi: "Khôn ngoan & Trung thực" },
    question: {
      en: "When nobody is watching, or when you want to dodge something hard, which line do you not want to cross?",
      vi: "Khi không ai nhìn thấy hoặc khi muốn trốn việc khó, ranh giới nào bạn không muốn bước qua?",
    },
    principleDraft: {
      en: "Keep one small promise to myself rather than set 10 big goals and quietly drop them.",
      vi: "Giữ lời hứa nhỏ với chính mình còn hơn đặt 10 mục tiêu lớn rồi âm thầm bỏ dở.",
    },
  },
  {
    id: "creativity",
    label: { en: "Creativity", vi: "Sáng tạo" },
    domain: { en: "Openness", vi: "Cởi mở" },
    question: {
      en: "If you were not afraid of being judged, what would you make that carries your own mark?",
      vi: "Nếu không sợ bị đánh giá, bạn muốn tự tay tạo ra tác phẩm/sản phẩm nào mang dấu ấn riêng?",
    },
    principleDraft: {
      en: "Make time to try new ideas, and accept that the first draft is always rough.",
      vi: "Dành thời gian thử nghiệm ý tưởng mới và chấp nhận bản nháp đầu tiên luôn thô ráp.",
    },
  },
  {
    id: "courage",
    label: { en: "Courage", vi: "Can đảm" },
    domain: { en: "ACT Acceptance", vi: "ACT · Chấp nhận" },
    question: {
      en: "Which important thing are you avoiding only out of fear, or because it may not be perfect?",
      vi: "Việc quan trọng nào bạn đang né tránh chỉ vì cảm giác sợ hãi hoặc ngại không hoàn hảo?",
    },
    principleDraft: {
      en: "Act on my values even while I still feel anxious or doubt myself.",
      vi: "Hành động hướng về giá trị ngay cả khi vẫn còn cảm giác lo âu hay nghi ngờ bản thân.",
    },
  },
  {
    id: "serenity",
    label: { en: "Calm", vi: "Bình tĩnh" },
    domain: { en: "Composure · WIS", vi: "Điềm tĩnh · WIS" },
    question: {
      en: "What keeps your mind steady when plans suddenly fall apart?",
      vi: "Điều gì giúp bạn giữ tâm trí vững vàng khi kế hoạch bị xáo trộn đột ngột?",
    },
    principleDraft: {
      en: "Pause for 60 seconds to watch my feelings before I react or decide under stress.",
      vi: "Tạm dừng 60 giây quan sát cảm xúc trước khi phản ứng hay quyết định trong lúc căng thẳng.",
    },
  },
  {
    id: "freedom",
    label: { en: "Freedom", vi: "Tự do" },
    domain: { en: "Independence", vi: "Độc lập" },
    question: {
      en: "What does real freedom mean to you: which distraction would you escape, or what foundation would you build?",
      vi: "Với bạn, tự do thật sự có nghĩa là thoát khỏi sự xao nhãng nào hoặc xây được nền tảng gì?",
    },
    principleDraft: {
      en: "Depend less on quick thrills, and build assets and skills that give me choices later.",
      vi: "Giảm lệ thuộc vào kích thích ngắn hạn và xây dựng tài sản/kỹ năng tạo lựa chọn dài hạn.",
    },
  },
  {
    id: "family",
    label: { en: "Family", vi: "Gia đình" },
    domain: { en: "Relatedness", vi: "Gắn kết" },
    question: {
      en: "Which family memory makes you smile most, and what new moment do you want to create this week?",
      vi: "Kỷ niệm nào bên gia đình khiến bạn mỉm cười nhất, và tuần này bạn muốn tạo thêm khoảnh khắc nào?",
    },
    principleDraft: {
      en: "Be fully present with my family after work, with no screen in between.",
      vi: "Có mặt trọn vẹn bên gia đình khi rời bàn làm việc, không để màn hình xen vào.",
    },
  },
  {
    id: "discovery",
    label: { en: "Discovery", vi: "Khám phá" },
    domain: { en: "Stimulation", vi: "Hứng khởi" },
    question: {
      en: "Which experience, place or field of knowledge excites you the way things did when you were a child?",
      vi: "Trải nghiệm, vùng đất hay chân trời kiến thức nào khiến bạn thấy háo hức như thuở nhỏ?",
    },
    principleDraft: {
      en: "Stay curious: each month, try one new experience or go deep into one unfamiliar topic.",
      vi: "Giữ sự tò mò: mỗi tháng thử 1 trải nghiệm mới hoặc học sâu 1 chủ đề ngoài vùng quen thuộc.",
    },
  },
  {
    id: "contribution",
    label: { en: "Contribution", vi: "Đóng góp" },
    domain: { en: "Universalism", vi: "Vì cộng đồng" },
    question: {
      en: "How can your abilities ease a pain or bring something good to the people around you?",
      vi: "Năng lực của bạn có thể giúp giải quyết nỗi đau hoặc mang lại ích lợi gì cho cộng đồng xung quanh?",
    },
    principleDraft: {
      en: "Share what I learn, or help others quietly, without showing off.",
      vi: "Chia sẻ điều mình học được hoặc giúp đỡ người khác âm thầm không cần phô trương.",
    },
  },
];

/** Converts 3..5 chosen value IDs into editable ACT principle statements. They become the player's own text. */
export function draftPrinciplesFromValues(valueIds: readonly string[], lang: Lang): string[] {
  const map = new Map(VALUE_CARDS.map((c) => [c.id, c]));
  const picked: string[] = [];
  for (const id of valueIds) {
    const card = map.get(id);
    if (card && !picked.includes(card.principleDraft[lang])) {
      picked.push(card.principleDraft[lang]);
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
export const WOOP_TEMPLATES: readonly Record<keyof WoopGoalInput, LangText>[] = [
  {
    title: { en: "Finish one personal project in 90 days", vi: "Hoàn thành 1 dự án cá nhân trong 90 ngày" },
    outcome: {
      en: "A real, working product, and trust in my ability to finish things",
      vi: "Có sản phẩm thật hoạt động và cảm giác tự tin vào năng lực thực thi",
    },
    obstacle: {
      en: "I put off starting in the evening, when my mind is tired after work",
      vi: "Ngại bắt đầu vào buổi tối sau giờ làm khi đầu óc mệt",
    },
    ifThenPlan: {
      en: "If I feel lazy after dinner -> I open the laptop and do the smallest step for just 10 minutes.",
      vi: "Nếu vừa ăn tối xong mà thấy lười -> chỉ mở máy làm đúng 10 phút bước nhỏ nhất.",
    },
  },
  {
    title: { en: "Build a base of fitness & steady sleep", vi: "Xây nền tảng thể lực & giấc ngủ ổn định" },
    outcome: {
      en: "Waking up fresh on my own, with a strong back and energy for the whole day",
      vi: "Thức dậy tỉnh táo tự nhiên, lưng-vai khỏe và đủ sức bền cả ngày",
    },
    obstacle: {
      en: "I scroll late at night, then feel too tired to train the next morning",
      vi: "Thức khuya lướt điện thoại làm sáng hôm sau uể oải bỏ tập",
    },
    ifThenPlan: {
      en: "If the clock says 22:45 -> I charge my phone away from the bed and lay out my workout clothes.",
      vi: "Nếu đồng hồ báo 22:45 -> đặt điện thoại sạc ngoài bàn làm việc và chuẩn bị đồ tập sẵn.",
    },
  },
  {
    title: { en: "Master one language or core professional skill", vi: "Làm chủ 1 kỹ năng ngoại ngữ / chuyên môn cốt lõi" },
    outcome: {
      en: "Reading, talking or working fluently with the new skill",
      vi: "Đọc, giao tiếp hoặc xử lý công việc bằng kỹ năng mới trôi chảy",
    },
    obstacle: {
      en: "I cram for one day, then drop it for a week because it was too much",
      vi: "Học dồn 1 ngày rồi bỏ bẵng cả tuần vì quá tải",
    },
    ifThenPlan: {
      en: "If the day is full -> I still review for at least 15 minutes right after my morning coffee.",
      vi: "Nếu lịch hôm đó kín việc -> vẫn giữ tối thiểu 15 phút ôn tập ngay sau cữ cà phê sáng.",
    },
  },
  {
    title: { en: "Grow deep ties with family & close friends", vi: "Nuôi dưỡng kết nối sâu với gia đình & bạn thân" },
    outcome: {
      en: "Warm relationships that do not fade because of work",
      vi: "Các mối quan hệ ấm áp, không bị xa cách dần theo guồng công việc",
    },
    obstacle: {
      en: "I put off messages, thinking 'we will have a long talk when I am free'",
      vi: "Trì hoãn nhắn tin vì nghĩ 'đợi rảnh hẳn rồi nói chuyện lâu'",
    },
    ifThenPlan: {
      en: "If I remember someone I have not talked to for 14 days -> I send a two-line message that same day.",
      vi: "Nếu chợt nhớ tới ai quá 14 ngày chưa hỏi thăm -> gửi ngay 1 tin nhắn 2 dòng trong ngày.",
    },
  },
];

export function formatWoopPlan(goal: Pick<WoopGoalInput, "obstacle" | "ifThenPlan">, lang: Lang): string {
  const obs = goal.obstacle.trim();
  const plan = goal.ifThenPlan.trim();
  if (obs && plan) return `${{ en: "Obstacle", vi: "Rào cản" }[lang]}: ${obs} · ${plan}`;
  return plan || obs;
}

export interface BucketStarterItem {
  id: string;
  category: LangText;
  title: LangText;
  firstStep: LangText;
}

const CATEGORY = {
  experience: { en: "Experience", vi: "Trải nghiệm" },
  creativity: { en: "Creativity", vi: "Sáng tạo" },
  fitness: { en: "Fitness", vi: "Thể chất" },
  people: { en: "Loved ones", vi: "Người thân" },
} satisfies Record<string, LangText>;

/** Starter dreams paired with a <5m Fogg B=MAP Tiny Step so big dreams trigger immediate action. */
export const BUCKET_STARTER_PACK: readonly BucketStarterItem[] = [
  {
    id: "bk-exp-1",
    category: CATEGORY.experience,
    title: {
      en: "Take a short trip to watch the sunrise somewhere new",
      vi: "Tự lái / đi một chuyến ngắn ngắm bình minh ở nơi chưa từng tới",
    },
    firstStep: {
      en: "Open a map and mark one spot within 2 hours of home (2 minutes).",
      vi: "Mở bản đồ đánh dấu 1 điểm cách nhà tối đa 2 tiếng lái xe (2 phút).",
    },
  },
  {
    id: "bk-exp-2",
    category: CATEGORY.experience,
    title: {
      en: "Join a craft workshop or a completely new art class",
      vi: "Tham gia một workshop thủ công hoặc lớp nghệ thuật hoàn toàn mới",
    },
    firstStep: { en: "Note down two weekend classes near home.", vi: "Lưu tên 2 lớp cuối tuần gần nhà vào ghi chú." },
  },
  {
    id: "bk-exp-3",
    category: CATEGORY.experience,
    title: {
      en: "Spend a whole day without social media, reading and walking",
      vi: "Một ngày trọn vẹn không mạng xã hội, đọc sách và đi bộ",
    },
    firstStep: {
      en: "Pick next Sunday and put a book on the desk.",
      vi: "Chọn ngày Chủ Nhật tuần tới và hẹn 1 cuốn sách lên bàn.",
    },
  },
  {
    id: "bk-cre-1",
    category: CATEGORY.creativity,
    title: {
      en: "Publish a small personal project (game, article, video, app) for real people",
      vi: "Xuất bản một sản phẩm cá nhân nhỏ (game, bài viết, video, app) cho người thật dùng",
    },
    firstStep: {
      en: "Write exactly 3 lines on paper about the problem it solves.",
      vi: "Viết ra giấy mô tả đúng 3 dòng xem sản phẩm giải quyết điều gì.",
    },
  },
  {
    id: "bk-cre-2",
    category: CATEGORY.creativity,
    title: {
      en: "Fill a 30-page sketchbook or thinking journal",
      vi: "Hoàn thành một cuốn sổ tay phác thảo hoặc nhật ký tư duy 30 trang",
    },
    firstStep: {
      en: "Put a blank notebook and a pen on the desk and write the first page.",
      vi: "Đặt 1 cuốn sổ trắng + bút ở góc bàn và viết trang đầu tiên.",
    },
  },
  {
    id: "bk-cre-3",
    category: CATEGORY.creativity,
    title: {
      en: "Master one special dish and cook it for friends",
      vi: "Tự nấu thuần thục một món ăn đặc biệt để đãi bạn bè",
    },
    firstStep: {
      en: "Pick a recipe and write down the 4 main ingredients to buy.",
      vi: "Chọn 1 công thức và ghi lại 4 nguyên liệu chính cần mua.",
    },
  },
  {
    id: "bk-phy-1",
    category: CATEGORY.fitness,
    title: { en: "Finish an outdoor 5 km or 10 km race", vi: "Hoàn thành giải chạy cự ly 5 km hoặc 10 km ngoài trời" },
    firstStep: {
      en: "Put on running shoes and walk and jog for 15 minutes today.",
      vi: "Đi giày chạy ra ngoài đi bộ xen chạy nhẹ 15 phút hôm nay.",
    },
  },
  {
    id: "bk-phy-2",
    category: CATEGORY.fitness,
    title: {
      en: "Do 10 clean pull-ups, or trek to a mountain top",
      vi: "Chinh phục 10 cái kéo xà chuẩn form hoặc 1 cung trekking đỉnh núi",
    },
    firstStep: {
      en: "Test the current maximum (one set) and write it down.",
      vi: "Kiểm tra mốc tối đa hiện tại (1 hiệp thử) và ghi lại.",
    },
  },
  {
    id: "bk-phy-3",
    category: CATEGORY.fitness,
    title: {
      en: "Go to sleep before 23:30 for 30 days in a row",
      vi: "Duy trì chuỗi 30 ngày ngủ trước 23:30 để phục hồi sâu",
    },
    firstStep: {
      en: "Set a 'screens off' alarm for 23:00 right now.",
      vi: "Cài báo thức nhắc 'Tắt màn hình' lúc 23:00 ngay bây giờ.",
    },
  },
  {
    id: "bk-rel-1",
    category: CATEGORY.people,
    title: {
      en: "Take my parents or someone I love out for a really nice meal",
      vi: "Đưa bố mẹ hoặc người thương đi một bữa ăn thật chỉn chu",
    },
    firstStep: {
      en: "Send one short message to ask when they are free this weekend.",
      vi: "Nhắn hỏi lịch rảnh cuối tuần này trong 1 tin nhắn ngắn.",
    },
  },
  {
    id: "bk-rel-2",
    category: CATEGORY.people,
    title: {
      en: "Write or record a thank-you for someone who helped me through a hard time",
      vi: "Viết một bức thư hoặc ghi âm lời cảm ơn cho người từng giúp mình bước qua giai đoạn khó",
    },
    firstStep: {
      en: "Write 3 bullet points about what I remember most about them.",
      vi: "Ghi ra 3 gạch đầu dòng điều mình nhớ nhất về họ.",
    },
  },
  {
    id: "bk-rel-3",
    category: CATEGORY.people,
    title: {
      en: "Host a get-together or a board game night with close friends",
      vi: "Tổ chức một buổi gặp mặt / chơi boardgame cùng nhóm bạn thân",
    },
    firstStep: {
      en: "Send the group a poll with two weekend dates.",
      vi: "Tạo poll chọn 1 trong 2 ngày cuối tuần gửi vào nhóm.",
    },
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
  feedback: LangText;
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
      ? { en: "This week you lived very close to your own values.", vi: "Tuần này bạn sống rất khớp với la bàn giá trị của chính mình." }
      : {
        en: "Seeing where you drifted is growth too. Just pick one small step for next week.",
        vi: "Nhận thức rõ điểm lệch cũng là một bước trưởng thành. Chỉ cần chọn 1 bước nhỏ cho tuần tới.",
      };

  return {
    alignmentPct,
    passed: true,
    xpAwarded,
    rubric,
    feedback: { en: `${toneNote.en} (+${xpAwarded} SOUL-XP)`, vi: `${toneNote.vi} (+${xpAwarded} SOUL-XP)` },
  };
}
