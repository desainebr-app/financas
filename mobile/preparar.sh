#!/bin/sh
# Creates the Android project from scratch and applies Tino's icon, version and privacy settings.
set -e
cd "$(dirname "$0")/.."
npx cap add android
res=android/app/src/main/res
find $res -name 'splash.png' -delete
find $res -path '*mipmap-*dpi/*' -name 'ic_launcher*.png' -delete
cp mobile/tino_logo.xml mobile/splash.xml $res/drawable/
cp mobile/ic_launcher_background.xml mobile/styles.xml $res/values/
cp mobile/ic_launcher.xml $res/mipmap-anydpi-v26/ic_launcher.xml
cp mobile/ic_launcher.xml $res/mipmap-anydpi-v26/ic_launcher_round.xml
version=$(node -p "require('./mobile/versao.json').version")
code=$(node -p "require('./mobile/versao.json').code")
sed -i "s/versionCode 1\$/versionCode $code/; s/versionName \"1.0\"/versionName \"$version\"/" android/app/build.gradle
# the login session must not be copied to cloud backups
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' android/app/src/main/AndroidManifest.xml
grep -q "versionCode $code" android/app/build.gradle
grep -q "versionName \"$version\"" android/app/build.gradle
grep -q 'allowBackup="false"' android/app/src/main/AndroidManifest.xml
