# App điện thoại (Android và iPhone): kế hoạch

Trạng thái: **đang làm chặng 1.** Code của app Android đã có trong `mobile/`, chưa chạy thử trên điện thoại thật. Các việc cụ thể nằm trong [`PLAN.md`](../PLAN.md), từ T-101.

## 1. Cách làm
Giữ một bộ code. App web hiện tại được đóng gói vào app native bằng **Capacitor 9**. Phần web không làm được thì viết native: Kotlin cho Android, Swift cho iPhone. Không viết lại Vườn, vì phần đó là PixiJS và chạy được trong khung web của app.

`npm run build:app` trong `web/` dựng app web thành file tĩnh ở `web/out-app/` (khoảng 3 MB), không cần máy chủ. Lệnh này ghi đè `web/.next`, nên chạy lại `npm run build` trước khi `npm start` bản web. Khác với bản web:
- không có service worker và `proxy.ts`; quy tắc CSP nằm ngay trong trang;
- chưa có tài khoản, nên ẩn các phần cần tài khoản: đăng nhập, nhắc mỗi ngày, AI, nhóm bạn. Mở Kho bằng vân tay của web cũng ẩn;
- lưu file bằng bảng chia sẻ của máy, vì app không có mục tải xuống.

**Cài thử:** mỗi lần đẩy code đổi `web/` hoặc `mobile/`, GitHub Actions (`.github/workflows/android.yml`) dựng một file APK. Vào Actions → Android → lần chạy mới nhất → Artifacts → `lifeos-android-test`, giải nén rồi cài. Đây là bản thử, ký bằng khóa tạm giữ trong bộ nhớ đệm của Actions. Khóa này có thể đổi. Khi đó máy không cho cài đè: phải lưu bản sao lưu, xóa app rồi cài lại. Khóa cố định làm ở chặng 4. Bản thử có nút `DEV` để tua phiên, tua tuổi cây, làm cây héo và gọi chim (`NEXT_PUBLIC_LIFEOS_CHEATS`, `web/src/config/cheats.ts`). Bản phát hành phải bỏ biến này.

**Dựng tại máy:** cần Node 24 và Android SDK. Chạy `npm ci` trong `web/` và `mobile/`, rồi `npm run apk` trong `mobile/`.

## 2. Người dùng được gì

| Tính năng | Android | iPhone |
|---|---|---|
| Hết giờ thì reo như báo thức | Báo thức đúng giờ + thông báo ưu tiên cao | AlarmKit (iOS 26 trở lên), reo cả khi im lặng. Máy cũ hơn: thông báo thường |
| Đồng hồ ở màn hình khóa | Thông báo đếm ngược trong suốt phiên | Màn hình khóa và Dynamic Island |
| Khóa màn hình **không** làm héo cây | Làm được | Apple không có cách chính thức để phân biệt khóa máy với rời app. Phải thử (T-114) |
| Widget cái cây | Có | Có |
| Biết đang mở app khác | Có, sau khi người dùng bật quyền "Truy cập dữ liệu sử dụng" | Không biết tên app. Thay bằng: người dùng chọn app, và app đó bị chặn trong phiên |
| Nhắc hiện đè lên app khác | Có, sau khi người dùng bật quyền | Không có. Thay bằng thông báo |

Quy tắc trên Android: tắt màn hình, nghe điện thoại và các app người dùng cho phép không tính là rời. Mở app khác quá 25 giây thì cây héo, như trên web.

Quyền được xin đúng lúc cần, kèm một câu giải thích. Từ chối quyền nào thì chỉ mất tính năng đó. Danh sách app đang mở chỉ được xét trên máy, không lưu và không gửi đi.

## 3. Bốn chặng

**Chặng 1. App Android chạy được.** Đóng gói, dữ liệu không bị mất, có file APK để cài thử. Xong khi: tắt mạng vẫn mở được app, trồng cây, tắt hẳn app rồi mở lại còn nguyên.

**Chặng 2. Phiên tập trung kiểu native trên Android.** Báo thức, thông báo đếm ngược, không héo khi khóa máy, nhận ra app khác, nhắc hiện đè, widget. Xong khi: đủ bảng ở mục 2, cột Android, trên máy thật.

**Chặng 3. iPhone.** Cùng app, thêm AlarmKit và widget. Chặn app làm sau cùng vì phải chờ Apple cấp quyền. Xong khi: cài được qua TestFlight.

**Chặng 4. Tài khoản và lên cửa hàng.** Đăng nhập, đồng bộ, chơi chung nhóm trong app; trang quyền riêng tư; gửi duyệt.

Android đi trước vì cả bốn điều ở mục 2 đều làm được ở đó, và file APK cài thẳng được, chưa cần cửa hàng.

## 4. Chỗ khó

| Chỗ khó | Vì sao | Cách xử lý |
|---|---|---|
| Mất dữ liệu | Hệ điều hành có thể xóa `localStorage` và (ít nhất trên iPhone) IndexedDB khi máy hết chỗ ([Capacitor](https://capacitorjs.com/docs/guides/storage)). Vườn đang nằm trong `localStorage` | Đã làm (`web/src/store/safe-copy.ts`): app tự ghi bản sao lưu ra hai file luân phiên, 2 giây sau mỗi thay đổi và khi app bị ẩn. Khi kho trống thì đọc lại bản mới nhất |
| Chuyển vườn từ web sang app | Vườn không nằm trên máy chủ, đăng nhập cũng không mang theo | Dùng file sao lưu: Cài đặt → Dữ liệu trên web, rồi khôi phục trong app |
| Đăng nhập | App không cùng địa chỉ với máy chủ, nên cookie và WebSocket hiện tại không dùng thẳng được | Gọi API qua phần native. WebSocket của nhóm dùng vé vào một lần. Để ở chặng 4, bản đầu dùng không cần tài khoản |
| Máy chủ công khai | Máy chủ hiện tự chạy tại nhà, app cần một địa chỉ HTTPS cố định | Cần quyết định trước chặng 4 |
| Mở Kho bằng vân tay | WebAuthn gắn với địa chỉ web | Mật khẩu vẫn dùng được. Vân tay kiểu native làm sau |
| Apple từ chối app chỉ bọc web | [Quy định 4.2](https://developer.apple.com/app-store/review/guidelines/) | Gửi duyệt khi đã có báo thức và widget |
| Quyền chặn app trên iPhone | Apple cấp riêng cho từng app, có người chờ [nhiều tháng](https://developer.apple.com/forums/tags/family-controls?page=2) | Xin ngay khi có tài khoản Apple. Không để việc khác phụ thuộc vào nó |
| Giấy phép AGPLv3 | Có thể mâu thuẫn với điều khoản của App Store (theo hiểu biết chung, chưa hỏi người chuyên môn) | Chủ mã nguồn xem lại trước khi gửi duyệt, nhất là khi có code của người khác |
| Pin và độ mượt | Chưa đo Vườn trong khung web của điện thoại thật | Đo ngay khi có APK đầu tiên, trước khi làm chặng 2 |

## 5. Cần chuẩn bị

- **Android:** một điện thoại để thử. Dựng APK trên GitHub Actions. Capacitor 9 cần Node 24 và Android Studio 2026.1.4 nếu dựng tại máy ([yêu cầu](https://capacitorjs.com/docs/main/reference/support-policy)).
- **iPhone:** Xcode 27 trên máy Mac (hoặc máy macOS của GitHub Actions), một iPhone chạy iOS 26, và Apple Developer Program [99 USD một năm](https://developer.apple.com/help/account/membership/program-enrollment/).
- **Google Play:** tài khoản cá nhân mới phải thử kín với [12 người trong 14 ngày liên tục](https://support.google.com/googleplay/android-developer/answer/14151465) trước khi phát hành.

## 6. Cấu trúc code

```text
mobile/                  # dự án Capacitor: cấu hình, android/, ios/
  android/ …             # Kotlin: báo thức, thông báo phiên, nhận app khác, widget
  ios/ …                 # Swift: AlarmKit, widget, chặn app
web/src/platform/        # một cửa để phần web gọi native; trên web thì không làm gì
```

- Quy tắc cây lớn, héo và giờ của phiên vẫn chỉ nằm ở `web/src/store/focus.ts`. Phần native không tính lại: nó báo thức theo giờ kết thúc, và trả lời câu hỏi "người dùng đã thật sự rời đi từ lúc nào".
- Widget không tự vẽ cây. Phần web lưu ảnh cây hiện tại, widget chỉ hiện ảnh đó.
- Bản web không đổi: vẫn cài được như PWA, và không tải thêm code của Capacitor.
- Dùng plugin chính thức của Capacitor cho việc thường (vòng đời app, file, chia sẻ, thông báo). Báo thức, widget và nhận app khác thì tự viết, để không phụ thuộc plugin bên thứ ba ở phần cốt lõi.
