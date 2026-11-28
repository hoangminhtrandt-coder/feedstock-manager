# FeedStock Manager

Ứng dụng di động **Quản lý đề xuất và theo dõi nhập nguyên liệu** trên **Android & iOS**, xây dựng bằng **React Native + Expo + TypeScript (strict) + Firebase + SQLite (Offline-first)**.

---

## Công nghệ sử dụng

- **Framework:** React Native `0.88`, Expo SDK `58`, Expo Router, TypeScript `strict: true`
- **Xác thực & Cloud:** Firebase Authentication, Google Sign-In (`@react-native-google-signin/google-signin`), Cloud Firestore
- **Lưu trữ cục bộ & Đồng bộ:** `expo-sqlite` (WAL, migrations, sync queue `pending`/`synced`/`failed`), `expo-network`
- **Giao diện & Biểu mẫu:** React Native Paper (MD3 Light/Dark), React Hook Form, Zod
- **Biểu đồ & Báo cáo:** `react-native-gifted-charts` (`react-native-svg`), `exceljs`, `expo-print`, `expo-sharing`, `expo-file-system`
- **Đóng gói:** EAS Build (APK, AAB, IPA)

---

## Cấu trúc thư mục

```text
src/
  app/
    _layout.tsx              # Root Stack + AuthGate + SafeArea + ThemeProvider
    index.tsx                # Điều hướng khởi động
    (auth)/login.tsx         # Màn hình đăng nhập Google
    (tabs)/
      index.tsx              # 1. Trang chủ (KPIs + phiếu đang nhập)
      proposals.tsx          # 2. Danh sách phiếu, lọc ngày/tháng/năm/trạng thái, sao chép, xóa
      statistics.tsx         # 3. 4 biểu đồ thống kê + bộ lọc thời gian & từng nguyên liệu
      ingredients.tsx        # 4. Danh mục 7 nguyên liệu mặc định + thêm/sửa/ngừng/xóa an toàn
      account.tsx            # 5. Tài khoản Google, đồng bộ thủ công, Dark Mode, đăng xuất
    proposals/
      create.tsx             # Tạo / Sửa phiếu đề xuất (đổi thứ tự dòng, validation Zod)
      [id].tsx               # Bảng theo dõi nhập động chuẩn Excel + "+ NHẬP NGUYÊN LIỆU" + Export
    receipts/history.tsx     # Lịch sử giao dịch nhập hàng (lọc ngày, nguyên liệu, sửa/xóa)
    settings/sync.tsx        # Chi tiết hàng đợi đồng bộ SQLite
  components/                # UI tái sử dụng (DynamicReceiptTable, ChartSection, Modals...)
  features/                  # Nghiệp vụ theo module (auth, ingredients, proposals, receipts, statistics, export)
  services/                  # Firebase config/auth/firestore, syncEngine, exportService, AsyncStorage
  database/                  # SQLite migrations & repositories
  hooks/                     # Custom React hooks
  models/calculations.ts     # Các hàm tính toán thuần túy (status, daily/total, shortage, surplus, matrix)
  schemas/                   # Zod schemas kiểm tra dữ liệu đầu vào
  utils/                     # Xử lý ngày giờ Asia/Ho_Chi_Minh (UTC+7), số thập phân, HTML escape, UUID
  constants/                 # 7 nguyên liệu mặc định, nhãn trạng thái, tên collection Firestore
  theme/                     # Light & Dark MD3 themes
  types/                     # TypeScript interfaces
```

---

## Tài liệu hướng dẫn chi tiết

- Cấu hình biến môi trường: [.env.example](./.env.example)
- Cấu hình Firebase & Google Sign-In: [docs/FIREBASE_SETUP.md](./docs/FIREBASE_SETUP.md)
- Thiết kế Database SQLite & Firestore: [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md)
- Firestore Security Rules: [firestore.rules](./firestore.rules)
- Cài đặt môi trường Windows 10/11: [docs/WINDOWS_ENVIRONMENT_SETUP.md](./docs/WINDOWS_ENVIRONMENT_SETUP.md)
- Chạy ứng dụng, Test Android, Build APK/AAB/IPA (EAS): [docs/BUILD_AND_TEST_GUIDE.md](./docs/BUILD_AND_TEST_GUIDE.md)
- Build APK & IPA miễn phí qua GitHub Actions (không cần tài khoản Expo): [docs/GITHUB_ACTIONS_BUILD_GUIDE.md](./docs/GITHUB_ACTIONS_BUILD_GUIDE.md)
- Tài liệu kiểm thử 18 tình huống: [docs/TESTING_MATRIX.md](./docs/TESTING_MATRIX.md)

---

## Chạy nhanh & Kiểm tra

```powershell
# 1. Cài đặt gói
npm.cmd install

# 2. Cấu hình môi trường
Copy-Item .env.example .env

# 3. Kiểm tra TypeScript & Unit/Integration Tests
npm.cmd run typecheck
npm.cmd test

# 4. Chạy dev server (Development Build / Web)
npx.cmd expo start --dev-client
```

---

## Trạng thái hoàn thiện & Phạm vi mở rộng

### Đã hoàn thiện
- Xác thực Google Sign-In + Firebase Authentication, lưu hồ sơ Firestore lần đầu, duy trì phiên và đăng xuất an toàn, cô lập dữ liệu theo `uid`.
- Quản lý danh mục nguyên liệu (tự động tạo 7 nguyên liệu mặc định, thêm, sửa, ngừng sử dụng, chặn xóa nguyên liệu đã có giao dịch, bảo toàn tên lịch sử qua snapshot).
- Quản lý phiếu đề xuất (mã tự động, tìm kiếm, lọc ngày/tháng/năm/trạng thái, sắp xếp thứ tự dòng, sao chép phiếu, xóa có xác nhận).
- Bảng theo dõi nhập động chuẩn Excel (cố định cột Nguyên liệu & ĐX, tự tạo cột ngày tăng dần, tự cộng nhiều lần nhập trong ngày, tính tự động `Đủ` / `Thiếu X Kg` / `Dư X Kg`, tổng hợp cuối bảng).
- Ghi nhận, chỉnh sửa, xóa giao dịch nhập hàng và màn hình lịch sử nhập.
- Dashboard 4 thẻ KPI & 4 biểu đồ thống kê (theo ngày, theo nguyên liệu, ĐX vs thực nhập, theo tháng) với 6 bộ lọc thời gian và bộ lọc từng nguyên liệu.
- Xuất Excel (`.xlsx` via ExcelJS) và PDF (A4 tự xoay ngang qua `expo-print`) hỗ trợ Unicode tiếng Việt và chia sẻ file.
- Lưu cục bộ SQLite (`expo-sqlite`), hàng đợi đồng bộ offline (`pending`/`synced`/`failed`), tự động đồng bộ khi có mạng lại, chống trùng bằng UUIDv4 & Firestore transactions.
- Kiểm tra TypeScript strict (`tsc --noEmit`), bộ kiểm thử Jest với SQLite thực tế (`node:sqlite`), và kiểm chứng đóng gói Metro bundle cho Android & iOS (`expo export`).

### Chưa thực hiện trong phiên bản đầu tiên / Cần thao tác triển khai thực tế
- Tính năng **chia sẻ phiếu giữa nhiều tài khoản** (đã thiết kế sẵn trường `sharedWithUids?: string[]` trên model `Proposal` để mở rộng ở phiên bản sau theo đúng yêu cầu).
- **Biên dịch native trên thiết bị thực & EAS Cloud Build**: Chưa thực hiện build file `.apk`/`.aab`/`.ipa` thực tế hoặc chạy trên thiết bị/emulator vật lý vì chưa có `google-services.json`, `GoogleService-Info.plist`, chứng chỉ Apple Developer và thiết bị/emulator kết nối trong môi trường hiện tại.
