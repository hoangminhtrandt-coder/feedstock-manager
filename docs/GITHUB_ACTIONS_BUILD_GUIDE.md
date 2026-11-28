# Hướng dẫn Build APK & IPA miễn phí qua GitHub Actions (Không cần tài khoản Expo)

Dự án đã tích hợp sẵn workflow tự động tại [.github/workflows/build-mobile.yml](../.github/workflows/build-mobile.yml). Mỗi khi bạn push code lên nhánh `main` (hoặc bấm nút **Run workflow** trên GitHub), GitHub sẽ tự động:
1. Chạy `tsc --noEmit` & bộ test `jest`.
2. Build file **Android `.apk`** trên runner `ubuntu-latest`.
3. Build file **iOS `.ipa`** trên runner `macos-latest` (không cần máy Mac vật lý).
4. Đính kèm cả 2 file vào mục **Artifacts** để bạn tải về cài lên điện thoại.

---

## Bước 1: Tạo Repository trên GitHub & đẩy source code lên

1. Tạo một repository mới trên [GitHub](https://github.com/new) (nên để **Private**, tên ví dụ `feedstock-manager`).
2. Mở PowerShell trong thư mục `d:\Projects\AppAndroid\FeedStock Manager` và chạy:
   ```powershell
   git add .
   git commit -m "Complete FeedStock Manager app and GitHub Actions workflow"
   git branch -M main
   git remote add origin https://github.com/hoangminhtrandt-coder/feedstock-manager.git
   git push -u origin main
   ```
   > **An toàn bảo mật:** Các file `.env`, `google-services.json`, `GoogleService-Info.plist` đã nằm trong `.gitignore`, nên Git sẽ **không** đẩy thông tin nhạy cảm lên repo; thay vào đó chúng ta đưa vào **GitHub Secrets** ở Bước 2.

---

## Bước 2: Thêm Secrets vào GitHub Repository

Vào trang GitHub Repo của bạn -> **Settings -> Secrets and variables -> Actions -> New repository secret** và thêm **3 secret bắt buộc** sau (mất chưa tới 2 phút bằng PowerShell):

### 1. Secret `ENV_FILE`
- Copy toàn bộ nội dung file [.env](../.env) trên máy bạn và dán vào ô Value của secret tên `ENV_FILE`.
  *(Hoặc chạy lệnh PowerShell sau để copy tự động vào clipboard rồi `Ctrl+V` vào GitHub)*:
  ```powershell
  Get-Content .env -Raw | Set-Clipboard
  ```

### 2. Secret `GOOGLE_SERVICES_JSON_BASE64`
- Chạy lệnh PowerShell sau để mã hóa `google-services.json` và copy vào clipboard, sau đó dán vào secret tên `GOOGLE_SERVICES_JSON_BASE64`:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("google-services.json")) | Set-Clipboard
  ```

### 3. Secret `GOOGLE_SERVICE_INFO_PLIST_BASE64`
- Chạy lệnh PowerShell sau để mã hóa `GoogleService-Info.plist` và copy vào clipboard, sau đó dán vào secret tên `GOOGLE_SERVICE_INFO_PLIST_BASE64`:
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("GoogleService-Info.plist")) | Set-Clipboard
  ```

### *(Tùy chọn - Không bắt buộc cho lần test đầu)*
- **Keystore Android cố định** (để mã SHA-1 không bị đổi khi cài đè bản mới hoặc phát hành Google Play):
  ```powershell
  keytool -genkeypair -v -storetype PKCS12 -keystore feedstock-release.keystore -alias feedstock -keyalg RSA -keysize 2048 -validity 10000
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("feedstock-release.keystore")) | Set-Clipboard
  ```
  Sau đó thêm 4 secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`feedstock`), `ANDROID_KEY_PASSWORD`.
- **Chứng chỉ Apple Developer** (nếu muốn xuất `.ipa` đã ký Ad-Hoc/App Store thay vì `.ipa` unsigned cài qua Sideloadly/AltStore): thêm `IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISION_PROFILE_BASE64`, `IOS_EXPORT_METHOD`.

---

## Bước 3: Chạy Workflow & Tải file `.apk` / `.ipa`

1. Trên GitHub, bấm vào tab **Actions**.
2. Nếu workflow vừa tự chạy hoặc chưa chạy, bấm vào **Build Android APK & iOS IPA** ở cột trái -> bấm nút **Run workflow -> Run workflow**.
3. Chờ khoảng **8–15 phút** để 3 job (`verify`, `build-android`, `build-ios`) chuyển sang dấu tích xanh ✅.
4. Cuộn xuống cuối trang của lần chạy (Summary), ở mục **Artifacts**, bạn sẽ thấy 2 gói tải về:
   - **`FeedStockManager-Android-APK`** -> giải nén ra file `FeedStockManager-release.apk`.
   - **`FeedStockManager-iOS-IPA`** -> giải nén ra file `FeedStockManager-unsigned.ipa` (hoặc `FeedStockManager-signed.ipa` nếu có chứng chỉ Apple).

---

## Bước 4: Cài lên điện thoại & Xác nhận SHA-1 Google Sign-In

### Trên Android (`.apk`)
1. Copy file `FeedStockManager-release.apk` vào điện thoại Android và bấm cài đặt (cho phép "Cài đặt từ nguồn không xác định" nếu được hỏi).
2. **Rất quan trọng để nút "Continue with Google" hoạt động:**
   - Trong trang **Actions -> Build Android APK** vừa chạy xong, mở mục **Summary**, workflow đã in sẵn dòng **`SHA1:`** và **`SHA256:`** của chính file APK vừa build.
   - Copy mã **`SHA1:`** đó -> vào **Firebase Console -> Project Settings -> Your apps (Android) -> Add fingerprint** -> dán vào và bấm **Save** (tải lại `google-services.json` nếu cần, hoặc chỉ cần lưu SHA-1 trên Firebase là APK cài xong có thể đăng nhập Google ngay!).

### Trên iPhone / iOS (`.ipa`)
- **Nếu bạn chưa có tài khoản Apple Developer trả phí (99 USD/năm):**
  Workflow xuất ra file `FeedStockManager-unsigned.ipa`. Để cài lên iPhone cá nhân bằng Apple ID miễn phí:
  1. Tải phần mềm **Sideloadly** (https://sideloadly.io/) hoặc **AltStore** trên Windows.
  2. Cắm iPhone vào máy tính bằng cáp USB (bấm Tin cậy máy tính trên iPhone).
  3. Kéo thả file `FeedStockManager-unsigned.ipa` vào Sideloadly, nhập Apple ID miễn phí của bạn -> bấm **Start** để Sideloadly tự ký và cài trực tiếp lên iPhone.
  4. Trên iPhone, vào **Cài đặt -> Cài đặt chung -> Quản lý VPN & Thiết bị** -> bấm **Tin cậy** chứng chỉ Apple ID vừa cài, sau đó mở **FeedStock Manager** và đăng nhập Google bình thường!
- **Nếu đã có tài khoản Apple Developer trả phí:** thêm 3 secrets Apple ở Bước 2 để workflow xuất file `FeedStockManager-signed.ipa` cài trực tiếp qua Xcode / Apple Configurator / TestFlight.
