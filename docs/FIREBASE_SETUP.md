# Hướng dẫn cấu hình Firebase & Google Sign-In

## 1. Tạo Firebase Project
1. Truy cập [Firebase Console](https://console.firebase.google.com/) và tạo project mới (ví dụ `feedstock-manager`).
2. Thêm ứng dụng **Web** để lấy cấu hình client SDK (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. Thêm ứng dụng **Android** với Package name khớp `EXPO_PUBLIC_ANDROID_PACKAGE` (mặc định `com.feedstockmanager.app`), điền SHA-1 & SHA-256 keystore (debug & EAS release) rồi tải `google-services.json` đặt ở thư mục gốc dự án.
4. Thêm ứng dụng **iOS** với Bundle ID khớp `EXPO_PUBLIC_IOS_BUNDLE_ID` (mặc định `com.feedstockmanager.app`), tải `GoogleService-Info.plist` đặt ở thư mục gốc dự án.

> **Bảo mật:** Không đưa Firebase Admin SDK, `serviceAccountKey.json`, private key hoặc mật khẩu Google vào source code. Các file `.env`, `google-services.json`, `GoogleService-Info.plist` đã được cấu hình trong `.gitignore`.

## 2. Bật Firebase Authentication (Google Sign-In)
1. Vào **Build -> Authentication -> Sign-in method -> Add new provider -> Google**.
2. Bật **Enable**, chọn Support email và lưu lại.
3. Trong mục **Web SDK configuration**, sao chép **Web client ID** (dạng `...apps.googleusercontent.com`) vào biến `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` trong `.env`.
4. Với iOS, mở `GoogleService-Info.plist`, lấy `CLIENT_ID` cho `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` và `REVERSED_CLIENT_ID` cho `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME`.

### Cấu hình SHA-1 / SHA-256 trên Android
- **Local Debug Keystore:**
  ```powershell
  keytool -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android
  ```
- **EAS Build Keystore:**
  Chạy `npx eas credentials -p android`, lấy **SHA-1 Certificate Fingerprint** và **SHA-256** để dán vào Firebase Console -> Project Settings -> Android App -> Add fingerprint.

## 3. Khởi tạo Cloud Firestore & Security Rules
1. Vào **Build -> Firestore Database -> Create database** (khuyến nghị region `asia-southeast1` Singapore cho độ trễ thấp tại Việt Nam).
2. Triển khai file `firestore.rules` và `firestore.indexes.json` từ thư mục gốc dự án:
   ```powershell
   npm install -g firebase-tools
   firebase login
   firebase deploy --only firestore:rules,firestore:indexes
   ```
   Hoặc dán trực tiếp nội dung [firestore.rules](../firestore.rules) vào tab **Firestore Database -> Rules**.

## 4. Cấu hình biến môi trường `.env`
Sao chép `.env.example` thành `.env` và điền đầy đủ giá trị:
```powershell
Copy-Item .env.example .env
```
