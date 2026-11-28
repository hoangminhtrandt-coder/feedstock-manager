# Tài liệu Kiểm thử FeedStock Manager

## 1. Kiểm thử tự động (Jest + SQLite In-Memory Engine)

Chạy toàn bộ test tự động:
```powershell
npm.cmd run typecheck
npm.cmd test
```

## 2. Bảng đối chiếu 18 tình huống kiểm thử bắt buộc (Phần XIII)

| STT | Tình huống kiểm thử | Cách kiểm chứng | Kết quả kỳ vọng |
|---:|---|---|---|
| 1 | Tạo phiếu có 7 nguyên liệu | `sqliteRepositories.test.ts` + Màn hình `proposals/create` | Lưu đủ 7 dòng, giữ đúng `sortOrder` và snapshot tên |
| 2 | Tạo phiếu chỉ có 2 nguyên liệu | `sqliteRepositories.test.ts` + Màn hình `proposals/create` | Cho phép lưu, không ép buộc đủ 7 nguyên liệu |
| 3 | Thêm nguyên liệu mới | `sqliteRepositories.test.ts` + Tab `Danh mục` | Thêm thành công, chặn trùng tên, hỗ trợ số thập phân |
| 4 | Nhập nhiều nguyên liệu cùng ngày | `calculations.test.ts` + `sqliteRepositories.test.ts` | Chỉ sinh 1 cột ngày chung, mỗi dòng hiển thị đúng số lượng hoặc `-` |
| 5 | Nhập một nguyên liệu nhiều lần trong ngày | `calculations.test.ts` + `sqliteRepositories.test.ts` | Lưu từng giao dịch độc lập không ghi đè, bảng tự cộng tổng theo ngày |
| 6 | Nhập đủ số lượng | `calculations.test.ts` | `status = sufficient`, cột Ghi chú hiển thị `"Đủ"` |
| 7 | Nhập thiếu | `calculations.test.ts` + `sqliteRepositories.test.ts` | `status = in_progress`, hiển thị `"Thiếu X Kg"` |
| 8 | Nhập dư | `calculations.test.ts` + `sqliteRepositories.test.ts` | `status = surplus`, hiển thị `"Dư X Kg"` |
| 9 | Chỉnh sửa một lần nhập | `sqliteRepositories.test.ts` + Modal sửa giao dịch | Cập nhật bảng động, tổng hợp và trạng thái phiếu tức thì |
| 10 | Xóa một lần nhập | `sqliteRepositories.test.ts` + Xác nhận xóa | Tính lại tổng nhập & chuyển trạng thái phiếu về `Đang nhập` nếu thiếu |
| 11 | Xóa nguyên liệu khỏi danh mục nhưng giữ lịch sử | `sqliteRepositories.test.ts` + Tab `Danh mục` | Chặn xóa nếu đã phát sinh giao dịch; đổi tên/ngừng dùng không làm mất snapshot cũ |
| 12 | Mất kết nối Internet | `syncCoordinator.test.ts` + Banner Offline | Dữ liệu lưu SQLite + `sync_queue` (`pending`), không mất dữ liệu local |
| 13 | Kết nối Internet trở lại | `syncCoordinator.test.ts` | Tự động đẩy `sync_queue` lên Firestore và chuyển trạng thái `synced` |
| 14 | Đăng nhập trên 2 thiết bị cùng tài khoản | `sqliteRepositories.test.ts` + `firestoreService.ts` | Listener real-time đồng bộ 2 chiều, gộp giao dịch mới mà không ghi đè thay đổi chưa sync |
| 15 | Kiểm tra đồng bộ và chống trùng dữ liệu | `syncCoordinator.test.ts` + `firestoreService.ts` | Mỗi bản ghi dùng UUIDv4 cố định + `runTransaction`; đồng bộ lại không tạo bản ghi trùng |
| 16 | Xuất Excel | `syncAndExport.test.ts` + Nút `Xuất Excel` | File `.xlsx` đúng cấu trúc cột động, tiếng Việt Unicode, định dạng số, tô màu trạng thái, tổng hợp |
| 17 | Xuất PDF | `syncAndExport.test.ts` + Nút `Xuất PDF` | Tự chọn A4 ngang khi `> 3` cột ngày, thoát ký tự HTML an toàn, đủ metadata & tổng hợp |
| 18 | Kiểm tra ngày tháng qua thời điểm chuyển ngày | `calculations.test.ts` | `Asia/Ho_Chi_Minh (UTC+7)`: `16:59:59.999Z` -> ngày cũ, `17:00:00.000Z` -> ngày mới |

## 3. Checklist kiểm thử thủ công trên thiết bị thực Android/iOS
1. Cài bản build Preview APK / Internal IPA lên thiết bị thực.
2. Đăng nhập bằng Google -> kiểm tra Firestore Console xuất hiện `users/{uid}/profile/main` và 7 nguyên liệu mặc định.
3. Tạo phiếu mới -> chuyển tới bảng theo dõi -> nhấn `+ NHẬP NGUYÊN LIỆU` -> kiểm tra cuộn ngang giữ cố định cột `Nguyên liệu` & `ĐX`.
4. Bật Chế độ máy bay -> thêm 2 giao dịch nhập -> kiểm tra banner Offline báo `2 thay đổi đang chờ đồng bộ` -> tắt Chế độ máy bay -> xác nhận tự đồng bộ và cập nhật `Đã đồng bộ`.
5. Đăng nhập cùng tài khoản Google trên thiết bị thứ 2 -> tạo 1 giao dịch trên thiết bị 2 -> kiểm tra thiết bị 1 tự động cập nhật real-time.
6. Xuất file Excel & PDF trên điện thoại -> chia sẻ qua Zalo / Gmail / Files để xác nhận hiển thị tiếng Việt Unicode chuẩn.
