import fs from 'node:fs';
import path from 'node:path';

/**
 * Configures the generated Capacitor Android project for 100% 10-foot Android TV / Google TV:
 * 1. Installs official VISTUNO app icon and 16:9 Android TV Leanback banner.
 * 2. Allows cleartext HTTP & custom network security config for user IPTV playlists/streams.
 * 3. Adds BOTH native hardware open-source player engines to android/app/build.gradle:
 *    - AndroidX Media3 ExoPlayer 1.5.1 (Apache 2.0) — Default 4K TV hardware player
 *    - VideoLAN LibVLC 3.6.3 (LGPLv2.1) — Universal native VLC alternative engine
 *    Filtered to ARM ABIs (armeabi-v7a, arm64-v8a) for compact TV APKs.
 * 4. Generates NativePlayerActivity.java (ExoPlayer 4K with turquoise D-Pad draggable TimeBar)
 *    and VlcPlayerActivity.java (LibVLC native player with D-Pad draggable SeekBar).
 * 5. Patches MainActivity.java with @JavascriptInterface ("VistunoNative") exposing play(),
 *    playVlc(), and openExternal(), plus hardware WebView tuning & D-Pad routing.
 */

const resDir = 'android/app/src/main/res';
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
const gradlePath = 'android/app/build.gradle';
const javaPkgDir = 'android/app/src/main/java/com/vistuno/play';
const xmlDir = path.join(resDir, 'xml');
const drawableDir = path.join(resDir, 'drawable');

fs.mkdirSync(xmlDir, { recursive: true });
fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(javaPkgDir, { recursive: true });

// 1. Copy official VISTUNO TV Banner & App Icons into Android resources
const appIconSrc = 'public/vistuno-app-icon.png';
const tvBannerSrc = 'public/vistuno-tv-banner.png';

if (fs.existsSync(tvBannerSrc)) {
  fs.copyFileSync(tvBannerSrc, path.join(drawableDir, 'tv_banner.png'));
  console.log('Installed Android TV Leanback banner -> res/drawable/tv_banner.png');
}

if (fs.existsSync(appIconSrc)) {
  const mipmapDirs = [
    'mipmap-mdpi',
    'mipmap-hdpi',
    'mipmap-xhdpi',
    'mipmap-xxhdpi',
    'mipmap-xxxhdpi',
  ];
  for (const d of mipmapDirs) {
    const fullDir = path.join(resDir, d);
    fs.mkdirSync(fullDir, { recursive: true });
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher.png'));
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher_round.png'));
    fs.copyFileSync(appIconSrc, path.join(fullDir, 'ic_launcher_foreground.png'));
  }

  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anydpiDir)) {
    fs.rmSync(anydpiDir, { recursive: true, force: true });
  }
  console.log('Installed official VISTUNO launcher icons across all mipmap densities.');
}

// 2. Network security config (allows user-provided HTTP IPTV streams/servers)
fs.writeFileSync(
  path.join(xmlDir, 'network_security_config.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`,
  'utf8'
);

// 3. Inject AndroidX Media3 ExoPlayer + VideoLAN LibVLC dependencies & ARM TV abiFilters into build.gradle
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');

  if (!gradle.includes('abiFilters')) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {
        ndk {
            abiFilters "armeabi-v7a", "arm64-v8a"
        }`
    );
  }

  if (!gradle.includes('androidx.media3:media3-exoplayer')) {
    const nativePlayerDeps = `
    // VISTUNO Native 4K Hardware Player #1: AndroidX Media3 ExoPlayer (Default — Apache 2.0)
    implementation "androidx.media3:media3-exoplayer:1.5.1"
    implementation "androidx.media3:media3-exoplayer-hls:1.5.1"
    implementation "androidx.media3:media3-exoplayer-dash:1.5.1"
    implementation "androidx.media3:media3-exoplayer-rtsp:1.5.1"
    implementation "androidx.media3:media3-datasource:1.5.1"
    implementation "androidx.media3:media3-ui:1.5.1"

    // VISTUNO Native Universal Player #2: VideoLAN LibVLC (LGPLv2.1)
    implementation "org.videolan.android:libvlc-all:3.6.3"
`;
    gradle = gradle.replace(/dependencies\s*\{/, `dependencies {${nativePlayerDeps}`);
  }

  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log('Added Media3 ExoPlayer 1.5.1 & LibVLC 3.6.3 dependencies + ARM TV abiFilters.');
}

// 4. Patch AndroidManifest.xml (Leanback TV, cleartext HTTP, hardware acceleration, NativePlayerActivity & VlcPlayerActivity)
let xml = fs.readFileSync(manifestPath, 'utf8');
const bannerAttr = fs.existsSync(tvBannerSrc)
  ? 'android:banner="@drawable/tv_banner"'
  : 'android:banner="@mipmap/ic_launcher"';

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace(
    '<application',
    `<application android:usesCleartextTraffic="true" android:hardwareAccelerated="true" android:largeHeap="true" ${bannerAttr}`
  );
}

if (!xml.includes('android:networkSecurityConfig')) {
  xml = xml.replace(
    '<application',
    '<application android:networkSecurityConfig="@xml/network_security_config"'
  );
}

if (!xml.includes('android.software.leanback')) {
  xml = xml.replace(
    '<application',
    '<uses-feature android:name="android.software.leanback" android:required="false" />\n    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />\n    <application'
  );
}

if (!xml.includes('LEANBACK_LAUNCHER')) {
  xml = xml.replace(
    '<category android:name="android.intent.category.LAUNCHER" />',
    '<category android:name="android.intent.category.LAUNCHER" />\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />'
  );
}

if (!xml.includes('NativePlayerActivity')) {
  const nativeActivitiesXml = `
        <activity
            android:name=".NativePlayerActivity"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:exported="false"
            android:launchMode="singleTop"
            android:screenOrientation="sensorLandscape"
            android:theme="@style/Theme.AppCompat.NoActionBar" />
        <activity
            android:name=".VlcPlayerActivity"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:exported="false"
            android:launchMode="singleTop"
            android:screenOrientation="sensorLandscape"
            android:theme="@style/Theme.AppCompat.NoActionBar" />
    </application>`;
  xml = xml.replace('</application>', nativeActivitiesXml);
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('AndroidManifest.xml & network_security_config.xml patched successfully.');

// 5. Generate NativePlayerActivity.java (ExoPlayer 4K with D-Pad Selectable & Draggable TimeBar)
const nativePlayerJava = `package com.vistuno.play;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.appcompat.app.AppCompatActivity;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultDataSource;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.ui.DefaultTimeBar;
import androidx.media3.ui.PlayerView;

@OptIn(markerClass = UnstableApi.class)
public class NativePlayerActivity extends AppCompatActivity {
    public static final String EXTRA_URL = "url";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_IS_LIVE = "isLive";
    public static final String EXTRA_START_MS = "startMs";
    public static final String EXTRA_BUFFER_SEC = "bufferSec";

    public static final String RESULT_POSITION_SEC = "positionSec";
    public static final String RESULT_DURATION_SEC = "durationSec";
    public static final String RESULT_ERROR = "error";

    private ExoPlayer player;
    private PlayerView playerView;
    private DefaultTimeBar timeBar;
    private ProgressBar loadingSpinner;
    private LinearLayout titleOverlay;
    private boolean isLive = false;
    private String lastErrorMsg = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();

        String streamUrl = getIntent().getStringExtra(EXTRA_URL);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String subtitle = getIntent().getStringExtra(EXTRA_SUBTITLE);
        isLive = getIntent().getBooleanExtra(EXTRA_IS_LIVE, false);
        long startMs = getIntent().getLongExtra(EXTRA_START_MS, 0L);
        int bufferSec = getIntent().getIntExtra(EXTRA_BUFFER_SEC, 30);

        if (streamUrl == null || streamUrl.trim().isEmpty()) {
            finishWithResult("URL de vídeo inválida.");
            return;
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        playerView = new PlayerView(this);
        playerView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        playerView.setBackgroundColor(Color.BLACK);
        playerView.setUseController(true);
        playerView.setControllerShowTimeoutMs(4500);
        playerView.setControllerHideOnTouch(true);
        playerView.setKeepScreenOn(true);
        playerView.setFocusable(true);
        root.addView(playerView);

        // Configure Media3 DefaultTimeBar for crisp VISTUNO turquoise TV D-Pad scrubbing
        View rawTimeBar = playerView.findViewById(androidx.media3.ui.R.id.exo_progress);
        if (rawTimeBar instanceof DefaultTimeBar) {
            timeBar = (DefaultTimeBar) rawTimeBar;
            timeBar.setPlayedColor(Color.parseColor("#14E3C2"));
            timeBar.setScrubberColor(Color.parseColor("#14E3C2"));
            timeBar.setBufferedColor(Color.argb(125, 255, 255, 255));
            timeBar.setUnplayedColor(Color.argb(60, 255, 255, 255));
            timeBar.setKeyTimeIncrement(10000L);
            timeBar.setFocusable(true);
            timeBar.setFocusableInTouchMode(true);
        }

        // Minimalist top title bar synced with PlayerView controller visibility
        titleOverlay = new LinearLayout(this);
        titleOverlay.setOrientation(LinearLayout.VERTICAL);
        titleOverlay.setPadding(dp(28), dp(20), dp(28), dp(32));
        GradientDrawable topFade = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(215, 8, 9, 12), Color.argb(0, 8, 9, 12)}
        );
        titleOverlay.setBackground(topFade);
        titleOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
        ));

        LinearLayout titleRow = new LinearLayout(this);
        titleRow.setOrientation(LinearLayout.HORIZONTAL);
        titleRow.setGravity(Gravity.CENTER_VERTICAL);

        if (isLive) {
            TextView liveBadge = makePill("AO VIVO", "#F43F5E", "#FFFFFF");
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(8);
            titleRow.addView(liveBadge, lp);
        }

        TextView engBadge = makePill("EXOPLAYER", "#151923", "#14E3C2");
        LinearLayout.LayoutParams elp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        elp.rightMargin = dp(10);
        titleRow.addView(engBadge, elp);

        TextView titleView = new TextView(this);
        titleView.setText(title != null && !title.isEmpty() ? title : "VISTUNO");
        titleView.setTextColor(Color.parseColor("#F5F6F8"));
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setSingleLine(true);
        titleRow.addView(titleView);
        titleOverlay.addView(titleRow);

        if (subtitle != null && !subtitle.trim().isEmpty()) {
            TextView subView = new TextView(this);
            subView.setText(subtitle);
            subView.setTextColor(Color.parseColor("#A5AEBC"));
            subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            subView.setSingleLine(true);
            LinearLayout.LayoutParams subLp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            subLp.topMargin = dp(3);
            titleOverlay.addView(subView, subLp);
        }

        root.addView(titleOverlay);

        loadingSpinner = new ProgressBar(this);
        root.addView(loadingSpinner, new FrameLayout.LayoutParams(dp(46), dp(46), Gravity.CENTER));

        setContentView(root);

        playerView.setControllerVisibilityListener(
                (PlayerView.ControllerVisibilityListener) visibility -> titleOverlay.setVisibility(visibility)
        );

        initializeExoPlayer(streamUrl, startMs, bufferSec);
    }

    private TextView makePill(String label, String bgHex, String fgHex) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(Color.parseColor(fgHex));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setPadding(dp(8), dp(3), dp(8), dp(3));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgHex));
        bg.setCornerRadius(dp(99));
        tv.setBackground(bg);
        return tv;
    }

    private void initializeExoPlayer(String streamUrl, long startMs, int bufferSec) {
        int clampedSec = Math.max(6, Math.min(120, bufferSec));
        int minBufferMs = Math.max(15000, clampedSec * 1000);
        int maxBufferMs = Math.max(minBufferMs + 15000, clampedSec * 2000);
        int playbackStartMs = clampedSec <= 10 ? 1200 : 2000;
        int rebufferMs = clampedSec <= 10 ? 2500 : 4000;

        DefaultLoadControl loadControl = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(minBufferMs, maxBufferMs, playbackStartMs, rebufferMs)
                .setPrioritizeTimeOverSizeThresholds(true)
                .build();

        DefaultHttpDataSource.Factory httpFactory = new DefaultHttpDataSource.Factory()
                .setUserAgent("VISTUNO-TV/1.0 (Android TV; ExoPlayer)")
                .setAllowCrossProtocolRedirects(true)
                .setConnectTimeoutMs(12000)
                .setReadTimeoutMs(20000);

        DefaultDataSource.Factory dataSourceFactory = new DefaultDataSource.Factory(this, httpFactory);
        DefaultMediaSourceFactory mediaSourceFactory = new DefaultMediaSourceFactory(dataSourceFactory);

        DefaultRenderersFactory renderersFactory = new DefaultRenderersFactory(this)
                .setExtensionRendererMode(DefaultRenderersFactory.EXTENSION_RENDERER_MODE_PREFER)
                .setEnableDecoderFallback(true);

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
                .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE)
                .setUsage(C.USAGE_MEDIA)
                .build();

        player = new ExoPlayer.Builder(this, renderersFactory)
                .setMediaSourceFactory(mediaSourceFactory)
                .setLoadControl(loadControl)
                .setAudioAttributes(audioAttributes, true)
                .setHandleAudioBecomingNoisy(true)
                .build();

        player.addListener(new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int playbackState) {
                if (loadingSpinner != null) {
                    loadingSpinner.setVisibility(
                            playbackState == Player.STATE_BUFFERING ? View.VISIBLE : View.GONE
                    );
                }
                if (playbackState == Player.STATE_READY && timeBar != null && !isLive) {
                    long dur = player.getDuration();
                    if (dur > 3600_000L) {
                        timeBar.setKeyTimeIncrement(15000L);
                    } else if (dur > 0) {
                        timeBar.setKeyTimeIncrement(10000L);
                    }
                }
            }

            @Override
            public void onPlayerError(@NonNull PlaybackException error) {
                if (loadingSpinner != null) {
                    loadingSpinner.setVisibility(View.GONE);
                }
                lastErrorMsg = "Erro no ExoPlayer (" + error.getErrorCodeName() + "). Tente trocar para VLC Player nas configurações.";
                Toast.makeText(NativePlayerActivity.this, lastErrorMsg, Toast.LENGTH_LONG).show();
            }
        });

        playerView.setPlayer(player);

        MediaItem mediaItem = MediaItem.fromUri(Uri.parse(streamUrl));
        player.setMediaItem(mediaItem);
        if (!isLive && startMs > 3000) {
            player.seekTo(startMs);
        }
        player.prepare();
        player.setPlayWhenReady(true);
        playerView.requestFocus();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        int action = event.getAction();

        if (action == KeyEvent.ACTION_DOWN) {
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                finishWithResult(lastErrorMsg);
                return true;
            }

            if (player != null && playerView != null && !playerView.isControllerFullyVisible()) {
                if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                        || keyCode == KeyEvent.KEYCODE_ENTER
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                    if (player.isPlaying()) {
                        player.pause();
                    } else {
                        player.play();
                    }
                    playerView.showController();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) {
                    long dur = player.getDuration();
                    long next = player.getCurrentPosition() + 10000L;
                    if (dur > 0) next = Math.min(dur, next);
                    player.seekTo(next);
                    playerView.showController();
                    if (timeBar != null) timeBar.requestFocus();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_LEFT) {
                    long prev = Math.max(0L, player.getCurrentPosition() - 10000L);
                    player.seekTo(prev);
                    playerView.showController();
                    if (timeBar != null) timeBar.requestFocus();
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                    playerView.showController();
                    if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_UP && timeBar != null) {
                        timeBar.requestFocus();
                    }
                    return true;
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void finishWithResult(String errorMsg) {
        Intent data = new Intent();
        if (player != null) {
            long posMs = Math.max(0L, player.getCurrentPosition());
            long durMs = Math.max(0L, player.getDuration());
            data.putExtra(RESULT_POSITION_SEC, (double) posMs / 1000.0);
            data.putExtra(RESULT_DURATION_SEC, (double) durMs / 1000.0);
        }
        if (errorMsg != null) {
            data.putExtra(RESULT_ERROR, errorMsg);
        }
        setResult(RESULT_OK, data);
        finish();
    }

    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (player != null) {
            player.pause();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (player != null) {
            player.release();
            player = null;
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'NativePlayerActivity.java'), nativePlayerJava, 'utf8');
console.log('Generated NativePlayerActivity.java (AndroidX Media3 ExoPlayer + Draggable TimeBar).');

// 6. Generate VlcPlayerActivity.java (Official VideoLAN LibVLC 3.6.3 Native Player with Draggable TV SeekBar)
const vlcPlayerJava = `package com.vistuno.play;

import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import org.videolan.libvlc.LibVLC;
import org.videolan.libvlc.Media;
import org.videolan.libvlc.MediaPlayer;
import org.videolan.libvlc.util.VLCVideoLayout;

import java.util.ArrayList;
import java.util.Locale;

public class VlcPlayerActivity extends AppCompatActivity {
    private LibVLC libVLC;
    private MediaPlayer mediaPlayer;
    private VLCVideoLayout videoLayout;
    private ProgressBar loadingSpinner;
    private LinearLayout hudOverlay;
    private SeekBar seekBar;
    private TextView timeLabel;
    private TextView seekHintLabel;
    private Button playPauseBtn;

    private boolean isLive = false;
    private boolean hudVisible = true;
    private boolean userDragging = false;
    private boolean appliedInitialSeek = false;
    private long initialStartMs = 0L;
    private long lastKnownTimeMs = 0L;
    private long lastKnownLengthMs = 0L;
    private String lastErrorMsg = null;

    private int scrubStreakCount = 0;
    private int scrubStreakDir = 0;
    private long lastScrubTs = 0L;

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Runnable hideHudRunnable = () -> {
        if (!userDragging && mediaPlayer != null && mediaPlayer.isPlaying()) {
            setHudVisible(false);
        }
    };
    private final Runnable progressTickRunnable = new Runnable() {
        @Override
        public void run() {
            updateTimelineUi();
            uiHandler.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();

        String streamUrl = getIntent().getStringExtra(NativePlayerActivity.EXTRA_URL);
        String title = getIntent().getStringExtra(NativePlayerActivity.EXTRA_TITLE);
        String subtitle = getIntent().getStringExtra(NativePlayerActivity.EXTRA_SUBTITLE);
        isLive = getIntent().getBooleanExtra(NativePlayerActivity.EXTRA_IS_LIVE, false);
        initialStartMs = getIntent().getLongExtra(NativePlayerActivity.EXTRA_START_MS, 0L);
        int bufferSec = getIntent().getIntExtra(NativePlayerActivity.EXTRA_BUFFER_SEC, 30);

        if (streamUrl == null || streamUrl.trim().isEmpty()) {
            finishWithResult("URL de vídeo inválida.");
            return;
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        root.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        videoLayout = new VLCVideoLayout(this);
        videoLayout.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        videoLayout.setKeepScreenOn(true);
        root.addView(videoLayout);

        // Bottom VISTUNO Cinema HUD with D-Pad Selectable & Draggable SeekBar
        hudOverlay = new LinearLayout(this);
        hudOverlay.setOrientation(LinearLayout.VERTICAL);
        hudOverlay.setPadding(dp(30), dp(42), dp(30), dp(22));
        GradientDrawable bottomFade = new GradientDrawable(
                GradientDrawable.Orientation.BOTTOM_TOP,
                new int[]{Color.argb(235, 8, 9, 12), Color.argb(140, 8, 9, 12), Color.argb(0, 8, 9, 12)}
        );
        hudOverlay.setBackground(bottomFade);
        hudOverlay.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM
        ));

        // Title + Time Row
        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.BOTTOM);

        LinearLayout titleCol = new LinearLayout(this);
        titleCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams colLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);

        LinearLayout badgesRow = new LinearLayout(this);
        badgesRow.setOrientation(LinearLayout.HORIZONTAL);
        badgesRow.setGravity(Gravity.CENTER_VERTICAL);

        if (isLive) {
            TextView liveBadge = makePill("AO VIVO", "#F43F5E", "#FFFFFF");
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(8);
            badgesRow.addView(liveBadge, lp);
        }

        TextView vlcBadge = makePill("VLC NATIVO", "#151923", "#14E3C2");
        LinearLayout.LayoutParams vlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        vlp.rightMargin = dp(10);
        badgesRow.addView(vlcBadge, vlp);

        TextView titleView = new TextView(this);
        titleView.setText(title != null && !title.isEmpty() ? title : "VISTUNO");
        titleView.setTextColor(Color.parseColor("#F5F6F8"));
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 19);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setSingleLine(true);
        badgesRow.addView(titleView);
        titleCol.addView(badgesRow);

        if (subtitle != null && !subtitle.trim().isEmpty()) {
            TextView subView = new TextView(this);
            subView.setText(subtitle);
            subView.setTextColor(Color.parseColor("#A5AEBC"));
            subView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
            subView.setSingleLine(true);
            titleCol.addView(subView);
        }
        headerRow.addView(titleCol, colLp);

        timeLabel = new TextView(this);
        timeLabel.setText(isLive ? "AO VIVO" : "00:00 / 00:00");
        timeLabel.setTextColor(Color.parseColor("#E6EAF0"));
        timeLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        timeLabel.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        headerRow.addView(timeLabel);
        hudOverlay.addView(headerRow);

        // Selectable & Draggable SeekBar (VOD / Series)
        seekHintLabel = new TextView(this);
        seekHintLabel.setText("← → Arrastar tempo do vídeo");
        seekHintLabel.setTextColor(Color.parseColor("#14E3C2"));
        seekHintLabel.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        seekHintLabel.setTypeface(Typeface.DEFAULT_BOLD);
        seekHintLabel.setVisibility(View.GONE);
        LinearLayout.LayoutParams hintLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hintLp.topMargin = dp(8);
        hudOverlay.addView(seekHintLabel, hintLp);

        seekBar = new SeekBar(this);
        seekBar.setMax(1000);
        seekBar.setProgress(0);
        seekBar.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#14E3C2")));
        seekBar.setThumbTintList(ColorStateList.valueOf(Color.parseColor("#14E3C2")));
        seekBar.setProgressBackgroundTintList(ColorStateList.valueOf(Color.argb(80, 255, 255, 255)));
        seekBar.setFocusable(true);
        seekBar.setFocusableInTouchMode(true);
        seekBar.setOnFocusChangeListener((v, hasFocus) -> {
            if (seekHintLabel != null && !isLive) {
                seekHintLabel.setVisibility(hasFocus ? View.VISIBLE : View.GONE);
            }
            if (hasFocus) revealHud();
        });
        seekBar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar sb, int progress, boolean fromUser) {
                if (fromUser && lastKnownLengthMs > 0) {
                    long targetMs = (long) ((progress / 1000.0) * lastKnownLengthMs);
                    timeLabel.setText(formatClock(targetMs) + " / " + formatClock(lastKnownLengthMs));
                }
            }

            @Override
            public void onStartTrackingTouch(SeekBar sb) {
                userDragging = true;
                uiHandler.removeCallbacks(hideHudRunnable);
            }

            @Override
            public void onStopTrackingTouch(SeekBar sb) {
                userDragging = false;
                if (mediaPlayer != null && lastKnownLengthMs > 0) {
                    long targetMs = (long) ((sb.getProgress() / 1000.0) * lastKnownLengthMs);
                    mediaPlayer.setTime(targetMs);
                    lastKnownTimeMs = targetMs;
                }
                revealHud();
            }
        });
        LinearLayout.LayoutParams sbLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sbLp.topMargin = dp(8);
        sbLp.bottomMargin = dp(8);
        if (isLive) {
            seekBar.setVisibility(View.GONE);
        }
        hudOverlay.addView(seekBar, sbLp);

        // Centered Transport Row (-10s / Play-Pause / +10s)
        LinearLayout controlsRow = new LinearLayout(this);
        controlsRow.setOrientation(LinearLayout.HORIZONTAL);
        controlsRow.setGravity(Gravity.CENTER);

        if (!isLive) {
            Button back10 = makeTransportButton("↺ 10s", false);
            back10.setOnClickListener(v -> seekRelativeMs(-10000L));
            controlsRow.addView(back10);
        }

        playPauseBtn = makeTransportButton("❚❚", true);
        playPauseBtn.setOnClickListener(v -> togglePlayPause());
        controlsRow.addView(playPauseBtn);

        if (!isLive) {
            Button fwd10 = makeTransportButton("10s ↻", false);
            fwd10.setOnClickListener(v -> seekRelativeMs(10000L));
            controlsRow.addView(fwd10);
        }

        hudOverlay.addView(controlsRow);
        root.addView(hudOverlay);

        loadingSpinner = new ProgressBar(this);
        root.addView(loadingSpinner, new FrameLayout.LayoutParams(dp(46), dp(46), Gravity.CENTER));

        root.setOnClickListener(v -> {
            if (hudVisible) setHudVisible(false);
            else revealHud();
        });

        setContentView(root);
        initializeVlc(streamUrl, bufferSec);
        revealHud();
        playPauseBtn.requestFocus();
    }

    private TextView makePill(String label, String bgHex, String fgHex) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextColor(Color.parseColor(fgHex));
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setPadding(dp(8), dp(3), dp(8), dp(3));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(bgHex));
        bg.setCornerRadius(dp(99));
        tv.setBackground(bg);
        return tv;
    }

    private Button makeTransportButton(String text, boolean primary) {
        Button btn = new Button(this);
        btn.setText(text);
        btn.setAllCaps(false);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, primary ? 16 : 12);
        btn.setTypeface(Typeface.DEFAULT_BOLD);
        btn.setTextColor(primary ? Color.parseColor("#041311") : Color.WHITE);
        btn.setFocusable(true);
        btn.setFocusableInTouchMode(true);

        GradientDrawable normalBg = new GradientDrawable();
        normalBg.setColor(primary ? Color.parseColor("#14E3C2") : Color.argb(45, 255, 255, 255));
        normalBg.setCornerRadius(dp(99));

        GradientDrawable focusedBg = new GradientDrawable();
        focusedBg.setColor(primary ? Color.parseColor("#14E3C2") : Color.argb(95, 255, 255, 255));
        focusedBg.setStroke(dp(2), Color.WHITE);
        focusedBg.setCornerRadius(dp(99));

        btn.setBackground(normalBg);
        btn.setOnFocusChangeListener((v, hasFocus) -> {
            btn.setBackground(hasFocus ? focusedBg : normalBg);
            if (hasFocus) revealHud();
        });

        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                primary ? dp(52) : ViewGroup.LayoutParams.WRAP_CONTENT,
                primary ? dp(52) : dp(38)
        );
        lp.leftMargin = dp(8);
        lp.rightMargin = dp(8);
        btn.setPadding(primary ? 0 : dp(16), 0, primary ? 0 : dp(16), 0);
        btn.setLayoutParams(lp);
        return btn;
    }

    private void initializeVlc(String streamUrl, int bufferSec) {
        int cacheMs = Math.max(1500, Math.min(30000, bufferSec * 300));
        ArrayList<String> args = new ArrayList<>();
        args.add("--network-caching=" + cacheMs);
        args.add("--live-caching=" + cacheMs);
        args.add("--file-caching=" + cacheMs);
        args.add("--avcodec-hw=any");
        args.add("--http-reconnect");
        args.add("--no-stats");

        libVLC = new LibVLC(this, args);
        mediaPlayer = new MediaPlayer(libVLC);
        mediaPlayer.attachViews(videoLayout, null, true, false);

        mediaPlayer.setEventListener(event -> {
            switch (event.type) {
                case MediaPlayer.Event.Buffering:
                    float pct = event.getBuffering();
                    runOnUiThread(() -> {
                        if (loadingSpinner != null) {
                            loadingSpinner.setVisibility(pct >= 99f ? View.GONE : View.VISIBLE);
                        }
                    });
                    break;
                case MediaPlayer.Event.Playing:
                    runOnUiThread(() -> {
                        if (loadingSpinner != null) loadingSpinner.setVisibility(View.GONE);
                        if (playPauseBtn != null) playPauseBtn.setText("❚❚");
                        if (!isLive && !appliedInitialSeek && initialStartMs > 3000) {
                            appliedInitialSeek = true;
                            mediaPlayer.setTime(initialStartMs);
                        }
                    });
                    break;
                case MediaPlayer.Event.Paused:
                    runOnUiThread(() -> {
                        if (playPauseBtn != null) playPauseBtn.setText("▶");
                    });
                    break;
                case MediaPlayer.Event.EncounteredError:
                    lastErrorMsg = "Erro no VLC Player ao abrir este stream. Tente ExoPlayer nas configurações.";
                    runOnUiThread(() -> {
                        if (loadingSpinner != null) loadingSpinner.setVisibility(View.GONE);
                        Toast.makeText(VlcPlayerActivity.this, lastErrorMsg, Toast.LENGTH_LONG).show();
                    });
                    break;
                default:
                    break;
            }
        });

        Media media = new Media(libVLC, Uri.parse(streamUrl));
        media.setHWDecoderEnabled(true, false);
        media.addOption(":network-caching=" + cacheMs);
        mediaPlayer.setMedia(media);
        media.release();
        mediaPlayer.play();

        uiHandler.post(progressTickRunnable);
    }

    private void updateTimelineUi() {
        if (mediaPlayer == null) return;
        long cur = mediaPlayer.getTime();
        long len = mediaPlayer.getLength();
        if (cur >= 0) lastKnownTimeMs = cur;
        if (len > 0) lastKnownLengthMs = len;
        if (!isLive && !userDragging && len > 0) {
            int progress = (int) Math.max(0, Math.min(1000, Math.round((cur * 1000.0) / len)));
            seekBar.setProgress(progress);
            timeLabel.setText(formatClock(cur) + " / " + formatClock(len));
        }
    }

    private void togglePlayPause() {
        if (mediaPlayer == null) return;
        if (mediaPlayer.isPlaying()) {
            mediaPlayer.pause();
            playPauseBtn.setText("▶");
        } else {
            mediaPlayer.play();
            playPauseBtn.setText("❚❚");
        }
        revealHud();
    }

    private void seekRelativeMs(long deltaMs) {
        if (mediaPlayer == null || isLive) return;
        long cur = Math.max(0L, mediaPlayer.getTime());
        long len = mediaPlayer.getLength();
        long next = cur + deltaMs;
        if (next < 0) next = 0;
        if (len > 0 && next > len) next = len;
        mediaPlayer.setTime(next);
        lastKnownTimeMs = next;
        updateTimelineUi();
        revealHud();
    }

    private void scrubWithAcceleration(int dir) {
        long now = System.currentTimeMillis();
        if (scrubStreakDir == dir && (now - lastScrubTs) < 420) {
            scrubStreakCount = Math.min(40, scrubStreakCount + 1);
        } else {
            scrubStreakDir = dir;
            scrubStreakCount = 1;
        }
        lastScrubTs = now;
        long stepMs = scrubStreakCount > 14 ? 60000L : scrubStreakCount > 6 ? 30000L : 10000L;
        seekRelativeMs(dir * stepMs);
    }

    private void setHudVisible(boolean visible) {
        hudVisible = visible;
        if (hudOverlay != null) {
            hudOverlay.setVisibility(visible ? View.VISIBLE : View.GONE);
        }
    }

    private void revealHud() {
        setHudVisible(true);
        uiHandler.removeCallbacks(hideHudRunnable);
        uiHandler.postDelayed(hideHudRunnable, 4500);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();
        int action = event.getAction();

        if (action == KeyEvent.ACTION_DOWN) {
            if (keyCode == KeyEvent.KEYCODE_BACK) {
                finishWithResult(lastErrorMsg);
                return true;
            }

            if (!hudVisible) {
                if (keyCode == KeyEvent.KEYCODE_DPAD_CENTER
                        || keyCode == KeyEvent.KEYCODE_ENTER
                        || keyCode == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE) {
                    togglePlayPause();
                    playPauseBtn.requestFocus();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_LEFT) {
                    scrubWithAcceleration(-1);
                    seekBar.requestFocus();
                    return true;
                }
                if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) {
                    scrubWithAcceleration(1);
                    seekBar.requestFocus();
                    return true;
                }
                if (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                    revealHud();
                    if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_UP) {
                        seekBar.requestFocus();
                    } else {
                        playPauseBtn.requestFocus();
                    }
                    return true;
                }
            } else {
                // HUD visible: D-Pad Left/Right on SeekBar drags smoothly with acceleration!
                if (!isLive && seekBar != null && seekBar.hasFocus()) {
                    if (keyCode == KeyEvent.KEYCODE_DPAD_LEFT) {
                        scrubWithAcceleration(-1);
                        return true;
                    }
                    if (keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) {
                        scrubWithAcceleration(1);
                        return true;
                    }
                    if (keyCode == KeyEvent.KEYCODE_DPAD_DOWN) {
                        playPauseBtn.requestFocus();
                        return true;
                    }
                    if (keyCode == KeyEvent.KEYCODE_DPAD_UP) {
                        setHudVisible(false);
                        return true;
                    }
                } else if (!isLive && keyCode == KeyEvent.KEYCODE_DPAD_UP && seekBar != null) {
                    seekBar.requestFocus();
                    revealHud();
                    return true;
                }
                revealHud();
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private String formatClock(long ms) {
        if (ms < 0) return "00:00";
        long totalSec = ms / 1000L;
        long h = totalSec / 3600L;
        long m = (totalSec % 3600L) / 60L;
        long s = totalSec % 60L;
        if (h > 0) {
            return String.format(Locale.US, "%d:%02d:%02d", h, m, s);
        }
        return String.format(Locale.US, "%02d:%02d", m, s);
    }

    private void finishWithResult(String errorMsg) {
        Intent data = new Intent();
        data.putExtra(NativePlayerActivity.RESULT_POSITION_SEC, (double) Math.max(0L, lastKnownTimeMs) / 1000.0);
        data.putExtra(NativePlayerActivity.RESULT_DURATION_SEC, (double) Math.max(0L, lastKnownLengthMs) / 1000.0);
        if (errorMsg != null) {
            data.putExtra(NativePlayerActivity.RESULT_ERROR, errorMsg);
        }
        setResult(RESULT_OK, data);
        finish();
    }

    private void hideSystemUi() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    @Override
    protected void onStop() {
        super.onStop();
        uiHandler.removeCallbacksAndMessages(null);
        if (mediaPlayer != null) {
            mediaPlayer.stop();
            mediaPlayer.detachViews();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        uiHandler.removeCallbacksAndMessages(null);
        if (mediaPlayer != null) {
            mediaPlayer.release();
            mediaPlayer = null;
        }
        if (libVLC != null) {
            libVLC.release();
            libVLC = null;
        }
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'VlcPlayerActivity.java'), vlcPlayerJava, 'utf8');
console.log('Generated VlcPlayerActivity.java (VideoLAN LibVLC 3.6.3 Native Player + Draggable SeekBar).');

// 7. Patch MainActivity.java for ExoPlayer & VLC JS Bridge, External Intent, WebView GPU tuning & D-Pad routing
const mainActivityPath = path.join(javaPkgDir, 'MainActivity.java');
if (fs.existsSync(mainActivityPath)) {
  const tvMainActivity = `package com.vistuno.play;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_NATIVE_PLAYER = 9042;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.setFocusable(true);
            wv.setFocusableInTouchMode(true);
            wv.requestFocus();
            wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            wv.setOverScrollMode(View.OVER_SCROLL_NEVER);

            WebSettings settings = wv.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);

            wv.addJavascriptInterface(new VistunoNativeBridge(), "VistunoNative");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            wv.requestFocus();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_NATIVE_PLAYER) {
            double posSec = 0;
            double durSec = 0;
            String err = "";
            if (data != null) {
                posSec = data.getDoubleExtra(NativePlayerActivity.RESULT_POSITION_SEC, 0);
                durSec = data.getDoubleExtra(NativePlayerActivity.RESULT_DURATION_SEC, 0);
                String rawErr = data.getStringExtra(NativePlayerActivity.RESULT_ERROR);
                if (rawErr != null) {
                    err = rawErr.replace("\\\\", "\\\\\\\\").replace("'", "\\\\'").replace("\\n", " ").replace("\\r", " ");
                }
            }
            final WebView wv = getBridge() != null ? getBridge().getWebView() : null;
            if (wv != null) {
                final String js = "window.dispatchEvent(new CustomEvent('vistuno:native-player-closed', { detail: { positionSec: "
                        + posSec + ", durationSec: " + durSec + ", error: '" + err + "' } }));";
                wv.post(() -> {
                    wv.requestFocus();
                    wv.evaluateJavascript(js, null);
                });
            }
        }
    }

    private class VistunoNativeBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean play(
                final String url,
                final String title,
                final String subtitle,
                final boolean isLive,
                final long startMs,
                final int bufferSec
        ) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, NativePlayerActivity.class);
                intent.putExtra(NativePlayerActivity.EXTRA_URL, url);
                intent.putExtra(NativePlayerActivity.EXTRA_TITLE, title != null ? title : "VISTUNO");
                intent.putExtra(NativePlayerActivity.EXTRA_SUBTITLE, subtitle != null ? subtitle : "");
                intent.putExtra(NativePlayerActivity.EXTRA_IS_LIVE, isLive);
                intent.putExtra(NativePlayerActivity.EXTRA_START_MS, startMs);
                intent.putExtra(NativePlayerActivity.EXTRA_BUFFER_SEC, bufferSec);
                startActivityForResult(intent, REQ_NATIVE_PLAYER);
            });
            return true;
        }

        @JavascriptInterface
        public boolean playVlc(
                final String url,
                final String title,
                final String subtitle,
                final boolean isLive,
                final long startMs,
                final int bufferSec
        ) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> {
                Intent intent = new Intent(MainActivity.this, VlcPlayerActivity.class);
                intent.putExtra(NativePlayerActivity.EXTRA_URL, url);
                intent.putExtra(NativePlayerActivity.EXTRA_TITLE, title != null ? title : "VISTUNO");
                intent.putExtra(NativePlayerActivity.EXTRA_SUBTITLE, subtitle != null ? subtitle : "");
                intent.putExtra(NativePlayerActivity.EXTRA_IS_LIVE, isLive);
                intent.putExtra(NativePlayerActivity.EXTRA_START_MS, startMs);
                intent.putExtra(NativePlayerActivity.EXTRA_BUFFER_SEC, bufferSec);
                startActivityForResult(intent, REQ_NATIVE_PLAYER);
            });
            return true;
        }

        @JavascriptInterface
        public boolean openExternal(final String url, final String title) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW);
                    intent.setDataAndType(Uri.parse(url), "video/*");
                    intent.putExtra("title", title != null ? title : "VISTUNO");
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(Intent.createChooser(intent, "Abrir vídeo com..."));
                } catch (Exception ex) {
                    try {
                        Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallback);
                    } catch (Exception ignored) {
                        // ignore
                    }
                }
            });
            return true;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null && !wv.hasFocus()) {
            wv.requestFocus();
        }
        int keyCode = event.getKeyCode();
        int action = event.getAction();
        if (action == KeyEvent.ACTION_DOWN && keyCode == KeyEvent.KEYCODE_BACK) {
            if (wv != null) {
                wv.evaluateJavascript("if (window.__vistunoHandleTvBack) { window.__vistunoHandleTvBack(); } else { window.dispatchEvent(new CustomEvent('vistuno:tv-back', { cancelable: true })); }", null);
                return true;
            }
        }
        boolean isSpecialTvKey =
            keyCode == KeyEvent.KEYCODE_MENU ||
            keyCode == KeyEvent.KEYCODE_INFO ||
            keyCode == KeyEvent.KEYCODE_SEARCH ||
            keyCode == KeyEvent.KEYCODE_CHANNEL_UP ||
            keyCode == KeyEvent.KEYCODE_CHANNEL_DOWN ||
            keyCode == KeyEvent.KEYCODE_PROG_RED ||
            keyCode == KeyEvent.KEYCODE_PROG_GREEN ||
            keyCode == KeyEvent.KEYCODE_PROG_YELLOW ||
            keyCode == KeyEvent.KEYCODE_PROG_BLUE ||
            keyCode == KeyEvent.KEYCODE_GUIDE;
        if (isSpecialTvKey && wv != null && (action == KeyEvent.ACTION_DOWN || action == KeyEvent.ACTION_UP)) {
            String jsType = action == KeyEvent.ACTION_DOWN ? "keydown" : "keyup";
            boolean isRepeat = event.getRepeatCount() > 0;
            String js = "window.dispatchEvent(new KeyboardEvent('" + jsType + "', { key: 'Unidentified', keyCode: " + keyCode + ", which: " + keyCode + ", repeat: " + isRepeat + ", bubbles: true, cancelable: true }));";
            wv.evaluateJavascript(js, null);
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
`;
  fs.writeFileSync(mainActivityPath, tvMainActivity, 'utf8');
  console.log('MainActivity.java patched with ExoPlayer + LibVLC native bridge & WebView GPU tuning.');
}
