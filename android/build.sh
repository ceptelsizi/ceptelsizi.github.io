set -e
# İmza şifresi depoda tutulmaz: KEYSTORE_PASS ortam değişkeni ile verilir.
cd /home/claude/telsiz-apk
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
VER=$(grep -o 'versionName="[^"]*"' AndroidManifest.xml | cut -d'"' -f2)
rm -rf gen obj out; mkdir -p gen obj out
aapt package -f -m -J gen -M AndroidManifest.xml -S res -I $SDK
javac -nowarn -source 8 -target 8 -bootclasspath $SDK -d obj gen/com/ozdemir/telsiz/R.java src/com/ozdemir/telsiz/*.java 2>&1 | grep -v "warning" || true
dalvik-exchange --dex --output=out/classes.dex obj
aapt package -f -M AndroidManifest.xml -S res -A assets -I $SDK -F out/base.apk
cd out && aapt add base.apk classes.dex >/dev/null && cd ..
zipalign -f 4 out/base.apk out/aligned.apk
[ -f imza/telsiz.keystore ] || { mkdir -p imza; keytool -genkeypair -keystore imza/telsiz.keystore -alias telsiz -keyalg RSA -keysize 2048 -validity 20000 -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" -dname "CN=Ozdemir ALTUNTAS, O=Ozdemir Telsiz, C=TR" >/dev/null 2>&1; }
apksigner sign --ks imza/telsiz.keystore --ks-pass pass:"$KEYSTORE_PASS" --key-pass pass:"$KEYSTORE_PASS" --out "out/CepTelsizi-v$VER.apk" out/aligned.apk
apksigner verify -v "out/CepTelsizi-v$VER.apk" | head -4
ls -la out/*.apk
