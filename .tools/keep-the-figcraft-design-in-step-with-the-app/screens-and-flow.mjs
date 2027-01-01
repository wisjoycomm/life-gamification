// What is in the design file: every screen, how one gets there, and where it stands on the board.
// `fine`: the garden is drawn with more detail, because the tree is still small. `after`: what is done in the app before the screen is read. `press`: what leads on from it, marked with a number.

const now = () => Date.now();
const tree = (grown, more = {}) => ({ seed: 7, species: 'oak', variantIndex: 1, grownMinutes: grown, targetMinutes: 390, sessions: [{ at: 1, minutes: 50, note: '' }], ...more });
const forest = (count) => ['blossom', 'pine', 'fruit', 'willow', 'oak', 'blossom', 'pine'].slice(0, count).map((species, i) => ({ seed: 100 + i * 37, species, variantIndex: i % 3, grownMinutes: 300, targetMinutes: 300, completedAt: Date.UTC(2026, 10, 2 + i * 6) }));
/** The clock of the pictures: draw-the-running-app-into-the-design-file.mjs sets it to this time, ten in the morning in Vietnam. */
const clock = Date.UTC(2027, 0, 4, 3);
const running = (left) => ({ id: 'one', status: 'running', endsAt: clock + left * 60_000 });
const lost = [{ status: 'withered' }], pine = { ...tree(0, { sessions: [] }), species: 'pine', seed: 12, targetMinutes: 330 };
const giveUp = async (page) => { await page.locator('.focus-abandon').click(); await page.waitForTimeout(3000); };
const open = (panel) => async (page) => { await page.locator(`[data-opens=${panel}]`).click(); };

/** The first session is over and waits for the last button. */
/** Reading a screen takes longer than the film, so nothing that waits for its time comes any more. */
const holdTheFilm = () => { for (let timer = window.setTimeout(() => {}); timer > 0; timer -= 1) window.clearTimeout(timer); };
const firstDone = { introduced: false, history: [], forest: [], activeTree: tree(0, { sessions: [] }), session: { status: 'ready' } };

export const screens = {
  S0: { name: 'Mở app lần đầu', view: 'focus', focus: { history: [], forest: [], activeTree: tree(0, { sessions: [] }) }, press: ['.focus-start'] },
  S0a: { name: 'Phim sau phiên đầu', view: 'focus', focus: firstDone, after: async (page) => { await page.locator('.focus-controls button[type=submit]').click(); await page.locator('.film-skip').waitFor(); await page.waitForTimeout(2500); await page.evaluate(holdTheFilm); } },
  S0b: { name: 'SOUL hỏi một điều', view: 'focus', focus: firstDone, after: async (page) => { await page.locator('.focus-controls button[type=submit]').click(); await page.locator('.film-skip').click(); await page.locator('.film-why').waitFor(); await page.waitForTimeout(800); }, press: ['.film-field button', '.film-close'] },
  S3: { name: 'Vườn', view: 'focus', focus: { activeTree: tree(150), forest: forest(7) }, press: ['.focus-start', '.focus-kind', '.focus-tools a[href="#trees"]', '[data-opens=places]'] },
  S3a: { name: 'Đang tập trung', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), history: lost, session: running(29) }, press: ['.focus-abandon'] },
  S3b: { name: 'Hết giờ', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), session: { status: 'ready', remaining: 0 } }, press: ['.focus-controls button[type=submit]'] },
  S3c: { name: 'Vừa cộng phút', view: 'focus', focus: () => ({ activeTree: tree(180, { sessions: [{ at: now(), minutes: 30, note: '' }] }), forest: forest(7) }) },
  S3d: { name: 'Cây trưởng thành', view: 'focus', focus: () => { const grown = forest(3); return { activeTree: { ...tree(20), species: 'willow', seed: 12 }, forest: grown, justMatured: grown[2], kept: [] }; }, press: ['.focus-tools a[href="#trees"]', '[data-opens=places]'] },
  S3e: { name: 'Chọn việc', view: 'focus', focus: { activeTree: tree(150), forest: forest(7) }, after: async (page) => { await page.locator('.focus-kind').click(); } },
  S3f: { name: 'Bỏ cuộc, còn 15 giây', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), session: running(29) }, after: giveUp, press: ['.focus-resume', '.focus-replant', '.focus-abandon'] },
  S3g: { name: 'Cây héo', view: 'focus', focus: { activeTree: tree(150, { withered: true, withers: 1 }), forest: forest(7), history: [{ status: 'withered' }] }, press: ['.focus-start'] },
  S3l: { name: 'Cây đã chết', view: 'focus', fine: true, focus: () => { const died = { ...tree(150), completedAt: now() }; return { activeTree: { ...tree(0), species: 'willow', seed: 12 }, forest: forest(7), dead: [died], justDied: { ...died, wis: true }, history: [{ status: 'withered' }] }; }, press: ['.focus-start', '.focus-tools a[href="#trees"]'] },
  S3h: { name: 'Hạt giống', view: 'focus', premium: true, focus: { activeTree: tree(150), forest: forest(7) }, after: open('seeds') },
  S3i: { name: 'Vùng đất', view: 'focus', focus: { activeTree: tree(150), forest: forest(7) }, after: open('places'), press: ['.focus-places .focus-start'] },
  S3j: { name: 'Tìm vùng đất mới', view: 'focus', focus: { activeTree: tree(150), forest: forest(7) }, after: async (page) => { await open('places')(page); await page.locator('.focus-places .focus-start').click(); } },
  // Only for the page with the cases (states-and-cases.mjs).
  S3m: { name: 'Cây đang hồi lại', view: 'focus', focus: { activeTree: tree(150, { withered: true, withers: 1 }), forest: forest(7), history: lost, session: running(28) } },
  S3n: { name: 'Hỏi lại trước khi trồng cây mới', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), history: lost, session: running(20) }, after: async (page) => { await giveUp(page); await page.locator('.focus-replant').click(); }, press: ['.focus-replant'] },
  S3o: { name: 'Phiên mới với cây mới', view: 'focus', fine: true, focus: { activeTree: pine, forest: forest(7), history: lost, session: running(29.9) } },
  S3p: { name: 'Héo 2/3 lần', view: 'focus', focus: { activeTree: tree(150, { withered: true, withers: 2 }), forest: forest(7), history: lost }, press: ['.focus-start'] },
  S3q: { name: 'Mạng cuối', view: 'focus', focus: { activeTree: tree(150, { withers: 2 }), forest: forest(7), history: lost, session: running(20) }, press: ['.focus-abandon'] },
  S3r: { name: 'Cây đang chết dần', view: 'focus', focus: { activeTree: tree(150, { withers: 2 }), forest: forest(7), history: lost, session: running(20) }, after: giveUp, press: ['.focus-resume', '.focus-replant', '.focus-abandon'] },
  S3u: { name: 'Phiên đầu tiên', view: 'focus', fine: true, focus: { activeTree: pine, forest: [], history: [], session: running(29.9) } },
  S3x: { name: 'Hết giờ, cây sắp lớn', view: 'focus', focus: { activeTree: { ...forest(3)[2], grownMinutes: 250, targetMinutes: 270, sessions: [{ at: 1, minutes: 50, note: '' }] }, forest: forest(2), session: { status: 'ready' } }, press: ['.focus-controls button[type=submit]'] },
  S3y: { name: 'Sắp hết giờ', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), history: lost, session: running(0.42) } },
  S3v: { name: 'Vừa bấm Bắt đầu', view: 'focus', focus: { activeTree: tree(150), forest: forest(7), history: lost, session: running(29.95) }, press: ['.focus-abandon'] },
  S3w: { name: 'Cây cũ khô dần, phiên mới đã chạy', view: 'focus', fine: true, focus: () => { const died = { ...tree(150), completedAt: clock }; return { activeTree: pine, forest: forest(7), dead: [died], justDied: { ...died, wis: false }, history: lost, session: running(29.95) }; } },
  S3z: { name: 'Xóa một lần héo', view: 'focus', focus: () => ({ activeTree: tree(240, { withers: 0, healed: 0, sessions: [{ at: now(), minutes: 30, note: '' }] }), forest: forest(7), history: lost }) },
  S3aa: { name: 'Hạt sắp héo lần ba', view: 'focus', fine: true, focus: { activeTree: { ...pine, withers: 2 }, forest: forest(7), history: lost, session: running(10) }, press: ['.focus-abandon'] },
  S3ab: { name: 'Hạt chết', view: 'focus', fine: true, focus: () => ({ activeTree: { ...pine, species: 'willow', seed: 21, targetMinutes: 300 }, forest: forest(7), justDied: { ...pine, stood: 20, wis: false, completedAt: now() }, history: lost }), press: ['.focus-start'] },
  S14: { name: 'Free và Premium', view: 'premium', press: ['.premium-places button:last-child', 'a[href="#account"]'] },
  S14a: { name: 'Vườn của Premium', view: 'focus', premium: true, focus: { activeTree: tree(150, { variantIndex: 101 }), forest: forest(7), place: { biome: 'terraces', land: 3 }, bought: [{ biome: 'terraces', land: 3 }] }, press: ['[data-opens=seeds]', '[data-opens=places]', '[data-opens=air]'] },
  S14b: { name: 'Thời tiết và âm thanh', view: 'focus', premium: true, focus: { activeTree: tree(150), forest: forest(7) }, after: open('air') },
  S14c: { name: 'Vùng đất của Premium', view: 'focus', premium: true, focus: { activeTree: tree(150), forest: forest(7), place: { biome: 'bay', land: 2 }, bought: [{ biome: 'bay', land: 2 }] }, after: open('places') },
  G0: { name: 'Hạt giống', view: 'focus', fine: true, focus: { activeTree: tree(0), forest: [] } },
  G1: { name: 'Nảy mầm', view: 'focus', fine: true, focus: { activeTree: tree(22), forest: [] } },
  G2: { name: 'Cây non', view: 'focus', fine: true, focus: { activeTree: tree(80), forest: [] } },
  G3: { name: 'Ra nhánh', view: 'focus', fine: true, focus: { activeTree: tree(165), forest: [] } },
  G4: { name: 'Sum suê', view: 'focus', focus: { activeTree: tree(300), forest: [] } },
  G5: { name: 'Trưởng thành', view: 'focus', focus: () => { const grown = { ...tree(390), completedAt: now() }; return { activeTree: pine, forest: [grown], justMatured: grown, kept: [] }; } },
  S13: { name: 'Bộ sưu tập', view: 'trees', focus: { activeTree: tree(150), forest: forest(7) }, press: ['button.tree-card-button'] },
  S13a: { name: 'Xem một cây', view: 'trees', focus: { activeTree: tree(150), forest: forest(7) }, after: async (page) => { await page.locator('button.tree-card-button').first().click(); await page.locator('dialog[open]').waitFor(); await page.waitForTimeout(1500); } },
  S7: { name: 'SOUL', view: 'soul' },
  S9: { name: 'Báo cáo', view: 'reports' },
  S11: { name: 'Cài đặt', view: 'settings', press: ['a[href*="#plan"]', 'a[href*="#friends"]', 'a[href*="#premium"]'] },
  S2: { name: 'Kế hoạch', view: 'plan' },
  S5: { name: 'Bạn bè', view: 'friends' },
  S11a: { name: 'Hồ sơ và tài khoản', view: 'account' },
  S11e: { name: 'Ngôn ngữ', view: 'language' },
  S11f: { name: 'Sao lưu', view: 'backup' },
  S11b: { name: 'Cài đặt · Kho cá nhân', view: 'privacy', press: ['.paper-actions .ui-button'] },
  S11c: { name: 'Nhắc mỗi ngày', view: 'reminder' },
  S11d: { name: 'AI cho bài thi', view: 'ai' },
  S6: { name: 'Tạo mật khẩu', view: 'privacy', after: async (page) => { await page.getByRole('button', { name: 'Bật', exact: true }).click(); await page.locator('input[type=password]').waitFor(); } },
  S1: { name: 'Status', view: 'status' },
  S4: { name: 'Game Hub', view: 'hub' },
  S8: { name: 'Hồ sơ kỹ năng', view: 'prof' },
  S10: { name: 'Rank-Up', view: 'rankup' },
  D1: { name: 'Vườn', view: 'focus', wide: true, focus: { activeTree: tree(150), forest: forest(7) } },
  D2: { name: 'SOUL', view: 'soul', wide: true },
  D3: { name: 'Cài đặt', view: 'settings', wide: true },
};

/** Each row is a part of the way through the app, from left to right. `null` leaves a place free. */
export const pages = [
  {
    name: '01 · Luồng trên điện thoại', title: 'LifeOS RPG · Luồng của app', note: 'Vẽ từ app đang chạy, 390 × 844. Chấm số trên màn hình là chỗ bấm; mũi tên cùng số cho biết nó dẫn tới đâu.',
    rows: [
      { title: 'A · Một phiên tập trung', note: 'Đường chính. Mở app là vào thẳng Vườn.', screens: ['S3', 'S3a', 'S3b', 'S3c', 'S3d'] },
      { title: 'A1 · Lần đầu dùng', note: 'Không có màn chào. Xong phiên đầu thì cây lớn lên như một đoạn phim, rồi SOUL hỏi một mục tiêu. Chỉ một lần.', screens: ['S0', 'S0a', 'S0b'] },
      { title: 'B · Khi phiên bị gián đoạn, và việc của phiên', note: 'Bỏ cuộc thì cây héo dần, còn 15 giây để đổi ý. Héo 3 lần thì cây chết.', screens: [null, 'S3e', 'S3f', 'S3g', 'S3l'] },
      { title: 'C · Hàng nút ở dưới Vườn', note: 'Mỗi bảng mở ngay tại chỗ hàng nút. Đóng bằng × là về lại Vườn.', screens: [null, 'S3i', 'S3j', 'S13', 'S13a'], from: 'S3' },
      { title: 'D · Tab SOUL và tab Cài đặt', note: 'Ba tab: Vườn, SOUL, Cài đặt. Kế hoạch và Bạn bè nằm trong Cài đặt.', screens: ['S7', 'S9', 'S11', 'S2', 'S5'], from: 'tab' },
      { title: 'E · Các trang trong Cài đặt, khóa Kho', note: 'Mật khẩu là tùy chọn. Ai đã bật thì S6 cũng hiện trong SOUL và Bạn bè.', screens: ['S11a', 'S11e', 'S11c', 'S11d', 'S11b', 'S11f', 'S6'] },
      { title: 'F · Bản Premium', note: 'Các màn khác vẽ theo bản Miễn phí: hạt giống và thời tiết ngẫu nhiên. Premium có thêm hai nút trong Vườn. Chưa có giá, chưa có nút mua.', screens: ['S14', 'S14a', 'S3h', 'S14b', 'S14c'] },
    ],
    // [from, number of what is pressed or 0, to, words]
    arrows: [
      ['S0', 1, 'S0a', 'Xong phiên đầu'], ['S0a', 0, 'S0b', 'Hết phim'], ['S3', 1, 'S3a', 'Bắt đầu'], ['S3a', 0, 'S3b', 'Đủ giờ'], ['S3b', 1, 'S3c', 'Hoàn thành'], ['S3c', 0, 'S3d', 'Đủ phút'],
      ['S3', 2, 'S3e', 'Chọn việc'], ['S3a', 1, 'S3f', 'Bỏ cuộc'], ['S3f', 3, 'S3g', 'Hết 15 giây'], ['S3a', 0, 'S3g', 'Rời app quá 25 giây'], ['S3g', 0, 'S3l', 'Héo lần thứ 3'],
      ['S3i', 1, 'S3j', 'Tìm đất'], ['S13', 1, 'S13a', 'Chạm cây'], ['S11', 1, 'S2', 'Kế hoạch'], ['S14a', 1, 'S3h', 'Hạt giống'],
    ],
    // What leads to a screen from far away stands above it.
    ways: {
      S14: 'S11 ③ Premium', S14b: 'S14a ③ Thời tiết', S14c: 'S14a ② Vùng đất', S3i: 'S3 ④ Vùng đất', S13: 'S3 ③ Bộ sưu tập', S7: 'Tab SOUL', S9: 'Từ Kế hoạch: Xem Báo cáo', S11: 'Tab Cài đặt', S5: 'S11 ② Bạn bè',
      S3f: '① quay lại phiên · ② cây này chết, trồng cây mới · ③ héo luôn', S3g: '① Bắt đầu: cây hồi lại dần', S3b: 'Chỉ còn Hoàn thành', S3l: '① Trồng hạt mới · ② Bộ sưu tập giữ cây chết', S3d: '① Bộ sưu tập · ② Đất mới · Bắt đầu: trồng hạt tiếp', S3j: 'Mua bằng giọt sương', S3e: 'Chọn xong tự đóng',
      S11a: 'S11 · thẻ trên cùng', S11e: 'S11 · Ngôn ngữ', S11c: 'S11 · Nhắc mỗi ngày', S11d: 'S11 · AI cho bài thi', S11b: 'S11 · Kho cá nhân', S11f: 'S11 · Sao lưu', S6: 'S11b ① Bật', S0b: '① sao rơi cắm cờ trên đồi · ② bỏ qua',
    },
  },
  { name: '02 · Máy tính (1440 × 900)', title: 'Trên máy tính', note: 'Cùng ba tab và cùng luồng như điện thoại, chỉ rộng hơn. Không còn thanh bên.', rows: [{ screens: ['D1', 'D2', 'D3'] }], arrows: [], ways: {} },
  { name: '03 · Đang đóng băng', title: 'Màn hình đang đóng băng', note: 'Còn trong code nhưng không nút nào dẫn tới, chỉ mở được bằng địa chỉ. Duyệt: giữ, đưa lại, hay bỏ?', rows: [{ screens: ['S1', 'S4', 'S8', 'S10'] }], arrows: [], ways: { S1: '#status', S4: '#hub', S8: '#prof', S10: '#rankup' } },
];
