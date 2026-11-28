# Hướng dẫn cài đặt môi trường phát triển trên Windows 10 / 11

## 1. Công cụ bắt buộc
1. **Node.js LTS (>= 20.x / 22.x / 24.x)** và **Git for Windows**:
   - Tải tại https://nodejs.org và https://git-scm.com.
   - Kiểm tra phiên bản:
     ```powershell
     node -v
     npm.cmd -v
     git --version
     ```
2. **Lưu ý PowerShell ExecutionPolicy trên Windows**:
   - Nếu PowerShell chặn `npm.ps1` / `npx.ps1`, dùng `npm.cmd` và `npx.cmd`, hoặc mở quyền cho user hiện tại:
     ```powershell
     Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
     ```
3. **Android Studio + Android SDK (để chạy Emulator / test USB trên Windows)**:
   - Cài Android Studio, mở **SDK Manager** cài **Android SDK Platform 35/36**, **Android SDK Build-Tools**, **Android Emulator**, **Platform-Tools (`adb`)**.
   - Thiết lập biến môi trường Windows:
     - `ANDROID_HOME = %LOCALAPPDATA%\Android\Sdk`
     - Thêm vào `Path`: `%ANDROID_HOME%\platform-tools` và `%ANDROID_HOME%\emulator`.
4. **Java JDK 17 (Temurin / Android Studio JBR)** (chỉ cần nếu build Android cục bộ bằng `npx expo run:android`; **EAS Build cloud không yêu cầu JDK trên máy Windows**):
   - Tải Eclipse Adoptium JDK 17 tại https://adoptium.net nếu cần build local.
5. **Tài khoản Expo & EAS CLI** (để build APK/AAB/IPA trên cloud):
   ```powershell
   npm.cmd install -g eas-cli
   eas login
   ```

## 2. Cài đặt dự án FeedStock Manager
```powershell
cd "d:\Projects\AppAndroid\FeedStock Manager"
npm.cmd install
Copy-Item .env.example .env
```
Sau đó điền thông tin Firebase & Google OAuth vào `.env` theo hướng dẫn tại [FIREBASE_SETUP.md](./FIREBASE_SETUP.md).

## 3. Chạy kiểm tra chất lượng mã nguồn
```powershell
npm.cmd run typecheck
npm.cmd test
npx.cmd expo-doctor
```
