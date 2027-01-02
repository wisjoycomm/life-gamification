// The two pages that explain the rules of a Focus session: every state, and what happens in each case, step by step.
// The rules are in web/src/store/focus.ts. When they change, change the words here too, and .docs/focus-garden-flow.md.
// `ref`: the part of that file, then the code.

const good = '15803D', bad = 'B91C1C', plain = '3730A3';

/** Cards on a grid. `from`, `to`: to the card beside it. The other kinds of arrow are drawn in draw-states-and-cases.mjs. */
export const states = {
  name: 'A · Trạng thái của game', title: 'Vườn tập trung · Các trạng thái', note: 'Mỗi ảnh là app thật ở trạng thái đó. Mũi tên là điều làm nó đổi. Xanh lá: tốt cho cây. Đỏ: cây mất gì đó. Tím: bình thường.',
  cards: [
    { id: 'idle', screen: 'S3', column: 0, row: 0, title: '1 · Chưa chạy', text: 'Chọn việc và số phút. Cây đứng yên, không mất gì.' },
    { id: 'run', screen: 'S3a', column: 1, row: 0, title: '2 · Đang tập trung', text: 'Đồng hồ chạy lùi, cây lớn dần theo từng phút.' },
    { id: 'ready', screen: 'S3b', column: 2, row: 0, title: '3 · Hết giờ', text: 'Đủ giờ rồi, chờ bấm Hoàn thành. Chờ bao lâu cũng được.' },
    { id: 'added', screen: 'S3c', column: 3, row: 0, title: '4 · Đã cộng phút', text: 'Phút vào cây, XP vào chỉ số. Sẵn sàng cho phiên kế.' },
    { id: 'grown', screen: 'S3d', column: 4, row: 0, title: '5 · Cây trưởng thành', text: 'Cây thành một thẻ. Hạt mới nhận phần phút thừa.' },
    { id: 'hold', screen: 'S3f', column: 1, row: 1, title: '6 · Đang bỏ cuộc', text: 'Đồng hồ dừng, cây héo dần. Có 15 giây để đổi ý.' },
    { id: 'withered', screen: 'S3g', column: 2, row: 1, title: '7 · Cây héo', text: 'Phút cũ của cây còn nguyên. Phút của phiên này mất.' },
    { id: 'dead', screen: 'S3l', column: 3, row: 1, title: '8 · Cây chết', text: 'Khô, cong và teo lại tại chỗ. Mất hết phút của cây, có thể mất 0,1 WIS.' },
  ],
  arrows: [
    { from: 'idle', to: 'run', text: 'Bấm Bắt đầu', color: plain },
    { from: 'run', to: 'ready', text: 'Đủ giờ', color: good },
    { from: 'ready', to: 'added', text: 'Bấm Hoàn thành', color: good },
    { from: 'added', to: 'grown', text: 'Cây đủ phút', color: good },
    { from: 'hold', to: 'withered', text: 'Hết 15 giây, hoặc bấm Bỏ cuộc lần nữa', color: bad },
    { from: 'withered', to: 'dead', text: 'Bỏ cuộc lần thứ 3 với cùng một cây', color: bad },
    { down: ['run', 'hold'], shift: -50, text: 'Bấm Bỏ cuộc', color: bad },
    { up: ['hold', 'run'], shift: 50, text: 'Bấm Tiếp tục', color: good },
    { corner: ['run', 'withered'], text: 'Rời app quá 25 giây', color: bad },
    { undo: ['run', 'idle'], text: 'Bấm Hủy trong 10 giây đầu: không mất gì', color: good },
    { over: ['added', 'run'], and: 'grown', text: 'Bấm Bắt đầu: phiên tiếp theo', color: plain },
    { under: ['withered', 'run'], and: 'dead', text: 'Bấm Bắt đầu: cây héo hồi lại dần trong 5 phút. Cây chết thì thay bằng hạt mới.', color: good },
    { back: ['hold', 'run'], text: 'Bấm Trồng cây mới, rồi Vẫn trồng mới: cây này khô dần rồi chết, phiên mới chạy luôn', color: bad },
  ],
  tables: [
    {
      title: 'Trong mỗi trạng thái', widths: [210, 330, 260, 330, 470, 330], head: ['Trạng thái', 'Màn hình nói gì', 'Đồng hồ', 'Cây', 'Bấm được gì, và đi đâu', 'Tự xảy ra'],
      rows: [
        ['1 · Chưa chạy', 'Tên cây, và phiên này sẽ tới giai đoạn nào', 'Số phút đang chọn', 'Đứng yên', 'Bắt đầu → 2. Bộ sưu tập, Hạt giống, Vùng đất, Bật tắt tiếng', 'Không có gì'],
        ['2 · Đang tập trung', 'Còn bao nhiêu phút tới giai đoạn sau. Chữ mờ dần để chỉ còn vườn', 'Chạy lùi', 'Lớn dần. Cây đang héo thì hồi lại trong 5 phút đầu', '10 giây đầu: Hủy → 1. Sau đó: Bỏ cuộc → 6. Bật tắt tiếng. Thanh tab ẩn đi', 'Đủ giờ → 3. Rời app quá 25 giây → 7'],
        ['3 · Hết giờ', '"Hết giờ"', '00:00', 'Khỏe', 'Ghi một dòng (không bắt buộc), Hoàn thành → 4 hoặc 5. Không còn nút Bỏ cuộc', 'Không có gì, chờ mãi được'],
        ['4 · Đã cộng phút', '"+30p", rồi giai đoạn kế tiếp, hoặc "Đã xóa một lần héo"', 'Số phút đang chọn', 'Lớn thêm đúng số phút của phiên', 'Như trạng thái 1', 'Không có gì'],
        ['5 · Cây trưởng thành', 'Thẻ mới mở ra ngay. Đóng lại thì thấy tên hạt tiếp theo. Dấu báo ở Bộ sưu tập, và ở Vùng đất nếu có đất mới', 'Số phút đang chọn', 'Cây lớn đứng đó tới phiên sau', 'Như trạng thái 1. Bắt đầu → 2 với hạt mới', 'Không có gì'],
        ['6 · Đang bỏ cuộc', '"Cây đang héo dần", hoặc "Cây đang chết dần" nếu đã héo 2 lần', 'Dừng. Nút Tiếp tục đếm 15 giây', 'Héo từng chút, hết 15 giây là héo hẳn', 'Tiếp tục → 2. Trồng cây mới → hỏi lại → 2 với cây mới. Bỏ cuộc → 7', 'Hết 15 giây → 7. Rời app thì 15 giây vẫn chạy'],
        ['7 · Cây héo', '"Héo 1/3 lần · bắt đầu để cứu cây"', 'Số phút đang chọn', 'Khô lá, đứng nguyên cỡ lúc bị bỏ, giữ nguyên phút cũ', 'Như trạng thái 1. Bắt đầu → 2, cây hồi lại dần', 'Không có gì, để bao lâu cũng không héo thêm'],
        ['8 · Cây chết', '"Đã lưu vào bộ sưu tập · −0,1 WIS"', 'Số phút đang chọn', 'Khô, cong, teo dần rồi đứng đó tới phiên sau', 'Như trạng thái 1. Bắt đầu → 2 với hạt mới', 'Không có gì'],
      ],
    },
    {
      title: 'Các con số của phiên và của cây (mọi con số khác ở sheet)', widths: [430, 420, 1080], head: ['Việc', 'Số', 'Nghĩa là'],
      rows: [
        ['Độ dài phiên', '15 · 30 · 45 · 60 · 90 phút', 'Mặc định 30. Mỗi phút cho 4 XP vào một chỉ số, tới giới hạn của ngày.'],
        ['Rời app', '25 giây', 'Về trước 25 giây thì không sao. Nếu giờ hết trong lúc rời dưới 25 giây thì vẫn tính là xong.'],
        ['Đổi ý khi bỏ cuộc', '15 giây cho cả phiên', 'Lần đầu dùng 8 giây thì lần sau chỉ còn 7.'],
        ['Hủy khi vừa bắt đầu', '10 giây đầu', 'Như chưa từng bấm Bắt đầu: không tính héo, không mất gì.'],
        ['Số lần héo của một cây', '3 lần là chết', 'Đếm theo từng cây. Xong 3 phiên liên tiếp mà không héo thì xóa một lần.'],
        ['Hạt chưa có phiên nào', 'Chỉ thay hạt khác', 'Héo lần thứ 3 thì hạt khác thay vào. Không trừ WIS, không vào bộ sưu tập. Hạt bí ẩn thì thay bằng hạt bí ẩn.'],
        ['Cây chết thì trừ', '0,1 WIS', 'Tối đa một lần mỗi ngày, và không bao giờ làm tụt cấp hay hạng. Người mới ở mức thấp nhất nên không bị trừ.'],
        ['Cây cần bao nhiêu phút', 'Hoa 210 · Quả 270 · Liễu 300 · Dừa 315 · Thông 330 · Chà là 360 · Sồi 390 · Đa 420', 'Phút thừa của phiên cuối chuyển sang hạt sau.'],
        ['Giọt sương', '1 phút cây lớn = 1 giọt', 'Dùng mua vùng đất: 200 giọt, mỗi lần sau thêm 100, cao nhất 800. Cây chết thì mất luôn giọt sương của nó.'],
        ['Loại đất tự mở', 'Đồi cỏ 0 · Hồ nước 1 · Vườn Zen 3 · Bãi biển 5 · Vách đá 8 · Sa mạc 12 cây', 'Tính theo số cây đã trưởng thành. Cây chết không tính.'],
      ],
    },
    {
      title: 'May rủi nằm ở đâu', widths: [230, 330, 520, 330, 330, 190], head: ['Chuyện gì', 'Quyết định lúc nào', 'Theo cái gì', 'Người chơi đổi được không', 'Code, trong web/src/', 'Trang trong sheet'],
      rows: [
        ['Loài và màu cây', 'Lúc hạt được tạo ra', 'Sa mạc: chà là. Đà Nẵng: dừa. Hạ Long: đa. Quebec: phong. Crete: ô liu. Kilimanjaro: keo. Hẻm núi: bách xù. Nơi khác: ngẫu nhiên đều giữa 5 loài còn lại. Rồi giữa các màu của loài', 'Premium chọn được loài, chỉ khi hạt chưa có phiên nào', 'ui/focus/garden-pcg.ts · describeTree', 'Loài và màu'],
        ['Dáng hiếm, điều kỳ diệu', 'Cùng lúc với hạt, nhưng chỉ hiện dần khi cây lớn', 'Chỉ bản Premium. Hạt bí ẩn luôn có dáng hiếm', 'Không. Bỏ hạt cũng không quay lại được', 'ui/focus/garden-pcg.ts · rollTreeMutation', 'Cây hiếm'],
        ['Thời tiết thường', 'Ba giờ đổi một lần', 'Khí hậu thật của vùng đó: tháng mấy, buổi nào', 'Chọn vùng. Premium chọn thẳng thời tiết, nhưng không tính là săn được', 'ui/focus/climate.ts · weatherAt', 'Thời tiết theo tháng'],
        ['Cảnh hiếm', 'Mỗi 15 phút của phiên, tối đa 6 lần', 'Phải đủ điều kiện trước, rồi mới quay số. Lần sau dễ trúng hơn lần trước', 'Chọn vùng, chọn lúc, ngồi lâu hơn', 'ui/focus/climate.ts · huntAt', 'Săn cảnh hiếm'],
        ['Độ hiếm của thẻ', 'Lúc cây trưởng thành', 'Cái hiếm hơn trong hai: cảnh hiếm nhất cây đã gặp, và dáng của cây', 'Không', 'ui/trees/cards.ts · cardOf', 'Săn cảnh hiếm, Cây hiếm'],
        ['Chim ghé', 'Sau mỗi lượt ghé một lúc', 'Ngày hay đêm, vườn có tổ hay chưa', 'Không', 'ui/focus/visits.ts', 'Chim ghé'],
      ],
    },
    {
      title: 'Đã quyết', widths: [60, 820, 1050], head: ['', 'Chuyện gì', 'Luật bây giờ'],
      rows: [
        ['1', 'Đã ngồi đủ giờ', 'Màn Hết giờ không còn nút Bỏ cuộc. Không ai mất được phiên đã xong.'],
        ['2', 'Số lần héo', 'Xong 3 phiên liên tiếp thì xóa một lần héo.'],
        ['3', 'Bấm nhầm Bắt đầu', 'Trong 10 giây đầu nút là Hủy, không mất gì.'],
        ['4', 'Hạt chưa có phiên nào', 'Chỉ thay hạt khác, không trừ gì.'],
        ['5', 'Máy sập hoặc hết pin, app không kịp ghi là đã rời', 'Mở lại sau khi hết giờ thì phiên vẫn tính là xong. Không phạt người chơi vì máy hỏng.'],
        ['6', 'Hình lúc cây chết', 'Khô, cong và teo dần tại chỗ, không tụt về hạt giống. Hạt mới chỉ hiện khi phiên sau bắt đầu.'],
      ],
    },
  ],
};

/** `tap`: the number of the button in `press` of that screen. `then`: what leads to the next picture. */
export const cases = {
  name: 'B · Từng trường hợp', title: 'Vườn tập trung · Từng trường hợp', note: 'Mỗi hàng là một câu chuyện, đọc từ trái sang phải. Khung màu trên ảnh là nút được bấm. Dòng dưới ảnh là điều xảy ra với cây.',
  rows: [
    { ref: ['flow', 'ui/focus/index.tsx'], title: '1 · Lần đầu mở app', result: 'Tốt', color: good, note: 'Mở app là thấy vườn. Giới thiệu chỉ đến sau phiên đầu, gần như không chữ.', steps: [
      { screen: 'S0', tap: 1, text: 'Một hạt giống, và mức 30 phút chọn sẵn.', then: 'Bắt đầu' }, { screen: 'S3u', text: 'Lời dặn: rời 25 giây là cây héo.', then: 'Hoàn thành' }, { screen: 'S0a', text: 'Phim: cây lớn lên qua ngày và đêm.', then: 'Hết phim' }, { screen: 'S0b', tap: 1, text: 'SOUL hỏi một mục tiêu. Viết xong, sao rơi cắm cờ trên đồi.' }] },
    { ref: ['flow', 'store/focus.ts · complete'], title: '2 · Làm xong một phiên', result: 'Tốt', color: good, note: 'Đường chính, sẽ lặp lại nhiều nhất.', steps: [
      { screen: 'S3', tap: 1, text: 'Cây có 150 phút.', then: 'Bắt đầu, 30 phút' }, { screen: 'S3a', text: 'Cây lớn dần theo giờ.', then: 'Đủ 30 phút' }, { screen: 'S3b', tap: 1, text: 'Chờ bấm. Ghi một dòng nếu muốn.', then: 'Hoàn thành' }, { screen: 'S3c', text: 'Cây có 180 phút. +120 XP (tới giới hạn của ngày), +30 giọt sương.' }] },
    { ref: ['cards', 'store/focus.ts · complete', 'ui/trees/new-card.tsx'], title: '3 · Cây lớn xong', result: 'Tốt', color: good, note: 'Cây cần 330 phút, đang có 270, làm thêm phiên 90 phút: 60 phút cho cây này, 30 phút thừa cho hạt sau.', steps: [
      { screen: 'S3s', tap: 1, text: 'Phiên cuối của cây.', then: 'Hoàn thành' }, { screen: 'S13b', tap: 1, text: 'Cây thành thẻ, có mã và chữ ký.', then: 'Đóng' }, { screen: 'S3d', tap: 2, text: 'Về lại vườn với hạt mới. Đủ số cây thì mở loại đất mới, như ở ảnh này.', then: 'Bấm Vùng đất' }, { screen: 'S3i', text: 'Xem đất đã mở, chọn nơi trồng.' }] },
    { ref: ['wither', 'store/focus.ts · hold, toggle'], title: '4 · Bấm Bỏ cuộc rồi đổi ý', result: 'Không mất gì', color: good, note: 'Kịp bấm Tiếp tục trong 15 giây thì phiên chạy tiếp từ chỗ dừng.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 1, text: 'Đồng hồ dừng. Cây héo dần.', then: 'Tiếp tục' }, { screen: 'S3m', text: 'Cây hồi lại dần. Không tính là héo.', then: 'Đủ giờ' }, { screen: 'S3b', text: 'Phiên vẫn được tính trọn.' }] },
    { ref: ['wither', 'store/focus.ts · abandon'], title: '5 · Bỏ cuộc thật', result: 'Một lần héo', color: bad, note: 'Bấm Bỏ cuộc lần nữa, hoặc để hết 15 giây mà không chọn.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 3, text: 'Còn 15 giây để đổi ý.', then: 'Bỏ cuộc lần nữa, hoặc hết 15 giây' }, { screen: 'S3g', text: 'Héo 1/3. Còn đủ 150 phút cũ, phút của phiên này mất.' }] },
    { ref: ['wither', 'store/focus.ts · wiltAt'], title: '6 · Cứu cây héo', result: 'Cây khỏe lại', color: good, note: 'Làm một phiên nữa là cây khỏe. Xong 3 phiên liên tiếp thì app quên luôn lần héo đó.', steps: [
      { screen: 'S3g', tap: 1, text: 'Héo 1/3.', then: 'Bắt đầu' }, { screen: 'S3m', text: 'Lá xanh mọc lại dần, xong trong 5 phút.', then: 'Đủ giờ, Hoàn thành' }, { screen: 'S3c', text: 'Khỏe và lớn thêm. Vẫn nhớ 1/3.', then: 'Xong thêm 2 phiên nữa' }, { screen: 'S3z', text: 'Đủ 3 phiên liên tiếp: xóa một lần héo.' }] },
    { ref: ['wither', 'store/focus.ts · replant'], title: '7 · Bỏ cây này, trồng cây mới', result: 'Cây chết', color: bad, note: 'Dành cho lúc không thích cây này nữa. App hỏi lại một lần và nói rõ cái giá. 15 giây vẫn chạy trong lúc hỏi.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 2, text: 'Còn 15 giây để chọn.', then: 'Trồng cây mới' }, { screen: 'S3n', tap: 1, text: 'Nói rõ cái giá: mất 150 phút. Nếu bị trừ WIS thì cũng ghi ở đây.', then: 'Vẫn trồng mới' }, { screen: 'S3w', text: 'Phiên mới chạy ngay. Cây cũ khô cong rồi teo lại.', then: 'Sau 14 giây' }, { screen: 'S3o', text: 'Hạt mới hiện ra. Cây cũ nằm trong Bộ sưu tập, mục cây chết.' }] },
    { ref: ['wither', 'store/focus.ts · observe'], title: '8 · Rời app một chút', result: 'Không mất gì', color: good, note: 'Xem tin nhắn rồi quay lại trước 25 giây. Khóa màn hình cũng tính là rời app.', steps: [
      { screen: 'S3a', text: 'Cây đang lớn.', then: 'Mở app khác' }, { card: 'Đang ở\napp khác', sub: 'dưới 25 giây', text: 'Đồng hồ vẫn chạy.', then: 'Quay lại' }, { screen: 'S3a', text: 'Không có gì xảy ra. Lần rời sau lại có 25 giây mới.' }] },
    { ref: ['wither', 'store/focus.ts · observe'], title: '9 · Rời app quá 25 giây', result: 'Một lần héo', color: bad, note: 'Không có 15 giây đổi ý: quay lại thì cây đã héo rồi.', steps: [
      { screen: 'S3a', text: 'Cây đang lớn.', then: 'Mở app khác' }, { card: 'Đang ở\napp khác', sub: 'quá 25 giây', text: 'Phiên bị hủy.', then: 'Quay lại' }, { screen: 'S3g', text: 'Héo 1/3. Cũng giống như bỏ cuộc thật.' }] },
    { ref: ['wither', 'store/focus.ts · observe'], title: '10 · Hết giờ đúng lúc đang rời app', result: 'Tốt', color: good, note: 'Rời app trong 25 giây cuối của phiên thì giờ hết trước khi bị tính là bỏ. Quay lại lúc nào cũng được.', steps: [
      { screen: 'S3y', text: 'Phiên sắp xong.', then: 'Mở app khác lúc còn dưới 25 giây' }, { card: 'Đang ở\napp khác', sub: 'bao lâu cũng được', text: 'Giờ hết trong lúc này.', then: 'Quay lại' }, { screen: 'S3b', text: 'Phiên tính là xong. Bấm Hoàn thành.' }] },
    { ref: ['wither', 'store/focus.ts · settle, deathCostsWis'], title: '11 · Héo lần thứ ba', result: 'Cây chết', color: bad, note: 'Bỏ cuộc hay rời app đều tính chung. App báo trước cả khi bắt đầu lẫn khi bấm Bỏ cuộc.', steps: [
      { screen: 'S3p', tap: 1, text: 'Đã héo 2/3.', then: 'Bắt đầu' }, { screen: 'S3q', tap: 1, text: 'Lời báo: héo lần nữa là cây chết.', then: 'Bỏ cuộc' }, { screen: 'S3r', tap: 3, text: 'Cây đang chết dần. Vẫn còn 15 giây để cứu.', then: 'Bỏ cuộc lần nữa, hoặc hết 15 giây' }, { screen: 'S3l', tap: 1, text: 'Cây khô, cong, teo lại tại chỗ. Mất hết phút, có thể −0,1 WIS. Vào bộ sưu tập.', then: 'Bắt đầu' }, { screen: 'S3o', text: 'Trồng lại từ hạt mới, đếm héo từ 0.' }] },
    { ref: ['flow', 'store/focus.ts · canCancel'], title: '12 · Bấm nhầm Bắt đầu', result: 'Không mất gì', color: good, note: 'Hoặc chọn nhầm số phút. Trong 10 giây đầu, nút Bỏ cuộc là nút Hủy.', steps: [
      { screen: 'S3', tap: 1, text: 'Bấm nhầm.', then: 'Bắt đầu' }, { screen: 'S3v', tap: 1, text: 'Còn trong 10 giây đầu.', then: 'Hủy' }, { screen: 'S3', text: 'Như chưa có gì xảy ra. Cây đang héo thì vẫn héo như cũ.' }] },
    { ref: ['wither', 'store/focus.ts · settle'], title: '13 · Hạt chưa có phiên nào mà héo ba lần', result: 'Đổi hạt khác', color: plain, note: 'Mới là hạt thì chưa có gì để mất: không trừ WIS, không vào bộ sưu tập.', steps: [
      { screen: 'S3aa', tap: 1, text: 'Hạt đã héo 2 lần.', then: 'Bỏ cuộc thật' }, { screen: 'S3ab', tap: 1, text: 'Mầm khô đứng đó, không tụt về hạt.', then: 'Bắt đầu' }, { screen: 'S3o', text: 'Hạt khác, đếm héo từ 0.' }] },
    { ref: ['hunt', 'ui/focus/climate.ts · huntAt'], title: '14 · Săn một cảnh hiếm', result: 'Hên mới gặp', color: plain, note: 'Đủ điều kiện rồi mới quay số, mỗi 15 phút một lần. Không trúng thì thẻ mang thời tiết lúc đó. Bỏ cuộc thì cảnh đã gặp cũng mất.', steps: [
      { screen: 'S3i', text: 'Chọn vùng: mỗi nơi có cảnh riêng. Cực quang chỉ có ở Hồ Inari, bão cát chỉ có ở sa mạc và thảo nguyên.', then: 'Phiên 90 phút, sau 21 giờ' }, { screen: 'S3k', text: 'Trời quang, tối hẳn. Phút 60 trúng số: cực quang hiện ra, có nhãn Sử thi.', then: 'Đủ giờ, cây đủ phút' }, { screen: 'S13b', text: 'Cảnh hiếm nhất mà cây đã gặp thành tranh của thẻ.' }] },
    { ref: ['cards', 'ui/trees/cards.ts · cardLink', 'ui/trees/tree-card.tsx'], title: '15 · Khoe thẻ', result: 'Thẻ vẫn của mình', color: good, note: 'Cả thẻ nằm trong link, không cần tài khoản. Lưu ảnh thì ra một file PNG.', steps: [
      { screen: 'S13', tap: 1, text: 'Thẻ xếp theo vùng. Ô tối là cảnh còn thiếu.', then: 'Chạm thẻ' }, { screen: 'S13a', tap: 2, text: 'Thẻ sống: gió, mây, hoa rơi.', then: 'Khoe bạn bè' }, { card: 'Gửi link\ncho bạn', sub: '…/#card-…', text: 'Gửi qua app nào cũng được.', then: 'Bạn mở link' }, { screen: 'S13e', text: 'Bạn thấy đúng thẻ đó, cũng chuyển động.' }] },
    { ref: ['cards', 'store/cards.ts · giveCard', 'server/internal/api/cards.go'], title: '16 · Tặng thẻ', result: 'Thẻ đổi chủ', color: plain, note: 'Cần đăng nhập và cùng nhóm bạn. Máy chủ giữ mỗi mã một chủ, nên một thẻ không tặng được hai lần.', steps: [
      { screen: 'S13a', tap: 3, text: 'Thẻ của Kai.', then: 'Tặng thẻ, chọn Lan' }, { screen: 'S13d', tap: 1, text: 'Hỏi lại một lần.', then: 'Tặng cho Lan' }, { card: 'App của\nLan', sub: 'lần mở tới', text: 'Thẻ nằm trong bộ sưu tập của Lan. Mã giữ nguyên, chữ ký đổi thành Lan.' }] },
  ],
};

export const growth = {
  title: 'Cây lớn lên thế nào', note: 'Ví dụ cây sồi, cần 390 phút. Các giai đoạn nối liền nhau, không nhảy hình.',
  steps: [
    { screen: 'G0', text: 'Hạt giống\n0%' }, { screen: 'G1', text: 'Nảy mầm\ntừ 4% (16 phút)' }, { screen: 'G2', text: 'Cây non\ntừ 16% (63 phút)\nHiện màu lá' }, { screen: 'G3', text: 'Ra nhánh\ntừ 36% (141 phút)\nHiện dáng hiếm' }, { screen: 'G4', text: 'Sum suê\ntừ 64% (250 phút)\nHiện điều kỳ diệu' }, { screen: 'G5', text: 'Trưởng thành\n100% (390 phút)\nThành thẻ' },
  ],
};
