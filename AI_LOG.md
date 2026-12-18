# Nhật ký dùng AI — LA-317072_Builder_VoNguyenGiaHung

1. Thuật toán tìm đường và luật khay 7 ô (Antigravity / Gemini)
- AI làm gì: Viết khung hàm kiểm tra đường thoát quanh vật cản và hàm gom nhóm bộ 3 trong `src/core/rules.js`.
- Mình phải sửa gì: Kiểm tra lại trường hợp biên khi xe thứ 7 vào khay vừa đủ bộ 3 thì vẫn bị tính thua oan, và chỉnh cơ chế giữ chỗ `willClear` lúc bấm nhanh liên tiếp để xe thứ 3 bay thẳng vào cặp đang chờ mà không chiếm thêm ô trống.

2. Bộ kiểm chứng màn chơi tự động (Antigravity / Gemini)
- AI làm gì: Viết thuật toán Solver (`src/core/solver.js`) để tính số bước tối thiểu, đỉnh khay và chạy 300 lượt mô phỏng ngẫu nhiên.
- Mình phải sửa gì: Bổ sung bước chạy lại từng nước đi trong `solutionPath` ở `tests/verify-levels.mjs` để chắc chắn lời giải từ Solver khớp 100% với khi bấm chơi thật trên web.

3. Cắt bộ sprite xe và rào chắn từ ảnh mẫu (Nano Banana + Antigravity)
- AI làm gì: Tạo bảng ảnh xe cartoon theo mẫu tham khảo và viết script tách nền thành các file PNG trong `assets/sprites/`.
- Mình phải sửa gì: Khi ghép lên lưới thấy xe bị to làm dính sát vào nhau, mình chỉnh lại tỷ lệ padding theo ô lưới và bỏ các sprite thừa để giữ đồng nhất xe hướng xuống.

4. Vòng lặp vẽ Canvas 2D và hiệu ứng lái xe (Antigravity / Gemini)
- AI làm gì: Dựng phần render sân chơi, đường chạy cong quanh góc cua và hiệu ứng hạt trên Canvas (`src/game/renderer.js`, `src/game/main.js`).
- Mình phải sửa gì: Test trực tiếp và tinh chỉnh tốc độ xe, làm mờ xe ở phía sau chưa tới lượt, cắt bỏ popup thắng màn/sao/gợi ý gây ngắt nhịp và gỡ module audio vì chưa ổn định.

5. Rà soát tách dữ liệu màn khỏi code (Antigravity / Gemini)
- AI làm gì: Hỗ trợ rà lại luồng nạp JSON trong `index.html` và `src/game/main.js`.
- Mình phải sửa gì: Loại bỏ các đoạn còn đếm cứng 5 màn, đổi toàn bộ đường dẫn tài nguyên sang tương đối để chạy trên GitHub Pages và test thử thêm/xóa màn 6 hoàn toàn bằng dữ liệu JSON.
