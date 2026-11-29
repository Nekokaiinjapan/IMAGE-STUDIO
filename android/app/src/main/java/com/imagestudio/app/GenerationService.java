package com.imagestudio.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/**
 * 生成期间的前台服务：只负责让进程活着，别被系统冻结/回收。
 * 真正的请求仍在 WebView 里跑。
 */
public class GenerationService extends Service {
    private static final String CHANNEL_ONGOING = "gen_ongoing";
    private static final int NOTIF_ONGOING = 1001;
    static final String EXTRA_LABEL = "label";

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String label = intent != null ? intent.getStringExtra(EXTRA_LABEL) : null;
        if (label == null || label.isEmpty()) label = "正在生成图片…";
        createChannel();
        startForeground(NOTIF_ONGOING, build(label));
        // 不要在进程被回收后重启服务：那时 intent 为 null，只会挂出一条没人管的通知
        return START_NOT_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ONGOING) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ONGOING, "生成任务", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("生成图片时保持后台运行");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private Notification build(String label) {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, flags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ONGOING)
                : new Notification.Builder(this);

        return builder
                .setContentTitle("Image Studio")
                .setContentText(label)
                .setSmallIcon(android.R.drawable.stat_sys_upload)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }

    static void start(Context ctx, String label) {
        Intent intent = new Intent(ctx, GenerationService.class);
        intent.putExtra(EXTRA_LABEL, label);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
        } catch (Exception ignored) {
            // 后台启动受限时忽略，请求本身仍会继续
        }
    }

    static void stop(Context ctx) {
        try {
            ctx.stopService(new Intent(ctx, GenerationService.class));
        } catch (Exception ignored) {
        }
    }
}
