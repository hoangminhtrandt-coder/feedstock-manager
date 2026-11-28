# Hướng dẫn chạy ứng dụng, Test Android & Đóng gói APK / AAB / IPA

> **Lưu ý quan trọng về Google Sign-In Native:** `@react-native-google-signin/google-signin` sử dụng native SDK của Google, không chạy đầy đủ trong ứng dụng Expo Go chuẩn. Để test đăng nhập Google trên thiết bị thực Android/iOS, hãy sử dụng **Development Build** (`eas build --profile development`) hoặc bản **Preview APK / Internal IPA**.

---

## 1. Chạy ứng dụng phát triển
```powershell
npx.cmd expo start --dev-client
```
Hoặc chạy thử trên trình duyệt web (hỗ trợ kiểm tra nhanh UI & logic):
```powershell
npm.cmd run web
```

## 2. Test trên Android (Thiết bị thực / Emulator)
1. Bật **Developer Options -> USB Debugging** trên điện thoại Android hoặc khởi chạy AVD trong Android Studio.
2. Kiểm tra kết nối:
   ```powershell
   adb devices
   ```
3. Build bản Development Client hoặc Preview APK qua EAS Build:
   ```powershell
   npx.cmd eas build -p android --profile preview
   ```
4. Cài file `.apk` vừa tải về lên thiết bị:
   ```powershell
   adb install -r path\to\feedstock-manager-preview.apk
   ```
   (Hoặc quét QR trực tiếp từ trang EAS Build trên điện thoại Android).

## 3. Đóng gói Android (APK thử nghiệm & AAB Google Play)
File cấu hình [eas.json](../eas.json) đã thiết lập sẵn 3 profile:
- **APK thử nghiệm (`preview`):**
  ```powershell
  npx.cmd eas build -p android --profile preview
  ```
- **AAB phát hành Google Play (`production`):**
  ```powershell
  npx.cmd eas build -p android --profile production
  ```
- Nộp lên Google Play Console:
  ```powershell
  npx.cmd eas submit -p android --profile production
  ```

> **Trước khi build:** Đảm bảo `google-services.json` đã được đặt ở thư mục gốc và đã thêm **SHA-1 / SHA-256** của EAS Keystore vào Firebase Console.

---

## 4. Đóng gói iOS (IPA) từ máy Windows bằng EAS Build

EAS Build biên dịch ứng dụng iOS trên hạ tầng macOS đám mây của Expo, **không yêu cầu bạn phải sở hữu máy Mac vật lý**.

### Yêu cầu tài khoản Apple Developer & Chứng chỉ ký
1. Đăng ký tài khoản **Apple Developer Program** (99 USD/năm) tại https://developer.apple.com.
2. Tạo **App ID (Bundle Identifier)** trùng với `EXPO_PUBLIC_IOS_BUNDLE_ID` (mặc định `com.feedstockmanager.app`).
3. Đặt `GoogleService-Info.plist` vào thư mục gốc dự án (và điền `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` trong `.env`).
4. Khi chạy EAS Build trên Windows, đăng nhập Apple ID ngay trong terminal — EAS CLI sẽ tự động sinh và quản lý:
   - **Distribution Certificate (`.p12`)**
   - **Provisioning Profile** (Ad Hoc cho test nội bộ hoặc App Store cho TestFlight/App Store)
   - Với bản **Internal Ad Hoc IPA** cài trực tiếp lên iPhone thử nghiệm, đăng ký **UDID** thiết bị iPhone qua lệnh:
     ```powershell
     npx.cmd eas device:create
     ```

### Lệnh Build IPA
- **IPA cài thử nghiệm nội bộ (Ad Hoc / Internal):**
  ```powershell
  npx.cmd eas build -p ios --profile preview
  ```
- **IPA phát hành TestFlight / App Store (`production`):**
  ```powershell
  npx.cmd eas build -p ios --profile production
  npx.cmd eas submit -p ios --profile production
  ```
- **Kiểm tra đăng nhập Google trên iPhone thực:**
  1. Cài bản IPA (qua link EAS Ad Hoc hoặc TestFlight).
  2. Chạm **Continue with Google** -> xác nhận URL Scheme `com.googleusercontent.apps....` chuyển hướng về app thành công và tạo document `users/{uid}/profile/main` trên Firestore.
