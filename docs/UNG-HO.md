# Đóng góp tự nguyện (Đồng hành cùng ProFind)

Làm theo cách của ISA Calculator và ISA Dictionary: chuyển khoản qua mã VietQR (ngân hàng hoặc MoMo) điền sẵn số tiền và nội dung, có nút chép số tài khoản. Khác hai ứng dụng kia: ProFind **không** có tường cảm ơn, đăng nhập Google hay đối soát trên máy chủ; chỉ đo ẩn danh số lần mở, nhắc, bấm "Tôi đã chuyển khoản".

- Hộp thoại: `src/Support.tsx`. Mở từ nút chân trang "Đồng hành cùng ProFind", từ lời nhắc, hoặc liên kết `#/ung-ho`. Thông tin nhận tiền ở hằng `TK` đầu tệp (dùng chung tài khoản với các ứng dụng ISA khác; đổi ở đó nếu cần).
- Mã QR lấy từ `img.vietqr.io` (đã thêm vào `img-src` trong `vercel.json`). Không tải được thì hiện thông tin chuyển khoản bên cạnh.
- Lời nhắc nhẹ (`src/supportRule.ts`): không bao giờ nhắc lần đầu; từ lần quay lại thứ hai (`profind.rv` ≥ 2) mới nhắc, sau 45 giây dùng, không che nội dung, không lấy tiêu điểm, không hiện ở trang quản trị, tài khoản, kết nối, đính chính. "Để sau" hoặc dấu ✕: sang ngày hôm sau (0 giờ theo giờ máy) nhắc lại; bấm "Tìm hiểu cách đóng góp" hoặc đóng tab không chọn gì: cách 30 ngày. Tối đa 5 lần hiện. "Không nhắc lại" dừng hẳn; bấm "Tôi đã chuyển khoản" thì im lặng 365 ngày. Trạng thái ở `localStorage` khóa `profind.sup` (chỉ trên máy người dùng).
- Cam kết: đóng góp không gắn với tính năng nào; hộp thoại và lời nhắc đều nói rõ tự nguyện và vẫn dùng đầy đủ tính năng (test `test/support.test.mjs` giữ câu này).
- Sự kiện ẩn danh (`api/visit.js`): `support_open`, `support_nudge`, `support_nudge_open`, `support_nudge_later`, `support_nudge_never`, `support_paid`.
- Lời nhắc song ngữ ở `src/i18n.ts` (khóa bắt đầu bằng `sup`).
