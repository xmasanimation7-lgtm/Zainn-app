# Android Development Guide

This document explains how to build and run the Android application.

## Prerequisites

### Required Tools
- **Android SDK**: Download from [Android Studio](https://developer.android.com/studio)
- **Java Development Kit (JDK)**: Version 11 or higher
- **Node.js**: Version 16 or higher
- **npm**: Comes with Node.js

### Environment Setup

#### 1. Set Android SDK Path
Add these to your system environment variables or `.bashrc`/`.zshrc`:

```bash
export ANDROID_HOME=$HOME/Android/sdk
export PATH=$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/tools:$ANDROID_HOME/platform-tools
```

#### 2. Install Android SDK Components
```bash
# Using sdkmanager
sdkmanager "platform-tools"
sdkmanager "platforms;android-34"
sdkmanager "build-tools;34.0.0"
sdkmanager "system-images;android-34;google_apis;arm64-v8a"
```

#### 3. Create Android Virtual Device (Emulator)
```bash
avdmanager create avd -n Pixel_API_34 -k "system-images;android-34;google_apis;arm64-v8a" -d "Pixel 5"
```

## Installation Steps

### 1. Install Dependencies
```bash
npm install
```

### 2. Build Web Assets
```bash
npm run build
# or for development build
npm run build:dev
```

### 3. Prepare Android Project
```bash
cd android
chmod +x gradlew
./gradlew dependencies
cd ..
```

## Available Commands

### Development & Building

#### Build Debug APK
```bash
npm run android:build-debug
```
Creates an unsigned debug APK for testing on emulators or devices.

#### Build Release APK
```bash
npm run android:build-release
```
Creates a signed release APK (requires signing configuration).

#### Build App Bundle (AAB)
```bash
npm run android:build-bundle
```
Creates an App Bundle for distribution on Google Play Store.

### Running on Devices

#### List Connected Devices
```bash
npm run android:list-devices
```
Shows all connected Android devices and emulators.

#### Start Emulator
```bash
npm run android:start-emulator
```
Launches the Pixel API 31 Android emulator.

#### Install Debug APK
```bash
npm run android:install-debug
```
Installs the debug APK on connected device/emulator.

#### Run on Device
```bash
npm run android:run-on-device
```
Builds, installs, and runs the app on connected device.

### Testing

#### Run Unit Tests
```bash
npm run android:test
```
Executes all unit tests in the Android project.

#### Run Instrumented Tests (on device/emulator)
```bash
npm run android:connected-test
```
Runs UI/integration tests on connected device or emulator.

#### Lint Check
```bash
npm run android:lint
```
Runs Android linter to check code quality.

#### Run All Checks
```bash
npm run android:check
```
Runs lint, unit tests, and other quality checks.

### Device Management

#### View ADB Devices
```bash
npm run android:connect-device
```
Shows connected devices and their connection status.

#### View Logcat Output
```bash
npm run android:logcat
```
Streams device logs to console.

#### Clear App Data
```bash
npm run android:clear-data
```
Clears all app data from the device.

#### Uninstall App
```bash
npm run android:uninstall
```
Removes the app from the device.

### Project Management

#### Clean Build Files
```bash
npm run android:clean
```
Removes all build artifacts and intermediate files.

## Full Development Workflow

### 1. Initial Setup
```bash
npm install
npm run build
npm run android:build-debug
```

### 2. Start Development
```bash
npm run android:start-emulator
# Wait for emulator to fully start
npm run android:list-devices
npm run android:install-debug
```

### 3. During Development
```bash
# Watch for code changes
npm run dev

# Rebuild when needed
npm run build
npm run android:build-debug
npm run android:install-debug

# View logs
npm run android:logcat
```

### 4. Testing Before Release
```bash
npm run android:test
npm run android:lint
npm run android:connected-test
```

### 5. Build for Release
```bash
npm run build
npm run android:build-release
# or for Google Play
npm run android:build-bundle
```

## CI/CD with CodeMagic

The `codemagic.yaml` file contains multiple workflows:

### Workflows Available

1. **android-development**: Development build with debug APK
2. **android-debug**: Debug build with unit tests
3. **android-release**: Production release build with signing and Google Play publishing
4. **android-emulator**: Automated testing on emulator

### Environment Variables Required for CI/CD

For production releases, configure these in CodeMagic:
- `KEYSTORE_FILE`: Base64-encoded keystore file
- `KEYSTORE_PASSWORD`: Keystore password
- `KEY_ALIAS`: Key alias name
- `KEY_PASSWORD`: Key password
- `GCLOUD_SERVICE_ACCOUNT_CREDENTIALS`: Google Cloud credentials (for Play Store)

## Troubleshooting

### Issue: "gradlew: permission denied"
```bash
chmod +x android/gradlew
```

### Issue: "ANDROID_HOME not set"
```bash
export ANDROID_HOME=$HOME/Android/sdk
export PATH=$PATH:$ANDROID_HOME/tools:$ANDROID_HOME/platform-tools
```

### Issue: "Android SDK not found"
Download and install Android Studio from [developer.android.com](https://developer.android.com/studio)

### Issue: Emulator won't start
```bash
# Kill existing processes
adb kill-server
# Restart emulator
npm run android:start-emulator
```

### Issue: APK size too large
```bash
cd android
./gradlew bundleRelease --build-cache
cd ..
```

## Android Studio Integration

To open the Android project in Android Studio:
1. Open Android Studio
2. Select "Open an existing Android Studio project"
3. Navigate to the `android/` directory
4. Click "OK"

The IDE will automatically sync Gradle files and download dependencies.

## Signing Configuration for Release

Create `android/keystore.properties`:
```properties
storeFile=keystore.jks
storePassword=your_store_password
keyAlias=your_key_alias
keyPassword=your_key_password
```

## References

- [Android Documentation](https://developer.android.com/docs)
- [Gradle Build System](https://developer.android.com/build)
- [Google Play Console](https://play.google.com/console)
- [CodeMagic CI/CD](https://codemagic.io/)
