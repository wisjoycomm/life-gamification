# Vườn tập trung: luồng, logic và chỗ xem

File này nối ba phần với nhau. Cần gì thì mở phần đó:

| Phần | Trả lời câu hỏi | Ở đâu |
|---|---|---|
| **Docs** (file này) | App làm gì, theo thứ tự nào, vì sao, code nào làm | `.docs/focus-garden-flow.md` |
| **Figcraft** | Trông ra sao, bấm vào đâu, đi tới đâu | [`design/lifeos-rpg-screens.figcraft`](../design/lifeos-rpg-screens.figcraft) (tải về rồi mở) |
| **Sheet** | Mọi tỉ lệ, con số, danh sách loài, màu, thời tiết, vùng | [Vườn tập trung: tỉ lệ và chỉ số](https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF) (riêng tư, chủ sheet phải chia sẻ thì người khác mới mở được) |

Mã màn hình như `S3a` là tên màn trong Figcraft. Trang **01** của file đó xếp theo luồng, trang **A** là các trạng thái, trang **B** là 16 trường hợp từng bước. Con số gốc nằm trong code; sheet đọc từ code ra, app không đọc sheet ([đổi số thì làm gì](#change)).

<a id="flow"></a>
## 1. Luồng chính

```mermaid
flowchart LR
  S3["S3 · Vườn"] -->|Bắt đầu| S3a["S3a · Đang tập trung"]
  S3a -->|"mỗi 15 phút quay số"| S3k["S3k · Gặp cảnh hiếm"]
  S3a -->|Đủ giờ| S3b["S3b · Hết giờ"]
  S3k -->|Đủ giờ| S3b
  S3b -->|"Hoàn thành, cây chưa đủ phút"| S3c["S3c · Đã cộng phút"]
  S3b -->|"Hoàn thành, cây đủ phút"| S13b["S13b · Thẻ mới"]
  S13b -->|Đóng| S3d["S3d · Hạt mới"]
  S3c --> S3
  S3d --> S3
  S3a -->|Bỏ cuộc| S3f["S3f · Còn 15 giây"]
  S3f -->|Tiếp tục| S3a
  S3f -->|"Hết 15 giây"| S3g["S3g · Cây héo"]
  S3a -->|"Rời app quá 25 giây"| S3g
  S3g -->|Bắt đầu| S3a
  S3g -->|"Héo lần thứ 3"| S3l["S3l · Cây chết"]
```

| Bước | Luật | Figcraft | Code | Sheet |
|---|---|---|---|---|
| Bắt đầu | Chọn 15, 30, 45, 60 hoặc 90 phút. Trong 10 giây đầu nút là **Hủy**, không mất gì | `S3`, `S3v`; B·12 | [`toggle`](../web/src/store/focus.ts#L449-L463), [`canCancel`](../web/src/store/focus.ts#L186-L187) | [Luật] |
| Đang chạy | Cây lớn theo phút. Màn hình chỉ còn vườn, thỉnh thoảng có chim ghé | `S3a`; A·2 | [`focusRemaining`](../web/src/store/focus.ts#L173-L178) | [Giai đoạn lớn], [Chim ghé] |
| Hoàn thành | Mỗi phút cho 4 XP và 1 giọt sương. Phút thừa của cây đã lớn chuyển sang hạt sau | `S3b`, `S3c`; B·2 | [`complete`](../web/src/store/focus.ts#L495-L526) | [Luật] |
| Cây trưởng thành | Cây thành thẻ, thẻ mở ra ngay | `S13b`, `S3d`; B·3 | [`new-card.tsx`](../web/src/ui/trees/new-card.tsx), [`cardOf`](../web/src/ui/trees/cards.ts#L26-L29) | [Cây hiếm] |

Lần đầu dùng (`S0` → `S0a` → `S0b`, B·1): không có màn chào. Xong phiên đầu mới có đoạn phim cây lớn lên, rồi SOUL hỏi một mục tiêu.

<a id="wither"></a>
## 2. Bỏ cuộc, héo và chết

- **Bỏ cuộc** dừng đồng hồ 15 giây, tính chung cho cả phiên. Trong lúc đó chọn: tiếp tục, trồng cây mới (cây này chết), hoặc bỏ hẳn.
- **Rời app quá 25 giây** thì héo luôn, không có 15 giây đổi ý. Hết giờ trong lúc rời dưới 25 giây thì phiên vẫn tính là xong.
- **Héo** giữ nguyên phút cũ của cây. Phiên sau cứu cây lại dần trong 5 phút. Xong 3 phiên liên tiếp thì xóa một lần héo.
- **Héo lần thứ 3 là chết**: cây khô, cong, teo lại tại chỗ, mất hết phút, trừ 0,1 WIS (tối đa một lần mỗi ngày). Hạt chưa có phiên nào thì chỉ đổi hạt khác.

Figcraft: `S3f`, `S3g`, `S3l`, `S3n`; B·4 tới B·11 và B·13. Code: [`hold`](../web/src/store/focus.ts#L464-L472), [`observe`](../web/src/store/focus.ts#L473-L480), [`abandon`](../web/src/store/focus.ts#L481-L486), [`replant`](../web/src/store/focus.ts#L487-L494), [`wiltAt`](../web/src/store/focus.ts#L225-L236), [`deathCostsWis`](../web/src/store/focus.ts#L241-L244). Sheet: [Luật].

<a id="tree"></a>
## 3. Từ hạt tới cây

Mọi thứ của cây nằm sẵn trong hạt, nhưng hiện ra dần. Vì vậy không ai bỏ hạt để quay lại số được.

1. **Loài**: theo vùng. Rìa Sahara chỉ có chà là, Đà Nẵng chỉ có dừa, Hạ Long chỉ có đa, Quebec chỉ có phong, đảo Crete chỉ có ô liu, chân núi Kilimanjaro chỉ có keo tán dù, hẻm núi nước Mỹ chỉ có bách xù; 5 loài còn lại mọc ở 5 vùng kia, ngẫu nhiên đều. Premium chọn được trong các loài của vùng, chỉ khi hạt chưa có phiên nào.
2. **Màu** (hiện ở 16%): 54 màu thường, 24 màu Premium, 12 màu của hạt bí ẩn. Mỗi màu có hoa, quả hoặc nón riêng.
3. **Dáng hiếm** (hiện ở 36%) và **điều kỳ diệu** (hiện ở 64%): chỉ có ở Premium.
4. **Nét riêng**: mỗi cây lệch màu, hoa, lá một chút, nên không có hai cây giống hệt.

Figcraft: trang A, hàng "Cây lớn lên thế nào". Code: [`describeTree`](../web/src/ui/focus/garden-pcg.ts#L1150-L1155), [`rollTreeMutation`](../web/src/ui/focus/garden-pcg.ts#L1021), [`rollTreeWonders`](../web/src/ui/focus/garden-pcg.ts#L1070), [`tree-self.ts`](../web/src/ui/focus/tree-self.ts). Sheet: [Loài và màu], [Cây hiếm], [Giai đoạn lớn].

<a id="hunt"></a>
## 4. Thời tiết và săn cảnh hiếm

```mermaid
flowchart TD
  A["Vùng đang đứng"] --> B["Khí hậu thật của vùng: tháng, buổi"]
  B --> C["Thời tiết thường, 3 giờ đổi một lần"]
  C --> D{"Cứ 15 phút của phiên: đủ điều kiện của cảnh nào không?"}
  D -->|Không| C
  D -->|Có| E{"Quay số. Lần sau dễ trúng hơn lần trước"}
  E -->|Trượt| C
  E -->|Trúng| F["Cảnh hiếm ở lại tới hết phiên"]
  F --> G["Hoàn thành thì ghi vào cây"]
```

- **Điều kiện trước, may mắn sau.** Ví dụ cầu vồng cần trời vừa tạnh mưa trong 1 giờ và mặt trời thấp; cực quang cần trời quang, tối hẳn, từ 21 tới 3 giờ; bão cát cần đang có bụi hoặc gió.
- **Mức may mắn** của cả phiên 90 phút bằng số ngày có cảnh đó trong một năm thật chia 365, cao nhất 30%. Không ai chắc chắn gặp được.
- **Độ hiếm** tính từ số lần gặp mỗi năm ở vùng đó và số vùng có cảnh đó.
- Số gắn với phiên, nên tải lại trang không quay lại được. **Bỏ cuộc thì mất cảnh đã gặp.**
- Premium chọn được thời tiết, nhưng thời tiết đã chọn chỉ là hình, không tính là săn được.
- **Đích đến là 45 kiểu**: 17 kiểu đang có, 28 kiểu chưa làm (mưa như trút, mưa bóng mây, sương muối, mưa băng, bụi kim cương, Dải Ngân Hà, biển mây, mặt trời nửa đêm…). Mỗi kiểu có điều kiện và số ngày thật ở từng nơi trong sheet.
- Tuyết và giông không quay số: có khi thời tiết của vùng đang như vậy.

Figcraft: `S3k`, `S14b`; B·14; trang A, bảng "May rủi nằm ở đâu". Code: [`weatherAt`](../web/src/ui/focus/climate.ts#L171-L177), [`CONDITIONS`](../web/src/ui/focus/climate.ts#L192), [`luckOf`](../web/src/ui/focus/climate.ts#L228-L231), [`huntAt`](../web/src/ui/focus/climate.ts#L237), [`sightRarity`](../web/src/ui/focus/climate.ts#L273), [`sightAt`](../web/src/store/focus.ts#L198-L204). Sheet: [Săn cảnh hiếm], [Kiểu thời tiết], [Nơi × thời tiết], [Nơi theo tháng], [Thời tiết theo tháng].

<a id="cards"></a>
## 5. Thẻ

- Mỗi cây trưởng thành là một thẻ. Tranh là **cảnh hiếm nhất** mà các phiên của cây đã gặp, và tranh chuyển động mãi.
- **Độ hiếm** là cái hiếm hơn trong hai: cảnh đó, hoặc dáng của cây. Điều kỳ diệu cũng tính. Bốn bậc: Thường, Hiếm, Sử thi, Thần thoại.
- **Mã** cấp một lần và giữ mãi. **Chữ ký** là tên của người giữ thẻ.
- **Khoe**: link `#card-…` chứa cả thẻ, không cần tài khoản. Hoặc lưu thành ảnh.
- **Tặng**: cần đăng nhập và cùng nhóm bạn. Máy chủ giữ mỗi mã một chủ. Cây đã tặng vẫn tính cho người trồng khi mở vùng đất, nhưng không tính cho người nhận.
- Cây trồng trước khi có thẻ thì không có cảnh, nằm ở **Những cây đầu tiên**.

Figcraft: hàng C1 (`S3k`, `S13b`, `S13`, `S13a`, `S13d`, `S13e`); B·15, B·16. Code: [`cards.ts`](../web/src/ui/trees/cards.ts), [`tree-card.tsx`](../web/src/ui/trees/tree-card.tsx), [`tree-dialog.tsx`](../web/src/ui/trees/tree-dialog.tsx), [`store/cards.ts`](../web/src/store/cards.ts), [`api/cards.go`](../server/internal/api/cards.go). Giao thức: [`data-contracts.md`](./data-contracts.md). Sheet: [Săn cảnh hiếm], [Cây hiếm].

<a id="places"></a>
## 6. Vùng đất

**Đang có 12 vùng (12 trong 56 nơi).** Mỗi vùng là một nơi có thật, với khí hậu đo ở sân bay gần đó:

| Cảnh | Nơi thật | Khí hậu | Mở bằng |
|---|---|---|---|
| Đồi cỏ | Bayern, Đức | Ôn đới hải dương | Có từ đầu |
| Hồ nước | Hồ Inari, Phần Lan | Cận cực | 1 cây |
| Vườn Zen | Kyoto, Nhật Bản | Cận nhiệt đới ẩm | 3 cây |
| Bãi biển | Đà Nẵng, Việt Nam | Nhiệt đới gió mùa | 5 cây |
| Vách đá | Bờ tây Ireland | Hải dương nhiều gió | 8 cây |
| Sa mạc | Rìa Sahara, Maroc | Hoang mạc nóng | 12 cây |
| Đồi phong | Quebec, Canada | Lục địa ẩm | 16 cây |
| Đảo ô liu | Đảo Crete, Hy Lạp | Địa Trung Hải | 20 cây |
| Ruộng bậc thang | Mù Cang Chải, Việt Nam | Cận nhiệt đới núi cao | Premium |
| Vịnh đá | Vịnh Hạ Long, Việt Nam | Cận nhiệt đới gió mùa | Premium |
| Thảo nguyên | Chân núi Kilimanjaro, Tanzania | Xavan nhiệt đới | Premium |
| Hẻm núi | Hẻm núi tây nam nước Mỹ | Bán khô hạn | Premium |

**Đích đến: 15 nhóm khí hậu, 56 nơi có thật, 182 góc nhìn.** 44 nơi chưa làm. Ba quy tắc:

1. **Một khí hậu có nhiều nơi.** Ví dụ hoang mạc nóng có rìa Sahara, Wadi Rum, sa mạc Ả Rập, trung tâm nước Úc.
2. **Một nơi có nhiều góc nhìn.** Ví dụ Đà Nẵng: bãi biển, từ núi Sơn Trà nhìn xuống, đèo Hải Vân, bờ sông Hàn ban đêm. **Cả 12 vùng trong app đã có đủ 4 góc.** Mỗi mảnh đất là một góc ([`viewOf`, `VIEWS`](../web/src/ui/focus/garden-place.ts)). Đất có từ trước vẫn giữ góc cũ, nên vườn và thẻ cũ không đổi. Người chơi mới và đất mới tìm được có cả 4 góc; tìm đất thì ưu tiên góc chưa có.
3. **Một nơi có mọi thời tiết mà nơi đó có thật**, không phải 2–3 kiểu. Theo sheet, phần lớn nơi có từ 16 tới 34 kiểu.

Danh sách đầy đủ: [Khí hậu và nơi], [Góc nhìn], [Nơi × thời tiết]. Dữ liệu gốc: [`places-and-views.json`](../.tools/count-real-climates/places-and-views.json) và [`days-of-every-weather.json`](../.tools/count-real-climates/days-of-every-weather.json).

**Cây gắn với nơi.** Chà là chỉ mọc ở sa mạc, dừa chỉ ở Đà Nẵng, đa chỉ ở Hạ Long, phong chỉ ở Quebec, ô liu chỉ ở đảo Crete, keo chỉ ở chân núi Kilimanjaro, bách xù chỉ ở hẻm núi nước Mỹ, và ở đó không có cây nào khác. Khi đổi sang vùng mà cây đang lớn không mọc được, cây đó **chờ ở nhà, giữ nguyên số phút**; vùng mới có cây riêng. Quay về thì cây cũ lớn tiếp. Đang có phiên thì không đổi vùng được. Rừng phía sau chỉ hiện cây mọc được ở đó, và cây cũ đã lớn lên ở đó từ trước. Code: [`moveTo`, `treeIn`](../web/src/store/focus.ts), [`growsIn`](../web/src/ui/focus/garden-pcg.ts). Năm vùng ôn đới vẫn dùng chung 5 loài.

Mua thêm đất cùng loại bằng giọt sương. Figcraft: `S3i`, `S3j`, `S3x`, `S14c`; hàng C2 (`S15a` tới `S15d`). Code: [`CLIMATES`](../web/src/ui/focus/climate.ts#L32), [`places.ts`](../web/src/store/places.ts), [`place-panel.tsx`](../web/src/ui/focus/place-panel.tsx). Sheet: [Khí hậu và nơi], [Góc nhìn], [Luật].

<a id="premium"></a>
## 7. Free và Premium

Free: mọi thứ ngẫu nhiên, chỉ cây thường, 8 vùng. Premium: chọn loài, màu riêng, dáng hiếm, điều kỳ diệu, hạt bí ẩn, 4 vùng nữa, 3 loài nữa (đa, keo, bách xù), chọn thời tiết và âm thanh. Không thêm XP, không dễ hơn.

Figcraft: hàng F (`S14`, `S14a`, `S3h`, `S14b`, `S14c`). Code: [`premium.ts`](../web/src/store/premium.ts). Bảng so sánh: [`game-design.md`](./game-design.md), mục 10.3.

<a id="change"></a>
## 8. Khi đổi một con số hoặc một màn

1. Sửa trong code. Cột **Code** ở trên chỉ chỗ.
2. Xuất lại sheet, rồi sửa các link tới từng trang sheet ở cuối file này: [`write-the-numbers-into-a-sheet.md`](../.claude/skills/keep-the-numbers-sheet-in-step-with-the-app/jobs/write-the-numbers-into-a-sheet.md).
3. Vẽ lại Figcraft: [`redraw-the-design-file-from-the-running-app.md`](../.claude/skills/keep-the-figcraft-design-in-step-with-the-app/jobs/redraw-the-design-file-from-the-running-app.md).
4. Sửa luật ở file này.

[Khí hậu và nơi]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.1
[Góc nhìn]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.2
[Kiểu thời tiết]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.3
[Nơi × thời tiết]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.4
[Nơi theo tháng]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.5
[Săn cảnh hiếm]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.6
[Thời tiết theo tháng]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.7
[Loài và màu]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.8
[Cây hiếm]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.9
[Giai đoạn lớn]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.10
[Luật]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.11
[Chim ghé]: https://claude.ai/artifact/4q3vNHKF8EtDxegPdXzabF#sheet-sht_k9dfz9c2rw.12
