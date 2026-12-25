package com.ozdemir.telsiz;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** Ekran kapalıyken de telsizin dinlemeye devam etmesi için ön plan servisi. */
public class TelsizService extends Service {
    private static final String CH = "telsiz_dinleme";
    private PowerManager.WakeLock lock;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                Class<?> chCls = Class.forName("android.app.NotificationChannel");
                Object ch = chCls.getConstructor(String.class, CharSequence.class, int.class)
                        .newInstance(CH, "Telsiz dinleme", 2);
                NotificationManager.class.getMethod("createNotificationChannel", chCls).invoke(nm, ch);
                b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(this, CH);
            } catch (Exception e) {
                b = new Notification.Builder(this);
            }
        } else {
            b = new Notification.Builder(this);
        }
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | 0x04000000);
        Notification n = b.setContentTitle("Cep Telsizi dinlemede")
                .setContentText("Ekran kapalıyken de konuşmaları duyarsın")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(pi)
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            // Android 14+: dinleme (mediaPlayback) + mikrofon izni varsa Bluetooth PTT ile konuşma (microphone)
            int type = 2;
            try { if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) type |= 128; } catch (Exception ignored) {}
            try {
                Service.class.getMethod("startForeground", int.class, Notification.class, int.class).invoke(this, 446, n, type);
            } catch (Exception e) {
                try { Service.class.getMethod("startForeground", int.class, Notification.class, int.class).invoke(this, 446, n, 2); }
                catch (Exception e2) { startForeground(446, n); }
            }
        } else startForeground(446, n);
        if (lock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            lock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "telsiz:dinle");
            lock.acquire();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        if (lock != null && lock.isHeld()) lock.release();
        lock = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
