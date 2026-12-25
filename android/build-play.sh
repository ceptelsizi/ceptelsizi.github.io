#!/bin/bash
# Google Play sürümü (AAB): com.ozdemir.ceptelsizi · hedef API 36 · geliştirici takibi kapalı
set -e
SRC=/home/claude/telsiz-apk
W=/home/claude/telsiz-play
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
BT=/home/claude/tools/bundletool.jar
VER=$(grep -o 'versionName="[^"]*"' $SRC/AndroidManifest.xml | cut -d'"' -f2)
VC=$(grep -o 'versionCode="[^"]*"' $SRC/AndroidManifest.xml | cut -d'"' -f2)
rm -rf $W; mkdir -p $W/{gen,obj,mod/manifest,mod/dex,out}
cp -r $SRC/res $SRC/src $W/
sed -i 's/static final boolean PLAY = false;/static final boolean PLAY = true;/' $W/src/com/ozdemir/telsiz/Flavor.java
python3 - "$SRC/AndroidManifest.xml" "$W/AndroidManifest.xml" <<'PY'
import sys,re
s=open(sys.argv[1]).read()
s=s.replace('package="com.ozdemir.telsiz"','package="com.ozdemir.ceptelsizi"')
s=re.sub(r'<uses-sdk[^>]*/>','<uses-sdk android:minSdkVersion="23" android:targetSdkVersion="36" />',s)
s=s.replace('<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />','<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />\n    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />\n    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />')
s=s.replace('android:name=".MainActivity"','android:name="com.ozdemir.telsiz.MainActivity"').replace('android:name=".TelsizService"','android:name="com.ozdemir.telsiz.TelsizService"')
open(sys.argv[2],'w').write(s)
PY
cd $W
aapt2 compile --dir res -o compiled.zip
aapt2 link --proto-format -o base-proto.zip -I $SDK --manifest AndroidManifest.xml --min-sdk-version 23 --target-sdk-version 36 \
  --version-code $VC --version-name $VER --java gen --custom-package com.ozdemir.telsiz --auto-add-overlay compiled.zip
javac -nowarn -source 8 -target 8 -bootclasspath $SDK -d obj gen/com/ozdemir/telsiz/R.java src/com/ozdemir/telsiz/*.java 2>&1 | grep -v "warning" || true
dalvik-exchange --dex --output=mod/dex/classes.dex obj
cd mod && unzip -q ../base-proto.zip && mv AndroidManifest.xml manifest/ && python3 /home/claude/tools/patch_manifest.py manifest/AndroidManifest.xml
mkdir -p assets && cp -r $SRC/assets/. assets/
zip -qr ../base.zip manifest dex res resources.pb assets && cd ..
java -jar $BT build-bundle --modules=base.zip --output=out/unsigned.aab
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore $SRC/imza/telsiz.keystore -storepass "$KEYSTORE_PASS" -signedjar "out/CepTelsizi-Play-v$VER.aab" out/unsigned.aab telsiz >/dev/null
java -jar $BT validate --bundle="out/CepTelsizi-Play-v$VER.aab" | head -3
java -jar $BT build-apks --bundle="out/CepTelsizi-Play-v$VER.aab" --output=out/test.apks --mode=universal --ks=$SRC/imza/telsiz.keystore --ks-pass=pass:$KEYSTORE_PASS --ks-key-alias=telsiz --key-pass=pass:$KEYSTORE_PASS --overwrite
cd out && unzip -o -q test.apks universal.apk && mv universal.apk "CepTelsizi-Play-v$VER-test.apk" && ls -la *.aab *.apk
