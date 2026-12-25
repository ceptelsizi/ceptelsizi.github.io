package com.ozdemir.telsiz;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.net.Uri;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.widget.EditText;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Vibrator;
import android.view.HapticFeedbackConstants;
import android.view.KeyEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.InputStream;

public class MainActivity extends Activity {
    private static final String BASE = "https://telsiz.local/";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#34373c"));
        w.setNavigationBarColor(Color.parseColor("#1a1b1e"));
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#2a2c31"));
        web.setHapticFeedbackEnabled(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.addJavascriptInterface(new Bridge(), "Android");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (url.startsWith(BASE)) {
                    String path = url.substring(BASE.length());
                    int q = path.indexOf('?');
                    if (q >= 0) path = path.substring(0, q);
                    if (path.length() == 0) path = "index.html";
                    try {
                        InputStream in = getAssets().open(path);
                        String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "application/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
                        return new WebResourceResponse(mime, "utf-8", in);
                    } catch (Exception e) {
                        return null;
                    }
                }
                return null;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(new Runnable() {
                    public void run() { request.grant(request.getResources()); }
                });
            }
            // Uygulama içi uyarı/soru pencereleri: başlıkta "Cep Telsizi" yazar
            @Override
            public boolean onJsAlert(WebView v, String url, String msg, final JsResult res) {
                new AlertDialog.Builder(MainActivity.this).setTitle("Cep Telsizi").setMessage(msg)
                        .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { res.confirm(); } })
                        .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { res.cancel(); } }).show();
                return true;
            }
            @Override
            public boolean onJsConfirm(WebView v, String url, String msg, final JsResult res) {
                new AlertDialog.Builder(MainActivity.this).setTitle("Cep Telsizi").setMessage(msg)
                        .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { res.confirm(); } })
                        .setNegativeButton(android.R.string.cancel, new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { res.cancel(); } })
                        .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { res.cancel(); } }).show();
                return true;
            }
            @Override
            public boolean onJsPrompt(WebView v, String url, String msg, String def, final JsPromptResult res) {
                final EditText in = new EditText(MainActivity.this);
                in.setText(def == null ? "" : def); in.setSelection(in.getText().length()); in.setSingleLine(true);
                new AlertDialog.Builder(MainActivity.this).setTitle("Cep Telsizi").setMessage(msg).setView(in)
                        .setPositiveButton(android.R.string.ok, new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { res.confirm(in.getText().toString()); } })
                        .setNegativeButton(android.R.string.cancel, new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { res.cancel(); } })
                        .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { res.cancel(); } }).show();
                return true;
            }
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, true);
            }
        });

        setContentView(web);
        goFullscreen();
        askPermissions();
        registerBack();
        web.loadUrl(BASE + "index.html");
    }

    /** Tam ekran: üst durum çubuğu ve alttaki gezinme çubuğu/çizgisi gizlenir.
     *  Kenardan kaydırınca geçici olarak görünür, böylece uygulamadan çıkmak engellenmez. */
    private void goFullscreen() {
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS);
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                WindowManager.LayoutParams lp = w.getAttributes();
                WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(lp, 1);
                w.setAttributes(lp);
            } catch (Exception ignored) {}
        }
        w.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goFullscreen();
    }

    @Override
    protected void onResume() {
        super.onResume();
        goFullscreen();
    }

    private void askPermissions() {
        if (Build.VERSION.SDK_INT >= 23) {
            boolean mic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            boolean loc = checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            boolean ntf = Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
            if (!mic || !loc || !ntf) {
                if (Build.VERSION.SDK_INT >= 33)
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, "android.permission.POST_NOTIFICATIONS"}, 7);
                else
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 7);
            }
        }
    }

    // Bluetooth / kulaklık / gidon PTT tuşları
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean ptt = k == KeyEvent.KEYCODE_HEADSETHOOK || k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
                || k == KeyEvent.KEYCODE_MEDIA_PLAY || k == KeyEvent.KEYCODE_MEDIA_PAUSE
                || k == KeyEvent.KEYCODE_MEDIA_NEXT || k == KeyEvent.KEYCODE_MEDIA_PREVIOUS
                || k == KeyEvent.KEYCODE_F1 || k == KeyEvent.KEYCODE_F2 || k == 286 /* KEYCODE_PTT? */;
        if (ptt && web != null) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                web.evaluateJavascript("window.btKey && window.btKey(" + k + ")", null);
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    /** Android 13+: geri hareketi (yeni sistem) uygulamayı kapatmasın, arka plana alsın. */
    private void registerBack() {
        if (Build.VERSION.SDK_INT < 33) return;
        try {
            Class<?> cbCls = Class.forName("android.window.OnBackInvokedCallback");
            Object cb = java.lang.reflect.Proxy.newProxyInstance(cbCls.getClassLoader(), new Class<?>[]{cbCls}, new java.lang.reflect.InvocationHandler() {
                public Object invoke(Object proxy, java.lang.reflect.Method m, Object[] args) {
                    if ("onBackInvoked".equals(m.getName())) moveTaskToBack(true);
                    else if ("hashCode".equals(m.getName())) return System.identityHashCode(proxy);
                    else if ("equals".equals(m.getName())) return proxy == args[0];
                    else if ("toString".equals(m.getName())) return "TelsizBack";
                    return null;
                }
            });
            Object disp = Activity.class.getMethod("getOnBackInvokedDispatcher").invoke(this);
            Class<?> dCls = Class.forName("android.window.OnBackInvokedDispatcher");
            dCls.getMethod("registerOnBackInvokedCallback", int.class, cbCls).invoke(disp, 0, cb);
        } catch (Exception ignored) {}
    }

    @Override
    protected void onDestroy() {
        try { stopService(new Intent(this, TelsizService.class)); } catch (Exception ignored) {}
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** Titreşim: Android 8+ cihazlarda güç ayarlı (VibrationEffect), eskilerde normal. */
    private void buzz(int ms, int amp) {
        try {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                Class<?> ve = Class.forName("android.os.VibrationEffect");
                Object eff = ve.getMethod("createOneShot", long.class, int.class).invoke(null, (long) ms, amp);
                Vibrator.class.getMethod("vibrate", ve).invoke(v, eff);
            } else v.vibrate(ms);
        } catch (Exception e) {
            try { ((Vibrator) getSystemService(VIBRATOR_SERVICE)).vibrate(ms); } catch (Exception ignored) {}
        }
    }

    class Bridge {
        @JavascriptInterface
        public void background(boolean on) {
            Intent i = new Intent(MainActivity.this, TelsizService.class);
            if (on) {
                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Context.class.getMethod("startForegroundService", Intent.class).invoke(MainActivity.this, i);
                    } catch (Exception ex) { startService(i); }
                } else startService(i);
            } else stopService(i);
        }
        @JavascriptInterface
        public void keepScreen(final boolean on) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
        @JavascriptInterface
        public void vibrate(int ms) { buzz(ms, 255); }
        /** Tuş kilidi açıkken ekran yönü olduğu gibi kalsın (yan ise yan, dik ise dik). */
        @JavascriptInterface
        public void orient(final boolean lock) {
            runOnUiThread(new Runnable() {
                public void run() {
                    setRequestedOrientation(lock ? 14 /* SCREEN_ORIENTATION_LOCKED */ : -1 /* UNSPECIFIED */);
                }
            });
        }
        /** Yönetici bildirimi: kim hangi kanala girdi (yalnızca test sürümü). */
        @JavascriptInterface
        public void notify(String title, String text) {
            try {
                android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                android.app.Notification.Builder b;
                if (Build.VERSION.SDK_INT >= 26) {
                    try {
                        Class<?> chCls = Class.forName("android.app.NotificationChannel");
                        Object ch = chCls.getConstructor(String.class, CharSequence.class, int.class).newInstance("yonetici", "Yönetici bildirimleri", 4);
                        android.app.NotificationManager.class.getMethod("createNotificationChannel", chCls).invoke(nm, ch);
                        b = android.app.Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(MainActivity.this, "yonetici");
                    } catch (Exception e) { b = new android.app.Notification.Builder(MainActivity.this); }
                } else b = new android.app.Notification.Builder(MainActivity.this);
                Intent open = new Intent(MainActivity.this, MainActivity.class);
                open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                android.app.PendingIntent pi = android.app.PendingIntent.getActivity(MainActivity.this, 1, open, android.app.PendingIntent.FLAG_UPDATE_CURRENT | 0x04000000);
                b.setContentTitle(title).setContentText(text).setSmallIcon(R.mipmap.ic_launcher).setContentIntent(pi).setAutoCancel(true);
                if (Build.VERSION.SDK_INT < 26) b.setDefaults(android.app.Notification.DEFAULT_SOUND | android.app.Notification.DEFAULT_VIBRATE).setPriority(1);
                nm.notify((int) (System.currentTimeMillis() % 100000) + 1000, b.build());
            } catch (Exception e) { }
        }
        /** Tuşa basınca gerçek tuş hissi: 1 = kısa tık, 2 = bas-konuş (daha güçlü). */
        @JavascriptInterface
        public void tap(final int kind) {
            runOnUiThread(new Runnable() {
                public void run() {
                    boolean ok = web.performHapticFeedback(kind == 2 ? HapticFeedbackConstants.LONG_PRESS : HapticFeedbackConstants.VIRTUAL_KEY,
                            HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING | HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING);
                    if (!ok || kind == 2) buzz(kind == 2 ? 40 : 20, kind == 2 ? 255 : 180);
                }
            });
        }
        @JavascriptInterface
        public void share(String text) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("text/plain");
                i.putExtra(Intent.EXTRA_SUBJECT, "Cep Telsizi");
                i.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "Cep Telsizi"));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public void openUrl(String url) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
        }
        @JavascriptInterface
        public String version() { return "1.4.9"; }
        @JavascriptInterface
        public boolean play() { return Flavor.PLAY; }
    }
}
