# LA-317072 · Builder · Võ Nguyễn Gia Hưng — Car Match: Traffic Puzzle

- **Bản chơi trực tiếp (Web):** [https://giahung1812.github.io/LA-317072_Builder_VoNguyenGiaHung/](https://giahung1812.github.io/LA-317072_Builder_VoNguyenGiaHung/)
- **Chạy cục bộ (0 cài đặt):** `node scripts/serve.mjs 8080` → mở `http://127.0.0.1:8080`
- **Kiểm chứng tự động 5 màn & Unit Tests:** `node tests/verify-levels.mjs` (**20/20 pass**)
- **Thêm màn thứ 6 không sửa code:** Thêm 1 object vào mảng `levels` trong [data/levels.json](data/levels.json) (hoặc dán JSON trực tiếp trong nút **⚙ Solver** góc trên phải ngay trên web).
- **Nguồn tài nguyên:** Hoàn toàn không sao chép code hay tài nguyên từ game gốc. Bộ 10 sprite PNG (`assets/sprites/*.png`) được cắt và xử lý từ bảng ảnh cartoon tạo bằng AI (`scripts/process-sprites.ps1`), banner thành phố đêm vẽ SVG, sân chơi và hiệu ứng vẽ HTML5 Canvas 2D.

---

## 1. Bạn chọn game nào, và vì sao?
Tôi chọn **Car Match – Traffic Puzzle** (Grand Games) sau khi đối chiếu cả 3 game (*Car Match*, *Block Out!*, *Maze Out!*):
- **Thao tác một chạm rõ ràng, ưu tiên độ mượt trong 72 giờ:** Cơ chế Tap rút xe loại bỏ rủi ro kẹt tay/xuyên khối khi kéo khối chữ L như *Block Out!*, giúp tập trung xử lý đường chạy quanh vỉa hè, giữ chỗ khi bấm nhanh liên tiếp (`willClear`) và phản hồi va chạm.
- **Chiều sâu chiến thuật công bằng:** Áp lực đến từ **khay chờ 7 ô** thay vì đếm ngược thời gian như *Maze Out!*, phù hợp để xây bộ luật tất định dùng chung giữa game và công cụ tự kiểm màn (Validator + Solver).

## 2. Bạn làm được gì, chưa làm được gì?
- **Đã làm được:**
  - **Cơ chế chuẩn & phản hồi mượt:** Toàn bộ xe hướng xuống, tìm đường thoát bằng BFS 4 hướng qua mê cung vỉa hè xuống đường lớn vào khay 7 ô; xe bị chắn phía sau tự làm mờ, tới lượt mới sáng rõ; giữ chỗ thông minh khi bấm nhanh liên tiếp (`willClear`) giúp xe thứ 3 bay thẳng vào cặp đang chờ mà không chiếm oan ô trống; có hiệu ứng rung/va chạm khi xe kẹt, pháo hoa qua màn, banner hoàn thành toàn bộ màn cuối, hộp thoại thua + chơi lại (`R`).
  - **Hai cơ chế nâng cao từ game gốc:** **Hầm sinh xe (Tunnel)** hiển thị bộ đếm và tự đẩy xe khi cửa trống; **Xe Ẩn Màu (`?`)** chỉ lật màu khi lối thoát thông thoáng (tạo ẩn số nhưng công bằng, không ép đoán mù).
  - **100% Data-Driven (`data/levels.json`):** Thanh chọn màn, chuyển màn tiếp theo, bảng kiểm tra và banner kết thúc đều sinh động từ JSON; thêm Màn 6 không cần sửa `.html/.css/.js`.
  - **Điểm cộng — Validator & Solver (`src/core/solver.js`):** Kiểm tra lỗi tĩnh (trùng ID, đè ô, ra biên, mỗi màu chia hết cho 3), tìm lời giải tối ưu áp lực khay (`MinPeakTray`), replay kiểm chứng `solutionPath` và mô phỏng 300 lượt chơi ngẫu nhiên.
- **Chưa làm được (điểm còn yếu):**
  - Chưa có âm thanh/SFX (tập trung toàn bộ vào phản hồi hình ảnh Canvas 2D cho nhẹ và ổn định trên mọi trình duyệt).
  - Chưa có đồ họa 3D / góc nhìn nghiêng như bản gốc (hiện dùng Canvas 2D top-down + sprite cartoon).
  - Chưa có Booster (*Undo*, *Shuffle*, *Magnet*) và chưa lưu tiến trình chơi (`localStorage`).
  - Thắng Màn cuối chỉ mới có pháo hoa và banner ngắn chứ chưa có màn tổng kết thống kê chi tiết.

## 3. Màn 5 khó hơn màn 1 ở chỗ nào? Bạn tăng độ khó bằng cách nào?
Mỗi màn tăng dần kích thước bàn, số màu tranh chấp 7 ô khay và thêm đúng một yếu tố mới để người chơi học tự nhiên (đo bằng `node tests/verify-levels.mjs`, 300 lượt Monte Carlo):

| Màn | Yếu tố mới cần học | Lưới · Xe · Màu | Hầm · Xe `?` | Đỉnh khay tối thiểu | Thắng ngẫu nhiên | Giải được |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **1** | Luật cơ bản: 3 rãnh chữ U độc lập, chạm xe ghép 3 | `5×5 · 9 xe · 3 màu` | `0 · 0` | `3/7` | `100%` | ✅ (9 bước) |
| **2** | Đường vòng quanh đảo vỉa hè (4 màu) | `5×6 · 12 xe · 4 màu` | `0 · 0` | `4/7` | `42.7%` | ✅ (12 bước) |
| **3** | Mê cung 5 màu + nút thắt khe thoát dưới | `6×7 · 15 xe · 5 màu` | `0 · 0` | `4/7` | `15%` | ✅ (15 bước) |
| **4** | **2 Hầm sinh xe** trên đỉnh + đảo vỉa hè chữ thập | `6×7 · 18 xe · 5 màu` | `2 · 0` | `3/7` | `10.3%` | ✅ (18 bước) |
| **5** | Tổng hợp: **4 Hầm** + **4 Xe Ẩn Màu `?`** + 6 màu | `6×7 · 24 xe · 6 màu` | `4 · 4` | `4/7` | `1.3%` | ✅ (24 bước) |

Ở Màn 1, bấm thứ tự nào cũng thắng (`100%`). Tới Màn 5, `6 màu` tranh nhau trong 7 ô khay cùng `4 hầm` liên tục đẩy xe mới và `4 xe ?` bị che màu buộc người chơi phải mở đường theo đúng thứ tự — tỉ lệ thắng khi bấm bừa giảm xuống `1.3%`, nhưng vẫn công bằng `100%` và giải được trong tối thiểu `24` bước.

## 4. Nếu có thêm 1 tuần, bạn làm gì trước tiên?
1. **Bổ sung âm thanh ổn định, màn tổng kết & playtest mobile (Ngày 1–2):** Làm lại bộ âm thanh/SFX chạy ổn định trên cả desktop lẫn điện thoại (thay cho phần audio vừa cắt bỏ), thêm màn tổng kết cuối sau khi hoàn thành Màn 5, và test thực tế trên màn hình dọc `390px` để chỉnh lại vùng chạm và độ dốc Màn 3–5.
2. **Dựng Level Editor kéo-thả xuất JSON (Ngày 3–4):** Nâng cấp bảng **⚙ Solver** thành editor đặt xe, hầm và vỉa hè bằng chuột, kiểm giải ngay lập tức rồi xuất thẳng ra `data/levels.json`.
3. **Thêm Booster & lưu tiến trình chơi (Ngày 5–7):** Tận dụng `cloneState` có sẵn để làm *Undo*, bổ sung *Shuffle* / *Magnet* và lưu màn đã qua qua `localStorage`.
