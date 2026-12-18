# Nhật ký dùng AI — LA-317072_Builder_VoNguyenGiaHung

1. Luật chơi và khay chờ 7 ô (Antigravity / Gemini)
- AI làm gì: Viết phần code xử lý đường đi của xe, gom màu vào khay và xóa bộ 3 cùng màu.
- Mình phải sửa gì: Kiểm tra lại trường hợp xe thứ 7 vào khay vừa đủ bộ 3 thì vẫn bị xử thua oan, và chỉnh lại lúc bấm nhanh liên tiếp để xe thứ 3 bay thẳng vào cặp đang chờ mà không chiếm thêm ô trống.

2. Giao diện và luồng chuyển màn (Antigravity / Gemini)
- AI làm gì: Dựng bản đầu theo kiểu sân thượng, bố cục hơi thô và thêm sẵn mấy mục sao, ô thắng màn, gợi ý nước đi.
- Mình phải sửa gì: Tự đưa ảnh và video mẫu để đổi toàn bộ sang style cartoon ban đêm, cắt bỏ phần sao, bỏ ô thắng giữa mỗi màn và bỏ luôn nút gợi ý cho gọn đúng nhịp game.

3. Hình ảnh xe và vật cản (Antigravity / Gemini + Nano Banana)
- AI làm gì: Sinh và tách sprite xe cartoon từ ảnh mẫu để vẽ lên bàn chơi.
- Mình phải sửa gì: Chơi thử thấy xe cắt ra bị to quá làm dính vào nhau, phải yêu cầu thu nhỏ lại theo ô lưới để các xe đứng tách rõ, dễ nhìn.

4. Hướng xe chạy và trạng thái tới lượt (Antigravity / Gemini)
- AI làm gì: Ban đầu cho xe quay cả 4 hướng lên, xuống, trái, phải và đi thẳng ra viền.
- Mình phải sửa gì: Đối chiếu lại mẫu và chốt chỉ để xe hướng xuống, tự chạy vòng qua các đảo vỉa hè xuống khay; xe nào ở phía sau chưa tới lượt thì làm mờ đi, mở đường xong mới sáng lên.

5. Thiết kế dữ liệu 5 màn chơi (Antigravity / Gemini)
- AI làm gì: Đề xuất bố cục các màn trong `data/levels.json` và thêm mẫu màn 6 để thử nghiệm.
- Mình phải sửa gì: Kiểm tra lại độ khó tăng dần qua từng màn, bổ sung hầm sinh xe và xe ẩn màu `?` cho màn 4, 5 để màn sau phải tính toán hơn nhưng vẫn công bằng.

6. Công cụ tự kiểm màn (Antigravity / Gemini)
- AI làm gì: Viết script `solver.js` và bộ test kiểm tra màn có giải được không.
- Mình phải sửa gì: Cho chạy thử lại từng bước của lời giải trên luật thật để chắc chắn Solver báo giải được thì vào game chơi thật cũng thắng được.

7. Tách dữ liệu khỏi code (Antigravity / Gemini)
- AI làm gì: Gom dữ liệu màn vào `levels.json` và chỉnh đường dẫn file tương đối để đưa lên web.
- Mình phải sửa gì: Rà lại bỏ hết mấy chỗ còn code cứng số 5 màn trong giao diện, test thử thêm/xóa màn 6 mà không sửa code, và bỏ phần audio vì chạy thử chưa nghe được.

8. Viết README và tài liệu mô tả (Antigravity / Gemini)
- AI làm gì: Lên khung trả lời 4 câu hỏi và file mô tả game.
- Mình phải sửa gì: Sửa lại các số liệu cũ bị lệch với bản game cuối cùng, bổ sung thông báo hoàn thành khi qua màn cuối và chỉnh lại câu chữ cho đúng phần mình đã kiểm soát.
