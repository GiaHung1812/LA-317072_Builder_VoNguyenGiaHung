# Game Design Document (GDD) — Car Match: Bãi Đỗ Xe Sân Thượng

> **Mã dự án:** `LA-317072_Builder_VoNguyenGiaHung`  
> **Thể loại:** Hybrid-Casual Traffic Clearing + Match-3 Tray Puzzle  
> **Nền tảng:** Web (HTML5 Canvas 2D + Vanilla ES Modules, không phụ thuộc framework/bundler)  
> **Ngôn ngữ giao diện:** 100% Tiếng Việt (`vi`)  
> **Mục đích tài liệu:** Chuẩn hóa luật chơi, thẩm mỹ, kiến trúc dữ liệu, tiêu chuẩn cân bằng màn và lộ trình phát triển để mọi chỉnh sửa về sau bám sát thống nhất.

---

## 1. Tổng Quan & Tầm Nhìn (High Concept)

### 1.1. Ý tưởng cốt lõi (Elevator Pitch)
**Car Match — Bãi Đỗ Xe Sân Thượng** là game giải đố dọn bãi xe kết hợp cơ chế ghép 3 trên khay chờ 7 ô. Người chơi chạm vào các chiếc xe đang có làn thoát thẳng thông thoáng ra rìa bãi để xe chạy theo đường viền sân thượng vào khay chờ; đủ 3 xe cùng màu trên khay sẽ tự động ghép và biến mất. Thử thách nằm ở việc mở đường theo đúng thứ tự, quản lý sức chứa khay 7 ô, khai thác hầm sinh xe và mở khóa thông tin các xe ẩn màu `?` một cách công bằng tuyệt đối.

### 1.2. Trụ cột thiết kế (Design Pillars)
1. **Một chạm mượt mà, không ma sát (Zero-Friction Tap Control):** Thao tác tap đơn giản, hỗ trợ bấm nhanh liên tiếp (rapid tap) nhờ cơ chế giữ chỗ trước (`willClear`) mà không làm tràn khay oan.
2. **Công bằng & Khẳng định bằng Toán học (100% Fair & Solvable):** Mọi cơ chế (kể cả xe ẩn màu `?`) đều tất định, không RNG lúc chơi. Mọi màn chính thức bắt buộc vượt qua Validator + State-Space Solver trước khi phát hành.
3. **Thẩm mỹ Cartoon Ban Đêm (Night Cartoon Craft):** Không gian đô thị ven sông ban đêm dịu mắt, sân đỗ lát đá + vỉa hè nổi khối 3D và hiệu ứng hạt/pháo hoa bằng HTML5 Canvas 2D.
4. **Tách Luật Khỏi Giao Diện (100% Data-Driven & Shared Core):** Luật lõi (`src/core/rules.js`) dùng chung giữa runtime trình duyệt và bộ kiểm thử/Solver Node.js (`src/core/solver.js`, `tests/verify-levels.mjs`). Thêm màn mới chỉ cần thêm JSON vào `data/levels.json`.

---

## 2. Vòng Lặp Cốt Lõi & Cơ Chế Chơi (Core Loop & Mechanics)

### 2.1. Core Loop
```text
[Quan sát bàn lưới R×C & Khay 7 ô]
        │
        ▼
[Chạm 1 xe trên bãi]
   ├─(Bị chắn phía trước)──▶ Xe giật nhẹ + rung màn hình + nháy vật cản + tiếng còi kép
   └─(Thông đường thẳng)───▶ Xe thoát ra đường viền ──▶ Vào khay chờ 7 ô
                                  │
                                  ├─▶ Hầm sinh xe (Tunnel) đẩy xe tiếp theo nếu ô cửa trống
                                  ├─▶ Xe ẩn màu (?) tự lộ màu nếu làn trước vừa thông
                                  └─▶ Gom nhóm cùng màu trên khay:
                                        ├─ Đủ 3 xe cùng màu ─▶ Nổ ghép 3 + Combo + Sóng xung kích
                                        └─ Chưa đủ 3:
                                             ├─ Khay = 7/7 ─▶ THUA (tray_full)
                                             ├─ Không còn xe đi được ─▶ THUA (deadlock)
                                             └─ Hết xe trên bàn + hầm + khay ─▶ THẮNG (cleared)
```

### 2.2. Luật Chi Tiết (Chuẩn hóa theo `src/core/rules.js`)

#### A. Bàn chơi & Tọa độ (Grid & Entities)
- **Kích thước lưới:** `rows × cols` (hỗ trợ `[3..16]`, thực tế dùng `5×5` cho Màn 1, `5×6` cho Màn 2 và `6×7` cho Màn 3–5).
- **Hướng hợp lệ (`VALID_DIRS`):** `U` (Lên), `D` (Xuống), `L` (Trái), `R` (Phải).
- **Xe (`car`):**
  - Neo `(row, col)` luôn là **ô trên-trái (top-left)** của xe.
  - Độ dài mặc định trong 5 màn chính thức là `length = 1` hướng `D` (Validator vẫn hỗ trợ `[1..4]` cho màn tùy chỉnh).
  - Bảng màu hỗ trợ (`COLOR_PALETTE`):
    | Key | Tên hiển thị | Mã màu chính | Ký hiệu hỗ trợ nhận diện | Trạng thái sprite |
    | :--- | :--- | :--- | :--- | :--- |
    | `red` | Đỏ | `#f43f5e` | `circle` | `car_red.png` |
    | `blue` | Xanh dương | `#3b82f6` | `square` | `car_blue.png` |
    | `yellow` | Vàng | `#f5b726` | `triangle` | `car_yellow.png` |
    | `green` | Xanh lá | `#10b981` | `diamond` | `car_green.png` |
    | `purple` | Tím | `#a855f7` | `cross` | `car_purple.png` |
    | `orange` | Cam | `#f97316` | `ring` | `car_orange.png` |
    | `cyan` | Ngọc | `#06b6d4` | `star` | *(dự phòng palette, chưa có PNG riêng — fallback `car_blue.png`)* |

- **Vật cản cố định (`obstacle`):** Chiếm 1 ô `(row, col)`, không thể di chuyển, chặn tia thoát của xe (hiển thị bằng `prop_barrier.png`).

#### B. Kiểm tra đường thoát (BFS Mê Cung & Raycast)
- Với xe `1×1` hướng xuống (`length === 1 && dir === 'D'` — toàn bộ 5 màn chính thức): hệ thống chạy **BFS 4 hướng** từ `(car.row, car.col)` qua các ô trống quanh đảo vỉa hè/xe khác để tìm đường ngắn nhất tới mép đường phía dưới (`row === rows - 1`). Khi tìm được `exitPath`, xe lái vòng mượt qua từng khúc cua của `exitPath` xuống đường lớn vào khay.
- Với xe dài (`length >= 2`) hoặc hướng `U/L/R` (tương thích màn tùy chỉnh): dò tia thẳng theo `car.dir` ra biên lưới.
- Nếu không có đường thoát → `canExit = false`, trả về tọa độ `blockedAt` và `blockerId` để phản hồi thị giác; đồng thời xe đang bị chắn hiển thị mờ/tối nhẹ (`dimmed`) để phân biệt rõ chưa tới lượt.
- Nếu có đường thoát → `canExit = true`, xe sáng rõ 100% (tới lượt rút) và hợp lệ để chạy vào khay.
- Không hiển thị vòng tròn gợi ý mở đầu ở Màn 1.

#### C. Khay chờ 7 ô & Ghép 3 (`DEFAULT_TRAY_SIZE = 7`)
- **Gom nhóm tự động (`insertIntoTray`):** Xe mới vào khay sẽ chèn ngay sau xe cùng màu cuối cùng đang nằm trong khay (giữ các xe cùng màu đứng cạnh nhau).
- **Xóa bộ 3 ngay lập tức:** Khi khay đạt `3` xe cùng màu, bộ 3 lập tức bị xóa khỏi khay trước khi kiểm tra điều kiện thua.
- **Quy tắc biên ô thứ 7 (7th-slot edge case):** Nếu khay đang có `6` ô và xe thứ `7` chạm vào hoàn thành một bộ 3, bộ 3 được xóa ngay còn `4` ô — **KHÔNG** bị xử thua `tray_full`.
- **Giữ chỗ thông minh khi bấm nhanh (`willClear` trong `src/game/main.js`):** Khi người chơi bấm xe thứ 3 của một màu trong lúc 2 xe kia đang bay hoặc nằm trên khay, hệ thống gắn cờ `willClear` và đánh dấu `isTripletFinisher`: xe thứ 3 bay thẳng vào tâm cặp đang chờ để nổ, **không chiếm thêm ô vật lý thứ 7** và không chặn thao tác bấm nhanh hợp lệ.

#### D. Hai cơ chế nâng cao
1. **Hầm sinh xe (`tunnel`):**
   - Đặt tại `(row, col)` với hướng xuất `dir` và hàng chờ `queue` gồm danh sách `{ color, length, mystery? }`.
   - Sau mỗi nước đi (`applyMove`) và ngay lúc khởi tạo màn (`createLevelState`), `processTunnels` lặp kiểm tra toàn bộ vùng ô xuất ngay trước miệng hầm (`getTunnelSpawnAnchor`). Nếu toàn bộ ô trống, hầm tự đẩy xe đầu hàng chờ ra bàn (tạo `id` dạng `<tunnel.id>_car_<index>`).
2. **Xe ẩn màu (`mystery: true`):**
   - Ban đầu `revealed = false`, hiển thị bằng sprite `car_mystery.png` (dấu `?`).
   - Ngay khi đường thoát phía trước xe `?` trở nên thông thoáng hoàn toàn (`checkCarPath(...).canExit === true`), `updateMysteryReveals` tự động lật `revealed = true` kèm hiệu ứng hạt lấp lánh.
   - **Nguyên tắc thiết kế:** Xe `?` ẩn thông tin khi bị kẹt nhưng **không bao giờ ép người chơi đoán mù** để rút bừa.

#### E. Điều kiện Thắng / Thua (`evaluateStatus`)
- **Thắng (`won` / `cleared`):** `activeCars.length === 0` AND `remainingInTunnels === 0` AND `state.tray.length === 0`.
- **Thua tràn khay (`lost` / `tray_full`):** `state.tray.length >= state.traySize` (sau khi đã xử lý Match-3).
- **Thua kẹt cứng (`lost` / `deadlock`):** Còn xe trên bàn (`activeCars.length > 0`) nhưng `getMovableCarIds(state).length === 0`.

### 2.3. Hệ Thống Combo
- **Combo Window:** Mỗi lần nổ Match-3 kích hoạt/nối dài `comboTimer = 4.6` giây.
  - `comboCount >= 2`: hiện huy hiệu `×N` trên HUD, tăng sóng xung kích (`maxRadius = 95`).
- **Không chấm sao:** Giữ trải nghiệm liền mạch, chuyển thẳng `Màn 1`, `Màn 2`, `Màn 3`... không hiển thị đánh giá sao.

---

## 3. Điều Khiển, HUD & Trải Nghiệm Người Chơi (UX / UI)

### 3.1. Điều khiển (Controls)
- **Chuột / Cảm ứng:** Chạm/click vào xe trên Canvas để rút xe; hover trên desktop đổi con trỏ `pointer` và nâng nhẹ xe.
- **Phím tắt (Keyboard Shortcuts):**
  - `R`: **Chơi lại màn** hiện tại ngay lập tức.
  - `Esc`: Đóng bảng **Solver**.
- *(Ghi chú thiết kế: Cố ý **không** đưa nút Undo và **không** đưa Gợi ý nước đi vào giao diện chơi để giữ màn hình thoáng gọn và người chơi tự suy luận.)*

### 3.2. Bố cục màn hình (`index.html` + `styles.css`)
1. **Banner Thành Phố Ven Sông & HUD (`skyline-header`):**
   - Minh họa thành phố ven sông ban đêm (SVG vector: trăng sao, nhà cao tầng sáng đèn, cầu treo, sông ánh trăng, phà nhỏ).
   - Trái: Pill trắng đếm xe còn lại (`XE 9/9`) và huy hiệu `×N` khi có combo.
   - Giữa: Pill xanh dương viền vàng chỉ hiển thị `Màn 1`, `Màn 2`, `Màn 3`... cùng dãy chọn nhanh (`1..5`), không hiển thị sao hay tiêu đề phụ.
   - Phải: 2 nút vuông bóng bẩy: **Chơi lại (`R`)** và **Solver (Gear)**.
2. **Sân đỗ chính (`gameCanvas`):**
   - Nền quảng trường đá lát tím xám dịu (`#9990ab`), gờ bê tông kem nổi khối (`#ebd5c3`), làn đường xanh xám (`#475474`) dẫn thẳng xuống khay chờ 7 ô viền kem tối giản (`#3d4866` + viền `#f5e4d2`).
   - Màn hình mở đầu (`titleOverlay`) gọn nhẹ.
   - **Luồng qua màn liền mạch:** Khi thắng màn, game bắn pháo hoa ngắn và **tự chuyển thẳng sang màn tiếp theo** (không bật hộp thoại chiến thắng gây ngắt nhịp); riêng màn cuối hiện thêm banner hoàn thành trên Canvas. Chỉ hiện hộp thoại (`modalOverlay`) khi **thua** (`tray_full` / `deadlock`) để người chơi bấm **Chơi lại**.
3. **Dev Drawer (`Validator & State-Space Solver`):**
   - Phân tích màn hiện tại / cả 5 màn (`minMoves`, `minPeakTray`, `randomWinRate`, `solutionPath`).
   - Ô dán JSON màn tùy chỉnh (mặc định có sẵn mẫu Màn 6) để **Kiểm chứng bằng Solver** và **Nạp & Chơi ngay** không cần sửa code.

---

## 4. Định Hướng Mỹ Thuật (Art Direction)

### 4.1. Hình ảnh & Không khí (Visual Direction)
- **Chủ đề & Ngôn ngữ UI Casual Cartoon Ban Đêm:**
  - **Banner trên cùng:** Thành phố ven sông ban đêm phong cách mobile puzzle cartoon (bầu trời đêm có trăng & sao, cụm nhà sáng đèn cửa sổ, cầu treo đỏ, nước sông ánh trăng, phà nhỏ).
  - **Sân chơi (Canvas):** Quảng trường lát đá chạng vạng (`#474566` / `#545275`), gờ vỉa hè tự nối 3D (`#cbb5a7` / `#967f73`) tạo thành các rãnh đỗ xe chữ U, mặt đường xanh navy tối (`#262f4a`), khay 7 ô viền kem thanh thoát (`#252e47` + viền `#f2dec8`) với 6 vạch chia dọc; xe khi chạy vào khay quay đầu hướng xuống dưới (`+Math.PI / 2`).
  - **Typography:** `Baloo 2` (tiêu đề, logo, pill màn chơi, số liệu) + `Be Vietnam Pro` (nội dung & nhãn tiếng Việt).
- **Bộ Sprite tách chuẩn từ mẫu thiết kế (`assets/sprites/`):**
  - 6 mẫu xe đặc trưng theo từng màu (`car_red.png` xe đua sọc trắng, `car_blue.png` SUV xanh, `car_green.png` xe van xanh lá, `car_yellow.png` taxi vàng, `car_purple.png` xe thể thao hồng-tím, `car_orange.png` hatchback cam đổi màu HSV từ `car_cyan.png`), cộng thêm `car_mystery.png` (xe xám có `?`) và `prop_tunnel.png` (hầm bê tông đèn giao thông hiển thị số đếm động).
- **Hiệu ứng Canvas 2D theo thời gian thực (`src/game/renderer.js`):**
  - Bóng đổ mềm dưới xe/vỉa hè/hầm, khói pô trắng khi xe thoát & đáp khay, hiệu ứng 3 xe nảy nhẹ trước khi nổ kèm hạt sao 4 cánh (`star`), sóng xung kích và pháo hoa khi qua màn.

---

## 5. Thiết Kế Hệ Thống Màn Chơi & Cân Bằng (Level Design & Balance)

### 5.1. Schema dữ liệu màn (`data/levels.json`)
```json
{
  "id": 1,
  "name": "Màn 1 · Khởi Động",
  "concept": "Mô tả 1 khái niệm trọng tâm màn dạy cho người chơi",
  "hint": "Gợi ý ngắn hiển thị/hỗ trợ ngữ cảnh",
  "rows": 6,
  "cols": 6,
  "traySize": 7,
  "obstacles": [{ "id": "o1", "row": 2, "col": 2 }],
  "tunnels": [
    {
      "id": "t1",
      "row": 0,
      "col": 2,
      "dir": "D",
      "queue": [{ "color": "blue", "length": 2, "mystery": false }]
    }
  ],
  "cars": [
    { "id": "c1", "row": 0, "col": 1, "dir": "U", "length": 2, "color": "red", "mystery": false }
  ]
}
```

### 5.2. Luật kiểm chứng bắt buộc (Validation & Difficulty Rules)
Mọi màn trước khi gộp vào `data/levels.json` phải vượt qua `validateLevel` và `solveLevel`:
1. `rows`, `cols` ∈ `[3..16]`; `traySize` ∈ `[3..12]`.
2. Không có `car`, `obstacle`, `tunnel` nào vượt biên hoặc đè ô lên nhau; mọi ID không trùng lặp.
3. Vùng xuất xe của từng `tunnel` không bị `obstacle` hoặc `tunnel` khác chặn vĩnh viễn và nằm gọn trong lưới.
4. Tổng số xe của **mỗi màu** (cộng cả trên bàn và trong các `queue` hầm) phải **chia hết cho 3** (`count % 3 === 0`).
5. Solver (`Min-Heap Best-First Search`) phải trả về `solvable: true`, đồng thời `solutionPath` chạy lại thực tế tới trạng thái `won`.

### 5.3. Bảng Đường Cong Độ Khó Hiện Tại (Màn 1–5)
*Số liệu kiểm chứng thực tế từ `node tests/verify-levels.mjs` (300 lượt Monte Carlo với seed `20261218`):*

| Màn | Tên | Khái niệm mới | Lưới | Tổng xe | Màu | Hầm | Xe `?` | Giải được | MinMoves | MinPeakTray | Tỉ lệ thắng ngẫu nhiên |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | Màn 1 | 3 rãnh chữ U khởi động (`1×1`) | `5×5` | 9 | 3 | 0 | 0 | ✅ | 9 | `3/7` | `100%` |
| **2** | Màn 2 | Mê cung đảo vỉa hè (toàn bộ hướng xuống) | `5×6` | 12 | 4 | 0 | 0 | ✅ | 12 | `4/7` | `42.7%` |
| **3** | Màn 3 | Mê cung 5 màu + nút thắt cửa dưới | `6×7` | 15 | 5 | 0 | 0 | ✅ | 15 | `4/7` | `15%` |
| **4** | Màn 4 | 2 hầm trên đỉnh + đảo vỉa hè chữ thập | `6×7` | 18 | 5 | 2 | 0 | ✅ | 18 | `3/7` | `10.3%` |
| **5** | Màn 5 | Motip chuẩn 4 hầm + đảo vỉa hè + 4 xe `?` | `6×7` | 24 | 6 | 4 | 4 | ✅ | 24 | `4/7` | `1.3%` |

**Nguyên tắc mở rộng màn mới (Màn 6+):**
- Mỗi màn chỉ giới thiệu tối đa **1 cơ chế/áp lực mới**, giữ bước nhảy `RandWinPct` mượt (tránh tụt gắt kiểu `100% → 5%`).
- Màn thử thách cao giữ `MinPeakTray ≤ 6/7` (hoặc `7/7` ở các màn trùm có chỉ dẫn rõ nếu thật sự cần).

---

## 6. Kiến Trúc Kỹ Thuật (Technical Architecture)

```text
LA-317072_Builder_VoNguyenGiaHung/
├── index.html                  # Khung UI chính + Dev Solver Drawer
├── styles.css                  # Giao diện Bãi Đỗ Xe Đêm responsive
├── data/
│   └── levels.json             # Dữ liệu các màn chơi (Data-Driven)
├── assets/sprites/             # 7 sprite xe (6 màu + ?) & 1 rào chắn
├── scripts/
│   ├── serve.mjs               # Static server cục bộ không cần dependency
│   └── process-sprites.ps1     # Pipeline tách nền & đổi màu HSV cho sprite
├── src/
│   ├── core/                   # Logic thuần JS (chạy cả Browser & Node.js)
│   │   ├── rules.js            # Luật di chuyển, raycast, tray, tunnel, mystery
│   │   └── solver.js           # Validator + Min-Heap Solver + Monte Carlo
│   └── game/                   # Runtime trình duyệt
│       ├── main.js             # Controller, input, animation, rapid-tap tray, HUD
│       ├── renderer.js         # Canvas 2D renderer, vỉa hè, khay, hiệu ứng
│       └── sprites.js          # Preload & truy xuất sprite PNG
└── tests/
    └── verify-levels.mjs       # 20 unit test + kiểm chứng toàn bộ levels.json
```

**Bất biến kiến trúc (Architectural Invariants):**
- `src/core/*` **không được** truy cập `window`, `document`, `canvas`, hay API trình duyệt để đảm bảo chạy nguyên vẹn trong Node.js CLI/CI.
- Mọi thay đổi luật chơi bắt buộc cập nhật trong `src/core/rules.js` trước, kèm unit test trong `tests/verify-levels.mjs`, rồi mới cập nhật animation/UI ở `src/game/`.

---

## 7. Lộ Trình Phát Triển Tiếp Theo (Roadmap & Backlog)

Các hạng mục dưới đây là kế hoạch tiếp theo bám sát theo README và định hướng hoàn thiện sản phẩm:

### Giai đoạn 1 — Củng cố Dữ liệu Người chơi & Trải nghiệm Mobile
- [ ] **Lưu tiến trình (`localStorage`):** Lưu tầng đang mở khóa và thống kê lượt chơi.
- [ ] **Telemetry cục bộ / Playtest Metrics:** Ghi nhận tỉ lệ thắng/thua theo màn, số lần chạm xe bị chắn và bước thua phổ biến để tinh chỉnh độ dốc độ khó (đặc biệt khoảng chuyển Màn 3 → Màn 4 → Màn 5).
- [ ] **Tối ưu Mobile Touch & Responsive:** Kiểm tra vùng chạm tối thiểu trên màn hình nhỏ (`< 390px`), tối ưu mật độ HUD.

### Giai đoạn 2 — Công cụ Thiết kế Màn & Mở rộng Nội dung
- [ ] **Visual Level Editor (trong hoặc tách từ Dev Drawer):** Cho phép kéo-thả đặt xe, đổi hướng `U/D/L/R`, gắn cờ `mystery`, đặt `obstacle` và cấu hình `tunnel.queue` trực tiếp bằng chuột; chạy Solver tức thì và xuất JSON sạch để dán vào `data/levels.json`.
- [ ] **Mở rộng bộ màn Màn 6–10:** Bổ sung thêm tầng mới tận dụng sprite `cyan` (nếu cần màu thứ 7, cần thêm `car_cyan.png` qua `scripts/process-sprites.ps1`) và các biến thể độ dài xe.

### Giai đoạn 3 — Booster & Vòng lặp Hybrid-Casual (Tùy chọn mở rộng)
- [ ] **Hệ thống Booster (giữ tách biệt khỏi luật thuần của Solver):**
  - *Hoàn tác (Undo):* Tận dụng `cloneState` đã có sẵn trong `rules.js` (cần đồng bộ ngược `visualTray` và queue hầm).
  - *Xáo màu / Nam châm (Shuffle / Magnet):* Chỉ bổ sung khi cần thử nghiệm vòng lặp retention/monetization, đảm bảo vẫn giữ chế độ chơi thuần túy không cần booster vẫn thắng 100% nhờ Solver.
- [ ] **Nâng cấp quỹ đạo xe thoát (Smooth Curve):** Chuyển đổi từ góc bo polyline hiện tại (`smoothCorners`) sang đường cong Bézier / spline liên tục kết hợp xoay góc thân xe mượt hơn.

---

## 8. Quy Trình Làm Việc Khi Bám Sát GDD
1. Trước khi thêm tính năng hoặc sửa luật: đối chiếu mục **2.2** và **Bất biến kiến trúc (Mục 6)**.
2. Sau khi sửa `src/core/` hoặc `data/levels.json`: chạy bắt buộc `node tests/verify-levels.mjs` và xác nhận toàn bộ test pass (`exit code 0`).
3. Khi hoàn thành một cột mốc thuộc Mục 7: cập nhật lại trạng thái `[x]` và số liệu kiểm chứng mới nhất ngay trong tài liệu `GDD.md` này.
