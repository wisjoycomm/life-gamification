// The two pages that explain the rules of a Focus session: every state, and what happens in each case, step by step.
// The rules are in web/src/store/focus.ts. When they change, change the words here too.

const good = '15803D', bad = 'B91C1C', plain = '3730A3';

/** Cards on a grid. `from`, `to`: to the card beside it. The other kinds of arrow are drawn in draw-states-and-cases.mjs. */
export const states = {
  name: 'A · Trạng thái của game', title: 'Vườn tập trung · Các trạng thái', note: 'Mỗi ảnh là app thật ở trạng thái đó. Mũi tên là điều làm nó đổi. Xanh lá: tốt cho cây. Đỏ: cây mất gì đó. Tím: bình thường.',
  cards: [
    { id: 'idle', screen: 'S3', column: 0, row: 0, title: '1 · Chưa chạy', text: 'Chọn việc và số phút. Cây đứng yên, không mất gì.' },
    { id: 'run', screen: 'S3a', column: 1, row: 0, title: '2 · Đang tập trung', text: 'Đồng hồ chạy lùi, cây lớn dần theo từng phút.' },
    { id: 'ready', screen: 'S3b', column: 2, row: 0, title: '3 · Hết giờ', text: 'Đủ giờ rồi, chờ bấm Hoàn thành. Chờ bao lâu cũng được.' },
    { id: 'added', screen: 'S3c', column: 3, row: 0, title: '4 · Đã cộng phút', text: 'Phút vào cây, XP vào chỉ số. Sẵn sàng cho phiên kế.' },
    { id: 'grown', screen: 'S3d', column: 4, row: 0, title: '5 · Cây trưởng thành', text: 'Cây vào bộ sưu tập. Hạt mới nhận phần phút thừa.' },
    { id: 'hold', screen: 'S3f', column: 1, row: 1, title: '6 · Đang bỏ cuộc', text: 'Đồng hồ dừng, cây héo dần. Có 15 giây để đổi ý.' },
    { id: 'withered', screen: 'S3g', column: 2, row: 1, title: '7 · Cây héo', text: 'Phút cũ của cây còn nguyên. Phút của phiên này mất.' },
    { id: 'dead', screen: 'S3l', column: 3, row: 1, title: '8 · Cây chết', text: 'Mất hết phút của cây. Có thể mất 0,1 WIS (xem bảng số).' },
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
    { down: ['ready', 'withered'], shift: 50, text: 'Bấm Bỏ cuộc ⚠1', color: bad },
    { over: ['added', 'run'], and: 'grown', text: 'Bấm Bắt đầu: phiên tiếp theo', color: plain },
    { under: ['withered', 'run'], and: 'dead', text: 'Bấm Bắt đầu: cây héo hồi lại dần trong 5 phút. Cây chết thì thay bằng hạt mới.', color: good },
    { back: ['hold', 'run'], text: 'Bấm Trồng cây mới, rồi Vẫn trồng mới: cây này chết ngay, phiên mới chạy luôn', color: bad },
  ],
  tables: [
    {
      title: 'Trong mỗi trạng thái', widths: [210, 330, 260, 330, 470, 330], head: ['Trạng thái', 'Màn hình nói gì', 'Đồng hồ', 'Cây', 'Bấm được gì, và đi đâu', 'Tự xảy ra'],
      rows: [
        ['1 · Chưa chạy', 'Tên cây, và phiên này sẽ tới giai đoạn nào', 'Số phút đang chọn', 'Đứng yên', 'Bắt đầu → 2. Bộ sưu tập, Hạt giống, Vùng đất, Thời tiết, Âm thanh', 'Không có gì'],
        ['2 · Đang tập trung', 'Còn bao nhiêu phút tới giai đoạn sau. Chữ mờ dần để chỉ còn vườn', 'Chạy lùi', 'Lớn dần. Cây đang héo thì hồi lại trong 5 phút đầu', 'Bỏ cuộc → 6. Thời tiết. Thanh tab ẩn đi', 'Đủ giờ → 3. Rời app quá 25 giây → 7'],
        ['3 · Hết giờ', '"Hết giờ"', '00:00', 'Khỏe', 'Ghi một dòng (không bắt buộc), Hoàn thành → 4 hoặc 5. Bỏ cuộc → 7 ⚠1', 'Không có gì, chờ mãi được'],
        ['4 · Đã cộng phút', '"+30p", rồi giai đoạn kế tiếp', 'Số phút đang chọn', 'Lớn thêm đúng số phút của phiên', 'Như trạng thái 1', 'Không có gì'],
        ['5 · Cây trưởng thành', 'Tên hạt tiếp theo. Dấu báo ở Bộ sưu tập, và ở Vùng đất nếu có đất mới', 'Số phút đang chọn', 'Cây lớn đứng đó tới phiên sau', 'Như trạng thái 1. Bắt đầu → 2 với hạt mới', 'Không có gì'],
        ['6 · Đang bỏ cuộc', '"Cây đang héo dần", hoặc "Cây đang chết dần" nếu đã héo 2 lần', 'Dừng. Nút Tiếp tục đếm 15 giây', 'Héo từng chút, hết 15 giây là héo hẳn', 'Tiếp tục → 2. Trồng cây mới → hỏi lại → 2 với cây mới. Bỏ cuộc → 7', 'Hết 15 giây → 7. Rời app thì 15 giây vẫn chạy'],
        ['7 · Cây héo', '"Héo 1/3 lần · bắt đầu để cứu cây"', 'Số phút đang chọn', 'Khô lá, giữ nguyên phút cũ', 'Như trạng thái 1. Bắt đầu → 2, cây hồi lại dần', 'Không có gì, để bao lâu cũng không héo thêm'],
        ['8 · Cây chết', '"Đã lưu vào bộ sưu tập · −0,1 WIS"', 'Số phút đang chọn', 'Cây khô đứng đó tới phiên sau', 'Như trạng thái 1. Bắt đầu → 2 với hạt mới', 'Không có gì'],
      ],
    },
    {
      title: 'Các con số của luật', widths: [430, 420, 1080], head: ['Việc', 'Số', 'Nghĩa là'],
      rows: [
        ['Độ dài phiên', '15 · 30 · 45 · 60 · 90 phút', 'Mặc định 30. Mỗi phút cho 4 XP vào một chỉ số, tới giới hạn của ngày.'],
        ['Rời app', '25 giây', 'Về trước 25 giây thì không sao. Nếu giờ hết trong lúc rời dưới 25 giây thì vẫn tính là xong.'],
        ['Đổi ý khi bỏ cuộc', '15 giây cho cả phiên', 'Lần đầu dùng 8 giây thì lần sau chỉ còn 7.'],
        ['Số lần héo của một cây', '3 lần là chết', 'Đếm theo từng cây. Làm xong phiên thì cây khỏe lại, nhưng số lần đã đếm vẫn giữ ⚠2.'],
        ['Cây chết thì trừ', '0,1 WIS', 'Tối đa một lần mỗi ngày, và không bao giờ làm tụt cấp hay hạng. Người mới ở mức thấp nhất nên không bị trừ.'],
        ['Cây cần bao nhiêu phút', 'Hoa 210 · Quả 270 · Liễu 300 · Thông 330 · Sồi 390', 'Phút thừa của phiên cuối chuyển sang hạt sau.'],
        ['Giọt sương', '1 phút cây lớn = 1 giọt', 'Dùng mua vùng đất: 200 giọt, mỗi lần sau thêm 100, cao nhất 800. Cây chết thì mất luôn giọt sương của nó.'],
        ['Loại đất tự mở', 'Đồi cỏ 0 · Hồ nước 1 · Vườn Zen 3 · Bãi biển 5 · Vách đá 8 cây', 'Tính theo số cây đã trưởng thành. Cây chết không tính.'],
      ],
    },
    {
      title: '⚠ Chỗ cần bạn quyết', widths: [60, 820, 1050], head: ['', 'Bây giờ code đang làm thế này', 'Tôi đề xuất'],
      rows: [
        ['1', 'Đã ngồi đủ giờ mà bấm Bỏ cuộc ở màn Hết giờ: mất cả phiên ngay, không có 15 giây, và tính một lần héo.', 'Bỏ nút Bỏ cuộc ở màn này. Người chơi đã làm xong rồi, không có gì để bỏ.'],
        ['2', 'Số lần héo không bao giờ giảm. Héo 2 lần lúc cây còn nhỏ thì cả đời cây chỉ còn một mạng.', 'Cứ 3 phiên làm xong liên tiếp thì xóa một lần héo. Cố gắng được đền đáp.'],
        ['3', 'Bấm nhầm Bắt đầu, hoặc chọn nhầm số phút, rồi bỏ ngay: vẫn tính một lần héo.', 'Trong 10 giây đầu của phiên, Bỏ cuộc chỉ là hủy, không mất gì.'],
        ['4', 'Hạt chưa có phút nào mà héo 3 lần cũng chết, vào bộ sưu tập và có thể trừ WIS.', 'Hạt trống thì chỉ thay hạt khác, không trừ WIS, không vào bộ sưu tập.'],
        ['5', 'Máy sập hoặc hết pin, app không kịp ghi là đã rời: mở lại sau khi hết giờ thì phiên vẫn tính là xong.', 'Giữ nguyên. Không phạt người chơi vì máy hỏng.'],
      ],
    },
  ],
};

/** `tap`: the number of the button in `press` of that screen. `then`: what leads to the next picture. */
export const cases = {
  name: 'B · Từng trường hợp', title: 'Vườn tập trung · Từng trường hợp', note: 'Mỗi hàng là một câu chuyện, đọc từ trái sang phải. Khung màu trên ảnh là nút được bấm. Dòng dưới ảnh là điều xảy ra với cây.',
  rows: [
    { title: '1 · Lần đầu mở app', result: 'Tốt', color: good, note: 'Vào vườn chỉ với một lần bấm. Phiên đầu tiên có thêm lời dặn đừng rời app.', steps: [
      { screen: 'S0', tap: 1, text: 'Có thể nhập tên, có thể bỏ qua.', then: 'Bỏ qua, vào luôn' }, { screen: 'S3t', tap: 1, text: 'Một hạt giống, và mức 30 phút chọn sẵn.', then: 'Bắt đầu' }, { screen: 'S3u', text: 'Lời dặn: rời 25 giây là cây héo.' }] },
    { title: '2 · Làm xong một phiên', result: 'Tốt', color: good, note: 'Đường chính, sẽ lặp lại nhiều nhất.', steps: [
      { screen: 'S3', tap: 1, text: 'Cây có 150 phút.', then: 'Bắt đầu, 30 phút' }, { screen: 'S3a', text: 'Cây lớn dần theo giờ.', then: 'Đủ 30 phút' }, { screen: 'S3b', tap: 1, text: 'Chờ bấm. Ghi một dòng nếu muốn.', then: 'Hoàn thành' }, { screen: 'S3c', text: 'Cây có 180 phút. +120 XP (tới giới hạn của ngày), +30 giọt sương.' }] },
    { title: '3 · Cây lớn xong', result: 'Tốt', color: good, note: 'Cây cần 270 phút, đang có 250, làm thêm phiên 30 phút: 20 phút cho cây này, 10 phút thừa cho hạt sau.', steps: [
      { screen: 'S3x', tap: 1, text: 'Phiên cuối của cây.', then: 'Hoàn thành' }, { screen: 'S3d', tap: 2, text: 'Cây vào bộ sưu tập. Đủ 3 cây nên mở loại đất mới.', then: 'Bấm Vùng đất' }, { screen: 'S3i', text: 'Xem đất đã mở, chọn nơi trồng.' }] },
    { title: '4 · Bấm Bỏ cuộc rồi đổi ý', result: 'Không mất gì', color: good, note: 'Kịp bấm Tiếp tục trong 15 giây thì phiên chạy tiếp từ chỗ dừng.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 1, text: 'Đồng hồ dừng. Cây héo dần.', then: 'Tiếp tục' }, { screen: 'S3m', text: 'Cây hồi lại dần. Không tính là héo.', then: 'Đủ giờ' }, { screen: 'S3b', text: 'Phiên vẫn được tính trọn.' }] },
    { title: '5 · Bỏ cuộc thật', result: 'Một lần héo', color: bad, note: 'Bấm Bỏ cuộc lần nữa, hoặc để hết 15 giây mà không chọn.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 3, text: 'Còn 15 giây để đổi ý.', then: 'Bỏ cuộc lần nữa, hoặc hết 15 giây' }, { screen: 'S3g', text: 'Héo 1/3. Còn đủ 150 phút cũ, phút của phiên này mất.' }] },
    { title: '6 · Cứu cây héo', result: 'Cây khỏe lại', color: good, note: 'Chỉ cần làm một phiên nữa. Nhưng app vẫn nhớ cây này đã héo một lần (⚠2).', steps: [
      { screen: 'S3g', tap: 1, text: 'Héo 1/3.', then: 'Bắt đầu' }, { screen: 'S3m', text: 'Lá xanh mọc lại dần, xong trong 5 phút.', then: 'Đủ giờ, Hoàn thành' }, { screen: 'S3c', text: 'Khỏe và lớn thêm. Vẫn nhớ 1/3.' }] },
    { title: '7 · Bỏ cây này, trồng cây mới', result: 'Cây chết', color: bad, note: 'Dành cho lúc không thích cây này nữa. App hỏi lại một lần và nói rõ cái giá. 15 giây vẫn chạy trong lúc hỏi.', steps: [
      { screen: 'S3a', tap: 1, text: 'Cây đang lớn.', then: 'Bỏ cuộc' }, { screen: 'S3f', tap: 2, text: 'Còn 15 giây để chọn.', then: 'Trồng cây mới' }, { screen: 'S3n', tap: 1, text: 'Nói rõ cái giá: mất 150 phút. Nếu bị trừ WIS thì cũng ghi ở đây.', then: 'Vẫn trồng mới' }, { screen: 'S3o', text: 'Hạt mới, phiên mới chạy ngay. Cây cũ nằm trong Bộ sưu tập, mục cây chết.' }] },
    { title: '8 · Rời app một chút', result: 'Không mất gì', color: good, note: 'Xem tin nhắn rồi quay lại trước 25 giây. Khóa màn hình cũng tính là rời app.', steps: [
      { screen: 'S3a', text: 'Cây đang lớn.', then: 'Mở app khác' }, { card: 'Đang ở\napp khác', sub: 'dưới 25 giây', text: 'Đồng hồ vẫn chạy.', then: 'Quay lại' }, { screen: 'S3a', text: 'Không có gì xảy ra. Lần rời sau lại có 25 giây mới.' }] },
    { title: '9 · Rời app quá 25 giây', result: 'Một lần héo', color: bad, note: 'Không có 15 giây đổi ý: quay lại thì cây đã héo rồi.', steps: [
      { screen: 'S3a', text: 'Cây đang lớn.', then: 'Mở app khác' }, { card: 'Đang ở\napp khác', sub: 'quá 25 giây', text: 'Phiên bị hủy.', then: 'Quay lại' }, { screen: 'S3g', text: 'Héo 1/3. Cũng giống như bỏ cuộc thật.' }] },
    { title: '10 · Hết giờ đúng lúc đang rời app', result: 'Tốt', color: good, note: 'Rời app trong 25 giây cuối của phiên thì giờ hết trước khi bị tính là bỏ. Quay lại lúc nào cũng được.', steps: [
      { screen: 'S3y', text: 'Phiên sắp xong.', then: 'Mở app khác lúc còn dưới 25 giây' }, { card: 'Đang ở\napp khác', sub: 'bao lâu cũng được', text: 'Giờ hết trong lúc này.', then: 'Quay lại' }, { screen: 'S3b', text: 'Phiên tính là xong. Bấm Hoàn thành.' }] },
    { title: '11 · Héo lần thứ ba', result: 'Cây chết', color: bad, note: 'Bỏ cuộc hay rời app đều tính chung. App báo trước cả khi bắt đầu lẫn khi bấm Bỏ cuộc.', steps: [
      { screen: 'S3p', tap: 1, text: 'Đã héo 2/3.', then: 'Bắt đầu' }, { screen: 'S3q', tap: 1, text: 'Lời báo: héo lần nữa là cây chết.', then: 'Bỏ cuộc' }, { screen: 'S3r', tap: 3, text: 'Cây đang chết dần. Vẫn còn 15 giây để cứu.', then: 'Bỏ cuộc lần nữa, hoặc hết 15 giây' }, { screen: 'S3l', tap: 1, text: 'Mất hết phút của cây, có thể −0,1 WIS. Cây khô vào bộ sưu tập.', then: 'Bắt đầu' }, { screen: 'S3o', text: 'Trồng lại từ hạt mới, đếm héo từ 0.' }] },
    { title: '12 · Đã hết giờ mà bấm Bỏ cuộc  ⚠1', result: 'Một lần héo', color: bad, note: 'Chỗ này chưa hợp lý: đã ngồi đủ giờ nhưng mất trắng, và không có 15 giây để đổi ý.', steps: [
      { screen: 'S3b', tap: 2, text: 'Đã đủ 30 phút.', then: 'Bỏ cuộc' }, { screen: 'S3g', text: 'Mất cả 30 phút, cây héo.' }] },
  ],
};

export const growth = {
  title: 'Cây lớn lên thế nào', note: 'Ví dụ cây sồi, cần 390 phút. Các giai đoạn nối liền nhau, không nhảy hình.',
  steps: [
    { screen: 'G0', text: 'Hạt giống\n0%' }, { screen: 'G1', text: 'Nảy mầm\ntừ 4% (16 phút)' }, { screen: 'G2', text: 'Cây non\ntừ 16% (63 phút)\nHiện màu lá' }, { screen: 'G3', text: 'Ra nhánh\ntừ 36% (141 phút)\nHiện dáng hiếm' }, { screen: 'G4', text: 'Sum suê\ntừ 64% (250 phút)\nHiện điều kỳ diệu' }, { screen: 'G5', text: 'Trưởng thành\n100% (390 phút)\nVào bộ sưu tập' },
  ],
};
